// The page's side of the sim worker. One request at a time per kind; replies come back as events.

export function createLink() {
  const worker = new Worker(new URL('../worker/sim-worker.js', import.meta.url), { type: 'module' });
  const handlers = {};
  let pendingInit = null;
  worker.onmessage = e => {
    const m = e.data;
    if (m.t === 'ready' && pendingInit) { pendingInit(m.macro); pendingInit = null; return; }
    if (m.t === 'error') console.error('[sim worker]', m.message);
    handlers[m.t]?.(m);
  };
  worker.onerror = e => console.error('[sim worker]', e.message || e);
  return {
    init(settings, materials, opts = {}) { return new Promise(res => { pendingInit = res; worker.postMessage({ t: 'init', settings, materials, ...opts }); }); },
    requestChunks(want) { worker.postMessage({ t: 'chunks', want }); },
    send(t, data = {}) { worker.postMessage({ t, ...data }); },
    on(t, fn) { handlers[t] = fn; },
    terminate() { worker.terminate(); },
  };
}
