// Farhaul — vehicles (docs/haulroad.md §5.5, §6; H8). PURE (changes the state it is given). Every rule about a vehicle
// lives here; the page only runs the physics (Drive Kit, on the driver's device: design §14) and draws.
//
//   state.vehicles   { [id]: vehicle }   — the shape:
//     { id, kind, owner, name, paint, at: [x, y, z], yaw, health, wrecked, fuel (cans in the tank), modules: [{ id, tier }],
//       driver (player id | null), safe ({ x, z, yaw } the last safe spot the driver's physics reported | null),
//       recall ({ startedAt, doneAt, to: { at, yaw, where }, paid } | null), recoverReadyAt, movedAt, parkedAt, madeAt }
//   state.containers[id] (same id)  { id, kind: 'vehicle', at, slots } — its cargo: the bag commands (bagMove, bagQuickMove,
//     bagSort, …) work on it within reach; yard machines never use it (only the fill / empty buttons do)
//   player.credits   (no selling until H10: a new settler starts with tuning player.startCredits)
//   player.repairing { vehicle, startedAt, doneAt } — the 3 s hold (design §6.4)
//   fixture vehicle_pad: { …, job: { kind, start, end, took } | null } — a vehicle being built (30 s)
//
// Commands (sim.js passes them here):
//   vehicleBuy { kind }                     at the Landing's garage pad (credits; the kind's town tier)
//   vehicleBuild { pad, kind }              at your vehicle pad: parts from the bag, then storage within 12 m; 30 s
//   vehicleEnter { vehicle } · vehicleExit { vehicle, at?, yaw? }    who drives (recall waits for nobody)
//   vehicleMove { vehicle, at, yaw, kmh, safe? }   the driver's physics: where it is; burns fuel by speed
//   vehicleHit { vehicle, amount, kmh? }    a crash or a blow (raw damage; plating takes its share here)
//   repairStart { vehicle } · repairStop {}   hold 3 s within 3 m: +25 %, paid from the bag, then its cargo
//   vehicleRefuel { vehicle }               fuel cans from the bag, then its cargo, into the tank
//   vehicleModule { vehicle, module, tier } · vehicleModuleOff { vehicle, module }   install (pay) / remove (paid back)
//   vehicleName { vehicle, name } · vehiclePaint { vehicle, paint }
//   vehicleYard { vehicle, dir: 'fill' | 'empty' }   all goods between its cargo and the storage within 12 m of it
//   vehicleRecall { vehicle, nearRoad? }    to your home pad (else the Landing's garage pad) in 20 s; 25 credits (bicycle
//                                           5), free within 50 m of a road; not while someone drives it; wrecked → 25 %
//   vehicleRecover { vehicle, road? }       to the nearest road point within 400 m, else its last safe spot; free, 60 s
//   grantCredits { n } · grantVehicle { kind, at?, yaw? }   debug worlds only (tests; the H8 browser check)
//
// The ground source (createSim's ground, tests and the co-op server) may give roadNear(x, z, r) → bool and
// roadNearest(x, z, within) → { x, z, yaw } | null; without one the page's probe in the command is used (nearRoad / road),
// and the player's own roads (state.edits) always count.
//
//   vehicleStats(data, v | { kind, modules })   → the card's numbers (topSpeed = the governor, cargo, tank, …)
//   moduleLines(data, kind, modules, id, tier)  → the game's before → after lines for a module (lessons 32)
//   repairCost(data, kind) · recallCost(data, state, v, nearRoad) · cargoMass(data, slots) · homePad(state, p)
//   advanceVehicles(state, data, now)       pads finish, recalls arrive, repairs land, drones mend → events
import { tune, tuneMs } from './tuning.js';
import { count, remove, add, newSlots } from './bag.js';
import { flatDist, validAt, giveOrDrop } from './drops.js';
import { nextId } from './world.js';
import { itemOf } from './items.js';
import { storagesNear, yardCount } from './yard.js';
import { tierOpen, atService, serviceDef } from './towns.js';
import { gate } from './levels.js';
import { applyModules, vehicleNumbers, pickRecoverSpot } from '../../../../drivekit/js/fleet.js';

export const kindOf = (data, k) => (typeof k === 'string' && Object.hasOwn(data.vehicles.kinds, k) ? data.vehicles.kinds[k] : null);
export const moduleOf = (data, id) => (typeof id === 'string' && Object.hasOwn(data.vehicles.modules, id) ? data.vehicles.modules[id] : null);
const vehicleOf = (state, id) => (typeof id === 'string' && Object.hasOwn(state.vehicles || {}, id) ? state.vehicles[id] : null);
const r2 = v => Math.round(v * 100) / 100;
const FAKE_SPEC = { wheels: [{ name: '', r: 1 }] };      // top-speed RATIOS need no wheel size

