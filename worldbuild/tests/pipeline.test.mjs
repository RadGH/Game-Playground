// World Build — the pipeline on the small brief: same seed + brief = same world (in one process and across two),
// every check passes on several seeds, every check FAILS when its rule is broken (lessons rule 32: a rule nobody can
// break is not tested), the edits layer survives a re-run, the files round-trip, and each stage stays within its time.
//
//   node --test worldbuild/tests/pipeline.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { runPipeline, STAGES } from '../js/pipeline.js';
import { checkWorld } from '../js/checks.js';
import { toMapJson, toTownsJson, writeTile, readTile, tileList } from '../js/export.js';
import { treesInTile } from '../js/detail.js';
import { normaliseBrief } from '../js/brief.js';
import { fingerprint } from '../js/core.js';
import { bakedTerrain } from '../js/terrain-api.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = p => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
const BRIEF = read('worldbuild/data/briefs/valley-small.json');
const worlds = new Map();
const world = async (seed = BRIEF.seed, edits = null) => {
  const k = `${seed}|${edits ? JSON.stringify(edits) : ''}`;
  if (!worlds.has(k)) worlds.set(k, await runPipeline(BRIEF, { read, seed, edits }));
  return worlds.get(k);
};

test('same seed + same brief = the same world, byte for byte (twice in one process)', async () => {
  const a = await runPipeline(BRIEF, { read });
  const b = await world();
  assert.equal(a.fingerprint, b.fingerprint, 'heights + water');
  assert.equal(fingerprint(a.T.biomeGrid.ids), fingerprint(b.T.biomeGrid.ids), 'biomes');
  assert.equal(JSON.stringify(toMapJson(a)), JSON.stringify(toMapJson(b)), 'map.json');
  assert.equal(JSON.stringify(toTownsJson(a)), JSON.stringify(toTownsJson(b)), 'towns.json');
  assert.deepEqual(a.numbers, b.numbers);
  assert.deepEqual(treesInTile(a, a.T, 0, 0).trees, treesInTile(b, b.T, 0, 0).trees, 'trees of a tile');
});

test('same seed + same brief = the same world in a separate Node process', async () => {
  const here = await world();
  // file:// URL + JSON-quoted root: a Windows path (D:\…) is neither an import specifier nor safe inside quotes
  const script = `import { readFileSync } from 'node:fs'; import { runPipeline } from '${pathToFileURL(resolve(ROOT, 'worldbuild/js/pipeline.js')).href}';
    const read = p => JSON.parse(readFileSync(${JSON.stringify(ROOT + '/')} + p, 'utf8'));
    const W = await runPipeline(read('worldbuild/data/briefs/valley-small.json'), { read });
    console.log(W.fingerprint);`;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' }).trim();
  assert.equal(out, here.fingerprint);
});

test('a different seed gives a different world', async () => {
  const a = await world(), b = await world(3);
  assert.notEqual(a.fingerprint, b.fingerprint);
});

for (const seed of [7, 3, 9]) {
  test(`every check passes on the small brief, seed ${seed}`, async () => {
    const W = await world(seed);
    const failed = W.report.checks.filter(c => !c.pass).map(c => `${c.id}: ${c.problems.slice(0, 3).map(p => p.text).join('; ')}`);
    assert.deepEqual(failed, []);
    assert.ok(W.report.checks.length >= 10, 'all the rules ran (the pinned rule only runs when something is pinned)');
  });
}

test('every stage reports its time, and the small world builds within its budget', async () => {
  const W = await world();
  assert.deepEqual(W.stages.map(s => s.id), STAGES.map(s => s.id));
  for (const s of W.stages) assert.ok(Number.isFinite(s.ms) && s.ms >= 0, s.id);
  // generous (the suite runs other files at the same time; lessons: timing tests best of three)
  const total = W.stages.reduce((n, s) => n + s.ms, 0);
  assert.ok(total < 30000, `small world took ${total} ms`);
});

// ---------------------------------------------------------------- every check bites when its rule is broken
const breakAndCheck = async (mutate, id) => {
  const W = await runPipeline(BRIEF, { read, seed: 7 });
  mutate(W);
  W._tiles = null;
  const R = checkWorld(W, W.T, W.detail);
  const c = R.checks.find(x => x.id === id);
  assert.ok(c, `check ${id} exists`);
  assert.equal(c.pass, false, `${id} should fail once its rule is broken`);
  return c;
};
test('checks fail when broken: a bridge removed', async () => {
  await breakAndCheck(W => { const b = W.bridges.find(x => x.generated && x.kind === 'bridge'); W.bridges.splice(W.bridges.indexOf(b), 1); W.T = rebuildT(W); }, 'bridges');
});
test('checks fail when broken: a road climbing too steeply', async () => {
  await breakAndCheck(W => { const r = W.roads.find(x => x.generated && !x.maxGrade && x.pts.length > 20); r.pts[10].y += 5; }, 'grades');
});
test('checks fail when broken: a river running uphill', async () => {
  await breakAndCheck(W => { const r = W.rivers[0]; r.pts[r.pts.length - 2].y = r.pts[0].y + 5; }, 'rivers');
});
test('checks fail when broken: a road end left in the open', async () => {
  await breakAndCheck(W => { const r = W.roads.find(x => x.generated && !x.town); const e = r.pts[r.pts.length - 1]; r.pts.push({ ...e, x: W.bounds.minX + 70, z: W.bounds.minZ + 70, s: e.s + 2000 }); }, 'links');
});
test('checks fail when broken: a town with no houses', async () => {
  await breakAndCheck(W => { const id = Object.keys(W.townDefs)[0]; W.townPlan.houses = W.townPlan.houses.filter(h => h.town !== id); }, 'towns');
});
test('checks fail when broken: a level cliff along a road', async () => {
  await breakAndCheck(W => { const M = W.macro; for (let j = 0; j < M.level.length; j += 2) M.level[j] = 60; }, 'levels');
});
test('checks fail when broken: a place out of reach', async () => {
  await breakAndCheck(W => { const p = W.places[W.placeOrder.find(id => W.places[id].kind === 'camp')]; p.at = [W.bounds.maxX - 5, W.bounds.maxZ - 5]; }, 'reach');
});
test('checks fail when broken: something standing on a road', async () => {
  await breakAndCheck(W => { const r = W.roads.find(x => x.generated && x.pts.length > 30); const p = r.pts[15]; W.setPieces.push({ place: W.placeOrder[0], kind: 'camp', type: 'x', parts: [{ shape: 'stone', at: [p.x, p.z], y: p.y, size: [2, 2, 2], facing: 0 }] }); }, 'clear');
});
test('checks fail when broken: a wish the brief made that found no place', async () => {
  await breakAndCheck(W => { W.unplaced = [{ region: 'ridge', regionName: 'the Ridge', kind: 'camp', type: 'camp', name: null }]; }, 'brief');
});
test('checks fail when broken: small trees', async () => {
  await breakAndCheck(W => { W.detail = { ...W.detail, medianH: 6 }; }, 'trees');
});

