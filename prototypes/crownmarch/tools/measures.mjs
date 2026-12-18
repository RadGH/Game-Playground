// Crownmarch — the March's measures, the numbers PLAN "The map" holds it to (from the reference map's structure):
// blocked share, water, woods, lairs (count, spacing, the harder quarter), the walk from the Crossing to the Black Keep
// (1.3–1.7 × the straight line), what can be reached on foot. Pure; used by tests/march.test.mjs and tools/march-preview.mjs (a check, not part of the game).
import { KIND } from '../js/sim/grid.js';
import { createFlows, UNREACHED } from '../js/sim/flow.js';

/** The walkable cell at the top of the keep's causeway, just outside the castle (the "door" a march aims at). */
export function keepDoorCell(M) {
  const K = M.places.keep, g = M.grid;
  if (K.gates?.length) { const c = K.gates[0].cell; return g.walkable(c) ? c : g.nearestWalkable(c, 4); }
  const r = Math.min(K.castle.size[0], K.castle.size[1]) / 2 + 10;
  for (let k = 0; k < 40; k++) {
    const rr = r + k * 2;
    const x = K.at[0] + Math.cos(K.causeway.dir) * rr, z = K.at[1] + Math.sin(K.causeway.dir) * rr;
    const c = g.cellAt(x, z);
    if (g.walkable(c)) return c;
  }
  return g.nearestWalkable(g.cellAt(K.at[0] + Math.cos(K.causeway.dir) * r, K.at[1] + Math.sin(K.causeway.dir) * r), 12);
}

export function marchMeasures(M) {
  const g = M.grid, N = g.N;
  let blocked = 0, water = 0, wood = 0, ridge = 0, burnt = 0;
  for (let c = 0; c < N; c++) {
    if (g.block[c]) blocked++;
    const k = g.kind[c];
    if (k === KIND.WATER || k === KIND.SHALLOW) water++;
    if (k === KIND.WOOD) wood++;
    if (k === KIND.RIDGE || k === KIND.CLIFF) ridge++;
    if (k === KIND.BURNT) burnt++;
  }
  const start = M.places.crossing.at, startCell = g.cellAt(start[0], start[1]);
  const F = createFlows(g);
  const fromStart = F.field([startCell]);
  let walkable = 0, reached = 0;
  for (let c = 0; c < N; c++) if (g.block[c] === 0) { walkable++; if (fromStart.dist[c] !== UNREACHED) reached++; }
  const door = keepDoorCell(M);
  const toDoor = F.field([door]);
  const walk = F.pathLength(toDoor, startCell);
  const [dx, dz] = g.centre(door);
  const straight = Math.hypot(dx - start[0], dz - start[1]);
  const L = M.lairs;
  const nn = L.map(a => Math.min(...L.filter(b => b !== a).map(b => Math.hypot(a.x - b.x, a.z - b.z))));
  const sorted = [...nn].sort((a, b) => a - b);
  const lairStart = Math.min(...L.map(l => Math.hypot(l.x - start[0], l.z - start[1])));
  const unreachedLairs = L.filter(l => fromStart.dist[g.cellAt(l.x, l.z)] === UNREACHED).length;
  const towns = M.places.towns;
  const townGap = towns.length >= 2 ? Math.hypot(towns[0].at[0] - towns[1].at[0], towns[0].at[1] - towns[1].at[1]) : 0;
  const waystonesReached = M.places.waystones.filter(w => fromStart.dist[g.cellAt(w.at[0], w.at[1])] !== UNREACHED).length;
  const townsReached = towns.filter(t => fromStart.dist[g.nearestWalkable(g.cellAt(t.at[0], t.at[1]), 6)] !== UNREACHED).length;
  const r1 = v => Math.round(v * 1000) / 10;
  return {
    cells: N, blockedPct: r1(blocked / N), waterPct: r1(water / N), woodPct: r1(wood / N), ridgePct: r1(ridge / N), burntPct: r1(burnt / N),
    reachedPct: r1(reached / walkable), trees: M.trees.length, giants: M.trees.filter(t => t.h >= 35).length,
    lairs: L.length, hardLairs: L.filter(l => l.hard).length, lairSpacingMin: Math.round(sorted[0] || 0), lairSpacingMedian: Math.round(sorted[Math.floor(sorted.length / 2)] || 0),
    lairNearestStart: Math.round(lairStart), unreachedLairs,
    keepDoorCell: door, keepWalk: Math.round(walk), keepStraight: Math.round(straight), keepRatio: Math.round(walk / straight * 100) / 100,
    townGap: Math.round(townGap), townsReached, waystonesReached,
  };
}
