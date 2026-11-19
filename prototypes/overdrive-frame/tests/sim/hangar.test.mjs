// The hangar hub and the test range: every bay is there and reachable on foot, nothing overlaps, the hangar never
// ends, and the range's dummies never die, never attack, and mend after a quiet spell.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { makeHangarMap, makeRangeMap, BAY_IDS, RANGE_ROWS } from '../../js/sim/hangarmap.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { makeWorld, blocked, damageLot } from '../../js/sim/world.js';
import { makeFlow, updateFlow, flowDist } from '../../js/sim/flow.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { starterBuild } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const PARTS = JSON.parse(readFileSync(new URL('../../mechkit/data/parts.json', ROOT))); const P = partsIndex(PARTS);
const T = makeTuning(JSON.parse(readFileSync(new URL('data/tuning.json', ROOT))));
const KINDS = JSON.parse(readFileSync(new URL('data/enemies.json', ROOT))); delete KINDS._doc;
const EXPECTED = ['terminal', 'assembly', 'dealer', 'workshop', 'paint', 'range', 'tuning', 'pad'];

const player = (maker = 'brannoch') => {
  const b = starterBuild(PARTS, maker), st = mechStats(b, P);
  const mech = makeMech({ id: 'm1', x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
  return { id: 'p1', mech };
};
const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.z < b.z + b.d && a.z + a.d > b.z;

for (const [name, make] of [['hangar', makeHangarMap], ['range', makeRangeMap]]) {
  test(`${name}: same shape as a city map, every lot inside the map, no two lots overlap, the start is open`, () => {
    const m = make();
    for (const k of ['w', 'h', 'lots', 'roads', 'plazas', 'start', 'extract', 'edges']) assert.ok(k in m, k);
    assert.equal(m.interior, true);
    m.lots.forEach(l => { assert.ok(l.x >= 0 && l.z >= 0 && l.x + l.w <= m.w && l.z + l.d <= m.h, `${l.id} ${l.recipe} out of the map`); assert.ok(l.recipe, l.id); });
    for (let i = 0; i < m.lots.length; i++) for (let j = i + 1; j < m.lots.length; j++) assert.ok(!overlaps(m.lots[i], m.lots[j]), `${m.lots[i].id} ${m.lots[i].recipe} overlaps ${m.lots[j].id} ${m.lots[j].recipe}`);
    const W = makeWorld(m);
    assert.ok(!blocked(W, m.start.x, m.start.z, 0), 'start is inside a wall');
    assert.deepEqual(make(), m, 'same map every time');
  });
}

test('hangar: exactly the eight bays (round 7: the Tuning rig), each circle on open floor, apart from each other, reachable on foot from the start', () => {
  const m = makeHangarMap();
  assert.deepEqual(m.bays.map(b => b.id).sort(), [...EXPECTED].sort());
  assert.deepEqual([...BAY_IDS].sort(), [...EXPECTED].sort());
  const W = makeWorld(m), F = makeFlow(W);
  updateFlow(F, W, [m.start]);
  for (const b of m.bays) {
    assert.ok(b.label && b.color && b.r > 0.8, b.id);
    // the whole circle's middle and its four edge points stand on open (non-solid) floor
    for (const [dx, dz] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) assert.ok(!blocked(W, b.x + dx, b.z + dz, 0), `${b.id} circle runs into a wall at ${dx},${dz}`);
    assert.ok(Number.isFinite(flowDist(F, b.x, b.z)), `${b.id} can't be walked to from the start`);
    for (const o of m.bays) if (o !== b) assert.ok(Math.hypot(o.x - b.x, o.z - b.z) > b.r + o.r, `${b.id} and ${o.id} circles overlap`);
  }
  // every bay's name is on the floor
  for (const id of EXPECTED) assert.ok(m.decor.labels.some(l => l.text === m.bays.find(b => b.id === id).label), id);
});

test('hangar: a mech walks into every bay circle from the start (no wall in the way, never stuck)', () => {
  const def = buildMissionDef({ id: 'hangar', map: { kind: 'hangar' } });
  for (const b of def.map.bays) {
    const p = player(), S = createMission(def, { kinds: KINDS, T, players: [p], seed: 1 });
    const F = makeFlow(S.world); updateFlow(F, S.world, [b]);
    let reached = false;
    for (let i = 0; i < 30 * 40 && !reached; i++) {
      const m = p.mech, d = Math.hypot(b.x - m.x, b.z - m.z);
      let ux = (b.x - m.x) / d, uz = (b.z - m.z) / d;
      const tx = Math.floor(m.x), tz = Math.floor(m.z), n = F.next[tz * F.w + tx];
      if (n >= 0 && n !== tz * F.w + tx && d > 1) { const nx = (n % F.w) + 0.5 - m.x, nz = ((n / F.w) | 0) + 0.5 - m.z, l = Math.hypot(nx, nz) || 1; ux = nx / l; uz = nz / l; }
      stepMission(S, { p1: { mx: ux, mz: uz, fire: [false, false, false, false] } }, 1 / 30);
      reached = Math.hypot(b.x - m.x, b.z - m.z) < b.r * 0.8;
    }
    assert.ok(reached, `${b.id} not reached`);
  }
});

test('hangar: never ends — 600 s of idle steps stay in the fight phase, no enemies, no result, no drop-in', () => {
  const def = buildMissionDef({ id: 'hangar', map: { kind: 'hangar' } });
  assert.equal(def.drop, 0); assert.equal(def.waves.length, 0); assert.equal(def.objectives.length, 0); assert.equal(def.extract, null);
  const p = player(), S = createMission(def, { kinds: KINDS, T, players: [p], seed: 1 });
  for (let i = 0; i < 30 * 600; i++) stepMission(S, { p1: {} }, 1 / 30);
  assert.equal(S.phase, 'fight'); assert.equal(S.result, null); assert.equal(S.enemies.length, 0);
  assert.equal(p.mech.hp, p.mech.hpMax);
});

test('hangar walls are fixed: shots and blasts never wreck them', () => {
  const m = makeHangarMap(), W = makeWorld(m), ev = [];
  for (const l of W.lots) damageLot(W, l, 1e9, ev);
  assert.equal(ev.length, 0); assert.ok(W.lots.every(l => l.stage === 0));
});

test('range: dummies at three distances; they never die, never attack, never count as kills, mend after 3 s', () => {
  const def = buildMissionDef({ id: 'range', map: { kind: 'range' } });
  assert.equal(def.enemies.length, RANGE_ROWS.length * 3);
  for (const k of ['dummy', 'dummy-move', 'dummy-armour']) assert.ok(KINDS[k]?.dummy, k);
  const p = player(), S = createMission(def, { kinds: KINDS, T, players: [p], seed: 1 });
  const W = def.map.w;
  // stand right next to the nearest row so anything that could attack would
  p.mech.x = 5.5; p.mech.z = def.enemies[0].z + 0.8;
  const moving = S.enemies.find(e => e.kind === 'dummy-move'), x0 = moving.x;
  let minX = x0, maxX = x0;
  for (let i = 0; i < 30 * 60; i++) {
    for (const e of S.enemies) S.damageEnemy(e, 5000, 'kinetic', p.mech.id, 0);       // far more than their health over the minute
    stepMission(S, { p1: {} }, 1 / 30);
    minX = Math.min(minX, moving.x); maxX = Math.max(maxX, moving.x);
  }
  assert.ok(S.enemies.every(e => !e.dead && e.hp >= 1), 'a dummy died');
  assert.equal(S.stats.kills, 0); assert.equal(S.pickups.length, 0);
  assert.equal(p.mech.hp, p.mech.hpMax, 'a dummy hurt the player');
  assert.equal(S.shots.length, 0);
  assert.ok(maxX - minX > 2, 'the moving target moves'); assert.ok(maxX < W && minX > 0);
  // full damage is reported (the meter reads the real hit), and a quiet spell mends them
  const e = S.enemies[0], ev = [];
  S.events = ev; const got = S.damageEnemy(e, 1234, 'energy', p.mech.id, 0);
  assert.equal(got, 1234); assert.equal(ev.at(-1).amount, 1234);
  for (let i = 0; i < 30 * 3.2; i++) stepMission(S, { p1: {} }, 1 / 30);
  assert.equal(e.hp, e.hpMax);
  assert.equal(S.phase, 'fight'); assert.equal(S.result, null);
});

test('a fast bullet can not pass through a small target between two steps (swept hit test)', () => {
  const def = buildMissionDef({ id: 'range', map: { kind: 'range' } });
  const p = player(), S = createMission(def, { kinds: KINDS, T, players: [p], seed: 1 });
  stepMission(S, { p1: {} }, 1 / 30);
  const e = S.enemies.find(x => x.kind === 'dummy');
  for (let off = 0; off < 1; off += 0.1) {           // every phase of a 1.2-tile-per-step bullet
    e.hp = e.hpMax;
    S.shots.push({ owner: p.mech.id, team: 'player', kind: 'bullet', dtype: 'kinetic', dmg: 50, x: e.x, z: e.z + 3 + off, y: 0.45, vx: 0, vz: -36, life: 1, age: 0, hits: [], pierce: 0, crit: 0 });
    let hit = false; for (let i = 0; i < 10 && !hit; i++) hit = stepMission(S, { p1: {} }, 1 / 30).some(v => v.type === 'hit' && v.id === e.id);
    assert.ok(hit, `bullet starting ${off.toFixed(1)} tiles further back passed through`);
  }
});
