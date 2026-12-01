// The ranger's walking and the hero cameras: pure maths (js/play-maths.js). node --test biome-styles/tests/play.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dampK, damp, dampAngle, wrapAngle, deadzone, keyMove, padRead, moveWorld, yawOf, pushOut, keepIn, boomLength, boomFollow, orbitDir, separate, headBob } from '../js/play-maths.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);

test('damping is the same at any frame rate (the jitter rule)', () => {
  const run = (fps, secs) => { let v = 0; for (let i = 0; i < fps * secs; i++) v = damp(v, 10, 6, 1 / fps); return v; };
  const closed = 10 * (1 - Math.exp(-6 * 0.5));
  near(run(30, 0.5), closed, 1e-9); near(run(60, 0.5), closed, 1e-9); near(run(144, 0.5), closed, 1e-9);
  // an uneven frame rhythm lands on the same spot too
  let v = 0; for (const dt of [0.004, 0.03, 0.016, 0.05, 0.1, 0.3]) v = damp(v, 10, 6, dt); near(v, closed, 1e-9);
  near(dampK(6, 0), 0); assert.ok(dampK(6, 100) <= 1); assert.ok(dampK(6, -1) === 0);
});

test('angles ease the short way round', () => {
  near(Math.abs(wrapAngle(Math.PI * 3)), Math.PI, 1e-9); near(wrapAngle(-Math.PI * 0.5), -Math.PI * 0.5);
  const a = dampAngle(3.0, -3.0, 1000, 1);        // 3.0 → -3.0 is 0.28 rad across the back, not 6 rad round the front
  near(wrapAngle(a), -3.0, 1e-6);
  const half = dampAngle(3.0, -3.0, Math.log(2), 1);
  near(wrapAngle(half), wrapAngle(3.0 + (2 * Math.PI - 6) / 2), 1e-9);
});

test('stick dead zone: nothing inside, full at the rim, smooth in between', () => {
  assert.deepEqual(deadzone(0.1, 0.1), [0, 0]);
  const [x] = deadzone(1, 0); near(x, 1);
  const [a] = deadzone(0.19, 0); assert.ok(a > 0 && a < 0.05);
  const [dx, dy] = deadzone(1, 1); near(Math.hypot(dx, dy), 1);
});

test('keys: W / arrows forward, A / D sideways, a diagonal is not faster, Shift runs', () => {
  assert.deepEqual(keyMove(new Set(['KeyW'])), { fwd: 1, side: 0, run: false });
  assert.deepEqual(keyMove(new Set(['ArrowDown'])), { fwd: -1, side: 0, run: false });
  assert.equal(keyMove(new Set(['KeyD'])).side, 1); assert.equal(keyMove(new Set(['ArrowLeft'])).side, -1);
  const d = keyMove(new Set(['KeyW', 'KeyD', 'ShiftLeft'])); near(Math.hypot(d.fwd, d.side), 1); assert.equal(d.run, true);
  assert.deepEqual(keyMove(new Set(['KeyW', 'KeyS'])), { fwd: 0, side: 0, run: false });
});

test('gamepad: left stick up = forward, right stick looks, stick click runs, Y swaps', () => {
  const p = padRead([0, -1, 0.9, 0], [...Array(16)].map((_, i) => ({ pressed: i === 10 || i === 3, value: 0 })));
  near(p.fwd, 1); near(p.side, 0); assert.ok(p.lookX > 0.8); assert.equal(p.runPress, true); assert.equal(p.swapPress, true);
  const q = padRead([0.05, 0.05, 0, 0], []); assert.equal(q.fwd + q.side, 0); assert.equal(q.runPress, false);
});

