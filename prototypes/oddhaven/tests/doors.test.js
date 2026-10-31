// PLAN M3's pass test: every race through every door. The list of doors is a real file (data/doors.json, tools/list-doors.mjs). Sizes are
// the biggest body each race can roll, measured on the real model (data/race-sizes.json), at the scale indoors draws them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFeet } from '../js/world/walker.js';
import { toWorld, indoorScale, DOOR_H } from '../js/sim/interior.js';
import { canReach, outsideDoor } from '../js/sim/interior-nav.js';
import { allDoors, realTown, readData } from './door-list.js';

const T = realTown(), races = readData('race-sizes').races, RACES = Object.keys(races);
const bodyOf = r => { const R = races[r], s = indoorScale(R.tall, Math.max(R.wide, R.deep)); return { scale: s, tall: R.tall * s, radius: Math.max(R.wide, R.deep) * s / 2 }; };

test('nine races, and each fits a door standing up', () => {
  assert.equal(RACES.length, 9);
  for (const r of RACES) { const b = bodyOf(r); assert.ok(b.tall <= DOOR_H, `${r} is ${b.tall.toFixed(2)} m tall indoors`); assert.ok(b.scale >= 0.6, `${r} shrinks too far (${b.scale})`); console.log(`    ${r.padEnd(9)} ${b.tall.toFixed(2)} m tall, ${(b.radius * 2).toFixed(2)} m wide, drawn at x${b.scale.toFixed(2)}`); }
});

test('data/doors.json is the list of every door in the game', () => {
  const file = readData('doors'), now = allDoors(T);
  assert.equal(file.count, now.length, 'run tools/list-doors.mjs');
  assert.deepEqual(file.doors, now, 'run tools/list-doors.mjs');
  assert.ok(now.length > 1000);
  console.log(`    ${now.length} doors`);
});

test('every race walks through every door, both ways, on the real walls', () => {
  const feet = createFeet(T.world, T.net, { plans: id => T.plans.get(id) ?? null }), byId = new Map(T.world.buildings.map(b => [b.id, b]));
  let walks = 0;
  for (const race of RACES) {
    const { radius } = bodyOf(race);
    for (const b of T.town.buildings) {
      const plan = T.plans.get(b.id); if (!plan) continue;
      const w0 = byId.get(b.id), fr = { cx: w0.x, cz: w0.z, yaw: w0.yaw };
      for (const d of plan.doors) {
        for (const side of [-1, 1]) {
          const off = radius + 0.12, ax = d.axis === 'x' ? d.x : d.x + side * off, az = d.axis === 'x' ? d.z + side * off : d.z, bx = d.axis === 'x' ? d.x : d.x - side * off, bz = d.axis === 'x' ? d.z - side * off : d.z;
          const A = toWorld(fr, ax, az), B = toWorld(fr, bx, bz), w = { x: A.x, z: A.z, lv: d.lv, r: radius, yaw: 0, speed: 0 };
          for (let i = 0; i < 90 && Math.hypot(B.x - w.x, B.z - w.z) > 0.15; i++) feet.step(w, B.x - w.x, B.z - w.z, 5.2, 1 / 30);
          assert.ok(Math.hypot(B.x - w.x, B.z - w.z) <= 0.2, `${race} stuck at ${b.id} door ${d.id} (${d.kind}) from side ${side}: ${Math.hypot(B.x - w.x, B.z - w.z).toFixed(2)} m short`);
          walks++;
        }
      }
    }
  }
  console.log(`    ${walks} walks`);
});

test('every race finds a way from the street to every door, by the same search the page uses', () => {
  let n = 0;
  for (const race of RACES) {
    const r = bodyOf(race).radius;
    for (const plan of T.plans.values()) {
      const from = outsideDoor(plan);
      for (const d of plan.doors) {
        const p = d.axis === 'x' ? { x: d.x, z: d.z - 0.5 } : { x: d.x, z: d.z };
        if (d.lv === 0) assert.ok(canReach(plan, 0, p, from, r) || canReach(plan, 0, { x: p.x, z: d.z + 0.5 }, from, r), `${race} ${plan.id} ${d.id}`);
        else assert.ok(canReach(plan, d.lv, p, plan.lift, r) || canReach(plan, d.lv, { x: p.x, z: d.z + 0.5 }, plan.lift, r), `${race} ${plan.id} ${d.id} floor ${d.lv}`);
        n++;
      }
    }
  }
  console.log(`    ${n} routes`);
});