/** Most tiers a module has on this kind (the bicycle's rack: I only). */
export const maxTier = (M, kind) => Math.min(M.costs.length, M.maxTier?.[kind] ?? M.costs.length);
export const fits = (M, kind) => !M.fits || M.fits.includes(kind);

/** The card's numbers for a vehicle (or { kind, modules }). topSpeed is the game's governor: the design's flat top speed
 *  moved by the same share as the physics' own top speed (Drive Kit vehicleNumbers over its Jolt settings). */
export function vehicleStats(data, v) {
  const K = kindOf(data, v.kind), mods = v.modules || [];
  const preset = data.presets[K.preset];
  const base = vehicleNumbers(preset, FAKE_SPEC), now = vehicleNumbers(applyModules(preset, mods), FAKE_SPEC);
  let slots = K.cargo, tankK = 1, fuelUse = 1, pulse = 0, heal = 0;
  for (const { id, tier } of mods) {
    const M = moduleOf(data, id); if (!M) continue;
    const t = Math.max(1, Math.min(tier || 1, M.costs.length)) - 1;
    if (M.slots) slots += M.slots[t];
    if (M.tank) tankK += M.tank[t];
    if (M.fuelUse) fuelUse *= M.fuelUse[t];
    if (M.pulse) pulse = M.pulse[t];
    if (M.heal) heal = M.heal;
  }
  return {
    topSpeed: Math.round(K.topSpeed * now.topSpeed / base.topSpeed * 10) / 10,
    cargo: slots, seats: K.seats, health: K.health,
    tank: K.fuel ? r2(K.fuel.cans * tankK) : 0,
    minutesPerCan: K.fuel ? r2(K.fuel.minutes / fuelUse) : 0,
    fuelUse: r2(fuelUse),
    damageTaken: Math.round((1 - Math.min(0.95, now.armour || 0)) * 100),
    armour: now.armour || 0,
    pulse, heal,
    moduleSlots: K.modules,
  };
}

const LINES = [
  ['topSpeed', 'Top speed', 'km/h'], ['cargo', 'Cargo', 'slots'], ['damageTaken', 'Damage taken', '%'], ['tank', 'Tank', 'cans'],
  ['minutesPerCan', 'A can lasts', 'min at cruise'], ['pulse', 'Scanner pulse', 'm'], ['heal', 'Mends while parked', '% a second'],
];
/** The game's before → after lines for fitting `id` at `tier` on a vehicle of `kind` that has `modules` now. */
export function moduleLines(data, kind, modules, id, tier) {
  const others = (modules || []).filter(m => m.id !== id);
  const a = vehicleStats(data, { kind, modules }), b = vehicleStats(data, { kind, modules: [...others, { id, tier }] });
  const out = [];
  for (const [k, label, unit] of LINES) {
    if (a[k] === b[k]) continue;
    const pct = k === 'topSpeed' || k === 'minutesPerCan' ? ` (${b[k] > a[k] ? '+' : ''}${Math.round((b[k] / a[k] - 1) * 100)} %)` : '';
    out.push({ key: k, label, unit, before: a[k], after: b[k], text: `${label} ${a[k]} → ${b[k]} ${unit}${pct}` });
  }
  return out;
}

/**
 * The game's governor and fuel cut on the driver's input (the page runs it every frame through Drive Kit's session):
 * over the vehicle's top speed (vehicleStats: the design's §6.1 number × its modules' share) the throttle eases off to
 * nothing within 2 km/h of the cap; an empty tank gives no drive (the brakes still work). d = { throttle, steer, handbrake }.
 */
export function govern(d, kmh, stats, fuel = null) {
  if (!stats) return d;
  let t = d.throttle;
  if (fuel != null && fuel <= 0) t = kmh > 1 ? Math.min(0, t) : 0;
  const cap = stats.topSpeed;
  if (t > 0 && kmh > cap - 2) t *= Math.max(0, Math.min(1, (cap - kmh) / 2));
  return t === d.throttle ? d : { ...d, throttle: t };
}

export const repairCost = (data, kind) => ({ ...kindOf(data, kind).repair });
const KG = { raw: 'cargo.kgRaw', refined: 'cargo.kgRefined', part: 'cargo.kgPart' };
/** Design §6.5: the cargo's weight in kg (raw 2 a unit, refined 1.5, parts 1, anything else 1). */
export function cargoMass(data, slots) {
  let kg = 0;
  for (const s of slots || []) if (s) kg += s.n * tune(data, KG[itemOf(data, s.item)?.kind] || 'cargo.kgOther');
  return Math.round(kg * 10) / 10;
}

