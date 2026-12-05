// M4 on foot: the drawn ground (js/drawnground.js) and the walker (js/walk.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makePlanetPass } from '../js/planetpass.js';
import { launchSite } from '../js/spot.js';
import { buildPatch } from '../js/chunk.js';
import { createDrawnGround } from '../js/drawnground.js';
import { cubeToFace, sphereToCube } from '../js/sphere.js';

const P = BODIES.planet, gen = makePlanetGen(P), pass = makePlanetPass(gen); gen.setFeatures(pass);
const site = launchSite(gen, pass);
const N = 32, L = 16;

test('the drawn ground: the same flat triangles the ground mesh draws (to 1 mm)', () => {
  const ground = createDrawnGround(gen, { N, maxLevel: L });
  // the patch under the launch pad at level 16, built exactly as the workers build it
  const fu = cubeToFace(sphereToCube(site.dir)), n = 2 ** L;
  const node = { f: fu.f, level: L, i: Math.floor((fu.u + 1) / 2 * n), j: Math.floor((fu.v + 1) / 2 * n) };
  const p = buildPatch(gen, node, N);
  const V = N + 1, at = (a, b) => { const k = (b * V + a) * 3; return [p.center[0] + p.position[k], p.center[1] + p.position[k + 1], p.center[2] + p.position[k + 2]]; };
  let worst = 0, worstSmooth = 0;
  for (let b = 0; b < N; b += 3) for (let a = 0; a < N; a += 3) {
    // a point inside each of the cell's two triangles, from the patch's own vertices (float32 positions)
    for (const [w0, w1, w2, T] of [[0.2, 0.5, 0.3, [at(a, b), at(a + 1, b), at(a + 1, b + 1)]], [0.3, 0.3, 0.4, [at(a, b), at(a + 1, b + 1), at(a, b + 1)]]]) {
      const q = [0, 1, 2].map(k => T[0][k] * w0 + T[1][k] * w1 + T[2][k] * w2), l = Math.hypot(...q), d = q.map(v => v / l);
      const h = ground.heightAt(d);
      worst = Math.max(worst, Math.abs(h - (l - P.radius)));
      worstSmooth = Math.max(worstSmooth, Math.abs(Math.max(0, gen.heightAt(d, 0.45)) - (l - P.radius)));
    }
  }
  assert.ok(worst < 0.002, `drawn ground off the mesh by ${worst} m`);
  assert.ok(worstSmooth > worst, `(the smooth generator height is ${worstSmooth.toFixed(3)} m off the triangles)`);
});

