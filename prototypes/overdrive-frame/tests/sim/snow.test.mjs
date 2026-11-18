// Round 6, Frostline: the snowfield map is repeatable, open where it should be and walkable everywhere (lanes two
// tiles wide between buildings), the lake's ice is slippery and nothing else is, Frostline plays as written, and a
// contract in a snowfield district builds and runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { makeCityMap } from '../../js/sim/citymap.js';
import { iceAt, gripFor, ICE_GRIP } from '../../js/sim/snowmap.js';
import { makeWorld, lotAt, blocked, groundAt, pushOut } from '../../js/sim/world.js';
import { makeFlow, updateFlow, flowDist } from '../../js/sim/flow.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech, stepMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { makeRng } from '../../js/sim/rng.js';
import { makeContract } from '../../js/sim/campaign.js';
import { aceKinds } from '../../js/sim/ace.js';
import { starterBuild, botInput, goTo } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const MISSIONS = J('data/missions.json').missions, CAMP = J('data/campaign.json'), MAKERS = J('../../mechkit/data/makers.json').makers;
const PARTS = J('../../mechkit/data/parts.json'), P = partsIndex(PARTS);
const T = makeTuning(J('data/tuning.json'));
const KINDS = J('data/enemies.json'); delete KINDS._doc;
Object.assign(KINDS, aceKinds(J('data/aces.json'), P));
const M15 = MISSIONS.find(m => m.id === 'm15-frostline');
const KIT = readFileSync(new URL('../../citykit/js/kit/snow.js', ROOT), 'utf8');

