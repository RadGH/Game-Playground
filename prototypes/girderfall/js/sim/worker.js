// Girderfall — the physics worker. The page asks it to load a site, to advance time and to act; it answers with the
// poses of what moved and what happened. The message handler is set before anything is imported (lessons rule 108).
let sim = null, boot = null, acc = 0, statTick = 0, cfg = null;
self.onmessage = e => { handle(e.data).catch(err => self.postMessage({ type: 'error', text: String(err && err.stack || err) })); };

async function handle(m) {
  if (m.type === 'init') {
    boot = (async () => {
      const [{ createSim }, jolt] = await Promise.all([import('./sim.js'), import('../../../../vendor/jolt/jolt-physics.wasm.js')]);
      const J = await jolt.default();
      cfg = m.config; sim = createSim(J, cfg);
      self.postMessage({ type: 'ready' });
    })();
    return boot;
  }
  await boot;
  if (m.type === 'load') {
    if (m.tuning) Object.assign(cfg.tuning, m.tuning);              // the tuning panel's numbers, as they are now
    sim.load(m.site); acc = 0;
    const poses = new Float32Array(sim.poses(true));
    self.postMessage({ type: 'loaded', token: m.token, events: sim.drain(), poses, extras: sim.extras(), stats: sim.stats(), counts: sim.counts }, [poses.buffer]);
  } else if (m.type === 'advance') {
    // as many whole steps as the asked time holds, three at most (a slow device runs the world slower, never the picture)
    acc = Math.min(acc + m.dt, sim.H * 3);
    let n = 0; const t0 = performance.now();
    while (acc >= sim.H && n < 3) { sim.step(); acc -= sim.H; n++; }
    const ms = performance.now() - t0;
    const poses = new Float32Array(n ? sim.poses() : []);
    const out = { type: 'frame', token: m.token, steps: n, time: sim.time, poses, events: sim.drain(), extras: sim.extras(), ms, quiet: sim.quiet, moving: sim.moving, lastAction: sim.lastAction };
    if (n && (statTick += n) >= 12) { statTick = 0; out.stats = sim.stats(); out.counts = sim.counts; }
    self.postMessage(out, [poses.buffer]);
  } else if (m.type === 'act') {
    const result = sim.act(m.cmd);
    self.postMessage({ type: 'acted', seq: m.seq, result, why: sim.why, events: sim.drain(), extras: sim.extras() });
  }
}
