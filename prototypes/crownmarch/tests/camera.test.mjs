// The strategy camera's maths (js/client/camera.js): W is screen north at every turn, panning, turning, zooming toward
// the cursor, the angle tipping toward the horizon when close, and screen ↔ ground round trips.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCamState, pan, turn, zoom, eyeOf, project, rayOf, rayGround, forwardOf, pitchOf } from '../js/client/camera.js';

const flat = () => 0;
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

test('W (pan up the screen) moves the look point straight up the screen at every camera turn', () => {
  for (let a = -Math.PI; a < Math.PI; a += Math.PI / 12) {
    const cam = createCamState({ x: 0, z: 0, yaw: a, dist: 80 });
    const marker = [0, 0, 0];                       // a thing on the ground at the old look point
    const before = project(cam, 0, 45, 1.6, marker);
    pan(cam, 0, 10);                                // W
    const after = project(cam, 0, 45, 1.6, marker);
    // the camera moved up the screen, so a thing on the ground slides DOWN the screen and not sideways
    assert.ok(after[1] < before[1] - 0.05, `turn ${a.toFixed(2)}: moved ${after[1] - before[1]}`);
    assert.ok(Math.abs(after[0] - before[0]) < 1e-6, `turn ${a.toFixed(2)}: sideways ${after[0] - before[0]}`);
  }
});

test('turn 0 looks north (-z): W moves the look point north, D east', () => {
  const cam = createCamState({ x: 0, z: 0, yaw: 0, dist: 80 });
  pan(cam, 0, 5); assert.ok(near(cam.x, 0) && near(cam.z, -5));
  pan(cam, 5, 0); assert.ok(near(cam.x, 5) && near(cam.z, -5));
  assert.deepEqual(forwardOf(0).map(v => Math.round(v)), [0, -1]);
});

test('turning keeps the look point and moves the eye round it', () => {
  const cam = createCamState({ x: 10, z: 20, yaw: 0, dist: 60 });
  const e0 = eyeOf(cam);
  turn(cam, Math.PI / 2);
  const e1 = eyeOf(cam);
  assert.equal(cam.x, 10); assert.equal(cam.z, 20);
  assert.ok(near(Math.hypot(e0[0] - 10, e0[2] - 20), Math.hypot(e1[0] - 10, e1[2] - 20), 1e-6));
  assert.ok(!near(e0[0], e1[0], 1));
});

test('zoom keeps to its limits, and toward a point keeps that point where it was', () => {
  const cam = createCamState({ x: 0, z: 0, yaw: 0.3, dist: 100 }, { minDist: 20, maxDist: 300 });
  zoom(cam, 100); assert.equal(cam.dist, 300);
  zoom(cam, 0.001); assert.equal(cam.dist, 20);
  const c2 = createCamState({ x: 0, z: 0, yaw: 0, dist: 100 });
  zoom(c2, 0.5, [40, 0]);
  assert.ok(near(c2.x, 20), 'half way to the point at half the distance');
});

test('close in, the camera looks more along the ground; far out, more down', () => {
  const cam = createCamState({ dist: 22 }, { minDist: 22, maxDist: 300, pitch: 54, pitchClose: 40 });
  const lo = pitchOf(cam); cam.dist = 300; const hi = pitchOf(cam);
  assert.ok(near(lo * 180 / Math.PI, 40, 1e-6)); assert.ok(near(hi * 180 / Math.PI, 54, 1e-6));
});

test('screen centre ray hits the look point; a projected ground point casts back to itself', () => {
  const cam = createCamState({ x: 12, z: -30, yaw: 1.1, dist: 90 });
  const g = rayGround(rayOf(cam, 0, 45, 1.5, 0, 0), flat);
  assert.ok(near(g[0], 12, 0.01) && near(g[2], -30, 0.01));
  const p = [40, 0, -10], s = project(cam, 0, 45, 1.5, p);
  const back = rayGround(rayOf(cam, 0, 45, 1.5, s[0], s[1]), flat);
  assert.ok(near(back[0], 40, 0.01) && near(back[2], -10, 0.01));
});

test('the look point stays on the map', () => {
  const cam = createCamState({ x: 0, z: 0 }, { bounds: 780 });
  pan(cam, 5000, 0); assert.equal(cam.x, 780);
});
