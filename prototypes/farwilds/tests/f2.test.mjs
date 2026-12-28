// Far Wilds F2 — getting around, in Node: travel skills by use, artifacts, taming by favourite food, mounts and their
// skills, jumps / glides / updrafts, climbing, boats, the camera boom against the town, the save.
//   node --test prototypes/farwilds/tests/f2.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootFarWilds } from '../js/rules/boot.js';
import { createHero } from '../js/rules/hero.js';
import { packSave, unpackSave } from '../js/rules/save.js';
import { ringAt, distanceOf } from '../js/rules/bands.js';
import { STATS } from '../js/rules/achieve.js';
import {
  SKILLS, travelState, skillLevel, practise, travelStats, glideRange, skillRows, artifactSpots, takeArtifact, animalSpots, foodNodes,
  feedRefusal, tame, foodDrop, addFood, mountSpeed, mountSlope, airStep, fallHurt, climbStep, updraftAt, liftAt, boatSpots, shoreNear, sailable, levelOfXp,
} from '../js/rules/travel.js';
import { boomClear } from '../js/client/boom.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';

const { rules, D } = await bootFarWilds({ seed: 3 });
const M = D.travel.move;
const hero = (cls = 'ranger') => createHero(rules, D, { cls, name: 'T' }, makeRng(4));
const START = [6000, 6000];
// a test land: rolling ground with a cliff (a 30 m wall at x = 6300), and a lake to the south (z > 6600)
const ground = (x, z) => {
  let g = 20 + Math.sin(x / 90) * 2 + Math.cos(z / 110) * 2;
  if (x > 6300) g += 30;
  if (z > 6600) g -= 12 * Math.min(1, (z - 6600) / 30);
  return g;
};
const water = (x, z) => (z > 6600 ? 16 : null);
const flat = () => 10;

test('travel skills level by use, and each level gives more', () => {
  const c = hero(), fw = c.fw;
  travelState(fw);
  for (const id of SKILLS) assert.equal(skillLevel(D, fw, id), 1, id);
  const s1 = travelStats(D, fw);
  const ups = practise(D, fw, 'glide', 5000);
  assert.ok(ups.length >= 5, 'gliding 5 km gains levels');
  const s2 = travelStats(D, fw);
  assert.ok(s2.glideSink < s1.glideSink && s2.glideSpeed > s1.glideSpeed, 'fall slower, fly faster');
  assert.ok(glideRange(s2, 50) > glideRange(s1, 50) * 1.2, 'the range from 50 m grows');
  practise(D, fw, 'climb', 400); assert.ok(travelStats(D, fw).climbStamina > s1.climbStamina);
  practise(D, fw, 'swim', 2000); const s3 = travelStats(D, fw); assert.ok(s3.swimSpeed > s1.swimSpeed && s3.breath > s1.breath);
  practise(D, fw, 'sail', 4000); assert.ok(travelStats(D, fw).sailSpeed > s1.sailSpeed);
  practise(D, fw, 'ride', 6000); assert.ok(travelStats(D, fw).rideSpeed > s1.rideSpeed);
  // the cap holds; no practice for nothing
  practise(D, fw, 'glide', 1e9); assert.equal(skillLevel(D, fw, 'glide'), D.travel.skills.glide.max);
  assert.deepEqual(practise(D, fw, 'swim', 0), []);
  assert.equal(levelOfXp(D.travel.skills.climb, 0).need, D.travel.skills.climb.first);
  const rows = skillRows(D, fw);
  assert.deepEqual(rows.map(r => r.id), SKILLS);
  for (const r of rows) for (const g of r.gives) assert.ok(Number.isFinite(g.total) && g.label, `${r.id} ${g.key}`);
});

