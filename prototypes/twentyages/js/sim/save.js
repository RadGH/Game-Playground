// Saving a running match. Everything in a World is plain data except what is rebuilt here: the map, the unit tables, the walk grid.
import { World } from './world.js'; import { Grid } from './grid.js'; import { Match } from './match.js'; import { Vision } from './vision.js'; import { useHeroData } from './hero.js'; import * as R from './rules.js';
export const SAVE = 1, SKIP = new Set(['D', 'map', 'grid', 'hash', 'trees', 'treeBox', 'sight', 'diff', 'events']);
// The result can go through structuredClone / v8.serialize as it is (references between units are kept)
export function freeze(match) { const w = match.w, world = {}; for (const k of Object.keys(w)) if (!SKIP.has(k)) world[k] = w[k]; for (const u of [...w.list, ...w.shots.map(s => s.from)]) if (u) u.route = null; return { v: SAVE, at: Date.now(), world, seen: [...match.v.seen], time: w.time }; }
export function thaw(s, { map, units, heroes }) {
  if (s?.v !== SAVE) throw new Error('This save is from another version of the game'); if (heroes) useHeroData(heroes); const w = Object.create(World.prototype); Object.assign(w, s.world, { D: units, map, events: [], hash: Array.from({ length: 96 * 96 }, () => []), trees: map.trees.map((t, i) => ({ i, x: t[0], y: t[1] })), treeBox: new Map(), diff: R.DIFFICULTY[s.world.difficulty] }); w.grid = new Grid(map);
  for (const t of w.trees) { const k = Math.floor((t.x - map.origin[0]) / 512) + ',' + Math.floor((t.y - map.origin[1]) / 512); (w.treeBox.get(k) ?? w.treeBox.set(k, []).get(k)).push(t); }
  const all = new Set([...w.list, ...w.shots.flatMap(q => [q.from, q.t])]); for (const u of all) if (u) u.d = units[u.type]; for (const u of w.list) if (!u.dead && u.d.cells && (u.bld || u.made)) w.grid.place(u.id, u.x, u.y, u.d.cells, !u.d.walkable && !/trap|mine/.test(u.type)); for (const r of w.roads?.values() ?? []) w.grid.setRoad(r[0], r[1], true); for (const u of w.list) if (!u.dead) w.box(u).push(u);
  const m = Object.create(Match.prototype); m.w = w; m.seats = new Map(); m.paused = false; m.v = new Vision(w); m.v.update(); for (const [id, a] of s.seen) m.v.seen.set(id, a); m.v.update(); w.sight = (p, x, y) => m.v.at(p, x, y) === 2; return m;
}
