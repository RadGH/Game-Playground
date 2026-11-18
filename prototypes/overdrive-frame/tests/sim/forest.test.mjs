// Pinewatch, the pine forest: the map is repeatable, every place in it can be walked to (no lane narrower than two
// tiles on the way to the extraction and the spawn edges), the woods never get deeper than a few tiles, every building
// is a City Kit forest recipe, the landmarks are where they belong (the dam on the river, the camp round the drop
// point), the story mission plays as written and can't be won by standing still, and a contract with
// `district: 'forest'` builds and runs at either contract size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { makeCityMap, DISTRICTS } from '../../js/sim/citymap.js';
import { WOODS_RECIPES } from '../../js/sim/forestmap.js';
import { makeWorld, lotAt } from '../../js/sim/world.js';
import { makeFlow, updateFlow, flowDist } from '../../js/sim/flow.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { makeContract } from '../../js/sim/campaign.js';
import { makeRng } from '../../js/sim/rng.js';
import { starterBuild, botInput } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const MISSIONS = JSON.parse(readFileSync(new URL('data/missions.json', ROOT))).missions;
const CAMP = JSON.parse(readFileSync(new URL('data/campaign.json', ROOT)));
const PARTS = JSON.parse(readFileSync(new URL('../../mechkit/data/parts.json', ROOT))); const P = partsIndex(PARTS);
const T = makeTuning(JSON.parse(readFileSync(new URL('data/tuning.json', ROOT))));
const KINDS = JSON.parse(readFileSync(new URL('data/enemies.json', ROOT))); delete KINDS._doc;
const KIT = readFileSync(new URL('../../citykit/js/kit/forest.js', ROOT), 'utf8');
const M13 = MISSIONS.find(m => m.id === 'm13-pinewatch');

const frame = (maker = 'brannoch') => {
  const b = starterBuild(PARTS, maker), st = mechStats(b, P);
  return makeMech({ id: 'm1', x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
};
const flowFrom = (W, p) => { const F = makeFlow(W); updateFlow(F, W, [p]); return F; };
/** Room to move: a disc 1.8 tiles across (a frame is ~0.4) slides from the drop point along a half-tile lattice without
 *  touching a lot — i.e. the lanes are 2 tiles wide, straight or diagonal. Returns (x, z) → reached within a tile. */
function wideReach(map, W, from, r = 0.9) {
  const n = 2 * map.w + 1, m = 2 * map.h + 1;
  const roomy = (px, pz) => {
    for (let z = Math.floor(pz - r); z <= pz + r; z++) for (let x = Math.floor(px - r); x <= px + r; x++) {
      if (x < 0 || z < 0 || x >= map.w || z >= map.h || !lotAt(W, x + 0.5, z + 0.5)) continue;
      const dx = Math.max(x - px, 0, px - (x + 1)), dz = Math.max(z - pz, 0, pz - (z + 1));
      if (Math.hypot(dx, dz) < r) return false;
    }
    return true;
  };
  const ok = new Int8Array(n * m).fill(-1), at = (i, j) => { const k = j * n + i; if (ok[k] < 0) ok[k] = roomy(i / 2, j / 2) ? 1 : 0; return ok[k] === 1; };
  const seen = new Uint8Array(n * m), q = [];
  for (let j = Math.round(from.z * 2) - 2; j <= Math.round(from.z * 2) + 2; j++) for (let i = Math.round(from.x * 2) - 2; i <= Math.round(from.x * 2) + 2; i++) if (i >= 0 && j >= 0 && i < n && j < m && at(i, j)) { seen[j * n + i] = 1; q.push(j * n + i); }
  while (q.length) {
    const k = q.pop(), i = k % n, j = (k / n) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= n || b >= m || seen[b * n + a] || !at(a, b)) continue; seen[b * n + a] = 1; q.push(b * n + a); }
  }
  return (x, z) => { for (let j = Math.round(z * 2) - 2; j <= Math.round(z * 2) + 2; j++) for (let i = Math.round(x * 2) - 2; i <= Math.round(x * 2) + 2; i++) if (i >= 0 && j >= 0 && i < n && j < m && seen[j * n + i]) return true; return false; };
}

