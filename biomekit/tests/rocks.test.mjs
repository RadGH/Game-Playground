// K8 (2026-12-04): rock sets and river styles. Every biome has its family of rocks (generic shapes + its own), the
// damp ones are mossy, every painted stone exists; every river style has water numbers a water kit can read, a painted
// bank, decorations that exist, and its bank plan sits on the ground (lily pads on the water), same seed = same plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BIOMES, PROPS, ROCKS, RIVERS } from '../js/data.js';
import { planBiome, rockSetOf, rockFor, stoneable } from '../js/plan.js';
import { riverStyles, riverStyleOf, riverWater, planRiverBank, carveRiver } from '../js/rivers.js';
import { SPECIES } from '../../treekit/js/species.js';

const TEX = JSON.parse(fs.readFileSync(new URL('../textures/index.json', import.meta.url), 'utf8'));
const texOk = id => TEX[id] && fs.existsSync(new URL(`../textures/${id}.webp`, import.meta.url));
const SHAPES = ['pebbles', 'stone', 'boulder', 'mossy', 'slab', 'outcrop', 'cluster', 'split'];
const hill = (x, z) => 3 * Math.sin(x * 0.035 + 1.3) * Math.cos(z * 0.028 - 0.4) + 1.4 * Math.sin(x * 0.085 + z * 0.06);

test('painted stones and moss exist; every set maps every generic shape to a rock kind', () => {
  for (const [id, s] of Object.entries(ROCKS.stones)) { assert.ok(texOk(s.texture), `stone ${id}: textures/${s.texture}.webp`); assert.ok(s.tones.length >= 2, id); assert.ok(TEX[s.texture].mean > 0.02 && TEX[s.texture].mean < 0.9, `${id} picture brightness ${TEX[s.texture].mean}`); }
  assert.ok(texOk(ROCKS.moss.texture), 'the moss picture');
  for (const [id, s] of Object.entries(ROCKS.sets)) {
    assert.ok(ROCKS.stones[s.stone], `${id}: stone ${s.stone}`);
    for (const sh of SHAPES) { const k = s.shapes[sh]; assert.ok(PROPS.kinds[k], `${id}.${sh} → ${k}`); assert.equal(PROPS.kinds[k].group, 'rocks', `${id}.${sh} is a rock`); }
    for (const k of s.features) assert.ok(PROPS.kinds[k], `${id} feature ${k}`);
    for (const [k, st] of Object.entries(s.kindStone || {})) { assert.ok(PROPS.kinds[k], k); assert.ok(ROCKS.stones[st], st); }
  }
  assert.ok(Object.keys(ROCKS.sets).length >= 8 && Object.keys(ROCKS.stones).length >= 6);
});

test('every biome has a rock family: generic rocks AND its own, densities per hectare, stone by biome', () => {
  for (const [id, B] of Object.entries(BIOMES.biomes)) {
    assert.ok(ROCKS.sets[B.rockSet], `${id}: rockSet ${B.rockSet}`);
    const kinds = (B.rocks || []).map(e => e.kind);
    assert.ok(kinds.length >= 3, `${id}: only ${kinds.join(', ')}`);
    for (const e of B.rocks) { assert.ok(PROPS.kinds[e.kind], `${id}: ${e.kind}`); assert.ok(e.per > 0, `${id}: ${e.kind} density`); }
    const generic = ['pebble', 'stone', 'boulder', 'slab', 'scree_patch'];
    assert.ok(kinds.some(k => generic.includes(k)), `${id} has no generic rock (${kinds.join(', ')})`);
  }
  // the biome-specific families are where they should be
  const want = { sand_desert: 'sandstone', badlands: 'sandstone', tundra: 'frost_granite', snow_peaks: 'frost_granite', volcanic_ashlands: 'basalt', swamp_wetland: 'slate', beach: 'limestone', sea_cliffs: 'limestone', temperate_deciduous: 'granite' };
  for (const [b, stone] of Object.entries(want)) assert.equal(rockSetOf(b).stone, stone, b);
  assert.ok(BIOMES.biomes.mountain_rock.rocks.some(e => e.kind === 'scree_patch'), 'mountain scree');
  assert.ok(BIOMES.biomes.volcanic_ashlands.rocks.some(e => e.kind === 'obsidian_shard'), 'obsidian');
});

test('moss: the damp biomes plant mossy rocks; dry ones none; mossy boulders are mossy anywhere', () => {
  for (const id of ['temperate_deciduous', 'temperate_rainforest', 'tropical_rainforest', 'swamp_wetland', 'fen', 'riparian', 'mushroom_forest']) {
    const p = planBiome(id, { size: 80, seed: 3, groundAt: hill });
    const stony = p.rocks.filter(r => r.stone);
    assert.ok(stony.length > 5, `${id}: ${stony.length} rocks`);
    const avg = stony.reduce((s, r) => s + r.moss, 0) / stony.length;
    assert.ok(avg >= 0.45, `${id}: moss ${avg.toFixed(2)}`);
  }
  for (const id of ['sand_desert', 'badlands', 'volcanic_ashlands', 'glacier']) for (const r of planBiome(id, { size: 60, seed: 2 }).rocks) if (r.kind !== 'mossy_boulder') assert.equal(r.moss, 0, `${id} ${r.kind}`);
  assert.ok(rockFor('sand_desert', 'mossy').moss === 0 || rockFor('sand_desert', 'mossy').kind !== 'mossy_boulder');
  assert.ok(rockFor('meadow', 'mossy').moss >= 0.9);
  // snow-capped granite up high
  assert.ok(rockFor('tundra', 'boulder').snow >= 0.5 && rockFor('snow_peaks', 'slab').snow >= 0.5);
});

