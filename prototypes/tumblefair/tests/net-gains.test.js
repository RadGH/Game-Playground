import test from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { makeRng } from '../js/shared/rng.js';
import * as game from '../js/games/net-gains/sim.js';
import { makeGame, pidsOf, tick, play, toward } from './boss-helpers.js';

const { meta, NET, DOCK, DECK, teamOf, segDist, atDock, MEDALS } = game;
/** A team bot: the first holder heads for the fish nearest the middle of the net, the second holds the other end a
 *  net's width to the side (like the CPU deckhand); with a heavy net (or near the end) both wade home. */
export function teamBot(g, team, { full = 7, lazy = false } = {}) {
  const T = g._debug.teams[team];
  return () => {
    const out = {}; if (!T.pids.length) return out;
    const e = g._debug.ends(T), [a, b] = e, mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, lead = T.pids[0], la = g.bodies.get(lead);
    const goHome = T.count >= full || (T.count > 0 && g.state().left <= 9);
    let tx, tz;
    if (goHome) { tx = (team ? 1 : -1) * (DOCK.x + 1); tz = 0; }
    else { const f = g._debug.fish().sort((p, q) => Math.hypot(p.x - mid.x, p.z - mid.z) - Math.hypot(q.x - mid.x, q.z - mid.z))[0]; tx = f ? la.x + (f.x - mid.x) * 1.3 : 0; tz = f ? la.z + (f.z - mid.z) * 1.3 : 0; }
    out[lead] = lazy ? { mx: 0, mz: 0, b: 0 } : toward(la, tx, tz);
    if (T.pids[1] != null) {
      const s = g.bodies.get(T.pids[1]), fx = Math.sin(la.yaw), fz = Math.cos(la.yaw), side = Math.sign((s.x - la.x) * fz - (s.z - la.z) * fx) || 1;
      out[T.pids[1]] = lazy ? { mx: 0, mz: 0, b: 0 } : toward(s, la.x + fz * side * DECK.gap, la.z - fx * side * DECK.gap);
    }
    return out;
  };
}
const both = (...bots) => () => Object.assign({}, ...bots.map(b => b()));

test('teams follow the lobby colours; a team of one gets a deckhand; the net is a segment between the holders', () => {
  assert.deepEqual([0, 1, 2, 3].map(teamOf), [0, 1, 0, 1]);
  for (let n = 1; n <= 4; n++) {
    const g = makeGame(game, n, 4), T = g._debug.teams, init = g.init();
    for (const t of T) assert.equal(!!t.deck, t.pids.length === 1);
    assert.equal(init.teams.reduce((k, t) => k + t.pids.length, 0), n);
  }
  assert.ok(segDist(0, 0.3, { x: -1, z: 0 }, { x: 1, z: 0 }).d - 0.3 < 1e-9);
  assert.ok(atDock({ x: -DOCK.x - 0.2, z: 0 }, 0) && !atDock({ x: -DOCK.x - 0.2, z: 0 }, 1) && !atDock({ x: -DOCK.x - 0.2, z: DOCK.hd + 1 }, 0));
});

test('the deckhand keeps a net\'s width away as you walk; a net too short or too long catches nothing', () => {
  const g = makeGame(game, 1, 5), T = g._debug.teams[0], pid = pidsOf(1)[0];
  for (let i = 0; i < 60; i++) tick(g, { [pid]: { mx: 0.7, mz: -0.7, b: 0 } });
  assert.ok(Math.abs(T.len - DECK.gap) < 0.8, `net ${T.len}`); assert.ok(T.active);
  // two players crowded together: the net bunches
  const g2 = makeGame(game, 4, 5), [a, , c] = pidsOf(4), B = g2._debug.teams[0];
  const pa = g2.bodies.get(a), pc = g2.bodies.get(c); pa.x = 0; pa.z = 0; pc.x = 0.9; pc.z = 0; tick(g2);
  assert.ok(!B.active, `too short ${B.len}`);
  pa.x = -4; pc.x = 4; tick(g2); assert.ok(!B.active, `too long ${B.len}`);
  pa.x = -1.5; pc.x = 1.5; pa.z = pc.z = 0; const f = g2._debug.fish()[0]; f.x = 0; f.z = 0.2; f.vx = f.vz = 0; const ev = tick(g2);
  assert.ok(ev.some(e => e.e === 'scoop' && e.team === 0), 'a fish on the mesh is scooped'); assert.ok(B.count >= 1);
});

