// The eight small games. Each: start(w) makes its state, play(w, s, t) runs every tick, think(w, s, p, u, k) moves a computer player (k: 0 easy, 1 normal, 2 hard).
// w is the match, s the game's own plain state (w.m.s), t the seconds since it began. A player is out with w.knockOut(p); p.mark is what ranks them.
import { BALL, GOAL, HALF, LANE, PAD, PADS, ROWS, SIDE, SLAB, SPAN, lookOf, rocksAt, rowY } from './party-data.js';
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), cl = (v, e = HALF - 40) => Math.max(-e, Math.min(e, v));
// The best of some spots around: run from everything in foes, keep off the edge
function away(w, u, foes, r = 330) { let b = null, s = -1e9; for (let i = 0; i < 12; i++) { const a = i * .5236, x = u.x + Math.cos(a) * r, y = u.y + Math.sin(a) * r, X = cl(x), Y = cl(y); let v = -Math.hypot(x - X, y - Y) * 1.2 - Math.hypot(X, Y) * .12 + w.rnd() * 40; for (const f of foes) v += Math.min(700, Math.hypot(f.x - X, f.y - Y)); if (v > s) { s = v; b = [X, Y]; } } return b; }
const slabOf = v => Math.floor((v + HALF) / SLAB), slabAt = i => -HALF + (i + .5) * SLAB, inside = (i, n) => i >= 0 && i < n;
export const PLAY = {
  stones: {
    start: () => ({ slams: [], next: 1 }),
    play(w, s, t) {
      const T = w.time; if (t >= s.next) { const hard = Math.min(1, t / 50), L = w.live(), n = 1 + Math.floor(L.length / 4 + hard * 2.5); s.next = t + .75 - .42 * hard; for (let i = 0; i < n; i++) { let x = (w.rnd() * 2 - 1) * HALF, y = (w.rnd() * 2 - 1) * HALF; if (i === 0 && L.length) { const u = w.body(L[w.int(0, L.length - 1)]); x = u.x + (w.rnd() - .5) * 220; y = u.y + (w.rnd() - .5) * 220; } const wait = 1.5 - .45 * hard, q = { x: Math.round(cl(x)), y: Math.round(cl(y)), r: 150 + Math.round(45 * hard), t: +(T + wait).toFixed(2), born: T }; s.slams.push(q); w.emit('slam', { x: q.x, y: q.y, r: q.r, s: wait }); w.after(wait - .8, 'slamFx', { k: 'meteor', x: q.x, y: q.y, r: q.r }); } }
      for (const q of s.slams) if (T >= q.t) for (const p of w.live()) { const u = w.body(p); if (far(u, q) < q.r + 6) w.knockOut(p); } s.slams = s.slams.filter(q => T < q.t);
    },
    think(w, s, p, u, k) { const T = w.time, see = s.slams.filter(q => T - q.born > [.75, .45, .2][k]), bad = (x, y, e) => see.some(q => Math.hypot(q.x - x, q.y - y) < q.r + e); if (bad(u.x, u.y, 25)) { if (w.rnd() < [.25, .1, .02][k]) return; let b = null, d = 1e9; for (let i = 0; i < 24; i++) { const a = i * .5236, r = i < 12 ? 190 : 340, x = cl(u.x + Math.cos(a) * r), y = cl(u.y + Math.sin(a) * r), v = Math.hypot(x - u.x, y - u.y) + (bad(x, y, 30) ? 900 : 0) + (bad((x + u.x) / 2, (y + u.y) / 2, 0) ? 60 : 0); if (v < d) { d = v; b = [x, y]; } } w.walk(u, ...b); const q = see.find(q => far(u, q) < q.r); if (k && q && q.t - T < .55) w.act(p, 'dash', { at: b }); } else if (w.rnd() < .12) w.walk(u, cl(u.x * .8 + (w.rnd() - .5) * 400), cl(u.y * .8 + (w.rnd() - .5) * 400)); },
  },
  bomb: {
    start: () => ({ bombs: [] }),
    play(w, s, t) {
      const T = w.time, L = w.live(), want = Math.max(1, Math.floor(L.length / 4)); if (t > .6) while (s.bombs.length < want) { const l = L.filter(p => !s.bombs.some(b => b.on === p.id)); if (!l.length) break; const p = l[w.int(0, l.length - 1)], fuse = Math.max(6, 11.5 - t * .07); s.bombs.push({ on: p.id, till: +(T + fuse).toFixed(1), got: T, from: -1 }); w.fleet(w.body(p), 1.1); w.emit('bomb', { on: p.id, till: +(T + fuse).toFixed(1), first: 1 }); }
      for (const b of [...s.bombs]) { const p = w.players[b.on], u = w.body(p); if (T >= b.till || !p.live) { s.bombs.splice(s.bombs.indexOf(b), 1); if (p.live) { w.emit('fx', { k: 'burst', x: Math.round(u.x), y: Math.round(u.y), r: 160 }); w.emit('boom', { x: Math.round(u.x), y: Math.round(u.y), on: p.id }); w.knockOut(p); } else w.emit('bomb', { on: p.id, till: 0 }); continue; }
        if (T - b.got < .5) continue; const q = L.find(q => q !== p && !(q.id === b.from && T - b.got < 1.6) && !s.bombs.some(c => c.on === q.id) && far(w.body(q), u) < 62); if (q) { w.fleet(u, 1); b.from = b.on; b.on = q.id; b.got = T; w.fleet(w.body(q), 1.1); w.emit('bomb', { on: q.id, till: b.till, was: p.id }); } }
    },
    think(w, s, p, u, k) { const T = w.time, mine = s.bombs.find(b => b.on === p.id); if (mine) { if (T - mine.got < [.9, .45, .2][k]) return; const t = w.live().filter(q => q !== p && !s.bombs.some(b => b.on === q.id)).map(q => w.body(q)).sort((a, b) => far(a, u) - far(b, u))[0]; if (!t) return; const lead = k ? Math.min(.5, far(t, u) / 500) * 10 : 0; w.walk(u, cl(t.x + (t.vx ?? 0) * lead), cl(t.y + (t.vy ?? 0) * lead)); if (far(t, u) < 300 && far(t, u) > 90 && w.rnd() < [.1, .35, .7][k]) w.act(p, 'dash', { at: [t.x, t.y] }); return; }
      const foes = s.bombs.map(b => w.body(w.players[b.on])).filter(f => f && far(f, u) < [330, 520, 680][k]); if (foes.length) { w.walk(u, ...away(w, u, foes)); const d = Math.min(...foes.map(f => far(f, u))); if (d < 145 && w.rnd() < [.06, .3, .7][k]) w.act(p, 'push', {}); } else if (w.rnd() < .1) w.walk(u, cl(u.x * .7 + (w.rnd() - .5) * 500), cl(u.y * .7 + (w.rnd() - .5) * 500)); },
  },
  coins: {
    start: () => ({ list: [], next: .2 }),
    play(w, s, t) {
      if (t >= s.next && t < 40) { const n = w.folk.length; s.next = t + 1.3 / Math.max(2, n); if (s.list.length < 10 + n * 2) { const big = w.rnd() < .07, x = Math.round((w.rnd() * 2 - 1) * (HALF - 60)), y = Math.round((w.rnd() * 2 - 1) * (HALF - 60)), u = w.spawn(big ? 'party-chest' : 'party-gold', 15, x, y, { safe: true, still: true, big: big ? 1.3 : 1.7 }); s.list.push({ id: u.id, x, y, v: big ? 5 : 1 }); } }
      for (const p of w.live()) { const u = w.body(p); for (const q of s.list) if (!q.by && Math.hypot(q.x - u.x, q.y - u.y) < (q.v > 1 ? 66 : 56)) { q.by = true; p.mark += q.v; const c = w.units.get(q.id); if (c) w.remove(c); w.emit('picked-up', { x: q.x, y: q.y, v: q.v, on: p.id }); } } s.list = s.list.filter(q => !q.by);
    },
    think(w, s, p, u, k) { const others = w.live().filter(q => q !== p).map(q => w.body(q)); let b = null, m = 1e9; for (const q of s.list) { const d = far(u, q); let v = (d + 60) / (q.v > 1 ? 3 : 1); if (k) for (const o of others) if (far(o, q) < d * .8) v *= k === 2 ? 1.6 : 1.25; if (v < m) { m = v; b = q; } } if (b && w.rnd() > [.35, .1, 0][k]) { w.walk(u, b.x, b.y); if (k && b.v > 1 && far(u, b) > 260) w.act(p, 'dash', { at: [b.x, b.y] }); } if (k && b?.v > 1 && others.some(o => far(o, u) < 120)) w.act(p, 'push', {}); },
    stop(w, s) { for (const q of s.list) { const c = w.units.get(q.id); if (c) w.remove(c); } s.list = []; },
  },
  hill: {
    start: w => { const one = () => [w.int(-560, 560), w.int(-560, 560)]; return { at: [0, 0], then: one(), turn: 0, r: 200 }; },
    play(w, s, t) { const n = Math.floor(t / 12); if (n !== s.turn) { s.turn = n; s.at = s.then; let q; do q = [w.int(-600, 600), w.int(-600, 600)]; while (Math.hypot(q[0] - s.at[0], q[1] - s.at[1]) < 500); s.then = q; w.emit('hill', { x: s.at[0], y: s.at[1] }); } if (w.tickN % 5) return; const l = w.live().filter(p => far(w.body(p), { x: s.at[0], y: s.at[1] }) < s.r); for (const p of l) p.mark += l.length === 1 ? 2 : 1; },
    think(w, s, p, u, k) { const t = w.time - w.m.from, [x, y] = k && t % 12 > [12, 11.2, 11][k] && t < 36 ? s.then : s.at, d = Math.hypot(u.x - x, u.y - y); if (d > s.r * [.8, .6, .4][k] || w.rnd() < .03) w.walk(u, cl(x + (w.rnd() - .5) * s.r * [1.2, .8, .4][k]), cl(y + (w.rnd() - .5) * s.r * [1.2, .8, .4][k])); if (d > 420 && w.rnd() < .3 * k) w.act(p, 'dash', { at: [x, y] }); if (d < s.r + 40 && w.live().some(q => q !== p && far(w.body(q), u) < 130) && w.rnd() < [.12, .4, .8][k]) w.act(p, 'push', {}); },
  },
  floor: {
    start: () => ({ gone: Array(SIDE * SIDE).fill(0), loose: 20 }),   // 0 whole, else the time it falls (or fell)
    play(w, s, t) {
      const T = w.time; for (const p of w.live()) { const u = w.body(p), i = slabOf(u.x), j = slabOf(u.y), k = j * SIDE + i; if (!inside(i, SIDE) || !inside(j, SIDE)) continue; const g = s.gone[k]; if (!g) { if (t > .8) this.crack(w, s, k, 1.1); } else if (T >= g && !(u.flung?.hop)) w.knockOut(p); }
      const back = 4.5 + t * .22; s.gone.forEach((g, k) => { if (g && T > g + back) { s.gone[k] = 0; w.emit('slab', { k, t: 0 }); } });
      if (t >= s.loose) { s.loose = t + Math.max(.25, 1.1 - t * .012); const l = s.gone.map((g, k) => g ? -1 : k).filter(k => k >= 0); if (l.length) this.crack(w, s, l[w.int(0, l.length - 1)], 1.6); }
    },
    crack(w, s, k, wait) { s.gone[k] = +(w.time + wait).toFixed(2); w.emit('slab', { k, t: s.gone[k] }); },
    think(w, s, p, u, k) {
      const T = w.time, I = slabOf(u.x), J = slabOf(u.y), ok = (i, j, e) => { if (!inside(i, SIDE) || !inside(j, SIDE)) return false; const g = s.gone[j * SIDE + i]; return !g || g > T + e; }, whole = (i, j) => inside(i, SIDE) && inside(j, SIDE) && !s.gone[j * SIDE + i]; if (w.rnd() < [.3, .14, .02][k]) return; const o = u.order; if (o?.t === 'move' && Math.hypot(o.x - u.x, o.y - u.y) > 30 && whole(slabOf(o.x), slabOf(o.y)) && ok(slabOf((o.x + u.x) / 2), slabOf((o.y + u.y) / 2), .3)) return; let b = null, m = -1e9;
      for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) { if (!a && !c) continue; const i = I + a, j = J + c; if (!whole(i, j)) continue; const x = slabAt(i), y = slabAt(j), d = Math.hypot(x - u.x, y - u.y); let way = true; for (let q = .2; q < 1; q += .2) if (!ok(slabOf(u.x + (x - u.x) * q), slabOf(u.y + (y - u.y) * q), d * q / 300)) way = false; let n = 0; for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) if (whole(i + e, j + f)) n++; const v = (way ? 0 : -60) + (k ? n * 3 : w.rnd() * 20) - d * .05 - (w.live().some(q => q !== p && far(w.body(q), { x, y }) < 130) ? 8 : 0) + w.rnd() * 3; if (v > m) { m = v; b = [x, y, way]; } }
      if (!b) { let d = 1e9; for (let q = 0; q < SIDE * SIDE; q++) if (!s.gone[q]) { const x = slabAt(q % SIDE), y = slabAt(Math.floor(q / SIDE)), e = Math.hypot(x - u.x, y - u.y); if (e < d) { d = e; b = [x, y, false]; } } } if (!b) return; const here = s.gone[J * SIDE + I]; if (b[2]) w.walk(u, b[0], b[1]); else if (!here || here - T < .5) { w.walk(u, b[0], b[1]); if (k || w.rnd() < .5) w.act(p, 'dash', { at: b }); }
    },
  },
  rocks: {
    from: (w, i, n) => [(i - (n - 1) / 2) * Math.min(150, 1600 / n), -GOAL - 110],
    start: w => ({ rows: Array.from({ length: ROWS }, (_, i) => ({ y: rowY(i), v: (i % 2 ? 1 : -1) * w.int(300, 560), n: w.int(3, 4), off: w.int(0, SPAN) })) }),
    play(w, s, t) { for (const p of w.live()) { const u = w.body(p), up = p.mark % 2 === 0; if (up ? u.y > GOAL : u.y < -GOAL) { p.mark++; w.emit('crossed', { on: p.id, n: p.mark, x: Math.round(u.x), y: Math.round(u.y) }); continue; } const row = s.rows.find(r => Math.abs(r.y - u.y) < BALL + 18); if (row && rocksAt(row, t).some(x => Math.abs(x) < 1000 && Math.hypot(x - u.x, row.y - u.y) < BALL + 16)) { w.emit('knocked', { on: p.id, x: Math.round(u.x), y: Math.round(u.y) }); w.putAt(u, cl(u.x), up ? -GOAL - 110 : GOAL + 110); p.wait = w.time + .6; } } },
    think(w, s, p, u, k) {
      if (p.wait > w.time) return; const t = w.time - w.m.from, dir = p.mark % 2 ? -1 : 1, next = s.rows.filter(r => dir > 0 ? r.y > u.y + 20 : r.y < u.y - 20).sort((a, b) => dir * (a.y - b.y))[0]; if (!next) { w.walk(u, u.x, dir * (GOAL + 100)); return; } const stop = next.y + dir * LANE / 2, wait = next.y - dir * LANE / 2; if (Math.abs(u.y - wait) > 46 && dir * (wait - u.y) > 0) { w.walk(u, u.x, wait); return; }
      const safe = x => { for (let q = 0; q <= 1; q += .1) { const y = u.y + (stop - u.y) * q, e = t + Math.hypot(x - u.x, stop - u.y) * q / 290, X = u.x + (x - u.x) * q; if (rocksAt(next, e).some(r => Math.hypot(r - X, next.y - y) < BALL + [12, 32, 30][k])) return false; } return true; }; if (w.rnd() < [.06, .012, 0][k]) { w.walk(u, u.x, stop); return; } for (const e of k === 2 ? [0, 70, -70, 140, -140, 220, -220, 300, -300] : [0, 110, -110, 220, -220]) { const x = cl(u.x + e); if (safe(x)) { w.walk(u, x, stop); return; } }
    },
  },
  colours: {
    start(w) { const s = { pads: [], call: -1, turn: 0, till: 0, down: 0 }; this.deal(w, s); return s; },
    deal(w, s) { const l = Array.from({ length: 16 }, (_, i) => i % 4); for (let i = 15; i > 0; i--) { const j = w.int(0, i); [l[i], l[j]] = [l[j], l[i]]; } s.pads = l; },
    play(w, s, t) {
      if (s.down && t >= s.down) { s.down = 0; s.call = -1; this.deal(w, s); s.next = t + .9; w.emit('pads', { l: s.pads }); } if (s.call < 0 && !s.down && t >= (s.next ?? 1)) { s.turn++; s.call = w.int(0, 3); s.born = t; s.till = t + Math.max(1.25, 4 - s.turn * .26); w.emit('call', { c: s.call, s: +(s.till - t).toFixed(2) }); }
      if (s.call >= 0 && !s.down && t >= s.till) { s.down = t + 1.5; w.emit('padsfall', { c: s.call }); } if (s.down && t > s.till + .12) for (const p of w.live()) { const u = w.body(p), i = Math.floor((u.x + HALF) / PAD), j = Math.floor((u.y + HALF) / PAD); if (inside(i, 4) && inside(j, 4) && s.pads[j * 4 + i] !== s.call && !u.flung?.hop) w.knockOut(p); }
    },
    think(w, s, p, u, k) { const t = w.time - w.m.from; if (s.call < 0) { if (w.rnd() < .15) w.walk(u, cl(u.x * .5 + (w.rnd() - .5) * 500, 500), cl(u.y * .5 + (w.rnd() - .5) * 500, 500)); p.pad = undefined; return; } if (t - s.born < [1.1, .6, .32][k] + (p.id % 3) * .08) return; if (p.pad === undefined) { let b = 0, d = 1e9; const wrong = w.rnd() < [.12, .03, .005][k]; s.pads.forEach((c, i) => { if ((c === s.call) === wrong) return; const e = Math.hypot((i % 4 + .5) * PAD - HALF - u.x, (Math.floor(i / 4) + .5) * PAD - HALF - u.y) + w.rnd() * [300, 60, 0][k]; if (e < d) { d = e; b = i; } }); p.pad = b; } const x = (p.pad % 4 + .5) * PAD - HALF, y = (Math.floor(p.pad / 4) + .5) * PAD - HALF, off = Math.max(Math.abs(x - u.x), Math.abs(y - u.y)); if (off > 150) { w.walk(u, x + (p.id % 3 - 1) * 90, y + (p.id % 4 - 1.5) * 60); if (k && off > PAD / 2 + 60 && s.till - t < .9) w.act(p, 'dash', { at: [x, y] }); } else if (k === 2 && s.till - t < .7 && s.till > t && w.live().some(q => q !== p && far(w.body(q), u) < 110) && w.rnd() < .4) w.act(p, 'push', {}); },
  },
  wolves: {
    start: () => ({ wolves: [], n: 0 }),
    play(w, s, t) {
      const L = w.live(); if (!s.n) { if (t < .1) return; s.n = Math.max(1, Math.round(L.length / 5)); const l = [...L]; for (let i = 0; i < s.n; i++) { const p = l.splice(w.int(0, l.length - 1), 1)[0]; this.turn(w, s, p); p.first = true; } return; } const sheep = L.filter(p => !s.wolves.includes(p.id)), worth = Math.round(55 / Math.max(1, L.length - s.n)); for (const p of sheep) if (w.tickN % 10 === 0) p.mark += 1;
      for (const id of [...s.wolves]) { const p = w.players[id], u = w.body(p); if (w.time < p.wait) continue; const q = sheep.find(q => !s.wolves.includes(q.id) && far(w.body(q), u) < 64); if (q) { p.mark += worth; w.emit('bitten', { on: q.id, by: p.id, v: worth, x: Math.round(u.x), y: Math.round(u.y) }); this.turn(w, s, q); } } if (sheep.every(p => s.wolves.includes(p.id))) w.m.stop = true;
    },
    turn(w, s, p) { s.wolves.push(p.id); w.dress(p, 'party-wolf'); p.wait = w.time + .9; },
    think(w, s, p, u, k) { const wolf = s.wolves.includes(p.id), L = w.live(); if (wolf) { if (w.time < p.wait) return; const t = L.filter(q => !s.wolves.includes(q.id)).map(q => w.body(q)).sort((a, b) => far(a, u) - far(b, u))[0]; if (!t) return; const e = k ? Math.min(.5, far(t, u) / 500) * 10 : 0; w.walk(u, cl(t.x + (t.vx ?? 0) * e), cl(t.y + (t.vy ?? 0) * e)); if (far(t, u) < 320 && w.rnd() < [.08, .3, .6][k]) w.act(p, 'dash', { at: [t.x, t.y] }); return; } const foes = s.wolves.map(i => w.body(w.players[i])).filter(f => f && far(f, u) < [350, 540, 700][k]); if (foes.length) { w.walk(u, ...away(w, u, foes)); if (foes.some(f => far(f, u) < 145) && w.rnd() < [.06, .3, .7][k]) w.act(p, 'push', {}); } },
    stop(w, s) { for (const i of s.wolves) w.dress(w.players[i], lookOf(w.players[i].look)); },
  },
};
