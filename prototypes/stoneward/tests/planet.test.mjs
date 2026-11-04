// M0 — the planet. node --test prototypes/stoneward/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateMacro } from '../js/planet/macro.js';
import { createChunkGen, CH, LAYERS } from '../js/planet/chunkgen.js';
import { createChunkStore } from '../js/planet/chunks.js';
import { compileMaterials } from '../js/sim/materials.js';
import { BIOME } from '../js/planet/biomes.js';

const here = new URL('..', import.meta.url).pathname;
const M = compileMaterials(JSON.parse(readFileSync(here + 'data/materials.json')));
const settings = JSON.parse(readFileSync(here + 'data/worldsettings.json'));

test('every world size makes a map half as tall as it is wide', () => {
  for (const s of settings.sizes.slice(0, 4)) {
    const m = generateMacro({ seed: 3, width: s.width });
    assert.equal(m.mw, s.width / 32);
    assert.equal(m.mh, m.mw / 2);
    assert.equal(m.width, s.width);
  }
});

test('the seam is no different from anywhere else (east-west wrap)', () => {
  const m = generateMacro({ seed: 11, width: 8192 });
  const { mw, mh, elev } = m;
  let seam = 0, inner = 0, n = 0;
  for (let y = 0; y < mh; y++) {
    seam += Math.abs(elev[y * mw] - elev[y * mw + mw - 1]);
    for (let x = 1; x < mw; x++) inner += Math.abs(elev[y * mw + x] - elev[y * mw + x - 1]);
    n++;
  }
  const seamAvg = seam / n, innerAvg = inner / (n * (mw - 1));
  assert.ok(seamAvg < innerAvg * 2, `seam step ${seamAvg.toFixed(4)} vs typical ${innerAvg.toFixed(4)}`);
});

test('the poles are ice nobody can cross', () => {
  const m = generateMacro({ seed: 5, width: 4096 });
  for (let x = 0; x < m.mw; x++) {
    assert.equal(m.biome[x], BIOME.ice);
    assert.equal(m.biome[(m.mh - 1) * m.mw + x], BIOME.ice);
  }
  const gen = createChunkGen(m, M);
  const c = gen.generate(3, 0);
  assert.equal(M.walk[c.ground[0]], 0);
});

test('the same chunk always generates the same cells', () => {
  const m = generateMacro({ seed: 9, width: 4096 });
  const a = createChunkGen(m, M).generate(17, 12), b = createChunkGen(generateMacro({ seed: 9, width: 4096 }), M).generate(17, 12);
  for (const k of [...LAYERS, 'part']) assert.deepEqual(a[k], b[k], k);
});

test('a chunk row is continuous across the seam (no cliff at x = 0)', () => {
  const m = generateMacro({ seed: 21, width: 4096 });
  const gen = createChunkGen(m, M);
  const last = gen.chunksX - 1;
  let seam = 0, inner = 0, rows = 0;
  for (let cy = 8; cy < 24; cy++) {
    const a = gen.generate(last, cy), b = gen.generate(0, cy);
    for (let y = 0; y < CH; y++) {
      seam += Math.abs(a.height[y * CH + CH - 1] - b.height[y * CH]);
      inner += Math.abs(a.height[y * CH + CH - 2] - a.height[y * CH + CH - 1]);
      rows++;
    }
  }
  assert.ok(seam / rows <= inner / rows + 1.5, `seam ${seam / rows} inner ${inner / rows}`);
});

test('the store forgets unedited chunks but keeps edited ones', () => {
  const m = generateMacro({ seed: 2, width: 4096 });
  const store = createChunkStore(createChunkGen(m, M), { budget: 20 });
  const kept = store.get(5, 5); kept.mat[0] = M.id.wall_stone; store.markEdited(kept);
  for (let k = 0; k < 60; k++) store.get(k % 64, 10 + (k >> 6));
  assert.ok(store.size <= 25);
  assert.equal(store.get(5, 5).mat[0], M.id.wall_stone);
  assert.equal(store.edited().length, 1);
  assert.equal(store.get(-1, 5), store.get(store.chunksX - 1, 5), 'x wraps');
  assert.equal(store.get(0, -1), null, 'y does not');
});

test('there is somewhere good to settle on every seed', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const m = generateMacro({ seed, width: 4096 });
    let best = 0; for (const s of m.site) best = Math.max(best, s);
    assert.ok(best > 0.55, `seed ${seed}: best site ${best}`);
  }
});