test('planned rocks wear a painted stone (crystals, ice and coral keep their own colours); same seed = same plan', () => {
  const a = planBiome('crystal_fields', { size: 60, seed: 5 }), b = planBiome('crystal_fields', { size: 60, seed: 5 });
  assert.deepEqual(a.rocks, b.rocks);
  for (const r of a.rocks) assert.equal(!!r.stone, stoneable(r.kind), `${r.kind} stone ${r.stone}`);
  for (const r of planBiome('glacier', { size: 60, seed: 5 }).rocks) if (r.kind.startsWith('ice')) assert.equal(r.stone, null);
  for (const id of Object.keys(BIOMES.biomes)) for (const sh of SHAPES) { const R = rockFor(id, sh, { x: 1, z: 2 }); assert.ok(PROPS.kinds[R.kind] && R.stone && /^#[0-9a-f]{6}$/.test(R.tone), `${id} ${sh}`); }
});

test('river styles: water numbers for a water kit, a painted bank, decorations that exist, every biome has one', () => {
  const styles = riverStyles();
  assert.ok(styles.length >= 6);
  for (const { id } of styles) {
    const S = RIVERS.styles[id], w = riverWater(id);
    for (const k of ['shallow', 'deep']) { assert.match(S.water[k], /^#[0-9a-f]{6}$/i, `${id} ${k}`); assert.equal(w[k + 'RGB'].length, 3); }
    for (const k of ['murk', 'milk', 'foam', 'ripple', 'scum']) assert.ok(S.water[k] >= 0 && S.water[k] <= 1, `${id} ${k}`);
    assert.ok(S.water.flow > 0, `${id} flow`);
    assert.ok(texOk(S.bank.texture) && texOk(S.bed.texture), `${id} bank / bed pictures`);
    assert.ok(BIOMES.surfaces.includes(S.bank.surface), `${id} bank surface ${S.bank.surface}`);
    assert.ok(S.shallows.width > 0 && ['ford', 'stepping'].includes(S.shallows.ford), `${id} shallows`);
    for (const e of S.decor) {
      assert.ok(e.kind ? PROPS.kinds[e.kind] : SPECIES[e.tree], `${id}: ${e.kind || e.tree}`);
      assert.ok(['water', 'shallows', 'edge', 'bank'].includes(e.zone), `${id}: zone ${e.zone}`);
    }
  }
  for (const id of Object.keys(BIOMES.biomes)) assert.ok(riverStyleOf(id), id);
  // the asked-for looks are there
  for (const [id, want] of Object.entries({ mountain_stream: 'clear', lowland: 'muddy', swamp: 'swamp', glacial: 'glacial' })) assert.ok(RIVERS.styles[id], want);
  assert.ok(RIVERS.styles.glacial.water.milk > 0.3 && RIVERS.styles.lowland.water.murk > 0.6 && RIVERS.styles.mountain_stream.water.murk < 0.2);
});

test('a river bank plan: in its zones, on the ground, lily pads on the water, same seed = same plan', () => {
  const path = []; for (let x = -60; x <= 60; x += 5) path.push([x, 8 * Math.sin(x * 0.05)]);
  const R = carveRiver(hill, path, { width: 9 });
  // the surface never rises downstream; the bed is under it; the banks are above it
  let last = Infinity; for (const [x, z] of path) { const s = R.waterAt(x, z); assert.ok(s <= last + 1e-6, 'water rises downstream'); last = s; }
  for (const [x, z] of path.slice(1, -1)) { assert.ok(R.groundAt(x, z) < R.waterAt(x, z) - 0.5, 'the bed is under the water'); }
  for (const style of riverStyles().map(s => s.id)) {
    const p = planRiverBank({ style, path, width: 9, seed: 4, groundAt: R.groundAt, waterAt: R.waterAt });
    const q = planRiverBank({ style, path, width: 9, seed: 4, groundAt: R.groundAt, waterAt: R.waterAt });
    assert.deepEqual(p.items, q.items);
    assert.ok(p.items.length + p.shrubs.length > 20, `${style}: ${p.items.length} items`);
    for (const it of p.items) {
      const N = R.near(it.x, it.z), P = PROPS.kinds[it.kind];
      if (it.zone === 'water') { assert.ok(N.d < N.half, `${style} ${it.kind} in the water`); assert.ok(Math.abs(it.y - R.waterAt(it.x, it.z)) < 0.05, `${style} ${it.kind} floats on the surface`); continue; }
      if (it.zone === 'bank') assert.ok(N.d > N.half, `${style} ${it.kind} on the bank (${N.d.toFixed(1)} vs ${N.half})`);
      if (P.align === 'upright') assert.ok(it.y <= R.groundAt(it.x, it.z) + 0.001, `${style} ${it.kind} floats`);
    }
    for (const t of p.shrubs) assert.ok(SPECIES[t.id]);
  }
});
