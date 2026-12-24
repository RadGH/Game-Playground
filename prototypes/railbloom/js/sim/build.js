// Player commands that change the map: land tiles, towns, roads (with bridges / tunnels), zones, placed buildings,
// clearing. Every command is checked here (money, land access, ground) and returns { ok, why?, cost? } — the same
// checks the page's ghost shows before you let go (planRoad / zoneCost / placeCheck are called by both).
import { N, PARCEL, PN, WATER, LAND, parcelOf, tileCorners, tileHeight } from './worldgen.js';
import { DIRS, ROAD, ROAD_KINDS, STRUCT, ZONE, packZone, zoneOf, BST } from './consts.js';
import { purseOf, spend } from './state.js';
import { townName } from './names.js';

export const idx = (x, z) => z * N + x;
const inMap = (x, z) => x >= 0 && z >= 0 && x < N && z < N;

export function markTile(S, i) { (S._dirty ||= new Set()).add(i); }
export function markBuilding(S, id) { (S._bchg ||= new Set()).add(id); }
export function event(S, e) { (S._events ||= []).push({ day: S.day, ...e }); }
export function markPower(S) { S._powerDirty = true; }

/** Can player pid build on tile i? → null when yes, else the reason. */
export function accessWhy(S, pid, i) {
  const x = i % N, z = (i - x) / N, P = S.parcels[parcelOf(x, z)];
  if (P.owner === pid) return null;
  if (P.owner == null) return 'Buy this land tile first';
  if (P.access.includes(pid) || P.access.includes('all')) return null;
  return `${S.players[P.owner]?.name || 'Another player'} owns this land`;
}

/** Roads and rails may cross land nobody owns (a right of way) — never another player's without access. */
export function netWhy(S, pid, i) {
  const x = i % N, z = (i - x) / N, P = S.parcels[parcelOf(x, z)];
  if (P.owner == null || P.owner === pid || P.access.includes(pid) || P.access.includes('all')) return null;
  return `${S.players[P.owner]?.name || 'Another player'} owns this land`;
}

// ---------------------------------------------------------------- land tiles and towns
export function parcelPrice(S, pid, pi) {
  const T = S._T, wp = S.world.parcels[pi];
  const owned = S.parcels.filter(p => p.owner === pid).length;
  let price = T.parcelBase * Math.pow(T.parcelGrowth, owned) * wp.priceX;
  const nextToTown = neighbours(pi).some(q => S.parcels[q].owner === pid && S.parcels[q].town >= 0);
  if (owned > 0 && !nextToTown) price *= T.newTownDiscount;          // land for a new town: the grant (§3.5)
  return Math.round(price / 100) * 100;
}
export function neighbours(pi) {
  const px = pi % PN, pz = (pi - px) / PN, out = [];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const qx = px + dx, qz = pz + dz; if (qx >= 0 && qz >= 0 && qx < PN && qz < PN) out.push(qz * PN + qx); }
  return out;
}

export function cmdBuy(S, pid, { parcel }) {
  const P = S.parcels[parcel];
  if (!P) return { ok: false, why: 'No such land' };
  if (P.owner != null) return { ok: false, why: P.owner === pid ? 'You already own this land' : 'Someone already owns this land' };
  if (S.world.parcels[parcel].trait === 'water') return { ok: false, why: 'This land tile is nearly all water' };
  const cost = parcelPrice(S, pid, parcel);
  if (purseOf(S, pid) < cost) return { ok: false, why: `Costs ₡${cost.toLocaleString('en-US')}` };
  spend(S, pid, cost, 'Land');
  P.owner = pid; P.bought = S.day;
  P.access = [...(S.shareAll?.[pid] || [])];            // "share all my land" covers land bought later too
  const t = neighbours(parcel).map(q => S.parcels[q]).find(q => q.owner === pid && q.town >= 0);
  if (t) joinTown(S, parcel, t.town);
  event(S, { kind: 'buy', pid, parcel });
  return { ok: true, cost };
}

function joinTown(S, parcel, tid) {
  S.parcels[parcel].town = tid;
  const T = S.towns[tid];
  if (!T.parcels.includes(parcel)) T.parcels.push(parcel);
}

