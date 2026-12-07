// Tree Kit — near / far / unseen trees (js/forest-lod.js, Oathwild P3 2026-12-06): the band rule, and a small forest
// sorted for a camera and a sun shadow box: trees behind the camera are dropped, far trees go to the light meshes and
// cast no shadow, a tree behind the camera but inside the shadow box still casts, nobody is drawn twice.
//   node --test treekit/tests/forest-lod.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { createForestLod, treeBand } = await import('../js/kit.js');

test('the band rule holds a tree on the line where it was', () => {
  assert.equal(treeBand(10, false, 55, 6), true);
  assert.equal(treeBand(70, true, 55, 6), false);
  assert.equal(treeBand(55, true, 55, 6), true);
  assert.equal(treeBand(55, false, 55, 6), false);
});

function forest() {
  // a row of trees along +z (in front of a camera looking down +z) and two behind it
  const items = [5, 30, 50, 80, 120, 200, -40, -8].map(z => ({ x: 0, z, cy: 6, r: 6, matrix: new THREE.Matrix4().makeTranslation(0, 0, z), color: new THREE.Color(0.5, 0.6, 0.4) }));
  const mk = cast => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), items.length); m.castShadow = cast; items.forEach((t, i) => m.setColorAt(i, t.color)); return m; };
  return { items, near: [mk(true)], far: [mk(false)] };
}
const camera = () => { const c = new THREE.PerspectiveCamera(50, 16 / 9, 0.5, 300); c.position.set(0, 3, 0); c.lookAt(0, 3, 10); c.updateMatrixWorld(); return c; };
const zOf = (m, k) => { const a = new THREE.Matrix4(); m.getMatrixAt(k, a); return a.elements[14]; };

test('trees in view split near / far; behind the camera none; each tree once', () => {
  const f = forest(), lod = createForestLod({ near: 55, band: 6 });
  lod.add(f);
  const st = lod.update({ camera: camera(), far: 300 });
  const near = Array.from({ length: f.near[0].count }, (_, k) => zOf(f.near[0], k));
  const far = Array.from({ length: f.far[0].count }, (_, k) => zOf(f.far[0], k));
  assert.deepEqual(near.sort((a, b) => a - b), [5, 30, 50]);
  assert.deepEqual(far.sort((a, b) => a - b), [80, 120, 200]);
  assert.equal(st.gone, 2, 'the trees 8 and 40 m behind are not drawn');
  assert.ok(f.far[0].visible && f.near[0].visible);
  assert.equal(f.far[0].castShadow, false);
  // its bounding sphere covers what it holds
  const bs = f.far[0].boundingSphere; assert.ok(bs.containsPoint(new THREE.Vector3(0, 6, 200)) && bs.containsPoint(new THREE.Vector3(0, 6, 80)));
});

test('a tree out of view still casts when its shadow falls into view (near meshes); not when it falls behind', () => {
  const f = forest(), lod = createForestLod({ near: 55, band: 6 });
  lod.add(f);
  // low sun behind the camera: light travels toward +z (into the view), the box centred 20 m behind the camera
  const sun = new THREE.OrthographicCamera(-42, 42, 42, -42, 10, 320);
  sun.position.set(0, 60, -80); sun.lookAt(0, 0, -20); sun.updateMatrixWorld();
  lod.update({ camera: camera(), shadowCamera: sun, shadowBox: 42, far: 300 });
  const near = Array.from({ length: f.near[0].count }, (_, k) => zOf(f.near[0], k));
  assert.ok(near.includes(-8), 'the tree 8 m behind you throws its shadow forward into view: kept as a caster');
  assert.ok(!near.includes(-40), 'the tree 40 m behind you: its shadow ends behind you, not drawn');
  lod.options.shadowInView = false;
  lod.update({ camera: camera(), shadowCamera: sun, shadowBox: 42, far: 300, force: true });
  const near2 = Array.from({ length: f.near[0].count }, (_, k) => zOf(f.near[0], k));
  assert.ok(near2.includes(-40), 'without the shadow-in-view test every caster in the box is kept');
});

test('it only sorts again after a move, a turn or a while', () => {
  const f = forest(), lod = createForestLod({ near: 55, band: 6, every: 0.5 });
  lod.add(f);
  const c = camera();
  lod.update({ camera: c, dt: 0.016 });
  const n0 = lod.stats.sorts;
  lod.update({ camera: c, dt: 0.016 });
  assert.equal(lod.stats.sorts, n0, 'still camera: no new sort');
  c.position.z += 3; c.updateMatrixWorld();
  lod.update({ camera: c, dt: 0.016 });
  assert.equal(lod.stats.sorts, n0 + 1, 'moved 3 m: sorted');
});

test('sizeCull: a small bush goes before a big tree at the same distance', () => {
  const mk = () => new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 2);
  const items = [{ x: 0, z: 120, cy: 1.5, r: 1.8, h: 3, matrix: new THREE.Matrix4().makeTranslation(0, 0, 120) }, { x: 3, z: 120, cy: 12, r: 14, h: 24, matrix: new THREE.Matrix4().makeTranslation(3, 0, 120) }];
  const near = [mk()], far = [mk()];
  const lod = createForestLod({ near: 55, band: 6, sizeCull: 30 });
  lod.add({ items, near, far });
  const st = lod.update({ camera: camera(), far: 300 });
  assert.equal(st.far, 1, 'only the oak is drawn at 120 m');
  assert.equal(st.gone, 1, 'the 3 m bush (drawn to 90 m) is not');
});
