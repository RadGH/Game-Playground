// Realm Kit — a few workers running js/worker.js, with promises. pool.call(msg, transfer) → reply (any free worker);
// pool.all(msg) → every worker (loading a realm into each). call(msg, transfer, onProgress, first = true): ahead of
// the queue (W1b: the ground pieces go before trees and grass, so the first view is up seconds sooner).
// callAt(i, msg) → reply from worker i itself (W3: a town's layout is kept in the worker that planned it; its parts are
// fetched in batches from that same worker).
import { note } from './lagnote.js';
export function createPool(count = 3) {
  const workers = [], waiting = new Map(), queue = [];
  let seq = 1;
  const free = [];
  const ready = [];
  for (let i = 0; i < count; i++) {
    const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    w.busy = 0;
    ready.push(new Promise(res => { w.addEventListener('message', function first(e) { if (e.data?.ready) { w.removeEventListener('message', first); res(); } }); }));
    w.onmessage = e => {
      const m = e.data; if (m.ready) return;
      const job = waiting.get(m.id); if (!job) return;
      if (m.progress) { job.onProgress?.(m.progress, m.ms); return; }
      waiting.delete(m.id); w.busy--; note('worker reply ' + (job.msg?.op || ''));
      if (!job.pinned) { free.push(w); pump(); }
      if (m.error) job.reject(new Error(m.error)); else job.resolve(m);
    };
    w.onerror = e => console.error('realmkit worker', e.message || e);
    workers.push(w); free.push(w);
  }
  function pump() {
    while (free.length && queue.length) {
      const w = free.shift(), job = queue.shift();
      w.busy++; waiting.set(job.msg.id, job); w.postMessage(job.msg, job.transfer || []);
    }
  }
  const api = {
    workers, ready: Promise.all(ready),
    get busy() { return waiting.size + queue.length; },
    call(msg, transfer, onProgress, first = false) {
      return new Promise((resolve, reject) => {
        msg.id = seq++; const job = { msg, transfer, resolve, reject, onProgress, first };
        if (first) { let k = 0; while (k < queue.length && queue[k].first) k++; queue.splice(k, 0, job); } else queue.push(job);
        pump();
      });
    },
    callAt(i, msg, transfer) {
      const w = workers[i % workers.length];
      return new Promise((resolve, reject) => { const id = seq++; waiting.set(id, { resolve, reject, pinned: true, msg }); w.busy++; w.postMessage({ ...msg, id }, transfer || []); });
    },
    all(msg) {
      return Promise.all(workers.map(w => new Promise((resolve, reject) => { const id = seq++; waiting.set(id, { resolve, reject, pinned: true }); w.busy++; w.postMessage({ ...msg, id }); }))).then(r => { for (const w of workers) w.busy = 0; return r; });
    },
    dispose() { for (const w of workers) w.terminate(); },
  };
  return api;
}
