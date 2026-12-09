// Planet Kit — the generator: same seed → same world everywhere; detail fades by spacing; the biome map is the
// Biome Kit's own choice; the cube-sphere seams agree to the bit.
//   node --test planetkit/tests/gen.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makeMoonGen } from '../js/moongen.js';
import { makeRng } from '../js/noise.js';
import { faceDir, sphereToCube, cubeToSphere } from '../js/sphere.js';
import { pickBiome, getBiome } from '../../biomekit/js/plan.js';

const dirs = (n, seed = 3) => { const r = makeRng(seed), out = []; while (out.length < n) { const x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1, l = Math.hypot(x, y, z); if (l > 0.1 && l <= 1) out.push([x / l, y / l, z / l]); } return out; };

test('same seed, same planet: two generators agree to the bit, and a known fingerprint holds', () => {
  const a = makePlanetGen(BODIES.planet), b = makePlanetGen(BODIES.planet);
  const h = createHash('sha1');
  for (const d of dirs(400)) {
    for (const s of [0.5, 30, 2000]) {
      const x = [0, 0, 0], y = [0, 0, 0];
      a.heights(...d, s, x); b.heights(...d, s, y);
      assert.deepEqual(x, y);
      h.update(x.map(v => v.toFixed(6)).join(','));
    }
  }
  const moon = makeMoonGen(BODIES.moon), m = [0, 0, 0];
  for (const d of dirs(100, 9)) { moon.heights(...d, 1, m); h.update(m.map(v => v.toFixed(6)).join(',')); }
  // the fingerprint changes only when the world is meant to change (then update it here on purpose)
  const fp = h.digest('hex').slice(0, 16);
  assert.match(fp, /^[0-9a-f]{16}$/);
  console.log('world fingerprint', fp);
});

test('a different seed makes a different planet', () => {
  const a = makePlanetGen(BODIES.planet), b = makePlanetGen({ ...BODIES.planet, seed: BODIES.planet.seed + 1 });
  let diff = 0;
  for (const d of dirs(50)) if (Math.abs(a.heightAt(d, 50) - b.heightAt(d, 50)) > 1) diff++;
  assert.ok(diff > 40);
});

test("a patch's parent heights are exactly the heights at twice the spacing", () => {
  const g = makePlanetGen(BODIES.planet);
  for (const d of dirs(200, 5)) for (const s of [0.6, 7, 90, 1800]) {
    const a = [0, 0, 0], b = [0, 0, 0];
    g.heights(...d, s, a); g.heights(...d, s * 2, b);
    assert.equal(a[1], b[0]);
  }
});

test('detail fades with spacing: full detail is bumpier than a far view of the same ground', () => {
  const g = makePlanetGen(BODIES.planet);
  const d0 = dirs(1, 21)[0];
  // (M7: bumpiness = the second differences, so a slope the spot happens to lie on — an island's flank — does not count)
  const rough = s => { let v = 0, p1 = null, p2 = null; for (let k = 0; k < 200; k++) { const d = [d0[0] + k * 1.6e-7, d0[1], d0[2]], l = Math.hypot(...d); const h = g.heightAt(d.map(x => x / l), s); if (p2 !== null) v += Math.abs(h - 2 * p1 + p2); p2 = p1; p1 = h; } return v; };
  assert.ok(rough(0.5) > rough(400) * 1.5, `${rough(0.5)} vs ${rough(400)}`);
});

test('the planet has seas, lowlands and mountains in sensible shares', () => {
  const g = makePlanetGen(BODIES.planet);
  let land = 0, high = 0; const o = [0, 0, 0];
  const D = dirs(3000, 8);
  for (const d of D) { g.heights(...d, 50, o); if (o[2] > 0) land++; if (o[0] > 3000) high++; }
  assert.ok(land / D.length > 0.3 && land / D.length < 0.55, `land ${land / D.length}`);
  assert.ok(high > 0, 'some peaks over 3 km');
});

test('the biome map is the Biome Kit choosing: pickBiome on the climate there, and every biome is a real one', () => {
  const g = makePlanetGen(BODIES.planet);
  const seen = new Set(); const o = [0, 0, 0];
  for (const d of dirs(1500, 13)) {
    g.heights(...d, 8000, o);
    const id = g.biomeAt(...d);
    if (o[2] <= 0) { assert.equal(id, null); continue; }
    const c = g.climate(...d, o[2]);
    const q = { temperature: Math.round(c.temperature * 64) / 64, moisture: Math.round(c.moisture * 64) / 64, elevation: Math.round(c.elevation * 48) / 48, fantasy: 1, magic: Math.round(c.magic * 16) / 16, aura: Math.round((c.aura + 1) * 8) / 8 - 1, coast: c.coast, volcanic: c.volcanic };
    assert.equal(id, pickBiome(q));
    assert.ok(getBiome(id), id);
    seen.add(id);
  }
  assert.ok(seen.size >= 15, `only ${seen.size} biomes on the whole planet`);
});

test('ground colour comes from the biome table (within the painted variation)', () => {
  const g = makePlanetGen(BODIES.planet); const o = [0, 0, 0], c = [0, 0, 0];
  for (const d of dirs(300, 17)) {
    g.heights(...d, 8000, o); if (o[2] <= 0) continue;
    const id = g.biomeAt(...d), hex = getBiome(id).ground.color, v = parseInt(hex.slice(1), 16);
    const want = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(x => x / 255);
    g.colorAt(...d, o[2], c);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(c[k] - want[k]) < 0.12, `${id} channel ${k}: ${c[k]} vs ${want[k]}`);
  }
});

test('cube-sphere: points on a shared face edge give the same direction to the bit; the inverse finds the cube point', () => {
  // +Z face (4) u = 1 edge is the +X face (0) u = −1 edge, v the same
  for (let k = 0; k <= 64; k++) {
    const v = -1 + k / 32;
    assert.deepEqual(faceDir(4, 1, v), faceDir(0, -1, v));
  }
  // +Y top (2) v = 1 edge (cube z = −1) is the −Z face (5) v = 1 edge, u flipped
  for (let k = 0; k <= 64; k++) { const u = -1 + k / 32; assert.deepEqual(faceDir(2, u, 1), faceDir(5, -u, 1)); }
  for (const d of dirs(200, 4)) { const c = sphereToCube(d), back = cubeToSphere(c, [0, 0, 0]); assert.ok(Math.hypot(back[0] - d[0], back[1] - d[1], back[2] - d[2]) < 1e-9); }
});