// ---------------------------------------------------------------- the edits layer (stage 8) survives a re-run
test('hand fixes (the editor\'s own edits.json format): a removed tree stays gone, an added tree stays, a stroke raises the ground, leftovers are listed', async () => {
  const base = await world();
  const t = treesInTile(base, base.T, 0, 0).trees.find(x => !x.town) || treesInTile(base, base.T, -1, 0).trees[0];
  assert.ok(t, 'a generated tree to remove');
  assert.match(t.id, /^t-?\d+_-?\d+$/, 'tree ids are the editor\'s spot ids');
  const tx = Math.floor(t.x / 256), tz = Math.floor(t.z / 256);
  const spot = [t.x + 3, t.z + 3];
  const edits = {
    version: 1,
    trees: { remove: [t.id, 't9999990_9999990'], add: [{ id: 'a1', art: 'oak-a', at: [t.x + 0.5, t.z + 9], scale: 1, rot: 0 }], areas: [] },
    ground: [{ id: 'g1', kind: 'raise', at: spot, r: 8, amount: 2 }],
    moves: { 'places:nowhere_place': { at: [0, 0] } },
    notes: [{ id: 'n1', at: [0, 0], text: 'more trees here' }],
  };
  const W = await runPipeline(BRIEF, { read, edits });
  const tile = treesInTile(W, W.T, tx, tz).trees;
  assert.ok(!tile.some(x => x.id === t.id), 'removed tree is gone');
  assert.ok(tile.some(x => x.id === 'a1'), 'added tree is there');
  assert.ok(W.T.heightAt(...spot) > base.T.heightAt(...spot) + 1, 'the stroke raised the ground');
  const left = W.report.leftovers.map(l => l.text).join(' | ');
  assert.match(left, /t9999990_9999990/, 'a removal that matches nothing is listed');
  assert.match(left, /nowhere_place/, 'an unknown place is listed');
  assert.ok(!/t-?\d+_-?\d+: no tree/.test(left.replace('t9999990_9999990', '')), 'the real removal is not listed as left over');
  assert.equal(W.report.edits.notes, 1, 'notes are carried');
  const again = await runPipeline(BRIEF, { read, edits });
  assert.equal(again.fingerprint, W.fingerprint, 'same edits + same seed = same world');
});

// ---------------------------------------------------------------- files
test('a tile file reads back exactly, and map.json carries every field Oathwild reads', async () => {
  const W = await world();
  const [tx, tz] = tileList(W).find(([x, z]) => x === 0 && z === 0) || tileList(W)[0];
  const t = readTile(writeTile(W, tx, tz));
  assert.equal(t.n, 129);
  const j = Math.round((tz * 256 - W.bounds.minZ) / 2) * W.nx + Math.round((tx * 256 - W.bounds.minX) / 2);
  assert.equal(t.height[0], W.H[j], 'first vertex is the world vertex, unchanged');
  const map = toMapJson(W);
  for (const k of ['bounds', 'grid', 'limits', 'frame', 'regions', 'border', 'hills', 'ridges', 'rivers', 'roads', 'crossings', 'places', 'areas', 'forests', 'fields', 'marshes', 'spawn', 'seed', 'baked']) assert.ok(k in map, k);
  for (const r of map.roads) assert.ok(r.points.length >= 2 && r.width > 0 && r.class, r.id);
  for (const c of map.crossings) assert.ok(map.roads.some(r => r.id === c.road), `crossing ${c.id} names a road`);
  for (const [id, p] of Object.entries(map.places)) assert.ok(p.kind && p.at && p.name, id);
  assert.equal(new Set(map.roads.map(r => r.id)).size, map.roads.length, 'road ids are unique');
});

test('a brief that cannot work says what is wrong', () => {
  assert.throws(() => normaliseBrief({ ...BRIEF, regions: [{ ...BRIEF.regions[0], theme: 'lava-land' }] }), /theme "lava-land"/);
  assert.throws(() => normaliseBrief({ ...BRIEF, size: { bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 10 } } }), /grid/);
  assert.throws(() => normaliseBrief({ ...BRIEF, rivers: [{ id: 'x', from: [0, 0], to: 'lake:nope' }] }), /no lake "nope"/);
});

// a removed bridge must also leave the terrain object without it: rebuild it from the world
function rebuildT(W) { const T = bakedTerrain(W); T.biomeGrid.ids = W.T.biomeGrid.ids; return T; }