export function cmdShare(S, pid, { parcel, who, on }) {
  const list = parcel === 'all' ? S.parcels.filter(p => p.owner === pid) : [S.parcels[parcel]];
  if (parcel === 'all') { S.shareAll ||= {}; const L = (S.shareAll[pid] || []).filter(w => w !== who); if (on) L.push(who); S.shareAll[pid] = L; }
  if (!list.length || list.some(p => !p || p.owner !== pid)) return { ok: false, why: 'Only the owner can share land' };
  for (const p of list) {
    p.access = p.access.filter(w => w !== who);
    if (on) p.access.push(who);
  }
  return { ok: true };
}

export function cmdGift(S, pid, { to, amount }) {
  amount = Math.floor(+amount);
  if (S.options.sharedMoney) return { ok: false, why: 'Money is shared in this game' };
  if (!S.players[to] || to === pid) return { ok: false, why: 'Pick another player' };
  if (!(amount > 0) || amount > S.players[pid].money) return { ok: false, why: 'Not enough money' };
  S.players[pid].money -= amount; S.players[to].money += amount;
  S.log.push({ day: S.day, who: pid, what: `Gift to ${S.players[to].name}`, amount: -amount });
  S.log.push({ day: S.day, who: to, what: `Gift from ${S.players[pid].name}`, amount });
  event(S, { kind: 'gift', pid, to, amount });
  return { ok: true };
}

export function foundTown(S, pid, parcel, hall) {
  const taken = S.towns.map(t => t.name);
  const tid = S.towns.length;
  const T = S._T;
  const town = {
    id: tid, name: townName(S.seed, tid, S.world.parcels[parcel].trait, taken), owner: pid, hall: [hall.x + 1, hall.z + 1], hallId: hall.id,
    parcels: [], founded: S.day, pop: 0, jobsC: 0, jobsI: 0, workers: 0, demand: { r: 0.4, c: 0.1, i: 0.2 }, reach: 0,
    links: [], spec: [], tax: { r: T.taxDefault, c: T.taxDefault, i: T.taxDefault }, grantUntil: S.day + 360,
    month: { income: 0, upkeep: 0, net: 0 }, ledger: null, research: 0,
  };
  S.towns.push(town);
  joinTown(S, parcel, tid);
  // land the same player owns next to it joins too
  for (const q of neighbours(parcel)) if (S.parcels[q].owner === pid && S.parcels[q].town < 0) joinTown(S, q, tid);
  event(S, { kind: 'town', pid, town: tid, name: town.name });
  return town;
}

// ---------------------------------------------------------------- roads
/** The ground under a tile for a road: its centre height, or the water surface. */
function surfaceAt(S, x, z) {
  const i = idx(x, z), W = S.world;
  return W.water[i] ? W.wl[i] : tileHeight(W, x, z);
}

/**
 * Plan a road along a tile path: grade-limited heights, and which tiles are bridge / tunnel. Pure (the page's ghost
 * calls it too). → { ok, why?, tiles: [{ i, x, z, y, struct, join }], cost, lengths: { ground, bridge, tunnel } }
 */
