// Round 5, the moon: the outpost map is repeatable and open where it should be, low gravity makes a frame jump higher
// and hang longer (and lobbed shots arc longer), gravity 1 changes nothing, and Quiet Dust plays as written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { makeCityMap } from '../../js/sim/citymap.js';
import { makeWorld, lotAt, blocked, groundAt, pushOut } from '../../js/sim/world.js';
import { makeFlow, updateFlow, flowDist } from '../../js/sim/flow.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech, stepMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { starterBuild, botInput } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const MISSIONS = JSON.parse(readFileSync(new URL('data/missions.json', ROOT))).missions;
const PARTS = JSON.parse(readFileSync(new URL('../../mechkit/data/parts.json', ROOT))); const P = partsIndex(PARTS);
const T = makeTuning(JSON.parse(readFileSync(new URL('data/tuning.json', ROOT))));
const KINDS = JSON.parse(readFileSync(new URL('data/enemies.json', ROOT))); delete KINDS._doc;
const M11 = MISSIONS.find(m => m.map?.district === 'moon');
const KIT = readFileSync(new URL('../../citykit/js/kit/moon.js', ROOT), 'utf8');

const frame = (maker = 'brannoch') => {
  const b = starterBuild(PARTS, maker), st = mechStats(b, P);
  return makeMech({ id: 'm1', x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
};
const flowFrom = (W, p) => { const F = makeFlow(W); updateFlow(F, W, [p]); return F; };

for (const seed of [11017, 42, 7]) test(`moon outpost (seed ${seed}): repeatable, craters and the mine open and reachable, every building can be reached`, () => {
  const a = makeCityMap({ seed, district: 'moon', w: 44, h: 44 }), b = makeCityMap({ seed, district: 'moon', w: 44, h: 44 });
  assert.deepEqual(a, b, 'same seed, same outpost');
  assert.notDeepEqual(a.lots, makeCityMap({ seed: seed + 1, district: 'moon', w: 44, h: 44 }).lots, 'another seed, another outpost');
  assert.equal(a.district, 'moon');
  assert.ok(a.lots.length > 40, 'lots ' + a.lots.length);
  assert.ok(a.edges.length >= 4, 'spawn edges');
  // every building is a moon recipe the City Kit really has (an unknown id would draw nothing)
  for (const l of a.lots) assert.match(l.recipe, /^moon-/, l.recipe);
  for (const id of new Set(a.lots.map(l => l.recipe))) assert.ok(KIT.includes(`'${id}'`), `City Kit has no recipe ${id}`);
  const W = makeWorld(a), F = flowFrom(W, a.start);
  assert.ok(Number.isFinite(flowDist(F, a.extract.x, a.extract.z)), 'extraction cut off');
  for (const e of a.edges) assert.ok(Number.isFinite(flowDist(F, e.x, e.z)), `track end ${e.x},${e.z} cut off`);
  // craters and the mine pit are open ground you walk through: no building, nothing blocks, reachable from the pad
  const { craters, mine } = a.moon;
  assert.ok(craters.length >= 3, 'craters ' + craters.length);
  for (const c of [...craters, mine]) {
    for (let z = Math.floor(c.z - c.r); z <= c.z + c.r; z++) for (let x = Math.floor(c.x - c.r); x <= c.x + c.r; x++) {
      if (Math.hypot(x + 0.5 - c.x, z + 0.5 - c.z) > c.r - 0.2) continue;
      assert.equal(lotAt(W, x + 0.5, z + 0.5), null, `building in a crater at ${x},${z}`);
      assert.equal(blocked(W, x + 0.5, z + 0.5, 0), false);
      assert.equal(groundAt(W, x + 0.5, z + 0.5), 0, 'a crater floor is flat ground in the rules');
    }
    assert.ok(Number.isFinite(flowDist(F, c.x, c.z)), `crater/mine at ${c.x},${c.z} cut off from the pad`);
  }
  // every building touches open ground the pad reaches (you can walk up to anything you have to shoot)
  for (const l of a.lots) {
    let ok = false;
    for (let z = l.z - 1; z <= l.z + l.d && !ok; z++) for (let x = l.x - 1; x <= l.x + l.w && !ok; x++) if (x >= 0 && z >= 0 && x < a.w && z < a.h && !lotAt(W, x + 0.5, z + 0.5) && Number.isFinite(flowDist(F, x + 0.5, z + 0.5))) ok = true;
    assert.ok(ok, `${l.id} ${l.recipe} at ${l.x},${l.z} is sealed in`);
  }
});

/** One jump held for a moment, then let go: highest point and time until the feet are back on the ground. */
function jump(gravity, hold = 0) {
  const m = frame(); m.x = 10; m.z = 10;
  const world = { groundAt: () => 0, pushOut: () => false, ...(gravity == null ? {} : { gravity }) };
  let top = 0, t = 0;
  stepMech(m, { jumpPressed: true, jump: true }, 1 / 30, T, world, []);
  for (t = 1 / 30; t < 20 && !m.onGround; t += 1 / 30) { stepMech(m, { jump: t < hold }, 1 / 30, T, world, []); top = Math.max(top, m.y); }
  return { top, t, energy: m.energy };
}

test('low gravity: the same frame jumps higher and stays up longer on the moon', () => {
  const city = jump(1), moon = jump(M11.gravity);
  assert.ok(M11.gravity < 1);
  assert.ok(moon.top > city.top * 1.8, `moon jump ${moon.top.toFixed(2)} vs city ${city.top.toFixed(2)} tiles`);
  assert.ok(moon.t > city.t * 1.8, `moon air time ${moon.t.toFixed(2)} vs city ${city.t.toFixed(2)} s`);
  assert.ok(moon.top > 0.75, 'a moon jump clears a frame\'s own height');
  // holding jump (hover) keeps it up longer still, and costs less energy per second than at home
  const cityH = jump(1, 1.5), moonH = jump(M11.gravity, 1.5);
  assert.ok(moonH.t > cityH.t, `hover: moon ${moonH.t.toFixed(2)} s vs city ${cityH.t.toFixed(2)} s`);
});

test('low gravity: a quick boost carries further before the frame stops', () => {
  const slide = gravity => {
    const m = frame(); m.x = 2; m.z = 20;
    const world = { groundAt: () => 0, pushOut: () => false, gravity };
    stepMech(m, { mx: 1, mz: 0, qb: true }, 1 / 30, T, world, []);
    for (let t = 0; t < 3; t += 1 / 30) stepMech(m, {}, 1 / 30, T, world, []);
    return m.x - 2;
  };
  assert.ok(slide(M11.gravity) > slide(1) * 1.05, `moon ${slide(M11.gravity).toFixed(2)} vs city ${slide(1).toFixed(2)} tiles`);
});

test('gravity 1 (or no gravity at all) runs exactly as before', () => {
  // the frame on its own: no gravity field and gravity 1 step identically
  const a = frame(), b = frame(); a.x = b.x = 5; a.z = b.z = 5;
  const W = { groundAt: () => 0, pushOut: () => false };
  for (let i = 0; i < 300; i++) {
    const inp = { mx: Math.sin(i / 20), mz: Math.cos(i / 31), boost: i % 50 < 20, qb: i % 70 === 0, jumpPressed: i % 45 === 0, jump: i % 45 < 30 };
    stepMech(a, inp, 1 / 30, T, W, []); stepMech(b, inp, 1 / 30, T, { ...W, gravity: 1 }, []);
  }
  assert.deepEqual(a, b);
  // a whole city mission (shots, lobs, enemies) with gravity left out vs set to 1
  const run = gravity => {
    const def = { ...buildMissionDef(MISSIONS[0]), gravity };
    const m = frame(), S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech: m }], seed: 5 });
    for (let t = 0; t < 30 * 40; t++) { const i = botInput(S, m); i.jumpPressed = t % 40 === 0; i.jump = t % 40 < 25; stepMission(S, { p1: i }, 1 / 30); }
    return JSON.stringify([m.x, m.y, m.z, m.hp, S.stats, S.enemies.map(e => [e.x, e.z, e.hp])]);
  };
  assert.equal(run(undefined), run(1));
  assert.equal(buildMissionDef(MISSIONS[0]).gravity, 1, 'a mission without a gravity field is normal gravity');
});

