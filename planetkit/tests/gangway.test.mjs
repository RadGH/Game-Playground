// Planet Kit: the ship's hatch door and telescoping gangway (js/gangway.js + js/shipmodel.js). No browser.
//   node --test planetkit/tests/gangway.test.mjs
// The tip rests on the ground (flat, lower, higher, water); the drawn plank tops ARE the walking surface (rampY) to 1 mm;
// the painted door is cut out of the hull whole; stowed, the planks sit under the step; the step-out path is continuous.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { shipFromData } = await import('../js/shipmodel.js');
const { GANGWAY: G, fitRamp, rampY, gangwayPose, stepOutPath, pathLength, qrot, toWorld, toModel, rampFoot } = await import('../js/gangway.js');

const M = new URL('../models/', import.meta.url);
const J = JSON.parse(readFileSync(new URL('ship.json', M), 'utf8'));
const B = readFileSync(new URL(J.bin, M));
const ship = () => shipFromData(J, B.buffer.slice(B.byteOffset, B.byteOffset + B.byteLength));

test('the tip rests on the ground: flat, lower, higher, sloping', () => {
  for (const [name, gy] of [['flat', () => 0], ['lower', () => -0.8], ['higher', () => 0.7], ['slope', x => (x - 3) * 0.2]]) {
    const f = fitRamp(gy);
    assert.ok(f.err < 0.01, `${name}: tip ${f.tip[1].toFixed(3)} vs ground ${gy(f.tip[0]).toFixed(3)}`);
    assert.ok(f.angle > 0.03 && f.angle < 1.0, `${name}: slope ${f.angle}`);
    assert.ok(f.tip[0] > 3.4, `${name}: the tip clears the hull and the hatch (x ${f.tip[0]})`);
  }
  const flat = fitRamp(() => 0);
  assert.ok(Math.abs(flat.angle - G.angleBest) < 0.03, 'on flat ground it takes its preferred ~26° slope');
});

test('the drawn plank tops are the walking surface (rampY) to 1 mm', () => {
  const s = ship(), gw = s.group.userData.ship.gangway;
  for (const gy of [() => 0, () => -0.6, x => (x - 3) * 0.15]) {
    const fit = fitRamp(gy);
    gw.set(1, fit); s.group.updateMatrixWorld(true);
    let n = 0;
    gw.planks.forEach((p, k) => {
      // (where plank k−1's end hangs over it, the walking surface is plank k−1: start past that)
      const from = k ? (k - 1) * fit.st + G.len + G.thick * Math.tan(fit.angle) + 0.02 : 0.02, to = k * fit.st + G.len - 0.02;
      for (let i = 0; i <= 8; i++) {
        const sx = from + (to - from) * i / 8 - k * fit.st;          // along this plank (its own x)
        for (const z of [-0.3 + 0.02 * k, 0, 0.3 - 0.02 * k]) {
          const w = new THREE.Vector3(sx, 0, z).applyMatrix4(p.matrixWorld);
          const y = rampY(fit, w.x, w.z);
          assert.ok(y != null, `plank ${k} at ${w.x.toFixed(2)}: on the ramp`);
          assert.ok(Math.abs(y - w.y) < 0.001, `plank ${k} s ${sx.toFixed(2)}: drawn ${w.y.toFixed(4)} vs walked ${y.toFixed(4)}`);
          n++;
        }
      }
    });
    assert.ok(n > 80);
    // the tip of the last plank is where fitRamp says
    const last = gw.planks[G.planks - 1], tip = new THREE.Vector3(G.len, 0, 0).applyMatrix4(last.matrixWorld);
    assert.ok(Math.hypot(tip.x - fit.tip[0], tip.y - fit.tip[1]) < 0.001);
  }
  assert.equal(rampY(fitRamp(() => 0), 2.0, 1.6), null, 'beside the step: not on it');
  assert.equal(rampY(fitRamp(() => 0), 2.0, 1.0), G.step.top, 'on the step');
});

