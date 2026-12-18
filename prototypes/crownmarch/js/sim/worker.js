// Crownmarch — the sim worker: runs js/sim/sim.js (the same module the room server will run in R4) at its fixed step,
// off the page's thread, and posts a snapshot of every unit after each batch of steps. The page only draws.
//
// Lessons rule 108: the message handler is set before anything is imported (an import that waits — a fetch at its top —
// would otherwise swallow the page's first message); the sim's modules come in with await import() inside it.
let S = null, M = null, STEP = 0.05, running = false, paused = false, t0 = 0, done = 0, queue = [], loading = null;
const post = (m, tr) => self.postMessage(m, tr || []);

self.onmessage = e => {
  const m = e.data;
  if (m.t === 'init') { loading = init(m); return; }
  if (!S) { queue.push(m); return; }
  handle(m);
};

async function init(m) {
  const t = Date.now();
  const [{ buildMarch, loadMarchKits }, sim] = await Promise.all([import('./march.js'), import('./sim.js')]);
  await loadMarchKits();
  STEP = sim.STEP;
  M = buildMarch(m.spec);
  S = sim.createSim({ march: M, kinds: m.kinds, tuning: m.tuning || {}, seed: m.seed || 1 });
  post({ t: 'ready', ms: Date.now() - t, gridVersion: M.grid.version });
  for (const q of queue.splice(0)) handle(q);
  running = true; t0 = performance.now(); done = 0;
  loop();
}

function handle(m) {
  switch (m.t) {
    case 'seat': post({ t: 'seat', ref: m.ref, seat: S.addSeat(m.seat || {}) }); break;
    case 'spawn': {
      const ids = S.spawnGroup(m.kind, m.n, m.x, m.z, m.seat || 0);
      post({ t: 'units', ref: m.ref, list: ids.map(id => { const u = S.unit(id); return { id, kind: u.kind, seat: u.seat, index: S.units.indexOf(u) }; }) });
      break;
    }
    case 'order': { const o = S.order(m.ids, m.x, m.z); post({ t: 'ordered', ref: m.ref, order: o }); break; }
    case 'stop': S.stop(m.ids); break;
    case 'cell': S.setCell(m.i, m.j, m.what); break;
    case 'gate': S.setGate(m.i, m.j, m.open); break;
    case 'tuning': S.setTuning(m.values); break;
    case 'pause': paused = !!m.on; t0 = performance.now(); done = 0; break;
    case 'stats': post({ t: 'stats', ref: m.ref, stats: S.stats() }); break;
    case 'probe': post({ t: 'probe', ref: m.ref, units: S.units.map(u => ({ id: u.id, x: u.x, z: u.z, r: u.r, state: u.state, slot: u.slot, settled: u.settled })), block: Array.from(M.grid.block.slice(0, 0)) }); break;
  }
}

function loop() {
  if (!running) return;
  if (!paused) {
    const due = Math.floor((performance.now() - t0) / (STEP * 1000));
    let n = 0;
    while (done < due && n < 4) { S.step(); done++; n++; }
    if (done < due - 8) done = due;        // fell far behind (a tab in the background): skip, don't race
    if (n) {
      const ev = S.drain();
      const snap = S.snapshot();
      const buf = snap.slice(0, S.units.length * 6);
      post({ t: 'snap', time: S.time, n: S.units.length, buf, ev, simMs: S.stats().simMs }, [buf.buffer]);
    }
  }
  setTimeout(loop, 4);
}
