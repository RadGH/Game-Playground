// What this page knows about the match: units with smooth positions, the player's own numbers, sight. Fed by frames.
import { unpack, stretch, STEP } from '../net/pack.js';
import { Grid } from '../sim/grid.js';
import { isHall } from '../sim/building.js'; import { joined } from '../sim/lines.js';
const TAU = Math.PI * 2;
export class State {
  constructor(map, defs) { this.map = map; this.defs = defs; this.units = new Map(); this.ghosts = new Map(); this.me = null; this.all = null; this.info = new Map(); this.slot = 0; this.time = 0; this.grid = new Grid(map); this.n = map.w - 1; this.events = []; this.lastAt = 0; this.gap = 100; this.roads = []; this.drops = []; }
  take(u8, now) {
    const { json: j, rows } = unpack(u8); if (j.hello) { this.slot = j.hello.slot; this.hello = j.hello; this.units.clear(); this.info.clear(); this.fresh = true; } this.n0 = j.n; this.time = j.n / 10; const dt = now - this.lastAt; if (dt < 500) this.gap += (Math.max(50, dt) - this.gap) * .1; this.lastAt = now;
    if (j.sight) { this.sight = stretch(j.sight, this.n * this.n); this.newSight = true; } for (const a of j.add ?? []) { let u = this.units.get(a.i); const d = this.defs[a.t]; if (!u) { u = { id: a.i, born: now, clip: 'idle', clipAt: now, flash: 0, hits: 0 }; this.units.set(a.i, u); this.ghosts.delete(a.i); } if (u.own !== undefined && u.own !== a.o) u.own = a.o; const was = u.site; Object.assign(u, { type: a.t, d, own: a.o, max: a.m, level: a.lv, big: a.big, hero: a.hero, boss: a.boss, q: a.q, band: a.band, nm: a.nm, ward: a.ward, site: !!a.site, unseen: a.un, bld: !!d.building, fly: d.move === 'fly' || d.move === 'hover' && d.speed > 300 }); u.r = u.bld ? d.cells * 16 : Math.max(14, d.radius || 14); if (was && !u.site) u.done = now; }
    for (const [id, qx, qy, f, hp, doing, x] of rows) { const u = this.units.get(id); if (!u) continue; const X = this.map.origin[0] + qx * STEP, Y = this.map.origin[1] + qy * STEP, F = f / 255 * TAU; if (u.x === undefined || Math.hypot(X - u.x, Y - u.y) > 400) { u.px = X; u.py = Y; u.pf = F; u.dx = X; u.dy = Y; u.df = F; if (u.bld) { this.grid.place(id, X, Y, u.d.cells, !u.d.walkable && u.type !== 'road'); u.placed = true; } } else { u.px = u.dx; u.py = u.dy; u.pf = u.df; } u.x = X; u.y = Y; u.f = F; u.at = now; if (u.hp !== undefined && hp < u.hp) u.hurt = now; u.hp = hp; if (doing !== u.doing) { u.doing = doing; u.since = now; } u.flags = x; }
    for (const id of j.bye ?? []) { const u = this.units.get(id); if (!u) continue; this.units.delete(id); this.info.delete(id); const dead = j.ev?.find(e => (e.type === 'die' || e.type === 'gone') && e.id === id); if (u.bld && !dead && u.own !== this.slot) this.ghosts.set(id, u); else { if (u.placed) this.grid.lift(id, u.x, u.y, u.d.cells); if (dead?.type === 'die') this.events.push({ type: 'corpse', u, now }); } }
    if (j.drops) this.drops = j.drops; for (const r of j.roads ?? []) this.road(...r); if (j.me) { const o = this.me?.offers; this.me = j.me; if (!j.me.offers) this.me.offers = o ?? []; } if (j.all) this.all = j.all; for (const id in j.info ?? {}) this.info.set(+id, j.info[id]); for (const e of j.ev ?? []) { if (e.type === 'road') this.road(e.x, e.y); if (e.type === 'become') { const u = this.units.get(e.id); if (u) u.done = now; } this.events.push(e); }
    if (this.newSight) for (const [id, g] of this.ghosts) { const i = Math.floor((g.x - this.map.origin[0]) / 128), k = Math.floor((g.y - this.map.origin[1]) / 128); if (this.sight[k * this.n + i] === 2) { this.ghosts.delete(id); this.grid.lift(id, g.x, g.y, g.d.cells); } }
  }
  // ---- work on the ground: planned pieces (a whole road or wall counts as one) and half-built sites ----
  group(id) { const all = this.me?.plans ?? [], q = all.find(z => z[0] === id); if (!q) return null; const same = all.filter(z => z[1] === q[1]), list = joined(same.map(z => [z[2], z[3]]), same.indexOf(q), this.defs[q[1]].cells * 32 + 8).map(i => same[i]), x = list.reduce((s, z) => s + z[2], 0) / list.length, y = list.reduce((s, z) => s + z[3], 0) / list.length, mid = list.reduce((a, z) => Math.hypot(z[2] - x, z[3] - y) < Math.hypot(a[2] - x, a[3] - y) ? z : a); return { type: q[1], id: mid[0], ids: list.map(z => z[0]), x: mid[2], y: mid[3], left: list.every(z => !z[4]) }; }
  planAt(x, y) { const q = this.me?.plans?.find(z => { const r = this.defs[z[1]].cells * 16 + 6; return Math.abs(z[2] - x) <= r && Math.abs(z[3] - y) <= r; }); return q ? this.group(q[0]) : null; }
  waiting() { // what nobody is building or on the way to
    const out = [], done = new Set(); for (const q of this.me?.plans ?? []) { if (q[4] || done.has(q[0])) continue; const g = this.group(q[0]); for (const i of g.ids) done.add(i); if (g.left) out.push(g); } for (const u of this.units.values()) if (u.site && u.own === this.slot && this.info.get(u.id)?.site?.[2] === 0 && !(/road|wall/.test(u.type) && this.me?.plans?.some(z => z[1] === u.type && Math.abs(z[2] - u.x) <= 72 && Math.abs(z[3] - u.y) <= 72))) out.push({ type: u.type, on: u.id, id: u.id, x: u.x, y: u.y, left: true }); return out;
  }
  idle() { return this.mine().filter(u => u.type === 'worker' && u.doing === 0 && this.info.has(u.id) && !this.info.get(u.id).or); }
  road(x, y) { this.grid.setRoad(x, y, true); this.roads.push([x, y]); }
  smooth(now) { for (const u of this.units.values()) { if (u.x === undefined) continue; if (u.bld) { u.dx = u.x; u.dy = u.y; u.df = u.f; continue; } const k = Math.min(1.25, (now - u.at) / this.gap), s = now - u.at > this.gap * 3 ? 1 : k; u.dx = u.px + (u.x - u.px) * s; u.dy = u.py + (u.y - u.py) * s; let d = u.f - u.pf; d -= Math.round(d / TAU) * TAU; u.df = u.pf + d * Math.min(1, k); if (s === 1 && now - u.at > this.gap * 3) { u.px = u.x; u.py = u.y; u.pf = u.f; } } }
  mine() { return [...this.units.values()].filter(u => u.own === this.slot); }
  rules(i) { return i === this.slot || !!this.player(i)?.lent; }      // whose units answer to this player
  hero() { return this.me?.h && this.units.get(this.me.h.unit); }
  player(i) { return this.all?.players.find(p => p.id === i); }
  friend(i) { return i === this.slot || !!this.player(i)?.ally; }
  hostile(i) { return i >= 12 && i !== 15 || (i < 12 && !this.friend(i)); }
  hall() { return this.mine().find(u => isHall(u.type) && !u.site); }
}
