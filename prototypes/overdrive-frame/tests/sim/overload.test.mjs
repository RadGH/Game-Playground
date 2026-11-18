// Overload cores (round 5): the bar fills only from damage dealt and only with a core; the button needs a full bar;
// Surge fires faster without heat, Bastion cuts the damage you (and teammates beside you) take, Cascade blasts
// around the frame and pulses; bots fire theirs in a crowd; the button crosses the co-op wire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { OVERLOAD } from '../../js/sim/overload.js';
import { wantsOverload } from '../../js/sim/bots.js';
import { packInput, unpackInput } from '../../js/net/protocol.js';
import { starterBuild } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const PARTS = J('../../mechkit/data/parts.json'), P = partsIndex(PARTS, J('data/crafted.json'));
const T = makeTuning(J('data/tuning.json'));
const KINDS = J('data/enemies.json'); delete KINDS._doc;
const M01 = J('data/missions.json').missions.find(m => m.id === 'm01-drop-zone');

function frame(id, core) {
  const b = starterBuild(PARTS, 'brannoch'); if (core) b.generator = core;
  const st = mechStats(b, P);
  const m = makeMech({ id, x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
  m.hp = m.hpMax = 1e7; return m;
}
function mission(cores) {
  const players = cores.map((c, i) => ({ id: 'p' + (i + 1), mech: frame('m' + (i + 1), c) }));
  const S = createMission(buildMissionDef({ ...M01, waves: [] }), { kinds: KINDS, T, players, seed: 3 });
  const step = (sec, inp = () => ({})) => { for (let t = 0; t < 30 * sec; t++) stepMission(S, Object.fromEntries(players.map(p => [p.id, inp(p, t)])), 1 / 30); };
  while (S.phase === 'drop') stepMission(S, {}, 1 / 30);   // past the drop
  return { S, players, step };
}
const enemyNear = (S, m, d = 1.5, kind = 'brute') => { const e = S.spawn(kind, m.x + d, m.z, { warn: 0, force: true }); e.hp = e.hpMax = 1e6; e.state = 'move'; return e; };

test('the three cores are crafted generators with their ultimate, behind rank-locked recipes', () => {
  for (const [id, k] of [['surge-core', 'surge'], ['bastion-core', 'bastion'], ['cascade-core', 'cascade']]) {
    assert.equal(P[id].slot, 'generator'); assert.equal(P[id].overload, k);
    const b = starterBuild(PARTS, 'calyx'); b.generator = id; assert.equal(mechStats(b, P).overload, k);
    const r = J('data/recipes.json').recipes.find(x => x.makes === id); assert.ok(r && r.state === 'locked' && r.rank >= 6);
  }
  assert.equal(mechStats(starterBuild(PARTS, 'calyx'), P).overload, null);
});

test('the bar fills from damage dealt, only with a core; the button needs a full bar', () => {
  const { S, players, step } = mission(['surge-core', null]);
  const [a, b] = players.map(p => p.mech);
  for (const m of [a, b]) { const e = enemyNear(S, m); S.damageEnemy(e, 4000, 'kinetic', m.id); }
  assert.ok(a.od > 0.3 && a.od < 1, `bar ${a.od}`); assert.ok(!b.od, 'no core, no bar');
  step(0.1, p => (p.mech === a ? { overload: true } : {}));
  assert.ok(!(a.odT > 0), 'not full: nothing happens');
  a.od = 1; step(0.1, p => (p.mech === a ? { overload: true } : {}));
  assert.ok(a.odT > 0 && a.od === 0, 'full: it runs and the bar empties');
});

test('Surge: weapons fire faster and make no heat while it runs', () => {
  const run = surge => {
    const { S, players, step } = mission(['surge-core']); const m = players[0].mech, e = enemyNear(S, m, 2);
    if (surge) { m.od = 1; step(0.05, () => ({ overload: true })); }
    let shots = 0, heat = 0; const fire = () => ({ ax: e.x, az: e.z, fire: [true, true, false, false] });
    for (let t = 0; t < 30 * 6; t++) { const ev = stepMission(S, { p1: fire() }, 1 / 30); shots += ev.filter(x => x.type === 'fire' && x.id === m.id).length; heat = Math.max(heat, m.heat); }
    return { shots, heat };
  };
  const off = run(false), on = run(true);
  assert.ok(on.shots > off.shots * 1.25, `shots ${on.shots} vs ${off.shots}`);
  assert.ok(on.heat < off.heat * 0.5, `heat ${on.heat} vs ${off.heat}`);
});

test('Bastion: you take a third; a teammate beside you takes less; one far away takes the full hit', () => {
  const { S, players, step } = mission(['bastion-core', null, null]);
  const [a, b, c] = players.map(p => p.mech);
  b.x = a.x + 1; b.z = a.z; c.x = a.x + 8; c.z = a.z;
  a.od = 1; step(0.05, p => (p.mech === a ? { overload: true } : {}));
  const hit = m => { const h0 = m.hp; S.hurtPlayer(m, 1000, 'kinetic', null); return h0 - m.hp; };
  const ta = hit(a), tb = hit(b), tc = hit(c);
  assert.ok(ta < tc * 0.5 && tb < tc && tb > ta, `${ta} ${tb} ${tc}`);
  step(OVERLOAD.bastion.time + 0.5);
  assert.ok(Math.abs(hit(a) - tc) < 1, 'over when the time is up');
});

test('Cascade: a blast around the frame, then pulses, only on enemies', () => {
  const { S, players, step } = mission(['cascade-core', null]);
  const [a, b] = players.map(p => p.mech); b.x = a.x + 0.8; b.z = a.z;
  const near = enemyNear(S, a, -1.5, 'dummy'), far = enemyNear(S, a, 8, 'dummy');   // target dummies: they never hit back
  near.hp = near.hpMax = far.hp = far.hpMax = 1e6;
  const hpB = b.hp; a.od = 1;
  step(0.05, p => (p.mech === a ? { overload: true } : {}));
  const after1 = near.hp; assert.ok(after1 < 1e6, 'the blast hit the enemy near');
  step(3); assert.ok(near.hp < after1, 'pulses keep hitting'); assert.equal(far.hp, 1e6, 'out of reach'); assert.equal(b.hp, hpB, 'never a teammate');
});

test('bots fire a full Overload in a crowd, not alone; the button crosses the co-op wire', () => {
  const { S, players } = mission(['surge-core']); const m = players[0].mech; m.od = 1;
  assert.equal(wantsOverload(S, m), false);
  for (let i = 0; i < 7; i++) { const e = S.spawn('swarmer', m.x + 1 + i * 0.2, m.z + 0.5, { warn: 0, force: true }); e.state = 'move'; }
  S.grid.clear(); for (const e of S.enemies) if (!e.dead) S.grid.add(e);
  assert.equal(wantsOverload(S, m), true);
  assert.equal(unpackInput(packInput({ overload: true })).overload, true);
  assert.equal(unpackInput(packInput({})).overload, false);
});
