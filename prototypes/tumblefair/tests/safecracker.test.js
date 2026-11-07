import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, dist, heatOf, DIAL, LEN, GAME_S, JAM_S } from '../js/games/safecracker/sim.js';

const mk = (n, seed = 4, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
const run = (g, s) => { for (let t = 0; t < s && !g.over; t += 0.05) g.step(0.05); };
const placed = r => r.order.flat().sort((a, b) => a - b);
/** A bot that sees only what its phone sees (dial + lamp): hill-climbs the lamp, SETs on CLICK. Returns turns used. */
function crackOne(g, pid) {
  let dir = 1, prev = null, turns = 0;
  const step0 = g.priv(pid).step, safes0 = g.priv(pid).safes;
  for (let i = 0; i < 400; i++) {
    const me = g.priv(pid);
    if (me.step !== step0 || me.safes !== safes0) return turns;
    if (me.heat === 4) { g.act(pid, 'set'); continue; }
    if (prev != null && me.heat < prev) dir = -dir;
    prev = me.heat; g.act(pid, 'turn', dir * (me.heat <= 1 ? 5 : 1)); turns++;
  }
  return -1;
}

test('the lamp: exactly on the number CLICKs; it reads hotter as you get closer, both ways round the dial', () => {
  assert.equal(dist(0, 39), 1); assert.equal(dist(5, 25), 20); assert.equal(dist(38, 2), 4);
  assert.deepEqual([0, 1, 2, 3, 5, 6, 9, 10, 20].map(heatOf), [4, 3, 3, 2, 2, 1, 1, 0, 0]);
});

test('ONE idea: turn to the click and SET — three numbers open a safe, and a bot finds every number from the lamp alone', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const g = mk(1, seed);
    for (let n = 0; n < LEN * 3; n++) assert.ok(crackOne(g, 1) >= 0, `seed ${seed}: number ${n + 1} found`);
    assert.equal(g.priv(1).safes, 3); assert.equal(g.state().p[1].safes, 3);
    assert.equal(g.events.filter(e => e.e === 'open' && e.pid === 1).length, 3);
  }
});

test('a wrong SET jams the dial for a moment (no turning, no setting), then it works again', () => {
  const g = mk(1, 3); let me = g.priv(1);
  if (me.heat === 4) g.act(1, 'turn', 5);
  g.act(1, 'set'); me = g.priv(1);
  assert.ok(me.lock); assert.equal(me.step, 0);
  const d = me.dial; g.act(1, 'turn', 1); assert.equal(g.priv(1).dial, d, 'no turning while jammed');
  run(g, JAM_S + 0.1); assert.ok(!g.priv(1).lock);
  g.act(1, 'turn', 1); assert.equal(g.priv(1).dial, (d + 1) % DIAL);
});

test('fair: every player has the same distances to dial, but not the same numbers', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = mk(4, seed), used = [1, 2, 3, 4].map(pid => { const out = []; for (let i = 0; i < 6; i++) out.push(crackOne(g, pid)); return out; });
    // the hill-climbing bot's path depends only on the distances, so equal work = equal turn counts
    for (const u of used) assert.deepEqual(u, used[0], `seed ${seed}: same work for everyone`);
    const dials = [1, 2, 3, 4].map(pid => g.priv(pid).dial);
    assert.ok(new Set(dials).size > 1 || seed % 7 === 0, 'different numbers on different phones');
  }
});

test('alone you race Nimble Nell (CPU): she opens safes over the game, faster on hard; the result places only you', () => {
  const opened = {};
  for (const d of ['easy', 'normal', 'hard']) { const g = mk(1, 9, d); run(g, GAME_S + 1); opened[d] = g.state().cpu.safes; }
  assert.ok(opened.easy >= 2 && opened.hard > opened.easy, JSON.stringify(opened));
  assert.ok(opened.normal >= 3 && opened.normal <= 8, 'normal Nell is beatable: ' + opened.normal);
  const g = mk(1, 9); run(g, GAME_S + 1);
  const r = g.result(); assert.deepEqual(r.order, [[1]]); assert.deepEqual(r.scores, { 1: 0 });
});

test('results: most safes first, then further into the next safe; ties share; ends at the clock', () => {
  for (const n of [1, 2, 3, 4]) {
    const g = mk(n, 12);
    for (let pid = 1; pid <= n; pid++) for (let k = 0; k < pid * LEN; k++) crackOne(g, pid);
    let t = 0; while (!g.over) { g.step(0.05); t += 0.05; }
    assert.ok(t <= GAME_S + 0.1);
    const r = g.result();
    assert.deepEqual(placed(r), Array.from({ length: n }, (_, i) => i + 1));
    assert.equal(r.order[0][0], n); assert.equal(r.scores[n], n);
  }
  const g = mk(2, 5); crackOne(g, 1);
  assert.deepEqual(g.result().order, [[1], [2]], 'one number in beats none');
  assert.deepEqual(mk(3).result().order, [[1, 2, 3]], 'nobody did anything: a three-way tie');
});

test('junk is refused; nobody sees anyone else\'s dial', () => {
  const g = mk(2, 2), d0 = g.priv(1).dial;
  for (const d of [null, 0, 6, -6, 1.5, '1', {}, [1]]) g.act(1, 'turn', d);
  g.act(9, 'turn', 1); g.act(1, 'pick', 1);
  assert.equal(g.priv(1).dial, d0);
  const pub = JSON.stringify(g.state());
  assert.ok(!pub.includes('dial') && !pub.includes('heat'), 'the public state has counts only');
  assert.equal(meta.kind, 'ui'); assert.equal(meta.min, 1); assert.equal(meta.max, 4); assert.ok(meta.seconds <= 60);
  assert.ok(!/ember|veil|muster/i.test(JSON.stringify(meta)));
});
