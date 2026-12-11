// Drive Kit — Node checks (Jolt runs in Node from the same files as the page). `node --test drivekit/tests/`
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrive, PRESETS, applyVariant, rotate } from '../js/drive.js';
import { createTrack } from '../js/track.js';
import { tuningControls, getAt } from '../js/tuning.js';
import { sagOf } from '../js/vehicle.js';

const FAR = [30000, -22000];                   // far from 0: the local origin has to do its job
const flat = { heightAt: () => 250 };
const run = (d, s) => { for (let i = 0; i < Math.round(s * 60); i++) d.step(1 / 60); };
const pitchRoll = q => { const up = rotate(q, [0, 1, 0]); return Math.acos(Math.min(1, up[1])) * 180 / Math.PI; };

test('suspension settles at rest: level, every wheel on the ground, springs at their sag', async () => {
  for (const model of ['jeep', 'rover']) {
    const d = await createDrive({ ground: flat });
    const v = d.addVehicle(model, null, { at: FAR, yaw: 0.7 });
    run(d, 4);
    const s = v.state;
    assert.ok(Math.abs(s.vel[1]) < 0.01 && s.speed < 0.02, `${model} at rest (${s.speed})`);
    assert.equal(s.contacts, v.phys.wheels.length, `${model}: every wheel touches`);
    assert.ok(pitchRoll(s.quat) < 1, `${model}: level (${pitchRoll(s.quat).toFixed(2)}°)`);
    v.phys.wheels.forEach((w, i) => {
      const ax = v.def.axles[w.axle].suspension, len = s.wheels[i].len;
      assert.ok(len > ax.min && len < ax.max, `${model} ${w.name}: inside its travel (${len})`);
      // the drawn wheel's bottom sits on the ground (what you see is what is driven)
      const bottom = s.pos[1] + s.wheels[i].y - w.r;
      assert.ok(Math.abs(bottom - 250) < 0.04, `${model} ${w.name}: wheel bottom ${bottom.toFixed(3)} vs ground 250`);
      // a stiffer spring sits higher: compression grows as g / (2πf)²
      assert.ok(Math.abs(ax.max - len - sagOf(ax.frequency)) < 0.15, `${model} ${w.name}: sag ${(ax.max - len).toFixed(3)} ≈ ${sagOf(ax.frequency).toFixed(3)}`);
    });
    d.dispose();
  }
});

test('the rover climbs a 50° slope the jeep cannot (from rest at its foot)', async () => {
  const T = createTrack({ at: FAR, base: 400 });
  const out = {};
  for (const model of ['jeep', 'rover']) {
    const d = await createDrive({ ground: T });
    const sp = T.spots.slope50;
    const v = d.addVehicle(model, null, { at: sp.at, yaw: sp.yaw });
    d.enter(v, 'me', 0);
    run(d, 1);
    const y0 = v.state.pos[1];
    v.drive({ throttle: 1, handbrake: 0 });
    let top = y0;
    for (let i = 0; i < 60 * 12; i++) { d.step(1 / 60); top = Math.max(top, v.state.pos[1]); }
    out[model] = top - y0;
    d.dispose();
  }
  assert.ok(out.rover > 15, `rover climbed ${out.rover.toFixed(1)} m`);
  assert.ok(out.jeep < 3, `jeep climbed ${out.jeep.toFixed(1)} m`);
});

test('the rover crosses the log pile', async () => {
  const T = createTrack({ at: FAR, base: 400 });
  for (const model of ['rover']) {
    const d = await createDrive({ ground: T });
    for (const s of T.statics) d.addStatic(s.kind, s);
    const sp = T.spots.logs;
    const v = d.addVehicle(model, null, { at: sp.at, yaw: sp.yaw });
    d.enter(v, 'me', 0);
    run(d, 1);
    v.drive({ throttle: 0.6, handbrake: 0 });
    run(d, 9);
    assert.ok(v.state.pos[2] - FAR[1] > 92, `${model} over the logs (z ${(v.state.pos[2] - FAR[1]).toFixed(1)})`);
    assert.ok(pitchRoll(v.state.quat) < 40, `${model} upright`);
    d.dispose();
  }
});

