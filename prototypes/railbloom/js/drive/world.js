// The city as a driving level: Drive Kit's arcade world adapter read straight from the mirror (tiles across, draw units
// up — the same units the map is drawn in). Buildings are solid to their roofs, dense woods are solid to a car, water
// stops cars (a bridge tile is road, not water), roads are fast (avenues and highways faster), bridges carry you on their
// deck, tunnels under the hill. Traffic cars are solid too (R7), for a car: the helicopter flies over them.
import { N } from '../sim/worldgen.js';
import { STRUCT } from '../sim/consts.js';
import { YS, groundY } from '../render/units.js';
import { buildingTop, buildingSpire } from '../render/heights.js';

const ROAD_SPEED = [0, 1, 1.2, 1.5];

export function createDriveWorld(M, traffic = null) {
  const W = M.world;
  const tile = (x, z) => { const tx = Math.floor(x), tz = Math.floor(z); return tx < 0 || tz < 0 || tx >= N || tz >= N ? -1 : tz * N + tx; };
  const waterTop = (i) => W.wl[i] * YS;
  const world = {
    bounds: [0.3, 0.3, N - 0.3, N - 0.3],
    /** The surface: a bridge or tunnel deck on its road tile, the water's surface over water, else the ground. */
    groundAt(x, z) {
      const i = tile(x, z); if (i < 0) return 0;
      if (M.road[i] && M.struct[i] !== STRUCT.GROUND) return M.roadH[i] * YS;
      const g = groundY(W, x, z);
      return W.water[i] ? Math.max(g, waterTop(i)) : g;
    },
    /** Height above that surface of what stands here: a building (its spire near the middle), a dense wood. */
    solidAt(x, z) {
      const i = tile(x, z); if (i < 0) return 0;
      const id = M.bld[i];
      if (id >= 0) {
        const b = M.buildings[id];
        if (b) {
          const base = b.y * YS - 0.04, top = buildingTop(b);
          if (top <= 0.05) return 0;                      // a park, a plaza: drive across
          const cx = b.x + b.w / 2, cz = b.z + b.d / 2, near = Math.abs(x - cx) < 0.3 && Math.abs(z - cz) < 0.3;
          const h = base + (near ? buildingSpire(b) : top) - groundY(W, x, z);
          return Math.max(0.06, h);
        }
      }
      if (!M.road[i] && M.trees[i] >= 2) return 1.5;    // a wood: big trees (lessons 74)
      if (M.road[i] && traffic?.solidAt(x, z)) return 0.09;      // R7: another car — solid, to hit or to steer round
      return 0;
    },
    waterAt(x, z) { const i = tile(x, z); if (i < 0) return true; return !!W.water[i] && !(M.road[i] && M.struct[i] === STRUCT.BRIDGE); },
    roadAt(x, z) { const i = tile(x, z); return i < 0 ? 0 : ROAD_SPEED[M.road[i]] || 0; },
    roughAt(x, z) { const i = tile(x, z); if (i < 0) return 0; return M.trees[i] === 1 ? 0.6 : 0; },
    /** In a road tunnel (the car is drawn inside the hill: show a marker over it). */
    tunnelAt(x, z) { const i = tile(x, z); return i >= 0 && !!M.road[i] && M.struct[i] === STRUCT.TUNNEL; },
    /** The ground itself (for shadows over water and roofs). */
    baseAt(x, z) { return groundY(W, x, z); },
  };
  return world;
}
