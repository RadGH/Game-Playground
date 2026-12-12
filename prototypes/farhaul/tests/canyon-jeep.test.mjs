// H8 canyon test with a jeep (design §5.5, owner 2026-12-11: no one may ever be stuck for good). In 3 realms (Farhaul's
// 8 km brief) a jeep bought at the Landing's garage pad is driven a little (its last safe spot recorded by Drive Kit), then
// dropped at the bottom of the deepest dry hollow. Each way out is tried from there and must land somewhere drivable or
// walkable that reaches the Landing:
//   1. Recover — the sim picks the nearest road point within 400 m, else the last safe spot (js/sim/vehicles.js), Drive
//      Kit sets it on its wheels there (drive.recover: dry, not steep, clear); it must stand upright on its wheels.
//   2. Recall — the sim brings it to the garage pad after 20 s (25 credits: no road near the canyon floor).
//   3. Return home — the player in the jeep goes home on foot to the Landing; the jeep stays where it is.
// "Reaches the Landing" = a path on an 8 m grid with no step steeper than DRIVE (drivable) or WALK (walkable) between the
// spot and the Landing's start spot, never through water.
// The realm and the jeep are real: Realm Kit generateRealm with js/world.js's brief, Drive Kit on Jolt in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../../../realmkit/js/realm.js';
import { createDrive } from '../../../drivekit/js/drive.js';
import { realmRoads, realmReachable, realmSurface } from '../../../drivekit/js/realm-ground.js';
import { landingSpot, boardSpot, garageSpot } from '../js/landing.js';
import { REALM_SIZE } from '../js/sim/world.js';
import { REALM_BRIEF } from '../js/brief.js';
import { setup, ofType, refusal } from './helpers.mjs';

const SEEDS = [1, 2, 3];
const CELL = 8, DRIVE = 0.42, WALK = 0.8;

function deepestCanyon(realm) {
  let best = null;
  const S = realm.size, M = 300;
  for (let x = M; x < S - M; x += 32) for (let z = M; z < S - M; z += 32) {
    if (realm.waterAt(x, z) !== null) continue;
    const h = realm.groundAt(x, z);
    let ring = 0;
    for (let a = 0; a < 12; a++) ring += realm.groundAt(x + Math.cos(a / 12 * 6.283) * 80, z + Math.sin(a / 12 * 6.283) * 80);
    const depth = ring / 12 - h;
    if (!best || depth > best.depth) best = { x, z, y: h, depth };
  }
  return best;
}

/** Is there a path from a to b on an 8 m grid with no step steeper than `limit` (rise / run), never through water? */
function reaches(realm, a, b, limit) {
  const pad = 900, S = realm.size;
  const x0 = Math.max(0, Math.min(a[0], b[0]) - pad), z0 = Math.max(0, Math.min(a[1], b[1]) - pad);
  const x1 = Math.min(S, Math.max(a[0], b[0]) + pad), z1 = Math.min(S, Math.max(a[1], b[1]) + pad);
  const nx = Math.ceil((x1 - x0) / CELL) + 1, nz = Math.ceil((z1 - z0) / CELL) + 1;
  const H = new Float32Array(nx * nz), wet = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * CELL, z = z0 + j * CELL, k = j * nx + i; H[k] = realm.groundAt(x, z); wet[k] = realm.waterAt(x, z) !== null ? 1 : 0; }
  const cell = p => Math.max(0, Math.min(nx - 1, Math.round((p[0] - x0) / CELL))) + Math.max(0, Math.min(nz - 1, Math.round((p[1] - z0) / CELL))) * nx;
  const s = cell(a), t = cell(b), q = new Int32Array(nx * nz);
  let h = 0, e = 0; q[e++] = s; seen[s] = 1;
  while (h < e) {
    const k = q[h++]; if (k === t) return true;
    const i = k % nx, j = (k - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
      const kk = jj * nx + ii; if (seen[kk] || (wet[kk] && kk !== t)) continue;
      if (Math.abs(H[kk] - H[k]) / CELL > limit) continue;
      seen[kk] = 1; q[e++] = kk;
    }
  }
  return false;
}
const way = (realm, at, landing) => (reaches(realm, [at[0], at[2] ?? at[1]], [landing[0], landing[2]], DRIVE) ? 'drivable' : reaches(realm, [at[0], at[2] ?? at[1]], [landing[0], landing[2]], WALK) ? 'walkable' : null);
const steps = (d, s, each) => { for (let i = 0; i < Math.round(s * 60); i++) { each?.(); d.step(1 / 60); } };

