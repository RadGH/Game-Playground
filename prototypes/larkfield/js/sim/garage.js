// Larkfield — the farm's vehicles in the world (PLAN §2.6): where they live (the garage bays), what the ground under
// them is, mud, the overnight rules, Garage → Bring it home, the log grapple's cradle, the harvester's hopper, the
// waterer's tank and the buyer's docks. PURE: world.js passes the fleet (js/sim/vehicle.js createFleet), the farm, the
// ground and the save in; nothing here keeps state of its own.
//
//   garageBays(data, farm)                     → [{ at: [x, z], yaw }] world bays (data/vehicles.json _garage, farm-local
//                                              metres from the farm's middle; 2 at the start, 4 with garage_extension)
//   bayOf(bays, v)                             the bay a vehicle stands in (within 2 m) | -1
//   parkAt(fleet, data, v, spot, walk?)        put a vehicle (and its hitched trailer, straight behind) on a spot
//   bringHome(fleet, data, farm, v, opts)      → { ok, why?, bay }  the nearest free bay (the Garage's "Bring it home")
//   surfaceAt({ G, farm, wet }) → (x, z) → tarmac | gravel | dirt | grass | mud   the vehicle grip surface
//   onFarm(farm, x, z) / onRoad(G, x, z, farm?)   on a baked road or the farm lane
//   vergeOf(G, walk, v, data, farm?)          the nearest spot beside the road a vehicle fits (null: no room)
//   overnightVehicles(fleet, ctx)              everyone out; a vehicle left off the farm comes home, one on a road moves to
//                                              the verge; rain muddies what stands outside → [{ vehicle, kind, what }]
//   addMud(v, surface, metres, data, on)       driving on mud / dirt in the wet muddies the body (looks only)
//   grab(fleet, v, ctx) / drop(fleet, v, ctx)  the log grapple: a stump, a fallen log or the farm's log debris into the
//                                              cradle (4) / the cradle into a trailer (8) or onto the farm's log pile
//   emptyHopper(fleet, v, ctx)                 the harvester's hopper into the shipping bin or crates on a trailer beside it
//   dockAt(data, map, pos, r = 10)             a buyer whose shop door is within r m → shop id | null
import { tune } from './clock.js';
import { vehicleSpec, implementSpec, boxesOf, clearance } from './vehicle.js';
import { trailerSpec, placeOnHitch } from './trailer.js';
import { tileAt, inFarm, idx, GROUND, DEBRIS } from './farm.js';
import { clearStump } from './forest.js';
import * as Cr from './crates.js';
import { newBag, add, take, count } from './items.js';

const fwd = yaw => [Math.sin(yaw), Math.cos(yaw)];
const mid = farm => [farm.x0 + farm.w / 2, farm.z0 + farm.h / 2];
const r3 = v => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------ the garage
export function garageBays(data, farm, extended = false) {
  const G = data?.vehicles?._garage, [cx, cz] = mid(farm);
  const rows = [...(G?.bays || [[22, -12, 0], [27, -12, 0]]), ...(extended ? G?.extension || [] : [])];
  return rows.map(([x, z, yaw = 0]) => ({ at: [cx + x, cz + z], yaw }));
}
export const bayOf = (bays, v) => bays.findIndex(b => Math.hypot(b.at[0] - v.pos[0], b.at[1] - v.pos[2]) < 2);

/** Put a vehicle on a spot, facing yaw; a hitched trailer straight behind it. */
export function parkAt(fleet, data, v, spot, walk = null) {
  v.pos = [spot.at[0], walk ? walk.groundY(spot.at[0], spot.at[1]) : v.pos[1], spot.at[1]];
  v.yaw = spot.yaw; v.speed = 0; v.steer = 0; v.jack = false; v.reversing = false; v.braking = false;
  const t = v.trailer ? fleet.trailers[v.trailer] : null;
  if (t) {
    const sp = vehicleSpec(data, v.kind), ts = trailerSpec(data, t.kind), f = fwd(v.yaw);
    const h = [v.pos[0] + f[0] * sp.hitch[2] + Math.cos(v.yaw) * sp.hitch[0], v.pos[2] + f[1] * sp.hitch[2] - Math.sin(v.yaw) * sp.hitch[0]];
    t.yaw = v.yaw; placeOnHitch(t, ts, h);
    if (walk) t.pos[1] = walk.groundY(t.pos[0], t.pos[2]);
  }
}

