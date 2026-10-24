import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, likeness, cellsOf, ptsOf, pointsFor, ROUNDS, LEVELS, MAX_POINTS } from '../js/games/sketchy-copy/sim.js';
import { SHAPES, SHAPES_HW } from '../js/games/sketchy-copy/shapes.js';

const mk = (n, seed = 3, difficulty = 'normal', season = null) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty, season });
const hx = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
const enc = pts => pts.map(([x, y]) => hx(x) + hx(y)).join('');
/** A copy of a doodle: moved, resized, wobbled by `jitter`, with `drop` of its strokes left out. */
function copy(shape, { jitter = 2, scale = 0.7, dx = 20, dy = -10, drop = 0, seed = 1 } = {}) {
  const r = makeRng(seed);
  return shape.k.filter((_, i) => !drop || r() > drop || i === 0).map(st => st.map(([x, y]) => [(x - 128) * scale + 128 + dx + r.range(-jitter, jitter), (y - 128) * scale + 128 + dy + r.range(-jitter, jitter)]));
}
const scribble = seed => { const r = makeRng(seed); return [Array.from({ length: 40 }, () => [r.range(20, 236), r.range(20, 236)])]; };
/** A drawer: in each draw phase sends its strokes (in chunks), then says done. */
export function drawBot(g, pid, make, { late = 0 } = {}) {
  let doneRound = -1, wait = 0;
  return () => {
    if (g._phase !== 'draw' || doneRound === g._round) { wait = 0; return; }
    if ((wait += 0.05) < late) return;
    doneRound = g._round; const strokes = make(g._list[g._picks[g._round]], g._round);
    strokes.forEach((st, s) => { const p = enc(st); for (let i = 0; i < p.length; i += 200 * 4) g.act(pid, 'ink', { s, p: p.slice(i, i + 800) }); });
    g.act(pid, 'done', true);
  };
}
const run = (g, bots) => { let t = 0; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); g.events.length = 0; t += 0.05; } return t; };

test('the doodles: every one fits the grid, the Halloween list has the same levels in the same order', () => {
  assert.equal(SHAPES.length, SHAPES_HW.length);
  SHAPES.forEach((s, i) => assert.equal(s.lv, SHAPES_HW[i].lv, `${s.id} vs ${SHAPES_HW[i].id}`));
  for (const s of [...SHAPES, ...SHAPES_HW]) { assert.ok(s.name && s.k.length); for (const st of s.k) for (const [x, y] of st) assert.ok(x >= 0 && x <= 255 && y >= 0 && y <= 255 && Number.isInteger(x), `${s.id} ${x},${y}`); assert.ok(cellsOf(s.k).size > 20, s.id); }
  for (const d of Object.keys(LEVELS)) assert.ok(LEVELS[d].lv.every(lv => SHAPES.filter(s => s.lv === lv).length >= 2));
});

test('likeness: the doodle itself is 100%, a moved and shrunk careful copy is high, a sloppy one lower, a scribble low, nothing 0', () => {
  for (const s of [...SHAPES, ...SHAPES_HW]) {
    assert.equal(likeness(s.k, s.k), 100, s.id);
    const good = likeness(s.k, copy(s, { jitter: 3 })), sloppy = likeness(s.k, copy(s, { jitter: 14, drop: 0.5, scale: 0.5 })), mess = likeness(s.k, scribble(s.id.length));
    assert.ok(good >= 70, `${s.id}: careful copy ${good}`);
    assert.ok(good > sloppy && sloppy > mess - 5, `${s.id}: ${good} > ${sloppy} > ${mess}`);
    assert.ok(mess < (s.id === 'web' ? 60 : 40), `${s.id}: scribble ${mess}`);   // a spider web IS a scribble, nearly
    assert.equal(likeness(s.k, []), 0);
  }
  assert.equal(pointsFor(100), 10); assert.equal(pointsFor(44), 4);
  assert.deepEqual(ptsOf('0a0bff00'), [[10, 11], [255, 0]]);
});

test('drawing: chunks append to the stroke they name, bad ink is ignored, the page fills up, clear empties it, done locks it', () => {
  const g = mk(2, 4); while (g._phase !== 'draw') g.step(0.05);
  g.act(1, 'ink', { s: 0, p: '10101111' }); g.act(1, 'ink', { s: 0, p: '2020' }); g.act(1, 'ink', { s: 1, p: '3030' });
  for (const bad of [null, { s: 5, p: '1010' }, { s: 0, p: 'zzzz' }, { s: 0, p: '101' }, { s: 'a', p: '1010' }]) g.act(1, 'ink', bad);
  assert.deepEqual(g._P[1].ink, ['101011112020', '3030']); assert.equal(g._P[1].used, 4);
  g.act(1, 'clear'); assert.equal(g._P[1].ink.length, 0);
  const big = '1010'.repeat(200); for (let s = 0; s < 5; s++) g.act(2, 'ink', { s, p: big });
  assert.equal(g._P[2].used, MAX_POINTS, 'the page is full');
  g.act(2, 'done', true); g.act(2, 'ink', { s: 3, p: '1010' }); assert.equal(g._P[2].used, MAX_POINTS);
  g.act(1, 'done', true); g.step(0.05); assert.equal(g.state().phase, 'draw'); for (let i = 0; i < 10; i++) g.step(0.05);
  assert.equal(g.state().phase, 'reveal', 'everyone done ends the drawing early');
  g.act(9, 'ink', { s: 0, p: '1010' });
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots ends by itself, the careful copier wins, every pid once, small state`, () => {
  const g = mk(n, 10 + n), bots = Array.from({ length: n }, (_, i) => drawBot(g, i + 1, i === 0 ? s => copy(s, { jitter: 2, seed: 1 }) : i === 1 ? s => copy(s, { jitter: 12, drop: 0.5, scale: 0.5, seed: 2 }) : (s, r) => scribble(i * 10 + r), { late: i * 0.5 }));
  let max = 0, t = 0, arts = 0; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); arts += g.events.filter(e => e.e === 'art').length; g.events.length = 0; t += 0.05; max = Math.max(max, JSON.stringify(g.state()).length); }
  assert.ok(g.over && t <= meta.seconds, `took ${t}`); assert.equal(arts, ROUNDS);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.ok(r.scores[1] >= 21, `careful copier scored ${r.scores[1]}`);
  if (n > 1) assert.ok(r.scores[1] > r.scores[n], JSON.stringify(r.scores));
  if (n === 1) assert.ok(r.medal >= 2);
  assert.ok(max < 300, `state up to ${max} bytes`);
  assert.equal(g.init().art.length, ROUNDS, 'a phone joining late still gets the gallery');
});

test('every difficulty ends inside the room clock; Halloween swaps the doodles, not the match; same seed same match', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = mk(2, 5, d), t = run(g, [drawBot(g, 1, s => copy(s)), drawBot(g, 2, (s, r) => scribble(r + 3), { late: 99 })]);
    assert.ok(t <= meta.seconds, `${d}: ${t}`); const r = g.result(); assert.ok(r.scores[1] > r.scores[2], `${d}: ${JSON.stringify(r.scores)}`);
    assert.ok(g._picks.every((i, k) => SHAPES[i].lv === LEVELS[d].lv[k]));
  }
  const a = mk(2, 8), b = mk(2, 8, 'normal', 'halloween'); assert.deepEqual(a._picks, b._picks); assert.equal(b._list, SHAPES_HW);
  const once = () => { const g = mk(3, 9, 'hard'); run(g, [1, 2, 3].map(p => drawBot(g, p, s => copy(s, { jitter: p * 4, seed: p })))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /[!?]$/);
});