const frame = (maker = 'brannoch') => {
  const b = starterBuild(PARTS, maker), st = mechStats(b, P);
  return makeMech({ id: 'm1', x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
};
const flowFrom = (W, p) => { const F = makeFlow(W); updateFlow(F, W, [p]); return F; };
const TREE = new Set(['snow-pines', 'snow-spruce']);

for (const [seed, size] of [[15031, 44], [42, 44], [7, 40], [5123, 40], [99, 44], [5000, 40], [5388, 40], [6101, 40], [7777, 44], [1, 40]]) test(`snowfield (seed ${seed}, ${size}×${size}): repeatable, everything reachable, lanes two tiles wide`, () => {
  const a = makeCityMap({ seed, district: 'snow', w: size, h: size }), b = makeCityMap({ seed, district: 'snow', w: size, h: size });
  assert.deepEqual(a, b, 'same seed, same snowfield');
  assert.notDeepEqual(a.lots, makeCityMap({ seed: seed + 1, district: 'snow', w: size, h: size }).lots, 'another seed, another snowfield');
  assert.equal(a.district, 'snow');
  assert.ok(a.lots.length > 40, 'lots ' + a.lots.length);
  assert.ok(a.edges.length >= 4, 'spawn edges');
  // every building is a snow recipe the City Kit really has (an unknown id would draw nothing)
  for (const l of a.lots) assert.match(l.recipe, /^snow-/, l.recipe);
  for (const id of new Set(a.lots.map(l => l.recipe))) assert.ok(KIT.includes(`'${id}'`), `City Kit has no recipe ${id}`);
  // the places that make it Frostline are all there
  const has = id => a.lots.filter(l => l.recipe === id).length;
  assert.equal(has('snow-radar'), 2, 'two radar domes'); assert.equal(has('snow-dish'), 1, 'the relay dish');
  assert.equal(has('snow-icebreaker'), 1, 'the icebreaker in the lake'); assert.ok(has('snow-pylon') >= 3, 'lift pylons ' + has('snow-pylon'));
  assert.ok(has('snow-lift') >= 1 && has('snow-pines') + has('snow-spruce') > 10 && has('snow-ridge') >= 2 && has('snow-fuel') >= 1);
  const W = makeWorld(a), F = flowFrom(W, a.start);
  assert.ok(Number.isFinite(flowDist(F, a.extract.x, a.extract.z)), 'extraction cut off');
  for (const e of a.edges) assert.ok(Number.isFinite(flowDist(F, e.x, e.z)), `road end ${e.x},${e.z} cut off`);
  for (const [k, q] of Object.entries(a.zones)) {          // most of each zone (station yard, lake, ground round the dish) is open and reached
    let open = 0, all = 0;
    for (let z = Math.floor(q.z - q.r); z <= q.z + q.r; z++) for (let x = Math.floor(q.x - q.r); x <= q.x + q.r; x++) if (Math.hypot(x + 0.5 - q.x, z + 0.5 - q.z) <= q.r) { all++; if (Number.isFinite(flowDist(F, x + 0.5, z + 0.5))) open++; }
    assert.ok(open / all > 0.55, `zone ${k}: only ${open} of ${all} tiles open and reached`);
  }
  // every open tile is reachable from the drop (no sealed pockets anywhere) and every building can be walked up to
  for (let z = 0; z < a.h; z++) for (let x = 0; x < a.w; x++) if (!lotAt(W, x + 0.5, z + 0.5)) assert.ok(Number.isFinite(flowDist(F, x + 0.5, z + 0.5)), `open tile ${x},${z} sealed off`);
  // lanes: roads are 2 wide and empty; buildings keep 2 clear tiles between them (trees in a stand keep 1)
  for (const [x, z, rw, rd] of a.roads) { assert.ok(Math.min(rw, rd) >= 2); for (let j = z; j < z + rd; j++) for (let i = x; i < x + rw; i++) assert.equal(lotAt(W, i + 0.5, j + 0.5), null, `building on the road at ${i},${j}`); }
  for (const p of a.lots) for (const q of a.lots) {
    if (p === q) continue;
    const gap = Math.max(q.x - (p.x + p.w), p.x - (q.x + q.w), q.z - (p.z + p.d), p.z - (q.z + q.d));
    const need = TREE.has(p.recipe) && TREE.has(q.recipe) ? 1 : 2;
    assert.ok(gap >= need, `${p.recipe} ${p.x},${p.z} and ${q.recipe} ${q.x},${q.z}: ${gap} tile gap, need ${need}`);
  }
  // the lake: open ice, the icebreaker the only thing on it; the station yard: open
  let ice = 0;
  for (let z = 0; z < a.h; z++) for (let x = 0; x < a.w; x++) if (iceAt(a, x + 0.5, z + 0.5)) { ice++; const l = lotAt(W, x + 0.5, z + 0.5); assert.ok(!l || l.recipe === 'snow-icebreaker', `building on the ice at ${x},${z}: ${l?.recipe}`); }
  assert.ok(ice > 50, 'ice tiles ' + ice);
  const y = a.zones.station;
  for (let z = Math.floor(y.z - y.r); z <= y.z + y.r; z++) for (let x = Math.floor(y.x - y.r); x <= y.x + y.r; x++) if (Math.hypot(x + 0.5 - y.x, z + 0.5 - y.z) < y.r - 0.6) assert.equal(blocked(W, x + 0.5, z + 0.5, 0), false, `the station yard is blocked at ${x},${z}`);
  // the lift's pylons stand in a line under the cable, and the stations at its ends
  for (const l of a.lots.filter(l => l.recipe === 'snow-pylon')) assert.equal(l.z + 0.5, a.snow.lift.z);
});

/** A frame quick-boosts east from (x, z) and lets go: how far it carries before it stops, and where it is each step. */
function slide(map, x, z, { boost = false } = {}) {
  const m = frame(); m.x = x; m.z = z;
  const W = makeWorld(map), world = { groundAt: (a, b) => groundAt(W, a, b), pushOut: (b, r) => pushOut(W, b, r), gripAt: gripFor(map) };
  stepMech(m, { mx: 1, mz: 0, qb: !boost, boost }, 1 / 30, T, world, []);
  for (let t = 0; t < 0.5 && boost; t += 1 / 30) stepMech(m, { mx: 1, mz: 0, boost: true }, 1 / 30, T, world, []);
  const x0 = m.x;
  for (let t = 0; t < 3; t += 1 / 30) stepMech(m, {}, 1 / 30, T, world, []);
  return { carry: m.x - x0, m };
}
/** An open run of tiles on the lake (ice) and one on the snow, each `len` tiles long going east. */
function runs(map, len = 5) {
  const W = makeWorld(map), out = {};
  for (let z = 1; z < map.h - 1 && !(out.ice && out.snow); z++) for (let x = 1; x < map.w - len - 1; x++) {
    let ok = true, ice = iceAt(map, x + 0.5, z + 0.5);
    for (let i = 0; i <= len && ok; i++) for (const dz of [-0.4, 0, 0.4]) if (blocked(W, x + i + 0.5, z + 0.5 + dz, 0) || iceAt(map, x + i + 0.5, z + 0.5 + dz) !== ice) ok = false;
    if (ok && !out[ice ? 'ice' : 'snow']) out[ice ? 'ice' : 'snow'] = { x: x + 0.5, z: z + 0.5 };
  }
  return out;
}

test('ice: a frame slides further on the frozen lake than on snow, and nothing changes off the lake', () => {
  const map = makeCityMap({ seed: 15031, district: 'snow', w: 44, h: 44 }), r = runs(map);
  assert.ok(r.ice && r.snow, 'an open run on the ice and one on the snow');
  assert.ok(ICE_GRIP < 1);
  const onIce = slide(map, r.ice.x, r.ice.z), onSnow = slide(map, r.snow.x, r.snow.z);
  assert.ok(onIce.carry > onSnow.carry * 1.8, `quick boost: ice ${onIce.carry.toFixed(2)} vs snow ${onSnow.carry.toFixed(2)} tiles`);
  const bIce = slide(map, r.ice.x, r.ice.z, { boost: true }), bSnow = slide(map, r.snow.x, r.snow.z, { boost: true });
  assert.ok(bIce.carry > bSnow.carry * 1.8, `boost then let go: ice ${bIce.carry.toFixed(2)} vs snow ${bSnow.carry.toFixed(2)} tiles`);
  // on the snow the hook changes nothing: the same steps with and without it are identical
  const a = frame(), b = frame(); a.x = b.x = r.snow.x; a.z = b.z = r.snow.z;
  const W = makeWorld(map), base = { groundAt: (x, z) => groundAt(W, x, z), pushOut: (q, rr) => pushOut(W, q, rr) };
  for (let i = 0; i < 60; i++) { const inp = { mx: Math.cos(i / 9) * 0.3, mz: Math.sin(i / 9) * 0.3, qb: i === 20 }; stepMech(a, inp, 1 / 30, T, base, []); stepMech(b, inp, 1 / 30, T, { ...base, gripAt: gripFor(map) }, []); }
  assert.deepEqual(a, b, 'off the lake the ice hook is a no-op');
  // and no other district has ice at all (the hook is null, stepMech runs the old maths)
  for (const d of ['downtown', 'residential', 'industrial', 'moon']) assert.equal(gripFor(makeCityMap({ seed: 3, district: d })), null, d);
});

test('Frostline: both sides on the snowfield, nests under the lake ice, the core at the relay dish, holding the yard counts only inside it', () => {
  assert.ok(M15, 'Frostline exists');
  assert.ok(M15.tier >= 2 && M15.tier <= 3 && M15.length === 'mid' && M15.night >= 0.15 && M15.night <= 0.5);
  assert.equal(M15.map.district, 'snow');
  const def = buildMissionDef(M15);
  const facs = new Set();
  for (const w of def.waves) { assert.ok(KINDS[w.kind], w.kind); facs.add(KINDS[w.kind].faction); }
  assert.deepEqual([...facs].sort(), ['army', 'swarm'], 'the swarm and Halden-Voss both');
  for (const k of ['drifter', 'flamer', 'bulwark']) assert.ok(def.waves.some(w => w.kind === k), `uses ${k}`);
  for (const c of M15.comms) { assert.ok(!/muster|ember|veil/i.test(c.text), c.text); }
  const m = frame(); m.hp = m.hpMax = 1e7;
  const S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech: m }], seed: 5 });
  const nests = S.enemies.filter(e => e.kind === 'nest');
  assert.equal(nests.length, 3);
  for (const n of nests) assert.ok(iceAt(def.map, n.x, n.z), `nest at ${n.x},${n.z} is not on the lake`);
  const core = S.ops.core, dish = def.map.zones.dish;
  assert.ok(core && Math.hypot(core.x - dish.x, core.z - dish.z) <= dish.r + 0.01, 'the data core is at the relay dish');
  const hold = S.objectives.find(o => o.id === 'hold'), yard = def.map.zones.station;
  assert.ok(Math.hypot(hold.x - yard.x, hold.z - yard.z) < 0.01 && hold.r > 2, 'the zone is the station yard');
  // idle on the drop pad: the yard clock doesn't run, nothing is won
  for (let t = 0; t < 30 * 40; t++) stepMission(S, {}, 1 / 30);
  assert.equal(hold.progress, 0, 'the yard clock ran with nobody in it');
  // walk to the yard and stand there: the clock runs to the end and Halden-Voss comes up the road
  for (let t = 0; t < 30 * 60 && Math.hypot(m.x - yard.x, m.z - yard.z) > 1; t++) stepMission(S, { p1: goTo(S, m, yard) }, 1 / 30);
  assert.ok(Math.hypot(m.x - yard.x, m.z - yard.z) <= 1.2, `walked to the yard: ${m.x.toFixed(1)},${m.z.toFixed(1)}`);
  for (let t = 0; t < 30 * 140 && !hold.done; t++) { m.hp = m.hpMax; stepMission(S, { p1: { ...botInput(S, m), mx: (yard.x - m.x) * 0.5, mz: (yard.z - m.z) * 0.5, boost: false } }, 1 / 30); }
  assert.ok(hold.done, 'held the yard: ' + hold.progress.toFixed(0));
  for (let t = 0; t < 30 * 60; t++) { m.hp = m.hpMax; stepMission(S, { p1: botInput(S, m) }, 1 / 30); }
  assert.ok(S.enemies.some(e => KINDS[e.kind]?.faction === 'army'), 'Halden-Voss arrived after the sweep');
  assert.notEqual(S.phase, 'won', 'not won without the nests and the core');
});