/** Is a spot free for this vehicle (no other rig over it, and the ground lets it stand)? */
function spotFree(fleet, data, v, spot, walk) {
  const ghost = { ...v, pos: [spot.at[0], 0, spot.at[1]], yaw: spot.yaw, trailer: null };
  const env = { data, trailers: fleet.trailers };
  const mine = boxesOf(ghost, env);
  for (const o of fleet.vehicles) {
    if (o === v) continue;
    for (const b of boxesOf(o, env)) { const c = [b.cx, b.cz]; if (clearance(mine, c[0], c[1], Math.hypot(b.hw, b.hl)) < 0.2) return false; }
  }
  if (walk) for (const b of mine) if (walk.blockedAt(b.cx, b.cz, Math.min(b.hw, b.hl) * 0.9)) return false;
  return true;
}

export function bringHome(fleet, data, farm, v, { walk = null, extended = false } = {}) {
  if (!v) return { ok: false, why: 'No such vehicle' };
  if (v.seats.some(s => s != null)) return { ok: false, why: 'Someone is in it' };
  const bays = garageBays(data, farm, extended);
  if (bayOf(bays, v) >= 0) return { ok: false, why: 'It is home already' };
  const order = bays.map((b, i) => ({ b, i })).sort((a, b) => Math.hypot(a.b.at[0] - v.pos[0], a.b.at[1] - v.pos[2]) - Math.hypot(b.b.at[0] - v.pos[0], b.b.at[1] - v.pos[2]));
  for (const { b, i } of order) if (spotFree(fleet, data, v, b, walk)) { parkAt(fleet, data, v, b, walk); return { ok: true, bay: i }; }
  // every bay is taken: the yard beside the bays (a row behind them)
  for (let k = 1; k <= 6; k++) for (const b of bays) {
    const s = { at: [b.at[0], b.at[1] - k * 6], yaw: b.yaw };
    if (spotFree(fleet, data, v, s, walk)) { parkAt(fleet, data, v, s, walk); return { ok: true, bay: -1 }; }
  }
  return { ok: false, why: 'No room in the yard' };
}

// ------------------------------------------------------------------ ground under the wheels
export const onFarm = (farm, x, z) => { const [i, j] = tileAt(farm, x, z); return inFarm(farm, i, j); };
/** on a road: a baked road (not a footpath) or the farm's own lane (its path tiles) */
export const onRoad = (G, x, z, farm = null) => {
  const r = G?.roadAt?.(x, z); if (r && r.surface !== 'footpath') return true;
  if (!farm) return false;
  const [i, j] = tileAt(farm, x, z); return inFarm(farm, i, j) && farm.ground[idx(farm, i, j)] === GROUND.path;
};
const ROAD = { tarmac: 'tarmac', gravel: 'gravel', dirt: 'dirt', footpath: 'gravel', cobbles: 'tarmac' };
/** wet: today is a rain / storm / snow day (off the roads and tracks the ground is mud) */
export function surfaceAt({ G = null, farm = null, wet = false } = {}) {
  return (x, z) => {
    const r = G?.roadAt?.(x, z);
    if (r) return ROAD[r.surface] || 'gravel';
    if (farm) {
      const [i, j] = tileAt(farm, x, z);
      if (inFarm(farm, i, j)) {
        const g = farm.ground[idx(farm, i, j)];
        if (g === GROUND.path) return wet ? 'dirt' : 'gravel';
        if (g === GROUND.tilled) return wet ? 'mud' : 'dirt';
      }
    }
    return wet ? 'mud' : 'grass';
  };
}
/** Off the road: step sideways (keeping right first) until the whole rig stands clear of the road and fits. */
export function vergeOf(G, walk, v, data, farm = null) {
  const left = [Math.cos(v.yaw), -Math.sin(v.yaw)];
  for (let d = 1; d < 30; d += 0.5) for (const s of [-1, 1]) {
    const x = v.pos[0] + left[0] * s * d, z = v.pos[2] + left[1] * s * d;
    const ghost = { ...v, pos: [x, 0, z], trailer: null }, boxes = boxesOf(ghost, { data, trailers: {} });
    if (boxes.some(b => [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, l]) => onRoad(G, b.cx + (b.fx * b.hl * a + b.lx * b.hw * l) * 0.95, b.cz + (b.fz * b.hl * a + b.lz * b.hw * l) * 0.95, farm)))) continue;
    if (walk && boxes.some(b => walk.blockedAt(b.cx, b.cz, Math.min(b.hw, b.hl) * 0.9))) continue;
    return { at: [x, z], yaw: v.yaw };
  }
  return null;
}

