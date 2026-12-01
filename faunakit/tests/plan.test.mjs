// planFauna: a Biome Kit plan → a spawn list; pure, the same every time, inside the plan, water animals only by water.
// Small animals: same seed, no NaN, groups stay near home.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFauna, perchesFromTrees } from '../js/plan.js';
import { planBiome, planRegion } from '../../biomekit/js/plan.js';
import { critterMesh, critterSpec, CRITTERS } from '../js/critters.js';
import { createCritterSim } from '../js/critter-sim.js';

const groundAt = (x, z) => Math.sin(x * 0.05) * 1.5;

test('same plan + seed → the same spawns; another seed → others', () => {
  const p = planBiome('riparian', { size: 120, seed: 3, groundAt });
  const a = planFauna(p, { seed: 5, groundAt }), b = planFauna(p, { seed: 5, groundAt });
  assert.deepEqual(a, b);
  assert.ok(a.spawns.length > 3);
  assert.notDeepEqual(a.spawns, planFauna(p, { seed: 6, groundAt }).spawns);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), a, 'plain data');
});

test('every spawn sits inside the plan, on the ground, with a real kind', () => {
  for (const id of ['temperate_deciduous', 'sand_desert', 'beach', 'fey_glade', 'haunted_marsh', 'glacier', 'savanna']) {
    const p = planBiome(id, { size: 100, seed: 2, groundAt });
    for (const s of planFauna(p, { seed: 1, groundAt, density: 2 }).spawns) {
      assert.ok(Math.abs(s.x) <= 50 && Math.abs(s.z) <= 50, `${id}: ${s.kind} outside`);
      if (s.habitat !== 'under_water' && s.habitat !== 'water') assert.ok(Math.abs(s.y - groundAt(s.x, s.z)) < 0.05, `${id}: ${s.kind} not on the ground`);
      assert.ok(s.count >= 1 && s.radius > 0);
    }
  }
});

test('fish only where the biome has water; birds that perch get perches from its trees', () => {
  const dry = planFauna(planBiome('sand_desert', { size: 100, seed: 1 }), { seed: 1, density: 3 });
  assert.ok(!dry.spawns.some(s => s.kind === 'fish'));
  const wood = planBiome('temperate_deciduous', { size: 120, seed: 1 });
  const f = planFauna(wood, { seed: 2, density: 3 });
  const crows = f.spawns.filter(s => s.kind === 'crow');
  assert.ok(crows.length && crows.every(s => s.perches?.length), 'crows without perches');
  const crowns = perchesFromTrees(wood.trees, { seed: 2, max: 400 });
  for (const s of crows) for (const pp of s.perches) assert.ok(crowns.some(c => Math.abs(c.x - pp.x) < 0.02 && Math.abs(c.z - pp.z) < 0.02), 'a perch that is not a tree crown');
  for (const c of crowns.slice(0, 20)) { const t = wood.trees.find(t => Math.hypot(t.x - c.x, t.z - c.z) < t.h * 0.2); assert.ok(t && c.y > t.h * 0.7, 'perch not up in a crown'); }
});

test('night and day differ; a region plan spreads animals over its biomes', () => {
  const p = planBiome('meadow', { size: 140, seed: 2 });
  const day = new Set(planFauna(p, { seed: 3, time: 'day', density: 3 }).spawns.map(s => s.kind)), night = new Set(planFauna(p, { seed: 3, time: 'night', density: 3 }).spawns.map(s => s.kind));
  assert.ok(!night.has('butterfly') && !day.has('bat'));
  const r = planRegion({ biomeAt: (x) => (x < 0 ? 'meadow' : 'boreal_taiga'), bounds: [-80, -60, 80, 60], seed: 2 });
  const f = planFauna(r, { seed: 1, density: 2 });
  const biomes = new Set(f.spawns.map(s => s.biome));
  assert.ok(biomes.has('meadow') && biomes.has('boreal_taiga'));
});

test('small animals: same seed, no NaN, groups stay near home', () => {
  for (const k of Object.keys(CRITTERS)) {
    const a = critterMesh(critterSpec(k, { seed: 4 }), 'medium').arrays, b = critterMesh(critterSpec(k, { seed: 4 }), 'medium').arrays;
    assert.deepEqual(a.position, b.position, k);
    for (const v of a.position) assert.ok(Number.isFinite(v), k);
    const s = createCritterSim({ kind: k, count: 10, area: { x: 0, z: 0, r: 6 }, seed: 2, water: { y: 0 } });
    for (let i = 0; i < 1200; i++) s.step(1 / 30, null);
    for (const c of s.all) { assert.ok(c.p.every(Number.isFinite), k); assert.ok(Math.hypot(c.p[0], c.p[2]) < 6 * (k === 'sky_ray' ? 2 : 1.6), `${k} wandered off`); }
  }
});