/** The player's home pad: their vehicle pad nearest their bed (or the Landing), else null. */
export function homePad(state, p) {
  const from = p.bed?.at || state.world.landing;
  let best = null, bd = Infinity;
  for (const f of Object.values(state.fixtures)) {
    if (f.kind !== 'vehicle_pad' || f.owner !== p.id) continue;
    const d = flatDist(f.at, from);
    if (d < bd || (d === bd && f.id < best.id)) { bd = d; best = f; }
  }
  return best;
}
/** Where a recalled vehicle arrives: the home pad, else the Landing's garage pad (else the Landing itself). */
export function recallSpot(state, p) {
  const pad = homePad(state, p);
  if (pad) return { at: [...pad.at], yaw: pad.yaw, where: 'pad', pad: pad.id };
  const g = state.world.garage;
  if (g) return { at: [...g.at], yaw: g.yaw, where: 'garage' };
  return { at: [...state.world.landing], yaw: 0, where: 'landing' };
}

/** The distance from (x, z) to the nearest of the player's roads (state.edits), or Infinity. */
function ownRoad(state, x, z) {
  let best = null, bd = Infinity;
  for (const e of Object.values(state.edits || {})) {
    if (e.kind !== 'road') continue;
    const p = e.pts;
    for (let i = 0; i + 5 < p.length; i += 3) {
      const ax = p[i], az = p[i + 1], bx = p[i + 3], bz = p[i + 4], dx = bx - ax, dz = bz - az, ll = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = { x: px, z: pz, yaw: Math.atan2(dx, dz), d }; }
    }
  }
  return best;
}
function nearRoadOf(state, data, ground, v, cmd) {
  const R = tune(data, 'vehicle.recallFreeRoad');
  if ((ownRoad(state, v.at[0], v.at[2])?.d ?? Infinity) <= R) return true;
  if (ground?.roadNear) return !!ground.roadNear(v.at[0], v.at[2], R);
  return cmd.nearRoad === true;
}
/** What a recall costs now: 0 near a road, else the kind's price. */
export function recallCost(data, state, v, nearRoad) { return nearRoad ? 0 : kindOf(data, v.kind).recall; }

// ------------------------------------------------------------------ paying: the bag first, then a source of slots
// src = { stores: [containers] } (a pad's yard) or { slots } (a vehicle's cargo) or null
const srcCount = (src, g) => (!src ? 0 : src.stores ? yardCount(src.stores, g) : src.slots ? count(src.slots, g) : 0);
function have(p, src, goods) {
  for (const [g, n] of Object.entries(goods)) { const h = count(p.bag, g) + srcCount(src, g); if (h < n) return { item: g, need: n, have: h }; }
  return null;
}
function take(p, src, goods) {
  for (const [g, n] of Object.entries(goods)) {
    const a = Math.min(n, count(p.bag, g)); if (a) remove(p.bag, g, a);
    let left = n - a;
    if (left && src) {
      for (const sl of src.stores ? src.stores.map(c => c.slots) : src.slots ? [src.slots] : []) { const k = Math.min(left, count(sl, g)); if (k) { remove(sl, g, k); left -= k; } }
    }
  }
}
function giveBack(state, data, p, goods) {
  const events = [];
  for (const [g, n] of Object.entries(goods)) for (const d of giveOrDrop(state, data, p, g, n).drops) events.push({ type: 'dropped', drop: { ...d } });
  return events;
}

// ------------------------------------------------------------------ making a vehicle
export function newVehicle(state, data, { kind, owner, at, yaw = 0, now = 0 }) {
  const K = kindOf(data, kind);
  const id = nextId(state, 'v');
  state.vehicles ||= {};
  state.vehicles[id] = {
    id, kind, owner, name: K.name, paint: K.paints[0], at: at.map(r2), yaw: Math.round(yaw * 1e4) / 1e4,
    health: K.health, wrecked: false, fuel: K.fuel ? K.fuel.cans : 0, modules: [],
    driver: null, safe: null, recall: null, recoverReadyAt: 0, movedAt: now, parkedAt: now, madeAt: now,
  };
  state.containers[id] = { id, kind: 'vehicle', at: at.map(r2), slots: newSlots(K.cargo) };
  return state.vehicles[id];
}
const tierOK = (state, tier) => tierOpen(state, tier);