for (const seed of SEEDS) {
  test(`canyon with a jeep, seed ${seed}: Recover, Recall and Return home each land somewhere that reaches the Landing`, async () => {
    const realm = generateRealm(REALM_BRIEF, seed);
    const landing = landingSpot(realm), garage = garageSpot(realm, landing, boardSpot(realm, landing));
    const roads = realmRoads(realm);
    const simGround = {
      heightAt: (x, z) => realm.groundAt(x, z), waterAt: (x, z) => realm.waterAt(x, z),
      roadNear: (x, z, r) => !!roads.nearest(x, z, r), roadNearest: (x, z, w) => roads.nearest(x, z, w),
    };
    const run = setup({ ground: simGround, landing, garage, seed });
    const drive = await createDrive({ ground: { heightAt: simGround.heightAt, waterAt: simGround.waterAt }, roads, reachable: realmReachable(realm), surface: realmSurface(realm) });
    try {
      // bought at the garage pad, driven a little round the Landing (Drive Kit records the last safe spot every 5 s)
      run.do('move', { at: [garage.at[0] + 3, garage.at[1], garage.at[2]] });
      run.do('grantCredits', { n: 3000 });                              // (a debug world: the jeep's tier is open)
      let ev = run.do('vehicleBuy', { kind: 'jeep' });
      assert.equal(refusal(ev), null);
      const id = ofType(ev, 'vehicleAdded')[0].vehicle, V = () => run.state.vehicles[id];
      const veh = drive.addVehicle('jeep', null, { at: [V().at[0], V().at[2]], yaw: V().yaw });
      drive.enter(veh, 'me', 0);
      assert.equal(refusal(run.do('vehicleEnter', { vehicle: id })), null);
      steps(drive, 7, () => veh.drive({ throttle: 0.25, steer: 0.15, handbrake: 0 }));
      steps(drive, 2, () => veh.drive({ throttle: -1, steer: 0, handbrake: 1 }));
      assert.ok(veh.safe, 'a safe spot was recorded near the Landing');
      const report = () => { const p = veh.state.pos, f = veh.state.forward; run.now += 250; return run.do('vehicleMove', { vehicle: id, at: [p[0], p[1], p[2]], yaw: Math.atan2(...((q => { const x = 2 * (q[0] * q[2] + q[3] * q[1]), z = 1 - 2 * (q[0] * q[0] + q[1] * q[1]); return [x, z]; })(veh.state.quat))), kmh: f * 3.6, safe: veh.safe }); };
      report();
      assert.ok(V().safe, 'the sim keeps the safe spot');
      // dropped into the canyon
      const pit = deepestCanyon(realm);
      assert.ok(pit.depth > 15, `a real canyon (${pit.depth.toFixed(1)} m deep)`);
      const drop = () => { veh.place([pit.x, pit.y + 0.8, pit.z], 0.3); steps(drive, 2); report(); };
      drop();
      const far = Math.round(Math.hypot(pit.x - landing[0], pit.z - landing[2]));

      // 1. Recover (the sim picks, Drive Kit places it clear and upright)
      ev = run.do('vehicleRecover', { vehicle: id });
      const rec = ofType(ev, 'vehicleRecovered')[0];
      assert.ok(rec && (rec.kind === 'road' || rec.kind === 'safe'), `recover found a road within 400 m or the safe spot (${rec?.kind})`);
      if (rec.kind === 'road') { const r = roads.nearest(pit.x, pit.z, 400); assert.ok(r && Math.hypot(r.x - rec.at[0], r.z - rec.at[2]) < 0.5, 'the nearest road point'); }
      else assert.ok(Math.hypot(rec.at[0] - veh.safe.x, rec.at[2] - veh.safe.z) < 0.5, 'the last safe spot');
      drive.recover(veh, { x: rec.at[0], z: rec.at[2], yaw: rec.yaw, kind: rec.kind });
      steps(drive, 3, () => veh.drive({ throttle: 0, steer: 0, handbrake: 1 }));
      assert.ok(drive.tilt(veh) < 25 && veh.state.contacts === 4, `upright on its wheels after recover (${drive.tilt(veh).toFixed(1)}°, ${veh.state.contacts} wheels)`);
      const p1 = veh.state.pos, w1 = way(realm, p1, landing);
      assert.ok(w1, `the recover spot reaches the Landing (${rec.kind})`);
      assert.equal(refusal(run.do('vehicleRecover', { vehicle: id })), 'recoverCooldown');

      // 2. Recall from the canyon (get out first: not while someone drives it)
      drop();
      drive.exit('me', { force: true });
      run.do('vehicleExit', { vehicle: id });
      run.do('move', { at: [pit.x, pit.y, pit.z] });
      ev = run.do('vehicleRecall', { vehicle: id });
      const rc = ofType(ev, 'vehicleRecallStarted')[0];
      assert.ok(rc, 'recall started');
      ev = run.wait(20000);
      const arr = ofType(ev, 'vehicleArrived')[0];
      assert.ok(arr && arr.where === 'garage', 'arrived at the garage pad');
      drive.recover(veh, { x: arr.at[0], z: arr.at[2], yaw: arr.yaw, kind: 'recall' });
      steps(drive, 3);
      assert.ok(drive.tilt(veh) < 15 && veh.state.contacts === 4, `standing on the garage pad (${drive.tilt(veh).toFixed(1)}°)`);
      assert.ok(Math.hypot(veh.state.pos[0] - garage.at[0], veh.state.pos[2] - garage.at[2]) < 3, 'on the pad');
      const w2 = way(realm, veh.state.pos, landing);
      assert.equal(w2, 'drivable', 'the garage pad is driving distance from the start spot');

      // 3. Return home from the canyon, sitting in the jeep: on foot at the Landing; the jeep stays in the canyon
      drop();
      run.do('move', { at: [pit.x, pit.y, pit.z] });
      assert.equal(refusal(run.do('vehicleEnter', { vehicle: id })), null);
      run.now += 130000;
      assert.equal(refusal(run.do('returnHome')), null);
      ev = run.wait(3000);
      assert.equal(ofType(ev, 'returned')[0]?.where, 'landing');
      assert.deepEqual(run.p.at, landing);
      assert.equal(V().driver, null, 'stepped out: nobody drives it now');
      assert.ok(Math.hypot(V().at[0] - pit.x, V().at[2] - pit.z) < 20, 'the jeep stays in the canyon (recall or recover it later)');
      console.log(`seed ${seed}: canyon ${pit.depth.toFixed(1)} m deep, ${far} m from the Landing; recover → ${rec.kind} (${w1}), recall paid ${rc.paid} → garage (${w2}), Return home → the Landing`);
    } finally { drive.dispose(); }
  });
}
