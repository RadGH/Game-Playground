// H6 (2026-12-12, Farhaul's fleet): the bicycle and motorbike on Jolt's motorcycle controller, the box truck, ground grip
// by surface, health and damage, cargo mass, modules with readers, host statics (Build Kit), recover + the last safe spot.
//   node --test drivekit/tests/h6.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrive, PRESETS, rotate, GRIP, crashDamage, pickRecoverSpot, applyModules, moduleReport, vehicleNumbers, MODULES, specFor } from '../js/drive.js';
import { createTrack } from '../js/track.js';

const FAR = [30000, -22000], flat = { heightAt: () => 250 };
const run = (d, s, each) => { for (let i = 0; i < Math.round(s * 60); i++) { each?.(i); d.step(1 / 60); } };
const kmh = v => v.state.forward * 3.6;

test('two-wheelers on the motorcycle controller: stand at rest, ride, lean into a turn, never fall on the flat', async () => {
  const top = { bicycle: [34, 44], motorbike: [80, 92] };   // R320: the bicycle beats a runner (Realm Kit runs 30.6 km/h)
  for (const m of ['bicycle', 'motorbike']) {
    const d = await createDrive({ ground: flat, surface: () => 'grass' });
    const v = d.addVehicle(m, null, { at: FAR, yaw: 0.4 });
    assert.equal(v.phys.bike, true, m + ' is a two-wheeler');
    assert.equal(v.phys.wheels.length, 2);
    run(d, 3);
    assert.ok(d.tilt(v) < 3, `${m} stands at rest (${d.tilt(v).toFixed(1)}°)`);
    d.enter(v, 'me', 0);
    run(d, 40, () => v.drive({ throttle: 1, steer: 0, handbrake: 0 }));
    const s = kmh(v);
    assert.ok(s > top[m][0] && s < top[m][1], `${m} top speed on grass ${s.toFixed(1)} km/h`);
    let lean = 0, worst = 0;
    run(d, 6, () => { v.drive({ throttle: 0.6, steer: 0.6, handbrake: 0 }); worst = Math.max(worst, d.tilt(v)); lean = Math.max(lean, d.tilt(v)); });
    assert.ok(lean > 8, `${m} leans into the turn (${lean.toFixed(1)}°)`);
    assert.ok(worst < 55, `${m} stays up in the turn (worst ${worst.toFixed(1)}°)`);
    // brake (S held: brakes, then would reverse) until nearly stopped, then let go and hold the back brake
    for (let i = 0; i < 60 * 8 && kmh(v) > 1.5; i++) { v.drive({ throttle: -1, steer: 0, handbrake: 1 }); d.step(1 / 60); }
    run(d, 2, () => v.drive({ throttle: 0, steer: 0, handbrake: 1 }));
    assert.ok(d.tilt(v) < 10 && Math.abs(kmh(v)) < 3, `${m} brakes to a stop upright (${d.tilt(v).toFixed(1)}°, ${kmh(v).toFixed(1)} km/h)`);
    d.dispose();
  }
  // H7: the motorbike is Vehicle Kit's own model (no stand-in): its wheels, two seats (rider + pillion)
  const ms = specFor(PRESETS.motorbike);
  assert.equal(ms.id, 'motorbike'); assert.ok(!ms.base && !PRESETS.motorbike.standIn);
  assert.equal(ms.wheels[0].r, 0.36); assert.equal(ms.wheels[1].r, 0.35); assert.equal(ms.sockets.seats.length, 2); assert.equal(PRESETS.motorbike.seats.length, 2);
});

