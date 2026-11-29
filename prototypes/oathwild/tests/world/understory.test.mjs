// The understory (scatter.js understory(), environment round 2026-11-24): shrubs at tree feet and a stepped forest edge.
// Same seed = same plants; never on a road, in a town, field, water or a building's keep-out; shrubs and saplings only
// (walk-through: the server has no colliders for them); and it is quick enough to run at every page load.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTerrain } from '../../js/world/terrain.js';
import { scatter, understory, keepOuts, UNDERSTORY_SPECIES } from '../../js/world/scatter.js';
import { register } from 'node:module';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);   // contact.js imports 'three' as a browser would
const { contactSpots } = await import('../../js/client/render/contact.js');

const T = createTerrain(JSON.parse(fs.readFileSync(new URL('../../data/map.json', import.meta.url), 'utf8')));
const P = JSON.parse(fs.readFileSync(new URL('../../data/placements.json', import.meta.url), 'utf8'));
const S = scatter(T, P);
const t0 = performance.now();
const U = understory(T, P, S.trees);
const ms = performance.now() - t0;

test('the understory is plentiful, quick and the same every time', () => {
  assert.ok(U.length > 1500, `${U.length} plants`);
  assert.ok(ms < 1200, `${ms.toFixed(0)} ms`);
  assert.deepEqual(understory(T, P, S.trees).slice(0, 50), U.slice(0, 50));
  for (const u of U) assert.ok(UNDERSTORY_SPECIES[u.art], `unknown ${u.art}`);
  const kinds = new Set(U.map(u => u.art));
  assert.ok(kinds.has('sapling') && kinds.has('shrub'), [...kinds].join(','));
});

test('no plant on a road, in water, in a town or field, or inside a building keep-out', () => {
  const kos = keepOuts(T, P);
  for (const u of U) {
    const rd = T.roadAt(u.x, u.z, 8);
    assert.ok(!rd || rd.d > rd.half + 0.5, `${u.art} on road at ${u.x},${u.z}`);
    assert.ok(!['village', 'field', 'water', 'road'].includes(T.biomeAt(u.x, u.z)), `${u.art} in ${T.biomeAt(u.x, u.z)} at ${u.x},${u.z}`);
    for (const [cx, cz, r] of kos) assert.ok(Math.hypot(u.x - cx, u.z - cz) >= r, `${u.art} inside a keep-out at ${u.x},${u.z}`);
  }
});

test('the edge steps down: saplings sit in thicker forest than the shrubs out in front of them', () => {
  const mean = arr => arr.reduce((s, v) => s + v, 0) / arr.length;
  // inside the edge band only (shrubs at tree feet stand deep in the woods too)
  const band = U.map(u => ({ u, f: T.forestAt(u.x, u.z) })).filter(o => o.f > 0.06 && o.f < 0.55);
  const fS = mean(band.filter(o => o.u.art.startsWith('sapling')).map(o => o.f));
  const fB = mean(band.filter(o => o.u.art.startsWith('shrub')).map(o => o.f));
  assert.ok(fS > fB, `saplings ${fS.toFixed(2)} vs shrubs ${fB.toFixed(2)}`);
});

test('every building and grounded prop gets a contact shade the size of its footing', () => {
  const spots = contactSpots(P);
  assert.ok(spots.length >= (P.buildings.filter(b => !b.kit).length + 50), `${spots.length}`);
  // (House Kit buildings stand on their own stone plinth — no shade ring, like every town house)
  for (const b of P.buildings) if (!b.kit) assert.ok(spots.some(([x, z, r]) => x === b.at[0] && z === b.at[1] && r >= (b.footprint || 6) * 0.5), b.id);
});