export function planRoad(S, pid, { kind, path }) {
  const T = S._T, K = ROAD_KINDS[kind];
  if (!K) return { ok: false, why: 'Pick a road' };
  if (!Array.isArray(path) || path.length < 1 || path.length > 400) return { ok: false, why: 'Draw a road' };
  const W = S.world, n = path.length;
  for (let k = 0; k < n; k++) {
    const [x, z] = path[k];
    if (!inMap(x, z)) return { ok: false, why: 'Off the map' };
    if (k && (Math.abs(x - path[k - 1][0]) > 1 || Math.abs(z - path[k - 1][1]) > 1 || (x === path[k - 1][0] && z === path[k - 1][1]))) return { ok: false, why: 'Roads go tile to tile' };
  }
  const first = idx(...path[0]), last = idx(...path[n - 1]);
  if (W.water[first] || W.water[last]) return { ok: false, why: 'A road must start and end on land' };
  // target heights, then limit the grade both ways; over water stay ≥ 3 m above the surface
  const ground = path.map(([x, z]) => surfaceAt(S, x, z));
  const wet = path.map(([x, z]) => W.water[idx(x, z)] > 0);
  const step = path.map((p, k) => k ? (p[0] !== path[k - 1][0] && p[1] !== path[k - 1][1] ? 1.414 : 1) * 16 * T.maxGradeRoad : 0);
  const y = ground.map((g, k) => wet[k] ? g + 3 : g);
  // existing roads keep their height (a junction is at the old road's level)
  path.forEach(([x, z], k) => { const i = idx(x, z); if (S.road[i]) y[k] = S.roadH[i]; });
  // the ends meet the ground (a bridge always lands on its bank); in between the grade is limited both ways
  // (R7) and so does every street it crosses on the way: the line is graded between those fixed points
  const joins = []; path.forEach(([x, z], k) => { const i = idx(x, z); if (S.road[i]) joins.push([k, S.roadH[i]]); });
  const pin = () => { if (!S.road[first]) y[0] = ground[0]; if (!S.road[last]) y[n - 1] = ground[n - 1]; for (const [k, h] of joins) y[k] = h; };
  for (let it = 0; it < 4; it++) {
    pin();
    for (let k = 1; k < n; k++) y[k] = Math.min(Math.max(y[k], y[k - 1] - step[k]), y[k - 1] + step[k]);
    for (let k = n - 2; k >= 0; k--) y[k] = Math.min(Math.max(y[k], y[k + 1] - step[k + 1]), y[k + 1] + step[k + 1]);
    for (let k = 0; k < n; k++) if (wet[k]) y[k] = Math.max(y[k], ground[k] + 3);
  }
  pin();
  const tiles = [];
  const lengths = { ground: 0, bridge: 0, tunnel: 0 };
  let cost = 0;
  // bridge over water, or where the ground falls / rises well away from the graded line
  const structs = path.map((_, k) => wet[k] || y[k] - ground[k] > T.tunnelClear ? STRUCT.BRIDGE : ground[k] - y[k] > T.tunnelClear ? STRUCT.TUNNEL : STRUCT.GROUND);
  // R7: a dip or a bump is not a ravine or a ridge. A dry run of bridge / tunnel that is short, or never far from the
  // ground, is laid on the ground instead (the street follows the land) — a stub of bridge on gentle grass also kept
  // every later street from crossing ("Roads can only meet on the ground").
  const far = T.roadCutClear ?? 12, shortRun = T.roadStubTiles ?? 4;
  path.forEach(([x, z], k) => { const i = idx(x, z); if (S.road[i] && S.struct[i] === STRUCT.GROUND && !wet[k]) structs[k] = STRUCT.GROUND; });
  for (let k = 0; k < n;) {
    if (structs[k] === STRUCT.GROUND) { k++; continue; }
    let e = k, dev = 0, anyWet = false;
    // (a bank too steep to drive stays a cutting or a ramp: the approach to a river bridge)
    while (e < n && structs[e] === structs[k]) { dev = Math.max(dev, Math.abs(y[e] - ground[e])); anyWet ||= wet[e] || maxCornerRise(W, path[e][0], path[e][1]) > T.buildSlope * 2.2; e++; }
    if (!anyWet && (e - k < shortRun || dev < far)) for (let j = k; j < e; j++) structs[j] = STRUCT.GROUND;
    k = e;
  }
  for (let k = 0; k < n; k++) {
    const [x, z] = path[k], i = idx(x, z);
    const struct = structs[k];
    const why = netWhy(S, pid, i);
    if (why && struct !== STRUCT.TUNNEL) return { ok: false, why, at: [x, z] };
    if (S.bld[i] >= 0 && struct !== STRUCT.TUNNEL) return { ok: false, why: 'A building is in the way', at: [x, z] };
    const join = S.road[i] > 0;
    if (join && (S.struct[i] !== STRUCT.GROUND || struct !== STRUCT.GROUND)) return { ok: false, why: 'A road can\'t join a bridge or a tunnel — cross on open ground', at: [x, z] };
    if (S.railT[i] && struct === STRUCT.GROUND && kind === ROAD.HIGHWAY) return { ok: false, why: 'A highway must cross rails on a bridge', at: [x, z] };
    if (struct === STRUCT.GROUND && !wet[k] && maxCornerRise(W, x, z) > T.buildSlope * 2.2) return { ok: false, why: 'Too steep here', at: [x, z] };
    tiles.push({ i, x, z, y: struct === STRUCT.GROUND ? ground[k] : y[k], struct, join, upgrade: join && S.road[i] < kind });
    const len = k ? step[k] / (16 * T.maxGradeRoad) : 1;
    const key = struct === STRUCT.BRIDGE ? 'bridge' : struct === STRUCT.TUNNEL ? 'tunnel' : 'ground';
    lengths[key] += len;
    if (!join || S.road[i] < kind) cost += T[K.costKey] * len * (struct === STRUCT.BRIDGE ? T.bridgeFactor : struct === STRUCT.TUNNEL ? T.tunnelFactor : 1) * (join ? 0.6 : 1);
  }
  return { ok: true, tiles, cost: Math.round(cost), lengths };
}
const maxCornerRise = (W, x, z) => { const c = tileCorners(W, x, z); return Math.max(...c) - Math.min(...c); };

