// Round 7 city layouts (canal, ring, park, old town, rail yard, harbour, megablocks): every layout in every district
// it suits, at both board sizes and many seeds, is repeatable, buildable and walkable — start, dropship and every
// spawn edge joined on foot; nothing built on a street, the water or another lot; every street that meets water
// crosses it on a bridge; the water the rules block is the water the ground drawing paints; demolition never picks a
// tree, a planter, a container or a freight car; every contract type plays on every layout; the grid is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { makeCityMap } from '../../js/sim/citymap.js';
import { LAYOUTS, LAYOUT_IDS, layoutsFor, layoutFor } from '../../js/sim/citylayouts.js';
import { GC } from '../../js/sim/layouts/kit.js';
import { makeWorld, lotAt, blocked, rayLot, pushOut, wetLine } from '../../js/sim/world.js';
import { makeFlow, updateFlow, flowDist } from '../../js/sim/flow.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { makeRng } from '../../js/sim/rng.js';
import { makeContract, contractsFor } from '../../js/sim/campaign.js';
import { aceKinds } from '../../js/sim/ace.js';
import { starterBuild } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const MISSIONS = J('data/missions.json').missions, CAMP = J('data/campaign.json'), MAKERS = J('../../mechkit/data/makers.json').makers;
const PARTS = J('../../mechkit/data/parts.json'), P = partsIndex(PARTS);
const T = makeTuning(J('data/tuning.json'));
const KINDS = J('data/enemies.json'); delete KINDS._doc;
Object.assign(KINDS, aceKinds(J('data/aces.json'), P));
// every recipe id the City Kit registers (an unknown id would draw nothing)
const KIT_DIR = new URL('../../citykit/js/kit/', ROOT);
const KIT = readdirSync(KIT_DIR).filter(f => f.endsWith('.js')).map(f => readFileSync(new URL(f, KIT_DIR), 'utf8')).join('\n');
const NEW = LAYOUT_IDS.filter(id => id !== 'grid');
const SIZES = [40, 44];
const SEEDS = [42, 7, 1101, 5123];
const STREET = new Set([GC.road, GC.band, GC.bridge, GC.crossing, GC.cobble]);
const NOT_UNDER_LOTS = new Set([...STREET, GC.water]);

function mission(m, { god = false } = {}) {
  const def = buildMissionDef(m);
  const b = starterBuild(PARTS, 'brannoch'), st = mechStats(b, P);
  const mech = makeMech({ id: 'm1', x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
  if (god) mech.hp = mech.hpMax = 1e7;
  const S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech }], seed: 5 });
  return { S, def, mech, step: sec => { for (let t = 0; t < 30 * sec && !S.result; t++) stepMission(S, { p1: {} }, 1 / 30); } };
}

test('every layout names the districts it suits; each city district can have at least four layouts', () => {
  for (const id of NEW) { assert.ok(LAYOUTS[id].label && LAYOUTS[id].line, id); assert.ok(Object.keys(LAYOUTS[id].fits).length >= 1, id); }
  for (const d of ['downtown', 'residential', 'industrial']) assert.ok(layoutsFor(d).length >= 4, `${d}: ${layoutsFor(d)}`);
  assert.ok(NEW.length >= 6, 'at least six new layouts');
});

test('the grid is still the grid: same map for the same seed with or without layout: "grid", no city ground', () => {
  for (const district of ['downtown', 'residential', 'industrial']) {
    const a = makeCityMap({ seed: 1101, district }), b = makeCityMap({ seed: 1101, district, layout: 'grid' });
    assert.deepEqual(a, b); assert.equal(a.city, undefined);
  }
  // m01 keeps its street grid
  assert.ok(!MISSIONS.find(m => m.id === 'm01-drop-zone').map.layout || MISSIONS.find(m => m.id === 'm01-drop-zone').map.layout === 'grid');
});