test('artifacts: one per ring, on high dry ground, the same for the same world, and they add for good', () => {
  const rings = D.bands.rings.map(r => r.id);
  assert.deepEqual(D.travel.artifacts.map(a => a.ring).sort(), [...rings].sort(), 'one artifact a ring');
  const a1 = artifactSpots(D, 7, { start: START, ground, water }), a2 = artifactSpots(D, 7, { start: START, ground, water });
  assert.deepEqual(a1.map(a => [a.x, a.z]), a2.map(a => [a.x, a.z]));
  assert.notDeepEqual(a1.map(a => [a.x, a.z]), artifactSpots(D, 8, { start: START, ground, water }).map(a => [a.x, a.z]));
  for (const a of a1) {
    assert.ok(water(a.x, a.z) === null || water(a.x, a.z) < ground(a.x, a.z), `${a.id} on dry ground`);
    assert.equal(ringAt(D, distanceOf(a.x, a.z, START)).id, a.ring, `${a.id} in its ring`);
  }
  const keys = new Set([...Object.values(D.travel.skills).flatMap(s => Object.keys(s.gives)), ...Object.values(D.hazards.kinds).map(k => k.ward)]);   // C1: the outer rings' wards
  for (const a of D.travel.artifacts) for (const k of Object.keys(a.adds)) assert.ok(keys.has(k), `${a.id} adds ${k}`);
  const fw = hero().fw, before = travelStats(D, fw);
  assert.ok(takeArtifact(D, fw, 'feather').ok);
  assert.equal(takeArtifact(D, fw, 'feather').ok, false, 'once');
  assert.ok(travelStats(D, fw).glideSink < before.glideSink, 'the feather: a slower fall');
  takeArtifact(D, fw, 'saddle');
  assert.ok(mountSpeed(D, fw, 'horse') > before.rideSpeed * 1.12, 'the saddle: faster mounts');
  const row = skillRows(D, fw).find(r => r.id === 'glide').gives.find(g => g.key === 'glideSink');
  assert.equal(row.arts[0].id, 'feather', 'the Skills screen names what each artifact adds');
});

test('wild animals live in their rings, with their favourite food growing near them', () => {
  const near = [];
  for (const [cx, cz] of [[6000, 7300], [6000, 8400], [6000, 9700], [9000, 6000], [11000, 6000]]) near.push(...animalSpots(D, 5, cx, cz, 900, { start: START, ground: flat, water: () => null }));
  assert.ok(near.length > 10, `animals found (${near.length})`);
  for (const s of near) {
    const A = D.travel.animals.find(a => a.id === s.kind);
    assert.equal(ringAt(D, distanceOf(s.x, s.z, START)).id, A.ring, `${s.kind} lives in ${A.ring}`);
    assert.ok(rules.data.monsters.monsters[A.monster], `${A.monster} is an Oathwild monster`);
  }
  const kinds = new Set(near.map(s => s.kind));
  for (const a of D.travel.animals) assert.ok(kinds.has(a.id), `${a.id} somewhere`);
  assert.deepEqual(animalSpots(D, 5, 6000, 7300, 400, { start: START, ground: flat, water: () => null }), animalSpots(D, 5, 6000, 7300, 400, { start: START, ground: flat, water: () => null }));
  const grown = near.find(s => D.travel.foods[D.travel.animals.find(a => a.id === s.kind).food].node);
  const nodes = foodNodes(D, 5, grown, { ground: flat, water: () => null });
  assert.equal(nodes.length, 3);
  for (const n of nodes) { const d = Math.hypot(n.x - grown.x, n.z - grown.z); assert.ok(d > 6 && d < 40, `food ${d.toFixed(1)} m from it`); }
  for (const a of D.travel.animals) assert.ok(D.travel.foods[a.food], `${a.id}'s food`);
});

test('taming by favourite food: no food, no friend; fed, it is yours', () => {
  const fw = hero().fw, spot = { id: 'wild-1-2', kind: 'horse' };
  assert.match(feedRefusal(D, fw, spot), /apples/);
  assert.equal(tame(D, fw, spot).ok, false);
  addFood(D, fw, 'meat', 2);
  assert.match(feedRefusal(D, fw, spot), /apples/, 'the wrong food will not do');
  assert.equal(addFood(D, fw, 'apple', 50), D.travel.foodMax, 'a pack holds so many');
  const r = tame(D, fw, spot);
  assert.ok(r.ok);
  const t = travelState(fw);
  assert.equal(t.food.apple, D.travel.foodMax - 1);
  assert.equal(t.active, r.pet.id); assert.equal(t.pets.length, 1);
  assert.match(feedRefusal(D, fw, spot), /yours/);
  addFood(D, fw, 'meat', 1);
  const w = tame(D, fw, { id: 'wild-3-3', kind: 'wolf' });
  assert.ok(w.ok); assert.equal(t.active, w.pet.id, 'the newest is the one with you');
  // food from monsters: meat from beasts, marrowbones from the third ring on
  let rnd = 0; const rng = () => (rnd = (rnd + 0.137) % 1);
  const got = new Set(); for (let i = 0; i < 60; i++) { got.add(foodDrop(D, rng, { family: 'beast', ringIndex: 0 })); got.add(foodDrop(D, rng, { family: 'humanoid', ringIndex: 3 })); }
  assert.ok(got.has('meat') && got.has('bone'));
  for (let i = 0; i < 30; i++) assert.equal(foodDrop(D, rng, { family: 'humanoid', ringIndex: 0 }), null, 'nothing from a bandit near home');
});