export function cmdRoad(S, pid, cmd) {
  const plan = planRoad(S, pid, cmd);
  if (!plan.ok) return plan;
  if (purseOf(S, pid) < plan.cost) return { ok: false, why: `Costs ₡${plan.cost.toLocaleString('en-US')}` };
  spend(S, pid, plan.cost, ROAD_KINDS[cmd.kind].name);
  const t = plan.tiles;
  for (let k = 0; k < t.length; k++) {
    const { i, y, struct, join } = t[k];
    if (!join || S.road[i] < cmd.kind) S.road[i] = Math.max(S.road[i], cmd.kind);
    if (!join) { S.struct[i] = struct; S.roadH[i] = y; }
    if (struct !== STRUCT.TUNNEL) { S.trees[i] = 0; if (S.zone[i]) S.zone[i] = 0; }
    if (k) { // link to the previous tile both ways
      const dx = t[k].x - t[k - 1].x, dz = t[k].z - t[k - 1].z, d = DIRS.findIndex(([a, b]) => a === dx && b === dz);
      S.roadDir[i] |= 1 << ((d + 4) & 7); S.roadDir[t[k - 1].i] |= 1 << d;
    }
    markTile(S, i);
  }
  markPower(S); S._linksDirty = true;
  event(S, { kind: 'road', pid, n: t.length });
  return { ok: true, cost: plan.cost };
}

function removeRoad(S, i) {
  const x = i % N, z = (i - x) / N;
  for (let d = 0; d < 8; d++) if (S.roadDir[i] & (1 << d)) {
    const xx = x + DIRS[d][0], zz = z + DIRS[d][1];
    if (inMap(xx, zz)) { const j = idx(xx, zz); S.roadDir[j] &= ~(1 << ((d + 4) & 7)); markTile(S, j); }
  }
  S.road[i] = 0; S.roadDir[i] = 0; S.struct[i] = 0; S.roadH[i] = 0;
  markTile(S, i);
}

// ---------------------------------------------------------------- zones
export function zoneRect(rect) {
  const [a, b, c, d] = rect;
  return [Math.max(0, Math.min(a, c)), Math.max(0, Math.min(b, d)), Math.min(N - 1, Math.max(a, c)), Math.min(N - 1, Math.max(b, d))];
}
/** Which tiles of a rectangle a zone (or dezone) would change, and why the others won't. */
export function planZone(S, pid, { zone, den = 1, rect }) {
  const [x0, z0, x1, z1] = zoneRect(rect), W = S.world, T = S._T;
  if ((x1 - x0 + 1) * (z1 - z0 + 1) > 64 * 64) return { ok: false, why: 'Zone a smaller area' };
  const v = packZone(zone, den), tiles = [];
  const skipped = { access: 0, water: 0, road: 0, steep: 0, built: 0, town: 0 };
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, z);
    if (S.zone[i] === v) continue;
    if (accessWhy(S, pid, i)) { skipped.access++; continue; }
    if (W.water[i]) { skipped.water++; continue; }
    if (S.road[i] && S.struct[i] !== STRUCT.TUNNEL || S.railT[i] === 1) { skipped.road++; continue; }
    if (zone && maxCornerRise(W, x, z) > T.buildSlope) { skipped.steep++; continue; }
    const b = S.bld[i] >= 0 ? S.buildings[S.bld[i]] : null;
    if (b && (b.civic || (zone && zoneOf(S.zone[i]) !== zone))) { skipped.built++; continue; }
    if (zone && S.parcels[parcelOf(x, z)].town < 0) { skipped.town++; continue; }
    tiles.push(i);
  }
  const cost = zone ? tiles.length * T.zoneCost : 0;
  let why = null;
  if (!tiles.length) why = skipped.town ? 'Found a town on this land first (Town Hall)' : skipped.access ? 'Buy this land first' : skipped.steep ? 'Too steep to build here' : skipped.water ? 'Water' : 'Nothing to zone here';
  return { ok: tiles.length > 0, why, tiles, cost, skipped };
}
export function cmdZone(S, pid, cmd) {
  const plan = planZone(S, pid, cmd);
  if (!plan.ok) return plan;
  if (purseOf(S, pid) < plan.cost) return { ok: false, why: `Costs ₡${plan.cost.toLocaleString('en-US')}` };
  spend(S, pid, plan.cost, 'Zoning');
  const v = packZone(cmd.zone, cmd.den || 1);
  for (const i of plan.tiles) {
    if (!cmd.zone && S.bld[i] >= 0) removeBuilding(S, S.bld[i]);
    S.zone[i] = v; markTile(S, i);
  }
  S._zonesDirty = true; markPower(S);
  return { ok: true, cost: plan.cost, n: plan.tiles.length };
}