test('the box truck: ~80 km/h on the flat; climbs a 14 % gravel grade with 1.3 t of cargo', async () => {
  const d0 = await createDrive({ ground: flat, surface: () => 'grass' });
  const t0 = d0.addVehicle('boxtruck', null, { at: FAR }); d0.enter(t0, 'me', 0);
  run(d0, 45, () => t0.drive({ throttle: 1, steer: 0, handbrake: 0 }));
  assert.ok(kmh(t0) > 74 && kmh(t0) < 86, `truck top speed ${kmh(t0).toFixed(1)} km/h`);
  d0.dispose();
  const times = {};
  for (const cargo of [0, 1300]) {
    const ground = { heightAt: (x, z) => 50 + Math.max(0, z - FAR[1]) * 0.14 };
    const d = await createDrive({ ground, surface: () => 'gravel' });
    const v = d.addVehicle('boxtruck', null, { at: FAR, yaw: 0 });
    assert.equal(d.setCargo(v, cargo), 4200 + cargo, 'cargo adds its mass');
    d.enter(v, 'me', 0); run(d, 1);
    let t = 0, slow = 1e9;
    for (; t < 60 * 60 && v.state.pos[2] < FAR[1] + 200; t++) { v.drive({ throttle: 1, steer: 0, handbrake: 0 }); d.step(1 / 60); if (v.state.pos[2] > FAR[1] + 10) slow = Math.min(slow, kmh(v)); }
    assert.ok(v.state.pos[2] >= FAR[1] + 200, `truck with ${cargo} kg reached the top of 200 m at 14 % (got ${(v.state.pos[2] - FAR[1]).toFixed(0)} m)`);
    assert.ok(slow > 5, `never below 5 km/h on the grade (${slow.toFixed(1)})`);
    assert.ok(v.surfaces.every(s => s === 'gravel') && v.phys.grip.every(g => Math.abs(g - GRIP.gravel) < 1e-6), 'gravel grip under every wheel');
    times[cargo] = t / 60;
    d.dispose();
  }
  assert.ok(times[1300] > times[0], `loaded is slower up the hill (${times[0].toFixed(1)} s empty, ${times[1300].toFixed(1)} s loaded)`);
});

/** Brake from 50 km/h on a surface: metres to stop. */
async function stopping(model, surface) {
  const d = await createDrive({ ground: flat, surface: () => surface });
  const v = d.addVehicle(model, null, { at: FAR, yaw: 0 }); d.enter(v, 'me', 0);
  run(d, 1);
  // straight to 50 km/h
  const vel = new d.J.Vec3(0, 0, 50 / 3.6); d.world.bi.SetLinearVelocity(v.body.GetID(), vel); d.J.destroy(vel);
  run(d, 0.3, () => v.drive({ throttle: 0, steer: 0, handbrake: 0 }));
  const z0 = v.state.pos[2];
  let t = 0; for (; t < 60 * 20 && v.state.forward > 0.2; t++) { v.drive({ throttle: -1, steer: 0, handbrake: 1 }); d.step(1 / 60); }
  const m = v.state.pos[2] - z0; d.dispose(); return m;
}
export const SURFACES = ['paved', 'gravel', 'dirt', 'grass', 'mud'];
test('ground grip by surface: tyre grip × the design numbers, stopping distance follows', async () => {
  for (const s of SURFACES) assert.equal(GRIP[s], { paved: 1.15, gravel: 1.05, dirt: 1.0, grass: 0.9, mud: 0.7 }[s]);
  const out = {};
  for (const s of SURFACES) out[s] = await stopping('jeep', s);
  console.log('jeep stopping from 50 km/h (m):', JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, +v.toFixed(1)]))));
  for (let i = 1; i < SURFACES.length; i++) assert.ok(out[SURFACES[i]] >= out[SURFACES[i - 1]] - 0.05, `${SURFACES[i]} stops no shorter than ${SURFACES[i - 1]} (${out[SURFACES[i]].toFixed(1)} vs ${out[SURFACES[i - 1]].toFixed(1)})`);
  assert.ok(out.mud > out.paved * 1.25, `mud clearly longer than paved (${out.mud.toFixed(1)} vs ${out.paved.toFixed(1)})`);
});

