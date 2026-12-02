// A rider on a mount (js/rider.js): sits on the saddle bone through the stride, slopes and bends; faces where the
// mount goes; tips with its back (a share of it). Herd + mount check, 2026-12-01: a rider fixed to the mount's origin
// (what Oathwild does) ends up centimetres off the saddle as the back bobs, tips on a slope and crouches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { createGait, QUAD_RIG } = await import('../js/gait.js');
const { attachRider, measureSeat } = await import('../js/rider.js');
const { buildQuad } = await import('./quad-fixture.mjs');
import { readFileSync } from 'node:fs';
const RIGS = JSON.parse(readFileSync(new URL('../data/rigs.json', import.meta.url), 'utf8'));

function ride({ slope = 0, turn = 0, speed = 1.6, follow = 0.85, secs = 6, parent = 'scene' } = {}) {
  const scene = new THREE.Scene();
  const { group: horse } = buildQuad(THREE); scene.add(horse);
  const groundAt = slope ? (x, z) => z * slope : null;
  const gait = createGait(horse, QUAD_RIG, { groundAt });
  const rider = new THREE.Group(); const pelvis = new THREE.Bone(); pelvis.name = 'pelvis'; pelvis.position.set(0, 0.5, 0); rider.add(pelvis);
  (parent === 'horse' ? horse : scene).add(rider);
  const seat = attachRider(horse, rider, { saddle: { bone: 'spine_2', seat: [0, 1.25, -0.02] }, follow, sit: 0 });
  const spine = horse.getObjectByName('spine_2');
  // the seat carried by the bone, worked out here independently: rest offset from the bone, then the bone's matrix now
  horse.updateMatrixWorld(true);
  const off = new THREE.Vector3(0, 1.25, -0.02).applyMatrix4(horse.matrixWorld).applyMatrix4(spine.matrixWorld.clone().invert());
  const out = { onSaddle: 0, fixedOff: 0, yawErr: 0, pitch: [], backPitch: [] };
  let yaw = 0;
  for (let i = 0; i < secs * 60; i++) {
    yaw += turn / 60; horse.rotation.y = yaw;
    horse.position.x += Math.sin(yaw) * speed / 60; horse.position.z += Math.cos(yaw) * speed / 60;
    if (groundAt) horse.position.y = groundAt(horse.position.x, horse.position.z);
    gait.update(1 / 60); seat.update();
    scene.updateMatrixWorld(true);
    const want = off.clone().applyMatrix4(spine.matrixWorld);
    const got = pelvis.getWorldPosition(new THREE.Vector3());
    const fixed = new THREE.Vector3(0, 1.25, -0.02).applyMatrix4(horse.matrixWorld);   // a seat fixed to the mount's origin
    if (i > 60) { out.onSaddle = Math.max(out.onSaddle, got.distanceTo(want)); out.fixedOff = Math.max(out.fixedOff, fixed.distanceTo(want)); }
    const rf = new THREE.Vector3(0, 0, 1).applyQuaternion(rider.getWorldQuaternion(new THREE.Quaternion()));
    const hf = new THREE.Vector3(0, 0, 1).applyQuaternion(horse.quaternion);
    out.yawErr = Math.max(out.yawErr, Math.abs(Math.atan2(rf.x, rf.z) - Math.atan2(hf.x, hf.z)));
    const sf = new THREE.Vector3(0, 0, 1).applyQuaternion(spine.getWorldQuaternion(new THREE.Quaternion()));
    if (i > 60) { out.pitch.push(Math.asin(rf.y)); out.backPitch.push(Math.asin(sf.y)); }
  }
  const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
  return { ...out, pitch: avg(out.pitch), backPitch: avg(out.backPitch) };
}

