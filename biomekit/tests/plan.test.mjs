// Biome Kit — the planning half (pure: no three.js): the catalogue's references, the same seed giving the same plan,
// nothing floating on hilly ground, colliders, planRegion keeping roads and towns clear, and pickBiome covering the
// climate space. node --test biomekit/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { biomeList, getBiome, planBiome, pickBiome, rankBiomes, planRegion, groundBlend, fromAlias, propFootprint, SURFACES } from '../js/plan.js';
import { BIOMES, PROPS, TRUNKS } from '../js/data.js';
import { BIOMES as TK_BIOMES, SPECIES } from '../../treekit/js/species.js';
import { BIOMES as WORLDGEN } from '../../worldgen/js/biomes.js';
import { BIOMES as WORLDBUILD, THEMES } from '../../worldbuild/js/themes.js';

const hills = amp => (x, z) => amp * (3 * Math.sin(x * 0.035 + 1.3) * Math.cos(z * 0.028 - 0.4) + 1.4 * Math.sin(x * 0.085 + z * 0.06) + 0.45 * Math.sin(x * 0.21 - z * 0.17));
const ids = Object.keys(BIOMES.biomes);

test('the catalogue: many biomes, real and fantasy, every reference resolves', () => {
  const list = biomeList();
  assert.ok(list.length >= 40, `${list.length} biomes`);
  assert.ok(list.filter(b => b.kind === 'fantasy').length >= 12, 'at least 12 fantasy biomes');
  for (const tk of Object.keys(TK_BIOMES.biomes)) assert.ok(ids.some(id => BIOMES.biomes[id].trees === tk), `Tree Kit biome ${tk} is in the catalogue`);
  for (const [id, B] of Object.entries(BIOMES.biomes)) {
    assert.ok(B.label && !B.label.includes('_'), `${id}: a plain label`);
    assert.ok(B.about && B.sources, `${id}: about + sources`);
    assert.ok(['real', 'fantasy'].includes(B.kind), `${id}: kind`);
    if (typeof B.trees === 'string') assert.ok(TK_BIOMES.biomes[B.trees], `${id}: Tree Kit biome ${B.trees} exists`);
    else {
      for (const sp of [...Object.keys(B.trees.species), ...Object.keys(B.trees.shrubs || {})]) assert.ok(SPECIES[sp], `${id}: Tree Kit species ${sp} exists`);
      for (const g of Object.keys(B.trees.ground || {})) assert.ok(['fallen', 'stump', 'stump_broken', 'log', 'leaf_pile', 'litter'].includes(g), `${id}: ground deadwood ${g}`);
    }
    assert.ok(SURFACES.includes(B.ground.surface) && (!B.ground.second || SURFACES.includes(B.ground.second)), `${id}: surfaces`);
    assert.match(B.ground.color, /^#[0-9a-f]{6}$/i);
    for (const e of [...B.rocks, ...B.props]) {
      assert.ok(PROPS.kinds[e.kind], `${id}: prop ${e.kind} exists`);
      assert.ok(e.per > 0 && e.size[0] > 0 && e.size[1] >= e.size[0], `${id}: ${e.kind} numbers`);
    }
    for (const k of ['temperature', 'moisture', 'elevation']) { const [a, b] = B.climate[k]; assert.ok(a >= 0 && b <= 1 && a <= b, `${id}: climate ${k}`); }
    if (B.kind === 'fantasy') assert.ok(B.magic || B.aura, `${id}: a fantasy biome needs magic or aura to be picked`);
  }
});

test('every species the kit plants has a measured trunk (colliders = drawn trunks)', () => {
  const used = new Set();
  for (const id of ids) { const p = planBiome(id, { size: 100, seed: 2 }); for (const t of [...p.trees, ...p.deadwood]) used.add(t.id); }
  for (const sp of used) assert.ok(TRUNKS[sp] > 0, `trunks.json has ${sp}`);
});

test('other generators map onto the catalogue (one id per biome)', () => {
  for (const b of WORLDGEN) { assert.ok(b.key in BIOMES.aliases.worldgen, `World Forge ${b.key} is mapped`); const t = fromAlias('worldgen', b.key); if (t) assert.ok(BIOMES.biomes[t], `→ ${t}`); }
  for (const b of WORLDBUILD) { assert.ok(b in BIOMES.aliases.worldbuild, `World Build ${b} is mapped`); const t = fromAlias('worldbuild', b); if (t) assert.ok(BIOMES.biomes[t]); }
  for (const th of Object.keys(THEMES)) assert.ok(BIOMES.biomes[fromAlias('worldbuildThemes', th)], `World Build theme ${th}`);
  for (const [src, t] of Object.entries(BIOMES.aliases)) for (const v of Object.values(t)) if (v) assert.ok(BIOMES.biomes[v] || PROPS.kinds[v], `${src} → ${v}`);
});

test('same seed = same plan; another seed = another plan; no NaN', () => {
  for (const id of ['temperate_deciduous', 'badlands', 'mushroom_forest', 'meadow']) {
    const a = planBiome(id, { size: 120, seed: 7, groundAt: hills(1) }), b = planBiome(id, { size: 120, seed: 7, groundAt: hills(1) });
    assert.equal(JSON.stringify(a), JSON.stringify(b), `${id}: same seed, same plan`);
    assert.notEqual(JSON.stringify(a.rocks), JSON.stringify(planBiome(id, { size: 120, seed: 8, groundAt: hills(1) }).rocks), `${id}: another seed differs`);
    assert.ok(!/NaN|null|Infinity/.test(JSON.stringify([a.trees, a.rocks, a.props, a.colliders])), `${id}: numbers only`);
  }
});

test('nothing floats: every rock and prop sits at or below the ground all round its footprint, trees at their foot', () => {
  const RING = 24;
  let checked = 0;
  for (const id of ids) {
    const B = getBiome(id), g = hills(Math.max(1.5, B.relief || 1));
    const p = planBiome(id, { size: 110, seed: 5, groundAt: g });
    for (const it of [...p.rocks, ...p.props]) {
      const P = PROPS.kinds[it.kind], F = propFootprint(it.kind, it.look, it.size), R = F.reach * 0.9;
      const pts = [[it.x, it.z]];
      for (let i = 0; i < RING; i++) { const a = i / RING * Math.PI * 2; pts.push([it.x + Math.cos(a) * R, it.z + Math.sin(a) * R], [it.x + Math.cos(a) * R * 0.5, it.z + Math.sin(a) * R * 0.5]); }
      const [nx, ny, nz] = it.normal;
      for (const [x, z] of pts) {
        // the base plane under the thing: flat for upright things, tilted with the ground for slope / decal things
        const base = P.align === 'upright' ? it.y : it.y - (nx * (x - it.x) + nz * (z - it.z)) / ny;
        const tol = P.align === 'decal' ? 0.05 : 0.03;   // a flat patch on curving ground may stand a few cm proud at its rim
        assert.ok(base <= g(x, z) + tol, `${id} ${it.kind}: base ${base.toFixed(3)} above ground ${g(x, z).toFixed(3)} at its edge`);
      }
      assert.ok(it.y > g(it.x, it.z) - F.reach * 1.5 - 0.5, `${id} ${it.kind}: not buried out of sight`);
      checked++;
    }
    for (const t of p.trees) assert.ok(t.y <= g(t.x, t.z) + 1e-9, `${id}: tree ${t.id} foot on the ground`);
  }
  assert.ok(checked > 3000, `${checked} props checked`);
});

test('colliders: every solid prop has some, sized from its measured model; nothing solid stands in another', () => {
  for (const id of ['temperate_deciduous', 'badlands', 'ruin_desert', 'mushroom_forest', 'crystal_fields', 'petrified_forest']) {
    const p = planBiome(id, { size: 120, seed: 3, groundAt: hills(1) });
    const solid = [...p.rocks, ...p.props].filter(it => it.solid);
    assert.ok(solid.length > 0, `${id} has solid props`);
    for (const it of solid) {
      const F = propFootprint(it.kind, it.look, it.size);
      const mine = p.colliders.filter(c => c.kind === it.kind && Math.hypot(c.x - it.x, c.z - it.z) <= F.reach + 1e-6);
      assert.ok(mine.length >= F.cols.length, `${id} ${it.kind}: its colliders are in the plan`);
      for (const c of mine) assert.ok(c.r > 0 && Number.isFinite(c.x) && c.h > 0);
    }
    // two solid things never overlap by much (each keeps a ring round itself)
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i], b = solid[j], ra = propFootprint(a.kind, a.look, a.size).reach * 0.85, rb = propFootprint(b.kind, b.look, b.size).reach * 0.85;
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= (ra + rb) * 0.99, `${id}: ${a.kind} and ${b.kind} stand in each other`);
    }
    for (const t of p.trees) for (const it of solid) {
      const rt = TRUNKS[t.id] * t.h, F = propFootprint(it.kind, it.look, it.size);
      assert.ok(Math.hypot(t.x - it.x, t.z - it.z) >= rt + F.reach * 0.85 - 1e-6, `${id}: ${it.kind} in the trunk of a ${t.id}`);
    }
  }
});

