// The whole game state the host keeps (worker in solo, the room server online), plus saves and the snapshot a page
// starts from. Pure — no DOM, no clocks; the host passes the day in.
import { generateRegion, N, PN } from './worldgen.js';
import { PLAYER_COLORS } from './consts.js';

/** Everything a new region needs. opts: { seed, kind, shared (money), players: [{ id, name }], tuning } */
export function createState({ seed = 1, kind = 'valley', shared = false, players = [{ id: 'p1', name: 'Mayor' }], tuning: T, options = {} }) {
  const W = generateRegion({ seed, kind });
  const NN = N * N;
  const S = {
    v: 1, seed: W.seed, kind, N, day: 0, age: 0, research: 0, researchMonth: 0,
    world: W,
    // per-tile layers the game changes
    road: new Uint8Array(NN), roadDir: new Uint8Array(NN), struct: new Uint8Array(NN), zone: new Uint8Array(NN),
    roadH: new Float32Array(NN), bld: new Int32Array(NN).fill(-1), trees: W.trees.slice(), util: new Uint8Array(NN), railT: new Uint8Array(NN),
    // monthly maps (data views)
    maps: { lv: new Uint8Array(NN), pol: new Uint8Array(NN), traffic: new Uint8Array(NN), fire: new Uint8Array(NN), health: new Uint8Array(NN),
      school: new Uint8Array(NN), park: new Uint8Array(NN), bus: new Uint8Array(NN), noise: new Uint8Array(NN), transit: new Uint8Array(NN) },
    parcels: W.parcels.map(p => ({ id: p.id, owner: null, town: -1, access: [], bought: -1 })),
    towns: [],
    buildings: {},           // id → building
    nextId: 1,
    players: {},
    order: [],               // player ids in join order
    options: { sharedMoney: !!shared, speedBy: options.speedBy || 'host', seats: options.seats || 6, ...options },
    purse: shared ? T.startMoneyShared : 0,
    rail: null,              // Transit Kit graph JSON (R2)
    lines: [],
    history: [],             // monthly region stats (for charts)
    log: [],                 // money log entries { day, who, what, amount }
    feed: [], issues: {},    // Citywire (R3)
    milestones: {},
    rngState: (W.seed * 2654435761) >>> 0,
  };
  for (const p of players) addPlayer(S, p, T);
  return S;
}

export function addPlayer(S, { id, name }, T) {
  if (S.players[id]) return S.players[id];
  const n = S.order.length;
  S.players[id] = { id, name: String(name || 'Mayor').slice(0, 24), color: PLAYER_COLORS[n % PLAYER_COLORS.length], money: S.options.sharedMoney ? 0 : T.startMoney, joined: S.day, host: n === 0 };
  S.order.push(id);
  return S.players[id];
}

/** Money: whose purse pays for player pid. */
export function purseOf(S, pid) { return S.options.sharedMoney ? S.purse : (S.players[pid]?.money ?? 0); }
export function spend(S, pid, amount, what) {
  amount = Math.round(amount);
  if (S.options.sharedMoney) S.purse -= amount; else if (S.players[pid]) S.players[pid].money -= amount;
  if (what && amount) S.log.push({ day: S.day, who: pid, what, amount: -amount });
  if (S.log.length > 200) S.log.splice(0, S.log.length - 200);
}
export function earn(S, pid, amount, what) { spend(S, pid, -amount, null); if (what && amount) { S.log.push({ day: S.day, who: pid, what, amount: Math.round(amount) }); if (S.log.length > 200) S.log.splice(0, S.log.length - 200); } }

// ---- saves: typed arrays → base64 (the world's ground is saved too, so a later map generator never changes an old map)
const LAYERS = ['road', 'roadDir', 'struct', 'roadH', 'zone', 'bld', 'trees', 'util', 'railT'];
const WORLD_LAYERS = ['H', 'water', 'wl', 'land'];
function b64(a) {
  const u8 = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  if (typeof Buffer !== 'undefined') return Buffer.from(u8).toString('base64');
  let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s, Type) {
  let u8;
  if (typeof Buffer !== 'undefined') u8 = new Uint8Array(Buffer.from(s, 'base64'));
  else { const bin = atob(s); u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); }
  return new Type(u8.buffer, 0, u8.byteLength / Type.BYTES_PER_ELEMENT);
}
const TYPES = { Uint8Array, Int32Array, Float32Array };

export function saveState(S) {
  const out = { ...S, world: undefined, maps: undefined };
  for (const k of Object.keys(out)) if (k.startsWith('_')) delete out[k];
  for (const k of LAYERS) out[k] = { t: S[k].constructor.name, d: b64(S[k]) };
  const W = S.world;
  out.worldSave = { seed: W.seed, kind: W.kind, parcels: W.parcels, edgeLinks: W.edgeLinks, rivers: W.rivers, lakes: W.lakes };
  for (const k of WORLD_LAYERS) out.worldSave[k] = { t: W[k].constructor.name, d: b64(W[k]) };
  out.mapsSave = {};
  for (const [k, a] of Object.entries(S.maps)) out.mapsSave[k] = b64(a);
  out.savedAt = S.day;
  return out;
}

export function loadState(o) {
  const S = { ...o };
  for (const k of LAYERS) S[k] = unb64(o[k].d, TYPES[o[k].t]).slice();
  const ws = o.worldSave;
  const W = { v: 1, seed: ws.seed, kind: ws.kind, N, TILE: 16, PARCEL: 32, PN, parcels: ws.parcels, edgeLinks: ws.edgeLinks, rivers: ws.rivers, lakes: ws.lakes };
  for (const k of WORLD_LAYERS) W[k] = unb64(ws[k].d, TYPES[ws[k].t]).slice();
  W.trees = S.trees;
  S.world = W;
  S.maps = {};
  for (const [k, d] of Object.entries(o.mapsSave || {})) S.maps[k] = unb64(d, Uint8Array).slice();
  for (const k of ['lv', 'pol', 'traffic', 'fire', 'health', 'school', 'park', 'bus', 'noise', 'transit']) if (!S.maps[k]) S.maps[k] = new Uint8Array(N * N);
  delete S.worldSave; delete S.mapsSave;
  return S;
}

/** What a page needs to draw from scratch (typed arrays are transferable / packed by the net layer). */
export function snapshotOf(S) {
  const W = S.world;
  return {
    seed: S.seed, kind: S.kind, N, day: S.day, age: S.age, research: S.research,
    world: { H: W.H, water: W.water, wl: W.wl, land: W.land, parcels: W.parcels, edgeLinks: W.edgeLinks },
    road: S.road, roadDir: S.roadDir, struct: S.struct, roadH: S.roadH, zone: S.zone, bld: S.bld, trees: S.trees, util: S.util, railT: S.railT,
    maps: { traffic: S.maps.traffic, lv: S.maps.lv },
    parcels: S.parcels, towns: S.towns, buildings: S.buildings, players: S.players, order: S.order, options: S.options, purse: S.purse,
    rail: S.rail, lines: S.lines, feed: S.feed, history: S.history, milestones: S.milestones,
    // R8: the month's numbers come with the picture — a loaded region (or a player joining) had no grids, budget or
    // research rate until the next payday, and the guide said "no power" over a lit town
    grids: S.grids || [], budget: S.budget || {}, researchMonth: S.researchMonth || 0, researchParts: S.researchParts || null,
  };
}
