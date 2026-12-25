// The page's line to the sim worker: requests with replies, plus the stream of full states and frames.
export function createHost({ onFull, onFrame, onError }) {
  const w = new Worker(new URL('../host/worker.js', import.meta.url), { type: 'module' });
  let n = 0; const wait = new Map();
  let readyResolve; const ready = new Promise(r => { readyResolve = r; });
  w.onmessage = (e) => {
    const m = e.data;
    if (m.t === 'ready') readyResolve();
    else if (m.t === 'reply') { const f = wait.get(m.id); if (f) { wait.delete(m.id); f(m.result); } }
    else if (m.t === 'full') onFull(m);
    else if (m.t === 'frame') onFrame(m);
    else if (m.t === 'error') onError?.(m.why);
  };
  w.onerror = (e) => onError?.(e.message || 'worker error');
  const ask = (msg) => new Promise(res => { const id = ++n; wait.set(id, res); w.postMessage({ ...msg, id }); });
  return {
    init: (tuning) => { w.postMessage({ t: 'init', tuning }); return ready; },
    newGame: (opts) => ask({ t: 'new', opts }),
    load: (save) => ask({ t: 'load', save }),
    command: (cmd) => ask({ t: 'cmd', cmd }),
    setSpeed: (s) => w.postMessage({ t: 'speed', s }),
    save: () => ask({ t: 'save' }),
    person: (pid) => ask({ t: 'person', pid }),
    room: (rid) => ask({ t: 'room', rid }),
    talks: () => ask({ t: 'talks' }),
    log: () => ask({ t: 'log' }),
    chronicle: () => ask({ t: 'chronicle' }),
    memories: () => ask({ t: 'memories' }),
    step: (k) => ask({ t: 'step', n: k }),
    tune: (T) => w.postMessage({ t: 'tune', T: { ...T } }),
  };
}
