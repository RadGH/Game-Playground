// Places beside the road: the door to them, and what their keepers do. Mixed into Zone.
import { hyp, hash, Rng } from './rng.js'; import { PROPS } from '../data/props.js'; import { MONSTERS, powersOf } from '../data/monsters.js'; import { SIDES, sidesOf } from '../data/sides.js';
const SMALL = /^(tree|boulder|thorns|stone|rock|log|stump|willow|alder|dead-tree|reeds|lily|fence|snow-tree|pine|snow-rock|snow-stump|snow-bush|snow-pine|snow-stone|snow-heap|snow-drift|ice-spike)$/;
// after an area is made: a door for each place beside it. Uses its own dice, so the area itself stays what it was
export function doors(G, can, put) {
  for (const id of sidesOf(G.id)) {
    const A = SIDES[id], R = new Rng(hash(`${G.seed}:${id}:door`)), p = PROPS[A.door], gate = !p.box, back = gate ? 0 : p.box[1] / 2 + .5, wide = gate ? (A.door === 'gate' ? 6.5 : 3.6) : Math.max(...p.box) / 2 + .6, used = [...Object.values(G.arrive), ...(G.way ? [G.way] : []), ...G.exits], old = G.exits.filter(e => e.side), big = G.props.filter(q => !SMALL.test(q.m) && (PROPS[q.m].box || PROPS[q.m].blocks || PROPS[q.m].r > .7)); let at = null;
    for (let t = 0; t < 6000 && !at; t++) { const x = R.range(12, G.W - 12), y = R.range(14, G.H - 12), loose = t > 3000, f = y - back - 2.4; if (!can(x, f) || !can(x, f - 1.6) || used.some(u => hyp(u.x - x, u.y - y) < (loose ? 20 : 34)) || old.some(u => hyp(u.x - x, u.y - y) < 40) || big.some(q => hyp(q.x - x, q.y - y) < wide + 2.6 || hyp(q.x - x, q.y - f) < 2.6) || (G.lanterns ?? []).some(l => hyp(l.x - x, l.y - y) < 9) || (G.uses ?? []).some(l => hyp(l.x - x, l.y - y) < 9) || (G.decks ?? []).some(d => hyp(d[0] - x, d[1] - y) < d[3] / 2 + wide + 1.5)) continue;
      let ok = true; const h0 = G.top?.(x, y) ?? 0; for (let a = -wide; a <= wide && ok; a += 1) for (let b = -back - 4.5; b <= wide; b += 1) { const X = x + a, Y = y + b; if (!G.grid.at(X, Y) && !G.props.some(q => SMALL.test(q.m) && hyp(q.x - X, q.y - Y) < 2) || G.wetAt?.(X, Y) === 2 || b > -back && G.wetAt?.(X, Y) || G.ice?.(X, Y) && !loose || G.raised?.(X, Y) || G.thin?.some(q => hyp(q[0] - X, q[1] - Y) < q[2] + 1) || Math.abs((G.top?.(X, Y) ?? 0) - h0) > (loose ? .5 : .25)) { ok = false; break; } } if (ok && (loose || G.road.every((q, i) => i % 2 || hyp(q[0] - x, q[1] - y) > wide + 4))) at = { x, y }; }
    if (!at) throw new Error(`no room for the door of ${id} in ${G.id} (${G.seed})`);
    /* what grew there makes room */ const clear = q => Math.abs(q.x - at.x) < wide + 1 && q.y > at.y - back - 5.5 && q.y < at.y + wide + 1; for (const q of G.props) if (SMALL.test(q.m) && clear(q) && PROPS[q.m].r) G.grid.disc(q.x, q.y, PROPS[q.m].r * q.s + .1, 1); G.props = G.props.filter(q => !(SMALL.test(q.m) && clear(q))); G.breaks = G.breaks.filter(q => !clear(q)); put(A.door, at.x, at.y, 0);
    const y = at.y - back; G.exits.push({ to: id, x: at.x, y: gate ? at.y + .4 : y, r: gate ? 1.5 : 1.25, side: 1 }); G.arrive[id] = { x: at.x, y: y - (gate ? 4 : 3.4) }; const far = q => hyp(q.x - at.x, q.y - at.y) > 15; G.packs = G.packs.filter(far); G.chests = G.chests.filter(q => hyp(q.x - at.x, q.y - at.y) > wide + 3); G.shrines = G.shrines.filter(q => hyp(q.x - at.x, q.y - at.y) > wide + 3);
  }
}
// the far end of a place beside the road: its keeper and a good chest
export function lair(G, A, can) {
  const s = G.arrive[A.side], open = G.arrive.end; if (open) { delete G.arrive.end; G.exits = G.exits.filter(e => e.to !== 'end'); } G.way = null; G.lanterns = []; const far = open ?? G.rooms.map(r => [hyp(r.x - s.x, r.y - s.y), r]).sort((a, b) => b[0] - a[0])[0][1], k = G.grid.spot(far.x, far.y, 1); G.keeper = k; G.packs = G.packs.filter(p => hyp(p.x - k.x, p.y - k.y) > 9); let b = null; for (let r = 2.5; r < 9 && !b; r += .8) for (let a = 0; a < 12; a++) { const x = k.x + Math.cos(a * .524 + 1.57) * r, y = k.y + Math.sin(a * .524 + 1.57) * r; if (can(x, y) && G.grid.free(x, y, 1) && !G.chests.some(c => hyp(c.x - x, c.y - y) < 3)) { b = { x, y }; break; } } if (b) G.chests.push({ ...b, g: 3, t: 0 });
}
const MORE = { bellwarden: [['cracks', 'rain', 'pools'], 'shadow'], ferryman: [['rain', 'howl', 'pools'], 'cold'], guardcaptain: [['cracks', 'howl', 'rain']], king: [['rain', 'cracks', 'howl'], 'shadow'] };
export const keep = {
  keeper(k) {
    const K = this.A.keeper, D = MONSTERS[K.t], R = this.rng, u = this.foe(K.t, k.x, k.y, { rank: 3, pow: R.shuffle(powersOf(this.tier).filter(p => p !== 'split' && p !== 'stubborn')).slice(0, 1 + this.tier), name: K.name }); u.max = u.hp = Math.round(u.max * K.life / (D.life * 12)); u.dmg *= Math.min(1, 1.9 / (D.dmg * 1.6)); u.keep = this.id; u.pack = u.id; this.keepId = u.id; for (let i = 0; i < 4; i++) { const v = this.foe(R.weighted(this.A.foes), k.x + Math.cos(i * 1.6) * 3.2, k.y + Math.sin(i * 1.6) * 3.2, { lvl: u.lvl }); v.pack = u.id; }
  },
  // a few times a second while somebody fights it
  keepTick() {
    const u = this.units.get(this.keepId), T = this.time, R = this.rng; if (!u || u.dead) return; if (!u.wake) { u.called = 0; u.moveAt = undefined; return; } const K = this.A.keeper, t = u.to; if (!t || t.dead || t.down || u.under) return; const share = u.hp / u.max;
    if ((u.called ??= 0) < 2 && share < [.66, .33][u.called]) { u.called++; const [who, n] = K.calls; this.emit('toll', u.x, u.y, { u: u.id, n: u.called, call: 1 }); for (let i = 0; i < Math.round(n * (1 + .4 * (this.heroes.length - 1))); i++) this.later(.3 + i * .12, () => { if (u.dead) return; const a = i * 2.4, v = this.foe(who, u.x + Math.cos(a) * 4, u.y + Math.sin(a) * 4, { lvl: u.lvl, awake: true, by: u.id }); v.ready = T + 1.6; this.emit('rise', v.x, v.y, { u: v.id, foe: 1 }); }); u.moveAt = T + 3; return; }
    u.moveAt ??= T + 2.5; if (u.moveAt > T || this.stunned(u)) return; u.turnNo = (u.turnNo ?? -1) + 1; u.moveAt = T + R.range(5.5, 7) * (share < .5 ? .75 : 1); this.keepMove(u, t, K.moves[u.turnNo % K.moves.length], K.dtype, share);
  },
  // Nightmare and Hell: the bosses of the story learn these too
  bossMore() {
    const u = this.units.get(this.bossId), T = this.time; if (!u || u.dead || !u.wake || u.crown || u.quiet > T) { if (u) u.moreAt = undefined; return; } const t = u.to?.hero && !u.to.down ? u.to : this.heroes.find(h => !h.down); if (!t) return; u.moreAt ??= T + 7; if (u.moreAt > T) return; u.moreAt = T + [0, 12, 8][this.tier]; u.moreNo = (u.moreNo ?? -1) + 1; const l = MORE[u.t] ?? [['rain']]; this.keepMove(u, t, l[0][u.moreNo % Math.min(l[0].length, this.tier + 1)], l[1], u.hp / u.max);
  },
  // the curse of the land on everything that lives in it
  cursed() {
    const C = this.curses, R = this.rng; for (const u of this.units.values()) { if (!u.team) continue; const k = u.d.boss ? .5 : 1; if (C.includes('quick')) { u.speed *= 1 + .15 * k; u.quick *= 1 + .15 * k; } if (C.includes('tough')) u.max = u.hp = Math.round(u.max * (1 + .35 * k)); if (C.includes('cruel')) u.dmg *= 1 + .2 * k; if (u.d.boss || u.rank) continue; if (C.includes('blast') && R.chance(.33)) u.pow = [...u.pow, 'deathblast']; if (C.includes('risen') && R.chance(.17)) u.pow = [...u.pow, 'stubborn']; }
  },
  // the powers champions only have there
  darkPowers(u, t, d) {
    const P = u.pow, T = this.time, R = this.rng; if (P.includes('mire') && this.n % 5 === 0) { this.near(u.x, u.y, 5.5, 0, v => { v.st.slow = Math.max(v.st.slow ?? 0, T + .4); }); if ((u.mireAt ?? 0) < T) { u.mireAt = T + 3.6; this.emit('field', u.x, u.y, { id: u.id, l: 'mire', r: 5.5, dur: 4, follow: u.id }); } }
    if (P.includes('rally') && this.n % 5 === 0) this.near(u.x, u.y, 8, 1, v => { if (v !== u) v.rally = T + .4; });
    if (P.includes('sky') && (u.skyAt ??= T + 2) < T && d < 14) { u.skyAt = T + 4.5; for (let i = 0; i < 3; i++) this.later(i * .3, () => { if (u.dead || t.down) return; const q = i ? 3.2 : 0, x = t.x + R.range(-q, q), y = t.y + R.range(-q, q); this.warn(x, y, 1.7, 1, () => !u.dead && this.blastFoe(u, x, y, 1.7, .9, 'fire')); }); }
    if (P.includes('hunter') && (u.leapAt ??= T + 3) < T) { u.leapAt = T + 7; let far = null, q = 4; for (const h of this.heroes) { const z = hyp(h.x - u.x, h.y - u.y); if (!h.down && z > q && z < 16) { q = z; far = h; } } if (far) { const s = this.grid.spot(far.x, far.y, u.r); this.warn(s.x, s.y, 2.4, .95, () => { if (u.dead || this.stunned(u)) return; this.emit('blink', u.x, u.y, { u: u.id, to: [+s.x.toFixed(2), +s.y.toFixed(2)], foe: 1 }); u.x = s.x; u.y = s.y; u.jump = (u.jump ?? 0) + 1; u.ready = T + 1.6; this.blastFoe(u, s.x, s.y, 2.4, 1.2); }); } }
  },
  keepMove(u, t, move, type, share) {
    const R = this.rng, here = this.heroes.filter(h => !h.down && hyp(h.x - u.x, h.y - u.y) < 20), hit = (x, y, r, t2, m) => this.warn(x, y, r, t2, () => !u.dead && this.blastFoe(u, x, y, r, m, type));
    switch (move) {
      case 'cracks': { const a = Math.atan2(t.y - u.y, t.x - u.x), l = share < .5 ? [-.5, 0, .5] : [0]; for (const s of l) for (let i = 1; i < 7; i++) this.later(i * .14, () => { const x = u.x0 + Math.cos(a + s) * i * 2, y = u.y0 + Math.sin(a + s) * i * 2; if (!u.dead && this.grid.sees(u.x0, u.y0, x, y)) hit(x, y, 1.5, .75, 1); }); u.x0 = u.x; u.y0 = u.y; return; }
      case 'howl': if (here.length) { this.later(.5, () => this.tollRing(u)); if (share < .4) this.later(1.5, () => this.tollRing(u)); } return;
      case 'rain': for (let i = 0; i < 4 + here.length + (share < .5 ? 3 : 0); i++) this.later(i * .22, () => { const h = here[i % here.length]; if (!h || u.dead) return; const q = i < here.length ? 0 : 4.5; hit(h.x + R.range(-q, q), h.y + R.range(-q, q), 1.9, 1, 1); }); return;
      case 'pools': for (let i = 0; i < 3 + (share < .5 ? 2 : 0); i++) { const h = here[i % here.length]; if (!h) return; const q = i < here.length ? 0 : 5, s = this.grid.spot(h.x + R.range(-q, q), h.y + R.range(-q, q), .5); hit(s.x, s.y, 2.2, 1, .7); this.later(1, () => !u.dead && this.field({ k: 'firefoe', x: s.x, y: s.y, r: 2.1, dur: 6, every: .5, team: 1, src: u, mult: .2, dtype: type, wait: .2 })); } return;
    }
  },
};
