// Red Mesa, the desert badlands: the map is repeatable, open where it should be and walkable everywhere (2-tile lanes
// between every two lots, nothing sealed in), the highway is a real road a convoy drives along, the base always has
// what the story mission asks for, the story mission plays as written, and every contract made for a desert district
// builds a map that works at either board size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { makeCityMap } from '../../js/sim/citymap.js';
import { makeWorld, lotAt, damageLot } from '../../js/sim/world.js';
import { makeFlow, updateFlow, flowDist } from '../../js/sim/flow.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { makeRng } from '../../js/sim/rng.js';
import { makeContract } from '../../js/sim/campaign.js';
import { aceKinds } from '../../js/sim/ace.js';
import { starterBuild } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const MISSIONS = J('data/missions.json').missions, CAMP = J('data/campaign.json'), MAKERS = J('../../mechkit/data/makers.json').makers;
const PARTS = J('../../mechkit/data/parts.json'), P = partsIndex(PARTS);
const T = makeTuning(J('data/tuning.json'));
const KINDS = J('data/enemies.json'); delete KINDS._doc;
Object.assign(KINDS, aceKinds(J('data/aces.json'), P));     // the line frames hv-light / hv-heavy are kinds too
const KIT = readFileSync(new URL('../../citykit/js/kit/desert.js', ROOT), 'utf8');
const M14 = MISSIONS.find(m => m.id === 'm14-red-mesa');
const SIZES = [40, 44];
const SEEDS = [14077, 42, 7, 1, 999, 5123, 31337, 2024];

function mission(m, { god = false } = {}) {
  const def = buildMissionDef(m);
  const b = starterBuild(PARTS, 'brannoch'), st = mechStats(b, P);
  const mech = makeMech({ id: 'm1', x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
  if (god) mech.hp = mech.hpMax = 1e7;
  const S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech }], seed: 5 });
  return { S, def, mech, step: sec => { for (let t = 0; t < 30 * sec && !S.result; t++) stepMission(S, { p1: {} }, 1 / 30); } };
}
const gap = (a, b) => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.z - (b.z + b.d), b.z - (a.z + a.d));

