// Going unseen, stepping from one enemy to the next, poison all at once, the twin. Mixed into Zone next to cast.js.
import { hyp } from './rng.js'; const R2 = x => +x.toFixed(2), AILS = ['poison', 'bleed', 'burn'];
export const shade = {
  // ---- a dance: a row of short flights (u.fly), a strike at the end of each. f.left = strikes still to come, this one included
  do_dance(u, n, at) {
    const sx = u.x, sy = u.y, ok = v => this.grid.sees(sx, sy, v.x, v.y), g = this.within(u, at, n.range); let v = at.v && hyp(at.v.x - sx, at.v.y - sy) < n.range + 2 && ok(at.v) ? at.v : this.closest(g.x, g.y, 3.5, 1, ok);
    if (!v && n.id === 'dance') v = this.closest(sx, sy, n.range, 1, ok); if (n.flags.stepVial && n.id === 'step') this.freeCast(u, 'vial', { x: sx, y: sy });
    if (v) return this.danceTo(u, n, v, n.strikes, new Set(), 1); if (n.id === 'dance') { this.mana(u, n.cost); return; } const a = Math.atan2(g.y - sy, g.x - sx), to = { x: sx, y: sy }; for (let d = hyp(g.x - sx, g.y - sy); d > .4; d -= .4) { const x = sx + Math.cos(a) * d, y = sy + Math.sin(a) * d; if (this.grid.free(x, y, .42)) { to.x = x; to.y = y; break; } } this.dash(u, to, a, { n, soft: 1 }); this.danceEnd(u, n);
  },
  dash(u, to, a, f) { const d = hyp(to.x - u.x, to.y - u.y), T = .05 + d * .011; u.fly = { sx: u.x, sy: u.y, x: to.x, y: to.y, t: 0, T, ...f }; u.safe = Math.max(u.safe, this.time + T + .12); u.face = a; this.emit('leap', u.x, u.y, { u: u.id, to: [R2(to.x), R2(to.y)], q: R2(T), g: 3, a: R2(a) }); },
  danceTo(u, n, v, left, got, m) {
    const a = Math.atan2(v.y - u.y, v.x - u.x), r = v.r + .7, free = (x, y) => this.grid.free(x, y, .42) && this.grid.clear(v.x, v.y, x, y, .1), to = free(v.x + Math.cos(a) * r, v.y + Math.sin(a) * r) ? { x: v.x + Math.cos(a) * r, y: v.y + Math.sin(a) * r } : free(v.x - Math.cos(a) * r, v.y - Math.sin(a) * r) ? { x: v.x - Math.cos(a) * r, y: v.y - Math.sin(a) * r } : { x: u.x, y: u.y };
    got.add(v.id); this.dash(u, to, Math.atan2(v.y - to.y, v.x - to.x), { n, on: v, left, got, m });
  },
  danceOn(u, f) {
    const { n, on: v } = f, F = n.flags; u.fly = null; u.face = Math.atan2(v.y - u.y, v.x - u.x); if (!v.dead) { this.emit('cut', v.x, v.y, { a: R2(u.face), d: n.dtype }); this.strike(u, v, n, f.m); if (F.danceHeal) this.heal(u, u.max * F.danceHeal); } if (f.left <= 1 || u.down) return this.danceEnd(u, n);
    const ok = q => !f.got.has(q.id) && this.grid.sees(u.x, u.y, q.x, q.y); let w = this.closest(u.x, u.y, n.hop, 1, ok); if (!w) { f.got = new Set(v.dead ? [] : [v.id]); w = this.closest(u.x, u.y, n.hop, 1, ok) ?? (v.dead ? null : v); } if (w) this.danceTo(u, n, w, f.left - 1, f.got, f.m * (1 + (F.ramp ?? 0))); else this.danceEnd(u, n);
  },
  danceEnd(u, n) { const F = n.flags; if (F.hopHaste) this.give(u, 'hop', 'haste', F.hopHaste, 3); if (F.danceKnives) this.freeCast(u, 'knives', { x: u.x + Math.cos(u.face) * 4, y: u.y + Math.sin(u.face) * 4 }); },
  // ---- unseen
  hidden(u) { return (u.st.unseen ?? 0) > this.time; },
  hide(u, t) { u.st.unseen = this.time + t; for (const v of this.list) if (v.team && v.to === u && v.rank < 4) { v.to = null; v.tgt = undefined; } this.emit('hide', u.x, u.y, { u: u.id, dur: R2(t) }); },
  do_vanish(u, n) { const F = n.flags; u.ambush = { k: n.boon, crit: F.hideCrit, until: this.time + n.dur }; this.hide(u, n.dur); this.give(u, 'hide', 'haste', F.hideFast, n.dur); if (F.hideHeal) this.heal(u, u.max * F.hideHeal, true); if (F.hopMud) this.near(u.x, u.y, 4, 1, v => { v.st.slow = Math.max(v.st.slow ?? 0, this.time + F.hopMud); }); },
  // the first strike out of the dark, with everybody it hits at once
  ambushed(u, n, o) { const q = u.ambush; if (q.until < this.time) { u.ambush = null; return null; } if (n.kind === 'vial' || o.from?.master || u.storm?.until > this.time) return null; if (!q.hit) { q.hit = 1; q.until = this.time + .25; u.st.unseen = 0; this.emit('seen', u.x, u.y, { u: u.id }); } return q; },
  // ---- poison
  do_vial(u, n, at) { const g = this.within(u, at, n.range), F = n.flags, l = [[g.x, g.y, 1]]; if (F.vials) for (let i = 0; i < F.vials; i++) { const a = u.face + Math.PI / 2 + i * Math.PI, d = n.blast * 1.05; l.push([g.x + Math.cos(a) * d, g.y + Math.sin(a) * d, .65]); } for (const [x, y, k] of l) { this.emit('lob', u.x, u.y, { u: u.id, to: [R2(x), R2(y)], t: .36 }); this.later(.36, () => this.field({ k: 'vial', x, y, r: n.blast * k, dur: n.dur, every: n.every, u, n: { ...n, blast: 0 } })); } },
  do_pop(u, n, at) {
    const g = this.within(u, at, n.range), F = n.flags, l = [], T = this.time; this.emit('ring', g.x, g.y, { r: R2(n.blast), d: 'poison', l: 'pop' }); this.near(g.x, g.y, n.blast, 1, v => l.push(v)); let got = 0; for (const v of l) {
      let sum = 0; const sick = v.st.poison?.length; for (const k of AILS) { const s = v.st[k]; if (!s?.length) continue; for (const x of s) { sum += x.dps * Math.max(0, x.until - T); if (F.popKeep) x.dps *= F.popKeep; } if (!F.popKeep) v.st[k] = []; } if (sick && F.popSpread) { const x = { dps: n.dmg * .25, until: T + 5, src: u, n }; this.near(v.x, v.y, 3, 1, w => { if (w !== v && !l.includes(w)) (w.st.poison ??= []).push({ ...x }); }); }
      this.emit('pop', v.x, v.y, { k: Math.min(3, sum / (n.dmg || 1)) | 0 }); got++; this.strike(u, v, { ...n, dmg: n.dmg + sum * F.popShare, ail: F.popKeep ? n.ail : {} }, 1, { from: g }); } if (F.popHeal && got) this.heal(u, u.max * F.popHeal * Math.min(10, got), true);
  },
  do_twin(u, n) { const old = [...this.units.values()].filter(v => v.master === u && v.skill === n.id && !v.dead); for (const v of old) { v.dead = true; this.units.delete(v.id); } for (let i = 0; i < n.max; i++) { const a = u.face + (i ? -1 : 1) * 1.1; this.minion(u, 'twin', u.x + Math.cos(a) * 1.3, u.y + Math.sin(a) * 1.3, { n, until: this.time + n.dur }); } },
};
