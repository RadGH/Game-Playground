// The real town, and every door in it. Shared by tools/list-doors.mjs and tests/doors.test.js.
import { readFileSync } from 'node:fs';
import { FIRST_MAP } from '../js/world/first-map.js';
import { buildWorld } from '../js/world/build-world.js';
import { buildNetwork } from '../js/world/routes.js';
import { townFromWorld } from '../js/sim/world-town.js';
import { buildingPlan } from '../js/sim/places.js';

export const readData = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
export function realTown() {
  const world = buildWorld(FIRST_MAP), kinds = readData('buildings'), wiring = readData('wiring'), town = townFromWorld(world, kinds), net = buildNetwork(world);
  const plans = new Map();
  for (const b of town.buildings) { const p = buildingPlan(b, kinds.kinds[b.kind], wiring); if (p) plans.set(b.id, p); }
  return { world, town, net, plans, kinds, wiring };
}
export function allDoors(T = realTown()) {
  const rows = [];
  for (const b of T.town.buildings) {
    const plan = T.plans.get(b.id); if (!plan) continue;
    const name = id => (id === 'out' ? 'street' : plan.rooms.find(r => r.id === id).kind);
    for (const d of plan.doors) rows.push([b.id, b.kind, d.id, d.lv, d.kind, name(d.a), name(d.b), d.x, d.z]);
  }
  return rows;
}
