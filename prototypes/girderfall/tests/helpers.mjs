// Shared by the node tests: Jolt, the data files and a sim ready to load a site.
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { createSim } from '../js/sim/sim.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const data = name => JSON.parse(readFileSync(join(ROOT, 'data', name), 'utf8'));
export const materials = data('materials.json'), tools = data('tools.json');
export const tuning = Object.fromEntries(Object.entries(data('tuning.json')).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, v.value]));
// (GF_TUNE="solverP=2,ballFall=1.3" tries other values in every test and tool)
for (const kv of (process.env.GF_TUNE || '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); tuning[k] = Number(v); }
let J = null;
export async function jolt() { if (!J) { const mod = await import(pathToFileURL(join(ROOT, '..', '..', 'vendor', 'jolt', 'jolt-physics.wasm.js')).href); J = await mod.default(); } return J; }
export async function newSim(over = {}) { return createSim(await jolt(), { materials, tools, tuning: { ...tuning, ...over } }); }
export const run = (sim, seconds, each) => { const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) { sim.step(); each?.(i); } };

// ---- playing a whole job the way a player would: through the kit (money, counts) and the sim's commands
import { judge, stars, createKit } from '../js/rules/goals.js';
import { VEHICLES } from '../js/rules/vehicles.js';
export const jobs = data('levels.json').jobs;
export const siteOf = level => ({ ...level.site, watch: level.goals.filter(g => g.type === 'below').map(g => ({ building: g.building, line: g.line })) });

/** Play `level` with `plan(api)`; returns { won, lost, stars, spent, verdict, seconds, counts }. */
export async function playJob(level, plan, { maxSeconds = 45, over = {}, onSim = null } = {}) {
  const sim = await newSim(over), kit = createKit(level, tools);
  sim.load(siteOf(level)); sim.drain();
  onSim?.(sim);                                                       // (R4: the replay tests record every step)
  const api = {
    sim, kit,
    parts: (bid, test) => sim.findPart(bid, test),
    /** Stick a tool on a part (at its middle, or at `at`). */
    place(tool, pc, at = null) { const c = kit.take(tool); if (!c.ok) throw new Error(`${level.id}: cannot place ${tool}: ${c.why}`); const p = sim.pieceAt(pc.id); const id = sim.act({ type: 'place', tool, piece: pc.id, at: at || p.at }); if (!id) throw new Error(`${level.id}: ${tool} did not stick`); return id; },
    /** Several at once as one group (a line across columns): each is paid for only if it stuck. */
    placeMany(tool, pcs) { const take = []; for (const pc of pcs) { if (!kit.take(tool).ok) break; take.push({ piece: pc.id ?? pc.piece, at: pc.at || sim.pieceAt(pc.id).at }); } const ids = sim.act({ type: 'placeMany', tool, spots: take }); for (const id of ids) if (!id) kit.refund(tool); return ids.filter(Boolean); },
    /** Every part like this one on its floor. */
    floor(tool, pc) { return api.placeMany(tool, sim.act({ type: 'floorSpots', piece: pc.id })); },
    /** R7: the cannon, fired at a point from 40 m away along `dir` (and a little above). */
    fire(at, dir = [1, 0, 0], wait = 1.5) { const c = kit.take('cannon'); if (!c.ok) throw new Error(`${level.id}: no shot: ${c.why}`); if (!sim.act({ type: 'fire', at, from: [at[0] + dir[0] * 40, Math.max(1.5, at[1] + 6), at[2] + dir[2] * 40] })) throw new Error(`${level.id}: it did not fire`); run(sim, wait); },
    delay(id, s) { sim.act({ type: 'delay', id, delay: s }); },
    detonate() { return sim.act({ type: 'detonate' }); },
    rope(a, b) { const c = kit.take('rope'); if (!c.ok) throw new Error(`${level.id}: no rope: ${c.why}`); const id = sim.act({ type: 'rope', a, b, slack: 0.3 }); if (!id) throw new Error(`${level.id}: the rope did not tie`); return id; },
    ropeNamed(name) { return [...sim.state.ropes.values()].find(r => r.name === name)?.id; },
    winch(id, dir, seconds) { sim.act({ type: 'winch', id, dir }); run(sim, seconds); sim.act({ type: 'winch', id, dir: 0 }); },
    cut(id) { return sim.act({ type: 'cut', id }); },
    crane(id, slew, seconds, hoist = 0) { sim.act({ type: 'crane', id, slew, hoist }); const c = sim.state.cranes.get(id), was = c.ran; run(sim, seconds); sim.act({ type: 'crane', id, slew: 0, hoist: 0 }); kit.charge((c.ran - was) * tools.crane.perSecond); },
    /** An aimed swing of the ball at a point (the face hit looks along `normal`); crane time is paid. Returns false when the crane refuses. */
    swing(id, at, normal = [0, 0, 0], power = 1) { const c = sim.state.cranes.get(id), was = c.ran; if (!sim.act({ type: 'craneSwing', id, at, normal, power })) return false; for (let i = 0; i < 60 * 30 && c.auto; i++) sim.step(); kit.charge((c.ran - was) * tools.crane.perSecond); return true; },
    // ---- machines: held controls for some seconds, the way a player holds the stick; hire is paid by the second
    vehicle: id => sim.state.vehicles.get(id),
    vstate: id => sim.extras().vehicles.find(v => v.id === id),
    pay(id, was) { const v = sim.state.vehicles.get(id); kit.charge((v.ran - was) * VEHICLES[v.kind].perSecond); },
    drive(id, ctl, seconds) { const v = sim.state.vehicles.get(id), was = v.ran; sim.act({ type: 'drive', id, throttle: 0, steer: 0, boom: 0, reach: 0, work: false, ...ctl }); run(sim, seconds); sim.act({ type: 'drive', id, throttle: 0, steer: 0, boom: 0, reach: 0, work: false }); api.pay(id, was); },
    vact(id, action, more = {}) { const v = sim.state.vehicles.get(id), was = v.ran, r = sim.act({ type: 'vact', id, action, ...more }); if (action === 'swing' && r) { for (let i = 0; i < 60 * 30 && v.crane.auto; i++) sim.step(); } api.pay(id, was); return r; },
    /** Steer toward a point until within `near` of it (or `max` seconds). */
    driveTo(id, [x, z], { near = 1.5, max = 30, reverse = false } = {}) {
      const v = sim.state.vehicles.get(id), was = v.ran; let ok = false;
      for (let i = 0; i < max * 60; i++) {
        const p = sim.pieceAt(v.pc.id).at, dx = x - p[0], dz = z - p[2], d = Math.hypot(dx, dz); if (d < near) { ok = true; break; }
        let da = Math.atan2(dz, dx) - (v.heading + (reverse ? Math.PI : 0)); da = Math.atan2(Math.sin(da), Math.cos(da));
        sim.act({ type: 'drive', id, steer: Math.max(-1, Math.min(1, da * 3)), throttle: (Math.abs(da) < 0.5 ? 1 : 0.15) * (reverse ? -1 : 1) }); sim.step();
      }
      sim.act({ type: 'drive', id, throttle: 0, steer: 0 }); run(sim, 0.5); api.pay(id, was); return ok;
    },
    /** Turn on the spot to face a point. */
    face(id, [x, z], max = 12) { const v = sim.state.vehicles.get(id), was = v.ran; for (let i = 0; i < max * 60; i++) { const p = sim.pieceAt(v.pc.id).at; let da = Math.atan2(z - p[2], x - p[0]) - v.heading; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) < 0.02) break; sim.act({ type: 'drive', id, steer: Math.max(-1, Math.min(1, da * 4)), throttle: VEHICLES[v.kind].wheels ? 0.4 : 0 }); sim.step(); } sim.act({ type: 'drive', id, throttle: 0, steer: 0 }); run(sim, 0.3); api.pay(id, was); },
    /** Bring the head of the boom to a point (as near as the boom allows), then work the tool for `work` seconds. */
    armTo(id, at, { work = 0, max = 12 } = {}) {
      const v = sim.state.vehicles.get(id), was = v.ran, D = VEHICLES[v.kind];
      // too far for the boom (or too near): drive to a good distance first
      { const p = sim.pieceAt(v.pc.id).at, d = Math.hypot(at[0] - p[0], at[2] - p[2]), good = Math.min(D.arm.max * 0.6, Math.max(D.arm.min + D.arm.base[0] + 1.5, 8)); if (d > D.arm.max * 0.85 || d < D.arm.min + D.arm.base[0]) { const k = good / d; api.driveTo(id, [at[0] + (p[0] - at[0]) * k, at[2] + (p[2] - at[2]) * k], { near: 1.2, max: 20, reverse: d < good }); } }
      api.face(id, [at[0], at[2]]);
      for (let i = 0; i < max * 60; i++) {
        const p = sim.pieceAt(v.pc.id).at, out = Math.hypot(at[0] - p[0], at[2] - p[2]) - D.arm.base[0], up = at[1] - (p[1] - D.size[1] / 2 + D.arm.base[1]);
        const ext = Math.max(D.arm.min, Math.min(D.arm.max, Math.hypot(out, up))), elev = Math.max(D.arm.low, Math.min(D.arm.high, Math.atan2(up, out)));
        const de = elev - v.elev, dx = ext - v.ext; if (Math.abs(de) < 0.01 && Math.abs(dx) < 0.05) break;
        sim.act({ type: 'drive', id, boom: Math.max(-1, Math.min(1, de * 20)), reach: Math.max(-1, Math.min(1, dx * 4)) }); sim.step();
      }
      sim.act({ type: 'drive', id, boom: 0, reach: 0 }); run(sim, 0.4);
      if (work) { sim.act({ type: 'drive', id, work: true }); run(sim, work); sim.act({ type: 'drive', id, work: false }); }
      api.pay(id, was);
    },
    wait(seconds) { run(sim, seconds); },
    verdict: () => judge(level, sim.stats()),
  };
  const events = [], refunds = () => { for (const e of sim.drain()) { events.push(e); if (e.type === 'unplaced' && e.refund) kit.refund(e.refund); } };
  api.events = events; api.refunds = refunds;
  await plan(api);
  let t = 0;
  for (; t < maxSeconds; t += 0.5) { run(sim, 0.5); refunds(); const v = api.verdict(); if (v.lost || (sim.quiet >= 1.5 && t > 1)) break; }
  const v = api.verdict(), won = v.won && !v.lost, driven = [...sim.state.vehicles.values()].reduce((n, x) => n + (x.ran || 0), 0);
  const out = { won, lost: v.lost, stars: stars(level, kit.spent, won), spent: kit.spent, verdict: v, seconds: sim.time, counts: sim.counts, stats: sim.stats(), events, driven, used: { ...kit.used } };
  sim.destroy();
  return out;
}
