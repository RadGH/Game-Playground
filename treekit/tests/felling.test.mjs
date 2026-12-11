// Tree Kit — felling (V2, 2026-12-10): the world-edits list, the chop / vehicle rules, the hinge fall.
//   node --test treekit/tests/felling.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { createTreeEdits, treeId, parseTreeId, piecesOf, tilesOf } = await import('../js/edits.js');
const F = await import('../js/fell.js');
const { buildStoryTree } = await import('../js/build.js');
const { STATES, DEADWOOD } = await import('../js/states.js');

// a packed tile the way Realm Kit's workers send it: [x, y, z, height, turn, kind] per tree
function tile(list) { const a = new Float32Array(list.length * 6); list.forEach((t, i) => a.set([t.x, t.y ?? 0, t.z, t.h, t.turn ?? 0, t.k], i * 6)); return a; }
const KINDS = ['oak', 'pine', 'birch'];
const forest = [
  { x: 1000.13, z: 2000.47, h: 21, k: 0 }, { x: 1012.5, z: 2003.2, h: 25, k: 1 }, { x: 1020.9, z: 1995.04, h: 6, k: 2 },
  { x: 1031.3, z: 2010.8, h: 19, k: 0 },
];

test('tree ids are stable: species + position, the same from any tile, round-trip', () => {
  const id = treeId(1000.13, 2000.47, 'oak');
  assert.equal(id, 'oak@10001_20005');
  assert.deepEqual(parseTreeId(id), { species: 'oak', x: 1000.1, z: 2000.5 });
  // the same tree planted again (another tile load, another worker, float32 positions) has the same id
  const a = tile(forest);
  assert.equal(treeId(a[0], a[2], 'oak'), id);
  // species with underscores and negative positions
  const id2 = treeId(-5.04, 7.96, 'silver_birch');
  assert.deepEqual(parseTreeId(id2), { species: 'silver_birch', x: -5, z: 8 });
});

test('edits match within 0.5 m and the same species only', () => {
  const e = createTreeEdits();
  e.set({ id: treeId(1000.13, 2000.47, 'oak'), h: 21, state: 'stump', fall: 1, lie: 'felled' });
  assert.ok(e.match(1000.13, 2000.47, 'oak'), 'exact');
  assert.ok(e.match(1000.4, 2000.2, 'oak'), 'a small planting change (0.4 m) still finds it');
  assert.equal(e.match(1000.8, 2000.9, 'oak'), null, '0.8 m away: another tree');
  assert.equal(e.match(1000.13, 2000.47, 'pine'), null, 'a pine at the same spot is not the felled oak');
  assert.equal(e.near(1000, 2000, 5).length, 1);
  assert.equal(e.near(1100, 2000, 5).length, 0);
});

test('edits filter every source: near, far and colliders all read the same cut list; a refetched tile stays cut', () => {
  const e = createTreeEdits();
  const a = tile(forest), sp = i => KINDS[a[i * 6 + 5]];
  e.set({ id: treeId(a[6], a[8], 'pine'), h: 25, state: 'stump', fall: 0.4, lie: 'log' });
  const cut = e.cutPacked(a, sp);
  assert.deepEqual([...cut], [0, 1, 0, 0]);
  // the three Realm Kit sources (trees3d.js fillNear / fillFar / colliders) each skip cut[i] — modelled here
  const near = [], far = [], coll = [];
  for (let i = 0; i < 4; i++) { if (cut[i]) continue; near.push(i); far.push(i); coll.push(i); }
  assert.ok(!near.includes(1) && !far.includes(1) && !coll.includes(1), 'the felled pine is gone at every distance');
  // the worker plants the tile again in another order (tile forgotten and fetched again): still cut
  const again = tile([forest[3], forest[1], forest[0], forest[2]]);
  assert.deepEqual([...e.cutPacked(again, i => KINDS[again[i * 6 + 5]])], [0, 1, 0, 0]);
  // a game's own list (makeForest-style) through filterList: the stump and the lying log replace the tree
  const list = forest.map(t => ({ id: KINDS[t.k], x: t.x, z: t.z, h: t.h }));
  const { standing, extras } = e.filterList(list);
  assert.equal(standing.length, 3);
  assert.deepEqual(extras.map(p => p.state).sort(), ['log', 'stump']);
  assert.ok(extras.every(p => p.id === 'pine' && p.h === 25), 'the stump is the pine\'s, at its size');
  // the change event names the tiles it touches (the stump's tile and those under the lying trunk)
  const tiles = tilesOf(e.list()[0], 128);
  assert.ok(tiles.includes(Math.floor(a[6] / 128) + ':' + Math.floor(a[8] / 128)));
});