test('planRegion keeps every tree, rock and prop off roads and towns (avoid), inside its bounds, and mixes biomes', () => {
  const road = x => 20 * Math.sin(x * 0.02);
  const avoid = (x, z) => Math.abs(z - road(x)) < 5 || Math.hypot(x - 40, z - road(40)) < 20;
  const biomeAt = (x, z) => (x < -40 ? 'temperate_deciduous' : x < 40 ? (z < 0 ? 'meadow' : 'moor') : 'boreal_taiga');
  const R = planRegion({ biomeAt, bounds: [-150, -150, 150, 150], seed: 4, groundAt: hills(1), avoid, blend: 10 });
  assert.equal(R.biomes.length, 4);
  let n = 0;
  for (const k of ['trees', 'shrubs', 'deadwood', 'rocks', 'props']) for (const it of R[k]) {
    assert.ok(!avoid(it.x, it.z), `${k} ${it.kind || it.id} on the road at ${it.x.toFixed(1)}, ${it.z.toFixed(1)}`);
    assert.ok(it.x >= -150 && it.x <= 150 && it.z >= -150 && it.z <= 150, 'inside the bounds');
    n++;
  }
  assert.ok(n > 1500, `${n} things planted`);
  // the borders mix: near x = -40 both biomes' trees stand on both sides
  const near = R.trees.filter(t => Math.abs(t.x + 40) < 6);
  assert.ok(near.some(t => t.b === 'temperate_deciduous' && t.x > -40) || near.some(t => t.b === 'meadow' && t.x < -40), 'a soft, mixed border');
  // the same map twice = the same plan
  assert.equal(JSON.stringify(planRegion({ biomeAt, bounds: [-150, -150, 150, 150], seed: 4, groundAt: hills(1), avoid })), JSON.stringify(R));
  // the ground blends at the border too
  const g = groundBlend(biomeAt, -40, 0, 10), w = g.weights.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(w - 1) < 1e-6 && g.color.every(c => c >= 0 && c <= 1));
});