test('the rider sits on the saddle bone all the way: flat, uphill, downhill, on a bend (fixed seats drift centimetres)', () => {
  for (const o of [{}, { slope: 0.3 }, { slope: -0.3 }, { turn: 0.6, speed: 3 }, { slope: 0.2, turn: -0.5, parent: 'horse' }]) {
    const r = ride(o);
    assert.ok(r.onSaddle < 0.001, `${JSON.stringify(o)}: rider ${(r.onSaddle * 1000).toFixed(1)} mm off the saddle`);
    assert.ok(r.fixedOff > 0.02, `${JSON.stringify(o)}: a fixed seat would only be ${(r.fixedOff * 100).toFixed(1)} cm off — the test is not testing anything`);
  }
  const up = ride({ slope: 0.3 });
  assert.ok(up.fixedOff > 0.1, `uphill a fixed seat floats ${(up.fixedOff * 100).toFixed(0)} cm off the saddle`);
});
test('the rider faces where the mount goes and tips with its back on a slope (by `follow`)', () => {
  const flat = ride({ turn: 0.6, speed: 3 });
  assert.ok(flat.yawErr < 0.01, `rider turned ${flat.yawErr.toFixed(3)} rad away from the mount's heading`);
  assert.ok(Math.abs(flat.pitch) < 0.03, `level ground: rider pitched ${flat.pitch.toFixed(3)} rad`);
  for (const [slope, follow] of [[0.3, 0.85], [-0.3, 0.85], [0.3, 0.5]]) {
    const r = ride({ slope, follow });
    assert.ok(Math.sign(r.pitch) === Math.sign(slope), `slope ${slope}: rider pitched ${r.pitch.toFixed(3)} the wrong way`);
    assert.ok(Math.abs(r.pitch - r.backPitch * follow) < 0.03, `slope ${slope} follow ${follow}: rider ${r.pitch.toFixed(3)} vs back ${r.backPitch.toFixed(3)}`);
  }
});
test('no seat given: measured from the mesh (the top of the back over the bone); detach puts the rider back', () => {
  const { group: horse } = buildQuad(THREE);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 1.2, 4, 4, 24)); body.position.set(0, 1.2, 0); horse.add(body);
  const s = measureSeat(horse, 'spine_2');
  assert.ok(Math.abs(s[1] - 1.4) < 0.01 && Math.abs(s[0]) < 0.01, `seat ${s.map(v => v.toFixed(2))}`);
  // a level back: the middle of it, between the hips and the neck
  const hz = horse.getObjectByName('hips').getWorldPosition(new THREE.Vector3()).z, nz = horse.getObjectByName('neck').getWorldPosition(new THREE.Vector3()).z;
  assert.ok(Math.abs(s[2] - (hz + nz) / 2) < (nz - hz) * 0.06, `level back: seat at z ${s[2].toFixed(3)}, middle ${((hz + nz) / 2).toFixed(3)}`);
  // a back with a dip (a saddle between pommel and cantle): the seat is in the dip
  const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.2, 4, 4, 4)); pommel.position.set(0, 1.5, 0.45); horse.add(pommel);
  const cantle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.2, 4, 4, 4)); cantle.position.set(0, 1.5, -0.1); horse.add(cantle);
  const d = measureSeat(horse, 'spine_2');
  assert.ok(d[2] > -0.0 && d[2] < 0.35 && Math.abs(d[1] - 1.4) < 0.01, `seat in the dip: ${d.map(v => v.toFixed(2))}`);
  pommel.removeFromParent(); cantle.removeFromParent();
  horse.scale.setScalar(2); horse.updateMatrixWorld(true);
  const s2 = measureSeat(horse, 'spine_2');
  assert.ok(Math.abs(s2[1] - 2.8) < 0.02, `scaled seat ${s2[1].toFixed(2)} (metres, not model units)`);
  const rider = new THREE.Group(); rider.position.set(5, 0, 0); const seat = attachRider(horse, rider);
  seat.update(); assert.ok(Math.abs(rider.position.y - 2.9) < 0.02, `the rider's origin (no pelvis bone) rides 0.1 m above the saddle: ${rider.position.y.toFixed(3)}`);
  seat.detach(); assert.equal(rider.position.x, 5);
});
test('mounts in data/rigs.json carry a saddle (bone + seat) the rig has', () => {
  const mounts = Object.entries(RIGS.models).filter(([, m]) => m.saddle);
  assert.ok(mounts.some(([id]) => id === 'horse_fal'), 'the riding horse has no saddle row');
  for (const [id, m] of mounts) {
    const rig = RIGS.rigs[m.rig];
    assert.ok([...(rig.spine || []), rig.hips].includes(m.saddle.bone), `${id}: saddle bone ${m.saddle.bone} is not on the rig's back`);
    if (m.saddle.seat) assert.ok(m.saddle.seat.length === 3 && m.saddle.seat[1] > m.hip * 0.9 && m.saddle.seat[1] < m.height, `${id}: seat height ${m.saddle.seat[1]} not on the back`);
  }
});