function mine(state, p, cmd) {
  const v = vehicleOf(state, cmd.vehicle);
  if (!v) return { refused: 'noVehicle' };
  if (v.owner !== p.id) return { refused: 'notYourVehicle' };
  return { v };
}
/** How far from a vehicle's middle a player may stand to use it (its half length + vehicle.reach). */
const reachOf = (data, v) => tune(data, 'vehicle.reach') + (kindOf(data, v.kind).halfLength || 1);

export const vehicleHandlers = {
  vehicleBuy(state, data, p, cmd, now) {
    const K = kindOf(data, cmd.kind); if (!K) return { refused: 'badKind' };
    const g = state.world.garage || { at: state.world.landing, yaw: 0 };
    // H10: at the garage pad, or at the town service that sells it (the bike rack, the workshop, the garage, the truck yard)
    if (cmd.service) {
      const r = atService(state, data, p, { ...cmd, town: 'landing' }); if (r.refused) return r;
      if (!serviceDef(data, cmd.service).vehicles?.includes(cmd.kind)) return { refused: 'notSold' };
    } else if (flatDist(p.at, g.at) > tune(data, 'vehicle.buyReach')) return { refused: 'notAtGarage' };
    if (!tierOK(state, K.buy.tier)) return { refused: 'tierLocked', tier: K.buy.tier };
    if ((p.credits || 0) < K.buy.credits) return { refused: 'noCredits', need: K.buy.credits, have: p.credits || 0 };
    p.credits -= K.buy.credits;
    const v = newVehicle(state, data, { kind: cmd.kind, owner: p.id, at: g.at, yaw: g.yaw, now });
    return { events: [{ type: 'vehicleAdded', player: p.id, vehicle: v.id, kind: v.kind, how: 'bought', paid: K.buy.credits, at: [...v.at], yaw: v.yaw }] };
  },

  vehicleBuild(state, data, p, cmd, now) {
    const K = kindOf(data, cmd.kind); if (!K) return { refused: 'badKind' };
    const pad = typeof cmd.pad === 'string' && Object.hasOwn(state.fixtures, cmd.pad) ? state.fixtures[cmd.pad] : null;
    if (!pad || pad.kind !== 'vehicle_pad') return { refused: 'noPad' };
    if (flatDist(p.at, pad.at) > tune(data, 'vehicle.padReach')) return { refused: 'tooFar' };
    if (pad.job) return { refused: 'padBusy' };
    if (!tierOK(state, K.build.tier)) return { refused: 'tierLocked', tier: K.build.tier };
    const bp = gate(state, data, p, 'vehicle', cmd.kind); if (bp) return bp;   // H11 (buying one in town needs no blueprint)
    const stores = storagesNear(state, data, pad.at);
    const short = have(p, { stores }, K.build.cost);
    if (short) return { refused: 'needGoods', ...short };
    take(p, { stores }, K.build.cost);
    pad.job = { kind: cmd.kind, by: p.id, start: now, end: now + tuneMs(data, 'vehicle.buildSeconds'), took: { ...K.build.cost } };
    return { events: [{ type: 'vehicleBuildStarted', player: p.id, pad: pad.id, kind: cmd.kind, end: pad.job.end }] };
  },

  vehicleEnter(state, data, p, cmd) {
    const v = vehicleOf(state, cmd.vehicle); if (!v) return { refused: 'noVehicle' };
    if (v.recall) return { refused: 'recalling' };
    if (flatDist(p.at, v.at) > reachOf(data, v) + 2) return { refused: 'tooFar' };
    if (v.driver && v.driver !== p.id) return { refused: 'someoneDriving' };
    v.driver = p.id;
    if (p.repairing) p.repairing = null;
    return { events: [{ type: 'vehicleEntered', player: p.id, vehicle: v.id }] };
  },
  vehicleExit(state, data, p, cmd, now) {
    const v = vehicleOf(state, cmd.vehicle); if (!v) return { refused: 'noVehicle' };
    if (v.driver === p.id) v.driver = null;
    v.parkedAt = now;
    if (validAt(cmd.at)) p.at = [...cmd.at];
    return { events: [{ type: 'vehicleLeft', player: p.id, vehicle: v.id }] };
  },

  vehicleMove(state, data, p, cmd, now) {
    const v = vehicleOf(state, cmd.vehicle); if (!v) return { refused: 'noVehicle' };
    if (v.driver !== p.id && v.owner !== p.id) return { refused: 'notYourVehicle' };
    if (!validAt(cmd.at) || !Number.isFinite(cmd.yaw ?? 0)) return { refused: 'badPosition' };
    if (v.recall) return { events: [] };                         // on its way home: the page's copy is stale
    const events = [];
    const driving = v.driver === p.id;
    const dt = Math.max(0, Math.min(2000, now - (v.movedAt ?? now))) / 1000;
    const K = kindOf(data, v.kind);
    if (driving && K.fuel && dt > 0 && v.fuel > 0) {
      const st = vehicleStats(data, v);
      const share = Math.max(tune(data, 'vehicle.idleFuel'), Math.min(1.3, (Number.isFinite(cmd.kmh) ? Math.abs(cmd.kmh) : 0) / K.cruise));
      const burn = dt * share / (K.fuel.minutes * 60) * st.fuelUse;
      v.fuel = Math.max(0, Math.round((v.fuel - burn) * 1e5) / 1e5);
      if (v.fuel <= 0) events.push({ type: 'outOfFuel', vehicle: v.id, player: p.id });
    }
    v.movedAt = now;
    if (Math.hypot(cmd.at[0] - v.at[0], cmd.at[2] - v.at[2]) > 0.3) v.parkedAt = now;
    v.at = cmd.at.map(r2); v.yaw = Math.round((cmd.yaw ?? 0) * 1e4) / 1e4;
    const box = state.containers[v.id]; if (box) box.at = [...v.at];
    if (driving) p.at = [...v.at];
    const s = cmd.safe;
    if (s && Number.isFinite(s.x) && Number.isFinite(s.z)) v.safe = { x: r2(s.x), z: r2(s.z), yaw: Number.isFinite(s.yaw) ? Math.round(s.yaw * 1e4) / 1e4 : null };
    return { events };
  },

  vehicleHit(state, data, p, cmd) {
    const v = vehicleOf(state, cmd.vehicle); if (!v) return { refused: 'noVehicle' };
    if (v.driver !== p.id && v.owner !== p.id) return { refused: 'notYourVehicle' };
    if (!(typeof cmd.amount === 'number' && cmd.amount >= 0 && Number.isFinite(cmd.amount))) return { refused: 'badAmount' };
    if (v.wrecked) return { events: [] };
    const taken = Math.round(cmd.amount * (1 - Math.min(0.95, vehicleStats(data, v).armour)) * 10) / 10;
    v.health = Math.max(0, Math.round((v.health - taken) * 10) / 10);
    const events = [{ type: 'vehicleHit', vehicle: v.id, raw: cmd.amount, taken, health: v.health, kmh: cmd.kmh ?? null }];
    if (v.health <= 0) { v.wrecked = true; events.push({ type: 'vehicleWrecked', vehicle: v.id, owner: v.owner }); }
    return { events };
  },

  repairStart(state, data, p, cmd, now) {
    const v = vehicleOf(state, cmd.vehicle); if (!v) return { refused: 'noVehicle' };
    if (v.driver === p.id) return { refused: 'getOutFirst' };
    if (flatDist(p.at, v.at) > tune(data, 'vehicle.repairReach') + (kindOf(data, v.kind).halfLength || 1)) return { refused: 'tooFar' };
    if (v.health >= kindOf(data, v.kind).health) return { refused: 'fullHealth' };
    if (p.repairing) return { refused: 'repairing' };
    const short = have(p, { slots: state.containers[v.id]?.slots }, repairCost(data, v.kind));
    if (short) return { refused: 'needGoods', ...short };
    p.repairing = { vehicle: v.id, startedAt: now, doneAt: now + tuneMs(data, 'vehicle.repairSeconds') };
    return { events: [{ type: 'repairStarted', player: p.id, vehicle: v.id, doneAt: p.repairing.doneAt }] };
  },
  repairStop(state, data, p) {
    if (!p.repairing) return { refused: 'notRepairing' };
    const vehicle = p.repairing.vehicle; p.repairing = null;
    return { events: [{ type: 'repairStopped', player: p.id, vehicle, why: 'let go' }] };
  },

  vehicleRefuel(state, data, p, cmd) {
    const { v, refused } = mine(state, p, cmd); if (refused) return { refused };
    const K = kindOf(data, v.kind);
    if (!K.fuel) return { refused: 'noFuelNeeded' };
    if (flatDist(p.at, v.at) > reachOf(data, v)) return { refused: 'tooFar' };
    const tank = vehicleStats(data, v).tank, cargo = state.containers[v.id]?.slots;
    const want = Math.floor(tank - v.fuel + 0.25);          // whole cans; one at least three-quarters used fits
    if (want < 1) return { refused: 'tankFull' };
    const got = Math.min(want, count(p.bag, 'fuel_can') + (cargo ? count(cargo, 'fuel_can') : 0));
    if (!got) return { refused: 'noFuelCans' };
    take(p, { slots: cargo }, { fuel_can: got });
    v.fuel = Math.min(tank, Math.round((v.fuel + got) * 1e5) / 1e5);
    return { events: [{ type: 'vehicleRefuelled', vehicle: v.id, cans: got, fuel: v.fuel, tank }] };
  },

  vehicleModule(state, data, p, cmd) {
    const { v, refused } = mine(state, p, cmd); if (refused) return { refused };
    const M = moduleOf(data, cmd.module); if (!M) return { refused: 'badModule' };
    if (!fits(M, v.kind)) return { refused: 'moduleNotFit' };
    const tier = Math.floor(cmd.tier ?? 1);
    if (!(tier >= 1 && tier <= maxTier(M, v.kind))) return { refused: 'moduleNotFit' };
    if (!tierOK(state, M.unlock[tier - 1])) return { refused: 'tierLocked', tier: M.unlock[tier - 1] };
    const bp = gate(state, data, p, 'module', tier); if (bp) return bp;        // H11: Modules I / II / III
    if (flatDist(p.at, v.at) > reachOf(data, v)) return { refused: 'tooFar' };
    const old = v.modules.find(m => m.id === cmd.module);
    if (old && old.tier === tier) return { refused: 'alreadyFitted' };
    if (!old && v.modules.length >= kindOf(data, v.kind).modules) return { refused: 'noModuleSlot' };
    if (old && M.slots && M.slots[tier - 1] < M.slots[old.tier - 1] && !rackFree(state, data, v, M.slots[old.tier - 1] - M.slots[tier - 1])) return { refused: 'rackNotEmpty' };
    const cost = M.costs[tier - 1], cargo = state.containers[v.id]?.slots;
    const short = have(p, { slots: cargo }, cost);
    if (short) return { refused: 'needGoods', ...short };
    take(p, { slots: cargo }, cost);
    const events = [];
    if (old) { events.push(...giveBack(state, data, p, M.costs[old.tier - 1])); old.tier = tier; }
    else v.modules.push({ id: cmd.module, tier });
    resizeCargo(state, data, v);
    events.unshift({ type: 'vehicleModules', vehicle: v.id, modules: v.modules.map(m => ({ ...m })), fitted: cmd.module, tier, cost: { ...cost } });
    return { events };
  },
  vehicleModuleOff(state, data, p, cmd) {
    const { v, refused } = mine(state, p, cmd); if (refused) return { refused };
    const k = v.modules.findIndex(m => m.id === cmd.module);
    if (k < 0) return { refused: 'notInstalled' };
    if (flatDist(p.at, v.at) > reachOf(data, v)) return { refused: 'tooFar' };
    const M = moduleOf(data, cmd.module), t = v.modules[k].tier;
    if (M.slots && !rackFree(state, data, v, M.slots[t - 1])) return { refused: 'rackNotEmpty' };
    v.modules.splice(k, 1);
    resizeCargo(state, data, v);
    const back = M.costs[t - 1];
    return { events: [{ type: 'vehicleModules', vehicle: v.id, modules: v.modules.map(m => ({ ...m })), removed: cmd.module, refund: { ...back } }, ...giveBack(state, data, p, back)] };
  },

  vehicleName(state, data, p, cmd) {
    const { v, refused } = mine(state, p, cmd); if (refused) return { refused };
    const name = typeof cmd.name === 'string' ? cmd.name.replace(/\s+/g, ' ').trim() : '';
    if (!name || name.length > 24) return { refused: 'badName' };
    v.name = name;
    return { events: [{ type: 'vehicleChanged', vehicle: v.id, name }] };
  },
  vehiclePaint(state, data, p, cmd) {
    const { v, refused } = mine(state, p, cmd); if (refused) return { refused };
    if (!kindOf(data, v.kind).paints.includes(cmd.paint)) return { refused: 'badPaint' };
    v.paint = cmd.paint;
    return { events: [{ type: 'vehicleChanged', vehicle: v.id, paint: v.paint }] };
  },

  vehicleYard(state, data, p, cmd) {
    const { v, refused } = mine(state, p, cmd); if (refused) return { refused };
    if (flatDist(p.at, v.at) > tune(data, 'yard.radius') + reachOf(data, v)) return { refused: 'tooFar' };
    const stores = storagesNear(state, data, v.at), cargo = state.containers[v.id].slots;
    if (!stores.length) return { refused: 'noStorageNear' };
    let moved = 0;
    if (cmd.dir === 'fill') {
      for (const c of stores) for (const s of c.slots) {
        if (!s) continue;
        const left = add(data, cargo, s.item, s.n); moved += s.n - left; s.n = left;
      }
      for (const c of stores) for (let i = 0; i < c.slots.length; i++) if (c.slots[i] && !c.slots[i].n) c.slots[i] = null;
    } else if (cmd.dir === 'empty') {
      for (let i = 0; i < cargo.length; i++) {
        const s = cargo[i]; if (!s) continue;
        let left = s.n;
        for (const c of stores) { if (!left) break; left = add(data, c.slots, s.item, left); }
        moved += s.n - left; s.n = left; if (!s.n) cargo[i] = null;
      }
    } else return { refused: 'badAmount' };
    if (!moved) return { refused: cmd.dir === 'fill' ? 'nothingToMove' : 'containerFull' };
    return { events: [{ type: 'bagChanged', player: p.id, containers: [v.id, ...stores.map(c => c.id)], moved }, { type: 'vehicleYardMoved', vehicle: v.id, dir: cmd.dir, moved }] };
  },

  vehicleRecall(state, data, p, cmd, now, ground) {
    const { v, refused } = mine(state, p, cmd); if (refused) return { refused };
    if (v.recall) return { refused: 'recalling' };
    if (v.driver) return { refused: 'someoneDriving' };
    const near = nearRoadOf(state, data, ground, v, cmd);
    const cost = recallCost(data, state, v, near);
    if ((p.credits || 0) < cost) return { refused: 'noCredits', need: cost, have: p.credits || 0 };
    p.credits -= cost;
    const to = recallSpot(state, p);
    v.recall = { startedAt: now, doneAt: now + tuneMs(data, 'vehicle.recallSeconds'), to, paid: cost };
    return { events: [{ type: 'vehicleRecallStarted', vehicle: v.id, player: p.id, paid: cost, free: near, doneAt: v.recall.doneAt, where: to.where }] };
  },

  vehicleRecover(state, data, p, cmd, now, ground) {
    const v = vehicleOf(state, cmd.vehicle); if (!v) return { refused: 'noVehicle' };
    if (v.owner !== p.id && v.driver !== p.id) return { refused: 'notYourVehicle' };
    if (v.recall) return { refused: 'recalling' };
    if (now < (v.recoverReadyAt || 0)) return { refused: 'recoverCooldown', readyAt: v.recoverReadyAt };
    const within = tune(data, 'vehicle.recoverRoad');
    const [x, , z] = v.at;
    // the nearest road point: the player's own roads, the ground source's (server, tests), the page's probe
    const cand = [ownRoad(state, x, z), ground?.roadNearest ? ground.roadNearest(x, z, within) : null,
      !ground?.roadNearest && cmd.road && Number.isFinite(cmd.road.x) && Number.isFinite(cmd.road.z) ? cmd.road : null].filter(Boolean);
    const road = cand.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] || null;
    const pick = pickRecoverSpot({ at: [x, z], road, safe: v.safe, within });
    v.recoverReadyAt = now + tuneMs(data, 'vehicle.recoverCooldown');
    const y = ground?.heightAt ? ground.heightAt(pick.x, pick.z) : (Number.isFinite(cmd.y) ? cmd.y : v.at[1]);
    v.at = [r2(pick.x), r2(y), r2(pick.z)];
    if (pick.yaw != null) v.yaw = Math.round(pick.yaw * 1e4) / 1e4;
    const box = state.containers[v.id]; if (box) box.at = [...v.at];
    if (v.driver) { const d = state.players[v.driver]; if (d) d.at = [...v.at]; }
    return { events: [{ type: 'vehicleRecovered', vehicle: v.id, player: p.id, kind: pick.kind, at: [...v.at], yaw: pick.yaw, readyAt: v.recoverReadyAt }] };
  },

  grantCredits(state, data, p, cmd) {
    if (!state.debug) return { refused: 'notAllowed' };
    const n = Math.floor(cmd.n ?? 0); if (!(n >= 1)) return { refused: 'badAmount' };
    p.credits = (p.credits || 0) + n;
    return { events: [{ type: 'credits', player: p.id, credits: p.credits }] };
  },
  grantVehicle(state, data, p, cmd, now) {
    if (!state.debug) return { refused: 'notAllowed' };
    if (!kindOf(data, cmd.kind)) return { refused: 'badKind' };
    const at = validAt(cmd.at) ? cmd.at : p.at;
    const v = newVehicle(state, data, { kind: cmd.kind, owner: p.id, at, yaw: Number.isFinite(cmd.yaw) ? cmd.yaw : 0, now });
    return { events: [{ type: 'vehicleAdded', player: p.id, vehicle: v.id, kind: v.kind, how: 'granted', at: [...v.at], yaw: v.yaw }] };
  },
};

