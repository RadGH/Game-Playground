// Biome Kit ground cover (K11): data, species tables, phone budgets and the RING CHECK — cover sampled by distance from
// the camera must fall off smoothly (no sudden drop anywhere = no "circle of grass"), for every plant mix and quality.
//   node --test biomekit/tests/groundcover.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { GC, GC_ATLAS, SPECIES, coverOf, coverTiers, speciesTable, layerShare, coverColor, coverageProfile, ringCheck, oldGrassProfile } from '../js/groundcover-plan.js';
import { BIOMES } from '../js/data.js';

const REACH = { near: 0, mid: 1, far: 2 };

test('every species has a painted card in the atlas and sane numbers', () => {
  assert.ok(SPECIES.length >= 18, 'at least 18 plants');
  assert.ok(existsSync(new URL('../textures/groundcover.webp', import.meta.url)), 'atlas picture');
  assert.ok(existsSync(new URL('../textures/groundcover-half.webp', import.meta.url)), 'phone atlas picture');
  for (const id of SPECIES) {
    const S = GC.species[id], A = GC_ATLAS.species[id];
    assert.ok(A, `${id}: in the atlas`);
    const [u0, v0, u1, v1] = A.rect;
    assert.ok(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u1 > u0 && v1 > v0, `${id}: rect inside the atlas`);
    assert.ok(A.cover > 0.1 && A.cover < 0.9, `${id}: the card is a plant, not empty or a full square (${A.cover})`);
    assert.ok(S.height[0] > 0.05 && S.height[1] >= S.height[0] && S.height[1] < 2.5, `${id}: height`);
    assert.ok(S.reach in REACH, `${id}: reach`);
    assert.ok(S.flex >= 0 && S.flex <= 1, `${id}: flex`);
  }
  // kinds the owner asked for
  for (const want of ['grass_short', 'grass_tall', 'grass_wispy', 'grass_seed', 'flower_white', 'fern', 'reeds', 'heather', 'scrub', 'snow_tuft']) assert.ok(SPECIES.includes(want), want);
});

test('every biome grows a known mix of known plants', () => {
  for (const [name, mix] of Object.entries(GC.mixes)) for (const id of Object.keys(mix)) assert.ok(SPECIES.includes(id), `${name}: ${id}`);
  for (const id of Object.keys(BIOMES.biomes)) {
    const C = coverOf(id);
    assert.ok(Object.keys(C.mix).length > 0, id);
    if (GC.biomes[id]) assert.ok(GC.mixes[GC.biomes[id].mix], `${id}: mix ${GC.biomes[id].mix}`);
    const c = coverColor(C.mix, C.tone);
    assert.ok(c.every(v => v >= 0 && v <= 1), `${id}: colour`);
  }
  // the wet ones have reeds, the moor heather, the desert scrub, the woods ferns
  assert.ok(coverOf('swamp_wetland').mix.reeds > 0 && coverOf('moor').mix.heather > 0 && coverOf('desert_xeric').mix.scrub > 0 && coverOf('temperate_deciduous').mix.fern > 0);
});

test('species tables: a layer only draws plants that reach that far', () => {
  for (const [name, mix] of Object.entries(GC.mixes)) for (let k = 0; k < 3; k++) {
    const t = speciesTable(mix, k);
    assert.equal(t.length, 64);
    for (const i of t) if (i !== 255) assert.ok(REACH[GC.species[SPECIES[i]].reach] >= k, `${name} layer ${k}: ${SPECIES[i]}`);
    if (layerShare(mix, k) > 0) assert.ok(t.every(i => i !== 255), `${name} layer ${k}: every bin filled`);
  }
  // weights are honoured: meadow's near layer is mostly grass
  const t = speciesTable(GC.mixes.meadow, 0), grass = [...t].filter(i => SPECIES[i].startsWith('grass_')).length;
  assert.ok(grass > 32, `meadow near layer is mostly grass (${grass}/64)`);
});

test('distance tiers: tall plants reach furthest, phone budgets hold', () => {
  const budget = { low: 26000, medium: 52000, high: 105000 };
  for (const q of ['low', 'medium', 'high']) {
    const L = coverTiers(q);
    assert.equal(L.length, 3);
    assert.ok(L[0].radius < L[1].radius && L[1].radius < L[2].radius, `${q}: radii grow`);
    assert.ok(L[0].spacing < L[1].spacing && L[1].spacing < L[2].spacing, `${q}: thinner further out`);
    assert.ok(L[2].radius >= { low: 80, medium: 110, high: 145 }[q], `${q}: reaches far (${L[2].radius} m)`);
    // the slots the drawing half makes (the lattice squares inside each radius)
    let slots = 0;
    for (const Lk of L) { const n = Math.ceil(Lk.radius / Lk.spacing) + 1; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (Math.hypot(i + 0.5, j + 0.5) * Lk.spacing <= Lk.radius + Lk.spacing) slots++; }
    assert.ok(slots <= budget[q], `${q}: ${slots} slots within ${budget[q]}`);
  }
  // Foliage Lush packs closer and reaches a little further
  assert.ok(coverTiers('medium', 1.6)[0].spacing < coverTiers('medium')[0].spacing && coverTiers('medium', 1.6)[2].radius > coverTiers('medium')[2].radius);
});

test('RING CHECK: cover falls off smoothly with distance for every mix and quality (no circle)', () => {
  const rows = [];
  // at head height (3 m: a third-person camera) and from a rise (9 m: the view sees more ground between the plants)
  for (const [camHeight, maxStep] of [[3, 0.045], [9, 0.055]]) for (const q of ['low', 'medium', 'high']) for (const [name, mix] of Object.entries(GC.mixes)) {
    const p = coverageProfile({ quality: q, mix, camHeight }), r = ringCheck(p, { maxStep });
    rows.push(`${camHeight} m ${q} ${name}: worst drop ${(r.worst * 100).toFixed(1)} %/m at ${r.at} m, thins at ${r.reach} m`);
    assert.ok(r.ok, `${camHeight} m ${q} ${name}: a drop of ${(r.worst * 100).toFixed(1)} % of the cover in one metre at ${r.at} m`);
    assert.ok(r.reach >= coverTiers(q)[2].radius * (camHeight > 5 ? 0.4 : 0.6), `${camHeight} m ${q} ${name}: cover still there at ${Math.round(coverTiers(q)[2].radius * 0.6)} m (thins at ${r.reach})`);
  }
  // the old one-circle grass (Oathwild Medium: 27 m) fails the same check — that is the ring the owner saw
  const old = ringCheck(oldGrassProfile({ radius: 27, spacing: 0.8 }));
  assert.ok(!old.ok && old.reach < 30, `old grass: drop ${old.worst} at ${old.at} m, gone by ${old.reach} m`);
  if (process.env.GC_VERBOSE) console.log(rows.join('\n'));
});

test('the shader reads the tables the plan makes (same bin count, same species order as the atlas)', () => {
  const src = readFileSync(new URL('../js/groundcover.js', import.meta.url), 'utf8');
  assert.match(src, /TABLE_BINS/);
  assert.deepEqual(Object.keys(GC_ATLAS.species), SPECIES, 'atlas order = species order');
});
