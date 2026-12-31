// Girderfall — the page's side of the physics worker (js/sim/worker.js). With ?main=1 the same sim runs on the page
// itself (for looking at it in a debugger; the worker is the normal road).
// Returns at once, so the title can show while the physics downloads: `ready` resolves when it can be used (it
// rejects if it never starts), and load() waits for it by itself.
export function createSimLink({ config, onFrame, onError }) {
  const waits = new Map(); let seq = 0, token = 0, pending = false, loaded = null, isReady = false, ok, fail, post;
  const ready = new Promise((res, rej) => { ok = () => { isReady = true; res(); }; fail = rej; });
  const broke = text => (isReady ? onError?.(text) : fail(new Error(text)));
  const onMsg = m => {
    if (m.type === 'ready') ok();
    else if (m.type === 'error') broke(m.text);
    else if (m.type === 'loaded') { if (m.token === token) loaded?.(m); }
    else if (m.type === 'frame') { pending = false; if (m.token === token) onFrame(m); }
    else if (m.type === 'acted') { waits.get(m.seq)?.(m); waits.delete(m.seq); }
  };
  const onPage = async () => {
    const [{ createSim }, jolt] = await Promise.all([import('./sim/sim.js'), import('../../../vendor/jolt/jolt-physics.wasm.js')]);
    const J = await jolt.default(), sim = createSim(J, config); let acc = 0;
    post = m => queueMicrotask(() => {
      if (m.type === 'load') { if (m.tuning) Object.assign(config.tuning, m.tuning); sim.load(m.site); acc = 0; onMsg({ type: 'loaded', token: m.token, events: sim.drain(), poses: new Float32Array(sim.poses(true)), extras: sim.extras(), stats: sim.stats(), counts: sim.counts }); }
      else if (m.type === 'advance') { acc = Math.min(acc + m.dt, sim.H * 3); let n = 0; const t0 = performance.now(); while (acc >= sim.H && n < 3) { sim.step(); acc -= sim.H; n++; } onMsg({ type: 'frame', token: m.token, steps: n, time: sim.time, poses: new Float32Array(n ? sim.poses() : []), events: sim.drain(), extras: sim.extras(), ms: performance.now() - t0, quiet: sim.quiet, moving: sim.moving, lastAction: sim.lastAction, stats: sim.stats(), counts: sim.counts }); }
      else if (m.type === 'act') onMsg({ type: 'acted', seq: m.seq, result: sim.act(m.cmd), why: sim.why, events: sim.drain(), extras: sim.extras() });
    });
    ok();
  };
  if (new URLSearchParams(location.search).has('main')) onPage().catch(fail);
  else {
    const worker = new Worker(new URL('./sim/worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => onMsg(e.data);
    worker.onerror = e => broke(e.message || 'The physics could not start');
    post = m => worker.postMessage(m);
    post({ type: 'init', config });
  }
  return {
    ready,
    get isReady() { return isReady; },
    /** Load a site; resolves with its first state (events to build the picture, every pose). Asked before the physics
     *  is ready, only the newest ask is sent. */
    load(site, tuning = null) { const mine = ++token; pending = false; return new Promise(res => { loaded = res; ready.then(() => { if (mine === token) post({ type: 'load', site, token: mine, tuning }); }, () => {}); }); },
    /** Ask for `dt` seconds more of the world (ignored while the last answer is still on its way). */
    advance(dt) { if (pending) return false; pending = true; post({ type: 'advance', dt, token }); return true; },
    /** A command; resolves with { result, events, extras }. */
    act(cmd) { return new Promise(res => { const s = ++seq; waits.set(s, res); post({ type: 'act', cmd, seq: s }); }); },
    get busy() { return pending; },
  };
}
