// Realm Kit R8 (2026-12-11, for Farhaul): the walker's speeds are an option (createControls({ speeds }), ctl.setSpeeds).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../vendor/three/three.module.js';
import { createControls, WALKER_SPEEDS } from '../js/controls.js';

// a flat, dry realm 4 km across
const realm = { size: 4096, groundAt: () => 10, heightAt: () => 10, waterAt: () => null, planH: () => 10 };
const run = (ctl, secs, inp = {}) => { for (let t = 0; t < secs; t += 1 / 60) ctl.update(1 / 60, { move: [0, 1], lift: 0, look: [0, 0], zoom: 0, jump: false, walk: false, ...inp }); };
const walker = speeds => { const ctl = createControls({ THREE, camera: new THREE.PerspectiveCamera(), realm, speeds }); ctl.setMode('walk', [2000, 2000]); return ctl; };

test('the default walker runs at WALKER_SPEEDS.run (unchanged for the review page)', () => {
  const ctl = walker(null);
  run(ctl, 2);
  assert.ok(Math.abs(ctl.walker.speed - WALKER_SPEEDS.run) < 0.05, `${ctl.walker.speed}`);
  assert.deepEqual(ctl.speeds, { ...WALKER_SPEEDS });
});

test('a game sets its own run and walk speeds, and can change them later', () => {
  const ctl = walker({ run: 5.5, walk: 2.4 });
  run(ctl, 2);
  assert.ok(Math.abs(ctl.walker.speed - 5.5) < 0.05, `${ctl.walker.speed}`);
  run(ctl, 2, { walk: true });
  assert.ok(Math.abs(ctl.walker.speed - 2.4) < 0.05, `${ctl.walker.speed}`);
  ctl.setSpeeds({ run: 7, walk: -1 });       // a bad number is ignored
  run(ctl, 2);
  assert.ok(Math.abs(ctl.walker.speed - 7) < 0.05);
  assert.equal(ctl.speeds.walk, 2.4);
  // moved the right distance north (W = -z with the camera turned north)
  const z0 = ctl.walker.z; run(ctl, 1);
  assert.ok(Math.abs((z0 - ctl.walker.z) - 7) < 0.2, `${z0 - ctl.walker.z}`);
});