for (const layout of NEW) for (const district of Object.keys(LAYOUTS[layout].fits)) for (const size of SIZES) test(`${layout} · ${district} · ${size}×${size}: repeatable, nothing on streets or water, bridges at every crossing, all walkable`, () => {
  for (const seed of SEEDS) {
    const a = makeCityMap({ seed, district, layout, w: size, h: size }), b = makeCityMap({ seed, district, layout, w: size, h: size });
    assert.deepEqual(a, b, 'same seed, same map');
    assert.notDeepEqual(a.lots, makeCityMap({ seed: seed + 1, district, layout, w: size, h: size }).lots, 'another seed, another map');
    assert.equal(a.layout, layout); assert.equal(a.city.layout, layout); assert.equal(a.district, district);
    const G = a.city.ground; assert.equal(G.length, size * size);
    assert.ok(a.lots.length >= 25, `${seed}: lots ${a.lots.length}`);
    for (const id of new Set(a.lots.map(l => l.recipe))) assert.ok(process.env.SKIPKIT || id === 'fuel-tanks' || KIT.includes(`'${id}'`), `City Kit has no recipe ${id}`);
    // no lot off the map, on a street, in the water, or on another lot
    const seen = new Set();
    for (const l of a.lots) {
      assert.ok(l.x >= 0 && l.z >= 0 && l.x + l.w <= size && l.z + l.d <= size, `${l.recipe} off the map`);
      for (let j = l.z; j < l.z + l.d; j++) for (let i = l.x; i < l.x + l.w; i++) {
        const k = i + ',' + j; assert.ok(!seen.has(k), `${seed}: lots overlap at ${k}`); seen.add(k);
        assert.ok(!NOT_UNDER_LOTS.has(G[j * size + i]), `${seed}: ${l.recipe} on '${G[j * size + i]}' at ${k}`);
      }
    }
    // streets: a straight street never runs through deep water (a bridge where it crosses); a smooth road band's
    // drawn line never passes over deep water either; a bridge always spans water (water beside it)
    for (const [x, z, w, d] of a.city.streets) for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < size && j < size) assert.notEqual(G[j * size + i], GC.water, `${seed}: street ${x},${z} in the water at ${i},${j}`);
    for (const bnd of a.city.bands) for (const [px, pz] of bnd.pts) if (px >= 0 && pz >= 0 && px < size && pz < size) assert.notEqual(G[Math.floor(pz) * size + Math.floor(px)], GC.water, `${seed}: ${bnd.kind} band in the water`);
    for (let i = 0; i < G.length; i++) if (G[i] === GC.bridge) {
      const x = i % size, z = (i / size) | 0; let wet = false;
      for (let r = 1; r <= 4 && !wet; r++) for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const X = x + dx, Z = z + dz; if (X >= 0 && Z >= 0 && X < size && Z < size && G[Z * size + X] === GC.water) wet = true; }
      assert.ok(wet, `${seed}: a bridge at ${x},${z} over dry ground`);
    }
    // the water the rules block is exactly the water drawn ('w' tiles), and nothing else is blocked without a lot
    const W = makeWorld(a);
    for (let i = 0; i < G.length; i++) {
      const x = (i % size) + 0.5, z = ((i / size) | 0) + 0.5;
      if (G[i] === GC.water) { assert.ok(blocked(W, x, z, 0), 'water walkable'); assert.ok(!blocked(W, x, z, 0.6), 'water blocks a jump over it'); }
      else if (!lotAt(W, x, z)) assert.ok(!blocked(W, x, z, 0), `open '${G[i]}' blocked at ${x},${z}`);
    }
    // the drop point and the dropship stand on open, dry ground
    for (const p of [a.start, a.extract]) for (let dz = -1.5; dz <= 1.5; dz += 0.5) for (let dx = -1.5; dx <= 1.5; dx += 0.5) {
      assert.equal(lotAt(W, p.x + dx, p.z + dz), null, `${seed}: a lot by the ${p === a.start ? 'drop point' : 'dropship'}`);
      assert.ok(!blocked(W, p.x, p.z, 0));
    }
    // one walk joins everything: the dropship, every spawn edge, every open tile
    assert.ok(a.edges.length >= 4, `${seed}: spawn edges ${a.edges.length}`);
    const F = makeFlow(W); updateFlow(F, W, [a.start]);
    assert.ok(Number.isFinite(flowDist(F, a.extract.x, a.extract.z)), `${seed}: dropship cut off`);
    for (const e of a.edges) { assert.ok(Number.isFinite(flowDist(F, e.x, e.z)), `${seed}: edge ${e.x},${e.z} cut off`); assert.ok(!blocked(W, e.x, e.z, 0)); }
    for (let i = 0; i < G.length; i++) { const x = (i % size) + 0.5, z = ((i / size) | 0) + 0.5; if (!blocked(W, x, z, 0)) assert.ok(Number.isFinite(flowDist(F, x, z)), `${seed}: '${G[i]}' at ${x},${z} sealed in`); }
  }
});