for (const [seed, size] of [[13013, 44], [42, 44], [7, 40], [5321, 40], [90210, 44]]) test(`pine forest (seed ${seed}, ${size}×${size}): repeatable, all reachable, 2-wide lanes, shallow woods, real recipes`, () => {
  const a = makeCityMap({ seed, district: 'forest', w: size, h: size }), b = makeCityMap({ seed, district: 'forest', w: size, h: size });
  assert.deepEqual(a, b, 'same seed, same forest');
  assert.notDeepEqual(a.lots, makeCityMap({ seed: seed + 1, district: 'forest', w: size, h: size }).lots, 'another seed, another forest');
  assert.equal(a.district, 'forest'); assert.equal(a.w, size); assert.equal(a.forest.ground.length, size * size);
  assert.ok(a.lots.length > 150, 'lots ' + a.lots.length);
  // every building is a forest recipe the City Kit really has (an unknown id would draw nothing)
  for (const id of new Set(a.lots.map(l => l.recipe))) { assert.match(id, /^forest-/); assert.ok(KIT.includes(`'${id}'`), `City Kit has no recipe ${id}`); }
  for (const l of a.lots) { assert.ok(l.x >= 0 && l.z >= 0 && l.x + l.w <= size && l.z + l.d <= size, `${l.id} off the map`); assert.ok(l.hp > 0 && l.h > 0); }
  // nothing overlaps
  const cover = new Uint8Array(size * size);
  for (const l of a.lots) for (let z = l.z; z < l.z + l.d; z++) for (let x = l.x; x < l.x + l.w; x++) { assert.equal(cover[z * size + x], 0, `lots overlap at ${x},${z}`); cover[z * size + x] = 1; }
  // open, but still a forest: between a third and two thirds of the ground is open
  const open = 1 - a.lots.reduce((s, l) => s + l.w * l.d, 0) / (size * size);
  assert.ok(open > 0.3 && open < 0.66, 'open share ' + open.toFixed(2));
  const W = makeWorld(a), F = flowFrom(W, a.start);
  // the drop point reaches the extraction, every spawn edge, and every open tile (no sealed pocket of grass)
  assert.ok(Number.isFinite(flowDist(F, a.extract.x, a.extract.z)), 'extraction cut off');
  assert.ok(a.edges.length >= 3, 'spawn edges ' + a.edges.length);
  for (const e of a.edges) { assert.ok(Number.isFinite(flowDist(F, e.x, e.z)), `edge ${e.x},${e.z} cut off`); assert.ok(e.x < 1 || e.z < 1 || e.x > size - 1 || e.z > size - 1, 'edges are on the border'); }
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) if (!cover[z * size + x]) assert.ok(Number.isFinite(flowDist(F, x + 0.5, z + 0.5)), `open ground at ${x},${z} sealed in`);
  // a 2-wide lane (a frame is ~0.4 across: room to dodge) from the drop point to the extraction and every edge
  const wide = wideReach(a, W, a.start);
  assert.ok(wide(a.extract.x, a.extract.z), 'no 2-wide lane to the extraction');
  for (const e of a.edges) assert.ok(wide(e.x, e.z), `no 2-wide lane to edge ${e.x},${e.z}`);
  // every building (not the woods) has reachable ground beside it: you can walk up to anything you might have to shoot
  for (const l of a.lots) {
    if (WOODS_RECIPES.includes(l.recipe)) continue;
    let ok = false;
    for (let z = l.z - 1; z <= l.z + l.d && !ok; z++) for (let x = l.x - 1; x <= l.x + l.w && !ok; x++) if (x >= 0 && z >= 0 && x < size && z < size && !lotAt(W, x + 0.5, z + 0.5) && Number.isFinite(flowDist(F, x + 0.5, z + 0.5))) ok = true;
    assert.ok(ok, `${l.id} ${l.recipe} at ${l.x},${l.z} is sealed in`);
  }
  // the woods are bands between lanes, never a solid block: every tile is within 6 tiles of open ground
  const dist = new Int16Array(size * size).fill(-1), q = [];
  for (let i = 0; i < size * size; i++) if (!cover[i]) { dist[i] = 0; q.push(i); }
  for (let k = 0; k < q.length; k++) { const c = q[k], x = c % size, z = (c / size) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz, n = nz * size + nx; if (nx >= 0 && nz >= 0 && nx < size && nz < size && dist[n] < 0) { dist[n] = dist[c] + 1; q.push(n); } } }
  assert.ok(Math.max(...dist) <= 6, 'woods depth ' + Math.max(...dist));
  // landmarks: one dam, sitting on the river; the sawmill, a lookout; the camp round the drop point
  const dams = a.lots.filter(l => l.recipe === 'forest-dam'); assert.equal(dams.length, 1, 'one dam');
  const dam = dams[0], row = a.forest.river[dam.z + 1];
  assert.ok(row.x > dam.x && row.x < dam.x + dam.w, `the dam (${dam.x}..${dam.x + dam.w}) spans the river at ${row.x}`);
  assert.equal(a.lots.filter(l => l.recipe === 'forest-sawmill').length, 1, 'one sawmill');
  assert.ok(a.lots.some(l => l.recipe === 'forest-tower'), 'a fire lookout');
  for (const id of ['forest-logs', 'forest-cabin']) assert.ok(a.lots.some(l => l.recipe === id && Math.hypot(l.x + l.w / 2 - a.start.x, l.z + l.d / 2 - a.start.z) < a.forest.camp.r + 1), `${id} in the camp`);
  assert.ok(a.lots.filter(l => l.recipe.startsWith('forest-pine')).length > 80, 'woods');
  // the camp yard round the drop point is open (room to hold it)
  for (let z = Math.floor(a.start.z) - 2; z <= a.start.z + 2; z++) for (let x = Math.floor(a.start.x) - 2; x <= a.start.x + 2; x++) assert.equal(lotAt(W, x + 0.5, z + 0.5), null, `the yard is blocked at ${x},${z}`);
  // the ground drawing matches the rules: water and road tiles are never under a lot except the dam
  for (const l of a.lots) if (l.recipe !== 'forest-dam') for (let z = l.z; z < l.z + l.d; z++) for (let x = l.x; x < l.x + l.w; x++) assert.ok(!'wrb'.includes(a.forest.ground[z * size + x]), `${l.recipe} on ${a.forest.ground[z * size + x]} at ${x},${z}`);
});

