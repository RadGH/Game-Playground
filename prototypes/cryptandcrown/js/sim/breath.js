// The Monk: breath that strikes fill and two skills spend, the bell, the blows that come all at once. Mixed into Zone next to cast.js.
import { hyp } from './rng.js'; import { skillOf } from './stats.js'; const R2 = x => +x.toFixed(2);
export const breath = {
  breathe(u, k) { if (!u.p?.S.breath || !k) return; const n = Math.max(0, Math.min(u.p.S.breath, (u.breath ?? 0) + k)); if (n === u.breath) return; u.breath = n; this.emit('breath', u.x, u.y, { u: u.id, n, full: n >= u.p.S.breath ? 1 : undefined }); },
  exhale(u, n) { const k = u.breath ?? 0; if (k) this.breathe(u, Math.min(k, n.flags.keepBreath ?? 0) - k); return k; },
  // after every strike with staff or foot
  struck(u, n, c, at, o) {
    const F = n.flags; this.chime(u); if (n.id === 'fists') { if (c) this.breathe(u, 1 + (F.breathMore && this.rng.chance(F.breathMore) ? 1 : 0)); if (F.fistPalm && !o?.free && (u.palmN = (u.palmN ?? 0) + 1) % F.fistPalm === 0) this.freeCast(u, 'palm', at); }
    if (n.id === 'sweep') { if (F.sweepBreath) this.breathe(u, Math.floor(c / F.sweepBreath)); if (F.sweepAgain && !o?.again) this.later(.24, () => { if (!u.down) this.do_spin(u, { ...n, dmg: n.dmg * F.sweepAgain }, null, 0, { again: 1 }); }); }
    if (n.id === 'kick') { if (F.kickBreath && c) this.breathe(u, F.kickBreath); if (F.kickStun) this.near(u.x, u.y, n.blast, 1, v => this.stun(v, F.kickStun)); if (F.kickSweep) this.freeCast(u, 'sweep', { x: u.x + Math.cos(u.face), y: u.y + Math.sin(u.face) }); }
  },
  do_seven(u, n) {
    const F = n.flags, c = this.exhale(u, n) + 1 + (F.sevenMore ?? 0), gap = Math.min(.085, .7 / c); for (let i = 0; i < c; i++) this.later(i * gap, () => {
      if (u.down || !this.units.has(u.id)) return; const last = i === c - 1, a = u.face, l = this.inArc(u, a, n.blast, n.arc), q = last ? { ...n, stun: 1, crit: F.lastCrit ? 1 : n.crit } : n; this.emit('blow', u.x, u.y, { u: u.id, a: R2(a), r: R2(n.blast), i: i % 2, last: last ? 1 : undefined }); for (const v of l) this.strike(u, v, q, 1 + (F.ramp ?? 0) * i); this.chime(u); if (last && F.sevenPalm) this.freeCast(u, 'palm', { x: u.x + Math.cos(a) * 4, y: u.y + Math.sin(a) * 4 }); });
  },
  do_calm(u, n) { const F = n.flags, k = this.exhale(u, n); this.do_heal(u, { ...n, heal: n.heal * (1 + k * .5) }); if (F.calmClean) this.friends(u.x, u.y, n.blast, v => { for (const q of ['slow', 'chill', 'freeze', 'root', 'stun']) v.st[q] = 0; }); if (F.calmBells) for (const f of this.fields) if (f.k === 'bell' && f.u === u) { f.rung = -9; this.ring(f); } },
  // ---- the bell: a field that does nothing until somebody strikes near it
  do_bell(u, n, at) { const g = this.within(u, at, n.range), s = this.grid.spot(g.x, g.y, .6), l = this.fields.filter(f => f.k === 'bell' && f.u === u); while (l.length >= n.count) { const f = l.shift(); f.until = 0; this.emit('bellend', f.x, f.y, { id: f.id }); } const f = this.field({ k: 'bell', x: s.x, y: s.y, r: n.blast, dur: n.dur, every: n.every, u, n: { ...n, blast: 0 } }); f.next = Infinity; f.rung = this.time; this.later(.3, () => this.ring(f)); },
  chime(u) { for (const f of this.fields) if (f.k === 'bell' && f.u === u && hyp(f.x - u.x, f.y - u.y) < f.r + .5) this.ring(f); },
  ring(f) { if (f.until <= this.time || (f.rung ?? -9) + f.every > this.time) return; f.rung = this.time; const { u, n } = f, l = []; this.emit('chime', f.x, f.y, { id: f.id, r: R2(f.r) }); this.near(f.x, f.y, f.r, 1, v => l.push(v)); for (const v of l) this.strike(u, v, n, 1, { from: f }); if (n.flags.bellChain && l.length) { const v = this.rng.pick(l); this.hops(u, { ...n, id: 'bellarc', dtype: 'lightning', chains: n.flags.bellChain, forks: 0, hop: 6, fade: .1, flags: {} }, v, new Set([v.id]), n.flags.bellChain, .5); } },
  // a blow turned aside goes back
  palmBack(u, src, k) { if ((u.blockAt ?? 0) > this.time) return; u.blockAt = this.time + .4; const n = skillOf(u.p.S, 'palm', Math.max(1, u.p.h.ranks.palm ?? 0)); if (n) this.bolt(u, { ...n, dmg: u.p.S.power * k, flags: {} }, Math.atan2(src.y - u.y, src.x - u.x)); },
};
