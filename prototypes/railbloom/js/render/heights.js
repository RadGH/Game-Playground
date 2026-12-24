// How tall a building stands, in draw units above its base (b.y × YS) — the same shapes blocks.js draws (FLOOR a storey,
// its civic table). Used where something must meet a roof: the drive mini game's solid buildings and the helicopter's
// floor, and the fires' flames. Keep CIVIC_TOP in step with blocks.js CIVIC (h, tower, stack).
import { FLOOR } from './blocks.js';
import { BST } from '../sim/consts.js';

const CIVIC_TOP = {
  _: 0.5, townhall: 0.9, plaza: 0, park: 0, stadium: 0.7, power_coal: 0.9, power_gas: 0.6, power_wind: 0.12, power_hydro: 0.8,
  power_solar: 0.06, power_fusion: 1.0, water_pump: 0.35, water_tower: 0.12, water_works: 0.4, fire: 0.55, fire_hq: 0.75, clinic: 0.5, hospital: 1.2, school: 0.5,
  university: 0.9, lab: 0.7, bus_depot: 0.45, airport: 0.4, vertiport: 0.3, landmark_expo: 1.4, landmark_elevator: 1.2,
};
/** Thin things on a civic building (a tower, a chimney): their top, and they stand near the middle only. */
const CIVIC_SPIRE = { townhall: 1.9, power_coal: 2.34, power_gas: 1.56, power_wind: 2.2, water_tower: 1.7, fire_hq: 1.6, university: 1.9, airport: 1.5, landmark_elevator: 9.3 };

/** The roof's height above the building's base. */
export function buildingTop(b) {
  if (!b) return 0;
  if (b.s === BST.BUILDING) return Math.max(0.12, (b.st || 1) * FLOOR * 0.45);
  if (b.civic) return CIVIC_TOP[b.kind] ?? CIVIC_TOP._;
  const H = Math.max(1, b.st || 1) * FLOOR;
  if (b.kind === 'res' && b.lvl === 1 && (b.age || 0) < 2) return H * 0.9 + 0.2;
  if (b.kind === 'ind') return H * 1.3;
  return H;
}
/** The tallest thin part (tower, chimney, mast) of a building, or its roof. */
export function buildingSpire(b) {
  if (!b) return 0;
  if (b.civic && b.s !== BST.BUILDING) return Math.max(buildingTop(b), CIVIC_SPIRE[b.kind] || 0);
  if (!b.civic && b.st > 24) return buildingTop(b) + 0.6;
  return buildingTop(b);
}