test('low gravity: a lobbed shot lands where it was aimed, but later', () => {
  const flight = gravity => {
    const S = createMission({ ...buildMissionDef(MISSIONS[0]), gravity }, { kinds: KINDS, T, players: [], seed: 1 });
    S.phase = 'fight'; S.def.waves = [];
    S.shots.push({ owner: 'x', team: 'enemy', kind: 'lob', lob: true, dtype: 'fire', dmg: 1, splash: 0.5, x: 10, z: 10, y: 0.15, vx: 4, vz: 0, vy: (4.9 * 1 * 1 * 0.5 - 0.15) / 1, g: 4.9, life: 1, age: 0, hits: [], tx: 14, tz: 10 });
    let t = 0, top = 0, at = null;
    for (; t < 5 && S.shots.length; t += 1 / 30) { const s = S.shots[0]; top = Math.max(top, s.y); at = [s.x, s.z]; stepMission(S, {}, 1 / 30); }
    return { t, top, at };
  };
  const city = flight(1), moon = flight(0.4);
  assert.ok(moon.t > city.t * 1.4, `moon ${moon.t.toFixed(2)} s vs city ${city.t.toFixed(2)} s`);
  assert.ok(Math.abs(moon.at[0] - city.at[0]) < 0.3, 'lands at the same spot');
  assert.ok(Math.abs(moon.top - city.top) < 0.1, 'same arc height');
});

