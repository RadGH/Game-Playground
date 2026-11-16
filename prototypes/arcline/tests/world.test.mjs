// World map: every cell belongs to exactly one region, the sizes are mixed, the same seed makes the same world,
// neighbours share an edge, and regions read sensible ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, neighbours, BIOMES, CELL } from '../js/sim/world.js';

test('regions tile the whole world with no gaps or overlaps, in mixed sizes', () => {
  const w = generateWorld({ seed: 7, cells: 12 });
  const seen = new Array(w.cells * w.cells).fill(0);
  for (const r of w.regions) for (let z = 0; z < r.span; z++) for (let x = 0; x < r.span; x++) seen[(r.cz + z) * w.cells + r.cx + x]++;
  assert.ok(seen.every(v => v === 1));
  const spans = new Set(w.regions.map(r => r.span));
  assert.ok(spans.has(1) && spans.has(2) && spans.has(4), `sizes: ${[...spans]}`);
  for (const r of w.regions) { assert.equal(r.size, r.span * CELL); assert.ok(BIOMES[r.biome]); assert.ok(r.name.length > 3); }
});

test('the same seed gives the same world; another seed a different one', () => {
  const a = generateWorld({ seed: 3 }), b = generateWorld({ seed: 3 }), c = generateWorld({ seed: 4 });
  assert.deepEqual(a.regions.map(r => [r.cx, r.cz, r.span, r.biome, r.name]), b.regions.map(r => [r.cx, r.cz, r.span, r.biome, r.name]));
  assert.notDeepEqual(a.regions.map(r => r.name), c.regions.map(r => r.name));
});

test('neighbours share an edge', () => {
  const w = generateWorld({ seed: 11 });
  for (const r of w.regions.slice(0, 20)) for (const o of neighbours(w, r)) {
    const touchX = o.cx + o.span === r.cx || r.cx + r.span === o.cx, touchZ = o.cz + o.span === r.cz || r.cz + r.span === o.cz;
    const overlapX = o.cx < r.cx + r.span && r.cx < o.cx + o.span, overlapZ = o.cz < r.cz + r.span && r.cz < o.cz + o.span;
    assert.ok((touchX && overlapZ) || (touchZ && overlapX), `${r.name} / ${o.name}`);
  }
});

test('worlds have several biomes and some land in most regions', () => {
  const w = generateWorld({ seed: 21, cells: 14 });
  assert.ok(new Set(w.regions.map(r => r.biome)).size >= 3);
  assert.ok(w.regions.filter(r => r.land > 0.5).length > w.regions.length * 0.4);
});

import { generateTerrain, isFlat, level, levelCost, MAX } from '../js/sim/terrain.js';
import { sample, SEA } from '../js/sim/world.js';

test('terrain: heights in range, sea where the world map says sea, deposits and nests on dry land', () => {
  const w = generateWorld({ seed: 5, cells: 10 });
  const r = w.regions.find(x => x.land > 0.6 && x.span === 2) || w.regions[0];
  const t = generateTerrain(w, r);
  for (let i = 0; i < t.size * t.size; i++) {
    assert.ok(t.height[i] <= MAX);
    if (t.deposit[i]) assert.equal(t.water[i], 0);
    const x = i % t.size, z = (i / t.size) | 0;
    if (sample(w.seed, r.wx + x, r.wz + z).h < SEA) assert.equal(t.water[i], 2);
  }
  assert.ok(t.nests.every(n => !t.water[n.z * t.size + n.x]));
  assert.ok(t.deposit.some(v => v), 'some ore');
});

test('terrain lines up across a region edge (same noise)', () => {
  const w = generateWorld({ seed: 9, cells: 10 });
  const a = w.regions.find(r => w.regions.some(o => o.cx === r.cx + r.span && o.cz === r.cz));
  const b = w.regions.find(o => o.cx === a.cx + a.span && o.cz === a.cz);
  const ta = generateTerrain(w, a), tb = generateTerrain(w, b);
  // sea flags along the shared edge match the world sample on both sides
  for (let z = 0; z < Math.min(a.size, b.size); z++) {
    const sa = ta.water[z * a.size + a.size - 1] === 2, sb = tb.water[z * b.size] === 2;
    if (sa !== sb) assert.ok(Math.abs(sample(w.seed, a.wx + a.size - 1, a.wz + z).h - SEA) < 0.03, 'only right at the shoreline');
  }
});

test('levelling makes a lot flat and costs money per level moved', () => {
  const w = generateWorld({ seed: 2 }); const r = w.regions.find(x => x.land > 0.8) || w.regions[0];
  const t = generateTerrain(w, r);
  let spot = null; for (let z = 2; z < t.size - 5 && !spot; z++) for (let x = 2; x < t.size - 5 && !spot; x++) { let dry = true; for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) if (t.water[(z + k) * t.size + x + j]) dry = false; if (dry && !isFlat(t, x, z, 3, 3)) spot = [x, z]; }
  if (!spot) return;
  const c = levelCost(t, spot[0], spot[1], 3, 3, 2, 50);
  assert.ok(c.cost > 0);
  level(t, spot[0], spot[1], 3, 3, 2);
  assert.ok(isFlat(t, spot[0], spot[1], 3, 3));
});

test('rivers are never above their banks, however wide (owner report #70)', () => {
  for (const seed of [3, 7, 11, 19]) {
    const w = generateWorld({ seed, cells: 10 });
    for (const r of w.regions.filter(x => x.river).slice(0, 6)) {
      const t = generateTerrain(w, r), N = t.size;
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
        const i = z * N + x; if (t.water[i] !== 1) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
          const j = nz * N + nx;
          if (t.water[j] === 0) assert.ok(t.height[i] < t.height[j] || t.height[j] === 0, `seed ${seed} ${r.name}: river at ${x},${z} (${t.height[i]}) not below its bank (${t.height[j]})`);
        }
      }
    }
  }
});
