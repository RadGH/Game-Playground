// World Build — the pinned hand-made piece (Oathwild's map) inside a generated world (the 2.4 x 2 km brief, quick
// enough for every run): its ground and water are unchanged value for value apart from the gate roads, the generated
// terrain object answers exactly what Oathwild's own createTerrain answers inside it (drawn = walked, lessons rule 22),
// rivers and roads join it at both ends (rule 65), and every crossing has a bridge whose deck meets its banks (24, 22).
//
//   node --test worldbuild/tests/pinned.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPipeline } from '../js/pipeline.js';
import { createTerrain } from '../../prototypes/oathwild/js/world/terrain.js';
import { makeRng, segCross } from '../js/core.js';
import { normEdits } from '../../prototypes/oathwild/js/world/edits.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = p => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
let W = null, OT = null;
// Oathwild's own terrain, with the game's own edit layer (its ground strokes) as the game builds it
const world = async () => { if (!W) { W = await runPipeline(read('worldbuild/data/briefs/pinned-2k.json'), { read }); const ground = normEdits(read('prototypes/oathwild/data/edits.json')).ground; OT = createTerrain(read('prototypes/oathwild/data/map.json'), ground.length ? { ground } : {}); } return W; };

test('every check passes on the pinned 2.4 km brief', async () => {
  await world();
  assert.deepEqual(W.report.checks.filter(c => !c.pass).map(c => `${c.id}: ${c.problems.slice(0, 2).map(p => p.text).join('; ')}`), []);
});

test('the pinned piece is unchanged byte for byte in its kept area, apart from the gate roads', async () => {
  await world();
  const k = W.pin.keep, G = OT.grid, mb = OT.map.bounds;
  let compared = 0, changed = 0, waterChanged = 0;
  for (let z = k.minZ; z <= k.maxZ; z += 2) for (let x = k.minX; x <= k.maxX; x += 2) {
    const j = ((z - W.bounds.minZ) / 2) * W.nx + (x - W.bounds.minX) / 2;
    const pj = ((z - mb.minZ) / 2) * G.nx + (x - mb.minX) / 2;
    if (W.gateCells.has(j)) continue;
    compared++;
    if (!Object.is(W.H[j], G.heights[pj])) changed++;
    if (!(Object.is(W.water[j], G.water[pj]) || (Number.isNaN(W.water[j]) && Number.isNaN(G.water[pj])))) waterChanged++;
  }
  assert.ok(compared > 190000, `compared ${compared}`);
  assert.equal(changed, 0, 'ground points changed');
  assert.equal(waterChanged, 0, 'water points changed');
});

test('the only changed points inside the piece lie under its gate roads', async () => {
  await world();
  const gates = W.roads.filter(r => r.gate);
  assert.equal(gates.length, W.pin.gates.length);
  for (const j of W.gateCells) {
    const x = W.bounds.minX + (j % W.nx) * 2, z = W.bounds.minZ + Math.floor(j / W.nx) * 2;
    const near = gates.some(r => r.pts.some(p => Math.hypot(p.x - x, p.z - z) <= r.width / 2 + 6));
    assert.ok(near, `changed point ${x}, ${z} is not under a gate road`);
  }
});

test('gate roads start exactly at the end of the pinned road they leave from (a link needs both ends)', async () => {
  await world();
  for (const gt of W.pin.gates) {
    const r = W.roads.find(x => x.gate === gt.id), pinned = OT.roads.find(x => x.id === gt.road);
    const end = gt.end === 'start' ? pinned.pts[0] : pinned.pts[pinned.pts.length - 1];
    assert.ok(Math.hypot(r.pts[0].x - end.x, r.pts[0].z - end.z) < 0.01, `${gt.id} starts on ${gt.road}`);
    assert.ok(Math.abs(r.pts[0].y - end.y) < 0.02, `${gt.id} meets ${gt.road} flush`);
  }
});