test('seats: the driver\'s door picks the driver, swaps take free seats, exits are on clear ground', async () => {
  const trunk = [];
  const d = await createDrive({ ground: flat, trees: (x, z, r) => trunk.filter(([tx, tz]) => Math.hypot(tx - x, tz - z) < r + 2) });
  const v = d.addVehicle('jeep', null, { at: FAR, yaw: 0 });
  run(d, 2);
  const [x, , z] = v.state.pos;
  // standing by the back-left door: still the driver's seat while it is free (the driver's door is a step away)
  assert.equal(d.enter(v, 'a', 'nearest', [x + 2, z - 1]), 0);
  assert.equal(d.enter(v, 'b', 'nearest', [x - 2, z - 0.2]), 1, 'the next person by the right door: front passenger');
  assert.equal(d.enter(v, 'c', 'nearest', [x + 2, z - 1]), 2, 'by the back left door: back left');
  assert.equal(d.swap('a'), 3, 'the driver moves to the only free seat');
  assert.equal(d.swap('c'), 0, 'back left takes the driver\'s seat (next free after 2, wrapping)');
  assert.equal(d.swap('b', 2), 2);
  assert.equal(d.swap('b', 0), -1, 'a taken seat');
  // getting out: refused at speed for the driver
  v.drive({ throttle: 1, handbrake: 0 }); run(d, 3);
  assert.equal(d.exit('c').ok, false, 'the driver cannot leave at speed');
  v.drive({ throttle: -1 }); run(d, 4); v.drive({ throttle: 0, handbrake: 1 }); run(d, 2);
  // a trunk right by the back-right door ('a' sits back right): the exit goes elsewhere, never inside the trunk or the car
  const p = v.state.pos, left = rotate(v.state.quat, [-1.6, 0, -0.98]);
  trunk.push([p[0] + left[0], p[2] + left[2], 0.6]);
  run(d, 0.5);
  const r = d.exit('a');
  assert.ok(r.ok, 'out');
  const toTrunk = Math.hypot(r.at[0] - trunk[0][0], r.at[2] - trunk[0][1]);
  assert.ok(toTrunk > 1.0, `clear of the trunk (${toTrunk.toFixed(2)} m)`);
  const m = rotate([-v.state.quat[0], -v.state.quat[1], -v.state.quat[2], v.state.quat[3]], [r.at[0] - p[0], 0, r.at[2] - p[2]]);
  assert.ok(Math.abs(m[0]) > v.spec.dims.width / 2 || Math.abs(m[2]) > v.spec.dims.length / 2, 'outside the vehicle');
  assert.ok(Math.abs(r.at[1] - 250) < 1e-6, 'on the ground');
  assert.equal(d.seatOf('a'), null);
  d.dispose();
});

test('ground patch: rebuilt as the vehicle travels, the origin follows, it never falls through', async () => {
  const hill = { heightAt: (x, z) => 300 + 6 * Math.sin(x * 0.01) + 4 * Math.sin(z * 0.013) };
  const d = await createDrive({ ground: hill });
  const v = d.addVehicle('jeep', null, { at: FAR, yaw: Math.PI / 2 });       // facing +x
  d.enter(v, 'me', 0);
  run(d, 1);
  const o0 = [...d.world.origin];
  v.drive({ throttle: 1, handbrake: 0 });
  let minContacts = 9, worst = 0;
  for (let i = 0; i < 60 * 30; i++) {
    d.step(1 / 60);
    const s = v.state, g = hill.heightAt(s.pos[0], s.pos[2]);
    worst = Math.max(worst, Math.abs(s.pos[1] - g));
    if (i > 60) minContacts = Math.min(minContacts, s.contacts);
  }
  const s = v.state;
  assert.ok(s.pos[0] - FAR[0] > 400, `travelled ${(s.pos[0] - FAR[0]).toFixed(0)} m`);
  assert.ok(d.stats.patchSwaps >= 3, `${d.stats.patchSwaps} patches rebuilt`);
  assert.ok(Math.hypot(d.world.origin[0] - o0[0], d.world.origin[2] - o0[2]) > 300, 'the origin moved with the vehicle');
  assert.ok(worst < 1.2, `always on the ground (worst ${worst.toFixed(2)} m from it)`);
  assert.ok(minContacts >= 2, `wheels kept touching (fewest ${minContacts})`);
  d.dispose();
});