test('pickBiome covers the climate space: always an answer; real only unless fantasy; coasts, rivers and volcanoes', () => {
  const real = new Set(), fantasy = new Set();
  for (let t = 0; t <= 1.0001; t += 0.1) for (let m = 0; m <= 1.0001; m += 0.1) for (let e = 0; e <= 1.0001; e += 0.1) {
    const id = pickBiome({ temperature: t, moisture: m, elevation: e });
    assert.ok(BIOMES.biomes[id], `an answer at ${t}, ${m}, ${e}`);
    assert.equal(BIOMES.biomes[id].kind, 'real', 'no fantasy unless asked');
    real.add(id);
    for (const [magic, aura] of [[0.9, 0], [0.6, -0.8], [0.2, 0.8], [0.5, 0.3]]) fantasy.add(pickBiome({ temperature: t, moisture: m, elevation: e, fantasy: 1, magic, aura }));
  }
  assert.ok(real.size >= 18, `${real.size} real biomes reachable: ${[...real].join(', ')}`);
  const fant = [...fantasy].filter(id => BIOMES.biomes[id].kind === 'fantasy');
  assert.ok(fant.length >= 12, `${fant.length} fantasy biomes reachable`);
  assert.equal(pickBiome({ temperature: 0.5, moisture: 0.5, elevation: 0.01, coast: true }), 'beach');
  assert.equal(pickBiome({ temperature: 0.9, moisture: 0.9, elevation: 0.01, coast: true }), 'mangrove_coast');
  assert.equal(pickBiome({ temperature: 0.5, moisture: 0.75, elevation: 0.1, river: true }), 'riparian');
  assert.equal(pickBiome({ temperature: 0.8, moisture: 0.2, elevation: 0.5, volcanic: true }), 'volcanic_ashlands');
  assert.equal(pickBiome({ temperature: 0.05, moisture: 0.5, elevation: 0.3 }), 'glacier');
  assert.equal(pickBiome({ temperature: 0.55, moisture: 0.7, elevation: 0.2 }), 'temperate_deciduous');
  assert.ok(rankBiomes({ temperature: 0.5, moisture: 0.5 }).length > 20);
});

