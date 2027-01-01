// The Engineer's machines and powder. A machine is a minion with `still` in monsters.js (it never walks) or `brass` (it does). Mixed into Zone next to cast.js.
import { hyp } from './rng.js'; import { skillOf } from './stats.js'; import { DT } from './zone.js';
const TAU = Math.PI * 2, R2 = x => +x.toFixed(2), FAR = 27;
export const gear = {
  machines(u) { const l = []; for (const m of this.units.values()) if (m.master === u && !m.dead && (m.d.still || m.d.brass)) l.push(m); return l; },
  // how many stand, six at most; counted twice a second
  hands(u) { if (!(u.handsAt > this.time)) { u.handsAt = this.time + .5; u.handsN = Math.min(6, this.machines(u).length); } return u.handsN; },
  // how fast a machine works: the oil and the last turn of the wrench
  pace(m) { const S = m.master?.p?.S; return 1 + (S?.flags.gears ?? 0) + (m.wound > this.time ? m.windBy : 0); },
  // put one down where the hero aims; the oldest makes room
  build(u, n, at) {
    const g = this.within(u, at, n.range), old = [...this.units.values()].filter(m => m.master === u && m.skill === n.id && !m.dead).sort((a, b) => a.born - b.born); while (old.length >= n.max) this.packUp(old.shift());
    let x = g.x, y = g.y; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? .5 + i * .16 : 0, q = { x: g.x + Math.cos(a) * r, y: g.y + Math.sin(a) * r }; if (this.grid.free(q.x, q.y, .5) && !this.list.some(m => m.d?.still && !m.dead && hyp(m.x - q.x, m.y - q.y) < 1.15)) { x = q.x; y = q.y; break; } }
    return this.minion(u, n.minion, x, y, { n, until: n.dur ? this.time + n.dur : undefined });
  },
  packUp(m) { m.dead = true; this.units.delete(m.id); this.emit('fade', m.x, m.y, { u: m.id, l: 'machine' }); },
  // less damage from Brass Skin
  tough(m, S) { m.cut = Math.min(.8, .35 + (S.flags.brassSkin ?? 0)); },
  // one tick of a thing that stands still
  stillTick(m, u) {
    const T = this.time, S = u.p.S, f = m.f, q = this.pace(m); if (hyp(m.x - u.x, m.y - u.y) > FAR) return this.packUp(m); if (S.flags.selfFix) m.hp = Math.min(m.max, m.hp + m.max * S.flags.selfFix * DT); this.tough(m, S); if (this.stunned(m)) return;
    if (f.hum && (this.n + m.id) % 10 === 0) this.near(m.x, m.y, 4, 1, v => { v.st.slow = Math.max(v.st.slow ?? 0, T + .6); });
    if (m.act) { const a = m.act; a.t += DT * q; if (!a.done && a.t >= a.hit) { a.done = true; this.fire(m, u, a.v); } if (a.t >= a.end) { m.act = null; m.ready = T + m.d.rest / q * this.rng.range(.9, 1.1); } return; }
    if ((this.n + m.id) % 6 === 0 || !m.to || m.to.dead) m.to = this.stillPick(m, u); const t = m.to; if (!t || t.dead) return; const a = Math.atan2(t.y - m.y, t.x - m.x), d = Math.atan2(Math.sin(a - m.face), Math.cos(a - m.face)); m.face += d * Math.min(1, .28 * q);
    if (m.ready <= T && (Math.abs(d) < .25 || m.d.coil)) { m.act = { t: 0, hit: m.d.wind, end: m.d.wind + .2, v: t }; this.emit('swing', m.x, m.y, { u: m.id, q: R2((m.d.wind + .2) / q), h: R2(m.d.wind / q) }); }
  },
  // the one the hero aims at if it can, the nearest otherwise; the great gun looks for the thickest crowd
  stillPick(m, u) {
    const R = m.d.range, ok = v => (v.wake || hyp(v.x - m.x, v.y - m.y) < 9) && (m.d.shell || this.grid.sees(m.x, m.y, v.x, v.y)), l = []; this.near(m.x, m.y, R, 1, v => { if (ok(v)) l.push(v); }); if (!l.length) return null; const mark = this.units.get(u.markOn); if (mark && l.includes(mark)) return mark;
    if (m.d.shell) { let b = null, bs = -1; for (const v of l.slice(0, 40)) { let s = v.rank * 1.5; for (const w of l) if (hyp(w.x - v.x, w.y - v.y) < 3) s++; if (s > bs) { bs = s; b = v; } } return b; }
    const own = u.in.tgt && this.units.get(u.in.tgt); if (own?.team && l.includes(own)) return own; let b = null, bd = 1e9; for (const v of l) { const d = hyp(v.x - m.x, v.y - m.y); if (d < bd) { bd = d; b = v; } } return b;
  },
  fire(m, u, v) {
    if (!v || v.dead) v = this.stillPick(m, u); if (!v) return; const a = Math.atan2(v.y - m.y, v.x - m.x), k = this.buff(u, 'might');
    if (m.d.coil) { const n = { ...m.n, id: 'coil', kind: 'coil', tags: ['lightning'], chains: m.N.chains, forks: m.N.forks, hop: m.N.hop, fade: m.N.fade }; this.emit('arc', m.x, m.y, { a: [m.id], b: [v.id, R2(v.x), R2(v.y)], l: 'lightning', coil: 1 }); this.strike(u, v, n, k, { from: m }); this.hops(u, n, v, new Set([v.id]), n.chains, k); return; }
    if (m.d.shell) { this.shell(m, u, v, k); if (m.f.twoShells && this.rng.chance(m.f.twoShells)) { const l = []; this.near(m.x, m.y, m.d.range, 1, w => { if (w !== v && w.wake) l.push(w); }); if (l.length) { const w = this.rng.pick(l); this.later(.22, () => this.shell(m, u, w, k)); } } return; }
    const c = 1 + (m.f.barrels ?? 0), b = m.d.bolt; for (let i = 0; i < c; i++) { const q = a + (i - (c - 1) / 2) * .13; this.shot({ x: m.x + Math.cos(q) * .9, y: m.y + Math.sin(q) * .9, vx: Math.cos(q) * b.speed, vy: Math.sin(q) * b.speed, r: b.r, team: 0, pet: m, u, n: m.n, mult: 1, left: m.d.range + 2, pierce: 0, look: m.n.ail.burn ? 'rivet-fire' : 'rivet', o: m.id }); }
  },
  shell(m, u, v, k) { const t = .34 + hyp(v.x - m.x, v.y - m.y) * .028, lead = v.moving ? t * .6 : 0, x = v.x + Math.cos(v.face) * lead * (v.speed ?? 0), y = v.y + Math.sin(v.face) * lead * (v.speed ?? 0), n = m.N; this.emit('lob', m.x, m.y, { u: m.id, to: [R2(x), R2(y)], t: R2(t), l: 'shell' }); this.later(t, () => { if (u.p.gone) return; this.burstAt(u, { ...n, dmg: m.n.dmg, dtype: 'fire' }, x, y, n.blast, 'star', k); }); },
  do_gun(u, n, at) { this.build(u, n, at); },
  // ---- powder
  do_flask(u, n, at) { const g = this.within(u, at, n.range); this.throwFlask(u, n, u, g.x, g.y, 1); if (n.flags.flaskMines) { const q = skillOf(u.p.S, 'mines', Math.max(1, u.p.h.ranks.mines ?? 0)); if (q) for (let i = 0; i < n.flags.flaskMines; i++) this.later(.5, () => this.layTrap(u, q, g.x + Math.cos(i * 3 + 1) * 1.6, g.y + Math.sin(i * 3 + 1) * 1.6)); } },
  throwFlask(u, n, from, x, y, k) {
    const small = k < 1, t = small ? .3 : .3 + hyp(x - from.x, y - from.y) * .018; this.emit('lob', from.x, from.y, { u: small ? undefined : u.id, to: [R2(x), R2(y)], t: R2(t), l: small ? 'small' : 'flask' });
    this.later(t, () => { if (u.p.zone !== this) return; this.burstAt(u, n, x, y, n.blast * (small ? .7 : 1), 'fire', k); if (small) return; const F = n.flags; if (F.scorch) this.field({ k: 'scorch', x, y, r: n.blast * .8, dur: 3, every: .5, u, n: { ...n, ail: {}, knock: 0, flags: {} }, mult: F.scorch * .5 }); if (F.cluster) { const a = this.rng.range(0, TAU); for (let i = 0; i < F.cluster; i++) { const b = a + i * TAU / F.cluster; this.throwFlask(u, { ...n, flags: {} }, { x, y }, x + Math.cos(b) * n.blast * .95, y + Math.sin(b) * n.blast * .95, .4); } } });
  },
  layMines(u, n, x, y, c) { const a = this.rng.range(0, TAU); for (let i = 0; i < c; i++) this.layTrap(u, n, x + (c > 1 ? Math.cos(a + i * TAU / c) * 1.1 : 0), y + (c > 1 ? Math.sin(a + i * TAU / c) * 1.1 : 0)); },
  // mines look round and run; told to the players as they go
  mineTick(t) {
    const L = t.n.flags.legs ?? 0; if (t.on?.dead || !t.on && (this.n + t.id) % 8 < 2) t.on = this.closest(t.x, t.y, 5 + L * 2, 1, v => this.grid.sees(t.x, t.y, v.x, v.y)); const v = t.on; if (!v) return; const d = hyp(v.x - t.x, v.y - t.y), s = (5.6 + L * 1.3) * DT * 2; if (d > .3) { const b = Math.min(s, d); t.x += (v.x - t.x) / d * b; t.y += (v.y - t.y) / d * b; } if ((t.told ?? 0) < this.time) { t.told = this.time + .12; this.emit('crawl', t.x, t.y, { id: t.id, a: R2(Math.atan2(v.y - t.y, v.x - t.x)) }); }
  },
  // the wrench on a machine
  fixUp(u, n, a, r) { const F = n.flags; for (const m of this.machines(u)) { const d = hyp(m.x - u.x, m.y - u.y), q = Math.atan2(m.y - u.y, m.x - u.x) - a; if (d > r + m.r + .3 || d > 1 && Math.abs(Math.atan2(Math.sin(q), Math.cos(q))) > n.arc / 2 + .4) continue; this.heal(m, m.max * F.fix, true); if (F.wind) { m.wound = this.time + 4; m.windBy = F.wind; } this.emit('tinker', m.x, m.y, { u: m.id, w: F.wind ? 1 : undefined }); } },
  // what is left of a machine
  machineGone(m, u) {
    if (m.f.spares) { const q = skillOf(u.p.S, 'mines', Math.max(1, u.p.h.ranks.mines ?? 0)); if (q) this.layMines(u, { ...q, count: q.count + m.f.spares }, m.x, m.y, m.f.spares); } const k = u.p.S.flags.lastWord; if (k) this.burstAt(u, { ...m.n, dtype: 'fire', dmg: u.p.S.power * k, ail: { burn: .5 }, flags: {} }, m.x, m.y, 3, 'fire');
  },
  steam(m, u) { const k = m.f.steam; if (!k || (m.blows = (m.blows ?? 0) + 1) % 4) return; this.emit('steam', m.x, m.y, { u: m.id, r: 3.4 }); const n = { ...m.n, dtype: 'fire', ail: { burn: .6 }, flags: {} }; this.near(m.x, m.y, 3.4, 1, v => this.strike(u, v, n, k, { from: m })); },
};