test('crash damage over 25 km/h: (speed − 25) × mass ÷ 400, events, wrecked stops driving, repair', async () => {
  assert.equal(crashDamage(20, 1250), 0); assert.equal(crashDamage(65, 1200), 120);
  const hit = async kmhIn => {
    const d = await createDrive({ ground: flat });
    d.addStatic('box', { at: [FAR[0], 252, FAR[1] + 30], half: [6, 2, 0.5] });          // a wall across the way
    const v = d.addVehicle('jeep', null, { at: FAR, yaw: 0 }); d.enter(v, 'me', 0); run(d, 1);
    const ev = []; d.on('crash', e => ev.push(e)); const dm = []; d.on('damage', e => dm.push(e));
    const vel = new d.J.Vec3(0, 0, kmhIn / 3.6); d.world.bi.SetLinearVelocity(v.body.GetID(), vel); d.J.destroy(vel);
    run(d, 5, () => v.drive({ throttle: 0, steer: 0, handbrake: 0 }));
    const r = { v, ev, dm, d };
    return r;
  };
  const slow = await hit(20);
  assert.equal(slow.dm.length, 0, 'a 20 km/h knock does no damage'); assert.equal(slow.v.health, 450);
  slow.d.dispose();
  const fast = await hit(70);
  assert.ok(fast.ev.length >= 1, 'the crash is reported');
  const c = fast.ev[0];
  assert.ok(c.kmh > 55 && c.kmh < 85, `speed lost ≈ the hit (${c.kmh.toFixed(1)} km/h)`);
  assert.ok(Math.abs(c.damage - crashDamage(c.kmh, 1250)) < 1e-6, 'the design formula');
  assert.ok(fast.v.health < 450 - 70 && fast.v.health > 450 - 250, `health after a 70 km/h wall hit: ${fast.v.health.toFixed(0)}`);
  console.log(`jeep into a wall at 70 km/h: lost ${c.kmh.toFixed(1)} km/h, damage ${c.damage.toFixed(0)}, health ${fast.v.health.toFixed(0)} / 450`);
  fast.d.dispose();
  // outside hits, armour (plating), wrecked, repair
  const d = await createDrive({ ground: flat });
  const v = d.addVehicle('jeep', null, { at: FAR }); d.enter(v, 'me', 0); run(d, 1);
  const wr = []; d.on('wrecked', e => wr.push(e));
  assert.equal(d.damage(v, 100, 'a creature'), 100); assert.equal(v.health, 350);
  d.setModules(v, [{ id: 'plating', tier: 2 }]);
  assert.ok(Math.abs(d.damage(v, 100, 'a creature') - 65) < 1e-9, 'plating II takes 35 % off');
  d.damage(v, 1000, 'a creature');
  assert.equal(v.health, 0); assert.equal(v.wrecked, true); assert.equal(wr.length, 1);
  assert.equal(d.damage(v, 10), 0, 'no more damage once wrecked');
  const z0 = v.state.pos[2]; run(d, 3, () => v.drive({ throttle: 1, steer: 0, handbrake: 0 }));
  assert.ok(Math.abs(v.state.pos[2] - z0) < 0.3, 'a wrecked vehicle will not drive');
  d.setHealth(v, 450 * 0.25); assert.equal(v.wrecked, false);
  run(d, 3, () => v.drive({ throttle: 1, steer: 0, handbrake: 0 }));
  assert.ok(v.state.pos[2] - z0 > 3, 'repaired, it drives');
  d.dispose();
});

