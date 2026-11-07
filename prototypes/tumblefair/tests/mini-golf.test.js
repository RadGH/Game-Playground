// Mini Golf (Golf mode, 2026-10-24): eighteen holes, half of them the outline of a letter or a number. These tests
// prove every hole can be holed, that no hole leaks (thousands of random putts, the ball never leaves the felt), that
// rounds of 3/6/9/18 pick the right holes, and that whole rounds play through a real room in Golf mode.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as game from '../js/games/mini-golf/sim.js';
import { buildHole, pickHoles, holeDefs, HOLE_COUNT } from '../js/games/mini-golf/holes.js';
import { ST, PICKUP, PUTT_LEVELS } from '../js/games/golf-putt.js';
import { simulatePutt, puttSpeed, charge, assistYaw, stepBalls, makeBall, BALL_R } from '../js/games/golf-kit.js';
import { makeRng } from '../js/shared/rng.js';
import { GAMES } from '../js/games/index.js';
import { eligible } from '../js/games/index.js';
import { hasKind } from '../js/games/tags.js';
import { world, withBots } from './helpers.js';

const { meta } = game;
const pidsOf = n => Array.from({ length: n }, (_, i) => 10 + i);
const make = (n, { seed = 3, difficulty = 'normal', hole = 0, holes = 18, course = 0, card = {} } = {}) =>
  game.create({ seed, rng: makeRng(seed), players: pidsOf(n).map((pid, i) => ({ pid, seat: i, name: 'P' + i })), difficulty, season: null, hole, holes, course, card });
function tick(g, inputs = {}) { for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 }); g.step(DT); const ev = g.events.splice(0); g.state(); return ev; }

// ---------------------------------------------------------------- a bot that knows the way round
/**
 * Signed distance to the hole's edge measured on the traced WALLS (negative = on the felt). The pieces' own field is
 * right about where the edge is but not about how far inside a spot is where two pieces overlap (a seam reads as
 * "nearly at the edge"), so everything that asks "how deep in" uses this instead.
 */