test('layout set pieces: the canal and the harbour have deep water and bridges/piers, the rail yard trains, the park trees and a pond, the ring its plaza, the megablocks giant towers', () => {
  const m = (layout, district, seed = 42) => makeCityMap({ seed, district, layout, w: 40, h: 40 });
  const n = (map, re) => map.lots.filter(l => re.test(l.recipe)).length, g = (map, c) => [...map.city.ground].filter(x => x === c).length;
  for (const seed of SEEDS) {
    const c = m('canal', 'downtown', seed); assert.ok(g(c, GC.water) >= 100 && g(c, GC.bridge) >= 6, `canal water ${g(c, GC.water)}, bridges ${g(c, GC.bridge)}`);
    const hb = m('harbour', 'industrial', seed); assert.ok(g(hb, GC.water) >= 200 && g(hb, GC.pier) >= 30, 'harbour'); assert.ok(n(hb, /qt-crane/) >= 2 && n(hb, /qt-containers/) >= 10, 'cranes + containers');
    assert.ok(hb.city.ground[Math.floor(hb.extract.z) * 40 + Math.floor(hb.extract.x)] === GC.pier, 'the dropship waits at the end of a pier');
    const ry = m('railyard', 'industrial', seed); assert.ok(n(ry, /qt-boxcar/) >= 8 && n(ry, /qt-signal/) >= 1 && n(ry, /qt-station/) === 1, 'trains, signals, a station'); assert.ok(g(ry, GC.crossing) >= 4, 'level crossings');
    const pk = m('park', 'residential', seed); assert.ok(n(pk, /qt-tree|qt-grove/) >= 12 && g(pk, GC.pond) >= 12 && g(pk, GC.lawn) >= 150, 'trees, pond, lawn');
    const rg = m('ring', 'downtown', seed); assert.equal(n(rg, /pk-memorial/), 1); assert.ok(g(rg, GC.round) >= 60, 'the round plaza'); assert.ok(rg.city.ground[Math.floor(rg.start.z) * 40 + Math.floor(rg.start.x)] === GC.round, 'drop on the plaza');
    const mb = m('megablock', 'downtown', seed); assert.ok(n(mb, /qt-megatower/) >= 4, 'giant towers ' + n(mb, /qt-megatower/));
    const ot = m('oldtown', 'residential', seed); assert.ok(Math.max(...ot.lots.map(l => l.params.floors)) <= 4, 'old town stays low'); assert.ok(g(ot, GC.cobble) >= 150, 'cobbled lanes');
    for (const map of [c, hb, ry, pk, rg, mb, ot]) for (const l of map.lots) {
      if (/qt-tree|qt-grove|qt-planter/.test(l.recipe)) assert.ok(l.natural, l.recipe + ' is natural');
      if (/qt-boxcar|qt-containers|qt-crane|qt-signal/.test(l.recipe)) assert.ok(l.prop, l.recipe + ' is a prop');
    }
  }
});

test('deep water: a frame walking into the canal stops at the quay, a jump clears it, shots fly over it, bots never walk straight in', () => {
  const a = makeCityMap({ seed: 42, district: 'downtown', layout: 'canal' }), W = makeWorld(a), G = a.city.ground;
  const i = G.indexOf(GC.water + GC.water + GC.water), x = i % 40 + 1.5, zw = (i / 40 | 0) + 0.5;
  // stand on the quay north of the water and walk south into it
  let zq = zw; while (G[Math.floor(zq) * 40 + Math.floor(x)] === GC.water) zq -= 1;
  const b = { x, z: zq, y: 0, vx: 0, vz: 3 };
  for (let k = 0; k < 30; k++) { b.z += b.vz / 30; pushOut(W, b, 0.35); }
  assert.notEqual(G[Math.floor(b.z) * 40 + Math.floor(b.x)], GC.water, 'walked into the water');
  const air = { x, z: zw, y: 0.8, vx: 0, vz: 0 }; pushOut(W, air, 0.35); assert.equal(air.z, zw, 'a jump over the water is pushed back');
  let zs = zw; while (G[Math.floor(zs) * 40 + Math.floor(x)] === GC.water) zs += 1;   // the far quay
  assert.equal(rayLot(W, x, zq, x, zs + 0.5, 0.25), null, 'shots fly over water');
  assert.ok(wetLine(W, x, zq, x, zq + 6));
});