for (const size of SIZES) for (const seed of SEEDS) test(`badlands ${size}×${size} (seed ${seed}): repeatable, every lot, edge, pad and patch of sand reachable, 2-tile lanes`, () => {
  const a = makeCityMap({ seed, district: 'desert', w: size, h: size }), b = makeCityMap({ seed, district: 'desert', w: size, h: size });
  assert.deepEqual(a, b, 'same seed, same badlands');
  assert.notDeepEqual(a.lots, makeCityMap({ seed: seed + 1, district: 'desert', w: size, h: size }).lots, 'another seed, other badlands');
  assert.equal(a.district, 'desert'); assert.equal(a.w, size); assert.equal(a.h, size);
  assert.ok(a.lots.length >= 30, 'lots ' + a.lots.length);
  assert.ok(a.edges.length >= 4, 'spawn edges');
  // every recipe is a desert recipe the City Kit really has (an unknown id would draw nothing)
  for (const l of a.lots) assert.match(l.recipe, /^desert-/, l.recipe);
  for (const id of new Set(a.lots.map(l => l.recipe))) assert.ok(KIT.includes(`'${id}'`), `City Kit has no recipe ${id}`);
  // lanes: no two lots closer than 2 tiles, none within 2 of the map edge (a frame is ~0.4 tiles wide)
  for (let i = 0; i < a.lots.length; i++) {
    const l = a.lots[i];
    assert.ok(l.x >= 2 && l.z >= 2 && l.x + l.w <= size - 2 && l.z + l.d <= size - 2, `${l.recipe} at ${l.x},${l.z} hugs the map edge`);
    for (let j = i + 1; j < a.lots.length; j++) assert.ok(gap(l, a.lots[j]) >= 2, `${l.recipe} ${l.x},${l.z} and ${a.lots[j].recipe} ${a.lots[j].x},${a.lots[j].z} only ${gap(l, a.lots[j])} apart`);
  }
  // the highway: three clear rows from the west edge to the east edge
  const [hx, hz, hw, hd] = a.desert.highway;
  assert.equal(hx, 0); assert.equal(hw, size); assert.equal(hd, 3);
  const W = makeWorld(a);
  for (let z = hz; z < hz + hd; z++) for (let x = 0; x < size; x++) assert.equal(lotAt(W, x + 0.5, z + 0.5), null, `lot on the highway at ${x},${z}`);
  // every open tile, the extraction, every road end and every lot's side can be walked to from the drop pad
  const F = makeFlow(W); updateFlow(F, W, [a.start]);
  assert.ok(Number.isFinite(flowDist(F, a.extract.x, a.extract.z)), 'extraction cut off');
  for (const e of a.edges) assert.ok(Number.isFinite(flowDist(F, e.x, e.z)), `road end ${e.x},${e.z} cut off`);
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) if (!lotAt(W, x + 0.5, z + 0.5)) assert.ok(Number.isFinite(flowDist(F, x + 0.5, z + 0.5)), `sand at ${x},${z} sealed in`);
  // washes are open sand: nothing is built in one
  for (const l of a.lots) for (const wsh of a.desert.washes) assert.ok(!wsh.pts.some(([px, pz]) => px > l.x + 0.3 && px < l.x + l.w - 0.3 && pz > l.z + 0.3 && pz < l.z + l.d - 0.3), `${l.recipe} sits in a wash`);
  // the base has what the story mission needs; rock is tough cover and marked natural; the fuel burns
  const n = id => a.lots.filter(l => l.recipe === id).length;
  assert.ok(n('desert-radar') >= 1, 'radar'); assert.ok(n('desert-bladder') >= 3, 'fuel bladders ' + n('desert-bladder'));
  assert.ok(n('desert-hangar') >= 1, 'hangars'); assert.ok(n('desert-turbine') >= 3, 'turbines ' + n('desert-turbine'));
  assert.ok(n('desert-mesa') + n('desert-butte') >= 3, 'mesas and buttes');
  for (const l of a.lots) {
    const rock = /mesa|butte|canyon|rocks/.test(l.recipe);
    assert.equal(!!l.natural, rock, l.recipe);
    if (rock && l.recipe !== 'desert-rocks') { assert.ok(l.hp >= 40000, `${l.recipe} hp ${l.hp}`); assert.ok(l.h > 0.75 * 1.6, `${l.recipe} is taller than two frames`); }
    if (l.recipe === 'desert-bladder') assert.ok(l.explosive > 0);
  }
  for (const l of a.lots.filter(l => l.recipe === 'desert-radar' || l.recipe === 'desert-bladder' || l.recipe === 'desert-hangar')) {
    const B = a.desert.base; assert.ok(l.x >= B.x && l.z >= B.z && l.x + l.w <= B.x + B.w && l.z + l.d <= B.z + B.d, `${l.recipe} outside the base fence`);
  }
});

test('rock can be hammered but takes a siege: a mesa shrugs off what flattens a hangar', () => {
  const a = makeCityMap({ seed: 14077, district: 'desert', w: 44, h: 44 }), W = makeWorld(a), ev = [];
  const mesa = W.lots.find(l => l.recipe === 'desert-mesa'), hangar = W.lots.find(l => l.recipe === 'desert-hangar');
  damageLot(W, hangar, 6000, ev); damageLot(W, mesa, 6000, ev);
  assert.equal(hangar.stage, 3, 'the hangar is down');
  assert.equal(mesa.stage, 0, 'the mesa barely notices');
  damageLot(W, mesa, 1e6, ev); assert.equal(mesa.stage, 3, 'but nothing is forever');
});

for (const size of SIZES) for (const seed of [14077, 3, 77, 4242]) test(`convoys drive the highway (${size}×${size}, seed ${seed}): in at one end, out at the other, never off the road`, () => {
  const m = { ...M14, map: { seed, district: 'desert', w: size, h: size } };
  const { S, def } = mission(m);
  const [, hz, , hd] = def.map.desert.highway, { entry, exit, flow } = S.ops.route;
  assert.deepEqual([entry.z, exit.z], [hz + 1.5, hz + 1.5], 'both ends on the highway');
  assert.deepEqual([entry.x, exit.x].sort((p, q) => p - q), [0.5, size - 0.5], 'west end to east end');
  // the path the trucks follow (the flow field toward the exit) stays on the highway's rows the whole way
  let i = Math.floor(entry.z) * size + Math.floor(entry.x), steps = 0;
  while (flow.next[i] !== i && steps++ < size * 3) { const z = (i / size) | 0; assert.ok(z >= hz && z < hz + hd, `off the road at ${i % size},${z}`); i = flow.next[i]; }
  assert.ok(steps >= size - 2, 'it drove across');
});

