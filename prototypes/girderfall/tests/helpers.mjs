// Shared by the node tests: Jolt, the data files and a sim ready to load a site.
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { createSim } from '../js/sim/sim.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const data = name => JSON.parse(readFileSync(join(ROOT, 'data', name), 'utf8'));
export const materials = data('materials.json'), tools = data('tools.json');
export const tuning = Object.fromEntries(Object.entries(data('tuning.json')).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, v.value]));
let J = null;
export async function jolt() { if (!J) { const mod = await import(pathToFileURL(join(ROOT, '..', '..', 'vendor', 'jolt', 'jolt-physics.wasm.js')).href); J = await mod.default(); } return J; }
export async function newSim(over = {}) { return createSim(await jolt(), { materials, tools, tuning: { ...tuning, ...over } }); }
export const run = (sim, seconds, each) => { const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) { sim.step(); each?.(i); } };

// ---- playing a whole job the way a player would: through the kit (money, counts) and the sim's commands
import { judge, stars, createKit } from '../js/rules/goals.js';
export const jobs = data('levels.json').jobs;
export const siteOf = level => ({ ...level.site, watch: level.goals.filter(g => g.type === 'below').map(g => ({ building: g.building, line: g.line })) });

/** Play `level` with `plan(api)`; returns { won, lost, stars, spent, verdict, seconds, counts }. */
export async function playJob(level, plan, { maxSeconds = 45, over = {} } = {}) {
  const sim = await newSim(over), kit = createKit(level, tools);
  sim.load(siteOf(level)); sim.drain();
  const api = {
    sim, kit,
    parts: (bid, test) => sim.findPart(bid, test),
    /** Stick a tool on a part (at its middle, or at `at`). */
    place(tool, pc, at = null) { const c = kit.take(tool); if (!c.ok) throw new Error(`${level.id}: cannot place ${tool}: ${c.why}`); const p = sim.pieceAt(pc.id); const id = sim.act({ type: 'place', tool, piece: pc.id, at: at || p.at }); if (!id) throw new Error(`${level.id}: ${tool} did not stick`); return id; },
    /** Several at once as one group (a line across columns): each is paid for only if it stuck. */
    placeMany(tool, pcs) { const take = []; for (const pc of pcs) { if (!kit.take(tool).ok) break; take.push({ piece: pc.id ?? pc.piece, at: pc.at || sim.pieceAt(pc.id).at }); } const ids = sim.act({ type: 'placeMany', tool, spots: take }); for (const id of ids) if (!id) kit.refund(tool); return ids.filter(Boolean); },
    /** Every part like this one on its floor. */
    floor(tool, pc) { return api.placeMany(tool, sim.act({ type: 'floorSpots', piece: pc.id })); },
    delay(id, s) { sim.act({ type: 'delay', id, delay: s }); },
    detonate() { return sim.act({ type: 'detonate' }); },
    rope(a, b) { const c = kit.take('rope'); if (!c.ok) throw new Error(`${level.id}: no rope: ${c.why}`); const id = sim.act({ type: 'rope', a, b, slack: 0.3 }); if (!id) throw new Error(`${level.id}: the rope did not tie`); return id; },
    ropeNamed(name) { return [...sim.state.ropes.values()].find(r => r.name === name)?.id; },
    winch(id, dir, seconds) { sim.act({ type: 'winch', id, dir }); run(sim, seconds); sim.act({ type: 'winch', id, dir: 0 }); },
    cut(id) { return sim.act({ type: 'cut', id }); },
    crane(id, slew, seconds, hoist = 0) { sim.act({ type: 'crane', id, slew, hoist }); const c = sim.state.cranes.get(id), was = c.ran; run(sim, seconds); sim.act({ type: 'crane', id, slew: 0, hoist: 0 }); kit.charge((c.ran - was) * tools.crane.perSecond); },
    /** An aimed swing of the ball at a point (the face hit looks along `normal`); crane time is paid. Returns false when the crane refuses. */
    swing(id, at, normal = [0, 0, 0], power = 1) { const c = sim.state.cranes.get(id), was = c.ran; if (!sim.act({ type: 'craneSwing', id, at, normal, power })) return false; for (let i = 0; i < 60 * 30 && c.auto; i++) sim.step(); kit.charge((c.ran - was) * tools.crane.perSecond); return true; },
    wait(seconds) { run(sim, seconds); },
    verdict: () => judge(level, sim.stats()),
  };
  const events = [], refunds = () => { for (const e of sim.drain()) { events.push(e); if (e.type === 'unplaced' && e.refund) kit.refund(e.refund); } };
  api.events = events; api.refunds = refunds;
  await plan(api);
  let t = 0;
  for (; t < maxSeconds; t += 0.5) { run(sim, 0.5); refunds(); const v = api.verdict(); if (v.lost || (sim.quiet >= 1.5 && t > 1)) break; }
  const v = api.verdict(), won = v.won && !v.lost, out = { won, lost: v.lost, stars: stars(level, kit.spent, won), spent: kit.spent, verdict: v, seconds: sim.time, counts: sim.counts, stats: sim.stats(), events };
  sim.destroy();
  return out;
}