test('modules: named sets of Jolt settings, apply / remove, readers before → after match what it does', async () => {
  for (const [id, M] of Object.entries(MODULES)) for (let t = 1; t <= M.tiers.length; t++) for (const veh of ['bicycle', 'motorbike', 'jeep', 'rover', 'boxtruck']) {
    const def = PRESETS[veh], r = moduleReport(def, specFor(def), id, t);
    if (M.game) { assert.equal(r.lines.length, 0, `${id} changes no physics`); continue; }
    assert.ok(r.lines.length > 0, `${id} ${t} on ${veh} has a reader with numbers`);
  }
  const jeep = PRESETS.jeep, sp = specFor(jeep);
  const n0 = vehicleNumbers(jeep, sp), n1 = vehicleNumbers(applyModules(jeep, [{ id: 'tunedEngine', tier: 1 }]), sp);
  assert.ok(Math.abs(n1.topSpeed / n0.topSpeed - 1.08) < 0.005, 'tuned engine I: top speed +8 %');
  assert.ok(Math.abs(n1.pull / n0.pull - 1) < 0.01, '…pulling power kept');
  const lg = vehicleNumbers(applyModules(jeep, [{ id: 'lowGearing', tier: 3 }]), sp);
  assert.ok(Math.abs(lg.pull / n0.pull - 1.45) < 0.01 && Math.abs(lg.topSpeed / n0.topSpeed - 0.9) < 0.01, 'low gearing III: pull +45 %, top speed −10 %');
  assert.equal(vehicleNumbers(applyModules(jeep, [{ id: 'longTravel', tier: 2 }]), sp).droop, 0.58);
  // on a vehicle: the Jolt settings move, the measured top speed follows the reader, removing restores the preset exactly
  const d = await createDrive({ ground: flat });
  const v = d.addVehicle('boxtruck', null, { at: FAR }); d.enter(v, 'me', 0);
  const before = structuredClone(v.def);
  const topOf = async () => { const q = v.state.pos; v.place([q[0], 251, q[2]], 0); run(d, 45, () => v.drive({ throttle: 1, steer: 0, handbrake: 0 })); return kmh(v); };
  const a = await topOf();
  d.setModules(v, [{ id: 'tunedEngine', tier: 2 }, { id: 'cargoRack', tier: 1 }]);
  assert.ok(Math.abs(v.def.engine.maxTorque - before.engine.maxTorque * 1.15) < 0.01, 'engine torque moved');
  assert.equal(v.def.body.mass, before.body.mass + 40, 'rack mass');
  assert.equal(v.phys.mass, before.body.mass + 40, 'Jolt mass moved');
  const b = await topOf();
  const want = d.moduleReport(v, 'tunedEngine', 2).lines.find(l => l.key === 'topSpeed');
  console.log(`truck top speed ${a.toFixed(1)} → ${b.toFixed(1)} km/h with tuned engine II (reader: ${want.text})`);
  assert.ok(b / a > 1.08 && b / a < 1.22, `measured top speed up ~15 % (${(b / a * 100 - 100).toFixed(1)} %)`);
  d.setModules(v, []);
  assert.deepEqual(JSON.parse(JSON.stringify(v.def)), JSON.parse(JSON.stringify(before)), 'modules off: the preset exactly');
  d.dispose();
});

test('host statics (Build Kit bases): synced near the vehicles, a wall stops the jeep, footClear sees it', async () => {
  const wall = { key: 'w1', kind: 'box', at: [FAR[0], 251.5, FAR[1] + 25], half: [4, 1.5, 0.15], quat: [0, 0, 0, 1] };
  let on = true;
  const d = await createDrive({ ground: flat, statics: (x, z, r) => (on && Math.hypot(wall.at[0] - x, wall.at[2] - z) < r + 5 ? [wall] : []) });
  const v = d.addVehicle('jeep', null, { at: FAR, yaw: 0 }); d.enter(v, 'me', 0);
  run(d, 1);
  assert.equal(d.stats.statics, 1, 'the wall is a Jolt static');
  assert.equal(d.footClear(FAR[0], FAR[1] + 25, 0, v), 'a wall');
  run(d, 6, () => v.drive({ throttle: 0.6, steer: 0, handbrake: 0 }));
  assert.ok(v.state.pos[2] < FAR[1] + 25, `stopped by the wall (z ${(v.state.pos[2] - FAR[1]).toFixed(1)})`);
  on = false; d.refreshStatics();
  assert.equal(d.stats.statics, 0, 'taken away');
  run(d, 6, () => v.drive({ throttle: 0.6, steer: 0, handbrake: 0 }));
  assert.ok(v.state.pos[2] > FAR[1] + 30, 'drives on once it is gone');
  d.dispose();
});