test('edits save and load: toJSON is compact, JSON-safe and round-trips exactly', () => {
  const e = createTreeEdits(), seen = [];
  e.on(ev => seen.push(ev.type));
  e.set({ id: treeId(10, 20, 'oak'), h: 21.37, state: 'stump', fall: 1.2345678, lie: 'felled', cause: 'chop', t: 5 });
  e.set({ id: treeId(-30.2, 44.1, 'birch'), h: 6, state: 'stump_broken', fall: -2, lie: 'none', cause: 'vehicle', t: 6 });
  e.set({ id: treeId(1, 1, 'shrub'), h: 1.5, state: 'gone', lie: 'none', cause: 'vehicle' });
  const text = JSON.stringify(e.toJSON());
  const back = createTreeEdits(JSON.parse(text));
  assert.equal(back.size, 3);
  for (const r of e.list()) {
    const b = back.get(r.id);
    assert.ok(b, r.id);
    for (const k of ['sp', 'x', 'z', 'state', 'lie', 'cause', 't']) assert.equal(b[k], r[k], `${r.id} ${k}`);
    assert.ok(Math.abs(b.fall - r.fall) < 1e-3 && Math.abs(b.h - r.h) < 0.01);
  }
  assert.equal(JSON.stringify(back.toJSON()), text, 'save → load → save is the same bytes');
  assert.deepEqual(seen, ['set', 'set', 'set']);
  // merge (another player's fells) fires one load event
  const other = createTreeEdits(); let loads = 0; other.on(ev => { if (ev.type === 'load') loads++; });
  other.merge(e.toJSON()); assert.equal(other.size, 3); assert.equal(loads, 1);
  assert.throws(() => createTreeEdits({ format: 'other/9', trees: [] }));
});

test('pieces: a stump of the same species and size, the felled trunk along the fall', () => {
  const rec = createTreeEdits().set({ id: treeId(5, 5, 'oak'), h: 20, state: 'stump', fall: 0.7, lie: 'felled' });
  const [stump, lying] = piecesOf(rec);
  assert.equal(stump.state, 'stump'); assert.equal(stump.id, 'oak'); assert.equal(stump.h, 20);
  assert.equal(lying.state, 'felled'); assert.ok(Math.abs(lying.rot - (0.7 - Math.PI / 2)) < 1e-9);
  // Tree Kit builds the felled trunk lying along +x (lie = π/2 in atan2(dx, dz)), so rot = fall − lie points it at the fall
  const t = buildStoryTree('oak', { seed: 1, lod: 1, state: 'felled' });
  assert.ok(Math.abs(t.lie - Math.PI / 2) < 1e-9);
  assert.ok(STATES.includes('felled') && DEADWOOD.includes('felled'));
  assert.ok(t.tris.bark > 50 && !t.foliage && !t.tufts, 'bark only');
  // the cut height of a living tree (where its falling copy is clipped) and the stump's own top agree
  const live = buildStoryTree('oak', { seed: 1, lod: 1 }), stumpT = buildStoryTree('oak', { seed: 1, lod: 1, state: 'stump' });
  assert.ok(live.cut.cut > 0 && live.cut.broken > live.cut.cut);
  const top = (stumpT.bark.computeBoundingBox(), stumpT.bark.boundingBox);
  assert.ok(Math.abs(top.max.y - live.cut.cut) < live.cut.cut * 0.6, `stump top ${top.max.y.toFixed(2)} ≈ cut ${live.cut.cut.toFixed(2)}`);
});

test('hit points by trunk size and hardness; the vehicle threshold grows with d³', () => {
  assert.ok(F.trunkDiameter('oak', 21) > F.trunkDiameter('oak', 10));
  assert.ok(Math.abs(F.breakEnergy('pine', 20) / F.breakEnergy('pine', 10) - 8) < 1e-6, 'twice the height (twice the trunk) = 8× the energy');
  assert.ok(F.treeHp('oak', 20) > F.treeHp('pine', 20), 'hard oak takes more swings than pine');
  assert.ok(F.treeHp('oak', 20) / F.treeHp('oak', 10) > 3.5, 'hit points ∝ d²');
  assert.equal(F.treeHp('oak', 6, 'sapling'), 1, 'a sapling: one swing');
  assert.ok(F.treeHp('elder_oak', 45) <= F.WOOD.maxHp);
  const jeep = 1250, kmh = v => v / 3.6;
  const e = createTreeEdits();
  const trees = { s: { id: treeId(0, 0, 'oak'), species: 'oak', x: 0, z: 0, h: 6, state: 'sapling' }, y: { id: treeId(10, 0, 'pine'), species: 'pine', x: 10, z: 0, h: 14 }, g: { id: treeId(20, 0, 'oak'), species: 'oak', x: 20, z: 0, h: 21 } };
  const felling = F.createFelling({ edits: e, find: id => Object.values(trees).find(t => t.id === id) || null });
  // a sapling snaps at walking pace; a young pine at town speed; a grown oak stops the jeep at 100 km/h
  assert.equal(felling.impact(trees.s.id, { mass: jeep, speed: kmh(15), dir: [1, 0] }).broken, true);
  const slow = felling.impact(trees.y.id, { mass: jeep, speed: kmh(15), dir: [1, 0] });
  assert.equal(slow.broken, false); assert.equal(slow.energyLeft, 0);
  const fast = felling.impact(trees.y.id, { mass: jeep, speed: kmh(50), dir: [1, 0] });
  assert.equal(fast.broken, true);
  assert.ok(Math.abs(fast.energyLeft - (fast.energy - fast.needed)) < 1e-6, 'the car keeps what the break did not take');
  assert.ok(Math.abs(fast.fallDir - Math.PI / 2) < 0.2, 'it falls the way the car was going (+x)');
  assert.equal(felling.impact(trees.g.id, { mass: jeep, speed: kmh(100), dir: [1, 0] }).broken, false, 'a grown oak stops it');
  const rec = e.get(trees.y.id);
  assert.equal(rec.state, 'stump_broken'); assert.equal(rec.cause, 'vehicle'); assert.equal(rec.lie, 'felled');
  assert.equal(e.get(trees.s.id).lie, 'none', 'a flattened sapling leaves nothing lying');
  assert.equal(felling.impact(trees.y.id, { mass: jeep, speed: 30, dir: [1, 0] }).broken, false, 'gone trees are not hit twice');
});