test('nothing counts until it is banked at your OWN dock; a heavy net slows you; Old Gilbert needs a wide net', () => {
  const g = makeGame(game, 2, 6), T = g._debug.teams[0], pid = pidsOf(2)[0], b = g.bodies.get(pid);
  T.load = 9; T.count = NET.heavy; tick(g); assert.ok(b.flags & 4, 'carrying'); assert.equal(T.score, 0);
  b.x = DOCK.x + 0.4; b.z = 0; tick(g); assert.equal(T.score, 0, 'the other team\'s dock does not bank');
  b.x = -DOCK.x - 0.4; const ev = tick(g); assert.ok(T.score >= 9); assert.ok(ev.some(e => e.e === 'bank')); assert.equal(T.count, 0);
  // Old Gilbert swims in at the halfway mark
  const g3 = makeGame(game, 1, 7), all = []; for (let i = 0; i < (meta.seconds - game.BIG_AT) / DT + 2; i++) all.push(...tick(g3));
  assert.ok(all.some(e => e.e === 'big')); const big = g3._debug.fish().find(f => f.big); assert.ok(big);
  const T3 = g3._debug.teams[0], [p, d] = g3._debug.ends(T3); p.x = -1.3; p.z = 0; d.x = 1.3; d.z = 0; big.x = 0; big.z = 0.1; big.vx = big.vz = 0;
  g3.step(DT); assert.ok(g3._debug.fish().includes(big), 'a 2.6 m net cannot hold him');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole bot game, fish banked, team mates share a score and a place`, () => {
  const g = makeGame(game, n, 30 + n), bot = both(teamBot(g, 0), teamBot(g, 1)), ev = [];
  let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { ev.push(...tick(g, bot())); steps++; }
  assert.ok(g.over);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort());
  for (const t of r.teams) { assert.ok(t.score >= 10, `team ${t.team} banked ${t.score}`); for (const pid of t.pids) assert.equal(r.scores[pid], t.score); const place = pid => r.order.findIndex(gp => gp.includes(pid)); assert.equal(place(t.pids[0]), place(t.pids.at(-1)), 'mates share a place'); }
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.ok(ev.some(e => e.e === 'bank')); void segDist;
  assert.ok(JSON.stringify(g.state()).length < 1600, `${JSON.stringify(g.state()).length}`);
});

test('every difficulty: a working team beats a team that stands still; splash pushes fish away', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const g = makeGame(game, 4, 2, d); play(g, meta, both(teamBot(g, 0), teamBot(g, 1, { lazy: true })));
    const r = g.result(), [a, b] = pidsOf(4); assert.ok(r.scores[a] > r.scores[b], `${d}: ${r.scores[a]} vs ${r.scores[b]}`); assert.equal(r.scores[b], 0);
  }
  const g = makeGame(game, 2, 3), pid = pidsOf(2)[0], b = g.bodies.get(pid), f = g._debug.fish()[0]; f.x = b.x + 1; f.z = b.z; f.vx = f.vz = 0;
  const ev = tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } }); assert.ok(ev.some(e => e.e === 'splash')); assert.ok(f.vx > 0.5, 'darted away');
});

test('solo with Finn: medal scores reachable; same seed, same match; meta', () => {
  const g = makeGame(game, 1, 12); play(g, meta, teamBot(g, 0)); assert.ok(g.result().scores[10] >= MEDALS[0], `${g.result().scores[10]}`);
  const run = () => { const g2 = makeGame(game, 3, 9, 'hard'); play(g2, meta, both(teamBot(g2, 0), teamBot(g2, 1))); return JSON.stringify(g2.result()); };
  assert.equal(run(), run());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

// M2 bugs: the deckhand kept 3.4 m and Old Gilbert needs a net stretched NET.wide (3.6 m), so a team with a deckhand
// could never catch him. While he swims the deckhand stretches to DECK.wideGap.
test('the deckhand stretches the net wide enough for Old Gilbert, and his team can scoop him', () => {
  assert.ok(DECK.wideGap >= NET.wide + 0.5 && DECK.wideGap <= NET.max - 0.5);
  const g = makeGame(game, 1, 7), pid = pidsOf(1)[0], T = g._debug.teams[0];
  while (!g._debug.fish().some(f => f.big)) tick(g, { [pid]: { mx: 0, mz: 0, b: 0 } });
  for (let i = 0; i < 40; i++) tick(g, { [pid]: { mx: 0, mz: 0, b: 0 } });              // the deckhand walks out to the wider gap
  assert.ok(T.len >= NET.wide && T.active, `net ${T.len} m with Gilbert about`);
  const [a, d] = g._debug.ends(T), big = g._debug.fish().find(f => f.big);
  big.x = (a.x + d.x) / 2; big.z = (a.z + d.z) / 2; big.vx = big.vz = 0;
  const ev = tick(g, { [pid]: { mx: 0, mz: 0, b: 0 } });
  assert.ok(ev.some(e => e.e === 'scoop' && e.sp === 'old-gilbert'), 'Gilbert is in the net'); assert.equal(T.big, 1);
});

// M2 bugs: the game ignored the room's Teams setting.
test('teams on: the room\'s teams (seat colours); teams off: partners drawn from the seed, both sides always filled', () => {
  const players = n => pidsOf(n).map((pid, i) => ({ pid, seat: i, name: 'P' + i }));
  const mk = (ps, seed, teams) => game.create({ seed, rng: makeRng(seed), players: ps, difficulty: 'normal', teams });
  const sides = g => g.init().teams.map(T => [...T.pids].sort());
  const four = players(4), [a, b, c, d] = four.map(p => p.pid);
  for (let seed = 1; seed <= 10; seed++) assert.deepEqual(sides(mk(four, seed, true)), [[a, c], [b, d]], 'teams on: red + green vs blue + pink');
  const pairings = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const s = sides(mk(four, seed, false)); assert.equal(s[0].length, 2); assert.equal(s[1].length, 2);
    pairings.add(JSON.stringify(s.map(x => x.join('+')).sort()));
    assert.deepEqual(sides(mk(four, seed, false)), s, 'same seed, same pairs');
  }
  assert.equal(pairings.size, 3, 'teams off: all three pairings come up');
  // two people in seats 0 and 2 (someone left): teams off puts them on opposite nets, each with a deckhand
  const two = [{ pid: 1, seat: 0, name: 'A' }, { pid: 2, seat: 2, name: 'B' }];
  for (let seed = 1; seed <= 8; seed++) { const g = mk(two, seed, false), T = g._debug.teams; assert.ok(T.every(t => t.pids.length === 1 && t.deck)); }
  // a whole game with teams off: mates still share the score
  const g = mk(four, 4, false); for (let i = 0; i < 40; i++) tick(g);
  const T0 = g._debug.teams[0]; T0.score = 12; const r = g.result(); for (const pid of T0.pids) assert.equal(r.scores[pid], 12);
});
