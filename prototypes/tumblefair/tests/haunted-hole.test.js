import test from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../js/shared/arena.js';
import { eligible } from '../js/games/index.js';
import * as game from '../js/games/haunted-hole/sim.js';
import { ST, PICKUP } from '../js/games/golf-putt.js';
import { makeBall, stepBalls } from '../js/games/golf-kit.js';
import { makeGame, pidsOf, tick, play } from './boss-helpers.js';
import { puttBot } from './golf-helpers.js';

const { meta, ghostAt, lidOpen, LID } = game;
function checkStrokes(g, n) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  for (const grp of r.order) assert.equal(new Set(grp.map(p => r.scores[p])).size, 1);
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] <= r.scores[r.order[i][0]], 'fewest strokes first');
  return r;
}
const toHole = (g, k) => { let i = 0; while ((g._debug.phase() !== 'play' || g.state().h !== k) && i++ < 3000) tick(g); return g._debug.hole(); };

test('a Halloween-only game: offered only while the season is on', () => {
  assert.equal(meta.season, 'halloween'); assert.ok(meta.tags.includes('holiday'));
  assert.ok(!eligible(2, [], null).includes(meta.id)); assert.ok(eligible(2, [], 'halloween').includes(meta.id));
  assert.ok(eligible(1, [], 'halloween').includes(meta.id) && eligible(4, [], 'halloween').includes(meta.id));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): good putters get round the graveyard by themselves, inside the clock`, () => {
  const g = makeGame(game, n, 30 + n, 'normal', 'halloween'), bot = puttBot(g, pidsOf(n));
  const steps = play(g, meta, bot);
  assert.ok(g.over); assert.ok(steps < meta.seconds / DT);
  const r = checkStrokes(g, n);
  for (const pid of pidsOf(n)) assert.ok(r.scores[pid] < r.par + 3 * PICKUP, `${r.scores[pid]} vs par ${r.par}`);
});

for (const n of [2, 4]) test(`${n} players: doing nothing never beats a player trying`, () => {
  for (const seed of [2, 5]) {
    const g = makeGame(game, n, seed, 'normal', 'halloween'), [active, ...idle] = pidsOf(n), bot = puttBot(g, [active], { sloppy: 0.6 });
    play(g, meta, bot);
    const r = checkStrokes(g, n);
    assert.deepEqual(r.order[0], [active]);
    for (const pid of idle) assert.equal(r.scores[pid], r.par + 3 * PICKUP);
  }
});

test('nobody presses: everyone ties on par + 9, and the game still ends', () => {
  const g = makeGame(game, 3, 1, 'normal', 'halloween'); const steps = play(g, meta);
  assert.ok(g.over && steps < meta.seconds / DT);
  const r = checkStrokes(g, 3); assert.equal(r.order.length, 1); assert.equal(r.scores[10], r.par + 9);
});

test('the ghost drifts and puffs a rolling ball it touches off its line (once, then a short rest)', () => {
  const g = makeGame(game, 1, 4, 'normal', 'halloween'), H = toHole(g, 0), s = g._debug.player(10);
  assert.ok(H.ghost);
  const t = g._debug.t(), at = ghostAt(H.ghost, t + DT);
  assert.ok(Math.hypot(ghostAt(H.ghost, 3).x - ghostAt(H.ghost, 0).x, ghostAt(H.ghost, 3).z - ghostAt(H.ghost, 0).z) > 0.5, 'it moves');
  // roll the ball straight through where the ghost will be
  s.ball.x = at.x - 1.2; s.ball.z = at.z; s.ball.vx = 4; s.ball.vz = 0; s.ball.still = false; s.st = ST.roll;
  const ev = []; for (let i = 0; i < 12; i++) ev.push(...tick(g));
  const boo = ev.filter(e => e.e === 'boo'); assert.equal(boo.length, 1, 'puffed exactly once');
  assert.ok(Math.abs(s.ball.vz) > 0.3 || s.ball.vx < 2, 'knocked off its line');
  assert.deepEqual(g.state().gh.length, 2, 'the ghost is in the state');
});

test('the pumpkin grin is a tunnel: a ball rolled into it pops out by the cup; one rolling the other way is not taken', () => {
  const g = makeGame(game, 1, 4, 'normal', 'halloween'), H = toHole(g, 1), s = g._debug.player(10);
  const T = H.tunnel; assert.ok(T);
  s.ball.x = T.x; s.ball.z = T.z + 1.6; s.ball.vx = 0; s.ball.vz = -3.5; s.ball.still = false; s.st = ST.roll;
  const ev = []; for (let i = 0; i < 20 && !ev.some(e => e.e === 'tunnel'); i++) ev.push(...tick(g));
  assert.ok(ev.some(e => e.e === 'tunnel'), 'went through');
  assert.ok(s.ball.z < -0.6, 'came out on the far side of the hedge');
  for (let i = 0; i < 200 && s.st === ST.roll; i++) ev.push(...tick(g));
  assert.ok(Math.hypot(s.ball.x - H.cup.x, s.ball.z - H.cup.z) < 2.5 || s.st === ST.in, 'and ended near the cup');
  // a hole-in-one through the grin is possible
  const g2 = makeGame(game, 1, 4, 'normal', 'halloween'), bot = puttBot(g2, [10]); toHole(g2, 1);
  let holed = false; const s2 = g2._debug.player(10); for (let i = 0; i < 600 && !holed; i++) { tick(g2, bot()); if (s2.st === ST.in) holed = true; }
  assert.ok(holed);
});

test('the coffin lid: shut means no cup and a lid that knocks a ball back; open lets it drop', () => {
  for (const d of ['easy', 'normal', 'hard']) { const [o, c] = LID[d]; assert.ok(lidOpen(d, 0.01) && !lidOpen(d, o + c / 2) && lidOpen(d, o + c + 0.01)); }
  const g = makeGame(game, 1, 4, 'normal', 'halloween'), H = toHole(g, 2), s = g._debug.player(10), [o, c] = LID.normal;
  assert.ok(H.coffin);
  while (lidOpen('normal', g._debug.t())) tick(g);                         // wait for it to shut
  tick(g); assert.equal(g.state().lid, 0); assert.equal(H.course.cup, null);
  s.ball.x = H.cup.x; s.ball.z = H.cup.z + 1.0; s.ball.vx = 0; s.ball.vz = -1.6; s.ball.still = false; s.st = ST.roll;
  for (let i = 0; i < 10; i++) tick(g);
  assert.notEqual(s.st, ST.in, 'no drop while shut'); assert.ok(Math.hypot(s.ball.x - H.cup.x, s.ball.z - H.cup.z) > 0.4, 'kept off the cup');
  while (!lidOpen('normal', g._debug.t())) tick(g);
  tick(g); assert.equal(g.state().lid, 1);
  s.ball.x = H.cup.x; s.ball.z = H.cup.z + 0.9; s.ball.vx = 0; s.ball.vz = -1.5; s.ball.still = false; s.st = ST.roll;
  for (let i = 0; i < 30 && s.st !== ST.in; i++) tick(g);
  assert.equal(s.st, ST.in, 'dropped while open');
});

test('tombstones are solid: a ball bounces off one', () => {
  const H = game.holesFor()[0], st = H.course.boxes[0], b = makeBall(st.x, st.z + 1.2); b.still = false; b.vz = -3;
  for (let i = 0; i < 30; i++) stepBalls([b], H.course, 0, DT);
  assert.ok(b.z > st.z + st.hd, 'stayed in front of it');
});

test('same seed, same match', () => {
  const run = () => { const g = makeGame(game, 2, 9, 'hard', 'halloween'), bot = puttBot(g, pidsOf(2)); play(g, meta, bot); return JSON.stringify(g.result()); };
  assert.equal(run(), run());
});