test('rivers join the pinned rivers at its edge, falling into them / out of them', async () => {
  await world();
  for (const r of W.rivers.filter(x => x.joins)) {
    const jn = W.pin.joins.find(j => j.river === r.joins.pin && j.end === r.joins.end);
    const end = r.joins.end === 'in' ? r.pts[r.pts.length - 1] : r.pts[0];
    assert.ok(Math.hypot(end.x - jn.at[0], end.z - jn.at[1]) < 0.5, `${r.id} meets ${jn.river} at the edge`);
    if (r.joins.end === 'in') assert.ok(end.y >= jn.surface - 0.01, `${r.id} arrives at or above the pinned surface`);
    else assert.ok(r.pts[0].y <= jn.surface + 0.01, `${r.id} leaves at or below the pinned surface`);
    for (let q = 1; q < r.pts.length; q++) assert.ok(r.pts[q].y <= r.pts[q - 1].y + 1e-9, `${r.id} only falls`);
  }
});

test('inside the piece the generated terrain answers exactly what Oathwild answers (3000 random spots)', async () => {
  await world();
  const T = W.T, rng = makeRng(5), k = W.pin.keep;
  let biomeSame = 0;
  for (let n = 0; n < 3000; n++) {
    const x = k.minX + rng() * (k.maxX - k.minX), z = k.minZ + rng() * (k.maxZ - k.minZ);
    // stay off the gate roads (the only re-graded ground)
    if (W.roads.some(r => r.gate && r.pts.some(p => Math.hypot(p.x - x, p.z - z) < r.width / 2 + 8))) continue;
    assert.equal(T.heightAt(x, z), OT.heightAt(x, z), `height at ${x}, ${z}`);
    const a = T.waterAt(x, z), b = OT.waterAt(x, z);
    assert.equal(!!a, !!b, `water at ${x}, ${z}`);
    if (a) { assert.equal(a.surface, b.surface); assert.equal(a.depth, b.depth); }
    assert.equal(T.walkable(x, z), OT.walkable(x, z), `walkable at ${x}, ${z}`);
    assert.deepEqual(T.walkHeightAt(x, z).y, OT.walkHeightAt(x, z).y, `walk height at ${x}, ${z}`);
    assert.equal(T.regionAt(x, z), OT.regionAt(x, z));
    assert.deepEqual(T.levelBandAt(x, z), OT.levelBandAt(x, z));
    assert.equal(T.forestAt(x, z), OT.forestAt(x, z));
    if (T.biomeAt(x, z) === OT.biomeAt(x, z)) biomeSame++;
  }
  assert.ok(biomeSame > 2500, `biomes agree at ${biomeSame} spots (the 4 m biome grid vs Oathwild's live answer)`);
});

test('every road line that meets a river line has a bridge or ford there, and every deck meets its banks', async () => {
  await world();
  const rivers = W.allRivers;
  let crossings = 0;
  for (const r of W.roads.filter(x => x.generated)) for (const rv of rivers) for (let a = 0; a < r.pts.length - 1; a++) for (let b = 0; b < rv.pts.length - 1; b++) {
    const c = segCross(r.pts[a], r.pts[a + 1], rv.pts[b], rv.pts[b + 1]);
    if (!c) continue;
    crossings++;
    const ok = W.bridges.some(br => br.road === r.id && Math.hypot(br.at[0] - c.x, br.at[1] - c.z) < rv.width + 10 + br.reach);
    assert.ok(ok, `${r.id} over ${rv.id} at ${c.x.toFixed(0)}, ${c.z.toFixed(0)}`);
  }
  assert.ok(crossings > 0, 'the brief has crossings to test');
  for (const b of W.bridges.filter(x => x.generated && x.kind === 'bridge')) {
    // walk the deck along its middle: you stand on the deck (or on the road where it is higher), never in the water
    const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1];
    for (let t = 0.05; t <= 0.95; t += 0.05) {
      const w = W.T.walkHeightAt(b.a[0] + dx * t, b.a[1] + dz * t);
      assert.ok(w.on === 'deck' || w.on === 'ground', `${b.id} at ${t.toFixed(2)}: ${w.on}`);
      assert.ok(w.y >= b.deck - 0.01, `${b.id}: walked below the deck`);
    }
    assert.ok(b.deck >= Math.max(W.T.heightAt(...b.a), W.T.heightAt(...b.b)) - 0.25, `${b.id}: deck below a bank`);
  }
});