test('the forest district is registered and woods pictures are shared (few seeds per woods recipe)', () => {
  assert.ok(DISTRICTS.forest?.forest);
  assert.equal(DISTRICTS.forest.label, 'Pine forest');
  const m = makeCityMap({ seed: 13013, district: 'forest', w: 44, h: 44 });
  const keys = new Set(m.lots.filter(l => WOODS_RECIPES.includes(l.recipe)).map(l => `${l.recipe}|${l.params.seed}|${l.params.rot}|${l.params.style}`));
  assert.ok(keys.size <= WOODS_RECIPES.length * 16, 'woods bake keys ' + keys.size);
});

test('Pinewatch: tier 1, swarm only, daylight; hold the camp, burn the nests in the woods, keep the dam; not won by idling', () => {
  assert.ok(M13, 'the forest story mission exists');
  assert.equal(M13.tier, 1); assert.equal(M13.map.district, 'forest');
  assert.ok(M13.night >= 0.1 && M13.night <= 0.3, 'daylight');
  const def = buildMissionDef(M13);
  for (const w of def.waves) { assert.ok(KINDS[w.kind], w.kind); assert.equal(KINDS[w.kind].faction, 'swarm', `${w.kind}: swarm only`); }
  for (const e of [...def.enemies, ...def.place]) { assert.ok(KINDS[e.kind]); assert.equal(KINDS[e.kind].faction, 'swarm'); }
  for (const c of M13.comms) { assert.ok(['handler', 'pilot', 'mechanic'].includes(c.who)); assert.doesNotMatch(c.text, /muster|ember|veil/i); }
  const damObj = def.objectives.find(o => o.type === 'keepLots');
  assert.equal(def.map.lots.find(l => l.id === damObj.lots[0]).recipe, 'forest-dam', 'the optional objective is the dam');
  const m = frame(), S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech: m }], seed: 5 });
  const nests = S.enemies.filter(e => e.kind === 'nest');
  assert.equal(nests.length, 3);
  for (const n of nests) assert.ok(Math.hypot(n.x - def.start[0].x, n.z - def.start[0].z) > 10, `nest at ${n.x},${n.z} is too close to the camp`);
  const hold = S.objectives.find(o => o.type === 'survive' && o.r);
  assert.ok(Math.hypot(hold.x - def.map.forest.camp.x, hold.z - def.map.forest.camp.z) < 0.01, 'the zone is the camp yard');
  // stand in the yard: the trucks load; idling never wins it (the nests are still standing)
  for (let t = 0; t < 30 * 200 && !S.result; t++) stepMission(S, {}, 1 / 30);
  assert.ok(hold.progress > 5, 'standing in the yard counts: ' + hold.progress);
  assert.notEqual(S.phase, 'won');
  assert.ok(S.enemies.length > 0 || S.stats, 'the swarm came');
});

test('Pinewatch: a frame fighting its way round the woods for a minute stays on open ground and the swarm reaches it', () => {
  const def = buildMissionDef(M13), m = frame(), S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech: m }], seed: 9 });
  let spawned = 0;
  for (let t = 0; t < 30 * 60 && !S.result; t++) { stepMission(S, { p1: botInput(S, m) }, 1 / 30); spawned = Math.max(spawned, S.enemies.length); assert.ok(Number.isFinite(m.x) && Number.isFinite(m.z)); }
  assert.ok(spawned > 10, 'enemies came ' + spawned);
  const l = lotAt(S.world, m.x, m.z); assert.ok(!l || l.stage >= 3 || m.y >= l.h - 0.05, 'the frame is not inside a tree');
});

for (const size of [40, 44]) test(`a contract in the forest (${size}×${size}) builds and runs 20 s`, () => {
  const d = { id: 'pinewatch', name: 'Pinewatch', type: 'forest', held: 'swarm', tier: 1 };
  for (const tpl of CAMP.contracts.filter(t => !t.only || t.only === 'swarm')) {
    const mission = makeContract(makeRng(31), CAMP, [], d, tpl, 1, 2);
    mission.map.w = mission.map.h = size;
    assert.equal(mission.map.district, 'forest');
    const def = buildMissionDef(mission);
    for (const o of def.objectives) if (o.lots) for (const id of o.lots) assert.ok(def.map.lots.find(l => l.id === id), `${tpl.type}: ${id}`);
    const m = frame(), S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech: m }], seed: 3 });
    for (let t = 0; t < 30 * 20; t++) stepMission(S, { p1: botInput(S, m) }, 1 / 30);
    assert.ok(Number.isFinite(m.x) && Number.isFinite(m.z), tpl.type);
    assert.notEqual(S.phase, 'won', `${tpl.type} won in 20 s`);
  }
});