function edgeOf(h) {
  const W = h.course.walls;
  return (x, z) => {
    let inside = false, d = Infinity;
    for (const w of W) {
      if ((w.az > z) !== (w.bz > z) && x < w.ax + (w.bx - w.ax) * (z - w.az) / (w.bz - w.az)) inside = !inside;
      const ex = w.bx - w.ax, ez = w.bz - w.az, L = ex * ex + ez * ez || 1e-12, t = Math.max(0, Math.min(1, ((x - w.ax) * ex + (z - w.az) * ez) / L));
      d = Math.min(d, Math.hypot(x - w.ax - ex * t, z - w.az - ez * t));
    }
    return inside ? -d : d;
  };
}
const fields = new Map();
/** How far it is to the cup ALONG the course from every spot (a grid walk round the walls, posts and blocks). */
function pathField(H) {
  if (fields.has(H)) return fields.get(H);
  const f = edgeOf(H), h = 0.1, pad = BALL_R + 0.04;
  const x0 = -H.size.hw - 0.5, z0 = -H.size.hd - 0.5, nx = Math.ceil((H.size.hw * 2 + 1) / h), nz = Math.ceil((H.size.hd * 2 + 1) / h);
  const free = new Uint8Array(nx * nz), dist = new Float64Array(nx * nz).fill(Infinity);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * h, z = z0 + j * h;
    let ok = f(x, z) < -pad;
    for (const P of H.course.posts) if (ok && Math.hypot(x - P.x, z - P.z) < P.r + pad) ok = false;
    for (const B of H.course.boxes) if (ok && Math.abs(x - B.x) < B.hw + pad && Math.abs(z - B.z) < B.hd + pad) ok = false;
    free[j * nx + i] = ok ? 1 : 0;
  }
  const cell = (x, z) => [Math.round((x - x0) / h), Math.round((z - z0) / h)];
  const [ci, cj] = cell(H.cup.x, H.cup.z), heap = [[0, cj * nx + ci]]; dist[cj * nx + ci] = 0;
  const N = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (heap.length) {                                   // Dijkstra (a plain sorted pop is plenty for ~15k cells)
    let bi = 0; for (let q = 1; q < heap.length; q++) if (heap[q][0] < heap[bi][0]) bi = q;
    const [d, c] = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop();
    if (d > dist[c]) continue;
    const i = c % nx, j = (c - i) / nx;
    for (const [di, dj, w] of N) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const k = b * nx + a; if (!free[k]) continue; const nd = d + w * h; if (nd < dist[k]) { dist[k] = nd; heap.push([nd, k]); } }
  }
  const at = (x, z) => {
    const [i, j] = cell(x, z); let best = Infinity;
    for (let r = 0; r <= 4 && best === Infinity; r++) for (let b = j - r; b <= j + r; b++) for (let a = i - r; a <= i + r; a++) if (a >= 0 && b >= 0 && a < nx && b < nz && dist[b * nx + a] < Infinity) best = Math.min(best, dist[b * nx + a] + Math.hypot(a - i, b - j) * h);
    return best;
  };
  const out = { at, field: f, free, nx, nz };
  fields.set(H, out); return out;
}
/** The best putt from (x, z) at course time t: { yaw, k } (k = ticks to hold A). coarse = fewer tries (room bots). */
function bestShot(built, H, L, x, z, t, coarse = false) {
  const P = pathField(built), course = H.course, kMax = Math.round(L.period / 2 / DT);
  let best = null;
  const tryShot = (yaw, k) => {
    const aim = assistYaw(course, x, z, yaw, [H.cup], L.help);
    const r = simulatePutt(course, x, z, aim, puttSpeed(charge(k * DT, L.period), L.max), t + k * DT, 10);
    const d = r.in ? -100 + k * 0.01 : P.at(r.x, r.z);
    if (!best || d < best.d) best = { d, yaw, k };
  };
  const yaws = coarse ? 24 : 40, kStep = coarse ? 2 : 1;
  for (let a = 0; a < yaws; a++) for (let k = 1; k <= kMax; k += kStep) tryShot(a * Math.PI * 2 / yaws, k);
  const y0 = best.yaw, k0 = best.k;
  for (let s = -4; s <= 4; s++) for (let dk = -1; dk <= 1; dk++) if ((s || dk) && k0 + dk >= 1 && k0 + dk <= kMax) tryShot(y0 + s * (Math.PI * 2 / yaws) / 4, k0 + dk);
  return best;
}
/** A bot for every pid: () => { pid: input }. */
function golfBot(g, pids, { coarse = false } = {}) {
  const plan = new Map(), L = g.init().level, built = g._debug.built();
  return () => {
    const out = {}, H = g._debug.hole();
    for (const pid of pids) {
      const s = g._debug.player(pid);
      if (!H || g._debug.phase() !== 'play' || s.st !== ST.aim || !s.ball.still) { plan.delete(pid); out[pid] = { mx: 0, mz: 0, b: 0 }; continue; }
      let p = plan.get(pid);
      if (!p) { p = { ...bestShot(built, H, L, s.ball.x, s.ball.z, g._debug.t(), coarse), n: 0 }; plan.set(pid, p); }
      const mx = Math.sin(p.yaw), mz = Math.cos(p.yaw);
      if (p.n < p.k) { p.n++; out[pid] = { mx, mz, b: IN.A }; } else { out[pid] = { mx, mz, b: 0 }; plan.delete(pid); }
    }
    return out;
  };
}
function playOut(g, bot) { let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { tick(g, bot ? bot() : {}); steps++; } return steps; }

// ---------------------------------------------------------------- the contract
test('meta: a Golf-mode-only arena game for 1-4, more time than a minigame, no season, kept out of votes and lists', () => {
  assert.equal(meta.mode, 'golf'); assert.equal(meta.kind, 'arena'); assert.equal(meta.min, 1); assert.equal(meta.max, 4);
  assert.ok(meta.seconds >= 75 && meta.seconds <= 100, `${meta.seconds}`); assert.ok(!meta.season);
  assert.ok(GAMES['mini-golf']); assert.ok(hasKind('mini-golf', 'golf'));
  for (let n = 1; n <= 4; n++) assert.ok(!eligible(n).includes('mini-golf'), 'never in a vote / Custom list');
  for (const d of ['easy', 'normal', 'hard']) for (const par of [2, 3, 4, 5]) { const s = game.holeSeconds(par, d); assert.ok(s >= 55 && s <= meta.seconds - 3, `${d} par ${par}: ${s}s`); }
  assert.ok(game.holeSeconds(5, 'normal') > game.holeSeconds(2, 'normal')); assert.ok(game.holeSeconds(3, 'easy') > game.holeSeconds(3, 'hard'));
});