/** Are the last n cargo slots empty (a rack being taken off)? */
function rackFree(state, data, v, n) {
  const s = state.containers[v.id]?.slots || [];
  return s.slice(s.length - n).every(x => !x);
}
function resizeCargo(state, data, v) {
  const box = state.containers[v.id]; if (!box) return;
  const want = vehicleStats(data, v).cargo;
  if (box.slots.length < want) box.slots.push(...newSlots(want - box.slots.length));
  else if (box.slots.length > want) box.slots.length = want;     // (checked empty before)
}

/** A vehicle pad being taken away gives back the parts of a build under way (build.js unplace asks). */
export function padHeld(f) { return f.job ? { ...f.job.took } : {}; }

export function advanceVehicles(state, data, now) {
  const events = [];
  // pads finish their builds
  for (const f of Object.values(state.fixtures).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (f.kind !== 'vehicle_pad' || !f.job || now < f.job.end) continue;
    const job = f.job; f.job = null;
    const owner = state.players[job.by] ? job.by : f.owner;
    const v = newVehicle(state, data, { kind: job.kind, owner, at: f.at, yaw: f.yaw, now: job.end });
    events.push({ type: 'vehicleAdded', player: owner, vehicle: v.id, kind: v.kind, how: 'built', pad: f.id, at: [...v.at], yaw: v.yaw });
  }
  for (const v of Object.values(state.vehicles || {}).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    // a driver who is gone (knocked out, home, far away) no longer drives it
    if (v.driver) { const d = state.players[v.driver]; if (!d || d.dead || flatDist(d.at, v.at) > 15) { v.driver = null; v.parkedAt = now; } }
    // recalls arrive
    if (v.recall && now >= v.recall.doneAt) {
      const to = v.recall.to; v.recall = null;
      v.at = to.at.map(r2); v.yaw = to.yaw; v.parkedAt = now; v.movedAt = now; v.safe = null;
      const box = state.containers[v.id]; if (box) box.at = [...v.at];
      const K = kindOf(data, v.kind), floor = K.health * tune(data, 'vehicle.wreckedUntil');
      if (v.wrecked || v.health < floor) { v.health = Math.max(v.health, floor); v.wrecked = false; }
      events.push({ type: 'vehicleArrived', vehicle: v.id, owner: v.owner, at: [...v.at], yaw: v.yaw, where: to.where });
    }
    // the repair drone mends a parked vehicle
    const drone = v.modules.find(m => m.id === 'repairDrone');
    if (drone && !v.driver && !v.recall) {
      const M = moduleOf(data, 'repairDrone'), K = kindOf(data, v.kind);
      const from = Math.max(v.parkedAt + M.parkedFor * 1000, v.healedAt ?? 0), secs = (now - from) / 1000;
      if (secs > 0 && v.health < K.health) {
        v.health = Math.min(K.health, Math.round((v.health + K.health * M.heal / 100 * secs) * 10) / 10);
        if (v.wrecked && v.health >= K.health * tune(data, 'vehicle.wreckedUntil')) v.wrecked = false;
      }
      if (secs > 0) v.healedAt = now;
    }
  }
  // repairs land after the hold
  for (const p of Object.values(state.players)) {
    const r = p.repairing; if (!r) continue;
    const v = vehicleOf(state, r.vehicle);
    if (!v || p.dead) { p.repairing = null; events.push({ type: 'repairStopped', player: p.id, vehicle: r.vehicle, why: 'gone' }); continue; }
    if (flatDist(p.at, v.at) > tune(data, 'vehicle.repairReach') + (kindOf(data, v.kind).halfLength || 1) + 0.5) { p.repairing = null; events.push({ type: 'repairStopped', player: p.id, vehicle: v.id, why: 'moved' }); continue; }
    if (now < r.doneAt) continue;
    p.repairing = null;
    const cost = repairCost(data, v.kind), cargo = state.containers[v.id]?.slots;
    const short = have(p, { slots: cargo }, cost);
    if (short) { events.push({ type: 'repairStopped', player: p.id, vehicle: v.id, why: 'goods', ...short }); continue; }
    take(p, { slots: cargo }, cost);
    const K = kindOf(data, v.kind);
    v.health = Math.min(K.health, Math.round((v.health + K.health * tune(data, 'vehicle.repairShare')) * 10) / 10);
    if (v.wrecked && v.health >= K.health * tune(data, 'vehicle.wreckedUntil') - 1e-9) v.wrecked = false;
    events.push({ type: 'vehicleRepaired', player: p.id, vehicle: v.id, health: v.health, wrecked: v.wrecked, cost });
  }
  return events;
}