test('recover: the pick (pure), the last safe spot every 5 s, lands upright and clear on a road or the safe spot', async () => {
  // the pure pick
  assert.deepEqual(pickRecoverSpot({ at: [0, 0], road: { x: 300, z: 0, yaw: 1 }, safe: { x: 5, z: 5, yaw: 0 } }), { kind: 'road', x: 300, z: 0, yaw: 1 });
  assert.equal(pickRecoverSpot({ at: [0, 0], road: { x: 401, z: 0 }, safe: { x: 5, z: 5, yaw: 0 } }).kind, 'safe');
  assert.equal(pickRecoverSpot({ at: [0, 0], road: null, safe: null }).kind, 'here');
  // a valley with a pit: flat ground, a 30 m wide steep-sided hole at z +80..110 (no way out), a road along x = FAR + 250
  const pit = (x, z) => { const d = Math.hypot(x - FAR[0], z - (FAR[1] + 95)); return d < 16 ? -12 + d * 0.2 : d < 22 ? -12 + 3.2 + (d - 16) * 1.5 : 0; };
  const ground = { heightAt: (x, z) => 250 + Math.min(0, pit(x, z)) };
  const road = { x0: FAR[0] + 250, nearest: (x, z, within) => { const p = { x: FAR[0] + 250, z: Math.max(FAR[1] - 500, Math.min(FAR[1] + 500, z)), yaw: 0 }; return Math.hypot(p.x - x, p.z - z) <= within ? p : null; } };
  const trunk = { x: FAR[0] + 250, z: FAR[1] + 95, r: 0.5, id: 't1' };
  for (const withRoad of [true, false]) {
    // the way-out rule: everything but the pit reaches home (Realm Kit: a road or trail within 150 m)
    const reachable = (x, z) => Math.hypot(x - FAR[0], z - (FAR[1] + 95)) > 24;
    const d = await createDrive({ ground, reachable, roads: withRoad ? road : null, trees: { near: (x, z, r) => (Math.hypot(trunk.x - x, trunk.z - z) < r ? [trunk] : []) } });
    const v = d.addVehicle('jeep', null, { at: FAR, yaw: 0 }); d.enter(v, 'me', 0);
    run(d, 6.5, () => v.drive({ throttle: 0.35, steer: 0, handbrake: 0 }));      // a safe spot is recorded on the way
    assert.ok(v.safe, 'a safe spot recorded while driving');
    const safe = { ...v.safe };
    assert.ok(Math.abs(safe.z - FAR[1]) < 60, 'the spot is on the flat before the pit');
    v.place([FAR[0], ground.heightAt(FAR[0], FAR[1] + 95) + 0.5, FAR[1] + 95], 0.3);    // dropped into the pit
    run(d, 2);
    assert.ok(d.unsafe(v), 'in the pit is not safe (' + d.unsafe(v) + ')');
    run(d, 6);
    assert.equal(v.safe.z, safe.z, 'the pit never becomes the safe spot');
    const r = d.recover(v);
    run(d, 2);
    assert.equal(r.kind, withRoad ? 'road' : 'safe');
    const p = v.state.pos;
    if (withRoad) {
      assert.ok(Math.abs(p[0] - (FAR[0] + 250)) < 16, `on the road (x off by ${(p[0] - FAR[0] - 250).toFixed(1)})`);
      assert.ok(Math.hypot(p[0] - trunk.x, p[2] - trunk.z) > 1.5 + trunk.r, 'clear of the trunk standing on the road spot');
    } else assert.ok(Math.hypot(p[0] - safe.x, p[2] - safe.z) < 16, 'back at the last safe spot');
    assert.ok(d.tilt(v) < 5 && v.state.contacts === 4, 'upright on its wheels');
    assert.equal(d.unsafe(v), null, 'a safe place');
    d.dispose();
  }
});

test('the test track: five surface lanes and a 14 % gravel grade', () => {
  const T = createTrack({ at: [0, 0] });
  assert.deepEqual(['paved', 'gravel', 'dirt', 'grass', 'mud'].map((s, i) => T.surfaceAt(60, -40 + 2.5 + i * 5)), ['paved', 'gravel', 'dirt', 'grass', 'mud']);
  assert.ok(Math.abs((T.heightAt(110, 26) - T.heightAt(100, 26)) / 10 - 0.14) < 1e-9, '14 % along the grade');
  assert.ok(T.roads.nearest(100, 40, 400), 'the track has roads for recover');
});
