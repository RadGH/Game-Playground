// The page's line to the host — the sim in a worker (solo) or the room server (together). Both speak the same messages,
// so everything above this file is the same either way.
//
//   const host = createLocalHost({ data, tuning, onSnap, onChanges, onError })
//   await host.newGame(opts) | await host.load(save)
//   const r = await host.command(cmd)     → { ok, why?, cost? }
//   host.setSpeed(0..4); const save = await host.save(); host.map(name) → Promise<Uint8Array>

export function createLocalHost({ data, tuning, pid = 'p1', onSnap, onChanges, onError = () => {} }) {
  const w = new Worker(new URL('../host/worker.js', import.meta.url), { type: 'module' });
  let seq = 0;
  const waiting = new Map();
  let snapWait = null;
  w.onmessage = (e) => {
    const m = e.data;
    if (m.t === 'snap') { onSnap(m.snap); snapWait?.(); snapWait = null; }
    else if (m.t === 'chg') onChanges(m.chg);
    else if (m.t === 'res' || m.t === 'save' || m.t === 'map') { const f = waiting.get(m.id ?? m.name); if (f) { waiting.delete(m.id ?? m.name); f(m.t === 'res' ? m.r : m.data); } }
    else if (m.t === 'err') onError(m.why);
  };
  w.onerror = (e) => onError(String(e.message || e));
  w.postMessage({ t: 'init', data, tuning: { ...tuning } });
  const ask = (msg) => new Promise(res => { const id = ++seq; waiting.set(id, res); w.postMessage({ ...msg, id }); });
  return {
    kind: 'local', pid,
    newGame: (opts) => new Promise(res => { snapWait = res; w.postMessage({ t: 'new', opts }); }),
    load: (save) => new Promise(res => { snapWait = res; w.postMessage({ t: 'load', save }); }),
    command: (cmd) => ask({ t: 'cmd', pid, cmd }),
    setSpeed: (s) => w.postMessage({ t: 'speed', s }),
    save: () => ask({ t: 'save' }),
    step: (days) => ask({ t: 'step', days }),
    map: (name) => new Promise(res => { waiting.set(name, res); w.postMessage({ t: 'map', name }); }),
    tune: (T) => w.postMessage({ t: 'tune', T: { ...T } }),
    close: () => w.terminate(),
  };
}
