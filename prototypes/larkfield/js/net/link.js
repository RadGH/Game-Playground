// Larkfield — one interface to the sim, wherever it runs (PLAN §6.4): the solo Worker (rounds 1–3), an in-page host
// (tests, and a fallback where module Workers fail), and the co-op WebSocket (round 4). The client never knows which.
//
//   const link = createLink({ mode: 'worker' | 'local' | 'socket', … })
//     mode 'worker'  url? (default ../worker/sim-worker.js), makeWorker? (tests: a fake Worker)
//     mode 'local'   data (every data JSON, as the Worker loads it), auto? (tick itself at 20 Hz in a page)
//   link.boot({ save, seed, name })   start the sim (worker / local); the socket says hello instead
//   link.send(msg)                    an UP message (protocol.js)
//   link.on(fn) → off                 every DOWN message (and `__save` / `__ready` from the Worker)
//   link.tick(dt)                     local mode without auto: one sim step (tests drive time)
//   link.saveNow()                    ask for a resume point (`__save`)
//   link.dev(msg) → promise          testers' hooks (js/sim/world.js dev: weather, minute, people); not over a socket
//   link.close()
import { createSimHost } from '../worker/sim-worker.js';

export function createLink({ mode = 'worker', url = null, makeWorker = null, data = null, auto = false, now = () => 0 } = {}) {
  const fns = new Set();
  const emit = m => { for (const f of fns) f(m); };
  let worker = null, host = null, timer = null, loaded = false;
  const held = [];
  let devSeq = 0; const devWait = new Map();          // UP messages waiting for the Worker's module to run (a module Worker drops early messages)

  if (mode === 'worker') {
    worker = makeWorker ? makeWorker() : new Worker(url || new URL('../worker/sim-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => {
      if (e.data?.type === '__loaded') { loaded = true; for (const m of held.splice(0)) worker.postMessage(m); return; }
      if (e.data?.type === '__dev') { devWait.get(e.data.id)?.(e.data.result); devWait.delete(e.data.id); return; }
      emit(e.data);
    };
    const post = m => { if (loaded || makeWorker) worker.postMessage(m); else held.push(m); };
    worker.post = post;
  } else if (mode === 'socket') {
    throw new Error('The co-op server link comes in round 4');
  } else if (mode !== 'local') throw new Error(`unknown link mode ${mode}`);

  return {
    kind: mode,
    boot({ save = null, seed = 1, name = 'Farmer', epoch = 0 } = {}) {
      if (worker) { worker.post({ type: '__boot', save, seed, name, epoch }); return; }
      host = createSimHost({ data, save, seed, name, now, post: emit });
      if (auto) { let last = now(); timer = setInterval(() => { const n = now(), dt = Math.min(0.25, (n - last) / 1000); last = n; host.tick(dt); }, 50); }
      emit({ type: '__ready' });
    },
    send(msg) { if (worker) worker.post(msg); else host?.receive(msg); },
    on(fn) { fns.add(fn); return () => fns.delete(fn); },
    tick(dt) { host?.tick(dt); },
    /** testers' hooks (world.dev) → a promise of the answer; the solo Worker / local host only */
    dev(msg) {
      if (host) return Promise.resolve(host.dev(msg));
      if (!worker) return Promise.resolve({ ok: false, why: 'no dev hooks over a socket' });
      const id = ++devSeq;
      return new Promise(ok => { devWait.set(id, ok); worker.post({ type: '__dev', id, msg }); });
    },
    saveNow() { if (worker) worker.post({ type: '__save_now' }); else if (host) emit({ type: '__save', kind: 'resume', save: host.save() }); },
    close() { if (timer) clearInterval(timer); if (worker) { worker.postMessage({ type: '__stop' }); worker.terminate?.(); } fns.clear(); },
  };
}