test('Red Mesa: tier 2 in the badlands by day, army only, the radar and the fuel depot are real targets, trucks roll, not won by idling', () => {
  assert.ok(M14, 'the story mission exists');
  assert.equal(M14.tier, 2); assert.equal(M14.map.district, 'desert');
  assert.ok(M14.night <= 0.25, 'a daylight mission: night ' + M14.night);
  assert.ok(['short', 'mid'].includes(M14.length));
  const { S, def, mech, step } = mission(M14, { god: true });
  for (const w of def.waves) { assert.ok(KINDS[w.kind], w.kind); assert.equal(KINDS[w.kind].faction, 'army', `${w.kind}: the badlands are Halden-Voss country`); }
  for (const e of [...def.enemies, ...def.place]) assert.equal(KINDS[e.kind].faction, 'army');
  const lot = id => def.map.lots.find(l => l.id === id);
  const radar = def.objectives.find(o => o.id === 'radar'), fuel = def.objectives.find(o => o.id === 'fuel');
  assert.deepEqual(radar.lots.map(id => lot(id).recipe), ['desert-radar']);
  assert.deepEqual(fuel.lots.map(id => lot(id).recipe), ['desert-bladder', 'desert-bladder', 'desert-bladder']);
  for (const o of def.objectives.filter(o => o.lots)) for (const id of o.lots) assert.ok(!lot(id).natural, 'never a rock');
  // idle at the pad for a minute: the convoy has rolled out onto the highway, nothing is won
  mech.x = def.map.start.x; mech.z = def.map.start.z;
  step(60);
  assert.ok(S.ops.convoyUnits.length >= 2, 'trucks rolling ' + S.ops.convoyUnits.length);
  assert.notEqual(S.phase, 'won');
  assert.ok(!radar.done && !fuel.done);
  // knock down the mast and the bladders: both objectives done, the dropship comes (extract), and only then is it won
  // (a real shot into each one, so the collapse goes through the mission's own event handling)
  for (const id of [...radar.lots, ...fuel.lots]) {
    const l = S.world.lots.find(q => q.id === id);
    S.shots.push({ owner: 'm1', team: 'player', kind: 'bullet', dtype: 'kinetic', dmg: 1e9, splash: 0, x: l.x - 0.3, z: l.z + l.d / 2, y: 0.1, vx: 12, vz: 0, life: 1, age: 0, hits: [] });
  }
  step(1);
  for (const id of [...radar.lots, ...fuel.lots]) assert.equal(S.world.lots.find(q => q.id === id).stage, 3, `${lot(id).recipe} down`);
  assert.ok(S.objectives.find(o => o.id === 'radar').done && S.objectives.find(o => o.id === 'fuel').done, 'objectives counted');
  assert.equal(S.phase, 'extract');
});

test('every contract in a desert district builds a working map at both board sizes and runs', () => {
  const d = { id: 'redwash', name: 'Redwash', type: 'desert', held: 'army', tier: 2, x: 0, y: 0 };
  let n = 0;
  for (const tpl of CAMP.contracts) {
    if (tpl.only && tpl.only !== d.held) continue;
    for (const size of SIZES) for (const k of [0, 1]) {
      const m = makeContract(makeRng(tpl.type.length * 31 + k * 7 + size), CAMP, MAKERS, d, tpl, k, size);
      assert.equal(m.map.district, 'desert');
      m.map = { ...m.map, w: size, h: size };
      for (const w of m.waves) assert.ok(KINDS[w.kind], w.kind);
      const { S, def, step } = mission(m, { god: true });
      assert.equal(def.map.w, size);
      for (const o of def.objectives.filter(o => o.lots)) for (const id of o.lots) assert.ok(!def.map.lots.find(l => l.id === id).natural, `${tpl.type}: a rock picked as a target`);
      if (tpl.type === 'demolition') assert.ok(def.objectives[0].lots.length >= 2, 'targets to bring down');
      if (m.convoy) assert.ok(S.ops.route && Number.isFinite(flowDist(S.ops.route.flow, S.ops.route.entry.x, S.ops.route.entry.z)), `${tpl.type}: a convoy route`);
      step(20);
      assert.notEqual(S.phase, 'won', `${tpl.type} (${size}) won by idling`);
      n++;
    }
  }
  assert.ok(n >= 12, 'contracts tried ' + n);
});
