// Farhaul — a new world, a new player, the world settings (docs/haulroad.md §5.1, §14.3). PURE.
//
//   worldSettings(input)              the settings chosen on the New world screen, cleaned: { dropGoodsOnDeath }
//   newWorld(data, opts)              a whole sim state with one player (solo) — see the shape below
//   newPlayer(data, id, name, at)     a character as they wake for the first time
//   addContainer(state, data, opts)   a storage container (crates arrive as build pieces in H3) → its id
//   REALM_SIZE                        the realm's size in metres (8 km since H0) — the one place it is set
//   moveToFrontier(state, { look, landing, garage, town })   H10: a world saved before the Landing became the frontier
//                                     town (its gate, garage pad and board moved): the start spot and the garage pad are
//                                     this realm's; vehicles parked on the old pad move to the new one; anyone standing on
//                                     the new town's ground (town: { x, z, R }) or at the old start spot wakes at the new
//                                     one → true if it moved anything
//   moveToRealm(state, { size, landing })   a world saved on a realm of another size (H1's 32 km) moved onto this one:
//                                     everyone and everything they own wakes at the new Landing; felled trees and
//                                     touched rock piles start fresh (they were on the old land) → true if it moved
//
// State shape (every field is saved; tests/save.test.mjs checks the list against SAVED_KEYS in save.js):
//   world       { seed, name, settings, landing: [x, y, z], createdAt, realmSize, nodes, nodesVersion } — fixed when the world
//               is made (H12: nodes = js/nodes.js placeNodes from the realm, worked out once; nodesVersion = data/nodes.json's)
//   online      true while the world is open to friends on the co-op server (sacks then last 60 min)
//   debug       allows the grant command (tests, debug tools); never on in a player's world
//   clock       { now, lastRealTime } — play-time ms (runs only while someone plays) and the real time of the last save
//   rng         the world's random stream position
//   nextId      the next id number for drops, sacks and containers
//   players     { [id]: player }
//   trees       { [treeId]: { damage } } — trees hit but still standing
//   felled      [treeId…] — Realm Kit's felled list (the stumps)
//   piles       { [pileId]: { kind, size, left, emptiedAt } } — piles touched so far (untouched ones are full)
//   drops       [{ id, item, n, at }] — goods on the ground (felling, mining, a full bag, dropped by hand)
//   sacks       [{ id, owner, at, slots, createdAt, expiresAt }] — only in a world that drops goods on death
//   containers  { [id]: { id, kind, at, slots } } — crates (a placed crate's container has the crate's id)
//   bases       { [id]: { id, owner, at, yaw, rows } } — Build Kit bases as rows (js/sim/build.js)
//   fixtures    { [id]: { id, kind, owner, at, yaw, placedAt, machine? } } — workbenches, crates, beds, yard machines
//   edits       { [id]: road | pad } — H5: roads laid (surface, profile, paid) and the pads under foundations; the
//               page lays them into Realm Kit's realm.edits (js/sim/roads.js editList)
//   vehicles    { [id]: vehicle } — H8: bought, built or granted vehicles (js/sim/vehicles.js; each also owns
//               state.containers[id], its cargo); world.garage = { at, yaw } the Landing's garage pad (the page's realm)
//   towns       { [id]: town } — H10 (js/sim/towns.js): each town's tier, what was handed in toward the next, its building
//               sites, the day's stock, the weekly ask; world.places = where each town's board and services stand (from the
//               realm, set again on every load: js/places.js)
import { newSlots } from './bag.js';
import { tune } from './tuning.js';
import { hashSeed } from './rng.js';
import { newTown } from './towns.js';

/** The realm's size in metres: 8 km (H0, owner: "the world is 8 km, rare resources 3-4 km out"). The one place it is set. */
export const REALM_SIZE = 8192;

export function worldSettings(input = {}) {
  return { dropGoodsOnDeath: input?.dropGoodsOnDeath === true };
}

export function newPlayer(data, id, name, at = [0, 0, 0]) {
  const start = data.items.start;
  return {
    id,
    name: String(name || 'Settler'),
    at: [...at],
    health: tune(data, 'player.health'),
    bag: newSlots(Math.floor(tune(data, 'bag.slots'))),
    belt: { ...start.belt },
    held: 'axe',
    outfit: start.outfit,
    weapons: { ...start.weapons },
    chips: [],
    level: 1,
    xp: 0,
    points: 0,
    blueprints: [],
    best: { pieces: 0, things: 0, road: 0 },   // H11: the most you ever had standing (building XP pays past it)
    respecDay: -1,                               // H11: the game day of the last free change of blueprints
    pins: [],
    bed: null,
    dead: false,
    respawnAt: null,
    returning: null,
    homeReadyAt: 0,
    nextSwingAt: 0,
    crafting: null,
    credits: Math.floor(tune(data, 'player.startCredits')),
    repairing: null,
    scanner: { tier: 1, readyAt: 0 },          // H12: the scanner's tier and when it can pulse again
    found: [],                                  // H12: node ids your scans found (kept on your map for good)
    filling: null,                              // H12: a canister being filled { node, item, at, startedAt, doneAt }
    mapHidden: [],                              // H13: the map's filter chips this player turned off (layer ids)
  };
}

