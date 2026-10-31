// planInterior: every plan good, over every building in town and many seeds. "Good" = validate(): every door reachable from the
// street on both sides, every slot reachable, nothing blocking a door, nothing inside anything, every capacity the sim counts on
// has a real place. Pure: this file never loads three.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planInterior, validate, WALL_T } from '../js/sim/interior.js';
import { findPath, routeInside, outsideDoor, canReach } from '../js/sim/interior-nav.js';
import { realTown, readData } from './door-list.js';

const kinds = readData('buildings').kinds, wiring = readData('wiring');
const KINDS = Object.keys(kinds).filter(k => kinds[k].role !== 'public');
const sizes = k => (k === 'house' ? [[9.3, 11, 1], [10.4, 11, 2], [12.1, 11, 2], [12.7, 11, 1], [14.4, 11, 2]] : k === 'apartment' ? [[21, 16, 4], [23, 16, 5], [29, 16, 6]] : k === 'town_hall' || k === 'school' ? [[46, 34, 3], [44, 33, 2]] : [[10.9, 15, 2], [12.4, 15, 3], [15.7, 15, 2], [18.4, 15, 4]]);

test('every kind of building, every footprint, 40 seeds each: a good plan every time', () => {
  let n = 0, worst = 0;
  for (const k of KINDS) for (const [w, d, floors] of sizes(k)) for (let seed = 1; seed <= 40; seed++) {
    const house = k === 'house', garage = house && w >= 12.6 ? (seed % 2 ? 1 : -1) : 0, doorX = house ? (garage ? -garage * 1.4 : seed % 2 ? 1.4 : -1.4) : 0;
    const spec = { id: `t${k}${w}`, kind: k, w, d, floors, units: k === 'apartment' ? floors * 2 : undefined, doorX, garage, seed: seed * 977 };
    const P = planInterior(spec, wiring, kinds[k].slots);
    assert.deepEqual(validate(P, kinds[k].slots), [], `${k} ${w}x${d} seed ${seed}`);
    worst = Math.max(worst, P.tries); n++;
  }
  console.log(`    ${n} plans, worst took ${worst} tries`);
  assert.ok(n > 2000);
});

test('same seed, same plan; another seed, another plan', () => {
  const s = { id: 'x', kind: 'house', w: 12, d: 11, floors: 1, doorX: 1.4, seed: 5 };
  const a = planInterior(s, wiring, kinds.house.slots), b = planInterior({ ...s, id: 'y' }, wiring, kinds.house.slots), c = planInterior({ ...s, id: 'z', seed: 9 }, wiring, kinds.house.slots);
  assert.deepEqual(JSON.stringify(a.furn), JSON.stringify(b.furn));
  assert.notDeepEqual(JSON.stringify(a.furn), JSON.stringify(c.furn));
});

test('every building in town has its plan, and every slot can be walked to from the street', () => {
  const { plans, town } = realTown();
  assert.equal(plans.size, town.buildings.filter(b => b.kind !== 'park').length);
  let slots = 0, rooms = 0, doors = 0, things = 0, floors = 0;
  for (const P of plans.values()) {
    slots += P.slots.length; rooms += P.rooms.length; doors += P.doors.length; things += P.things.length; floors += P.levels;
    const from = outsideDoor(P);
    assert.ok(P.doors.some(d => d.a === 'out' && d.kind === 'front'), `${P.id} has no street door`);
    for (const s of P.slots) {
      const route = routeInside(P, from, { x: s.sx, z: s.sz, lv: s.lv });
      assert.ok(route, `${P.id} slot ${s.i} ${s.kind}`);
      assert.ok(Math.hypot(route[route.length - 1][0] - s.sx, route[route.length - 1][1] - s.sz) < 0.01);
    }
  }
  console.log(`    ${plans.size} buildings: ${floors} floors, ${rooms} rooms, ${doors} doors, ${slots} slots, ${things} things`);
});

test('a home has a place for everything a household does', () => {
  const { plans, town } = realTown();
  for (const b of town.buildings) {
    if (kinds[b.kind].role !== 'home') continue;
    const P = plans.get(b.id);
    for (const u of P.units) {
      const here = P.slots.filter(s => s.unit === u.u), count = k => here.filter(s => s.kind === k).length;
      for (const k of ['bed', 'stove', 'fridge', 'chair', 'shower', 'toilet', 'sofa', 'desk']) assert.ok(count(k) >= kinds[b.kind].slots[k], `${b.id} unit ${u.u}: ${k} ${count(k)}`);
      assert.ok(P.rooms.filter(r => r.unit === u.u).some(r => r.kind === 'bath'));
    }
  }
});

test('a wall never covers a door, and walls close: no gap in the shell but doors', () => {
  const { plans } = realTown();
  for (const P of plans.values()) for (const d of P.doors) {
    for (const w of P.walls) if (w.lv === d.lv) {
      const px = d.axis === 'x' ? d.x : d.x, pz = d.z;
      assert.ok(!(px > w.x0 + 1e-3 && px < w.x1 - 1e-3 && pz > w.z0 + 1e-3 && pz < w.z1 - 1e-3), `${P.id} ${d.id} is walled up`);
    }
  }
  // walk the outer ring of one building: only doors let a body through
  const P = [...plans.values()].find(p => p.kind === 'grocery'), r = { x: P.w / 2 - 0.4, z: 0 };
  assert.equal(canReach(P, 0, { x: P.w / 2 + 1, z: 0 }, r), true, 'round by the door');
  assert.ok(findPath(P, 0, { x: P.w / 2 + 1, z: 0 }, r).length >= 3, 'not straight through the side wall');
  assert.ok(WALL_T > 0);
});