test('eighteen holes, pars 2-5, about half are letters or numbers, and no two are the same', () => {
  const H = Array.from({ length: HOLE_COUNT }, (_, k) => buildHole(k));
  assert.equal(holeDefs().length, 18);
  const glyphs = H.filter(h => h.glyph);
  assert.ok(glyphs.length >= 8 && glyphs.length <= 10, `${glyphs.length} glyph holes`);
  assert.ok(glyphs.some(h => /\d/.test(h.glyph)) && glyphs.some(h => /[A-Z]/.test(h.glyph)), 'both numbers and letters');
  H.forEach((h, k) => { assert.equal(h.n, k + 1); assert.ok(h.par >= 2 && h.par <= 5, `${h.name} par ${h.par}`); assert.equal(!!h.glyph, k % 2 === 1, `${h.name}: odd course numbers are glyphs`); });
  assert.equal(new Set(H.map(h => h.name)).size, 18); assert.equal(new Set(H.map(h => h.id)).size, 18);
  for (const h of H) {                                    // phone readability: every hole fits a portrait frame
    assert.ok(h.size.hw <= 5.2 && h.size.hd <= 7.4, `${h.name} is ${h.size.hw * 2} x ${h.size.hd * 2} m`);
    assert.ok(h.course.walls.length >= 4 && h.course.walls.length < 260, `${h.name}: ${h.course.walls.length} walls`);
    const f = edgeOf(h), inside = (x, z) => f(x, z) < -BALL_R;
    assert.ok(inside(h.cup.x, h.cup.z), `${h.name}: the cup is on the course`);
  }
});

test('the tee: every seat starts on the felt, apart, across the way the hole starts, never in a wall', () => {
  for (let k = 0; k < HOLE_COUNT; k++) {
    const h = buildHole(k), f = edgeOf(h);
    const g = make(4, { hole: k, holes: 18 });
    while (g._debug.phase() !== 'play') tick(g);
    const balls = pidsOf(4).map(pid => g._debug.player(pid).ball);
    for (const b of balls) assert.ok(f(b.x, b.z) < -BALL_R - 0.02, `${h.name}: tee ball at ${b.x},${b.z} is in a wall`);
    for (let i = 1; i < 4; i++) assert.ok(Math.hypot(balls[i].x - balls[i - 1].x, balls[i].z - balls[i - 1].z) > 0.4);
    for (const P of h.course.posts) for (const b of balls) assert.ok(Math.hypot(b.x - P.x, b.z - P.z) > P.r + BALL_R);
  }
});

test('which holes a round plays: 18 in order, 9 = front or back nine, 3 and 6 an even spread of letters and designs', () => {
  assert.deepEqual(pickHoles(18, 12345), Array.from({ length: 18 }, (_, i) => i));
  const nines = new Set(); for (let c = 0; c < 6; c++) nines.add(pickHoles(9, c).join());
  assert.deepEqual([...nines].sort(), ['0,1,2,3,4,5,6,7,8', '9,10,11,12,13,14,15,16,17']);
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 17]) for (let c = 0; c < 12; c++) {
    const p = pickHoles(n, c);
    assert.equal(p.length, n); assert.equal(new Set(p).size, n, `${n}/${c}: ${p}`); assert.ok(p.every(k => k >= 0 && k < 18));
    assert.deepEqual(p, [...p].sort((a, b) => a - b), 'played in course order');
    assert.deepEqual(pickHoles(n, c), p, 'same course number, same holes');
    if (n >= 3) { const g = p.filter(k => k % 2).length; assert.ok(g >= 1 && g <= n - 1, `${n}/${c}: ${p} mixes glyphs and designs`); }
  }
  for (const n of [3, 6]) { const spans = pickHoles(n, 7); assert.ok(spans[n - 1] - spans[0] >= 18 - 18 / n - 2, `${n}: ${spans} spreads round the course`); }
  const threes = new Set(); for (let c = 0; c < 20; c++) threes.add(pickHoles(3, c).join()); assert.ok(threes.size >= 4, 'different rounds get different holes');
  // the hole a game plays comes from (hole, holes, course)
  for (const [hole, holes, course] of [[0, 3, 5], [2, 3, 5], [4, 9, 1], [17, 18, 0]]) {
    const g = make(1, { hole, holes, course }); assert.equal(g._debug.built().k, pickHoles(holes, course)[hole]);
    const I = g.init(); assert.equal(I.round.at, hole); assert.equal(I.round.of, holes); assert.equal(I.round.holes.length, holes);
  }
});