test('moving is camera-relative: forward is away from the camera, D is screen-right', () => {
  let [x, z] = moveWorld(1, 0, 0); near(x, 0); near(z, -1);          // yaw 0 looks down -z
  [x, z] = moveWorld(0, 1, 0); near(x, 1); near(z, 0);                // right = +x on screen
  [x, z] = moveWorld(1, 0, Math.PI / 2); near(x, -1); near(z, 0);     // turned left a quarter: forward is -x
  [x, z] = moveWorld(0, 1, Math.PI / 2); near(x, 0); near(z, -1);
  for (const yaw of [0, 1, -2, 3]) { const [a, b] = moveWorld(1, 0, yaw); near(wrapAngle(yawOf(a, b) - yaw), 0, 1e-9); }
  // the camera offset for a yaw sits BEHIND the forward direction
  const [ox, , oz] = orbitDir(0.7, 0); const [fx, fz] = moveWorld(1, 0, 0.7); near(ox * fx + oz * fz, -1, 1e-9);
});

test('push-out slides a body out of trunks and rocks, leaves it alone when clear', () => {
  const cols = [{ x: 0, z: 0, r: 1 }];
  const [x, z] = pushOut(0.5, 0, 0.4, cols); near(Math.hypot(x, z), 1.4); near(z, 0);
  assert.deepEqual(pushOut(3, 0, 0.4, cols), [3, 0]);
  // wedged between two rocks: it ends clear of both
  const two = [{ x: -1, z: 0, r: 1 }, { x: 1.2, z: 0, r: 1 }];
  const [a, b] = pushOut(0.1, 0.05, 0.3, two, 40);
  for (const c of two) assert.ok(Math.hypot(a - c.x, b - c.z) >= c.r + 0.3 - 1e-6);
  assert.deepEqual(keepIn(100, -100, 60), [60, -60]);
});

test('third-person boom: shortened by a trunk behind the hero and by a hill, full length when clear', () => {
  const flat = () => 0;
  const pivot = [0, 1.6, 0], dir = orbitDir(0, 0.2);                   // camera goes toward +z, a little up
  near(boomLength(pivot, dir, 5, [], flat), 5);
  const tree = [{ x: 0, z: 2.5, r: 0.4, h: 8 }];
  const d = boomLength(pivot, dir, 5, tree, flat);
  assert.ok(d < 2.5 - 0.4 && d > 1.4, 'stops in front of the trunk: ' + d);
  // a short rock the boom passes over is not a hit
  near(boomLength(pivot, orbitDir(0, 0.6), 5, [{ x: 0, z: 3, r: 0.5, h: 0.5 }], flat), 5);
  // a hill rising behind
  const hill = (x, z) => Math.max(0, (z - 1) * 1.2);
  const h = boomLength(pivot, dir, 5, [], hill);
  assert.ok(h < 5, 'hill shortens: ' + h);
  const t = h, y = pivot[1] + dir[1] * t, z = dir[2] * t; assert.ok(y >= hill(0, z) + 0.29, 'lens above the hill');
  // the hero standing against a trunk (pivot inside it) doesn't collapse the boom
  near(boomLength(pivot, dir, 5, [{ x: 0, z: 0, r: 0.5, h: 5 }], flat), 5);
  // never shorter than min
  assert.ok(boomLength(pivot, dir, 5, [{ x: 0, z: 0.8, r: 0.5, h: 5 }], flat, { min: 0.6 }) >= 0.6);
});

test('the boom snaps in at once (never sits inside a tree) and eases back out', () => {
  assert.equal(boomFollow(5, 2, 1 / 60), 2);
  const out = boomFollow(2, 5, 1 / 60); assert.ok(out > 2 && out < 2.2);
});

test('separation keeps animals apart; the hero is never pushed', () => {
  const b = separate([{ x: 0, z: 0, r: 1, fixed: true }, { x: 0.5, z: 0, r: 1 }, { x: 0.6, z: 0.1, r: 1 }]);
  near(b[0].x, 0); near(b[0].z, 0);
  assert.ok(Math.hypot(b[1].x, b[1].z) >= 1.5);
  const two = separate([{ x: 0, z: 0, r: 1 }, { x: 1, z: 0, r: 1 }]); near(two[1].x - two[0].x, 2); near(two[0].x, -0.5);
});

test('head bob is small and vanishes when off', () => {
  for (let p = 0; p < 7; p += 0.3) { const [s, u] = headBob(p, 1); assert.ok(Math.abs(s) < 0.03 && Math.abs(u) < 0.04); }
  assert.deepEqual(headBob(1.2, 0).map(v => Math.abs(v)), [0, 0]);
});
