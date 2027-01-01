// Skills of those who fight close up: blows, spins, jumps, roars. Mixed into Zone next to cast.js.
import { hyp } from './rng.js'; import { skillOf } from './stats.js'; import { DT } from './zone.js';
const off = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), R2 = x => +x.toFixed(2);
export const steel = {
  big(u) { return (u.giant?.until ?? 0) > this.time; },
  reach(u, n) { return n.blast * (this.big(u) ? 1.3 : 1); },
  // everybody in a piece of pie in front of x, y; what can be broken breaks too
  inArc(u, a, r, arc) { const l = []; this.near(u.x, u.y, r, 1, (v, d) => { const q = hyp(v.x - u.x, v.y - u.y); if (arc > 6 || d < .25 || off(Math.atan2(v.y - u.y, v.x - u.x) - a) < arc / 2 + Math.asin(Math.min(1, v.r / Math.max(q, v.r)))) l.push(v); }); for (const t of this.things.values()) if (t.k === 'break' && hyp(t.x - u.x, t.y - u.y) < r + .4 && (arc > 6 || off(Math.atan2(t.y - u.y, t.x - u.x) - a) < arc / 2 + .3)) this.smash(t, u); return l; },
  mana(u, k) { u.mana = Math.min(u.p.S.manaFree, u.mana + k); },
  do_melee(u, n, at, a, o) {
    const F = n.flags, r = this.reach(u, n), go = (k, side) => { const l = this.inArc(u, a, r, n.arc); this.emit('slash', u.x, u.y, { u: u.id, a: R2(a), r: R2(r), w: R2(n.arc), d: n.dtype, b: n.id === 'hew' ? 1 : undefined, s: side }); for (const v of l) { this.strike(u, v, n, k); if (n.gain) this.mana(u, n.gain); if (F.hackHeal) this.heal(u, u.max * F.hackHeal); } if (F.splash && l.length) { const c = l.sort((p, q) => hyp(p.x - at.x, p.y - at.y) - hyp(q.x - at.x, q.y - at.y))[0]; this.near(c.x, c.y, 2.6, 1, v => { if (!l.includes(v)) this.strike(u, v, n, k * F.splash, { from: c, quiet: false }); }); this.emit('boom', c.x, c.y, { r: 2.6, d: n.dtype, l: 'dust' }); } return l; };
    go(1, u.hand = u.hand ? 0 : 1); if (F.second) this.later(.16, () => { if (!u.down) go(F.second, u.hand ? 0 : 1); }); if (F.hewSlam && !o?.free) this.freeCast(u, 'slam', at, F.hewSlam);
  },
  do_spin(u, n) {
    const F = n.flags, r = this.reach(u, n), l = this.inArc(u, 0, r, 7); this.emit('spin', u.x, u.y, { u: u.id, r: R2(r), q: R2(n.cast) }); for (const v of l) this.strike(u, v, n, 1); if (F.spinMana) this.mana(u, F.spinMana * Math.min(5, l.length)); if (F.pullIn) this.near(u.x, u.y, r + 3, 1, v => { if (v.rank < 4) { const d = hyp(u.x - v.x, u.y - v.y) || 1, k = Math.min(F.pullIn, Math.max(0, d - 1)); this.grid.step(v, (u.x - v.x) / d * k, (u.y - v.y) / d * k); } });
    u.turns = (u.turns ?? 0) + 1; if (F.spinAxe && u.turns % F.spinAxe === 0) { const q = skillOf(u.p.S, 'axe', Math.max(1, u.p.h.ranks.axe ?? 0)), t = this.closest(u.x, u.y, 11, 1, v => this.grid.sees(u.x, u.y, v.x, v.y)); if (q && t) this.bolt(u, { ...q, flags: { ...q.flags, back: 0 } }, Math.atan2(t.y - u.y, t.x - u.x), .7); } if (F.scorch && (u.burnAt ?? 0) < this.time) { u.burnAt = this.time + .9; this.field({ k: 'scorch', x: u.x, y: u.y, r: 1.9, dur: 3, every: .5, u, n: { ...n, dtype: 'fire', ail: {}, flags: {} }, mult: F.scorch }); }
  },
  do_slam(u, n, at, a) {
    const F = n.flags, arc = F.round ? 7 : n.arc, r = this.reach(u, n) * (F.round ? .55 : 1), x = u.x, y = u.y, go = k => { this.emit('crack', x, y, { a: R2(a), r: R2(r), w: R2(arc) }); for (const v of this.inArc({ x, y, hero: 1, p: u.p, id: u.id }, a, r, arc)) this.strike(u, v, n, k, { from: { x, y } }); }; go(1); if (F.after) this.later(1, () => go(F.after));
  },
  do_leap(u, n, at) {
    const g = this.within(u, at, n.range), sx = u.x, sy = u.y; let to = { x: sx, y: sy }; for (let k = 1; k > .05; k -= .07) { const x = sx + (g.x - sx) * k, y = sy + (g.y - sy) * k; if (this.grid.free(x, y, .45)) { to = { x, y }; break; } } const t = .28 + hyp(to.x - sx, to.y - sy) * .022; u.fly = { sx, sy, ...to, t: 0, T: t, n }; u.safe = Math.max(u.safe, this.time + t + .05); u.face = Math.atan2(g.y - sy, g.x - sx); this.emit('leap', sx, sy, { u: u.id, to: [R2(to.x), R2(to.y)], q: R2(t) });
  },
  flyTick(u) { const f = u.fly; f.t += DT; const k = Math.min(1, f.t / f.T); u.x = f.sx + (f.x - f.sx) * k; u.y = f.sy + (f.y - f.sy) * k; if (k < 1) return; u.fly = null; const n = f.n, F = n.flags, c = this.burstAt(u, n, u.x, u.y, this.reach(u, n), 'dust'); if (F.landWard && c) u.ward = Math.min(u.max, u.ward + u.max * F.landWard * Math.min(4, c)); if (F.landFree && c >= F.landFree) this.mana(u, n.cost); if (F.leapRoar) this.freeCast(u, 'roar', u); },
  // a gift for a while, one of each name
  give(u, by, k, v, dur) { u.buffs = (u.buffs ?? []).filter(b => b.by !== by + k); u.buffs.push({ k, v, by: by + k, until: this.time + dur }); },
  do_shout(u, n) {
    const F = n.flags, l = [], foes = []; this.emit('roar', u.x, u.y, { u: u.id, r: R2(n.blast) }); for (const v of this.list) if (!v.team && !v.dead && !v.down && hyp(v.x - u.x, v.y - u.y) < n.blast + 4) l.push(v); for (const v of l) { this.give(v, 'roar', 'might', n.boon, n.dur); if (F.roarFast) { this.give(v, 'roar', 'haste', F.roarFast, n.dur); this.give(v, 'roar', 'cast', F.roarFast, n.dur); } if (F.roarWard) v.ward = Math.max(v.ward ?? 0, v.max * F.roarWard); this.emit('mend', v.x, v.y, { to: v.id, roar: 1 }); }
    this.near(u.x, u.y, n.blast, 1, v => foes.push(v)); for (const v of foes) { if (!v.wake) this.wakePack(v); v.st.slow = this.time + 3; if (F.roarStun && v.rank < 4) { this.stun(v, F.roarStun); const k = Math.atan2(v.y - u.y, v.x - u.x); v.kx = Math.cos(k) * 8; v.ky = Math.sin(k) * 8; } } if (F.roarMana) this.mana(u, F.roarMana * Math.min(8, foes.length));
  },
  stun(v, t) { if (v.rank === 4 || (v.st.steady ?? 0) > this.time) return; v.st.stun = this.time + t; v.st.steady = v.st.stun + 1.2; v.act = null; },
  do_grit(u, n) { u.grit = { until: this.time + n.dur, cut: n.cut, n, held: 0 }; this.emit('armor', u.x, u.y, { u: u.id, dur: n.dur, l: 'grit' }); if (n.flags.gritBurst) { const g = u.grit; this.later(n.dur, () => { if (u.grit === g && !u.down && g.held > 0) this.burstAt(u, { ...n, dmg: Math.min(g.held * n.flags.gritBurst, u.p.S.power * 8), dtype: 'physical', flags: {}, ail: {} }, u.x, u.y, 4.5, 'dust'); }); } },
  do_giant(u, n) { const F = n.flags; u.giant = { until: this.time + n.dur, n }; this.give(u, 'giant', 'might', n.boon, n.dur); if (F.giantWard) u.ward = Math.max(u.ward, u.max * F.giantWard); this.emit('giant', u.x, u.y, { u: u.id, dur: n.dur }); this.emit('roar', u.x, u.y, { u: u.id, r: 6 }); if (F.quake) { const g = u.giant; for (let i = 1; i <= n.dur; i++) this.later(i, () => { if (u.giant === g && !u.down && this.units.has(u.id)) { const q = { ...n, dmg: u.p.S.power * F.quake, dtype: 'physical', crit: u.p.S.crit, critx: u.p.S.critx, flags: {}, ail: {} }; this.burstAt(u, q, u.x, u.y, 4, 'dust'); } }); } },
};
