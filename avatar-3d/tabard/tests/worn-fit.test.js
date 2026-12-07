// O18 (2026-12-07): the rigid worn pieces as shapes (js/worn-fit.js) — a long piece fits a capsule along it, a round one
// spheres; placed shapes follow the holder; rigid stacking pushes an outer piece out of an inner one (the shell's own
// triangles) and leaves it alone elsewhere; off = as built. The combos themselves: tests/qa-combos.mjs (browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { fitShapes, placeShapes, stackOf, planStack, mayClash, pushOutMesh, unstack } = await import('../js/worn-fit.js');

const scene = new THREE.Scene();   // worn holders hang on a bone (a holder taken off has no parent and is skipped)
const holderWith = geo => { const h = new THREE.Group(), m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial()); h.add(m); scene.add(h); h.updateMatrixWorld(true); return h; };

test('a long piece (a quiver) fits one capsule along it; a round one (a guard) spheres', () => {
  const tube = holderWith(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 12, 6));
  const [c] = fitShapes(tube, 'auto');
  assert.ok(c.b, 'capsule');
  assert.ok(Math.abs(Math.abs(c.b.y - c.a.y) - 0.5) < 0.08, 'runs along the tube: ' + (c.b.y - c.a.y));
  assert.ok(c.r > 0.04 && c.r < 0.06, 'radius ≈ the tube: ' + c.r);
  const ball = holderWith(new THREE.SphereGeometry(0.1, 16, 12));
  const s = fitShapes(ball, 'spheres', { k: 1 });
  assert.equal(s.length, 1); assert.ok(!s[0].b); assert.ok(Math.abs(s[0].r - 0.1) < 0.01, 'radius ≈ 0.1: ' + s[0].r);
});

test('placed shapes follow the holder (and are reused frame to frame)', () => {
  const ball = holderWith(new THREE.SphereGeometry(0.1, 16, 12));
  fitShapes(ball, 'spheres', { k: 1 });
  ball.position.set(1, 2, 3); ball.updateMatrixWorld(true);
  const a = placeShapes(ball, fitShapes(ball, 'spheres', { k: 1 }), []);
  assert.ok(Math.abs(a[0].a[0] - 1) < 0.01 && Math.abs(a[0].a[1] - 2) < 0.01 && Math.abs(a[0].a[2] - 3) < 0.01);
  const b = placeShapes(ball, fitShapes(ball, 'spheres', { k: 1 }), []);
  assert.equal(a[0], b[0], 'same object reused (no garbage per frame)');
});

test('rigid stacking: an outer sheet through an inner dome is lifted over it; far points stay; off restores', () => {
  // the inner piece: a dome (upper half sphere, r 0.1) at the origin; the outer: a flat sheet at y = 0.05 crossing it
  const dome = holderWith(new THREE.SphereGeometry(0.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2));
  const sheet = holderWith(new THREE.PlaneGeometry(0.6, 0.6, 30, 30).rotateX(-Math.PI / 2).translate(0, 0.05, 0));
  const e = stackOf(sheet), m = e.meshes[0], pos = m.geometry.attributes.position;
  assert.ok(mayClash(sheet, [dome], null), 'the sheet near the dome may clash');
  planStack(e, true, [dome], null);
  pushOutMesh(e, [dome], [[-0.5, -1, 0], [-0.5, 1, 0]]);   // the body's middle line off to one side
  let worstInside = 0, farMoved = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(x, y, z);
    if (y >= 0 && r < 0.1 - 0.001) worstInside = Math.max(worstInside, 0.1 - r);
    const bx = m.userData.o18base[i * 3], bz = m.userData.o18base[i * 3 + 2];
    if (Math.hypot(bx, bz) > 0.3 && Math.hypot(x - bx, y - 0.05, z - bz) > 1e-6) farMoved++;
  }
  assert.ok(worstInside < 0.004, 'no sheet point left inside the dome (faceted: within 4 mm): ' + worstInside);
  assert.equal(farMoved, 0, 'the sheet far from the dome stays as it was');
  pushOutMesh(e, [], []);
  for (let i = 0; i < pos.count; i++) assert.ok(Math.abs(pos.getY(i) - 0.05) < 1e-6, 'restored when nothing is under it');
  unstack(e); assert.ok(!m.userData.o18base);
});

test('the plan: a rigid (not soft) piece never bends; points above the skull never bend; far pieces cost nothing', () => {
  const dome = holderWith(new THREE.SphereGeometry(0.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2));
  const brim = holderWith(new THREE.PlaneGeometry(0.6, 0.6, 30, 30).rotateX(-Math.PI / 2).translate(0, 0.05, 0));
  const e = stackOf(brim); planStack(e, false, [dome], null);
  assert.equal(e.plan.any, false, 'a brim (not soft) gets no plan');
  // head frame with the skull's middle far above, pointing up: every sheet point is within 100° of up -> none may bend
  planStack(e, true, [dome], { C: [0, -2, 0], U: [0, 1, 0] });
  assert.equal(e.plan.any, false, 'points above the skull line stay rigid');
  const far = holderWith(new THREE.SphereGeometry(0.1, 12, 8).translate(3, 0, 0));
  assert.equal(mayClash(brim, [far], null), false, 'a piece 3 m away: no clash, no copy, no work');
  unstack(e);
});