test('chopping: hits by size, the notch decides the fall, one-sided cutting falls away from you', () => {
  const e = createTreeEdits();
  const mk = (x, sp = 'birch', h = 18) => ({ id: treeId(x, 0, sp), species: sp, x, z: 0, h });
  const T = [mk(0), mk(30), mk(60, 'oak', 6)];
  T[2].state = 'sapling';
  const hits = [];
  const fells = [];
  const felling = F.createFelling({ edits: e, find: id => T.find(t => t.id === id) || null, onHit: h => hits.push(h), onFell: f => fells.push(f) });
  const max = F.treeHp('birch', 18);
  // notch from the east (+x), back cut from the west: it falls east, toward the notch
  let r, n = 0;
  do { r = felling.chop(T[0].id, { from: [n < Math.ceil(max / 2) ? 2 : -2, 0] }); n++; } while (!r.felled && n < 100);
  assert.ok(r.felled); assert.equal(r.hits, Math.ceil(max)); assert.equal(n, Math.ceil(max));
  assert.ok(Math.abs(r.fallDir - Math.PI / 2) < 0.15, `falls toward the notch (east): ${r.fallDir.toFixed(2)}`);
  assert.equal(hits.length, n); assert.ok(hits.some(h => h.creak), 'a creak before it goes');
  assert.equal(fells.length, 1); assert.equal(fells[0].cause, 'chop');
  assert.equal(e.get(T[0].id).state, 'stump');
  assert.equal(felling.chop(T[0].id).why, 'Already felled');
  // every hit from the south: no back cut — it falls north, away from the cutter
  do { r = felling.chop(T[1].id, { from: [30, -2] }); } while (!r.felled);
  assert.ok(Math.abs(r.fallDir) < 0.15, `away from the cutter (north): ${r.fallDir.toFixed(2)}`);
  // a stronger swing (better axe) takes fewer hits; a sapling goes in one
  assert.equal(felling.chop(T[2].id, { from: [61, 0] }).felled, true);
  // chop progress is kept (a save)
  const e2 = createTreeEdits(), t2 = mk(90, 'oak', 21);
  const f2 = F.createFelling({ edits: e2, find: id => (id === t2.id ? t2 : null) });
  f2.chop(t2.id, { power: 3, from: [92, 0] });
  const f3 = F.createFelling({ edits: e2, find: id => (id === t2.id ? t2 : null) });
  f3.load(JSON.parse(JSON.stringify(f2.toJSON())));
  assert.equal(f3.damage(t2.id).hp, F.treeHp('oak', 21) - 3);
});

test('the fall: a hinged pole, slow then fast, lands on the ground and settles', () => {
  const t20 = F.fallTime(20), t6 = F.fallTime(6);
  assert.ok(t20 > 3.5 && t20 < 7, `a 20 m tree takes ~4–6 s (${t20.toFixed(2)})`);
  assert.ok(t6 < t20 * 0.7, 'a short one falls faster');
  assert.ok(F.fallTime(20, Math.PI / 2, 0.6) < t20 * 0.5, 'a car\'s push starts it fast');
  const flat = () => 100;
  const rest = F.restAngle(flat, 0, 100.5, 0, 1, 0, 20, 0.3);
  assert.ok(Math.abs(rest - Math.PI / 2) < 0.1, `on flat ground it lies flat (${rest.toFixed(2)})`);
  const uphill = (x) => 100 + x * 0.5;            // rises 1 in 2 the way it falls
  assert.ok(F.restAngle(uphill, 0, 100.5, 0, 1, 0, 20, 0.3) < rest - 0.3, 'uphill it lands sooner');
  const st = F.fallState({ L: 20, rest });
  let hit = 0, t = 0;
  while (!st.settled && t < 20) { const ev = F.fallStep(st, 1 / 60); if (ev === 'hit') hit++; t += 1 / 60; }
  assert.equal(hit, 1); assert.ok(st.settled && st.bounces >= 1, 'bounces, then settles');
  assert.ok(Math.abs(st.th - rest) < 1e-9);
  assert.ok(F.leafColours('oak').length >= 2 && F.leafColours('oak')[0].every(v => v >= 0 && v <= 1));
  assert.notDeepEqual(F.leafColours('maple', 'autumn'), F.leafColours('maple', 'summer'), 'autumn leaves shed in autumn colours');
});