// ------------------------------------------------------------------ mud (looks only; the hose by the garage washes it)
export function addMud(v, surface, metres, data, on = true) {
  if (!on || !metres) return;
  const k = surface === 'mud' ? tune(data, 'vehicles.mudPerMetre', 0.01) : surface === 'dirt' ? tune(data, 'vehicles.mudPerMetre', 0.01) * 0.2 : 0;
  if (k) v.mud = r3(Math.min(1, (v.mud || 0) + k * metres));
}

/**
 * The overnight rules (run in the night's first step): everyone gets out; a vehicle left off the farm is brought home
 * (a journal line); one left on a road is moved to the verge; on a wet day what stands outside the bays gets muddy.
 * ctx = { data, farm, G, walk, wet, mudOn, extended } → notes [{ vehicle, kind, what: 'home' | 'verge' }]
 */
export function overnightVehicles(fleet, { data, farm, G = null, walk = null, wet = false, mudOn = true, extended = false } = {}) {
  const notes = [], bays = garageBays(data, farm, extended);
  for (const v of fleet.vehicles) {
    v.seats = v.seats.map(() => null); v.speed = 0; v.steer = 0; v.lowered = false;
    if (!onFarm(farm, v.pos[0], v.pos[2])) {
      const r = bringHome(fleet, data, farm, v, { walk, extended });
      if (r.ok) notes.push({ vehicle: v.id, kind: v.kind, what: 'home' });
    } else if (onRoad(G, v.pos[0], v.pos[2], farm)) {
      const s = vergeOf(G, walk, v, data, farm);
      if (s) { parkAt(fleet, data, v, s, walk); notes.push({ vehicle: v.id, kind: v.kind, what: 'verge' }); }
    }
    if (wet && mudOn && bayOf(bays, v) < 0) v.mud = r3(Math.max(v.mud || 0, tune(data, 'vehicles.mudRain', 0.35)));
  }
  // a trailer left on its own off the farm comes home behind the bays too
  for (const t of Object.values(fleet.trailers)) {
    if (t.hitchedTo || onFarm(farm, t.pos[0], t.pos[2])) continue;
    const b = bays[bays.length - 1]; t.pos = [b.at[0] + 5, t.pos[1], b.at[1] - 6]; t.yaw = b.yaw;
    notes.push({ vehicle: t.id, kind: t.kind, what: 'home' });
  }
  return notes;
}

// ------------------------------------------------------------------ the log grapple
const grapplePoint = (v, data) => {
  const sp = vehicleSpec(data, v.kind), ip = implementSpec(data, v.implement?.kind), m = sp.mount;
  const z = m[2] + (ip?.centre || 0) * 2, f = fwd(v.yaw);
  return [v.pos[0] + f[0] * z, v.pos[2] + f[1] * z];
};
const cradle = v => (v.implement.load ||= []);
const loadCount = list => list.reduce((s, x) => s + x.n, 0);
const putLog = (list, item, n = 1) => { const r = list.find(x => x.item === item); if (r) r.n += n; else list.push({ item, n }); };

/**
 * Pick up one log with the grapple (4 in its cradle): a stump (the forest's, or the farm's stump debris), the farm's
 * fallen-log debris — each gives one log. ctx = { data, farm, forest, trees (G.trees), day } → { ok, why?, item, tile? }
 */
