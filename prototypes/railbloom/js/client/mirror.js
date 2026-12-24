// The page's copy of the game state: filled from the host's snapshot, kept current by its change messages. It has the
// same shape as the sim's state, so the sim's own planning functions (planRoad, planZone, placeCheck…) run on it for
// the ghosts — what the ghost says is exactly what the host will check.
import { N, PARCEL, PN } from '../sim/worldgen.js';
import { TILE_LAYERS } from '../sim/consts.js';

export function createMirror({ tuning, data }) {
  const M = {
    ready: false, N, day: 0, age: 0, research: 0, researchMonth: 0,
    towns: [], parcels: [], buildings: {}, players: {}, order: [], options: {}, purse: 0, budget: {}, grids: [], history: [], milestones: {},
    maps: {}, feed: [], lines: [], rail: null,
    _T: tuning, _D: data,
    dirtyChunks: new Set(), dirtyBuildings: new Set(), dirtyTiles: [], listeners: {},
  };
  const emit = (k, v) => { for (const f of M.listeners[k] || []) f(v); };
  M.on = (k, f) => { (M.listeners[k] ||= []).push(f); return () => { M.listeners[k] = M.listeners[k].filter(g => g !== f); }; };
  const chunkOf = i => { const x = i % N, z = (i - x) / N; return Math.floor(z / PARCEL) * PN + Math.floor(x / PARCEL); };

  M.applySnap = (s) => {
    Object.assign(M, {
      day: s.day, age: s.age, research: s.research, seed: s.seed, kind: s.kind,
      world: { ...s.world, N, TILE: 16, PARCEL, PN, trees: s.trees },
      road: s.road, roadDir: s.roadDir, struct: s.struct, roadH: s.roadH, zone: s.zone, bld: s.bld, trees: s.trees, util: s.util, railT: s.railT,
      parcels: s.parcels, towns: s.towns, buildings: s.buildings, players: s.players, order: s.order, options: s.options, purse: s.purse,
      rail: s.rail, lines: s.lines || [], feed: s.feed || [], history: s.history || [], milestones: s.milestones || {},
      grids: s.grids || [], budget: s.budget || {}, researchMonth: s.researchMonth || 0, researchParts: s.researchParts || null,
    });
    M.maps = { traffic: s.maps?.traffic || new Uint8Array(N * N), lv: s.maps?.lv || new Uint8Array(N * N) };
    M.ready = true;
    for (let c = 0; c < PN * PN; c++) M.dirtyChunks.add(c);
    emit('snap', M);
  };

  M.applyChanges = (c) => {
    const ageWas = M.age;
    M.day = c.day; M.age = c.age; M.research = c.research; M.researchMonth = c.researchMonth ?? M.researchMonth; M.purse = c.purse;
    if (c.tiles) {
      const t = c.tiles;
      for (let j = 0; j < t.at.length; j++) {
        const i = t.at[j];
        for (const L of TILE_LAYERS) M[L][i] = t[L][j];
        M.bld[i] = t.bld[j]; M.roadH[i] = t.roadH[j]; M.dirtyTiles.push(i);
        M.dirtyChunks.add(chunkOf(i));
        // a tile on a chunk's edge changes how its neighbour draws (road links, terrain under a building)
        const x = i % N, z = (i - x) / N;
        if (x % PARCEL === 0 && x) M.dirtyChunks.add(chunkOf(i - 1));
        if (x % PARCEL === PARCEL - 1 && x < N - 1) M.dirtyChunks.add(chunkOf(i + 1));
        if (z % PARCEL === 0 && z) M.dirtyChunks.add(chunkOf(i - N));
        if (z % PARCEL === PARCEL - 1 && z < N - 1) M.dirtyChunks.add(chunkOf(i + N));
      }
    }
    if (c.buildings) {
      for (const b of c.buildings.up) { M.buildings[b.id] = b; M.dirtyBuildings.add(b.id); }
      for (const id of c.buildings.rm) { delete M.buildings[id]; M.dirtyBuildings.add(id); }
    }
    if (c.towns) M.towns = c.towns;
    if (c.parcels) M.parcels = c.parcels;
    if (c.players) M.players = c.players;
    if (c.order) M.order = c.order;
    if (c.options) M.options = c.options;
    if (c.month) { Object.assign(M, { budget: c.month.budget || M.budget, grids: c.month.grids || M.grids, researchParts: c.month.researchParts, milestones: c.month.milestones || M.milestones }); if (c.month.history) M.history.push(...c.month.history); emit('month', M); }
    if (c.maps) { Object.assign(M.maps, c.maps); emit('maps', M); }
    if (c.feed) { M.feed = c.feed; emit('feed', M); }
    if (c.rail !== undefined) { M.rail = c.rail; emit('rail', M); }
    if (c.lines) { M.lines = c.lines; emit('lines', M); }
    if (c.events) for (const e of c.events) emit('event', e);
    if (M.age !== ageWas) emit('age', M.age);
    emit('change', c);
  };

  M.money = (pid) => M.options.sharedMoney ? M.purse : (M.players[pid]?.money ?? 0);
  return M;
}
