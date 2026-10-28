// Shared helpers for the M4 (defence) node tests.
import { flat, run, put, hqOf, paint } from './m3-helpers.js';
import { SUB } from '../js/sim/entities.js';

export { flat, run, put, hqOf, paint, SUB };

/** Draw a wall and build it at once (sections up, cells stamped), the way the builders would. */
export function wallNow(sim, pts, opts = {}) {
  const r = sim.send({ t: 'drawWall', pts, ...opts });
  if (!r.ok) throw new Error('wall refused: ' + r.why);
  const W = sim.defence.walls, v = W.get(r.id);
  for (const s of v.sections) buildSection(sim, v, s);
  return v;
}
export function buildSection(sim, v, s) {
  if (s.state !== 'plan') return;
  for (const [res, n] of Object.entries(s.need)) sim.committed[res] = Math.max(0, (sim.committed[res] || 0) - n);
  s.state = 'up'; s.hp = sim.defence.walls.maxHp(); s.need = {}; s.delivered = {};
  // stamp through the same code the builders use: a zero-work patch of the section
  sim.defence.walls.relevel(sim.levels.wall, sim.levels.wall);
}

/** Run until the builders have put every section of every wall up. */
export const buildWalls = (sim, cap = 20000) => run(sim, cap, (s) => s.defence.walls.list().every((v) => v.sections.every((q) => q.state === 'up' || q.state === 'gone')));

/** Count events by name. */
export function tally(evs) { const c = {}; for (const e of evs) c[e.e] = (c[e.e] || 0) + 1; return c; }

/** A nest at (x, y) and a raid from it right away (warn ticks). */
export function raidFrom(sim, x, y, { stage = 1, warn = 20, target = null, members = null } = {}) {
  const n = sim.defence.nests.add(x, y, stage);
  const r = sim.defence.raids.form(n, { warn, target, members });
  return { n, r };
}

/** An enemy of `type` standing at (x, y) as a member of no raid (a guard of nothing). */
export function enemyAt(sim, type, x, y, fields = {}) {
  // a guard needs a nest to belong to: one far off in a corner (its own raid timer is pushed out of the way)
  if (!sim._farNest || sim._farNest.removed) { sim._farNest = sim.defence.nests.add(30, 30, 1); sim._farNest.raidTimer = 1e12; sim._farNest.guardIn = 1e12; }
  return sim.defence.enemies.spawn(type, x, y, { state: 'guard', nest: sim._farNest.id, ...fields });
}
