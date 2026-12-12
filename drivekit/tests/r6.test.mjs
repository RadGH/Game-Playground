// R6 (owner 2026-12-11: "vehicles get stuck inside trees"). Causes found: (1) Realm Kit's trunk posts were h × 0.022,
// 1.5–7× thinner than Tree Kit draws them (realmkit trees3d.js trunkOf now measures the drawn trunk); (2) Jolt's wheels
// only touch the ground under them, so a trunk between the rover's hull and a tyre's outer face went through the tyre
// (wheel guards); (3) the wheels' ground test saw the trunk posts and climbed them (posts on their own layer); (4) a
// flip-back or spawn checked a circle of the half-width round the middle, so a trunk under the bonnet passed; (5) a
// trunk whose tile arrived after the vehicle stood there became a post THROUGH the body.
//   node --test drivekit/tests/r6.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrive, rotate } from '../js/drive.js';
import { wheelGuards, wheelList, sagOf } from '../js/vehicle.js';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { modelSpec } = await import('../../vehiclekit/js/spec.js');

const FAR = [30000, -22000], flat = { heightAt: () => 250 };
const run = (d, s, each) => { for (let i = 0; i < Math.round(s * 60); i++) { d.step(1 / 60); each?.(i); } };
const yawOf = q => { const f = rotate(q, [0, 0, 1]); return Math.atan2(f[0], f[2]); };
/** How far a trunk reaches into a vehicle's box (model frame, flat): > 0 = inside by that much. */
function into(v, t) {
  const yaw = yawOf(v.state.quat), c = Math.cos(yaw), s = Math.sin(yaw), rx = t.x - v.state.pos[0], rz = t.z - v.state.pos[2];
  const mx = rx * c - rz * s, mz = rx * s + rz * c, d = v.spec.dims;
  return t.r - Math.hypot(Math.max(0, Math.abs(mx) - d.width / 2), Math.max(0, Math.abs(mz) - d.length / 2));
}

test('a thin trunk in line with a tyre: the vehicle stops or glances off, never through the wheel or the body', async () => {
  for (const model of ['rover', 'jeep']) for (const off of [0, 0.7, 0.95]) {
    const t = { x: FAR[0] + off, z: FAR[1] + 40, r: 0.25 };
    const d = await createDrive({ ground: flat, trees: (x, z, r) => (Math.hypot(t.x - x, t.z - z) < r ? [[t.x, t.z, t.r]] : []) });
    const v = d.addVehicle(model, null, { at: FAR, yaw: 0 });
    d.enter(v, 'me', 0); run(d, 1);
    let deepest = -9;
    run(d, 9, () => { v.drive({ throttle: 1, steer: 0, handbrake: 0 }); if (d.tilt(v) < 8) deepest = Math.max(deepest, into(v, t)); });
    // the drawn box is a little bigger than the collider (the rover's nose 0.15 m): within 0.2 m of touching
    assert.ok(deepest < 0.2, `${model} offset ${off}: the trunk reached ${deepest.toFixed(2)} m into the vehicle`);
    d.dispose();
  }
});

test('wheel guards: only where a tyre sticks out of the hull, and above the ground with the spring fully squeezed', () => {
  return import('../js/drive.js').then(({ PRESETS }) => {
    const rover = PRESETS.rover, sp = modelSpec(rover.model), rw = wheelList(rover, sp), g = wheelGuards(rover, rw, 9.81, sp.dims);
    assert.ok(g.length >= 6, 'a guard over each rover tyre (+ strips between, bumper plates)');
    let ground = -Infinity;
    for (const [i, w] of rw.entries()) {
      const s = rover.axles[w.axle].suspension, sag = Math.min(s.max - s.min, sagOf(s.frequency));
      ground = Math.max(ground, w.at[1] + (s.max - sag) - s.min - w.r);
      assert.ok(Math.abs(g[i].at[0]) + g[i].half[0] >= Math.abs(w.at[0]) + w.width / 2 - 1e-6, 'reaches the tyre outer face');
    }
    for (const o of g) assert.ok(o.at[1] - o.half[1] > ground + 0.05, 'never drags on the ground (spring fully squeezed)');
    const jeep = PRESETS.jeep;
    assert.ok(wheelGuards(jeep, wheelList(jeep, modelSpec(jeep.model))).length <= 4);
  });
});

test('a trunk that appears inside a parked vehicle moves the vehicle out to clear ground', async () => {
  let showAt = 1e9, steps = 0;
  const t = { x: FAR[0] + 0.3, z: FAR[1] + 1.0, r: 0.5 };
  const d = await createDrive({ ground: flat, trees: (x, z, r) => (steps > showAt && Math.hypot(t.x - x, t.z - z) < r ? [[t.x, t.z, t.r]] : []) });
  const v = d.addVehicle('jeep', null, { at: FAR, yaw: 0.3 });
  d.enter(v, 'me', 0);
  run(d, 1, () => steps++);
  showAt = steps;                                   // its tile "arrives" now
  run(d, 2, () => steps++);
  assert.ok(d.stats.unstuck >= 1, 'moved out');
  assert.ok(into(v, t) < 0, `clear of the trunk (${into(v, t).toFixed(2)} m)`);
  d.dispose();
});