test('same inputs give the same result (two fresh worlds, byte for byte)', async () => {
  const T = createTrack({ at: FAR, base: 400 });
  async function once() {
    const d = await createDrive({ ground: T });
    for (const s of T.statics) d.addStatic(s.kind, s);
    const v = d.addVehicle('rover', null, { at: T.spots.moguls.at, yaw: T.spots.moguls.yaw });
    d.enter(v, 'me', 0);
    const trace = [];
    for (let i = 0; i < 60 * 8; i++) {
      v.drive({ throttle: i < 300 ? 1 : -0.5, steer: Math.sin(i * 0.02), handbrake: 0 });
      d.step(1 / 60);
      if (i % 30 === 0) trace.push(...v.state.pos, ...v.state.quat, v.state.rpm);
    }
    d.dispose();
    return Float64Array.from(trace);
  }
  const a = await once(), b = await once();
  assert.deepEqual(a, b);
});

test('tuning: Jolt\'s own settings, live where Jolt allows, rebuilt in place otherwise', async () => {
  for (const model of ['jeep', 'rover']) {
    const C = tuningControls(PRESETS[model]);
    assert.ok(C.length > 40, `${model}: ${C.length} controls`);
    for (const c of C) {
      const v = getAt(PRESETS[model], c.path);
      assert.ok(c.kind === 'select' ? c.options.some(([o]) => o === v) : Number.isFinite(v) && v >= c.min - 1e-9 && v <= c.max + 1e-9, `${model} ${c.id}: ${v} in ${c.min}..${c.max}`);
      assert.ok(c.jolt && c.label && !/[a-z][A-Z]/.test(c.label), `${model} ${c.id}: a Jolt name and a plain label`);
    }
  }
  const d = await createDrive({ ground: flat });
  const v = d.addVehicle('jeep', null, { at: FAR });
  run(d, 3);
  const before = v.state.wheels[0].len;
  v.def.axles[0].suspension.frequency = 3.5;
  assert.equal(v.tune(), 'live');
  run(d, 3);
  assert.ok(v.state.wheels[0].len > before + 0.04, `stiffer front spring sits higher (${before.toFixed(3)} → ${v.state.wheels[0].len.toFixed(3)})`);
  // a different number of gears rebuilds the vehicle where it is, at the speed it had
  v.drive({ throttle: 1, handbrake: 0 }); d.enter(v, 'me', 0); run(d, 3);
  const p0 = v.state.pos, sp0 = v.state.forward;
  v.def.gearbox.gears = [3.2, 1.8, 1.0];
  assert.equal(v.tune(), 'rebuilt');
  assert.ok(Math.hypot(v.state.pos[0] - p0[0], v.state.pos[2] - p0[2]) < 0.01 && Math.abs(v.state.forward - sp0) < 0.05, 'same place, same speed');
  run(d, 2);
  assert.ok(v.state.forward > sp0, 'still driving');
  // variants: path changes over the stock preset (* = every axle)
  const rally = applyVariant(PRESETS.jeep, PRESETS.jeep.variants.Rally);
  assert.equal(rally.axles[0].suspension.frequency, 2.4); assert.equal(rally.axles[1].suspension.frequency, 2.4);
  assert.equal(PRESETS.jeep.axles[0].suspension.frequency, 1.38, 'the stock preset is untouched');
  const old = applyVariant(PRESETS.jeep, PRESETS.jeep.variants['Old stock (V2)']);
  assert.equal(old.axles[0].suspension.frequency, 1.6); assert.equal(old.axles[1].antiRoll, 600); assert.deepEqual(old.body.com, [0, 0.62, 0.05]);
  d.dispose();
});