test('Quiet Dust: on the moon, nests down in the mine, holding the pad only counts while standing on it, not won by idling', () => {
  assert.ok(M11, 'a moon story mission exists');
  assert.match(M11.id, /^m11-/);
  assert.equal(M11.tier, 3);
  const def = buildMissionDef(M11);
  assert.equal(def.gravity, M11.gravity);
  for (const w of def.waves) { assert.ok(KINDS[w.kind], w.kind); assert.equal(KINDS[w.kind].faction, 'swarm', `${w.kind}: the moon has swarm only`); }
  for (const e of [...def.enemies, ...def.place]) assert.equal(KINDS[e.kind].faction, 'swarm');
  const m = frame(), S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech: m }], seed: 5 });
  const mine = def.map.moon.mine, nests = S.enemies.filter(e => e.kind === 'nest');
  assert.equal(nests.length, M11.enemies.find(e => e.kind === 'nest').count);
  for (const n of nests) assert.ok(Math.hypot(n.x - mine.x, n.z - mine.z) <= mine.r + 0.01, `nest at ${n.x},${n.z} outside the mine`);
  const hold = S.objectives.find(o => o.type === 'survive' && o.r);
  assert.ok(hold, 'a zone to hold');
  assert.ok(Math.hypot(hold.x - def.start[0].x, hold.z - def.start[0].z) < 0.01, 'the zone is the landing pad');
  // stand on the pad (idle) past the drop: the clock runs
  for (let t = 0; t < 30 * 20; t++) stepMission(S, {}, 1 / 30);
  const onPad = hold.progress;
  assert.ok(onPad > 10, 'holding on the pad ' + onPad);
  // step off the pad: the clock stops
  m.x = def.map.extract.x; m.z = def.map.extract.z;
  for (let t = 0; t < 30 * 10; t++) stepMission(S, {}, 1 / 30);
  assert.ok(hold.progress - onPad < 0.2, 'the clock ran off the pad: ' + (hold.progress - onPad));
  // idling never wins it (the nests are still standing)
  m.x = def.start[0].x; m.z = def.start[0].z;
  for (let t = 0; t < 30 * 200 && !S.result; t++) stepMission(S, {}, 1 / 30);
  assert.notEqual(S.phase, 'won');
});
