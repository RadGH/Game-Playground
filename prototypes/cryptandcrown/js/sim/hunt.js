// Arrows from the sky, traps, leaps backwards. Mixed into Zone next to cast.js.
import { hyp } from './rng.js'; import { skillOf } from './stats.js';
const TAU = Math.PI * 2, R2 = x => +x.toFixed(2);
export const hunt = {
  // ---- arrows that come down
  pin(v, t) { if (t) v.st.slow = Math.max(v.st.slow ?? 0, this.time + t); },
  do_hail(u, n, at) {
    const g = this.within(u, at, n.range), R = this.rng; this.emit('sky', g.x, g.y, { r: R2(n.field), dur: n.dur + .5, l: 'hail' });
    for (let i = 0; i < n.count; i++) this.later(.15 + i / n.count * n.dur, () => { let x, y; const l = []; if (n.flags.seek) this.near(g.x, g.y, n.field + 2, 1, v => l.push(v)); if (l.length) { const v = R.pick(l); x = v.x; y = v.y; } else { const a = R.range(0, TAU), r = Math.sqrt(R.f()) * n.field; x = g.x + Math.cos(a) * r; y = g.y + Math.sin(a) * r; } this.emit('fall', x, y, { t: .35, r: R2(n.blast), l: 'arrows', d: n.dtype }); this.later(.35, () => { const hit = []; this.near(x, y, n.blast, 1, v => hit.push(v)); for (const v of hit) { this.strike(u, v, n, 1, { from: { x, y } }); this.pin(v, n.flags.pin); } for (const t of this.things.values()) if (t.k === 'break' && hyp(t.x - x, t.y - y) < n.blast) this.smash(t, u); }); });
  },
  do_storm(u, n) {
    const night = n.id === 'night', winds = n.id === 'winds', d = u.storm = { until: this.time + n.dur }, k = Math.round(n.dur / n.every), R = this.rng; this.emit('storm', u.x, u.y, { u: u.id, dur: R2(n.dur), r: R2(n.blast), l: night ? 'night' : winds ? 'winds' : undefined }); if (night) this.hide(u, n.dur);
    for (let i = 0; i < k; i++) this.later(i * n.every, () => { if (u.storm !== d || u.down || !this.units.has(u.id)) return; const l = []; this.near(u.x, u.y, n.blast, 1, v => { if (v.wake) l.push(v); }); if (winds) { if (i % 2) this.breathe(u, 1); if (n.flags.windCover) { u.st.cover = this.time + .4; u.coverBy = n.flags.windCover; } for (const v of l) { const d = hyp(u.x - v.x, u.y - v.y); if (v.rank < 4 && d > 2) this.grid.step(v, (u.x - v.x) / d * .55, (u.y - v.y) / d * .55); } } for (let j = 0; j < n.strikes; j++) { const v = l.length ? l.splice(R.int(0, l.length - 1), 1)[0] : null, a = R.range(0, TAU), r = Math.sqrt(R.f()) * n.blast; if (!v && (night || winds || j > 1)) break; if (night || winds) { this.emit('cut', v.x, v.y, { a: R2(a), d: n.dtype, l: winds ? 'wind' : undefined }); this.strike(u, v, n, 1, { from: u }); continue; } const x = v ? v.x : u.x + Math.cos(a) * r, y = v ? v.y : u.y + Math.sin(a) * r; this.emit('fall', x, y, { t: .3, r: .5, l: 'arrows', d: n.dtype, n: 2 }); if (v) this.later(.3, () => { if (!v.dead) { this.strike(u, v, n, 1, { from: u }); this.pin(v, n.flags.pin); } }); } });
  },
  // ---- traps: things on the ground that wait
  do_trap(u, n, at) { const g = this.within(u, at, n.range); if (n.id === 'mines') { this.layMines(u, n, g.x, g.y, n.flags.lay); return; } this.layTrap(u, n, g.x, g.y); },
  layTrap(u, n, x, y) {
    const s = this.grid.spot(x, y, .3), l = u.traps = (u.traps ?? []).filter(t => this.things.get(t.id) === t); while (l.length >= n.count) this.gone(l.shift()); const t = this.thing({ k: 'trap', x: R2(s.x), y: R2(s.y), g: n.id === 'mines' ? 2 : n.flags.scorch ? 1 : 0, u, n, at: this.time + .4, until: this.time + 90, left: n.flags.trapAgain ? 2 : 0 }); l.push(t); this.emit('set', t.x, t.y, { id: t.id, g: t.g, u: u.id }); return t;
  },
  gone(t) { this.things.delete(t.id); this.emit('unset', t.x, t.y, { id: t.id }); },
  trapTick() {
    for (const t of this.things.values()) { if (t.k !== 'trap') continue; if (t.until < this.time || !this.units.has(t.u.id)) { this.gone(t); continue; } if (t.at > this.time) continue; if (t.g === 2) this.mineTick(t); let hit = null; this.near(t.x, t.y, .85, 1, v => { hit ??= v; }); if (hit) this.snap(t); }
  },
  snap(t) {
    const { u, n } = t, F = n.flags, again = t.left > 0; this.emit('snap', t.x, t.y, { id: t.id, r: R2(n.blast), d: n.dtype, again: again ? 3 : undefined }); if (again) { t.left--; t.at = this.time + 3; } else this.things.delete(t.id); if (t.g === 2) { t.on = null; this.burstAt(u, n, t.x, t.y, n.blast, 'fire'); if (F.nails) this.nails(u, n, t.x, t.y); return; }
    const l = []; this.near(t.x, t.y, n.blast, 1, v => l.push(v)); for (const v of l) { this.strike(u, v, n, 1, { from: t }); if (v.dead) continue; if (v.rank === 4) this.pin(v, n.dur); else v.st.root = this.time + n.dur; }
    if (F.scorch) this.field({ k: 'scorch', x: t.x, y: t.y, r: n.blast * .9, dur: 3, every: .5, u, n: { ...n, dtype: 'fire', ail: {}, knock: 0, flags: {} }, mult: F.scorch * .5 });
    if (F.trapArc) { const v = this.closest(t.x, t.y, n.blast + 2, 1); if (v) this.hops(u, { ...n, id: 'traparc', dtype: 'lightning', tags: [], chains: F.trapArc, forks: 0, hop: 6, fade: .08, flags: {} }, v, new Set([v.id]), F.trapArc, .6); }
  },
  // ---- away from what you aim at, shooting at it
  do_hop(u, n, at, a) {
    const F = n.flags, c = n.proj, gap = Math.min(.2, 1.1 / c), sx = u.x, sy = u.y, to = { x: sx, y: sy }; for (let i = 0; i < c; i++) this.bolt(u, n, a + (i - (c - 1) / 2) * gap); for (let d = .25; d <= 6; d += .25) { const x = sx - Math.cos(a) * d, y = sy - Math.sin(a) * d; if (!this.grid.free(x, y, .42) || this.G.exits.some(e => hyp(e.x - x, e.y - y) < e.r + .4)) break; to.x = x; to.y = y; }
    const t = .16 + hyp(to.x - sx, to.y - sy) * .03; u.fly = { sx, sy, ...to, t: 0, T: t, n, soft: 1 }; u.safe = Math.max(u.safe, this.time + t); u.face = a; this.emit('leap', sx, sy, { u: u.id, to: [R2(to.x), R2(to.y)], q: R2(t), g: 2, a: R2(a) });
    if (F.hopMud) { this.near(sx, sy, 3.5, 1, v => this.pin(v, F.hopMud)); this.emit('boom', sx, sy, { r: 3.5, d: 'physical', l: 'dust' }); } if (F.hopHaste) this.give(u, 'hop', 'haste', F.hopHaste, 3); if (F.hopTrap) { const q = skillOf(u.p.S, 'trap', Math.max(1, u.p.h.ranks.trap ?? 0)); if (q) this.layTrap(u, q, sx, sy); }
  },
  nails(u, n, x, y) { const c = n.flags.nails, a = this.rng.range(0, TAU), q = { ...n, blast: 0, dtype: 'physical', ail: {}, flags: {}, knock: 0, id: 'nail', speed: 20, pierce: 0, r: .25, range: 6 }; for (let i = 0; i < c; i++) this.bolt(u, q, a + i * TAU / c, .33, { x, y }, { child: 1, left: 6 }); },
};