export function grab(fleet, v, { data, farm, forest, trees = null, day = 0 } = {}) {
  if (v.implement?.kind !== 'log_grapple') return { ok: false, why: 'Fit the log grapple first' };
  const ip = implementSpec(data, 'log_grapple'), list = cradle(v);
  if (loadCount(list) >= (ip.logs || 4)) return { ok: false, why: 'The cradle is full: drop them at the woodpile or in a trailer' };
  const [gx, gz] = grapplePoint(v, data), reach = 3;
  // the farm's own debris first (stumps and fallen logs on the grid)
  let best = null;
  if (farm) {
    const [ci, cj] = tileAt(farm, gx, gz);
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const i = ci + di, j = cj + dj; if (!inFarm(farm, i, j)) continue;
      const d = DEBRIS[farm.debris[idx(farm, i, j)]];
      if (!['stump_small', 'stump_big', 'log'].includes(d)) continue;
      const dist = Math.hypot(farm.x0 + i + 0.5 - gx, farm.z0 + j + 0.5 - gz);
      if (dist <= reach && (!best || dist < best.dist)) best = { dist, i, j };
    }
  }
  // a forest stump (felled trees leave one) near the grapple
  let stump = null;
  for (const [key, s] of Object.entries(forest?.stumps || {})) {
    const t = trees ? trees(gx, gz, reach + 1).find(x => x.key === key) : null;
    const at = t?.at || keyAt(key);
    const dist = Math.hypot(at[0] - gx, at[1] - gz);
    if (dist <= reach && (!stump || dist < stump.dist)) stump = { dist, key, s };
  }
  if (stump && (!best || stump.dist < best.dist)) {
    const r = clearStump(forest, stump.key, { data, day, implement: true });
    if (!r.ok) return { ok: false, why: r.why };
    const item = data.trees?.[stump.s.wood]?.log || 'log';
    putLog(list, item); v.implement.logs = loadCount(list);
    return { ok: true, item, stump: stump.key };
  }
  if (best) {
    const k = idx(farm, best.i, best.j);
    farm.debris[k] = 0; farm.ground[k] = GROUND.grass;
    putLog(list, 'log'); v.implement.logs = loadCount(list);
    return { ok: true, item: 'log', tile: [best.i, best.j] };
  }
  return { ok: false, why: 'No log or stump in reach' };
}
const keyAt = key => { const m = /^t(-?\d+)_(-?\d+)$/.exec(key); return m ? [m[1] / 10, m[2] / 10] : [Infinity, Infinity]; };

/**
 * Drop what the grapple (or a trailer) carries: beside the chopping block → the farm's log pile (split from there);
 * else into a trailer within 5 m (8 logs). ctx = { data, pile (save.logPile), blockAt [x, z] } → { ok, why?, n, to }
 */
export function drop(fleet, v, { data, pile, blockAt = null } = {}) {
  const from = v.implement?.kind === 'log_grapple' ? cradle(v) : v.trailer ? (fleet.trailers[v.trailer].load ||= []) : null;
  if (!from || !loadCount(from)) return { ok: false, why: 'No logs aboard' };
  const near = blockAt && Math.hypot(blockAt[0] - v.pos[0], blockAt[1] - v.pos[2]) <= 10;
  if (near) {
    const n = loadCount(from);
    for (const x of from) putLog(pile, x.item, x.n);
    from.length = 0; syncLogs(fleet, v);
    return { ok: true, n, to: 'pile' };
  }
  if (v.implement?.kind === 'log_grapple') {
    const t = Object.values(fleet.trailers).map(t => ({ t, d: Math.hypot(t.pos[0] - v.pos[0], t.pos[2] - v.pos[2]) })).filter(x => x.d <= 6).sort((a, b) => a.d - b.d)[0]?.t;
    if (!t) return { ok: false, why: 'Drive to the chopping block or beside a trailer' };
    const cap = trailerSpec(data, t.kind)?.logs || 0, load = (t.load ||= []);
    let n = 0;
    while (loadCount(load) < cap && loadCount(from)) { const x = from[0]; putLog(load, x.item, 1); x.n--; n++; if (!x.n) from.shift(); }
    syncLogs(fleet, v); t.logs = loadCount(load);
    return n ? { ok: true, n, to: t.id } : { ok: false, why: 'The trailer is full of logs' };
  }
  return { ok: false, why: 'Drive to the chopping block' };
}
function syncLogs(fleet, v) {
  if (v.implement) v.implement.logs = loadCount(v.implement.load || []);
  if (v.trailer && fleet.trailers[v.trailer]) fleet.trailers[v.trailer].logs = loadCount(fleet.trailers[v.trailer].load || []);
}
/** take one log off the farm's pile (the chopping block splits from it when the bag has none) */
export function takeFromPile(pile, item = null) {
  const x = pile.find(r => (!item || r.item === item) && r.n > 0); if (!x) return null;
  x.n--; if (!x.n) pile.splice(pile.indexOf(x), 1);
  return x.item;
}