test('flip back upright and spawn spots check the whole footprint (a trunk under the bonnet is not clear)', async () => {
  const t = { x: FAR[0], z: FAR[1] + 1.6, r: 0.45 };   // in front of the middle: outside a half-width circle, inside the bonnet
  const d = await createDrive({ ground: flat, trees: (x, z, r) => (Math.hypot(t.x - x, t.z - z) < r + 3 ? [[t.x, t.z, t.r]] : []) });
  assert.equal(d.footClear(FAR[0], FAR[1], 0, 'jeep'), 'a tree');
  assert.equal(d.footClear(FAR[0], FAR[1] - 6, 0, 'jeep'), null);
  const v = d.addVehicle('jeep', null, { at: [FAR[0], FAR[1] - 8], yaw: 0 });
  run(d, 1);
  // put it (as if fallen) where the trunk is under its bonnet, then right it
  v.place([FAR[0], 250.4, FAR[1]], 0);
  const r = d.right(v, { force: true });
  assert.ok(r.ok);
  run(d, 1);
  assert.ok(into(v, t) < 0, `righted clear of the trunk (${into(v, t).toFixed(2)} m)`);
  d.dispose();
});

// R6 (owner: "Feet stick out of the jeep"): the sitting clips are for a chair; these seats are 10–15 cm over the floor,
// so the feet went 0.45 m through it (and a hip-sheathed sword hung under the jeep). Feet rest on the floor now.
test('every seat has feet on the vehicle floor, ahead of the seat (jeep and rover)', async () => {
  const { createSeats } = await import('../js/seats.js');
  const { PRESETS } = await import('../js/drive.js');
  for (const id of ['jeep', 'rover']) {
    const spec = modelSpec(PRESETS[id].model), S = createSeats(PRESETS[id], spec), drv = spec.sockets.seats.find(s => s.feet);
    for (const s of S.list) {
      assert.equal(s.feet.length, 2);
      for (const f of s.feet) {
        assert.ok(Math.abs(f[1] - drv.feet[0][1]) < 0.02, `${id} seat ${s.i}: feet on the floor (${f[1]})`);
        assert.ok(f[2] > s.at[2] + 0.3 && f[2] < s.at[2] + 0.8, `${id} seat ${s.i}: feet ahead of the seat`);
        assert.ok(Math.abs(f[0]) < spec.dims.width / 2 - 0.2, 'inside the body sideways');
      }
      assert.ok(s.feet[0][0] > s.feet[1][0], 'left foot on the left (+x)');
    }
  }
});

test('two-bone leg IK puts the ankle on the target and bends the knee toward the pole', async () => {
  const THREE = await import('three');
  const { twoBoneIK } = await import('../js/riders.js');
  const hip = new THREE.Bone(), knee = new THREE.Bone(), ankle = new THREE.Bone(), root = new THREE.Group();
  root.add(hip); hip.add(knee); knee.add(ankle);
  hip.position.set(0, 0.9, 0); knee.position.set(0, -0.43, 0); ankle.position.set(0, -0.42, 0);
  root.updateMatrixWorld(true);
  const target = new THREE.Vector3(0, 0.8, 0.55), pole = new THREE.Vector3(0, 2, 1);
  const miss = twoBoneIK(THREE, hip, knee, ankle, target, pole);
  assert.ok(miss < 0.005, `reaches (${miss.toFixed(4)} m off)`);
  const k = knee.getWorldPosition(new THREE.Vector3());
  assert.ok(k.y > 0.9, 'knee up (toward the pole), not through the floor');
  const far = twoBoneIK(THREE, hip, knee, ankle, new THREE.Vector3(0, 0.9, 3), pole);
  assert.ok(far > 2 && far < 2.2, 'out of reach: the leg straightens toward it');
});

// R6 (owner report realmkit 312: "Bridge railing has no physics, can clip through and fall off"): the host's boxes
// (railings, walls, houses) are solid for the vehicles.
test('a railing box from the host stops a vehicle driving into it, at an angle too', async () => {
  for (const yaw of [0, 0.6]) {
    const rail = { x: FAR[0], z: FAR[1] + 30, w: 12, d: 0.2, yaw, y0: 250, y1: 251.1 };   // w across the jeep's path
    const d = await createDrive({ ground: flat, boxes: (x, z, r) => (Math.hypot(rail.x - x, rail.z - z) < r + 10 ? [rail] : []) });
    const v = d.addVehicle('jeep', null, { at: FAR, yaw: 0 });
    d.enter(v, 'me', 0); run(d, 1);
    run(d, 8, () => v.drive({ throttle: 0.8, steer: 0, handbrake: 0 }));
    assert.ok(d.stats.boxes >= 1, 'the railing became a box');
    assert.ok(v.state.pos[2] < rail.z, `stopped at the railing (yaw ${yaw}: at ${(v.state.pos[2] - FAR[1]).toFixed(1)} m, railing 30 m)`);
    d.dispose();
  }
});

// R6 (owner report realmkit 315: "Stuck on a rock that should be no issue to drive over the top of"): a rock between
// knee and hip height is a hump in the drive ground (the tyres climb it), not a post.
test('rocks under CLIMB_ROCK become humps the tyres climb; taller ones stay posts', async () => {
  const { rockHump, LOW_ROCK, CLIMB_ROCK } = await import('../js/realm-drive.js');
  const rock = [0, 0, 1.3, 0.8];
  assert.ok(Math.abs(rockHump([rock], 0, 0) - 0.8) < 1e-9, 'its top at the middle');
  assert.equal(rockHump([rock], 2.5, 0), 0, 'nothing past its reach');
  assert.equal(rockHump([[0, 0, 1.3, CLIMB_ROCK + 0.2]], 0, 0), 0, 'a tall rock is a post, no hump');
  assert.equal(rockHump([[0, 0, 1.3, LOW_ROCK - 0.1]], 0, 0), 0, 'a low one is just driven over');
});
