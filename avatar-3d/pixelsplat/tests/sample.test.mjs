// Pixel Splats sampling (js/sample.js): splats land on the surface, spread by area, read the colour under them, carry
// unit normals, and the material guess makes steel and gold shiny and cloth matte. Same seed = same splats.
//   node --test avatar-3d/pixelsplat/tests/sample.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { sampleSplats, materialFromColour, bakeModel } = await import('../js/sample.js');

// a 2 × 1 quad (two triangles) at y = 0 facing up, its left half red and its right half white in a 2-pixel texture
function quad() {
  const g = new THREE.PlaneGeometry(2, 1).rotateX(-Math.PI / 2).toNonIndexed();
  return g;
}
const pixels = { width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 255, 255, 255, 255]) };

test('splats lie on the surface with unit normals, and read the colour under them', () => {
  const s = sampleSplats(quad(), pixels, 4000, 3);
  let left = 0, red = 0;
  for (let i = 0; i < s.count; i++) {
    const x = s.position[i * 3], y = s.position[i * 3 + 1];
    assert.ok(Math.abs(y) < 1e-5 && x >= -1.0001 && x <= 1.0001);
    assert.ok(Math.abs(Math.hypot(s.normal[i * 3], s.normal[i * 3 + 1], s.normal[i * 3 + 2]) - 1) < 1e-4);
    if (x < -0.05) { left++; if (s.albedo[i * 3 + 1] < 0.01) red++; }
  }
  assert.ok(left > 1600 && left < 2400, `area spread: ${left} of 4000 on the left half`);
  assert.ok(red / left > 0.95, 'the left half reads red');
});

test('the same seed gives the same splats', () => {
  const a = sampleSplats(quad(), pixels, 500, 9), b = sampleSplats(quad(), pixels, 500, 9);
  assert.deepEqual(Array.from(a.position.slice(0, 60)), Array.from(b.position.slice(0, 60)));
});

test('steel and gold shine, cloth does not', () => {
  assert.ok(materialFromColour(0.8, 0.8, 0.82)[0] > 0.8, 'light grey = steel');
  assert.ok(materialFromColour(0.85, 0.65, 0.2)[0] === 1, 'gold');
  const cloth = materialFromColour(0.5, 0.15, 0.12);
  assert.equal(cloth[0], 0); assert.ok(cloth[1] > 0.6);
});

test('a baked model stands on the ground, 1.8 m tall', () => {
  const root = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 1)); m.position.y = 7; root.add(m);
  const b = bakeModel(root, THREE);
  assert.ok(Math.abs(b.bounds.min.y) < 1e-5 && Math.abs(b.bounds.max.y - 1.8) < 1e-5);
});