export function newWorld(data, opts = {}) {
  const seed = typeof opts.seed === 'number' && Number.isFinite(opts.seed) ? opts.seed >>> 0 : hashSeed(opts.seed ?? 'farhaul');
  const landing = Array.isArray(opts.landing) ? [...opts.landing] : [0, 0, 0];
  const now = opts.now ?? 0;
  const playerId = opts.player ?? 'p1';
  const state = {
    world: {
      seed,
      name: String(opts.name || 'New world'),
      settings: worldSettings(opts.settings),
      landing,
      createdAt: opts.createdAt ?? null,
      realmSize: typeof opts.realmSize === 'number' ? opts.realmSize : null,
      garage: opts.garage && Array.isArray(opts.garage.at) ? { at: [...opts.garage.at], yaw: opts.garage.yaw || 0 } : null,
      places: opts.places ? structuredClone(opts.places) : {},
      townLook: opts.townLook ?? null,
      nodes: Array.isArray(opts.nodes) ? structuredClone(opts.nodes) : [],
      nodesVersion: opts.nodesVersion ?? null,
    },
    online: opts.online === true,
    debug: opts.debug === true,
    clock: { now, lastRealTime: null },
    rng: hashSeed(seed, 'sim'),
    nextId: 1,
    players: {},
    trees: {},
    felled: [],
    piles: {},
    drops: [],
    sacks: [],
    containers: {},
    bases: {},
    fixtures: {},
    edits: {},
    vehicles: {},
    towns: { landing: newTown('landing') },
  };
  state.players[playerId] = newPlayer(data, playerId, opts.playerName, landing);
  return state;
}

export const nextId = (state, prefix) => `${prefix}${state.nextId++}`;

/** A world made on a realm of another size (no realmSize = H1's 32 km realm) onto this one. Nothing anyone carries or
 *  stored is lost: players, goods on the ground, sacks and containers all come to the new Landing (spread a little);
 *  beds are cleared (their spot is gone); trees hit, felled trees and touched rock piles start fresh. */
export function moveToRealm(state, { size, landing }) {
  const was = state.world.realmSize ?? 32768;
  if (was === size) return false;
  const at = Array.isArray(landing) ? [...landing] : [0, 0, 0];
  const near = k => [at[0] + 1.5 * Math.cos(k * 2.4), at[1], at[2] + 1.5 * Math.sin(k * 2.4)];
  state.world.landing = [...at];
  state.world.realmSize = size;
  for (const p of Object.values(state.players || {})) { p.at = [...at]; p.bed = null; p.returning = null; }
  let k = 0;
  for (const d of state.drops || []) d.at = near(k++);
  for (const s of state.sacks || []) s.at = near(k++);
  for (const c of Object.values(state.containers || {})) c.at = near(k++);
  for (const v of Object.values(state.vehicles || {})) { v.at = state.containers[v.id] ? [...state.containers[v.id].at] : near(k++); v.recall = null; v.driver = null; v.safe = null; }
  state.bases = {}; state.fixtures = {}; state.edits = {};
  state.trees = {}; state.felled = []; state.piles = {};
  return true;
}

export function moveToFrontier(state, { look, landing, garage = null, town = null }) {
  if (state.world.townLook === look) return false;
  const oldLanding = state.world.landing, oldGarage = state.world.garage;
  state.world.landing = [...landing];
  if (garage) state.world.garage = { at: [...garage.at], yaw: garage.yaw || 0 };
  const onTown = at => town && Math.hypot(at[0] - town.x, at[2] - town.z) < town.R + 10;
  const near = (a, b, r) => a && b && Math.hypot(a[0] - b[0], a[2] - b[2]) < r;
  for (const p of Object.values(state.players || {})) if (onTown(p.at) || near(p.at, oldLanding, 30)) { p.at = [...landing]; p.returning = null; }
  for (const v of Object.values(state.vehicles || {})) {
    if (garage && (near(v.at, oldGarage?.at, 8) || onTown(v.at))) { v.at = [...garage.at]; v.yaw = garage.yaw || 0; v.driver = null; if (state.containers[v.id]) state.containers[v.id].at = [...garage.at]; }
    if (v.recall?.to?.where === 'garage' && garage) v.recall.to = { ...v.recall.to, at: [...garage.at], yaw: garage.yaw || 0 };
  }
  for (const d of state.drops || []) if (onTown(d.at)) d.at = [...landing];
  state.world.townLook = look;
  return true;
}

export function addContainer(state, data, { kind = 'crate', at = [0, 0, 0], size = 12 } = {}) {
  const id = nextId(state, 'c');
  state.containers[id] = { id, kind, at: [...at], slots: newSlots(size) };
  return id;
}
