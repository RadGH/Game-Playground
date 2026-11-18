// Versus (round 5): teams take turns aiming at the OTHER team's frames; a frame's shots never hurt its own side;
// the last team standing takes the round, everyone stands up again, first to the wins needed takes the match; a
// free-for-all gives every frame its own side; bots fight the other side; a pilot dropping in joins the smaller team.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission, addPlayer } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { starterBuild } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const PARTS = J('../../mechkit/data/parts.json'), P = partsIndex(PARTS);
const T = makeTuning(J('data/tuning.json'));
const KINDS = J('data/enemies.json'); delete KINDS._doc;
const MIS = id => J('data/missions.json').missions.find(m => m.id === id);
const frame = (id, mk = 'brannoch') => { const b = starterBuild(PARTS, mk), st = mechStats(b, P); return makeMech({ id, x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean), name: id }); };

function match(id, n = 2, bots = []) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + (i + 1), mech: frame('m' + (i + 1)), bot: bots.includes(i) }));
  const S = createMission(buildMissionDef(MIS(id)), { kinds: KINDS, T, players, seed: 4 });
  const step = (sec, inp = () => ({})) => { for (let t = 0; t < 30 * sec && !S.result; t++) stepMission(S, Object.fromEntries(players.map(p => [p.id, inp(p)])), 1 / 30); };
  while (S.phase === 'drop') stepMission(S, {}, 1 / 30);
  return { S, players, step, m: players.map(p => p.mech) };
}
const aimAt = (m, t) => ({ ax: t.x, az: t.z, fire: [true, true, false, false] });

test('teams: red and blue take turns, spawn on opposite sides', () => {
  const { S, m } = match('v01-crossfire', 4);
  assert.deepEqual(m.map(x => x.team), ['red', 'blue', 'red', 'blue']);
  assert.ok(Math.hypot(m[0].x - m[1].x, m[0].z - m[1].z) > 8, 'apart');
  assert.ok(S.objectives.length === 0 && !S.def.extract);
});

test('a frame hurts the other side and never its own', () => {
  const { m, step } = match('v01-crossfire', 3);
  const [r1, b1, r2] = m;
  b1.x = r1.x + 2; b1.z = r1.z; r2.x = r1.x + 1; r2.z = r1.z + 0.3;          // a red teammate right beside the line of fire
  const hpB = b1.hp, hpR2 = r2.hp;
  step(2, p => (p.mech === r1 ? aimAt(r1, b1) : {}));
  assert.ok(b1.hp < hpB, 'blue was hit'); assert.equal(r2.hp, hpR2, 'red teammate untouched');
  assert.ok(r1.dealt > 0);
});

test('rounds: the last side standing takes it, everyone stands up again; first to three wins the match', () => {
  const { S, m, step } = match('v01-crossfire', 2);
  const [r, b] = m;
  for (let round = 1; round <= 3; round++) {
    b.hp = 0; b.down = true; b.downT = 0;
    step(0.1);
    assert.equal(S.versus.score.red, round);
    if (round < 3) { step(3.2); assert.ok(!b.down && b.hp === b.hpMax, 'stood up for the next round'); assert.equal(S.versus.round, round + 1); }
  }
  assert.equal(S.phase, 'won');
  assert.equal(S.result.versus, true); assert.equal(S.result.winner, 'red');
  assert.deepEqual(S.result.perPlayer.map(p => p.team), ['red', 'blue']);
});

test('free-for-all: every frame its own side; a bot fights the others', () => {
  const { S, m, step } = match('v02-scrapyard', 3, [2]);
  assert.equal(new Set(m.map(x => x.team)).size, 3);
  const bot = m[2]; m[0].x = bot.x + 2.2; m[0].z = bot.z; m[0].hp = m[0].hpMax = 1e6;
  const hp0 = m[0].hp; step(6);
  assert.ok(m[0].hp < hp0 || m[1].hp < m[1].hpMax, 'the bot shot at another frame');
  assert.ok(S.versus.teams.length === 3);
});

test('dropping in joins the smaller team', () => {
  const { S, m } = match('v01-crossfire', 3);
  const n = frame('m4'); addPlayer(S, { id: 'p4', mech: n });
  assert.equal(n.team, 'blue');
});