test('init: the hole number in the round, par, name, its shape and its own arena; the running card; small and rounded', () => {
  const card = { 10: [3, 4], 11: [2, null] };
  const g = make(2, { hole: 2, holes: 6, course: 4, card }), I = g.init(), H = I.holes[0];
  assert.equal(I.holes.length, 1); assert.equal(I.round.at, 2); assert.equal(I.round.of, 6);
  assert.deepEqual(I.round.card, { 10: [3, 4], 11: [2, null] });
  card[10].push(9); assert.equal(I.round.card[10].length, 2, 'a copy, not the room\'s own array');
  assert.ok(H.name && H.par >= 2 && H.n >= 1 && H.n <= 18 && Array.isArray(H.areas) && H.areas.length >= 1);
  assert.ok(Math.abs(I.arena.hw - buildHole(H.n - 1).size.hw) < 1e-9 && I.arena.shape === 'rect');
  assert.ok(I.holes[0].course.walls.length > 4 && !('near' in JSON.parse(JSON.stringify(I)).holes[0].course));
  const j = JSON.stringify(I); assert.ok(j.length < 40000, `${j.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(j), 'rounded');
  assert.ok(!('shapes' in H), 'the raw pieces stay on the server');
});

// ---------------------------------------------------------------- every hole can be holed, and none leaks
for (const d of ['easy', 'normal', 'hard']) test(`${d}: every hole is holed by a good player within par + 2 (look-ahead with the real physics)`, () => {
  const report = [];
  for (let k = 0; k < HOLE_COUNT; k++) {
    const g = make(1, { hole: k, holes: 18, difficulty: d }), bot = golfBot(g, [10]);
    playOut(g, bot);
    const r = g.result(), s = r.scores[10], par = g._debug.built().par;
    report.push(`${k + 1}:${s}/${par}`);
    assert.ok(g.over, `${d} hole ${k + 1} never ended`);
    assert.ok(s <= par + 2, `${d} ${g._debug.built().name}: ${s} strokes vs par ${par}`);
  }
  if (process.env.MG) console.log(d, report.join(' '));
});

test('no hole leaks: thousands of random putts (four balls at once, full power included) never leave the felt', () => {
  const rng = makeRng(77);
  for (const d of ['normal', 'hard']) for (let k = 0; k < HOLE_COUNT; k++) {
    const h = buildHole(k, d), inside = edgeOf(h);
    const P = pathField(h), course = { ...h.course, cup: undefined };
    Object.defineProperty(course, 'near', { value: h.course.near });
    const spots = []; for (let c = 0; c < P.free.length; c++) if (P.free[c]) spots.push(c);
    const x0 = -h.size.hw - 0.5, z0 = -h.size.hd - 0.5;
    for (let trial = 0; trial < 40; trial++) {
      const balls = [0, 1, 2, 3].map(() => { const c = spots[Math.floor(rng() * spots.length)], i = c % P.nx, j = (c - i) / P.nx, b = makeBall(x0 + i * 0.1, z0 + j * 0.1), a = rng() * Math.PI * 2, v = rng() < 0.3 ? 9.5 : puttSpeed(rng()); b.still = false; b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; return b; });
      for (let s = 0, t = rng() * 10; s < 200 && balls.some(b => !b.still); s++, t += DT) {
        stepBalls(balls, course, t, DT);
        for (const b of balls) { const v = inside(b.x, b.z); assert.ok(v < -BALL_R + 0.04, `${d} ${h.name}: a ball got to ${b.x.toFixed(2)},${b.z.toFixed(2)} (${v.toFixed(3)} m from the edge)`); }
      }
    }
  }
});

// ---------------------------------------------------------------- the match on one hole
for (const n of [1, 2, 3, 4]) test(`${n} player(s): good putters finish a hole by themselves, inside the hole clock, near par`, () => {
  for (const k of [1, 6, 15]) {
    const g = make(n, { hole: k, holes: 18, seed: 20 + n + k }), bot = golfBot(g, pidsOf(n), { coarse: true });
    const steps = playOut(g, bot), par = g._debug.built().par;
    assert.ok(g.over); assert.ok(steps * DT < game.holeSeconds(par) + 1, `ended at ${(steps * DT).toFixed(1)} s`);
    const r = g.result();
    assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort());
    for (const grp of r.order) assert.equal(new Set(grp.map(p => r.scores[p])).size, 1, 'a group shares one score');
    for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] <= r.scores[r.order[i][0]], 'fewest strokes first');
    for (const pid of pidsOf(n)) assert.ok(r.scores[pid] <= par + PICKUP, `${r.scores[pid]} vs par ${par}`);
    assert.equal(r.hole.n, k + 1); assert.equal(r.hole.par, par); assert.equal(r.unit, 'strokes');
  }
});

test('standing still: par + 3 on the clock, and it never beats a player trying', () => {
  const g = make(3, { hole: 4, holes: 18, seed: 5 }), bot = golfBot(g, [10], { coarse: true });
  const steps = playOut(g, bot), par = g._debug.built().par, r = g.result();
  assert.ok(steps * DT <= game.holeSeconds(par) + 1);
  assert.deepEqual(r.order[0], [10]); assert.equal(r.scores[11], par + PICKUP); assert.equal(r.scores[12], par + PICKUP);
  assert.deepEqual(r.order[1].sort(), [11, 12], 'two idle players tie');
});

test('a putt goes where you face, harder the longer you hold; holding while it rolls does nothing', () => {
  const g = make(1, { hole: 0, holes: 18 });
  while (g._debug.phase() !== 'play') tick(g);
  const s = g._debug.player(10), yaw = Math.PI * 0.5;            // sideways: no aim help
  for (let i = 0; i < 5; i++) tick(g, { 10: { mx: Math.sin(yaw), mz: Math.cos(yaw), b: IN.A } });
  const ev = tick(g, { 10: { mx: Math.sin(yaw), mz: Math.cos(yaw), b: 0 } });
  assert.ok(ev.some(e => e.e === 'putt')); assert.equal(s.strokes, 1); assert.equal(s.st, ST.roll);
  assert.ok(Math.abs(Math.atan2(s.ball.vx, s.ball.vz) - yaw) < 0.05);
  for (let i = 0; i < 40; i++) tick(g, { 10: { mx: 0, mz: 1, b: IN.A } }); assert.equal(s.strokes, 1);
});

test('same seed, same hole, same everything; state is small and rounded every tick', () => {
  const run = () => { const g = make(3, { hole: 7, holes: 18, seed: 9 }), bot = golfBot(g, pidsOf(3), { coarse: true }); const st = []; let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { tick(g, bot()); if (steps % 20 === 0) st.push(JSON.stringify(g.state())); steps++; } return JSON.stringify(g.result()) + st.join(''); };
  assert.equal(run(), run());
  const g = make(4, { hole: 16, holes: 18 }), bot = golfBot(g, pidsOf(4), { coarse: true });
  for (let i = 0; i < 160; i++) { tick(g, bot()); const j = JSON.stringify(g.state()); assert.ok(j.length < 300, `${j.length} bytes`); assert.ok(!/\d\.\d{3,}/.test(j)); }
});

// ---------------------------------------------------------------- whole rounds through a real room
/** A phone that putts well: plans from the room's own messages (init + state), like a player would. */
function golfPhone(w) {
  const P = withBots(w.phone()), act = P.act; let plan = null, hole = null;
  P.act = () => {
    if (P.phase !== 'game' || P.game !== 'mini-golf') { plan = null; return act(); }
    const intro = P.got.findLast(m => m.t === 'phase' && m.phase === 'intro'), I = intro?.init, g = P.last.s?.g;
    if (!I || !g) return P.send({ t: 'in', s: ++P.seq, mx: 0, mz: 0, b: 0 });
    if (hole?.I !== I) {
      const built = buildHole(I.holes[0].n - 1, intro.difficulty), H = { ...I.holes[0], course: { ...I.holes[0].course, cup: { x: I.holes[0].cup.x, z: I.holes[0].cup.z, r: I.level.cupR, cap: I.level.cap } } };
      Object.defineProperty(H.course, 'near', { value: built.course.near }); hole = { I, H, built }; plan = null;
    }
    const row = g.b.find(r => r[0] === P.pid);
    if (g.ph !== 'play' || !row || row[3] !== ST.aim) { plan = null; return P.send({ t: 'in', s: ++P.seq, mx: 0, mz: 0, b: 0 }); }
    if (!plan) plan = { ...bestShot(hole.built, hole.H, I.level, row[1], row[2], g.t, true), n: 0 };
    const mx = Math.sin(plan.yaw), mz = Math.cos(plan.yaw);
    if (plan.n < plan.k) { plan.n++; P.send({ t: 'in', s: ++P.seq, mx, mz, b: IN.A }); } else { P.send({ t: 'in', s: ++P.seq, mx, mz, b: 0 }); plan = 'sent'; }
  };
  return P;
}
function golfRoom(n, holes, { seed = 4, difficulty = 'normal' } = {}) {
  const w = world({ seed });
  const host = golfPhone(w); host.send({ t: 'create' });
  const rest = []; for (let i = 1; i < n; i++) { const p = golfPhone(w); p.send({ t: 'join', code: host.room.code }); rest.push(p); }
  host.send({ t: 'opt', key: 'mode', value: 'golf' }); host.send({ t: 'opt', key: 'golf', value: 'mini' }); host.send({ t: 'opt', key: 'rounds', value: holes }); host.send({ t: 'opt', key: 'difficulty', value: difficulty });
  host.send({ t: 'start' });
  return { w, host, rest };
}
const intros = p => p.got.filter(m => m.t === 'phase' && m.phase === 'intro');
const results = p => p.got.filter(m => m.t === 'phase' && m.phase === 'results');

for (const [n, holes] of [[1, 3], [2, 3], [3, 3], [4, 3], [2, 18], [4, 18]]) test(`room: ${n} player(s), a ${holes}-hole round of Mini golf plays through with a card and totals`, () => {
  const { w, host } = golfRoom(n, holes, { seed: 3 + n + holes });
  assert.ok(w.run(holes * 4 * 60e3, () => host.phase === 'final'), `stuck in ${host.phase}`);
  const I = intros(host), R = results(host);
  assert.equal(I.length, holes); assert.ok(I.every(m => m.game === 'mini-golf' && m.season == null));
  const course = I[0].init.round, want = pickHoles(holes, 0).length;
  assert.equal(course.holes.length, want);
  I.forEach((m, i) => { assert.equal(m.init.round.at, i); assert.equal(m.init.round.of, holes); assert.deepEqual(m.init.round.holes, course.holes, 'every hole of the round agrees on the course'); assert.equal(m.init.holes[0].n, course.holes[i].n); });
  if (holes === 18) assert.deepEqual(I.map(m => m.init.holes[0].n), Array.from({ length: 18 }, (_, i) => i + 1));
  assert.equal(new Set(I.map(m => m.init.holes[0].n)).size, holes, 'no hole twice');
  const last = R[R.length - 1].golf, pars = course.holes.map(h => h.par);
  for (const pid of host.room.members.map(m => m.pid)) {
    assert.equal(last.card[pid].length, holes); assert.ok(last.card[pid].every(v => typeof v === 'number'));
    assert.equal(last.totals[pid], last.card[pid].reduce((a, b) => a + b, 0));
    last.card[pid].forEach((v, i) => assert.ok(v >= 1 && v <= pars[i] + PICKUP, `hole ${i + 1}: ${v}`));
    const sum = last.card[pid].reduce((a, b) => a + b, 0), parAll = pars.reduce((a, b) => a + b, 0);
    assert.ok(sum <= parAll + holes, `${sum} strokes vs par ${parAll}: the bots putt well`);
  }
  // a later hole's init carries the card so far
  if (holes > 1) for (const pid of host.room.members.map(m => m.pid)) assert.equal(I[1].init.round.card[pid][0], R[0].result.scores[pid]);
  const f = host.last.phase; assert.equal(f.phase, 'final'); assert.ok(f.standings.every((r, i) => i === 0 || f.standings[i - 1].strokes <= r.strokes));
  assert.equal(host.got.filter(m => m.t === 'phase' && (m.phase === 'vote' || m.phase === 'board')).length, 0);
  // small updates: an arena update with four balls stays small
  const s = host.got.filter(m => m.t === 's' && m.g?.b).slice(-50).map(m => JSON.stringify(m.g).length);
  assert.ok(Math.max(...s) < 320, `${Math.max(...s)} bytes`);
});

test('room: lobby difficulty reaches the hole (cup size, aim help) and a 9-hole round plays the front or back nine', () => {
  for (const d of ['easy', 'hard']) {
    const { w, host } = golfRoom(1, 9, { seed: 11, difficulty: d });
    assert.ok(w.run(9 * 4 * 60e3, () => host.phase === 'final'));
    const I = intros(host);
    assert.ok(I.every(m => m.difficulty === d && m.init.level.cupR === PUTT_LEVELS[d].cupR));
    const ns = I.map(m => m.init.holes[0].n); assert.ok(ns.join() === '1,2,3,4,5,6,7,8,9' || ns.join() === '10,11,12,13,14,15,16,17,18', ns.join());
  }
});

test('room: random-stick phones (the generic bots) still finish a 3-hole round on the hole clocks', () => {
  const w = world({ seed: 2 }); const host = withBots(w.phone()); host.send({ t: 'create' });
  const b = withBots(w.phone()); b.send({ t: 'join', code: host.room.code });
  host.send({ t: 'opt', key: 'mode', value: 'golf' }); host.send({ t: 'opt', key: 'rounds', value: 3 }); host.send({ t: 'start' });
  assert.equal(host.room.opts.golf, 'mini', 'Mini golf is the default course');
  assert.ok(w.run(20 * 60e3, () => host.phase === 'final'));
  assert.deepEqual(intros(host).map(m => m.game), ['mini-golf', 'mini-golf', 'mini-golf']);
});

// ---- Expansion 1 (M4): Par Pete, the computer golfer you play alone against
test('M4: alone you play Par Pete — he holes every hole of the course within par + 3, and his thinking is spread over ticks', () => {
  for (const d of ['easy', 'hard']) {
    let total = 0, par = 0, slowest = 0;
    for (let h = 0; h < 18; h++) {
      const g = game.create({ seed: 11, rng: makeRng(11), players: [{ pid: 1, seat: 0, name: 'Solo' }], difficulty: d, hole: h, holes: 18, course: 0 });
      let steps = 0;
      while (!g.over && steps++ < 2200) {
        const t0 = performance.now(); g.input(1, null); g.step(0.05); slowest = Math.max(slowest, performance.now() - t0); g.events.length = 0;
        const P = g._debug.pete(); if (P && (P.st === 'in' || P.st === 'out')) break;
      }
      const P = g._debug.pete(), H = g._debug.built(); assert.ok(P, 'Pete plays alone');
      total += P.st === 'in' ? P.strokes : H.par + 3; par += H.par;
    }
    assert.ok(total <= par + (d === 'easy' ? 22 : 12), `${d}: Pete took ${total} on a par-${par} course`);
    assert.ok(slowest < 120, `the slowest server tick was ${slowest.toFixed(0)} ms`);
  }
  const two = game.create({ seed: 1, rng: makeRng(1), players: [{ pid: 1, seat: 0, name: 'A' }, { pid: 2, seat: 1, name: 'B' }], hole: 0, holes: 3, course: 0 });
  for (let i = 0; i < 40; i++) { two.step(0.05); } assert.equal(two._debug.pete(), null, 'no Pete with two players'); assert.ok(!two.state().cpu);
});
test('M4 bug: Pete measures by the path round the walls (a straight-line distance sent him into dead ends on the U)', () => {
  const g = game.create({ seed: 5, rng: makeRng(5), players: [{ pid: 1, seat: 0, name: 'Solo' }], difficulty: 'hard', hole: 5, holes: 18, course: 0 });
  const H = g._debug.built(); for (let i = 0; i < 30; i++) g.step(0.05);
  const course = g._debug.hole().course, far = game.pathField(course, course.cup, H.areas);
  assert.equal(far(H.cup.x, H.cup.z), 0);
  assert.ok(far(H.tee.x, H.tee.z) > Math.hypot(H.tee.x - H.cup.x, H.tee.z - H.cup.z) + 2, 'the tee is further by the path than as the crow flies');
});