test('the README promises what kit.js offers', () => {
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /^# Biome Kit/m);
  for (const s of ['**Status:**', '**Play:**', '**Next:**', '**Parked:**']) assert.ok(readme.includes(s), `README opens with ${s}`);
  for (const fn of ['biomeList', 'getBiome', 'makeProp', 'planBiome', 'buildBiome', 'pickBiome', 'planRegion']) assert.ok(readme.includes(fn), `README explains ${fn}`);
  const kit = fs.readFileSync(new URL('../js/kit.js', import.meta.url), 'utf8');
  for (const fn of ['biomeList', 'getBiome', 'makeProp', 'planBiome', 'buildBiome', 'pickBiome', 'planRegion']) assert.ok(new RegExp(`\\b${fn}\\b`).test(kit), `kit.js exports ${fn}`);
});

test('round 2: every biome has a grass field; landmarks (skulls, ruins, graves) stand near the middle', async () => {
  const { grassOf, grassAt } = await import('../js/plan.js');
  for (const id of ids) { const g = grassOf(id); assert.ok(g.density >= 0 && g.density <= 1 && g.dry >= 0 && g.dry <= 1 && g.height > 0.1, `${id}: grass numbers`); }
  assert.ok(grassOf('meadow').density > 0.9 && grassOf('glacier').density === 0 && grassOf('bone_fields').dry > 0.7);
  const half = grassAt(x => (x < 0 ? 'meadow' : 'glacier'), 0, 0, 8);
  assert.ok(half.density > 0.1 && half.density < 0.9, 'grass thins across a border');
  for (const id of ['bone_fields', 'ruin_desert', 'haunted_marsh']) {
    const p = planBiome(id, { size: 140, seed: 2 }), marks = BIOMES.biomes[id].props.filter(e => e.landmark).map(e => e.kind);
    const placed = p.props.filter(it => marks.includes(it.kind));
    assert.ok(placed.length > 0, `${id}: landmarks planted`);
    for (const it of placed) assert.ok(Math.abs(it.x) < 140 * 0.16 + 16 && Math.abs(it.z) < 140 * 0.16 + 16, `${id}: ${it.kind} near the middle`);
  }
});