test('Frostline: idling on the drop pad never wins it', () => {
  const m = frame(), S = createMission(buildMissionDef(M15), { kinds: KINDS, T, players: [{ id: 'p1', mech: m }], seed: 9 });
  for (let t = 0; t < 30 * 240 && !S.result; t++) stepMission(S, {}, 1 / 30);
  assert.notEqual(S.phase, 'won');
});

test('contracts in a snowfield district: every template builds a snowfield mission that runs', () => {
  const d = { id: 'kessrin', name: 'Kessrin Heights', type: 'snow', held: 'both', tier: 2 };
  CAMP.contracts.forEach((tpl, i) => {
    const c = makeContract(makeRng(100 + i), CAMP, MAKERS, d, tpl, i, 3);
    for (const size of [40, 44]) {
      const def = buildMissionDef({ ...c, map: { ...c.map, w: size, h: size } });
      assert.equal(def.map.district, 'snow');
      const m = frame(); m.hp = m.hpMax = 1e6;
      const S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech: m }], seed: 4 });
      for (let t = 0; t < 30 * 20 && !S.result; t++) stepMission(S, { p1: botInput(S, m) }, 1 / 30);
      assert.notEqual(S.phase, 'won', `${tpl.type} ${size}: won in 20 s`);
      assert.ok(S.enemies.length > 0 || S.allies?.length, `${tpl.type} ${size}: nothing happened`);
      if (tpl.type === 'demolition') assert.ok(S.objectives[0].lots.length >= 2, 'demolition picks real buildings');
    }
  });
});