test('mounts and their skills: the elk in the snow, the dune runner up slopes, riding makes them faster', () => {
  const fw = hero().fw;
  const snow = D.travel.animals.find(a => a.id === 'elk').mount.snowRings[0];
  assert.ok(mountSpeed(D, fw, 'elk', snow) > mountSpeed(D, fw, 'elk', 'greenfold') * 1.4);
  assert.ok(mountSpeed(D, fw, 'horse', 'greenfold') > mountSpeed(D, fw, 'elk', 'greenfold'), 'the horse is the quickest on open ground');
  assert.ok(mountSlope(D, 'lizard', M.heroMaxSlope) > M.heroMaxSlope * 2);
  assert.equal(mountSlope(D, 'horse', M.heroMaxSlope), M.heroMaxSlope);
  assert.equal(mountSlope(D, null, M.heroMaxSlope), M.heroMaxSlope);
  assert.equal(D.travel.animals.find(a => a.id === 'cat').mount.skill, 'leap');
  const before = mountSpeed(D, fw, 'horse'); practise(D, fw, 'ride', 3000); assert.ok(mountSpeed(D, fw, 'horse') > before);
  for (const a of D.travel.animals) assert.ok(a.mount || a.pet, `${a.id} is a pet or a mount`);
});

test('jumps, falls and glides: the glider falls slowly and carries far, rising air lifts it, a wall stops it', () => {
  const stats = travelStats(D, hero().fw);
  const run = (glide, lift = 0, steps = 400, x0 = 6000, h = 40) => {
    const st = { y: ground(x0, 6000) + h, vx: 0, vz: 0, vy: 0, glide, yaw: Math.PI / 2 };
    let x = x0, z = 6000, t = 0, r;
    for (let i = 0; i < steps; i++) { r = airStep(M, st, 0.05, { ground, water, stats, lift, x, z }); x = r.x; z = r.z; t += 0.05; if (r.landed) break; }
    return { x, z, t, r, st };
  };
  const fall = run(false), glide = run(true);
  assert.ok(fall.r.landed && fall.t < 3, `a fall from 40 m lands in ${fall.t.toFixed(1)} s`);
  assert.ok(fallHurt(M, fall.r.speed) > 0, 'and it hurts');
  assert.ok(glide.t > fall.t * 4, `a glide lasts (${glide.t.toFixed(1)} s)`);
  // eastward from x 6000 the glider meets the cliff at 6300 (30 m higher): it stops there (a wall)
  assert.ok(glide.x <= 6300.5, 'the cliff stops the glide');
  const far = (() => { const st = { y: 60, vx: 0, vz: 0, vy: 0, glide: true, yaw: Math.PI }; let x = 6000, z = 6000, n = 0; for (; n < 2000; n++) { const r = airStep(M, st, 0.05, { ground: flat, stats, x, z }); x = r.x; z = r.z; if (r.landed) break; } return Math.hypot(x - 6000, z - 6000); })();
  assert.ok(Math.abs(far - glideRange(stats, 50)) < 25, `still air: ${far.toFixed(0)} m vs ${glideRange(stats, 50).toFixed(0)} m`);
  const up = run(true, M.updraftLift, 60);
  assert.ok(up.st.y > ground(up.x, up.z) + 40, 'rising air lifts the glider');
  assert.equal(fallHurt(M, 5), 0, 'a short hop is free');
  // landing in deep water is a swim
  const st = { y: 30, vx: 0, vz: 0, vy: -10, glide: false, yaw: 0 }; let r;
  for (let i = 0; i < 100; i++) { r = airStep(M, st, 0.05, { ground, water, stats, x: 6000, z: 6700 }); if (r.landed) break; }
  assert.ok(r.landed && r.wet, 'into the lake');
});

