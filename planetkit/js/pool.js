// Planet Kit — a small pool of patch-building workers with a queue the caller re-sorts every frame.
//   const pool = createPool(n); await pool.ready;
//   pool.request(job) → Promise<patch>     (job = { body, node, N }); pool.busy() → jobs out at the workers
import { worldQuery } from './data.js';

export function createPool(count) {
  const workers = [], idle = [], waiting = new Map();
  let next = 1, readyN = 0, resolveReady;
  const ready = new Promise(r => { resolveReady = r; });
  for (let k = 0; k < count; k++) {
    const w = new Worker(new URL('./worker.js?w' + worldQuery(), import.meta.url), { type: 'module' });
    w.onmessage = e => {
      const m = e.data;
      if (m.ready) { idle.push(w); if (++readyN === count) resolveReady(); return; }
      const job = waiting.get(m.id); waiting.delete(m.id);
      idle.push(w);
      if (m.error) job.reject(new Error(m.error)); else job.resolve(m.patch || m.chunk);
    };
    w.onerror = e => console.error('planetkit worker', e.message || e);
    workers.push(w);
  }
  return {
    ready,
    size: count,
    free: () => idle.length,
    busy: () => waiting.size,
    request(job) {
      const w = idle.pop();
      if (!w) return null;
      const id = next++;
      return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); w.postMessage({ id, ...job }); });
    },
    dispose() { for (const w of workers) w.terminate(); },
  };
}