// ---------------------------------------------------------------- placed buildings
export function footprint(def, rot) { const [w, d] = def.size; return rot & 1 ? [d, w] : [w, d]; }

export function placeCheck(S, pid, { id, x, z, rot = 0 }) {
  const D = S._D.byId[id], T = S._T, W = S.world;
  if (!D) return { ok: false, why: 'Unknown building' };
  if ((D.age || 0) > S.age) return { ok: false, why: `Opens in the ${S._D.ages[D.age].name}` };
  // R10: a kind an age has retired (Coal after the Smart Age, Gas after the Green Age) is no longer built — the ones
  // already standing keep running
  const gone = retiredWhy(S._D, D, S.age);
  if (gone) return { ok: false, why: gone };
  const [w, d] = footprint(D, rot);
  if (x < 0 || z < 0 || x + w > N || z + d > N) return { ok: false, why: 'Off the map' };
  const parcel = parcelOf(x + (w >> 1), z + (d >> 1));
  const P = S.parcels[parcel];
  let lo = Infinity, hi = -Infinity, wetNear = false, riverNear = false;
  for (let zz = z; zz < z + d; zz++) for (let xx = x; xx < x + w; xx++) {
    const i = idx(xx, zz), why = accessWhy(S, pid, i);
    if (why) return { ok: false, why };
    if (W.water[i]) return { ok: false, why: 'Water in the way' };
    if (S.road[i] && S.struct[i] !== STRUCT.TUNNEL) return { ok: false, why: 'A road is in the way' };
    if (S.railT[i] === 1) return { ok: false, why: 'Rails are in the way' };
    if (S.bld[i] >= 0) return { ok: false, why: 'A building is in the way' };
    for (const h of tileCorners(W, xx, zz)) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  }
  if (hi - lo > T.buildSlope * Math.max(1.2, Math.min(w, d) * 0.7)) return { ok: false, why: 'Too steep here' };
  for (let zz = z - 1; zz <= z + d; zz++) for (let xx = x - 1; xx <= x + w; xx++) {
    if (!inMap(xx, zz) || (xx >= x && xx < x + w && zz >= z && zz < z + d)) continue;
    const wv = W.water[idx(xx, zz)]; if (wv) wetNear = true; if (wv === WATER.RIVER) riverNear = true;
  }
  if (D.shore && !wetNear) return { ok: false, why: 'Must stand on the shore' };
  if (D.river && !riverNear) return { ok: false, why: 'Must stand beside a river' };
  if (id === 'townhall') {
    if (P.town >= 0) return { ok: false, why: 'This land already belongs to a town' };
    if (P.owner !== pid) return { ok: false, why: 'Found towns on your own land' };
  } else if (P.town < 0) return { ok: false, why: 'Found a town on this land first (Town Hall)' };
  if (D.reach && id !== 'townhall') { const t = S.towns[P.town]; if (t.reach < D.reach) return { ok: false, why: `Needs Reach ${D.reach.toLocaleString('en-US')} (${t.name}: ${Math.round(t.reach).toLocaleString('en-US')})` }; }
  if (purseOf(S, pid) < D.cost) return { ok: false, why: `Costs ₡${D.cost.toLocaleString('en-US')}` };
  return { ok: true, cost: D.cost, w, d, parcel, rise: hi - lo };
}

/** R10 — why a building kind can no longer be built in this age ("maxAge" in the data), or null. */
export function retiredWhy(D, def, age) {
  if (def?.maxAge == null || age <= def.maxAge) return null;
  const A = D.ages.list || D.ages;
  return `No longer built since the ${A[def.maxAge + 1]?.name || 'new age'} began`;
}

