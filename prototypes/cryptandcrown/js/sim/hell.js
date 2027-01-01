// The Warlock: cracks in the ground, marks that go off, chains, the price in life, the side door and the gate. Mixed into Zone next to cast.js.
import { hyp } from './rng.js'; import { skillOf } from './stats.js'; import { DT } from './zone.js';
const TAU = Math.PI * 2, R2 = x => +x.toFixed(2);
export const hell = {
  demons(u) { const l = []; for (const m of this.units.values()) if (m.master === u && !m.dead && m.d.hell) l.push(m); return l; },
  // what a skill takes out of a life, never the last of it. With The Small Print a demon pays
  tithe(u, k) { if (u.p.S.flags.smallPrint) { const l = this.demons(u).sort((a, b) => b.hp / b.max - a.hp / a.max)[0]; if (l && l.hp > l.max * .12) { l.hp -= l.max * .06; this.emit('tithe', l.x, l.y, { u: l.id }); return; } } u.hp = Math.max(Math.min(u.hp, u.max * .05), u.hp - u.max * k); },
  // ---- Rift: one burst after the other along a line, until a wall
  crack(u, n, x, y, a, len) {
    const step = n.blast * 1.15, pts = []; for (let d = step * .8; d < len; d += step) { const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; if (!this.grid.at(px, py)) break; pts.push([px, py, d]); } if (!pts.length) return; const e = pts[pts.length - 1], hit = new Set();
    this.emit('rip', x, y, { to: [R2(e[0]), R2(e[1])], r: R2(n.blast), t: R2(.1 + e[2] * .022) }); for (const [px, py, d] of pts) this.later(.1 + d * .022, () => { if (u.p.zone !== this) return; this.near(px, py, n.blast, 1, v => { if (!hit.has(v.id)) { hit.add(v.id); this.strike(u, v, n, 1, { from: { x: px - Math.cos(a), y: py - Math.sin(a) } }); } }); for (const t of this.things.values()) if (t.k === 'break' && hyp(t.x - px, t.y - py) < n.blast + .4) this.smash(t, u); });
    if (n.flags.riftOpen) this.later(.1 + e[2] * .022, () => this.field({ k: 'rift', x: R2(x + Math.cos(a) * step * .5), y: R2(y + Math.sin(a) * step * .5), x2: R2(e[0]), y2: R2(e[1]), r: n.blast * .6, dur: 3, every: .5, u, n: { ...n, ail: {}, knock: 0, blast: 0, flags: {} }, mult: n.flags.riftOpen * .5 }));
    if (n.flags.riftImp && (u.riftN = (u.riftN ?? 0) + 1) % n.flags.riftImp === 0) this.later(.1 + e[2] * .022, () => this.guest(u, e[0], e[1], 15));
  },
  do_rift(u, n, at, a) { const k = n.flags.riftFan ?? 0; for (let i = 0; i <= k; i++) this.crack(u, n, u.x, u.y, a + (i - k / 2) * .42, n.length); },
  // an imp that only stays for a while
  guest(u, x, y, t, n) { const q = n ?? skillOf(u.p.S, 'imps', Math.max(1, u.p.h.ranks.imps ?? 0)); return q && this.minion(u, 'imp', x, y, { n: q, until: this.time + t }); },
  // ---- Brand: the mark remembers what its bearer takes
  do_brand(u, n, at) {
    const g = this.within(u, at, n.range), free = v => !(v.brand?.until > this.time), got = []; let v = at.v && free(at.v) && hyp(at.v.x - u.x, at.v.y - u.y) < n.range + 2 ? at.v : this.closest(g.x, g.y, 5, 1, free); while (v && got.length < n.strikes) { got.push(v); const c = got[0]; v = this.closest(c.x, c.y, n.hop + n.blast, 1, q => !got.includes(q) && free(q)); }
    if (!got.length) { const w = at.v?.brand ? at.v : this.closest(g.x, g.y, 5, 1, q => q.brand); if (w) this.brandOff(w); else this.mana(u, n.cost); return; } /* nobody left to mark: call the mark in now */ for (const q of got) this.brandOn(u, n, q);
  },
  brandOn(u, n, v) { const b = v.brand = { u, n, until: this.time + n.dur, got: 0 }; if (!v.wake) this.wakePack(v); this.emit('brand', v.x, v.y, { u: v.id, t: n.dur }); this.later(n.dur, () => { if (v.brand === b && !v.dead) this.brandOff(v); }); },
  brandOff(v) {
    const b = v.brand; v.brand = null; if (!b || b.u.p.zone !== this) return; const { u, n } = b, x = v.x, y = v.y, top = n.dmg * 6; this.later(v.dead ? .07 : 0, () => { if (u.p.zone !== this) return; const c = this.burstAt(u, { ...n, dmg: n.dmg + Math.min(top, b.got * n.flags.keep) }, x, y, n.blast, 'brand'); if (n.flags.brandHeal && c) this.heal(u, u.max * n.flags.brandHeal, true); if (n.flags.brandPass && this.rng.chance(n.flags.brandPass)) { const w = this.closest(x, y, n.hop + n.blast, 1, q => q !== v && !(q.brand?.until > this.time)); if (w) this.brandOn(u, n, w); } });
  },
  // ---- Blood Price
  do_price(u, n) { const F = n.flags, k = Math.max(.04, F.price - (F.priceLess ?? 0)); u.hp = Math.max(Math.min(u.hp, u.max * .05), u.hp - u.max * k); this.mana(u, u.p.S.manaFree * .4); this.emit('price', u.x, u.y, { u: u.id, dur: R2(n.dur) }); this.give(u, 'price', 'might', n.boon, n.dur); if (F.priceWard) u.ward = Math.min(u.max, Math.max(u.ward, u.max * F.priceWard)); if (F.priceFeed) for (const m of this.demons(u)) this.heal(m, m.max * F.priceFeed, true); },
  // ---- Dragging Chains
  do_hooks(u, n, at) {
    const g = this.within(u, at, n.range), l = []; this.near(g.x, g.y, n.blast, 1, (v, d) => l.push([d, v])); l.sort((a, b) => a[0] - b[0]); const got = l.slice(0, n.strikes).map(q => q[1]); this.emit('hooks', g.x, g.y, { v: got.map(v => v.id), r: R2(n.blast), dur: R2(n.dur) });
    for (const v of got) { if (!v.wake) this.wakePack(v); this.later(.16, () => { if (v.dead || u.p.zone !== this) return; this.strike(u, v, n, 1, { from: { x: 2 * v.x - g.x, y: 2 * v.y - g.y } }); if (v.dead) return; if (n.flags.hookSoft) v.curse = { give: 0, ...(v.curse?.until > this.time ? v.curse : {}), until: this.time + 4, take: Math.max(n.flags.hookSoft, v.curse?.until > this.time ? v.curse.take : 0), src: u }; if (v.rank === 4) { v.st.slow = this.time + n.dur; return; } const d = Math.max(0, hyp(g.x - v.x, g.y - v.y) - .9) * (v.rank > 1 ? .6 : 1), a = Math.atan2(g.y - v.y, g.x - v.x), k = d * .22 / DT; v.kx = Math.cos(a) * k; v.ky = Math.sin(a) * k; v.act = null; v.st.root = this.time + n.dur; }); }
    if (n.flags.hookRift) { const q = skillOf(u.p.S, 'rift', Math.max(1, u.p.h.ranks.rift ?? 0)), a = this.rng.range(0, TAU); if (q) this.later(.45, () => { for (let i = 0; i < 4; i++) this.crack(u, { ...q, flags: {} }, g.x, g.y, a + i * TAU / 4, 3.6); }); }
  },
  // ---- Side Door
  do_door(u, n, at, a) {
    const sx = u.x, sy = u.y; this.do_blink(u, { ...n, flags: { blinkWard: n.flags.blinkWard } }, at, a); const spots = [[sx, sy], [u.x, u.y]]; for (const [x, y] of spots) { this.burstAt(u, n, x, y, n.blast, 'black'); if (n.flags.riftOpen) this.field({ k: 'black', x, y, r: n.blast * .8, dur: 3, every: .5, u, n: { ...n, ail: {}, knock: 0, flags: {} }, mult: n.flags.riftOpen * .5 }); }
    if (n.flags.doorAll) for (const m of this.demons(u)) { const s = this.grid.spot(u.x + this.rng.range(-2, 2), u.y + this.rng.range(-2, 2), .4); m.x = s.x; m.y = s.y; m.jump = (m.jump ?? 0) + 1; this.heal(m, m.max * .2, true); } if (n.flags.doorImps) for (let i = 0; i < n.flags.doorImps; i++) this.guest(u, sx + Math.cos(i * 3) * .8, sy + Math.sin(i * 3) * .8, 12);
  },
  // ---- the gate
  do_gate(u, n, at) {
    const g = this.within(u, at, n.range), s = this.grid.spot(g.x, g.y, .8), F = n.flags, c = Math.round(n.dur * (1 + (F.gateFast ?? 0))); this.field({ k: 'gate', x: s.x, y: s.y, r: n.blast, dur: n.dur, every: n.every, wait: .6, u, n: { ...n, blast: 0, knock: 0, flags: {} }, mult: .45 }); this.emit('gate', s.x, s.y, { r: R2(n.blast), dur: R2(n.dur), a: R2(Math.atan2(u.y - s.y, u.x - s.x)) }); const end = this.time + n.dur + 3;
    if (F.gateFiend) this.later(.7, () => { const q = skillOf(u.p.S, 'fiend', Math.max(1, u.p.h.ranks.fiend ?? 0)); if (q && u.p.zone === this) this.minion(u, 'fiend', s.x, s.y, { n: q, until: end }); });
    for (let i = 0; i < c; i++) this.later(.5 + i / c * n.dur, () => { if (u.p.zone !== this) return; const a = this.rng.range(0, TAU), m = this.guest(u, s.x + Math.cos(a) * .9, s.y + Math.sin(a) * .9, 0, { ...n, flags: {} }); if (m) m.until = end; });
  },
  // what a demon does with its blows
  demonHit(m, u, v) {
    const F = m.f; if (F.impMana) this.mana(u, F.impMana); if (F.fiendFeed) { this.heal(m, m.max * F.fiendFeed * 2); this.heal(u, u.max * F.fiendFeed); }
    if (F.fiendBreath && (m.blows = (m.blows ?? 0) + 1) % 3 === 0) { const a = Math.atan2(v.y - m.y, v.x - m.x); this.emit('blaze', m.x, m.y, { u: m.id, a: R2(a), r: 6 }); for (const w of this.inArc(m, a, 6, 1.5)) this.strike(u, w, { ...m.n, dtype: 'fire', ail: { burn: .6 }, flags: {} }, F.fiendBreath, { from: m }); }
  },
};
