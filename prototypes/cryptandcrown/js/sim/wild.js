// The Druid: three shapes (the skill decides which), the bear's slam, hail, thunder, the hunt. Mixed into Zone next to cast.js.
import { hyp } from './rng.js'; import { skillOf } from './stats.js'; const R2 = x => +x.toFixed(2), TAU = Math.PI * 2;
export const SHAPE = { last: 7, wolf: .15, bear: .2 };   // seconds a shape stays after its last skill; faster on its feet; less damage taken
export const wild = {
  shift(u, s) {
    const to = s === 'man' ? undefined : s; u.shapeTo = this.time + SHAPE.last; if (to === u.shape) return; u.shape = to; this.emit('shape', u.x, u.y, { u: u.id, s: to });
    const F = u.p.S.flags; if (F.shiftMight) this.give(u, 'shift', 'might', F.shiftMight, 5); if (F.shiftCast) this.give(u, 'shift', 'cast', F.shiftCast, 5); if (F.shiftHeal) this.heal(u, u.max * F.shiftHeal, true); if (F.shiftWard) u.ward = Math.max(u.ward, Math.min(u.max * .3, u.ward + u.max * F.shiftWard));
    if (F.shiftThorns) { const n = skillOf(u.p.S, 'thorns', Math.max(1, u.p.h.ranks.thorns ?? 0)); if (n) for (let i = 0; i < F.shiftThorns; i++) this.bolt(u, { ...n, flags: {} }, u.face + i * TAU / F.shiftThorns, .8); }
  },
  /* a shape wears off by itself, without the gifts of a change */
  shapeTick(u) { if (u.down || this.time > u.shapeTo && !u.act && !u.fly) { u.shape = undefined; this.emit('shape', u.x, u.y, { u: u.id }); } },
  shapeSpeed(u) { return u.shape === 'wolf' ? 1 + SHAPE.wolf + .08 * (u.p.S.flags.shapeMore ?? 0) : 1; },
  shapeTake(u) { return u.shape === 'bear' ? 1 - SHAPE.bear - .06 * (u.p.S.flags.shapeMore ?? 0) : 1; },
  // after a skill that was really cast: what things add to it
  wilded(u, n, at) { const F = n.flags; if (F.clawThorns && (u.clawN = (u.clawN ?? 0) + 1) % F.clawThorns === 0) this.freeCast(u, 'thorns', at); },
  landed(u, n) { if (n.flags.pounceRoots) this.freeCast(u, 'roots', { x: u.x + Math.cos(u.face) * .2, y: u.y + Math.sin(u.face) * .2 }); },
  do_maul(u, n, at, a) {
    const F = n.flags, go = k => { const l = this.inArc(u, a, n.blast, n.arc); this.emit('maul', u.x, u.y, { u: u.id, a: R2(a), r: R2(n.blast), again: k < 1 ? 1 : undefined }); for (const v of l) this.strike(u, v, n, k); if (F.maulWard && l.length) u.ward = Math.max(u.ward, Math.min(u.max * .4, u.ward + u.max * F.maulWard * Math.min(6, l.length))); return l; }, l = go(1);
    if (F.maulAgain) this.later(.42, () => { if (!u.down && this.units.has(u.id)) go(F.maulAgain); }); if (F.maulBolt && l.length) { const q = skillOf(u.p.S, 'thunder', Math.max(1, u.p.h.ranks.thunder ?? 0)); if (q) for (let i = 0; i < Math.min(F.maulBolt, l.length); i++) { const v = l[i]; this.later(.1 + i * .08, () => this.zap(u, q, v.x, v.y)); } }
  },
  // one stroke of lightning out of the sky
  zap(u, n, x, y, k = 1) {
    this.emit('zap', x, y, { r: R2(n.blast) }); const l = []; this.near(x, y, n.blast, 1, v => l.push(v)); for (const v of l) this.strike(u, v, n, k, { from: { x, y } });
    if (n.flags.zapArc && l.length) this.hops(u, { ...n, id: 'zaparc', chains: n.flags.zapArc, forks: 0, hop: 6, fade: .1, flags: {} }, l[0], new Set(l.map(v => v.id)), n.flags.zapArc, .6); return l;
  },
  sky(u, n, k, spread = .07) {
    const l = []; this.near(u.x, u.y, n.reach, 1, v => { if (v.wake || hyp(v.x - u.x, v.y - u.y) < 7) l.push(v); }); for (let i = 0; i < k; i++) { const v = l.length ? l.splice(this.rng.int(0, l.length - 1), 1)[0] : null; if (!v && (i > 1 || n.ult)) break; const a = this.rng.range(0, TAU), x = v ? v.x : u.x + Math.cos(a) * 3, y = v ? v.y : u.y + Math.sin(a) * 3, go = () => this.zap(u, n, v && !v.dead ? v.x : x, v && !v.dead ? v.y : y); this.later(i * spread, go); if (n.flags.thunderAgain && this.rng.chance(n.flags.thunderAgain)) this.later(i * spread + .35, go); }
  },
  do_thunder(u, n) { this.sky(u, n, n.strikes); },
  do_ice(u, n, at) {
    const g = n.flags.iceWith ? u : this.within(u, at, n.range), R = this.rng, k = .4; this.emit('sky', g.x, g.y, { u: n.flags.iceWith ? u.id : undefined, r: R2(n.field), dur: R2(n.dur + k), l: 'ice' });
    for (let i = 0; i < n.count; i++) this.later(.1 + i / n.count * n.dur, () => { if (n.flags.iceWith && (u.down || !this.units.has(u.id))) return; const l = []; if (i % 2) this.near(g.x, g.y, n.field, 1, v => l.push(v)); const v = l.length ? R.pick(l) : null, a = R.range(0, TAU), r = Math.sqrt(R.f()) * n.field, x = v ? v.x : g.x + Math.cos(a) * r, y = v ? v.y : g.y + Math.sin(a) * r; this.emit('fall', x, y, { t: k, r: R2(n.blast), l: 'ice' }); this.later(k, () => { const c = this.burstAt(u, n, x, y, n.blast, 'ice'); if (c && n.flags.iceMana) this.mana(u, n.flags.iceMana); }); });
  },
  do_hunt(u, n) {
    const d = u.hunt = { until: this.time + n.dur }; this.emit('hunt', u.x, u.y, { u: u.id, dur: R2(n.dur) }); for (let i = 0; i < n.max; i++) { const a = i * TAU / n.max; this.later(.1 + i * .07, () => { if (!u.p.gone && u.p.zone === this) this.minion(u, 'packwolf', u.x + Math.cos(a) * 2.2, u.y + Math.sin(a) * 2.2, { n, until: d.until }); }); }
    this.give(u, 'hunt', 'might', n.boon, n.dur); for (let i = 1; i <= n.dur; i++) this.later(i, () => { if (u.hunt === d && !u.down && this.units.has(u.id)) this.sky(u, n, n.strikes, .12); });
  },
};