export function cmdPlace(S, pid, cmd) {
  const c = placeCheck(S, pid, cmd);
  if (!c.ok) return c;
  const D = S._D.byId[cmd.id];
  spend(S, pid, D.cost, D.name);
  const b = addBuilding(S, { civic: true, kind: cmd.id, x: cmd.x, z: cmd.z, w: c.w, d: c.d, rot: cmd.rot || 0, owner: pid, town: S.parcels[c.parcel].town, built: S.day + 6 });
  if (cmd.id === 'townhall') { const t = foundTown(S, pid, c.parcel, b); b.town = t.id; b.st = BST.OK; b.built = S.day; }
  event(S, { kind: 'place', pid, id: cmd.id, b: b.id });
  return { ok: true, cost: D.cost, b: b.id };
}

/** Put a building on the map (zoned growth uses this too). */
export function addBuilding(S, o) {
  const id = S.nextId++;
  const b = { id, civic: !!o.civic, kind: o.kind, x: o.x, z: o.z, w: o.w, d: o.d, rot: o.rot || 0, lvl: o.lvl || 1, st: o.st || 0,
    age: o.age ?? S.age, seed: o.seed ?? id * 2654435761 >>> 8, town: o.town ?? -1, owner: o.owner ?? null,
    pop: 0, jobs: 0, cap: o.cap || 0, built: o.built ?? S.day + 12, s: BST.BUILDING, bad: 0, fire: 0 };
  const W = S.world;
  let lo = Infinity;
  for (let zz = b.z; zz < b.z + b.d; zz++) for (let xx = b.x; xx < b.x + b.w; xx++) {
    const i = idx(xx, zz);
    S.bld[i] = id; S.trees[i] = 0; markTile(S, i);
    for (const h of tileCorners(W, xx, zz)) lo = Math.min(lo, h);
  }
  // R10: a building that must stand on a shore or a river bank (pump, Water Works, pier, dam) has corners that dip
  // under the water beside it — it stands on the water's level, not on the bed (the Water Works' tanks were under the bank)
  const def = b.civic ? S._D?.byId?.[b.kind] : null;
  if (def && (def.shore || def.river)) {
    let wl = -Infinity;
    for (let zz = b.z - 1; zz <= b.z + b.d; zz++) for (let xx = b.x - 1; xx <= b.x + b.w; xx++) { if (!inMap(xx, zz)) continue; const j = idx(xx, zz); if (W.water[j] && W.wl) wl = Math.max(wl, W.wl[j]); }
    if (wl > -Infinity) lo = Math.max(lo, wl + 0.4);
  }
  b.y = Math.round(lo * 10) / 10;                 // stands on its lowest corner; a plinth fills the rest
  S.buildings[id] = b;
  markBuilding(S, id); markPower(S);
  return b;
}

export function removeBuilding(S, id) {
  const b = S.buildings[id];
  if (!b) return;
  for (let zz = b.z; zz < b.z + b.d; zz++) for (let xx = b.x; xx < b.x + b.w; xx++) { const i = idx(xx, zz); if (S.bld[i] === id) { S.bld[i] = -1; markTile(S, i); } }
  delete S.buildings[id];
  markBuilding(S, id); markPower(S);
}

// ---------------------------------------------------------------- clearing
export function planClear(S, pid, { rect }) {
  const [x0, z0, x1, z1] = zoneRect(rect), T = S._T;
  const roads = [], blds = new Set();
  let why = null;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, z);
    if (accessWhy(S, pid, i)) continue;
    if (S.road[i]) roads.push(i);
    if (S.bld[i] >= 0) {
      const b = S.buildings[S.bld[i]];
      if (b.kind === 'townhall') { why = 'A town needs its Town Hall'; continue; }
      blds.add(b.id);
    }
  }
  let tiles = roads.length;
  for (const id of blds) tiles += S.buildings[id].w * S.buildings[id].d;
  const cost = Math.round(tiles * T.bulldozeCost);
  return { ok: roads.length + blds.size > 0, why: roads.length + blds.size ? null : why || 'Nothing to clear here', roads, blds: [...blds], cost };
}
export function cmdClear(S, pid, cmd) {
  const plan = planClear(S, pid, cmd);
  if (!plan.ok) return plan;
  spend(S, pid, plan.cost, 'Clearing');
  for (const i of plan.roads) removeRoad(S, i);
  for (const id of plan.blds) removeBuilding(S, id);
  markPower(S); S._linksDirty = true;
  return { ok: true, cost: plan.cost };
}
