// Crownmarch — the sim worker: runs js/sim/sim.js (the same module the room server will run in R4) at its fixed step,
// off the page's thread, and posts a snapshot of every unit after each batch of steps, with the units born since the
// last one (unpacked, trained, a fire crew) and the sim's events (buildings, gates, fires, ticks, ages). The page only draws.
//
// Lessons rule 108: the message handler is set before anything is imported (an import that waits — a fetch at its top —
// would otherwise swallow the page's first message); the sim's modules come in with await import() inside it.
let S = null, M = null, STEP = 0.05, SNAPN = 8, running = false, paused = false, t0 = 0, done = 0, queue = [], loading = null, told = 0;
let speed = 1, bots = [], botMod = null;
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
  STEP = sim.STEP; SNAPN = sim.SNAP;
  M = buildMarch(m.spec);
  S = sim.createSim({ march: M, kinds: m.kinds, tuning: m.tuning || {}, seed: m.seed || 1, data: m.data || null, ages: m.ages || null });
  post({ t: 'ready', ms: Date.now() - t, gridVersion: M.grid.version });
  for (const q of queue.splice(0)) handle(q);
  running = true; t0 = performance.now(); done = 0;
  loop();
}

const rec = u => ({ id: u.id, kind: u.kind, seat: u.seat, index: S.units.indexOf(u) });
function handle(m) {
  switch (m.t) {
    case 'seat': post({ t: 'seat', ref: m.ref, seat: S.addSeat(m.seat || {}) }); break;
    case 'spawn': {
      const ids = S.spawnGroup(m.kind, m.n, m.x, m.z, m.seat || 0);
      post({ t: 'units', ref: m.ref, list: ids.map(id => rec(S.unit(id))) });
      told = Math.max(told, S.units.length);
      break;
    }
    case 'order': { const o = S.order(m.ids, m.x, m.z); post({ t: 'ordered', ref: m.ref, order: o }); break; }
    case 'cmd': { const res = S.works ? S.works.command(m.seat, m.msg) : { ok: false, reason: 'No empires here.' }; post({ t: 'cmd', ref: m.ref, res }); break; }
    case 'stop': S.stop(m.ids); break;
    case 'cell': S.setCell(m.i, m.j, m.what); break;
    case 'gate': S.setGate(m.i, m.j, m.open); break;
    case 'tuning': S.setTuning(m.values); break;
    case 'pause': paused = !!m.on; t0 = performance.now(); done = 0; break;
    case 'stats': post({ t: 'stats', ref: m.ref, stats: S.stats() }); break;
    case 'probe': post({ t: 'probe', ref: m.ref, units: S.units.map(u => ({ id: u.id, kind: u.kind, seat: u.seat, x: u.x, z: u.z, r: u.r, state: u.state, slot: u.slot, settled: u.settled, dead: !!u.dead, job: u.job?.kind || null })) }); break;
    // a bot plays a seat (pictures, frame checks, the owner watching a town grow): instant = sites finish at once
    case 'bot': (async () => { botMod ||= await import('./bot.js'); bots.push(botMod.createEmpireBot(S, m.seat ?? 0, { instant: !!m.instant })); })(); break;
    case 'fire': { const em = S.works?.emp(m.seat ?? 0); if (em) S.works.startFire(em); break; }      // pictures / checks: a house fire now
    case 'speed': speed = Math.max(0.25, Math.min(20, +m.speed || 1)); t0 = performance.now(); done = 0; break;
    case 'empire': post({ t: 'empire', ref: m.ref, e: S.works?.empire(m.seat) || null, buildings: S.works ? [...S.works.town.buildings.values()].map(b => S.works.record(b)) : [] }); break;
  }
}

function loop() {
  if (!running) return;
  if (!paused) {
    const due = Math.floor((performance.now() - t0) * speed / (STEP * 1000));
    let n = 0;
    while (done < due && n < 4 * speed) { for (const b of bots) b.step(); S.step(); done++; n++; }
    if (done < due - 8) done = due;        // fell far behind (a tab in the background): skip, don't race
    if (n) {
      const ev = S.drain();
      const born = told < S.units.length ? S.units.slice(told).map(rec) : null;
      told = S.units.length;
      const snap = S.snapshot();
      const buf = snap.slice(0, S.units.length * SNAPN);
      post({ t: 'snap', time: S.time, n: S.units.length, buf, ev, born, simMs: S.stats().simMs }, [buf.buffer]);
    }
  }
  setTimeout(loop, 4);
}
