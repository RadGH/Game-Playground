// What the tower games share: building, improving and selling towers, whom a tower shoots at, creatures that run for the gate.
// Modes built on it: defence.js, duel.js, lanes.js
import { ModeWorld } from './base.js'; import { TOWERS, TOWER_STATS, AURA, CELLS, WAYS, SELL, CREEPS, towerType, towerCost, towerName, towerSize } from './towers-data.js';
export class TowerWorld extends ModeWorld {
  onRoad(key) { return key[0] === 'r' && key[1] === ':'; }                // creatures of these goals keep to the road; others take any open way
  // ---- towers ----
  towersOf(p) { return this.list.filter(u => u.tw && u.own === p.id && !u.dead); }
  mayBuild() { return ''; }                                               // why not here, for this player
  raiseTower(p, k, x, y) {
    const T = Object.hasOwn(TOWERS, k) ? TOWERS[k] : null; if (!T) return 'No such tower'; if (!Number.isFinite(x) || !Number.isFinite(y)) return ''; if (T.open && this.site.kind === 'road') return 'Walls are for the open field'; const g = this.grid; [x, y] = g.snap(x, y); const no = this.mayBuild(p, x, y); if (no) return no; if (!g.canBuild(x, y, CELLS)) return 'No room for it there'; if (p.gold < T.cost[0]) return this.take(p, T.cost[0]);
    let busy = false; this.near(x, y, 58, o => { if (!o.bld && !o.fly) busy = true; }); if (busy) return 'Somebody stands there'; const u = this.raiseBuilding(towerType(k, 1), p.id, x, y, { tw: { k, lv: 1, paid: T.cost[0], aim: 'first', at: this.time }, big: towerSize(1) }); if (!this.open(u)) { this.remove(u); return 'That would close the way'; } this.take(p, T.cost[0]); p.built = (p.built ?? 0) + 1; this.emit('built', { id: u.id }); this.auras(); return '';
  }
  // Is there still a way for everybody? Asked after a tower is put into an open field
  open() { for (const w of this.m.ways ?? []) { const D = this.field(w.key), at = (x, y) => { const g = this.grid; let c = g.at(x, y); if (g.block[c]) c = g.nearest(g.now, x, y, 3); return c >= 0 && D[c] < 1e6; }; if (!w.from.every(([x, y]) => at(x, y))) return false; for (const u of this.list) if (!u.dead && !u.fly && u.key === w.key && !at(u.x, u.y)) return false; } return true; }
  mine(p, id) { const u = this.units.get(+id); return u?.tw && u.own === p.id ? u : null; }
  raiseLevel(p, id, to) {
    const u = this.mine(p, id); if (!u) return 'Pick one of your towers'; const w = u.tw; if (w.k === 'wall') return 'A wall stays a wall'; const next = w.lv === 3 ? to === 'a' || to === 'b' ? to : null : typeof w.lv === 'number' ? w.lv + 1 : null; if (!next) return w.lv === 3 ? '' : 'That is as good as it gets'; const c = towerCost(w.k, next), why = this.take(p, c); if (why) return why;
    w.lv = next; w.paid += c; w.at = this.time; u.type = towerType(w.k, next); u.d = this.D[u.type]; u.big = towerSize(next); u.traits = { ...u.d.gift }; u.target = 0; this.restat(u); u.hp = u.max; this.emit('become', { id: u.id }); this.auras(); return '';
  }
  sellPrice(u) { return Math.round(u.tw.paid * (this.time - u.tw.at < 10 && u.tw.lv === 1 ? 1 : SELL)); }
  sellTower(p, id) { const u = this.mine(p, id); if (!u) return 'Pick one of your towers'; const n = this.sellPrice(u); p.gold += n; p.spent -= n; this.emit('gain', { n, x: Math.round(u.x), y: Math.round(u.y) }, p.id); this.remove(u); this.auras(); return ''; }
  towerAct(p, k, c) { if (k === 'tower') return this.raiseTower(p, String(c.v), +c.x, +c.y); if (k === 'better') return this.raiseLevel(p, c.v, c.to); if (k === 'sell') return this.sellTower(p, c.v); if (k === 'aim') { const u = this.mine(p, c.v); if (u && Object.hasOwn(WAYS, c.to)) { u.tw.aim = c.to; u.target = 0; } return ''; } return null; }
  auras() { // banners: only the best one around counts
    const l = this.list.filter(u => u.tw && !u.dead), F = l.filter(u => u.d.aura); for (const u of l) { if (u.d.aura) continue; let a = null; for (const f of F) if (this.ally[f.own][u.own] && Math.hypot(f.x - u.x, f.y - u.y) <= AURA) { const q = f.d.aura; a ??= { dmg: 0, rate: 0, range: 0 }; for (const k in q) a[k] = Math.max(a[k], q[k]); } if (JSON.stringify(a) !== JSON.stringify(u.aura ?? null)) { u.aura = a; this.restat(u); } } }
  boost(u) { return u.tw ? u.aura ?? null : u.grow ?? null; }
  restat(u, fresh) { super.restat(u, fresh); if (u.d.pierce) u.pierce = u.d.pierce; }
  look(u, r) { // a tower picks by its own rule, among what is in reach
    if (!u.tw) return super.look(u, r); let best = null, bs = Infinity; const aim = u.tw.aim; this.near(u.x, u.y, u.range, (t, d) => { if (!this.hostile(u.own, t.own) || !this.canHit(u, t) || d - t.r > u.range) return; const s = aim === 'near' ? d : aim === 'strong' ? -t.max - t.hp * .001 : t.key ? this.leftOf(t) : d + 1e5; if (s < bs) { bs = s; best = t; } }); return best;
  }
  leftOf(t) { return t.order?.x !== undefined && !t.order.f ? Math.hypot(t.x - t.order?.x, t.y - t.order?.y) : this.farFrom(t.key, t.x, t.y); }
  land(u, t, n, x, y, air) { const was = t?.boss5 ? t.stun : null; super.land(u, t, n, x, y, air); if (was !== null) t.stun = was; const c = u.d.chill; if (c) this.near(x, y, u.d.weapon.splash?.[1] ?? 80, o => { if (o.bld || !this.hostile(u.own, o.own) || o.fly && !u.d.weapon.hits.includes('air')) return; const by = o.boss5 ? 1 - (1 - c[0]) * .5 : c[0]; if (!(o.slow > this.time) || o.slowBy >= by) { o.slow = this.time + c[1]; o.slowBy = by; } }); }
  // ---- creatures ----
  // at: {x, y}; key: the goal they run to; k: hp of a plain one in this wave; o: worth, xp, dmg, fight
  creep(type, at, key, hp, o = {}) {
    const C = CREEPS[type], goal = this.m.goals[key][0], u = this.spawn(type, o.own ?? 14, at.x + this.int(-o.wide || -40, o.wide || 40), at.y + this.int(-24, 24), { key, worth: o.worth ?? 0, xp: o.xp ?? 0, grow: { hp: hp * C.hp * (o.share ?? 1) / 100 - 1, dmg: (o.dmg ?? 1) - 1, speed: o.speed ?? 0 }, big: C.size, boss5: C.boss ? 1 : undefined, lane: o.lane, by: o.by, heavy: C.boss ?? 1 });
    if (C.regen) u.regen = u.max * C.regen; u.order = o.fight && !u.fly ? { t: 'attack-move', x: goal[0], y: goal[1], f: key, near: 70 } : { t: 'run', x: goal[0], y: goal[1], f: u.fly && !this.onRoad(key) ? undefined : key, near: 70 }; return u;
  }
  fellTo(t, by) { const C = CREEPS[t.type]; if (t.key && C?.split && !t.through) { const [k, n, s] = C.split; for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = t.x + Math.cos(a) * 30, y = t.y + Math.sin(a) * 30, g = this.grid, ok = g.walkable(x, y), q = this.creep(k, { x: ok ? x : t.x, y: ok ? y : t.y }, t.key, 1, { own: t.own, wide: 4, worth: Math.ceil((t.worth ?? 0) * .15), xp: (t.xp ?? 0) * .12, lane: t.lane, by: t.by, fight: t.order?.t === 'attack-move', dmg: 1 + (t.grow?.dmg ?? 0) }); q.grow.hp = t.max * s / 100 - 1; this.restat(q, true); q.hp = q.max; } } this.creepFell?.(t, by); }
  arrived(u) { u.through = true; this.leak(u); this.remove(u); }
  leak() {}
}
// What the page is told about a tower that is picked: nothing extra, the unit's own row has the numbers
export const towerView = (W, p) => Object.fromEntries(W.towersOf(p).map(u => [u.id, [u.tw.k, u.tw.lv, u.tw.aim, W.sellPrice(u)]]));
export { TOWER_STATS, towerName };