test('climbing: up a wall to its top with stamina enough; too tall for the stamina and you fall', () => {
  const stats = travelStats(D, hero().fw);
  const climb = (wallH, stamina) => {
    const g = (x) => (x > 6300 ? 20 + wallH : 20);
    const st = { y: 20, dir: { x: 1, z: 0 }, stamina };
    let x = 6299.6, z = 6000;
    for (let i = 0; i < 2000; i++) { const r = climbStep(M, st, 0.05, { ground: g, up: 1, stats, x, z }); x = r.x; z = r.z; if (r.top) return { top: true, x, y: st.y }; if (r.fell) return { fell: true, y: st.y }; }
    return {};
  };
  const ok = climb(8, stats.climbStamina);
  assert.ok(ok.top && ok.x > 6300 && Math.abs(ok.y - 28) < 0.01, 'stands on top');
  const tall = climb(60, stats.climbStamina);
  assert.ok(tall.fell && tall.y > 25, 'out of stamina partway up');
  assert.ok(stats.climbStamina * stats.climbSpeed < 60, 'the first level cannot do 60 m in one go');
});

test('updrafts stand at the foot of cliffs (same world, same air), never on flat ground', () => {
  let found = null;
  for (let i = 60; i < 80 && !found; i++) for (let j = 60; j < 75 && !found; j++) found = updraftAt(D, 2, i, j, ground);
  assert.ok(found, 'an updraft by the cliff');
  assert.ok(found.x < 6320 && found.x > 6280 || Math.abs(found.z - 6600) < 40, `by a face (${found.x.toFixed(0)}, ${found.z.toFixed(0)})`);
  assert.deepEqual(updraftAt(D, 2, Math.floor(found.x / M.updraftCell), Math.floor(found.z / M.updraftCell), ground), updraftAt(D, 2, Math.floor(found.x / M.updraftCell), Math.floor(found.z / M.updraftCell), ground));
  for (let i = 0; i < 20; i++) assert.equal(updraftAt(D, 2, i, 3, flat), null);
  assert.equal(liftAt(D, [found], found.x, found.low + 5, found.z), M.updraftLift);
  assert.equal(liftAt(D, [found], found.x, found.top + 5, found.z), 0, 'none above its top');
});

test('boats wait on lake shores; a sailor goes ashore only where it is dry', () => {
  const boats = boatSpots(D, 4, { size: 12000, ground, water });
  assert.ok(boats.length > 0, `boats (${boats.length})`);
  for (const b of boats) {
    assert.ok(water(b.x, b.z) - ground(b.x, b.z) >= M.boatDepth, `${b.id} floats`);
    assert.ok(sailable(D, ground, water, b.x, b.z));
    const s = shoreNear(D, b.shore[0], b.shore[1], { ground, water }); assert.ok(s, 'dry shore beside it');
  }
  for (let i = 0; i < boats.length; i++) for (let j = i + 1; j < boats.length; j++) assert.ok(Math.hypot(boats[i].x - boats[j].x, boats[i].z - boats[j].z) >= M.boatGap);
  assert.equal(shoreNear(D, 6000, 6900, { ground, water }), null, 'out on the lake: no shore');
  assert.equal(sailable(D, ground, water, 6000, 6000), false, 'no sailing on land');
  assert.deepEqual(boatSpots(D, 4, { size: 12000, ground, water }), boats);
});

test('the camera boom stops in front of a market stall instead of inside it', () => {
  const stall = { x: 0, z: -6, w: 3, d: 2, yaw: 0, y0: 0, y1: 2.8 };
  const from = { x: 0, y: 1.5, z: 0 }, dir = { x: 0, y: 0.2, z: -0.98 };
  const d = boomClear([stall], [], from, dir, 9.5);
  assert.ok(d < 5, `boom ${d} m`);
  assert.equal(boomClear([], [], from, dir, 9.5), 9.5, 'nothing in the way: full length');
  assert.equal(boomClear([{ ...stall, y1: 0.5 }], [], { ...from, y: 3 }, { x: 0, y: 0.4, z: -0.92 }, 9.5), 9.5, 'over a low wall it stays back');
  assert.ok(boomClear([], [[0, -4, 0.5]], from, dir, 9.5) < 4, 'a trunk too');
});

test('travel rides in the save, and the new achievements count from the profile', () => {
  const c = hero(); const t = travelState(c.fw);
  practise(D, c.fw, 'glide', 500); addFood(D, c.fw, 'apple', 2); takeArtifact(D, c.fw, 'compass'); t.boats['boat-1-1'] = [10, 20, 1.5];
  const s = unpackSave(JSON.parse(JSON.stringify(packSave({ char: c, seed: 9, at: [1, 2] }))));
  assert.deepEqual(s.char.fw.travel, c.fw.travel);
  for (const a of D.achievements.list.filter(x => x.group === 'travel')) assert.ok(STATS[a.test.stat], `${a.id} counts ${a.test.stat}`);
});