import { createWalker, localAxes, WALK } from '../js/walk.js';
const R0 = 600000;
const flat = () => 10;
const run = (w, secs, inp, t0 = 0) => { for (let k = 0; k < secs * 60; k++) w.step(1 / 60, inp, t0 + k / 60); return w.state; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('the walker: walks and runs at its speeds on the drawn ground, turns to face the way it goes, jumps and lands', () => {
  const w = createWalker({ R: R0, ground: flat });
  w.place([0, 0, 1], 0);
  const p0 = w.state.pos.slice();
  run(w, 2, { fwd: 1, yaw: 0 });
  assert.ok(Math.abs(w.state.speed - WALK.walk) < 0.05, 'walks at 1.6 m/s');
  assert.ok(Math.abs(Math.hypot(...w.state.pos) - (R0 + 10)) < 1e-6, 'feet on the ground');
  const p1 = w.state.pos.slice(); run(w, 1, { fwd: 1, yaw: 0, run: true });
  assert.ok(dist(p1, w.state.pos) > 4, 'runs');
  run(w, 1, { right: 1, yaw: 0 });
  assert.ok(Math.abs(w.state.heading - Math.PI / 2) < 0.05, 'faces east when going east');
  w.step(1 / 60, { jump: true }); let top = 0;
  for (let k = 0; k < 90; k++) { w.step(1 / 60, {}); top = Math.max(top, Math.hypot(...w.state.pos) - R0 - 10); }
  assert.ok(top > 0.7 && top < 1.1 && w.state.grounded, `jumps ~0.9 m and lands (${top.toFixed(2)})`);
  assert.ok(dist(p0, w.state.pos) > 5);
});

test('the walker: trees and walls stop it, a high step stops it, a low one is climbed; it stands on a deck over a river', () => {
  // a tree 3 m north of the start
  const start = [0, 0, 1], A = localAxes(start.map(v => v * R0));
  const tree = { kind: 'circle', c: [0, 1, 2].map(k => A.up[k] * (R0 + 10) + A.north[k] * 3), r: 0.5, top: 20 };
  const w = createWalker({ R: R0, ground: flat, colliders: () => [tree] });
  w.place(start, 0); run(w, 4, { fwd: 1, yaw: 0 });
  const along = dot3(w.state.pos.map((v, k) => v - start[k] * (R0 + 10)), A.north);
  assert.ok(along < 3 - 0.5 - WALK.radius + 0.02 && along > 1.5, `stopped by the trunk (${along.toFixed(2)} m)`);
  // a 1 m wall-step 2 m east: stops; a 0.3 m kerb: climbed
  for (const [hgt, climbs] of [[1.0, false], [0.3, true]]) {
    const g = d => (dot3(d, A.east) * R0 > 2 ? 10 + hgt : 10);
    const v = createWalker({ R: R0, ground: g }); v.place(start, 0); run(v, 3, { right: 1, yaw: 0 });
    const e = dot3(v.state.pos.map((x, k) => x - start[k] * (R0 + 10)), A.east);
    assert.equal(e > 2, climbs, `${hgt} m step ${climbs ? 'climbed' : 'stops'} (${e.toFixed(2)})`);
  }
  // a river 4 m deep under a deck 3 m over the water: the walker stays on the deck
  const riv = d => (Math.abs(dot3(d, A.east) * R0) < 6 ? 4 : 10);
  const deck = d => (Math.abs(dot3(d, A.north) * R0) < 2 ? 12 : null);
  const b = createWalker({ R: R0, ground: riv, deck, water: d => (Math.abs(dot3(d, A.east) * R0) < 6 ? { level: 9, kind: 'river' } : null) });
  b.place([0, 1, 2].map(k => start[k] - A.east[k] * 10 / R0), Math.PI / 2); run(b, 12, { right: 1, yaw: 0 });
  const eb = dot3(b.state.pos.map((x, k) => x - start[k] * (R0 + 10)), A.east);
  assert.ok(eb > 8, `crossed the river (${eb.toFixed(1)})`);
  const b2 = createWalker({ R: R0, ground: riv, deck, water: d => (Math.abs(dot3(d, A.east) * R0) < 6 ? { level: 9, kind: 'river' } : null) });
  b2.place([0, 1, 2].map(k => start[k] - A.east[k] * 10 / R0), Math.PI / 2);
  let lowest = Infinity; for (let k = 0; k < 600; k++) { b2.step(1 / 60, { right: 1, yaw: 0 }); lowest = Math.min(lowest, Math.hypot(...b2.state.pos) - R0); }
  assert.ok(lowest > 9.9, `never dropped off the deck into the river (${lowest.toFixed(2)})`);
});

test('the walker: wades in shallow water (slower), swims in deep water with the head out, no jumping there', () => {
  const start = [0, 0, 1], A = localAxes(start.map(v => v * R0));
  const ground = d => 10 - Math.max(0, dot3(d, A.north) * R0 - 3) * 0.5;          // a beach going down north
  const w = createWalker({ R: R0, ground, water: () => ({ level: 10.1, kind: 'sea' }) });
  w.place(start, 0);
  let sawWade = false, wadeSpeed = 0;
  for (let k = 0; k < 600; k++) { w.step(1 / 60, { fwd: 1, yaw: 0 }); if (w.state.wade > 0.3 && w.state.swim === 0) { sawWade = true; wadeSpeed = w.state.speed; } }
  assert.ok(sawWade && wadeSpeed < WALK.walk * 0.95, 'waded, slower');
  assert.equal(w.state.swim, 1, 'swimming out there');
  const feet = Math.hypot(...w.state.pos) - R0;
  assert.ok(Math.abs(feet - (10.1 - WALK.float)) < 0.05, `floats with the head out (feet ${feet.toFixed(2)})`);
  w.step(1 / 60, { jump: true }); w.step(1 / 60, {});
  assert.ok(Math.abs(Math.hypot(...w.state.pos) - R0 - feet) < 0.05, 'no jump in water');
});
function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
