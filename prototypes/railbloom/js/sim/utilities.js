// Power and water. Both run along roads, rails, zoned land and buildings (wires and pipes go with them), so a road or
// rail link between two towns also joins their grids (§3.4: shared grids). A grid with less supply than use powers a
// share of its buildings (the same ones each time, by id) and the HUD pill turns amber at 85 %, red over 100 %.
import { N } from './worldgen.js';
import { BST } from './consts.js';
import { idx, markTile, markBuilding } from './build.js';
import { hash01 } from './rng.js';

/** How far (tiles) a placed building's own line reaches to a street, zone, rail or another building. */
export const SERVICE_REACH = 3;
/** Would a w × d building at (x, z) be joined to anything (a street, zone, rail, another building)? For the ghost. */
export function joinsGrid(S, x, z, w, d) {
  const R = SERVICE_REACH + 1;      // its own reach, and things one tile past it touch the reach
  for (let zz = Math.max(0, z - R); zz < Math.min(N, z + d + R); zz++) for (let xx = Math.max(0, x - R); xx < Math.min(N, x + w + R); xx++) {
    if (xx >= x && xx < x + w && zz >= z && zz < z + d) continue;
    const i = zz * N + xx;
    if (S.road[i] > 0 || S.bld[i] >= 0 || S.zone[i] > 0 || S.railT[i] > 0) return true;
  }
  return false;
}
const POWER_USE = 0.025, WATER_USE = 0.06, CIVIC_POWER = 3, CIVIC_WATER = 8;

export function powerOut(S, b) {
  const D = S._D.byId[b.kind];
  if (!D?.power || b.s !== BST.OK) return 0;
  if (D.windy) {
    const W = S.world, h = W.H[b.z * (N + 1) + b.x];
    let k = 1 + Math.max(0, Math.min(0.6, (h - 30) / 150));
    if (W.land[idx(b.x, b.z)] === 4) k += 0.25;        // sand: by the sea
    return D.power * k;
  }
  return D.power;
}
export const waterOut = (S, b) => { const D = S._D.byId[b.kind]; return D?.water && b.s === BST.OK ? D.water : 0; };
export const powerUse = (S, b) => b.civic ? (S._D.byId[b.kind]?.power ? 0 : CIVIC_POWER) : ((b.pop || 0) + (b.jobs || 0) + (b.s === BST.BUILDING ? 4 : 0)) * POWER_USE + 0.2;
export const waterUse = (S, b) => b.civic ? (S._D.byId[b.kind]?.water ? 0 : CIVIC_WATER) : ((b.pop || 0) + (b.jobs || 0)) * WATER_USE + 0.5;

/** Label the grids, sum supply / use per grid, decide which buildings have power and water; write util bits
 *  (1 = power, 2 = water) for every tile: a building's own state, or what its grid offers to empty zoned land. */
export function updateGrids(S) {
  const NN = N * N, comp = new Int32Array(NN).fill(-1);
  // R7: every placed building runs its own short line — the ground within SERVICE_REACH tiles of it carries power and
  // water too, so a plant set down a little way off the street still feeds the town (the first playtest's town never
  // grew: its coal plant stood two tiles from the road and nothing said so)
  const halo = new Uint8Array(NN);
  for (const b of Object.values(S.buildings)) {
    if (!b.civic) continue;
    for (let z = Math.max(0, b.z - SERVICE_REACH); z < Math.min(N, b.z + b.d + SERVICE_REACH); z++) for (let x = Math.max(0, b.x - SERVICE_REACH); x < Math.min(N, b.x + b.w + SERVICE_REACH); x++) halo[z * N + x] = 1;
  }
  const conducts = i => S.road[i] > 0 || S.bld[i] >= 0 || S.zone[i] > 0 || S.railT[i] > 0 || halo[i] > 0;
  const grids = [];
  const stack = [];
  for (let s = 0; s < NN; s++) {
    if (comp[s] >= 0 || !conducts(s)) continue;
    const g = grids.length; grids.push({ id: g, tiles: 0, power: { supply: 0, use: 0 }, water: { supply: 0, use: 0 }, towns: new Set() });
    comp[s] = g; stack.push(s);
    while (stack.length) {
      const i = stack.pop(), x = i % N, z = (i - x) / N; grids[g].tiles++;
      // all eight neighbours (R7): a street drawn on the diagonal carries power like any other
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const xx = x + dx, zz = z + dz;
        if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue;
        const j = zz * N + xx;
        if (comp[j] < 0 && conducts(j)) { comp[j] = g; stack.push(j); }
      }
    }
  }
  const blds = Object.values(S.buildings);
  for (const b of blds) {
    const G = grids[comp[idx(b.x, b.z)]];
    if (!G) continue;
    b.grid = G.id;
    G.power.supply += powerOut(S, b); G.water.supply += waterOut(S, b);
    if (b.s !== BST.ABANDONED) { G.power.use += powerUse(S, b); G.water.use += waterUse(S, b); }
    if (b.town >= 0) G.towns.add(b.town);
  }
  for (const G of grids) {
    G.power.ratio = G.power.use ? Math.min(1, G.power.supply / G.power.use) : (G.power.supply > 0 ? 1 : 0);
    G.water.ratio = G.water.use ? Math.min(1, G.water.supply / G.water.use) : (G.water.supply > 0 ? 1 : 0);
  }
  const util = new Uint8Array(NN);
  for (let i = 0; i < NN; i++) {
    const G = grids[comp[i]];
    if (!G || S.bld[i] >= 0) continue;
    util[i] = (G.power.supply > 0 && G.power.ratio >= 0.999 ? 1 : 0) | (G.water.supply > 0 && G.water.ratio >= 0.999 ? 2 : 0);
  }
  for (const b of blds) {
    const G = grids[b.grid];
    const D = S._D.byId[b.kind];
    const pw = !!G && (D?.power > 0 || (G.power.supply > 0 && hash01(b.id, 1, 5) < G.power.ratio));
    const wt = !!G && (D?.water > 0 || (G.water.supply > 0 && hash01(b.id, 2, 5) < G.water.ratio));
    if (b.pw !== pw || b.wt !== wt) { b.pw = pw; b.wt = wt; markBuilding(S, b.id); }
    const v = (pw ? 1 : 0) | (wt ? 2 : 0);
    for (let zz = b.z; zz < b.z + b.d; zz++) for (let xx = b.x; xx < b.x + b.w; xx++) util[idx(xx, zz)] = v;
  }
  for (let i = 0; i < NN; i++) if (util[i] !== S.util[i]) { S.util[i] = util[i]; markTile(S, i); }
  S._comp = comp;
  S.grids = grids.filter(G => G.power.supply || G.power.use > 1).map(G => ({ id: G.id, power: G.power, water: G.water, towns: [...G.towns] }));
  S._powerDirty = false;
}