test('tree trunks near the vehicle are posts: driving into one stops the jeep', async () => {
  const tree = [FAR[0], FAR[1] + 25, 0.45];
  const d = await createDrive({ ground: flat, trees: (x, z, r) => (Math.hypot(tree[0] - x, tree[1] - z) < r ? [tree] : []) });
  const v = d.addVehicle('jeep', null, { at: FAR, yaw: 0 });     // facing +z, the trunk 25 m ahead
  d.enter(v, 'me', 0);
  run(d, 1);
  v.drive({ throttle: 0.7, handbrake: 0 });
  run(d, 8);
  assert.ok(d.stats.trees >= 1, 'the trunk became a post');
  assert.ok(v.state.pos[2] < tree[1] - 1.5, `stopped before the trunk (front at ${(v.state.pos[2] - FAR[1]).toFixed(1)} m, trunk at 25 m)`);
  d.dispose();
});

test('impacts are reported to the tree source; a trunk it says broke stops being a post', async () => {
  const tree = { x: FAR[0], z: FAR[1] + 25, r: 0.3, id: 'sapling-1' }, hits = [];
  const trees = { near: (x, z, r) => (Math.hypot(tree.x - x, tree.z - z) < r ? [tree] : []), impact: (t, hit) => { hits.push({ id: t.id, ...hit }); return hit.energy > 20000 ? 'break' : null; } };
  const d = await createDrive({ ground: flat, trees });
  const v = d.addVehicle('jeep', null, { at: FAR, yaw: 0 });
  d.enter(v, 'me', 0);
  run(d, 1);
  v.drive({ throttle: 1, handbrake: 0 });
  run(d, 6);
  assert.ok(hits.length >= 1 && hits[0].id === 'sapling-1', 'the hit was reported with the trunk');
  assert.ok(hits[0].speed > 5 && hits[0].mass === 1250, 'with speed and mass');
  assert.ok(v.state.pos[2] > tree.z + 2, 'the broken trunk let the jeep through');
  d.dispose();
});

test('flip back upright (V3): offered only on its side or roof and still; sets it on its wheels on clear ground', async () => {
  const rock = [FAR[0] + 1.2, FAR[1], 0.9];
  const d = await createDrive({ ground: flat, trees: (x, z, r) => (Math.hypot(rock[0] - x, rock[1] - z) < r + 2 ? [rock] : []) });
  const v = d.addVehicle('jeep', null, { at: FAR, yaw: 0.4 });
  d.enter(v, 'me', 0);
  run(d, 2);
  assert.equal(d.canRight(v), false, 'upright: not offered');
  assert.equal(d.right(v).ok, false);
  // lay it on its side (a quarter turn round its forward axis), 1 m up, and let it fall and settle
  const { J, world } = d, l = world.toLocal([FAR[0], 251, FAR[1]]), s = Math.SQRT1_2;
  const rp = new J.RVec3(...l), rq = new J.Quat(0, 0, s, s), z0 = new J.Vec3(0, 0, 0);
  world.bi.SetPositionRotationAndVelocity(v.body.GetID(), rp, rq, z0, z0); J.destroy(rp); J.destroy(rq); J.destroy(z0);
  run(d, 4);
  assert.ok(d.tilt(v) > 60, `on its side (${d.tilt(v).toFixed(0)}°)`);
  assert.equal(d.canRight(v), true, 'offered on its side');
  const r = d.right(v);
  assert.ok(r.ok, 'righted');
  assert.ok(Math.hypot(r.at[0] - rock[0], r.at[2] - rock[1]) > rock[2] + v.spec.dims.width / 2, 'clear of the trunk beside it');
  run(d, 3);
  assert.ok(d.tilt(v) < 3, `on its wheels (${d.tilt(v).toFixed(1)}°)`);
  assert.equal(v.state.contacts, 4, 'every wheel on the ground');
  assert.ok(v.state.speed < 0.05, 'at rest');
  d.dispose();
});