test('contracts pick a layout from their own seed: the same every time, a mix on the board, outdoor districts untouched', () => {
  for (const d of ['downtown', 'residential', 'industrial']) {
    const seen = new Set();
    for (let s = 5000; s < 5400; s++) { const l = layoutFor(d, s); assert.equal(l, layoutFor(d, s)); assert.ok(layoutsFor(d).includes(l)); seen.add(l); }
    assert.deepEqual([...seen].sort(), layoutsFor(d).sort(), `${d}: every layout turns up`);
  }
  for (const d of ['forest', 'desert', 'snow', 'moon']) assert.equal(layoutFor(d, 123), 'grid');
  const layouts = new Set();
  for (let played = 0; played < 8; played++) for (const c of contractsFor({ played, grades: { 'm01-drop-zone': 'B', 'm02-fuel-line': 'B', 'm03-hold-the-line': 'B' } }, CAMP, MAKERS)) {
    assert.equal(c.map.layout, layoutFor(c.map.district, c.map.seed));
    layouts.add(c.map.layout);
  }
  assert.ok(layouts.size >= 4, 'the board shows a mix: ' + [...layouts]);
});

test('story missions: several fly non-grid layouts that suit their district; every story map builds', () => {
  const non = MISSIONS.filter(m => m.map.layout && m.map.layout !== 'grid');
  assert.ok(non.length >= 5, 'story missions on new layouts: ' + non.map(m => m.id));
  for (const m of non) assert.ok(LAYOUTS[m.map.layout].fits[m.map.district], `${m.id}: ${m.map.layout} doesn't suit ${m.map.district}`);
  for (const m of MISSIONS) { const def = buildMissionDef(m); assert.ok(def.map.lots.length > 10, m.id); }
});

for (const layout of NEW) test(`every contract type plays on ${layout}: objectives on real buildings, convoy routes, not won by idling`, () => {
  let n = 0;
  for (const type of Object.keys(LAYOUTS[layout].fits)) {
    const d = { id: 'test', name: 'Testbury', type, held: 'both', tier: 2, x: 0, y: 0 };
    for (const tpl of CAMP.contracts) {
      const m = makeContract(makeRng(tpl.type.length * 31 + type.length), CAMP, MAKERS, d, tpl, 1, 3);
      m.map = { ...m.map, layout };
      const { S, def, step } = mission(m, { god: true });
      assert.equal(def.map.layout, layout);
      for (const o of def.objectives.filter(o => o.lots)) for (const id of o.lots) { const l = def.map.lots.find(q => q.id === id); assert.ok(!l.natural && !l.prop, `${tpl.type}: ${l.recipe} picked as a target`); }
      if (tpl.type === 'demolition') assert.ok(def.objectives[0].lots.length >= 2, 'targets to bring down');
      if (m.convoy) assert.ok(S.ops.route && Number.isFinite(flowDist(S.ops.route.flow, S.ops.route.entry.x, S.ops.route.entry.z)) && S.ops.route.entry !== S.ops.route.exit, `${tpl.type}: a convoy route`);
      for (const p of S.ops.plants || []) assert.ok(!blocked(S.world, p.x, p.z, 0), 'a mast in the water');
      if (S.ops.core) assert.ok(!blocked(S.world, S.ops.core.x, S.ops.core.z, 0), 'the core in the water');
      step(15);
      for (const e of S.enemies) if (!e.dead && !KINDS[e.kind]?.flying) assert.ok(!S.world.deep || !S.world.deep[Math.floor(e.z) * S.world.w + Math.floor(e.x)], `${tpl.type}: ${e.kind} in the water`);
      assert.notEqual(S.phase, 'won', `${tpl.type} won by idling`);
      n++;
    }
  }
  assert.ok(n >= CAMP.contracts.length, 'contracts tried ' + n);
});