// ------------------------------------------------------------------ the harvester's hopper
/**
 * Empty the hopper: by the shipping bin (within 8 m) → into the bin (paid overnight, as the player's); beside a trailer
 * (within 6 m, its crate spaces) → packed into crates loaded on it. ctx = { data, bin (save.bin), binAt [x, z], by, perks }
 * → { ok, why?, n, to: 'bin' | trailer id }
 */
export function emptyHopper(fleet, v, { data, bin, binAt = null, by = null, perks = [] } = {}) {
  const I = v.implement;
  if (!I?.hopper || implementSpec(data, I.kind)?.verbs?.[0] !== 'harvest') return { ok: false, why: 'No hopper to empty' };
  const n = I.hopper.reduce((s, x) => s + (x ? x.n : 0), 0);
  if (!n) return { ok: false, why: 'The hopper is empty' };
  if (binAt && Math.hypot(binAt[0] - v.pos[0], binAt[1] - v.pos[2]) <= 8) {
    for (const s of I.hopper) if (s) { const b = bin.find(x => x.item === s.item && x.q === s.q && x.by === by); if (b) b.n += s.n; else bin.push({ item: s.item, q: s.q, n: s.n, by }); }
    I.hopper.fill(null);
    return { ok: true, n, to: 'bin' };
  }
  const t = Object.values(fleet.trailers).map(t => ({ t, d: Math.hypot(t.pos[0] - v.pos[0], t.pos[2] - v.pos[2]) })).filter(x => x.d <= 6 && trailerSpec(data, x.t.kind)?.crates).sort((a, b) => a.d - b.d)[0]?.t;
  if (!t) return { ok: false, why: 'Drive to the shipping bin or beside a trailer' };
  let moved = 0;
  for (const s of I.hopper.filter(Boolean).map(x => ({ ...x }))) {
    const made = Cr.pack(fleet.crates, I.hopper, data, { item: s.item, q: s.q, at: [t.pos[0], 0, t.pos[2]], perks });
    for (const cid of made.crates) {
      const r = Cr.load(fleet.crates, cid, t, data);
      if (!r.ok) {   // the trailer is full: what didn't fit goes back into the hopper
        const c = fleet.crates.list.find(x => x.id === cid); add(I.hopper, data, c.item, c.q, c.n);
        fleet.crates.list = fleet.crates.list.filter(x => x.id !== cid);
        continue;
      }
      moved += fleet.crates.list.find(x => x.id === cid).n;
    }
  }
  return moved ? { ok: true, n: moved, to: t.id } : { ok: false, why: 'The trailer is full' };
}

// ------------------------------------------------------------------ buyers' docks
export function dockAt(data, map, pos, r = 10) {
  let best = null;
  for (const [id, s] of Object.entries(data.shops || {})) {
    if (id.startsWith('_') || !s.buys) continue;
    const door = Object.values(map?.shopDoors || {}).find(d => d.lot === s.lot);
    if (!door) continue;
    const d = Math.hypot(door.at[0] - pos[0], door.at[1] - pos[2]);
    if (d <= r && (!best || d < best.d)) best = { id, d };
  }
  return best?.id || null;
}
void newBag; void take; void count;
