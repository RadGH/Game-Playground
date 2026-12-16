// Drive Kit — tools overhaul T6 (2026-12-16): the townsfolk cars (Vehicle Kit's sedan, station wagon and mail van).
// Each settles level on all four wheels with the drawn wheels on the ground, pulls away like a road car, brakes,
// takes a full-lock turn at town speed without rolling over, and the van is the slow, heavy one.
//   node --test drivekit/tests/t6.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrive, PRESETS, rotate } from '../js/drive.js';

const FAR = [30000, -22000];
const flat = { heightAt: () => 250 };
const run = (d, s, f) => { for (let i = 0; i < Math.round(s * 60); i++) { f?.(i / 60); d.step(1 / 60); } };
const tilt = q => { const up = rotate(q, [0, 1, 0]); return Math.acos(Math.min(1, up[1])) * 180 / Math.PI; };
const CARS = ['sedan', 'wagon', 'mailvan'];

test('presets: road cars on Vehicle Kit models, rear-wheel drive, four seats (the van two)', () => {
  for (const id of CARS) {
    const P = PRESETS[id];
    assert.equal(P.model, id);
    assert.equal(P.axles.length, 2); assert.equal(P.axles[0].diff.share, 0); assert.equal(P.axles[1].diff.share, 1);
    assert.equal(P.seats.length, id === 'mailvan' ? 2 : 4);
    for (const name of Object.keys(P.variants)) assert.ok(name.length > 3);
  }
});

test('each settles level on all four wheels, the drawn wheels on the ground', async () => {
  for (const id of CARS) {
    const d = await createDrive({ ground: flat });
    const v = d.addVehicle(id, null, { at: FAR, yaw: 0.4 });
    run(d, 4);
    const s = v.state;
    assert.equal(s.contacts, 4, `${id}: every wheel touches`);
    assert.ok(s.speed < 0.03 && tilt(s.quat) < 1, `${id}: at rest and level (${tilt(s.quat).toFixed(2)}°)`);
    v.phys.wheels.forEach((w, i) => {
      const bottom = s.pos[1] + s.wheels[i].y - w.r;
      assert.ok(Math.abs(bottom - 250) < 0.04, `${id} ${w.name}: wheel bottom ${bottom.toFixed(3)}`);
    });
    d.dispose();
  }
});

test('pulls away, brakes, and takes a full-lock turn at town speed without rolling over; the van is slower', async () => {
  const top = {};
  for (const id of CARS) {
    const d = await createDrive({ ground: flat });
    const v = d.addVehicle(id, null, { at: FAR, yaw: 0 });
    d.enter(v, 'me', 0);
    run(d, 1);
    v.drive({ throttle: 1, handbrake: 0 });
    run(d, 10);
    top[id] = v.state.speed * 3.6;
    // brake to a stop
    v.drive({ throttle: 0, brake: 1 });
    let t = 0; while (v.state.speed > 0.3 && t < 12) { d.step(1 / 60); t += 1 / 60; }
    assert.ok(t < 8, `${id}: stops from ${top[id].toFixed(0)} km/h in ${t.toFixed(1)} s`);
    // ~35 km/h, then full lock for 6 s
    v.drive({ throttle: 0.6, brake: 0 });
    run(d, 6);
    let worst = 0;
    v.drive({ throttle: 0.35, steer: 1 });
    run(d, 6, () => { worst = Math.max(worst, tilt(v.state.quat)); });
    assert.ok(worst < 25, `${id}: leans ${worst.toFixed(1)}° in a full-lock turn`);
    assert.equal(v.state.contacts >= 3, true, `${id}: still on its wheels`);
    d.dispose();
  }
  for (const id of CARS) assert.ok(top[id] > 45 && top[id] < 140, `${id}: ${top[id].toFixed(0)} km/h after 10 s`);
  assert.ok(top.mailvan < top.sedan, `the van (${top.mailvan.toFixed(0)}) is slower than the sedan (${top.sedan.toFixed(0)})`);
});
