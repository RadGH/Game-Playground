// Farhaul — the ground a road is checked on, read from the realm (H5). Pure (no three.js): the page's road tool, the
// Node tests and later the co-op server use it.
//
//   townLots(realm)                → [{ id, name, x, z, yaw, bounds: [x0, z0, x1, z1] }] every town's plan (lots, streets
//                                    and fields: House Kit presets keep their fields inside the plan; Realm Kit has none
//                                    outside a town) in the town's own frame
//   townLotAt(lots, x, z, m = 2)   → the town whose plan (shrunk by m, so a road can end at a gate) holds (x, z), or null
//   realmGround(realm, lots)       → { heightAt, waterAt, noBuildAt } for createSim(data, { ground }) and checkRoad
//   roadProbe(realm, lots, rec)    → { h, wet, lot } at roadSamples(rec): what the page sends with a road command
//   roadSnaps(realm)               → { gates: [[x, z]…], roads: [[ax, az, bx, bz]…] } Realm Kit's town gates and road
//                                    stretches, for snapping a road's ends
import { PRESET_INFO, worldToTown } from '../../../realmkit/js/network.js';
import { roadSamples } from './sim/roads.js';

export function townLots(realm) {
  return (realm.settlements?.() || []).map(t => ({ id: t.id, name: t.name || '', x: t.x, z: t.z, yaw: t.yaw, R: t.R, bounds: PRESET_INFO[t.preset]?.bounds || [-t.R * 0.7, -t.R * 0.7, t.R * 0.7, t.R * 0.7] }));
}

export function townLotAt(lots, x, z, m = 2) {
  for (const t of lots) {
    if (Math.abs(x - t.x) > t.R + 5 || Math.abs(z - t.z) > t.R + 5) continue;
    const [lx, lz] = worldToTown(t, x, z), b = t.bounds;
    if (lx > b[0] + m && lx < b[2] - m && lz > b[1] + m && lz < b[3] - m) return t;
  }
  return null;
}

export function realmGround(realm, lots = townLots(realm)) {
  return {
    heightAt: (x, z) => realm.heightAt(x, z),
    waterAt: (x, z) => realm.waterAt(x, z),
    noBuildAt: (x, z) => (townLotAt(lots, x, z) ? 'town' : null),
  };
}

export function roadProbe(realm, lots, rec) {
  const S = roadSamples(rec), h = [], wet = [], lot = [];
  for (const [x, z] of S) {
    const g = realm.heightAt(x, z), wl = realm.waterAt(x, z);
    h.push(Math.round(g * 1000) / 1000);
    wet.push(wl != null && wl > g + 0.05 ? 1 : 0);
    lot.push(townLotAt(lots, x, z) ? 1 : 0);
  }
  return { h, wet, lot };
}

export function roadSnaps(realm) {
  const gates = [], roads = [];
  for (const t of realm.settlements?.() || []) for (const g of t.gates || []) gates.push([g.x, g.z, t.id]);
  for (const r of realm.roads?.() || []) { const p = r.pts; for (let i = 4; i < p.length; i += 4) roads.push([p[i - 4], p[i - 3], p[i], p[i + 1]]); }
  return { gates, roads };
}