test('the door is cut out whole; shut, everything sits where it did', () => {
  const s = ship(), gw = s.group.userData.ship.gangway, hull = s.userData?.mesh || s.group.userData.ship.mesh;
  const doorTris = gw.door.children[0].geometry.index.count / 3;
  assert.ok(doorTris > 200 && doorTris < 400, `door triangles ${doorTris}`);
  assert.equal(hull.geometry.index.count / 3 + doorTris, J.tris, 'no triangle lost or doubled');
  // shut: the door is in place, the doorway hidden, the planks under the step (between the hull and the step's edge)
  gw.set(0, null); s.group.updateMatrixWorld(true);
  assert.equal(gw.door.rotation.y, 0); assert.equal(gw.doorway.visible, false);
  const box = new THREE.Box3().setFromObject(gw.pivot);
  assert.ok(box.max.y <= G.step.top - 0.1 + 1e-6 && box.min.y >= 1.5, `stowed planks y ${box.min.y.toFixed(2)}…${box.max.y.toFixed(2)}`);
  assert.ok(box.min.x > 1.4 && box.max.x <= G.pivot[0] + 1e-6, `stowed planks x ${box.min.x.toFixed(2)}…${box.max.x.toFixed(2)}`);
  // open: the door swung out of the walking lane (the path at z = 1.0 ± 0.35)
  gw.set(1, fitRamp(() => 0)); s.group.updateMatrixWorld(true);
  const dm = gw.door.children[0], di = dm.geometry.index.array, dpos = dm.geometry.attributes.position, db = new THREE.Box3();
  for (const i of di) db.expandByPoint(new THREE.Vector3().fromBufferAttribute(dpos, i).applyMatrix4(dm.matrixWorld));
  assert.ok(db.max.z < G.pivot[2] - 0.3, `open door reaches z ${db.max.z.toFixed(2)}`);
  // halfway through, the swing passes straight down: still above the ground
  const half = gangwayPose(0.5, fitRamp(() => 0)); gw.set(0.5, fitRamp(() => 0)); s.group.updateMatrixWorld(true);
  assert.ok(new THREE.Box3().setFromObject(gw.pivot).min.y > 0.4, 'swinging, the planks stay off flat ground'); void half;
});

test('the step-out path: continuous, down to the ground, ~5 m', () => {
  const fit = fitRamp(() => 0), path = stepOutPath(fit, () => 0);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    assert.ok(Math.hypot(b[0] - a[0], b[2] - a[2]) < 0.75 && Math.abs(b[1] - a[1]) < 0.35, `step ${i}`);
    if (i > 4 && i < path.length - 1) assert.ok(Math.abs(rampY(fit, b[0], b[2]) - b[1]) < 0.001, `path point ${i} on the planks`);
  }
  assert.ok(Math.abs(path.at(-1)[1]) < 1e-9);
  const L = pathLength(path); assert.ok(L > 4 && L < 6.5, `length ${L}`);
  assert.deepEqual(rampFoot(fit).map(v => +v.toFixed(6)), [+(fit.tip[0] + 0.7).toFixed(6), +fit.tip[1].toFixed(6), G.pivot[2]]);
});

test('the ship frame: model ↔ world', () => {
  const q = [0, Math.sin(Math.PI / 4), 0, Math.cos(Math.PI / 4)];       // 90° about y: +z → +x
  const r = qrot(q, [0, 0, 1]); assert.ok(Math.abs(r[0] - 1) < 1e-9 && Math.abs(r[2]) < 1e-9);
  const q2 = [0.1, 0.7, -0.3, 0.64], l = Math.hypot(...q2), qn = q2.map(v => v / l), rel = [10, 600000, -4];
  const p = [2.4, 1.55, 1.0], back = toModel(qn, rel, toWorld(qn, rel, p));
  assert.ok(Math.hypot(back[0] - p[0], back[1] - p[1], back[2] - p[2]) < 1e-6);
});
