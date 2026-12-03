// Larkfield — the farm world (PLAN §6.2, the sim contract). PURE: no DOM, no three.js, no Date.now / Math.random
// (seeded random from ./rng.js; `now` is passed in). The same module runs in the solo Worker (js/worker/sim-worker.js,
// rounds 1–3) and on the co-op server (round 4).
//
//   const world = createFarmWorld({ seed, save, data, now, town })
//     seed   32-bit farm seed (a new farm); ignored when `save` is given (save.seed wins)
//     save   a save object from export() (PLAN §2.23), or null for a new farm
//     data   every JSON in data/ by file name without .json: { tuning, crops, items, shops, people, … } + data.world
//            ({ brief, places, nav, … } from data/world/); tuning as the raw file, read through tune(data, key)
//     now    ms (the caller's clock; only used to stamp savedAt / playedAt — never for game time)
//     town   optional { resolve(place, spot), route(from, to) } for townsfolk; default: the ground's (js/sim/ground.js:
//            A's js/world places + nav, routes out through doors and along paths / roads), else createTownResolver over
//            data.world.places / data.world.nav (fixture data with no baked valley)
//     ground optional js/sim/ground.js createGround(...); default: built from data.world when it carries the baked
//            valley (map, towns, tiles). Players then walk on js/world/walk.js (js/sim/body.js stepBody: water, walls
//            with door gaps, fences, barriers until their project opens); without it they walk free (fixture tests)
//
//   world.step(dt, inputs)       advance dt real seconds; inputs: [{ player, seq, mx, mz, act, held }] (the 30 Hz `in`)
//   world.apply(player, msg)     a validated `use` / `ui` / `drive` message → { ok, why?, events: [DOWN messages] }
//   world.snapshot(forPlayer, { full }) → the `d` of an `s` message (that player + what's within 60 m)
//   world.tiles()                changed farm tiles since the last call → a `tiles` message (or null)
//   world.farmTiles()            every tile that isn't plain grass, in `tiles` messages ≤ ~200 KB each (a fresh join)
//   world.endDay()               the §2.1 overnight order → { summaries: { [player]: day.summary }, events: [] }
//   world.dayOver()              true when every player present is in bed, or it is 02:00
//   world.export()               the save object (§2.23), JSON-safe; createFarmWorld({ save: world.export() }) resumes it
//   world.events()               the `ev` messages since the last call (then cleared)
//   world.join(player, { name, look }) / world.leave(player) / world.welcome(player)
//   world.moveTo(player, [x, y, z])   set a player's position (load / bots / tests; never from the network)
//   world.ground                 the js/sim/ground.js it walks on (null without a baked valley)
//   world.fleet                  the farm's vehicles, trailers and crates (js/sim/vehicle.js createFleet; js/sim/garage.js
//                                the garage, mud, the overnight rules, the grapple, the hopper, the docks)
//   world.giveVehicle(kind) / world.giveImplement(kind)   a vehicle arrives in a free garage bay / an attachment is owned
import { createRng, hashSeed, daySeed, forkRng, SEASONS } from './rng.js';
import { tune, weekdayOf, advance, nextDay, isPaused, absDay as absDayOf, dayOfYear, daysPerSeason, bedRule, passOutWake, dayStartMinute, passOutMinute } from './clock.js';
import { nightness, timeName } from './sky.js';
import { spend, gain, sleepRefill, nap as napEnergy, passOutEnergy, actionTimeMul, walkMul, maxEnergy } from './energy.js';
import { STEPS, runOvernight } from './overnight.js';
import { createFarm, contextAt, toolTiles, useArea, rowNext, VERBS, tilesPatch, farmRect, tileAt, tileCentre, inFarm, idx, GROUND, STATE, layoutOf } from './farm.js';
import { growNight, soilNight, morningWater, seasonStart, isRipe, cropIdAt } from './crops.js';
import { newBag, add, take, count, room, itemOf, free } from './items.js';
import { startTools, area as toolArea, canHolds, tierOf, toolEnergy } from './tools.js';
import { yearWeather, weatherView, farmOutlook, forecastLines, sorryLine, waters, forecastBonus, dayRecord, dayKind, forceKind, lightningPlan } from './weather-day.js';
import { newPrices, stepPrices, shipBin, saleValue, unitPrice, book, ledgerRows } from './economy.js';
import * as shop from './shop.js';
import { friendOf, levelOf, addPoints, firstTalkPoints, decay } from './people.js';
import { gift as giveGift, giftCheck } from './gifts.js';
import { newNeeds, stepNeeds, moodOf } from './mood.js';
import { pickLine, remember, talkSlot } from './talk.js';
import { pathAt, createTownResolver } from './schedule.js';
import { createGround, hasGround } from './ground.js';
import { stepBody } from './body.js';
import { meetPoints } from '../world/places.js';
import { addXp, skillLevel } from './skills.js';
import { earn, milestone, settle, levelFor, count as tally, first as firstTime, progress as levelProgress } from './farm-level.js';
import { perkOffers, pickPerk, changePerk } from './skills.js';
import { addLog } from './log.js';
import { post, take as takeMail, overnightMail, unread, hookMail } from './mail.js';
import { pickToday } from './intro.js';
import { encodeFarm, decodeFarm, migrate, SAVE_VERSION } from './save.js';
import { createActivities } from './activities.js';
import { tvRecipe } from './cooking.js';
import { createFleet, pushOut, vehicleSpec, refillTank, DT as VDT, boxesOf, wallDepth, unwedge } from './vehicle.js';
import * as Cr from './crates.js';
import * as Gar from './garage.js';
import { addHay, siloCap } from './animals.js';
import { farmPlaces, clearRects, tileRect, buildingPlace, pastureOf, buildingBoxes } from './farm-places.js';

export { tune, weekdayOf, SAVE_VERSION };
export const DAY_START = 360;    // 06:00 in minutes
export const DAY_END = 1560;     // 02:00 the next morning
const NEAR = 60;                 // metres: what a snapshot carries around a player
const REACH = 2.6;               // metres from the player to a tile's centre for a tool / hand action
const ACTION_SECONDS = 0.45;     // one swing (× energy.tiredActionTime when tired)

/** A brand-new farm's save (§2.23). */
export function newSave({ seed, data, now = 0, name = 'Lark Hollow', owner = 'p1' }) {
  const farm = createFarm({ seed, data });
  return {
    v: SAVE_VERSION, id: 'farm_' + hashSeed('farm', seed).toString(36), name, seed, owner, createdAt: now, savedAt: now, playedAt: now, playMs: 0,
    clock: { year: 1, season: 'spring', day: 1, minute: dayStartMinute(data) },
    weather: { forecastBonus: 0 },
    purse: tune(data, 'econ.startCoins', 500), ledger: [], farmLevel: { level: 1, points: 0, milestones: {}, coinCarry: 0 },
    farm: encodeFarm(farm), bin: [], woodpile: { capacity: 400, batches: [] }, forest: { felled: {}, stumps: {}, planted: [] },
    buildings: [], animals: [], pets: [], vehicles: [], crates: [],
    prices: newPrices(), orders: [], contracts: [],
    projects: {}, stateLayer: { open: [], looks: {} },
    mail: [], log: [], intros: { seen: [], queue: [], today: [] }, festivals: { results: {} },
    people: {}, talkMemory: {}, today: {},
    players: {}, options: { dayMinutes: null },
  };
}

export function createFarmWorld({ seed = 1, save = null, data = {}, now = 0, town = null, ground = null } = {}) {
  const S = save ? migrate(structuredClone(save)) : newSave({ seed, data, now });
  const farm = decodeFarm(S.farm, S.seed);
  if (!farm.layout) farm.layout = layoutOf(data);
  const G = ground || (hasGround(data.world) ? createGround({ world: data.world, save: S.stateLayer }) : null);
  G?.syncOpen(S.stateLayer?.open);
  const townWorld = town || G?.town || createTownResolver({ places: data.world?.places || {}, nav: data.world?.nav || { nodes: {}, edges: [] } });
  const rt = { players: {}, dirty: new Set(), pending: [], t: 0, tick: 0, passOut: false, refusedAt: {}, devWeather: new Map() };
  const years = new Map();
  const yearOf = y => {
    const k = `${y}:${S.weather.forecastBonus}`;
    if (!years.has(k)) { const yw = yearWeather({ seed: S.seed, year: y, bonus: S.weather.forecastBonus, data }); for (const [d, kind] of rt.devWeather.get(y) || []) forceKind(yw, d, kind); years.set(k, yw); }
    return years.get(k);
  };

  // ------------------------------------------------------------------ helpers
  const clock = () => S.clock;
  const abs = () => absDayOf(S.clock, data);
  const dIdx = () => dayOfYear(S.clock, data);
  const todayRec = () => dayRecord(yearOf(S.clock.year), dIdx());
  const kindNow = () => dayKind(yearOf(S.clock.year), dIdx(), S.clock.minute);
  const P = id => S.players[id];
  const R = id => (rt.players[id] ||= { ui: null, here: true, cool: 0, row: null, lastAct: false, asleep: false, ack: 0, facing: [0, 1], held: false });
  const today = id => (S.today[id] ||= { shipped: [], xp: {}, people: {}, notes: [], before: S.purse, harvested: 0 });
  const ev = (kind, key, extra = {}) => { const e = { type: 'ev', kind, key, ...extra }; rt.pending.push(e); return e; };
  const farmingLevel = id => P(id)?.skills?.farming?.level ?? 1;
  const verbCtx = (id, extra = {}) => ({ data, qualityBonus: A.qualityBonus(id), extraCrop: P(id)?.perks?.farming?.[9] === 'big_harvest' ? 0.1 : 0, player: P(id), season: S.clock.season, minute: S.clock.minute, day: abs(), weatherKind: kindNow(), farmingLevel: farmingLevel(id), held: heldItem(id), ...extra });
  const heldItem = id => { const p = P(id); const s = p?.bag[p.hotbar]; return s?.item || null; };
  // a new day starts on the farmhouse porch (PLAN §7 L8): 2.6 m out of the front door, facing the yard — the house, barn,
  // bin and trees in view. Fallbacks: in front of the layout's house rect (door side south), else by the tilled square.
  const porch = () => {
    const d = data.world?.places?.farmhouse?.spots?.door;
    if (d?.at) { const f = d.facing || 0; return { x: d.at[0] + Math.sin(f) * 2.6, z: d.at[2] + Math.cos(f) * 2.6, yaw: f }; }
    const L = farm.layout;
    if (L?.house) { const t = tileCentre(farm, L.house[0] + Math.floor(L.house[2] / 2), L.house[1] + L.house[3] + 2); return { x: t[0], z: t[2], yaw: 0 }; }
    const t = tileCentre(farm, L.tilled[0] + 1, L.tilled[1] + L.tilled[3] + 2); return { x: t[0], z: t[2], yaw: Math.PI };
  };
  const spawnYaw = () => porch().yaw;
  const spawnPos = () => { const p = porch(); if (!G) return [p.x, 0, p.z]; const [x, z] = G.standAt(p.x, p.z); return [x, G.groundY(x, z), z]; };
  const facingOf = yaw => { const s = Math.sin(yaw), c = Math.cos(yaw); return Math.abs(s) > Math.abs(c) ? [Math.sign(s), 0] : [0, Math.sign(c) || 1]; };
  const markTiles = tiles => { for (const [i, j] of tiles) if (inFarm(farm, i, j)) rt.dirty.add(j * farm.w + i); };
  const toolEnergyOf = (tool, tier) => toolEnergy(data, tool, tier);
  const shopCtx = id => ({ save: S, data, prices: S.prices, player: P(id), playerId: id, clock: S.clock, absDay: abs(), sellMul: it => A.sellMul(id, it), lockedExtra: (row, it) => vehicleLocked(it) ?? A.lockedWhy(id, row, it) });
  // round 2: forestry, fishing, foraging, cooking, animals, orders (js/sim/activities.js wires their pure modules in)
  const A = createActivities({ S, data, P, R, today, ev, abs, G, farm, kindNow, rng: tag => createRng(hashSeed(S.seed, abs(), tag)), milestone: id => milestone(S, id, data), count: (key, n, o) => tally(S, key, n, data, o), time: () => rt.t, iceOn: () => snowRun() >= 3, canHolds: t => canHolds(data, t), maxEnergy: p => maxEnergy(p, data) });
  // ------------------------------------------------------------------ vehicles (§2.6: js/sim/vehicle.js + js/sim/garage.js)
  const fleet = createFleet(data, { vehicles: S.vehicles || [], trailers: S.trailers || [], crates: Array.isArray(S.crates) ? { list: S.crates } : S.crates });
  S.implements ||= []; S.logPile ||= []; S.vehicleOrders ||= [];
  const garageExt = () => !!S.garageExtension;
  const bays = () => Gar.garageBays(data, farm, garageExt());
  const farmMid = () => data.world?.map?.farm?.origin || [farm.x0 + farm.w / 2, farm.z0 + farm.h / 2];
  const binAt = () => { const b = data.world?.map?.farm?.bin, o = farmMid(); return b ? [o[0] + b[0], o[1] + b[1]] : (farm.layout?.bin ? [farm.x0 + farm.layout.bin[0] + 0.5, farm.z0 + farm.layout.bin[1] + 0.5] : null); };
  const blockAt = () => { const a = data.world?.places?.farmhouse?.anchors?.['farmhouse.chopping-block']?.at; return a ? [a[0], a.length === 3 ? a[2] : a[1]] : null; };
  const hoseAt = () => { const h = data.vehicles?._garage?.hose, o = farmMid(); return h ? [o[0] + h[0], o[1] + h[1]] : null; };
  const wetToday = () => ['rain', 'storm', 'snow'].includes(kindNow());
  /** a vehicle arrives (bought, a gift, the old hatchback): a free garage bay, else the yard behind them */
  function giveVehicle(kind, { broken = false, id = null } = {}) {
    if (!vehicleSpec(data, kind)) return null;
    const vid = id || (fleet.byId(kind) ? null : kind);
    const v = fleet.add(kind, { ...(vid ? { id: vid } : {}), at: [farm.x0 - 500, 0, farm.z0 - 500] });
    if (broken) v.broken = true;
    if (!Gar.bringHome(fleet, data, farm, v, { walk: G?.walk(), extended: garageExt() }).ok) Gar.parkAt(fleet, data, v, bays()[0], G?.walk());
    return v;
  }
  function giveImplement(kind) {
    if (data.implements?.[kind]?.kind === 'trailer') { const b = bays().at(-1); const t = fleet.addTrailer(kind, { at: [b.at[0] + 5, 0, b.at[1] - 7], yaw: b.yaw }); return t.id; }
    if (!S.implements.includes(kind)) S.implements.push(kind);
    return kind;
  }
  /** what the farm has been given by now: Abel's old hatchback stands in the yard (broken until Pike's fixes it); the
   *  bicycle comes with the day-3 intro (an intro whose `teaches` names a vehicle given as a gift) */
  function fleetGifts() {
    if (!S.fleetInit) { S.fleetInit = 1; if (!fleet.vehicles.some(v => v.kind === 'hatchback')) giveVehicle('hatchback', { broken: true }); }
    for (const iid of [...(S.intros?.seen || []), ...(S.intros?.today || [])]) for (const k of data.intros?.[iid]?.teaches || []) {
      if (data.vehicles?.[k]?.unlock?.gift && !fleet.vehicles.some(v => v.kind === k)) giveVehicle(k);
    }
  }
  /** the farm's mowing: grass under the mower → hay into the silo at 100 % (a tile mown again after 3 days) */
  const mowHay = k => { if (!siloCap(S, data)) return 0; S.mown ||= {}; if (S.mown[k] != null && abs() - S.mown[k] < (S.clock.season === 'winter' ? 999 : 3)) return 0; S.mown[k] = abs(); return addHay(S, data, 1); };
  const planted = (x, z) => { const [i, j] = tileAt(farm, x, z); return inFarm(farm, i, j) && !!farm.crop[idx(farm, i, j)]; };
  /** townsfolk who stepped aside for a vehicle: an offset on their schedule spot that eases back (rt.side) */
  const sideOf = pid => rt.side?.[pid];
  function vehicleEnv(driver = null, bodies = []) {
    return { walk: G?.walk() || null, surfaceAt: Gar.surfaceAt({ G, farm, wet: wetToday() }), roadAt: G ? G.roadAt : null, planted, bodies, farm, ctx: driver ? verbCtx(driver) : verbCtx(Object.keys(S.players)[0]), mow: mowHay };
  }
  /** bodies a moving vehicle must not touch: walking players (fixed) and townsfolk near it */
  function vehicleBodies() {
    const moving = fleet.vehicles.filter(v => v.seats[0] != null || Math.abs(v.speed) > 0.01);
    if (!moving.length) return [];
    const out = [];
    for (const [k, o] of Object.entries(S.players)) if (R(k).here && !fleet.seatOf(k) && moving.some(v => Math.hypot(v.pos[0] - o.pos[0], v.pos[2] - o.pos[2]) < 40)) out.push({ id: k, kind: 'person', pos: o.pos, r: 0.35, player: true });
    for (const v of moving) for (const x of peopleNear(v.pos, 40)) if (!out.some(b => b.id === x.id)) out.push({ id: x.id, kind: 'person', pos: x.pos, r: 0.35 });
    return out;
  }
  /** a building ordered / built: its plot (and its pasture) cleared of scrub, stumps and logs (PLAN §2.8: built on bare ground) */
  function clearBuildingPlot(kind) {
    const row = data.buildings?.[kind]; if (!row?.plot) return;
    const FP = farmPlaces(data, farm), rects = [];
    if (farm.layout?.plots?.[row.plot]) rects.push(farm.layout.plots[row.plot]); else if (FP.plots[row.plot]) rects.push(tileRect(farm, FP.plots[row.plot]));
    if (FP.pastures[row.plot]) rects.push(tileRect(farm, FP.pastures[row.plot].rect));
    markTiles(clearRects(farm, rects));
  }
  /**
   * Shop effects for the garage (items.json effect, sold at Pike's): { vehicle: kind } Pike's drives it over at once: it
   * stands in a free garage bay (or the yard behind them) — giveVehicle; { implement: kind } an attachment is owned at once
   * (a trailer is parked behind the bays); { vehicleFix: kind } Pike's fixes it overnight (Abel's hatchback);
   * { garage: 'extension' } two more bays, built overnight. { building } clears its plot at once. The shop's Undo takes a
   * delivered vehicle / attachment back (unorder) while nobody has moved it.
   */
  function ordered(id, item, e, n = 1) {
    if (e.vehicle) { const v = giveVehicle(e.vehicle); return v ? [{ player: id, item, now: true, vehicle: e.vehicle, vid: v.id, at: v.pos.slice() }] : []; }
    if (e.implement) { const got = giveImplement(e.implement); return [{ player: id, item, now: true, implement: e.implement, tid: data.implements?.[e.implement]?.kind === 'trailer' ? got : null }]; }
    if (e.vehicleFix || e.garage) { const o = { player: id, item, day: abs(), ...e }; S.vehicleOrders.push(o); return [o]; }
    if (e.building) clearBuildingPlot(e.building);
    return A.ordered(id, item, e, n);
  }
  function unorder(list) {
    for (const o of list) {
      if (o.now && o.vid) { const v = fleet.byId(o.vid); if (v && !v.seats.some(s => s != null) && Math.hypot(v.pos[0] - o.at[0], v.pos[2] - o.at[2]) < 0.5) fleet.vehicles.splice(fleet.vehicles.indexOf(v), 1); continue; }
      if (o.now && o.tid) { const t = fleet.trailers[o.tid]; if (t && !t.hitchedTo) delete fleet.trailers[o.tid]; continue; }
      if (o.now && o.implement) { if (!fleet.vehicles.some(v => v.implement?.kind === o.implement)) S.implements = S.implements.filter(k => k !== o.implement); continue; }
      const i = S.vehicleOrders.indexOf(o); if (i >= 0) S.vehicleOrders.splice(i, 1);
    }
    A.unorder(list.filter(o => !o.now));
  }
  function vehicleLocked(it) {
    const e = it?.effect; if (!e) return null;
    if (S.vehicleOrders.some(o => o.item === it.id || (e.vehicle && o.vehicle === e.vehicle) || (e.implement && o.implement === e.implement) || (e.vehicleFix && o.vehicleFix === e.vehicleFix) || (e.garage && o.garage))) return 'Ready tomorrow';
    if (e.vehicle && fleet.vehicles.some(v => v.kind === e.vehicle)) return 'You have one';
    if (e.vehicleFix && !fleet.vehicles.some(v => v.kind === e.vehicleFix && v.broken)) return 'Nothing to fix';
    if (e.implement && (S.implements.includes(e.implement) || (data.implements?.[e.implement]?.kind === 'trailer' && Object.values(fleet.trailers).some(t => t.kind === e.implement)))) return 'You have one';
    const ip = data.implements?.[e.implement];
    if (ip && ip.kind === 'implement' && !fleet.vehicles.some(v => v.kind === 'tractor')) return 'Needs the tractor';
    if (it.needs?.implement && !S.implements.includes(it.needs.implement)) return `Needs the ${(data.implements?.[it.needs.implement]?.name || it.needs.implement).toLowerCase()} first`;
    if (e.garage && S.garageExtension) return 'You have one';
    return null;
  }
  /** overnight: what Pike's delivers (in the night's last step, so it stands in the yard at 06:00) */
  function deliverVehicles() {
    const out = [];
    for (const o of S.vehicleOrders) {
      if (o.vehicle) { const v = giveVehicle(o.vehicle); if (v) out.push({ player: o.player, kind: o.vehicle, what: 'arrived' }); }
      if (o.implement) { giveImplement(o.implement); out.push({ player: o.player, kind: o.implement, what: 'arrived' }); }
      if (o.vehicleFix) { const v = fleet.vehicles.find(x => x.kind === o.vehicleFix && x.broken); if (v) { delete v.broken; out.push({ player: o.player, kind: v.kind, what: 'fixed' }); } }
      if (o.garage) { S.garageExtension = true; out.push({ player: o.player, kind: 'garage', what: 'built' }); }
    }
    S.vehicleOrders = [];
    return out;
  }
  fleetGifts();
  for (const b of S.buildings || []) clearBuildingPlot(b.kind);
  /** the farm buildings standing on their plots block walking, driving and routes (data/building-boxes.json, House Kit boxes) */
  let buildSig = null;
  function syncBuildings() {
    if (!G) return;
    const sig = (S.buildings || []).map(b => b.kind + ':' + (b.plot || '')).join();
    if (sig === buildSig) return; buildSig = sig;
    G.setBuildings(buildingBoxes(data, farm, S.buildings || []));
  }
  syncBuildings();
  /** a parked vehicle standing in a wall (an old save, a building put up round it) is moved to the nearest clear spot */
  function unwedgeParked() {
    const walk = G?.walk(); if (!walk) return;
    const env = { data, walk, vehicles: fleet.vehicles, trailers: fleet.trailers };
    for (const v of fleet.vehicles) if (!v.seats.some(s => s != null) && G.loadedAt(v.pos[0], v.pos[2], 6) && wallDepth(boxesOf(v, env), walk, 1)) unwedge(v, env);
  }
  unwedgeParked();

  /** snow days in a row up to today (the tarn freezes after 3) */
  function snowRun() { let n = 0; const yw = yearOf(S.clock.year); for (let d = dIdx(); d >= 0 && n < 10; d--) { if (dayRecord(yw, d)?.kind === 'snow') n++; else break; } return n; }

  function join(id, { name = 'Farmer', look = null } = {}) {
    if (!S.players[id]) {
      const bag = newBag(data);
      add(bag, data, 'radish_seed', 0, 15);                                 // the welcome sack (§1)
      S.players[id] = {
        name, look, pos: spawnPos(), yaw: spawnYaw(), energy: tune(data, 'energy.max', 100), max: tune(data, 'energy.max', 100), tired: false, buff: null,
        bag, hotbar: 0, tools: startTools(), can: { water: canHolds(data, 'basic'), holds: canHolds(data, 'basic') }, skills: {}, perks: {}, recipes: [], friends: {}, place: 'lark_hollow',
      };
      if (!S.intros.seen.length) pickToday(S, data, { absDay: abs(), farmLevel: S.farmLevel.level });
    }
    const r = R(id); r.here = true;
    today(id);
    ev('player_join', 'join:' + id, { data: { player: id, name: S.players[id].name } });
    return S.players[id];
  }
  function leave(id) { R(id).here = false; ev('player_leave', 'leave:' + id, { data: { player: id } }); }
  function moveTo(id, pos) { const p = P(id); if (p) p.pos = [pos[0], G ? G.groundY(pos[0], pos[2]) : 0, pos[2]]; }

  // ------------------------------------------------------------------ views
  function clockView() {
    const c = S.clock, here = Object.keys(S.players).filter(k => R(k).here);
    return { year: c.year, season: c.season, day: c.day, weekday: weekdayOf(c.day), minute: Math.floor(c.minute), paused: isPaused(here.map(R), { coop: here.length > 1, data }), speed: 1 };
  }
  const weatherNow = () => weatherView(yearOf, S.clock, data);

  function targetTile(id) {
    const p = P(id), r = R(id);
    if (r.row) return r.row.tile;
    const [i, j] = tileAt(farm, p.pos[0], p.pos[2]), f = facingOf(p.yaw);
    return [i + f[0], j + f[1]];
  }
  function actView(id) {
    const tile = targetTile(id);
    if (!inFarm(farm, ...tile)) return { verb: 'none', label: '', ok: false, why: 'Nothing here' };
    const c = contextAt(farm, ...tile, verbCtx(id));
    const tool = c.tool, tier = tool ? tierOf(P(id), tool) || 'basic' : 'basic';
    return { verb: c.verb, label: c.label, ok: c.ok, ...(c.why && !c.ok ? { why: c.why } : {}), tile, area: tool ? toolArea(data, tool, tier) : [1, 1] };
  }

  function peopleNear(pos, near = NEAR) {
    const out = [];
    for (const [pid, person] of Object.entries(data.people || {})) {
      if (pid.startsWith('_') || person.arrives) continue;
      const st = S.people[pid] || {};
      const at = pathAt(person, abs(), S.clock.minute, { data, world: townWorld, weather: kindNow(), mood: st.mood || 'fine' });
      if (!at.pos || Math.hypot(at.pos[0] - pos[0], at.pos[2] - pos[2]) > near) continue;
      const sd = sideOf(pid), ap = sd ? [at.pos[0] + sd[0], at.pos[1], at.pos[2] + sd[1]] : at.pos;      // stepped aside for a vehicle
      out.push({ id: pid, pos: ap.map(v => Math.round(v * 100) / 100), yaw: Math.round(at.yaw * 100) / 100, activity: at.activity, mood: st.mood || 'fine', talkable: at.activity !== 'sleep', talked: false, thought: null });
    }
    return out;
  }

  function snapshot(forPlayer, { full = true } = {}) {
    const p = P(forPlayer);
    const me = p ? {
      id: forPlayer, name: p.name, pos: p.pos.map(v => Math.round(v * 1000) / 1000), yaw: Math.round(p.yaw * 1000) / 1000, energy: p.energy, max: p.max, tired: p.energy <= 0, buff: p.buff,
      held: p.bag[p.hotbar] ? { slot: p.hotbar, item: p.bag[p.hotbar].item, n: p.bag[p.hotbar].n } : null, bag: p.bag.map(s => (s ? { ...s } : null)), hotbar: p.hotbar,
      tools: { ...p.tools }, can: { ...p.can }, act: actView(forPlayer), purse: S.purse, place: p.place, skills: structuredClone(p.skills), perks: structuredClone(p.perks || {}), perkOffers: perkOffers(p, data), recipes: p.recipes.slice(), collection: structuredClone(p.collection || {}), bait: p.bait || null, mail: unread(S, forPlayer), farmLevel: levelProgress(S, abs(), data),
    } : null;
    const people = p ? peopleNear(p.pos) : [];
    for (const x of people) x.talked = (p.friends?.[x.id]?.talkedDay ?? -1) === abs();
    const players = Object.entries(S.players).filter(([k, o]) => k !== forPlayer && rt.players[k]?.here && p && Math.hypot(o.pos[0] - p.pos[0], o.pos[2] - p.pos[2]) <= NEAR)
      .map(([k, o]) => ({ id: k, name: o.name, pos: o.pos.slice(), yaw: o.yaw, look: o.look, act: R(k).held ? 'work' : null }));
    const extras = p ? { ...journalView(forPlayer), friends: friendsView(forPlayer), ledger: Object.keys(S.players).length > 1 ? ledgerRows(S, abs() - (S.clock.day - 1)) : [] } : {};
    if (me) { const st = fleet.seatOf(forPlayer); me.vehicle = st ? { id: st.vehicle.id, seat: st.seat, driver: st.seat === 0 } : null; me.carrying = Cr.held(fleet.crates, forPlayer)?.id || null; me.driving = p.driving === 'classic' ? 'classic' : 'point'; }
    const fv = p ? fleet.view(p.pos, NEAR) : { vehicles: [], trailers: [], crates: [] };
    return { clock: clockView(), weather: weatherNow(), me, players, people, pets: [], vehicles: fv.vehicles, trailers: fv.trailers, crates: fv.crates, ...extras,
      stateLayer: { open: (S.stateLayer?.open || []).slice(), looks: { ...(S.stateLayer?.looks || {}) } }, giants: farm.giants.map(g => ({ i: g.i, j: g.j, crop: g.crop })), placed: placedView(), ...(p ? (av => ({ ...av, ...farmAnimalsView(av), garage: garageView() }))(A.view(forPlayer)) : {}), ...(full ? {} : { gone: [] }) };
  }

  /**
   * s.d.placed — what stands on farm tiles (sprinklers, scarecrows, chests, lightning rods, cloches; farm.placed):
   *   [{ id: 'i,j', kind (items.json placeable id), i, j, at: [x, z] (the tile's middle) }]
   */
  function placedView() {
    const out = [];
    for (const list of Object.values(farm.placed || {})) for (const p of list || []) if (p.kind) out.push({ id: p.i + ',' + p.j, kind: p.kind, i: p.i, j: p.j, at: [farm.x0 + p.i + 0.5, farm.z0 + p.j + 0.5] });
    return out;
  }

  /**
   * s.d.garage — the Garage screen (C19): every farm vehicle wherever it is (s.d.vehicles only carries those within 60 m),
   * whether it stands in a bay, the attachments the farm owns and the bays.
   *   { vehicles: [{ id, kind, at [x, z], home (in a bay), broken, mud, implement }], trailers: [{ id, kind, at, home }],
   *     implements: [kind], bays: [{ at, yaw, taken: vehicle id | null }], logPile: n, hose: [x, z] }
   */
  function garageView() {
    const B = bays(), round = a => [Math.round(a[0] * 10) / 10, Math.round(a[1] * 10) / 10];
    return {
      vehicles: fleet.vehicles.map(v => ({ id: v.id, kind: v.kind, at: round([v.pos[0], v.pos[2]]), home: Gar.bayOf(B, v) >= 0, broken: !!v.broken, mud: v.mud || 0, implement: v.implement?.kind || null })),
      trailers: Object.values(fleet.trailers).map(t => ({ id: t.id, kind: t.kind, at: round([t.pos[0], t.pos[2]]), home: Gar.onFarm(farm, t.pos[0], t.pos[2]) })),
      implements: S.implements.slice(), bays: B.map(b => ({ at: b.at, yaw: b.yaw, taken: fleet.vehicles.find(v => Math.hypot(v.pos[0] - b.at[0], v.pos[2] - b.at[1]) < 2)?.id || null })),
      logPile: S.logPile.reduce((n, x) => n + x.n, 0), hose: hoseAt(),
    };
  }

  /**
   * What the Fauna Kit's farm door (faunakit/js/farm.js createFarmAnimals) needs to place the animals, so the client only
   * draws: s.d.buildings gain place + pasture, s.d.animals gain mother / inside / goes, and s.d.farmDay is the day's plan.
   *   buildings[]: place { at, facing (House Kit workyard facing), front, footprint, door }, pasture { id, building, rect, gate } | null
   *   animals[]:   mother (id | null), inside (the sim's rule now: doors shut, bad weather, before 06:00 or after dusk),
   *                goes ('pasture' | 'yard' | 'pond' | 'hive': where it heads when let out)
   *   farmDay:     { outFrom, dusk, weather, fair, minute }  → farm.update(dt, { minute, weather }) and FARM_DAY
   */
  function farmAnimalsView(v) {
    const minute = Math.floor(S.clock.minute), weather = kindNow(), fair = !['rain', 'storm', 'snow'].includes(weather) && S.clock.season !== 'winter';
    const outFrom = DAY_START, dusk = tune(data, 'animals.dusk', 19.5) * 60;
    const blds = (v.buildings || []).map((b, i) => { const sb = S.buildings.find(x => x.id === b.id) || b; return { ...b, place: buildingPlace(data, farm, sb, i), pasture: pastureOf(data, farm, sb) }; });
    const outNow = b => !!b?.out && fair && minute >= outFrom && minute < dusk;
    const GOES = { pasture: 'pasture', pond: 'pond', yard: 'yard' };
    const animals = (v.animals || []).map(a => {
      const sa = S.animals.find(x => x.id === a.id), row = data.animals?.[a.kind] || {}, b = blds.find(x => x.id === a.home);
      const goes = row.feeds === false ? 'hive' : row.grazes && b?.pasture ? 'pasture' : GOES[row.out] || (a.kind === 'duck' ? 'pond' : 'yard');
      return { ...a, mother: sa?.mother || null, inside: !outNow(S.buildings.find(x => x.id === a.home)), goes };
    });
    return { buildings: blds, animals, farmDay: { outFrom, dusk, weather, fair, minute } };
  }

  /**
   * s.d.friends — the People screen and the journal's People notes: one row per person this player has a record with.
   * { level 0..10, pts, into, need (points into / for the next heart), week (gifts this week, of friend.giftsPerWeek),
   *   giftToday, lastGift: { item, tier, date: { season, day } } | null, met, mood, reason (mood.js reason id | null),
   *   known: { loved: [items], liked, disliked }, told: [] (short facts they've told you: round 4's gossip fills it) }
   */
  function friendsView(id) {
    const p = P(id), day = abs(), week = Math.floor(day / 7), out = {};
    const seasonDay = d => ({ season: SEASONS[Math.floor((d % 112) / 28)], day: (d % 28) + 1 });
    for (const [pid, f] of Object.entries(p.friends || {})) {
      const lv = levelOf(f.pts || 0, data), last = f.gifts?.at(-1), st = S.people[pid] || {};
      const known = { loved: [], liked: [], disliked: [] };
      for (const [item, tier] of Object.entries(f.known || {})) known[tier]?.push(item);
      out[pid] = { level: lv.level, pts: f.pts || 0, into: lv.into, need: lv.need, week: f.week?.week === week ? f.week.n : 0, giftToday: f.giftDay === day,
        lastGift: last ? { item: last.item, tier: last.tier, date: seasonDay(last.day) } : null, met: (f.talkedDay ?? -1) >= 0 || (f.talks || 0) > 0,
        mood: st.mood || 'fine', reason: st.reason || null, known, told: [] };
    }
    return out;
  }

  /** What the journal and the backpack read (helper C's screens): letters, requests, today so far, prices, known likes. */
  function journalView(id) {
    const p = P(id), t = today(id), seasonDay = d => ({ season: SEASONS[Math.floor((d % 112) / 28)], day: (d % 28) + 1 });
    const mail = (S.mail || []).filter(m => !m.player || m.player === id).map(m => {
      const row = data.mail?.[m.key] || {};
      const vars = m.vars?.recap ? `This week the farm earned ${m.vars.recap.coins} coins.` : null;
      const fill = s => (s ? s.replace(/\{player\.short\}/g, p.name.split(' ')[0]).replace(/\{farm\.name\}/g, S.name) : s);
      return { id: m.id, from: m.from, subject: row.subject || null, text: row.text === '{recap.lines}' ? vars : fill(row.text) || null, date: seasonDay(m.day), attach: m.attach, read: m.read, taken: m.taken };
    }).reverse();
    const base = it => itemOf(data, it)?.base || 0;
    const bin = {}, history = {};
    for (const s of p.bag) if (s && !bin[s.item] && (itemOf(data, s.item)?.base || 0) > 0) bin[s.item] = [0, 1, 2, 3].map(q => unitPrice({ data, prices: S.prices, sellMul: it => A.sellMul(id, it) }, s.item, q, { buyer: 'bin' }));
    const seen = new Set([...Object.keys(bin), ...(S.ledger || []).flatMap(l => (l.items || []).map(x => x.item)), ...Object.keys(S.prices.glut || {})]);
    for (const it of seen) if (S.prices.history?.[it]) history[it] = S.prices.history[it].map(x => Math.round(base(it) * x));
    const known = {};
    for (const [pid, f] of Object.entries(p.friends || {})) { const k = { loved: [], liked: [], disliked: [] }; for (const [item, tier] of Object.entries(f.known || {})) k[tier]?.push(item); known[pid] = k; }
    const intro = (S.intros.today || [])[0];
    const iRow = intro && data.intros?.[intro];
    return {
      mail, requests: [...(S.requests || []).filter(q => !q.player || q.player === id).map(({ player, day, ...q }) => q), ...A.requestsFor(id)],
      today: { shipped: S.bin.filter(b => b.by === id).map(b => ({ item: b.item, q: b.q, n: b.n, coins: saleValue({ data, prices: S.prices }, b.item, b.q, b.n, { buyer: 'bin' }).coins })),
        earned: t.market || 0, gifts: t.gifts || [], friends: Object.entries(t.people).map(([pid, delta]) => ({ id: pid, delta: Math.round(delta) })),
        skills: Object.entries(t.xp).map(([skill, xp]) => ({ skill, xp })), intro: iRow ? { id: intro, title: iRow.title || null, text: iRow.text || null, page: iRow.page } : null },
      prices: { bin, history }, known, tracked: p.tracked || null,
    };
  }

  function welcome(id) {
    const lv = levelFor(S.farmLevel.points, abs(), data);
    return {
      type: 'welcome', you: id, code: null, v: 1,
      farm: { id: S.id, name: S.name, owner: S.owner, purse: S.purse, farmLevel: { level: S.farmLevel.level, points: S.farmLevel.points, next: lv.next ?? S.farmLevel.points }, playMs: S.playMs },
      clock: clockView(), weather: weatherNow(), stateLayer: structuredClone(S.stateLayer),
    };
  }

  function tiles() {
    if (!rt.dirty.size) return null;
    const list = [...rt.dirty].map(k => [k % farm.w, Math.floor(k / farm.w)]);
    rt.dirty.clear();
    return { type: 'tiles', farm: farmRect(farm), patch: tilesPatch(farm, list, data, { soilWords: S.farmLevel.level >= 4 }) };
  }
  function farmTiles() {
    const out = [];
    let batch = [];
    for (let j = 0; j < farm.h; j++) {
      for (let i = 0; i < farm.w; i++) { const k = j * farm.w + i; if (farm.ground[k] !== GROUND.grass || farm.crop[k]) batch.push([i, j]); }
      if (batch.length > 2500 || j === farm.h - 1) { if (batch.length) out.push({ type: 'tiles', farm: farmRect(farm), patch: tilesPatch(farm, batch, data, { soilWords: S.farmLevel.level >= 4 }) }); batch = []; }
    }
    return out;
  }

  // ------------------------------------------------------------------ doing things on the farm
  function refuse(id, why, key) {
    const t = rt.t, last = rt.refusedAt[id + why];
    if (last == null || t - last >= 10) { rt.refusedAt[id + why] = t; ev('refused', key || 'refused', { text: why, toast: true, data: { player: id } }); }
    return { ok: false, why, events: [] };
  }

  function useTile(id, tile, verb, item = null, { narrow = false } = {}) {
    const p = P(id), [ti, tj] = tile;
    if (!inFarm(farm, ti, tj)) return refuse(id, 'Off the farm');
    const c = tileCentre(farm, ti, tj);
    if (Math.hypot(c[0] - p.pos[0], c[2] - p.pos[2]) > REACH + 0.75) return refuse(id, 'Too far away');
    const ctx = verbCtx(id);
    if (verb === 'auto') { const c2 = contextAt(farm, ti, tj, ctx); verb = c2.verb; item = item || c2.item || null; if (verb === 'none') return refuse(id, c2.why || 'Nothing here'); }
    if (verb === 'plant' && itemOf(data, item)?.kind === 'tree_seed') { const r = A.plantSeed(id, item, [c[0], c[2]]); return r.ok ? { ok: true, verb, events: [], energy: 0, items: [] } : refuse(id, r.why); }
    const fn = VERBS[verb]; if (!fn) return refuse(id, 'Nothing here');
    const probe = contextAt(farm, ti, tj, { ...ctx, held: item && VERBS[verb] && ['plant', 'fertilise', 'place'].includes(verb) ? item : ctx.held });
    const tool = { till: 'hoe', water: 'watering_can', scythe: 'scythe' }[verb] || null;
    const tier = tool ? tierOf(p, tool) || 'basic' : 'basic';
    const tilesHit = tool ? toolTiles(tile, facingOf(p.yaw), toolArea(data, tool, tier, narrow)) : [tile];
    const r = tilesHit.length > 1 ? useArea(farm, tilesHit, verb, ctx, item) : { ...fn(farm, ti, tj, ctx, item), results: null };
    if (!r.ok && verb === 'scythe' && A.scytheGrass) { const hay = A.scytheGrass(id, tilesHit.map(t => idx(farm, t[0], t[1])).filter(k => farm.ground[k] === GROUND.grass && !farm.crop[k] && !farm.debris[k]), null); if (hay != null) { spend(p, toolEnergyOf('scythe', tier) * A.toolMul(id, 'scythe'), data); return { ok: true, verb, events: [], energy: 0, items: [], hay }; } }
    if (!r.ok) return refuse(id, r.why || probe.why || 'Nothing here', `refused:${verb}`);
    spend(p, (r.energy || 0) * A.toolMul(id, tool), data);
    markTiles(r.results ? r.results.filter(x => x.ok).map(x => x.tile) : [tile]);
    const rs = r.results ? r.results.filter(x => x.ok) : [r];
    const events = [];
    if (verb === 'plant') firstTime(S, 'sow', data);
    if (verb === 'till') { tally(S, 'tiles', rs.length, data); for (const x of rs) { const e = A.afterTill(id, x.tile || tile); if (e) events.push(e); } }
    for (const x of rs) {
      if (x.xp) for (const [skill, n] of Object.entries(x.xp)) { const t = today(id); t.xp[skill] = (t.xp[skill] || 0) + n; const up = addXp(p, skill, n, data); if (up.perkReady.length) ev('perk_ready', `perk:${skill}`, { data: { player: id, skill, levels: up.perkReady } }); }
      if (x.items?.length && (verb === 'harvest' || (verb === 'scythe' && x.crop))) {
        const t = today(id); t.harvested += x.items.reduce((a, b) => a + b.n, 0);
        for (const it of x.items) events.push(ev('harvested', `harvest:${it.item}`, { data: { item: it.item, q: it.q, n: it.n, tile: x.tile || tile, player: id } }));
        const year = S.clock.year;
        if (x.crop && farm.firsts[x.crop] !== year) {
          farm.firsts[x.crop] = year;
          events.push(ev('first', `first:${x.crop}`, { data: { crop: x.crop } }));
          addLog(S, { day: abs(), minute: S.clock.minute, kind: 'farm', key: 'first_harvest', data: { crop: x.crop }, player: id });
          milestone(S, 'first_harvest', data);
          tally(S, 'crop_kinds', Object.keys(farm.firsts).length, data, { set: true });
          if (x.giant) firstTime(S, 'giant', data);
        }
      }
    }
    R(id).cool = ACTION_SECONDS * actionTimeMul(p, data);
    return { ok: true, verb, events, energy: r.energy || 0, items: r.items || r.results?.flatMap(x => x.items || []) || [] };
  }

  // ------------------------------------------------------------------ step
  function step(dt, inputs = []) {
    rt.tick++; rt.t += dt;
    G?.syncOpen(S.stateLayer?.open);
    syncBuildings();
    const latest = {}, drive = {};
    for (const i of inputs) if (S.players[i.player]) latest[i.player] = i;
    for (const [id, inp] of Object.entries(latest)) {
      const p = P(id), r = R(id);
      r.ack = Math.max(r.ack, inp.seq | 0);
      if (r.asleep) continue;
      // in a vehicle: the driver's stick drives it (point-and-go or Classic); a passenger's stick does nothing
      if (fleet.seatOf(id)) { drive[id] = { mx: inp.mx, mz: inp.mz, act: inp.act }; r.lastAct = inp.act; continue; }
      const mag = Math.hypot(inp.mx, inp.mz);
      if (A.isFishing(id)) { A.stepFishing(id, inp.act, mag > 0.3, dt); r.lastAct = inp.act; r.fishStepped = true; if (A.isFishing(id) || inp.act) { r.cool = 0.3; continue; } }
      if (mag > 0.05) {
        // full-stick speed: stepBody scales it by the stick ONCE (half stick = half speed)
        const speed = tune(data, 'move.jog', 5) * walkMul(p, data) * A.walkBonus(id);
        // the same step the client predicts with (js/sim/body.js over js/world/walk.js; free walking without a baked valley)
        const m = G ? G.step(p.pos, inp.mx, inp.mz, speed * (Cr.held(fleet.crates, id) ? Cr.CARRY_WALK : 1), dt) : stepBody(null, p.pos, inp.mx, inp.mz, speed * (Cr.held(fleet.crates, id) ? Cr.CARRY_WALK : 1), dt);
        p.pos = m.pos;
        // a walker who walks into a parked vehicle slides round it (a stopped car is solid)
        if (fleet.vehicles.length) { const q = pushOut(p.pos, 0.35, fleet.vehicles.filter(v => Math.hypot(v.pos[0] - p.pos[0], v.pos[2] - p.pos[2]) < 12), { data, trailers: fleet.trailers }); if (q[0] !== p.pos[0] || q[1] !== p.pos[2]) p.pos = [q[0], G ? G.groundY(q[0], q[1]) : p.pos[1], q[1]]; }
        if (!G) { p.pos[0] = Math.max(-1280, Math.min(1280, p.pos[0])); p.pos[2] = Math.max(-1280, Math.min(1280, p.pos[2])); }
        p.yaw = Math.atan2(inp.mx, inp.mz);
        if (r.row && !inp.held) r.row = null;
      }
      r.cool = Math.max(0, r.cool - dt);
      const pressed = inp.act && !r.lastAct;
      // a held button works along the row and STOPS at its end (PLAN §2.3): it never starts on the next tile's new verb
      // (plant the tile it just harvested, hoe past the row) until the button is let go and pressed again
      // the hold begins after a tap already worked the first tile (the client counts a press as "held" after 0.35 s): go on
      // to the NEXT tile with the SAME verb, never a second verb on the tile just worked (till → plant on one tile)
      if (!pressed && inp.act && inp.held && !r.row && !r.rowDone && r.last) {
        const n = rowNext(farm, r.last.tile, facingOf(p.yaw), r.last.verb, verbCtx(id));
        if (n.tile) r.row = { tile: n.tile, verb: r.last.verb }; else r.rowDone = true;
      }
      if ((pressed || (inp.act && inp.held && !r.rowDone)) && r.cool <= 0) act(id, inp.held);
      if (!inp.act) { r.row = null; r.rowDone = false; r.last = null; }
      r.lastAct = inp.act; r.held = !!inp.held;
    }
    stepVehicles(dt, drive);
    for (const [k, r] of Object.entries(rt.players)) { if (!latest[k]) r.cool = Math.max(0, r.cool - dt); if (!r.fishStepped && A.isFishing(k)) A.stepFishing(k, r.lastAct, false, dt); r.fishStepped = false; }
    const here = Object.keys(S.players).filter(k => R(k).here);
    const paused = isPaused(here.map(R), { coop: here.length > 1, data });
    const before = Math.floor(S.clock.minute / 60), a0 = S.clock.minute;
    const a = advance(S.clock, dt, data, { paused, dayMinutes: here.length === 1 ? S.options?.dayMinutes : null });
    S.clock = a.clock;
    if (a.passOut) rt.passOut = true;
    if (!paused) S.playMs += dt * 1000;
    if (Math.floor(S.clock.minute / 60) !== before) hourly();
    strikes(a0);
  }

  /** one sim step of the fleet: drivers' sticks, the never-hurt yields (townsfolk step aside), work done by attachments,
   *  mud, and every seated player carried along at their seat */
  function stepVehicles(dt, drive) {
    if (!fleet.vehicles.length) return;
    const busy = fleet.vehicles.some(v => v.seats[0] != null || Math.abs(v.speed) > 0.01);
    if (busy) {
      const driver = fleet.vehicles.map(v => v.seats[0]).find(x => x != null) || null;
      const modes = {}; for (const id of Object.keys(S.players)) modes[id] = P(id).driving === 'classic' ? 'classic' : 'point';
      const before = new Map(fleet.vehicles.map(v => [v.id, [v.pos[0], v.pos[2]]]));
      const r = fleet.step(dt, { inputs: drive, modes, env: vehicleEnv(driver, vehicleBodies()) });
      // yields: townsfolk step aside (an offset on their schedule spot that eases back); players are never moved by a vehicle
      rt.side ||= {}; const moved = new Set();
      for (const y of r.yields) { if (S.players[y.id]) continue; const o = (rt.side[y.id] ||= [0, 0]); o[0] += y.vx * VDT; o[1] += y.vz * VDT; moved.add(y.id); }
      for (const [k, o] of Object.entries(rt.side)) if (!moved.has(k)) { const l = Math.hypot(o[0], o[1]), back = 0.5 * dt; if (l <= back) delete rt.side[k]; else { o[0] -= o[0] / l * back; o[1] -= o[1] / l * back; } }
      for (const e of r.events) {
        if (e.kind === 'horn') ev('sound', 'horn:' + e.vehicle + ':' + e.for, { data: { sound: fleet.byId(e.vehicle)?.kind === 'bicycle' ? 'bell.bicycle' : 'horn.car', vehicle: e.vehicle, for: e.for, auto: true } });
        else if (e.kind === 'bump') ev('sound', 'bump:' + e.vehicle, { data: { sound: 'thunk', vehicle: e.vehicle } });
      }
      for (const w of r.worked) {
        markTiles(w.tiles);
        const pid = fleet.byId(w.vehicle)?.seats[0];
        if (pid && w.xp) { const t = today(pid); t.xp.farming = (t.xp.farming || 0) + w.xp; addXp(P(pid), 'farming', w.xp, data); }
        if (w.tiles.length) tally(S, 'tiles', w.tiles.length, data);
      }
      // mud: driving off the roads in the wet (looks only; Settings can turn it off)
      const surf = Gar.surfaceAt({ G, farm, wet: wetToday() });
      for (const v of fleet.vehicles) { const b0 = before.get(v.id), m = Math.hypot(v.pos[0] - b0[0], v.pos[2] - b0[1]); if (m > 0) Gar.addMud(v, surf(v.pos[0], v.pos[2]), m, data, S.options?.mud !== false); }
    }
    // seated players ride along: their position is their seat's world point
    for (const v of fleet.vehicles) v.seats.forEach((pid, i) => { if (pid != null && P(pid)) { P(pid).pos = seatWorld(v, i); P(pid).yaw = v.yaw; } });
  }
  function seatWorld(v, i) {
    const sp = vehicleSpec(data, v.kind).seatPoints[i] || [0, 0, 0], c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
    return [v.pos[0] + sp[0] * c + sp[2] * sn, v.pos[1], v.pos[2] - sp[0] * sn + sp[2] * c].map(x => Math.round(x * 1000) / 1000);
  }

  function act(id, held) {
    const p = P(id), r = R(id);
    const tile = targetTile(id);
    const c = contextAt(farm, ...tile, verbCtx(id));
    if (c.verb === 'none' || !c.ok) { r.row = null; r.rowDone = !!held; refuse(id, c.why || 'Nothing here', `refused:${c.verb}`); return; }
    const res = useTile(id, tile, c.verb, c.item || null);
    if (!res.ok) { r.row = null; r.rowDone = !!held; return; }
    r.last = { tile, verb: c.verb };
    if (held) { const n = rowNext(farm, tile, facingOf(p.yaw), c.verb, verbCtx(id)); r.row = n.tile ? { tile: n.tile, verb: c.verb } : null; r.rowDone = !r.row; }
    else r.row = null;
    // the player steps onto the row as it goes (the client predicts the same)
    if (r.row) { const t = tileCentre(farm, tile[0], tile[1]); p.pos = [t[0], G ? G.groundY(t[0], t[2]) : 0, t[2]]; }
  }

  /** storm days: the day's strikes (weather-day lightningPlan, cells of the farm) as the clock passes them */
  function strikes(from) {
    const plan = lightningPlan(yearOf(S.clock.year), dIdx(), S.seed, data);
    for (const s of plan) if (s.minute > from && s.minute <= S.clock.minute) {
      const at = [farm.x0 + (s.cell[0] + 0.5) * s.cellSize, farm.z0 + (s.cell[1] + 0.5) * s.cellSize];
      A.strike(at);
    }
  }

  function hourly() {
    for (const [pid, person] of Object.entries(data.people || {})) {
      if (pid.startsWith('_')) continue;
      const st = (S.people[pid] ||= { mood: 'fine', needs: newNeeds(), gossip: [] });
      const at = pathAt(person, abs(), S.clock.minute, { data, world: townWorld, weather: kindNow(), mood: st.mood });
      const outdoors = at.place && !townWorld.places?.[at.place]?.box;
      st.needs = stepNeeds(st.needs, { activity: at.activity, outdoors, weather: kindNow(), person });
      const m = moodOf(st.needs, person, { weather: kindNow() }); st.mood = m.mood; st.reason = m.reason || null;
    }
  }

  // ------------------------------------------------------------------ talking, gifts
  function talk(id, personId, { item = null, choice = null } = {}) {
    const person = data.people?.[personId];
    if (!person) return { ok: false, why: 'Nobody here', events: [] };
    const p = P(id), rec = friendOf(p, personId), day = abs();
    const st = (S.people[personId] ||= { mood: 'fine', needs: newNeeds(), gossip: [] });
    const at = pathAt(person, day, S.clock.minute, { data, world: townWorld, weather: kindNow(), mood: st.mood });
    if (at.pos && !meetPoints(data.world?.places, at.pos).some(q => Math.hypot(q[0] - p.pos[0], q[1] - p.pos[2]) <= 4)) return { ok: false, why: 'Too far away', events: [] };
    if (at.activity === 'sleep') return { ok: false, why: `${person.short} is asleep`, events: [] };
    const have = { lvl: rec.level, season: S.clock.season, weather: kindNow(), time: timeName(S.clock.minute, S.clock.season, data), mood: st.mood, place: at.place, weekday: weekdayOf(S.clock.day), players: Object.keys(S.players).length };
    const mem = (S.talkMemory[personId] ||= {});
    const vars = { player: { short: p.name.split(' ')[0], name: p.name }, farm: { name: S.name } };
    const t = today(id);
    if (item && choice == null) { const back = A.returnLost(id, personId, item); if (back) return back; }
    if (item && choice == null) {
      const chk = giftCheck(person, rec, item, { data, day, week: Math.floor(day / 7), clock: S.clock });
      return { ok: true, events: [{ type: 'ui', op: 'talk', id: personId, view: { person: personId, mode: 'gift_or_chat', item, choices: [{ id: 0, label: `Give the ${(itemOf(data, item)?.name || item).toLowerCase()}`, ok: chk.ok, why: chk.why }, { id: 1, label: 'Just chat', ok: true }] } }] };
    }
    if (item && choice === 0) {
      const slot = p.bag.find(s => s && s.item === item);
      if (!slot) return { ok: false, why: 'Not in your bag', events: [] };
      const g = giveGift(person, rec, item, slot.q, { data, day, week: Math.floor(day / 7), clock: S.clock, mood: st.mood });
      if (!g.ok) return { ok: false, why: g.why, events: [] };
      take(p.bag, item, 1, slot.q);
      t.people[personId] = (t.people[personId] || 0) + g.points;
      (t.gifts ||= []).push({ id: personId, item, tier: g.tier });
      const line = pickLine(data.lines?.[personId], g.slot, { ...have, item }, mem, { day, seed: S.seed, person: personId, vars });
      remember(mem, line, day);
      ev('gift', `gift:${personId}`, { data: { person: personId, item, tier: g.tier, player: id } });
      addLog(S, { day, minute: S.clock.minute, kind: 'people', key: 'gift', data: { person: personId, item, tier: g.tier }, player: id });
      return { ok: true, events: [{ type: 'ui', op: 'talk', id: personId, view: { person: personId, slot: g.slot, text: line?.text || null, g: line?.g || null, e: line?.e || null, tier: g.tier, hearts: rec.level, known: g.known, canGift: false } }] };
    }
    const r = R(id);
    const view = extra => ({ type: 'ui', op: 'talk', id: personId, view: { person: personId, hearts: rec.level, canGift: giftAllowed(person, rec, day), shop: person.shop || null, ...extra } });
    // an answer to today's chat topic: +6 good / +2 neutral / −2 poor (PLAN §2.17, scored by their sheet)
    if (r.chat?.person === personId && (choice != null || item == null) && (r.chat.answers.some(x => x.score === choice) || Number.isInteger(choice))) {
      const ans = Number.isInteger(choice) ? r.chat.answers[choice] : r.chat.answers.find(x => x.score === choice);
      r.chat = null;
      if (!ans) return { ok: false, why: 'Pick an answer', events: [] };
      const pts = ans.score === 'good' ? 6 : ans.score === 'neutral' ? 2 : -2;
      addPoints(rec, pts, data, { floorAtLevel: true }); t.people[personId] = (t.people[personId] || 0) + pts; rec.chatDay = day;
      return { ok: true, events: [view({ slot: 'chat_reply', text: ans.reply || null, lines: ans.reply ? [{ text: ans.reply, g: ans.g || null, e: ans.e || null }] : [], score: ans.score })] };
    }
    const n = rec.talkedDay === day ? rec.talks : 0;
    const slot = talkSlot(n);
    if (n === 0) {
      const pts = firstTalkPoints(person, rec, data);
      addPoints(rec, pts, data); t.people[personId] = (t.people[personId] || 0) + pts;
    }
    rec.talkedDay = day; rec.talks = n + 1; rec.lastSeen = day;
    const line = pickLine(data.lines?.[personId], slot, have, mem, { day, seed: S.seed, person: personId, vars }) || pickLine(data.lines?.[personId], 'greet', have, mem, { day, seed: S.seed, person: personId, vars });
    remember(mem, line, day);
    const lines = line ? [{ text: line.text, g: line.g || null, e: line.e || null }] : [];
    let choices = [];
    // the first talk of the day also asks one chat topic (one a day), with 2–3 answers
    if (n === 0 && rec.chatDay !== day) {
      const q = pickLine(data.lines?.[personId], 'chat:*', have, mem, { day, seed: S.seed, person: personId, vars });
      if (q?.answers?.length) {
        remember(mem, q, day);
        lines.push({ text: q.text, g: q.g || null, e: q.e || null });
        r.chat = { person: personId, answers: q.answers };
        choices = q.answers.map((x, i) => ({ id: i, text: x.text, score: x.score }));
      }
    }
    return { ok: true, events: [view({ slot, text: line?.text || null, g: line?.g || null, e: line?.e || null, lines, choices })] };
  }

  function giftAllowed(person, rec, day) {
    if (rec.giftDay === day) return false;
    if (person.birthday && person.birthday.season === S.clock.season && person.birthday.day === S.clock.day) return true;
    return !(rec.week.week === Math.floor(day / 7) && rec.week.n >= tune(data, 'friend.giftsPerWeek', 2));
  }

  // ------------------------------------------------------------------ apply (validated use / ui / drive messages)
  function apply(id, msg) {
    const p = P(id);
    if (!p) return { ok: false, why: 'Not on this farm', events: [] };
    const r = R(id);
    if (msg.type === 'use') {
      if (msg.person) return talk(id, msg.person, { item: msg.item || null });
      if (msg.thing) return useThing(id, msg.thing, msg.verb, msg.item || null);
      if (msg.tile) { const res = useTile(id, msg.tile, msg.verb, msg.item || null, { narrow: !!msg.narrow }); return { ok: res.ok, why: res.why, events: [] }; }
      return { ok: false, why: 'Nothing here', events: [] };
    }
    if (msg.type === 'drive') return driveOp(id, msg);
    if (msg.type !== 'ui') return { ok: false, why: 'Not ready yet', events: [] };
    const sctx = shopCtx(id);
    switch (msg.op) {
      case 'open': {
        if (msg.shop) { r.ui = 'shop'; const v = shop.view(sctx, msg.shop, msg.tab || 'buy'); return { ok: true, events: [{ type: 'ui', op: 'shop', id: msg.shop, view: v }] }; }
        if (msg.id === 'tv' || msg.id === 'radio') { r.ui = 'window'; return { ok: true, events: [{ type: 'ui', op: msg.id, id: msg.id, view: msg.id === 'tv' ? tvView(msg.tab || msg.value || 'weather', id) : forecastView('radio') }] }; }
        if (msg.id === 'bin') { r.ui = 'window'; return { ok: true, events: [{ type: 'ui', op: 'bin', id: 'bin', view: binView(id) }] }; }
        r.ui = msg.id === 'map' ? 'map' : 'menu';
        return { ok: true, events: [] };
      }
      case 'close': r.ui = null; if (p.visit) p.visit.undo = []; return { ok: true, events: [] };
      case 'quote': {
        const op = shopOp(msg), q = shop.quote(sctx, op); r.quotes = [...(r.quotes || []).slice(-9), { id: q.id, op }];
        const events = [{ type: 'ui', op: 'quote', id: q.id, quote: q }];
        // a basket (buy lines): the shop view comes back with that basket in it, coins per line (the UI's basket bar + Buy basket)
        if (op.op === 'buy' && op.lines?.length && msg.shop) {
          const v = shop.view(sctx, msg.shop, 'buy');
          v.basket = op.lines.map(l => ({ item: l.item, n: l.n, coins: (v.rows || []).find(x => x.item === l.item)?.price * l.n || 0 }));
          events.push({ type: 'ui', op: 'shop', id: msg.shop, view: v });
        }
        return { ok: q.ok, why: q.why, events };
      }
      case 'sell': if (msg.value === 'load') return sellFromLoad(id, msg);   // a vehicle's load at a buyer's dock (falls through otherwise)
      // falls through
      case 'buy': case 'buyback': {
        // `buy { quote }` buys exactly what that quote said (the basket)
        const quoted = msg.quote && !msg.item && !msg.lines ? r.quotes?.find(x => x.id === msg.quote)?.op : null;
        if (msg.quote && !msg.item && !msg.lines && !quoted) return { ok: false, why: 'That price has changed: look again', events: [] };
        const res = shop.apply(sctx, quoted ? { ...quoted, op: msg.op } : shopOp(msg));
        if (res.ok) {
          const t = today(id);
          if (msg.op === 'sell') { for (const it of res.items) t.shipped.push({ item: it.item, q: it.q, n: -it.n, coins: 0, at: msg.shop }); t.market = (t.market || 0) + res.coins; earn(S, res.coins, data); milestone(S, 'first_sale', data); tally(S, 'shipped', res.items.reduce((a, it) => a - it.n, 0), data); ev('sold', `sold:${msg.shop}`, { data: { coins: res.coins, player: id } }); }
          else ev('bought', `bought:${msg.shop}`, { data: { coins: -res.coins, player: id } });
          // upgrades, animals and buildings bought through the shop: their orders (undone with the deal)
          if (msg.op === 'buy') { const made = []; for (const it of res.items) { const e = itemOf(data, it.item)?.effect; if (e) made.push(...ordered(id, it.item, e, it.n)); } (p.visit.orders ||= []).push(made); }
          else (p.visit.orders ||= []).push([]);
          addLog(S, { day: abs(), minute: S.clock.minute, kind: 'money', key: msg.op, data: { shop: msg.shop, coins: res.coins, items: res.items }, player: id });
        }
        return { ok: res.ok, why: res.why, events: [{ type: 'ui', op: 'result', id: res.id, result: res }, { type: 'ui', op: 'shop', id: msg.shop, view: shop.view(sctx, msg.shop, msg.tab || (msg.op === 'buy' ? 'buy' : msg.op)) }] };
      }
      case 'undo': { const u = shop.undo(sctx); if (u.ok) unorder(p.visit?.orders?.pop() || []); return { ok: u.ok, why: u.why, events: msg.shop ? [{ type: 'ui', op: 'shop', id: msg.shop, view: shop.view(sctx, msg.shop, msg.tab || 'buy') }] : [] }; }
      case 'order': return A.deliverOp(id, msg.id);
      case 'tidy': case 'move': case 'eat': case 'drop': return bagOp(id, msg.op, msg);
      case 'cook': return msg.n > 1 ? A.cookN(id, msg.recipe || msg.id, msg.n) : A.cookOp(id, msg.recipe || msg.id);
      case 'move_animal': return A.moveAnimal(id, msg.id, msg.building);
      case 'sell_animal': return A.sellAnimal(id, msg.id);
      case 'rename': return A.renameAnimal(id, msg.id, msg.name);
      case 'perk': {
        // pick one of the two cards (skill + perk; the level is the offer's), or change one at the library perk desk (value 'change')
        const skill = msg.skill, perkId = msg.perk;
        const lvl = Object.entries(data.skills?.[skill]?.perks || {}).find(([, ids]) => ids.includes(perkId))?.[0];
        if (!lvl) return { ok: false, why: 'Not a choice here', events: [] };
        const res = msg.value === 'change' ? changePerk(S, p, skill, lvl, perkId, data, { season: S.clock.season, year: S.clock.year, libraryOpen: !!S.projects?.library_shelf?.done || S.stateLayer?.open?.includes('library_shelf') }) : pickPerk(p, skill, lvl, perkId, data);
        if (res.ok) addLog(S, { day: abs(), minute: S.clock.minute, kind: 'farm', key: 'perk', data: { skill, perk: perkId }, player: id });
        return { ok: res.ok, why: res.why, events: res.ok ? [{ type: 'ui', op: 'perk', id: skill, view: { offers: perkOffers(p, data), perks: structuredClone(p.perks) } }] : [] };
      }
      case 'track': p.tracked = msg.value ?? msg.id ?? null; return { ok: true, events: [] };
      case 'ship': return ship(id, msg.item, msg.q ?? 0, msg.n ?? 1);
      case 'unship': return unship(id, msg.item, msg.q ?? 0, msg.n ?? 1);
      case 'gift': return talk(id, msg.person, { item: msg.item, choice: 0 });
      case 'talk_pick': {
        if (msg.item && (msg.choice ?? 0) === 0) return talk(id, msg.person, { item: msg.item, choice: 0 });
        if (R(id).chat?.person === msg.person) return talk(id, msg.person, { choice: msg.value ?? msg.choice });
        return talk(id, msg.person, {});                                     // 'Just chat'
      }
      case 'sleep': case 'nap': return sleep(id, msg.op);
      case 'mail_take': {
        if (msg.value === 'read') { const m = S.mail.find(x => x.id === msg.id && (!x.player || x.player === id)); if (m) m.read = true; return { ok: !!m, why: m ? undefined : 'No such letter', events: [] }; }
        const m = takeMail(S, id, msg.id, { data, playerRec: p }); return { ok: m.ok, why: m.why, events: [{ type: 'ui', op: 'mail', id: msg.id, result: m }] }; }
      case 'settings': {
        if (msg.id === 'track') { p.tracked = msg.value ?? null; return { ok: true, events: [] }; }
        if (msg.id === 'raise') return A.raiseYoung(id, msg.value?.building, msg.value?.on);
        // Settings → Controls → Driving: point-and-go (default) or Classic
        if (msg.id === 'driving') { p.driving = msg.value === 'classic' ? 'classic' : 'point'; return { ok: true, events: [] }; }
        if (msg.id === 'bait') { const b = msg.value ? itemOf(data, msg.value) : null; if (msg.value && b?.kind !== 'bait') return { ok: false, why: "That isn't bait", events: [] }; p.bait = msg.value || null; return { ok: true, events: [] }; }
        if (msg.id === 'tv') return { ok: true, events: [{ type: 'ui', op: 'tv', id: 'tv', view: tvView(msg.value || 'weather', id) }] };
        if (msg.id === 'radio') return { ok: true, events: [{ type: 'ui', op: 'radio', id: 'radio', view: { ...forecastView('radio'), on: msg.value !== false && msg.value !== 'off' } }] };
        const v = msg.value && typeof msg.value === 'object' ? msg.value : {};
        if (typeof v.lightning === 'boolean') S.options.lightning = v.lightning;
        if (typeof v.mud === 'boolean') S.options.mud = v.mud;                 // vehicles get muddy after rain (looks only)
        if ('dayMinutes' in v) S.options.dayMinutes = [12, 16, 20].includes(v.dayMinutes) ? v.dayMinutes : null;
        if (typeof v.hotbar === 'number') p.hotbar = Math.max(0, Math.min(p.bag.length - 1, v.hotbar | 0));
        if (typeof v.hidden === 'boolean') r.ui = v.hidden ? 'hidden' : null;
        return { ok: true, events: [] };
      }
      default: return { ok: false, why: 'Not ready yet', events: [] };
    }
  }
  const shopOp = m => ({ op: m.op === 'quote' ? (m.tab === 'sell' ? 'sell' : m.tab === 'buyback' ? 'buyback' : 'buy') : m.op, shop: m.shop, item: m.item, q: m.q, n: m.n, lines: m.lines, id: m.id });

  function useThing(id, thing, verb, item = null) {
    const p = P(id);
    const cr = crateThing(id, thing, verb, item); if (cr) return cr;
    const a = A.useThing(id, thing, verb, item);
    if (a) return a;
    if (thing === 'bin') { R(id).ui = 'window'; return { ok: true, events: [{ type: 'ui', op: 'bin', id: 'bin', view: binView(id) }] }; }
    if (thing === 'bed') return sleep(id, 'sleep');
    if (thing === 'tv' || thing === 'radio') return apply(id, { type: 'ui', op: 'open', id: thing });
    if (thing === 'well' || thing === 'pond') { const res = VERBS.refill(farm, -1, -1, { data, player: p, atWater: true }); return { ok: res.ok, why: res.why, events: [] }; }
    if (thing === 'mailbox') return { ok: true, events: [{ type: 'ui', op: 'mail', id: 'mailbox', view: { letters: S.mail.filter(m => !m.player || m.player === id) } }] };
    return { ok: false, why: 'Nothing here', events: [] };
  }

  // ------------------------------------------------------------------ vehicles: the drive ops, crates, selling a load
  const nearWater = v => {
    const w = farm.layout?.well, x = v.pos[0], z = v.pos[2];
    if (w && Math.hypot(farm.x0 + w[0] + 0.5 - x, farm.z0 + w[1] + 0.5 - z) <= 6) return true;
    const [ci, cj] = tileAt(farm, x, z);
    for (let dj = -5; dj <= 5; dj++) for (let di = -5; di <= 5; di++) { const i = ci + di, j = cj + dj; if (inFarm(farm, i, j) && farm.ground[idx(farm, i, j)] === GROUND.water && Math.hypot(di, dj) <= 5) return true; }
    return false;
  };
  /**
   * The protocol's `drive` ops (PLAN §2.6 context button): enter · exit · seat · hitch · unhitch · implement · lower · raise ·
   * load · sell_load · horn (js/sim/vehicle.js) + grab / drop (the log grapple), empty (the harvester's hopper), fill (the
   * waterer's tank at the pond or well), wash (the hose by the garage), home (Garage → Bring it home: { vehicle }).
   */
  function driveOp(id, msg) {
    const p = P(id), r = R(id), seat = fleet.seatOf(id), v = seat?.vehicle || (msg.vehicle ? fleet.byId(msg.vehicle) : null);
    const fail = why => ({ ok: false, why, events: [] });
    const driver = () => seat && seat.seat === 0;
    switch (msg.op) {
      case 'grab': {
        if (!driver()) return fail('Only the driver can do that');
        const g = Gar.grab(fleet, v, { data, farm, forest: S.forest, trees: G ? G.trees : null, day: abs() });
        if (!g.ok) return fail(g.why);
        if (g.tile) markTiles([g.tile]);
        return { ok: true, events: [], item: g.item, logs: v.implement.logs };
      }
      case 'drop': {
        if (!driver()) return fail('Only the driver can do that');
        const d = Gar.drop(fleet, v, { data, pile: S.logPile, blockAt: blockAt() });
        return d.ok ? { ok: true, events: [], n: d.n, to: d.to } : fail(d.why);
      }
      case 'empty': {
        if (!driver()) return fail('Only the driver can do that');
        const e = Gar.emptyHopper(fleet, v, { data, bin: S.bin, binAt: binAt(), by: id, perks: Object.values(p.perks || {}).flatMap(x => Object.values(x || {})) });
        return e.ok ? { ok: true, events: e.to === 'bin' ? [{ type: 'ui', op: 'bin', id: 'bin', view: binView(id) }] : [], n: e.n, to: e.to } : fail(e.why);
      }
      case 'fill': {
        if (!driver()) return fail('Only the driver can do that');
        const ip = data.implements?.[v.implement?.kind];
        if (!ip?.tank) return fail('No tank to fill');
        const t = refillTank(v, data, nearWater(v), ip.refillSeconds || 3);
        return t.ok ? { ok: true, events: [], tank: t.tank } : fail(t.why);
      }
      case 'wash': {
        const w = v || fleet.vehicles.find(x => Math.hypot(x.pos[0] - p.pos[0], x.pos[2] - p.pos[2]) < 4);
        const h = hoseAt();
        if (!w) return fail('Walk up to a vehicle');
        if (!h || Math.hypot(h[0] - w.pos[0], h[1] - w.pos[2]) > 8) return fail('Park by the hose at the garage');
        w.mud = 0; return { ok: true, events: [] };
      }
      case 'home': {
        const h = Gar.bringHome(fleet, data, farm, msg.vehicle ? fleet.byId(msg.vehicle) : v, { walk: G?.walk(), extended: garageExt() });
        if (!h.ok) return fail(h.why);
        addLog(S, { day: abs(), minute: S.clock.minute, kind: 'farm', key: 'vehicle_home', data: { vehicle: msg.vehicle || v?.id }, player: id });
        return { ok: true, events: [], bay: h.bay };
      }
    }
    const ctx = { pos: p.pos, env: vehicleEnv(id, []), walk: G?.walk() || null, owned: S.implements, shedAt: binAt(), dock: v ? Gar.dockAt(data, data.world?.map, v.pos) : null };
    const res = fleet.op(id, msg, ctx);
    if (!res.ok) return fail(res.why);
    const events = [];
    if (msg.op === 'enter') { r.row = null; p.pos = seatWorld(fleet.byId(res.vehicle), res.seat); p.yaw = fleet.byId(res.vehicle).yaw; }
    if (msg.op === 'exit') { p.pos = res.at.map(x => Math.round(x * 1000) / 1000); }
    if (msg.op === 'seat') p.pos = seatWorld(v, res.seat);
    if (msg.op === 'horn') events.push(ev('sound', 'horn:' + res.horn, { data: { sound: res.sound, vehicle: res.horn, player: id } }));
    if (msg.op === 'sell_load') {
      r.loadSale = { shop: res.shop, holders: res.holders };
      const view = shop.view(loadCtx(id, res.holders), res.shop, 'sell');
      return { ok: true, events: [{ type: 'ui', op: 'shop', id: res.shop, view: { ...view, load: res.load } }] };
    }
    return { ...res, events };
  }
  /** a shop ctx whose "bag" is what is aboard (selling from a load: the Sell tab lists the load first) */
  function loadCtx(id, holders) {
    const bag = newBag(data, 60);
    for (const l of Cr.loadOf(fleet.crates, holders)) add(bag, data, l.item, l.q, l.n);
    return { ...shopCtx(id), player: { ...P(id), bag } };
  }
  function sellFromLoad(id, msg) {
    const r = R(id), sale = r.loadSale;
    if (!sale || sale.shop !== msg.shop) return { ok: false, why: "Park at a buyer's dock first", events: [] };
    const st = fleet.seatOf(id), v = st?.vehicle || fleet.byId(sale.holders[0]);
    if (!v || Gar.dockAt(data, data.world?.map, v.pos) !== sale.shop) return { ok: false, why: "Park at a buyer's dock first", events: [] };
    const ctx = loadCtx(id, sale.holders), p = P(id), visit = p.visit, soldN = visit?.sold?.length ?? 0;
    const res = shop.apply(ctx, shopOp(msg));
    if (res.ok) {
      for (const it of res.items) Cr.takeFromLoad(fleet.crates, sale.holders, it.item, it.q, -it.n);
      // a load sale is not bought back into the bag: no Undo / Buy back entry for it
      if (ctx.player.visit === visit && visit) { visit.undo.pop(); visit.sold.splice(soldN); }
      const t = today(id);
      for (const it of res.items) t.shipped.push({ item: it.item, q: it.q, n: -it.n, coins: 0, at: msg.shop });
      t.market = (t.market || 0) + res.coins; earn(S, res.coins, data); milestone(S, 'first_sale', data); tally(S, 'shipped', res.items.reduce((a, it) => a - it.n, 0), data);
      ev('sold', 'load:' + msg.shop, { data: { coins: res.coins, player: id, load: true } });
      addLog(S, { day: abs(), minute: S.clock.minute, kind: 'money', key: 'sell_load', data: { shop: msg.shop, coins: res.coins, items: res.items }, player: id });
    }
    const view = shop.view(loadCtx(id, sale.holders), msg.shop, 'sell');
    return { ok: res.ok, why: res.why, events: [{ type: 'ui', op: 'result', id: res.id, result: { ...res, undo: false } }, { type: 'ui', op: 'shop', id: msg.shop, view: { ...view, load: Cr.loadOf(fleet.crates, sale.holders) } }] };
  }
  /**
   * Crates (PLAN §2.6): use { thing: 'packing', verb: 'load', item, q? } packs that item from the bag into crates beside the
   * shipping bin; { thing: 'crate:<id>', verb: 'pick_up' } takes one into your arms (walk 70 %); { thing: 'crate', verb:
   * 'unload' } puts it down in front of you; { thing: 'vehicle:<id>', verb: 'load' | 'unload' } puts the crate in your arms
   * on its bed / takes the last one off. Driving up to the bin and pressing Load (drive load) loads every crate there.
   */
  function crateThing(id, thing, verb, item) {
    const p = P(id), [kind, key] = String(thing).split(':');
    const fail = why => ({ ok: false, why, events: [] });
    if (kind === 'packing' && (verb === 'load' || verb === 'auto')) {
      const b = binAt(); if (!b || Math.hypot(b[0] - p.pos[0], b[1] - p.pos[2]) > 6) return fail('Pack crates by the shipping bin');
      const made = Cr.pack(fleet.crates, p.bag, data, { item, at: [b[0] + 1.5, 0, b[1] + 1.5], perks: Object.values(p.perks || {}).flatMap(x => Object.values(x || {})) });
      return made.ok ? { ok: true, events: [], crates: made.crates } : fail(made.why || 'Nothing to pack');
    }
    if (kind === 'crate' && key && (verb === 'pick_up' || verb === 'auto')) {
      const c = fleet.crates.list.find(x => x.id === key);
      if (!c?.at) return fail('No crate here');
      if (Math.hypot(c.at[0] - p.pos[0], c.at[2] - p.pos[2]) > 2.2) return fail('Too far away');
      const r = Cr.pickUp(fleet.crates, key, id); return r.ok ? { ok: true, events: [] } : fail(r.why);
    }
    if (kind === 'crate' && verb === 'unload') {
      const f = [Math.sin(p.yaw), Math.cos(p.yaw)];
      const r = Cr.putDown(fleet.crates, id, [p.pos[0] + f[0] * 0.8, p.pos[1], p.pos[2] + f[1] * 0.8]); return r.ok ? { ok: true, events: [] } : fail(r.why);
    }
    if (kind === 'vehicle' && key) {
      const v = fleet.byId(key) || fleet.trailers[key]; if (!v) return fail('No vehicle here');
      if (Math.hypot(v.pos[0] - p.pos[0], v.pos[2] - p.pos[2]) > 5) return fail('Walk up to it');
      if (verb === 'load') { const h = Cr.held(fleet.crates, id); if (!h) return fail('Carry a crate over'); const r = Cr.load(fleet.crates, h.id, v, data); return r.ok ? { ok: true, events: [] } : fail(r.why); }
      if (verb === 'unload') { const r = Cr.unload(fleet.crates, v, null, [p.pos[0], p.pos[1], p.pos[2]]); return r.ok ? { ok: true, events: [] } : fail(r.why); }
    }
    return null;
  }

  /** The bin window: what is in the bin (paid overnight) and, for the bag side, what each stack would fetch there. */
  function binView(id) {
    const ctx = { data, prices: S.prices, sellMul: it => (id ? A.sellMul(id, it) : 1) };
    const binned = S.bin.map(s => ({ ...s, coins: saleValue(ctx, s.item, s.q, s.n, { buyer: 'bin' }).coins }));
    const rows = [], seen = new Set();
    for (const s of (id ? P(id).bag : [])) {
      if (!s || !((itemOf(data, s.item)?.base || 0) > 0) || itemOf(data, s.item)?.kind === 'seed') continue;
      const k = s.item + ':' + s.q; if (seen.has(k)) continue; seen.add(k);
      const n = count(P(id).bag, s.item, s.q);
      rows.push({ item: s.item, q: s.q, n, price: unitPrice(ctx, s.item, s.q, { buyer: 'bin' }), allCoins: saleValue(ctx, s.item, s.q, n, { buyer: 'bin' }).coins });
    }
    return { items: binned, binned, total: binned.reduce((a, x) => a + x.coins, 0), rows };
  }
  function ship(id, item, q, n) {
    const p = P(id), it = itemOf(data, item);
    if (!it || !(it.base > 0)) return { ok: false, why: "That can't be sold", events: [] };
    if (count(p.bag, item, q) < n || n < 1) return { ok: false, why: `You have ${count(p.bag, item, q)}`, events: [] };
    take(p.bag, item, n, q);
    const s = S.bin.find(x => x.item === item && x.q === q && x.by === id);
    if (s) s.n += n; else S.bin.push({ item, q, n, by: id });
    return { ok: true, events: [{ type: 'ui', op: 'bin', id: 'bin', view: binView(id) }] };
  }
  function unship(id, item, q, n) {
    const p = P(id), s = S.bin.find(x => x.item === item && x.q === q && x.by === id);
    if (!s || s.n < n) return { ok: false, why: 'Not in the bin', events: [] };
    if (room(p.bag, data, item, q) < n) return { ok: false, why: 'Bag is full', events: [] };
    s.n -= n; add(p.bag, data, item, q, n);
    if (!s.n) S.bin.splice(S.bin.indexOf(s), 1);
    return { ok: true, events: [{ type: 'ui', op: 'bin', id: 'bin', view: binView(id) }] };
  }

  /** Evening TV: channels weather · market · cooking (Wednesday's show) · news. */
  const TV_CHANNELS = ['weather', 'market', 'cooking', 'news'];
  function tvView(channel = 'weather', viewer = null) {
    const ch = TV_CHANNELS.includes(channel) ? channel : 'weather';
    const base = { channel: ch, channels: TV_CHANNELS.slice(), presenter: { weather: 'otto', market: 'anjali', cooking: 'june', news: 'anjali' }[ch] };
    if (ch === 'weather') {
      const f = forecastView('tv');
      return { ...base, ...f, lines: f.lines.map(l => ({ text: l.text })), outlook: farmOutlook(yearOf, S.clock.year, dIdx(), 3).map(({ season, day, kind, sure }) => ({ season, day, kind, sure })) };
    }
    const word = it => itemOf(data, it)?.name || it;
    if (ch === 'market') {
      const ids = Object.keys(S.prices.history || {}).filter(it => itemOf(data, it)?.kind === 'crop' && S.prices.history[it].length >= 2);
      const move = it => { const h = S.prices.history[it]; return h[h.length - 1] - h[h.length - 2]; };
      ids.sort((a, b) => move(b) - move(a) || (a < b ? -1 : 1));
      const up = ids.slice(0, 3).filter(it => move(it) > 0), down = ids.slice(-2).filter(it => move(it) < 0);
      const deals = shop.dealsToday(shopCtx(Object.keys(S.players)[0]), 'feed_seed');
      const lines = [
        ...up.map(it => ({ text: `${word(it)} is up at the bin: ${unitPrice({ data, prices: S.prices }, it, 0, { buyer: 'bin' })} a piece.` })),
        ...down.map(it => ({ text: `${word(it)} is down today.` })),
        ...deals.map(d => ({ text: `At the Feed & Seed: ${word(d.item)} ${Math.round(d.off * 100)} % off.` })),
      ];
      return { ...base, lines: lines.length ? lines : [{ text: 'Prices are steady across the valley today.' }], deals };
    }
    if (ch === 'cooking') {
      const wed = weekdayOf(S.clock.day) === 'wed';
      const rid = tvRecipe(data, Math.floor(abs() / 7) + 1), pick = rid ? [rid, data.recipes[rid]] : null;
      if (wed && pick && viewer) A.watchCooking(viewer);                // watching it on a Wednesday teaches the dish
      return { ...base, lines: wed && pick ? [{ text: `Tonight on the cooking show: ${pick[1].name}.` }] : [{ text: 'The cooking show is on Wednesday evenings.' }], recipe: wed && pick ? pick[0] : null };
    }
    const intro = (S.intros.today || [])[0];
    return { ...base, lines: [{ text: intro && data.intros?.[intro]?.text ? data.intros[intro].text : 'A quiet day in Larkfield.' }] };
  }

  /** The backpack's ops: tidy (merge + sort), move (to a hotbar slot / a chest / back), eat, drop. */
  function bagOp(id, op, msg) {
    const p = P(id), bag = p.bag;
    const done = () => ({ ok: true, events: [] }), no = why => ({ ok: false, why, events: [] });
    if (op === 'tidy') {
      const all = bag.filter(Boolean).map(s => ({ ...s }));
      const order = ['seed', 'crop', 'forage', 'fish', 'dish', 'staple', 'fertiliser', 'product', 'wood', 'placeable', 'bait', 'gift', 'junk'];
      const kindIx = s => { const k = order.indexOf(itemOf(data, s.item)?.kind); return k < 0 ? 99 : k; };
      all.sort((a, b) => kindIx(a) - kindIx(b) || (a.item < b.item ? -1 : a.item > b.item ? 1 : 0) || a.q - b.q);
      bag.fill(null);
      for (const s of all) add(bag, data, s.item, s.q, s.n);
      return done();
    }
    if (op === 'eat') return A.eatOp(id, msg.item, msg.q ?? null);
    if (op === 'drop') {
      const got = take(bag, msg.item, Math.max(1, msg.n ?? 1), msg.q ?? null);
      return got.length ? done() : no('Not in your bag');
    }
    // move: id = a bag slot (or 'chest:n'), value = a hotbar slot number | 'chest' | 'chest_all' | 'bag'
    const chest = () => { const c = farm.placed.chests[0]; if (!c) return null; S.chests ||= {}; return (S.chests[`${c.i},${c.j}`] ||= newBag(data, itemOf(data, 'chest')?.slots || 36)); };
    if (typeof msg.value === 'number') {
      const a = +msg.id, b = msg.value | 0;
      if (!(a >= 0 && a < bag.length && b >= 0 && b < bag.length)) return no('No such slot');
      [bag[a], bag[b]] = [bag[b], bag[a]];
      return done();
    }
    if (msg.value === 'chest' || msg.value === 'chest_all') {
      const c = chest(); if (!c) return no('Place a chest first');
      const slots = msg.value === 'chest' ? [+msg.id] : bag.map((s, i) => (s && s.item === msg.item ? i : -1)).filter(i => i >= 0);
      for (const i of slots) {
        const s = bag[i]; if (!s) continue;
        const left = add(c, data, s.item, s.q, s.n);
        if (left) { s.n = left; return no('The chest is full'); }
        bag[i] = null;
      }
      return done();
    }
    if (msg.value === 'bag' && String(msg.id).startsWith('chest:')) {
      const c = chest(), k = +String(msg.id).slice(6), s = c?.[k];
      if (!s) return no('Nothing there');
      if (room(bag, data, s.item, s.q) < s.n) return no('Bag is full');
      add(bag, data, s.item, s.q, s.n); c[k] = null;
      return done();
    }
    return no('Nothing to move');
  }

  function forecastView(from) {
    const rows = farmOutlook(yearOf, S.clock.year, dIdx(), 3);
    return { show: from, lines: forecastLines(rows, data, { from }), sorry: from === 'radio' ? sorryLine(yearOf(S.clock.year), dIdx(), data) : null, today: kindNow() };
  }

  function sleep(id, op) {
    const p = P(id), r = R(id), rule = bedRule(S.clock.minute, data);
    if (op === 'nap' || !rule.canSleep) {
      if (S.clock.minute >= rule.napUntil) return { ok: false, why: 'Too late for a nap', events: [] };
      napEnergy(p, data);
      if (Object.keys(S.players).length === 1) S.clock = { ...S.clock, minute: rule.napUntil };
      return { ok: true, events: [] };
    }
    r.asleep = true; r.bedMinute = S.clock.minute; r.ui = null;
    return { ok: true, events: [] };
  }

  function dayOver() {
    if (rt.passOut) return true;
    const here = Object.keys(S.players).filter(k => R(k).here);
    return here.length > 0 && here.every(k => R(k).asleep);
  }

  // ------------------------------------------------------------------ the night (§2.1 order)
  function endDay() {
    const date = { year: S.clock.year, season: S.clock.season, day: S.clock.day };
    const day = abs(), next = nextDay(S.clock, data), rng = forkRng(daySeed(S.seed, date.year, date.season, date.day), 'night');
    const rec = todayRec(), events = [];
    const ids = Object.keys(S.players);
    const summaries = {};
    const purseBefore = S.purse;
    const nightCtx = { save: S, farm, data, rng, date, day, next, events, summaries };
    let ship = { lines: [], total: 0 }, grow = { ripeTomorrow: {} }, levelChange = null, xpUps = {}, peopleDelta = {};
    runOvernight(nightCtx, {
      lock() {
        for (const id of ids) { R(id).row = null; R(id).ui = null; const c = Cr.held(fleet.crates, id); if (c) Cr.putDown(fleet.crates, id, P(id).pos); }
        nightCtx.vehicles = Gar.overnightVehicles(fleet, { data, farm, G, walk: G?.walk() || null, wet: ['rain', 'storm', 'snow'].includes(rec?.kind), mudOn: S.options?.mud !== false, extended: garageExt() });
        unwedgeParked();
        for (const n of nightCtx.vehicles) addLog(S, { day, minute: DAY_END, kind: 'farm', key: n.what === 'home' ? 'vehicle_home' : 'vehicle_verge', data: { vehicle: n.vehicle, kind: n.kind } });
      },
      ship() {
        ship = shipBin({ data, prices: S.prices, sellMulFor: (by, it) => (by ? A.sellMul(by, it) : 1) }, S.bin);
        S.bin = [];
        if (ship.total) {
          S.purse += ship.total; earn(S, ship.total, data); milestone(S, 'first_sale', data); tally(S, 'shipped', ship.lines.reduce((a, l) => a + l.n, 0), data);
          const byWho = {}; for (const l of ship.lines) byWho[l.by || ''] = (byWho[l.by || ''] || 0) + l.coins;
          for (const [who, coins] of Object.entries(byWho)) if (coins) book(S, { day, player: who || null, coins, op: 'bin' });
          addLog(S, { day, minute: 1500, kind: 'money', key: 'bin', data: { coins: ship.total } });
          events.push({ type: 'ev', kind: 'sold', key: 'sold:bin', data: { coins: ship.total } });
        }
      },
      trees() { A.night.trees(nightCtx); },
      animals() { const r = A.night.animals(nightCtx); nightCtx.animals = r; for (const b of r.built) clearBuildingPlot(b.kind); },
      woodpile() { A.night.woodpile(nightCtx); },
      orders() { A.night.orders(nightCtx); },
      crops() { const fp = A.farmPerks(); grow = growNight(farm, { swift: fp.includes('swift_growth'), giantMul: fp.includes('giant_grower') ? 3 : 1, data, season: date.season, nextSeason: next.season, weatherKind: rec?.kind || 'clear', rng: forkRng(daySeed(S.seed, date.year, date.season, date.day), 'crops') }); },
      soil() { soilNight(farm, { data, season: date.season, weatherKind: rec?.kind || 'clear' }); },
      weather() { /* tomorrow becomes today: the year is cached; a project may raise the forecast bonus */ const b = forecastBonus(S.stateLayer.open, data); if (b !== S.weather.forecastBonus) S.weather.forecastBonus = b; },
      prices() { stepPrices(S.prices, data, { rng: forkRng(daySeed(S.seed, date.year, date.season, date.day), 'prices'), season: next.season, newWeek: weekdayOf(next.day) === 'mon', day: day + 1 }); },
      skills() {
        for (const id of ids) {
          const t = today(id), p = P(id);
          xpUps[id] = Object.entries(t.xp).map(([skill, xp]) => { const lv = p.skills[skill]?.level ?? 1, from = skillLevel(Math.max(0, (p.skills[skill]?.xp ?? 0) - xp), data).level; return { skill, xp, level: lv, from, to: lv }; });
          // friendship: a day without a talk (above level 4) slowly cools, never below the level's start
          for (const [pid, f] of Object.entries(p.friends || {})) { if (f.talkedDay !== day) decay(f, day, data); peopleDelta[id] ||= {}; }
        }
        for (const id of ids) {
          const p = P(id);
          tally(S, 'skill_level', Math.max(1, ...Object.values(p.skills || {}).map(s => s.level || 1)), data, { set: true });
          tally(S, 'friend_level', Math.max(0, ...Object.values(p.friends || {}).map(f => f.level || 0)), data, { set: true });
          tally(S, 'met', Object.values(p.friends || {}).filter(f => f.talkedDay >= 0).length, data, { set: true });
        }
        levelChange = settle(S, day + 1, data);
        if (levelChange.to > levelChange.from) events.push({ type: 'ev', kind: 'farm_level', key: `farm_level:${levelChange.to}`, data: { level: levelChange.to } });
      },
      mail() {
        S.clock = { ...next };                                           // tomorrow's intro reads tomorrow's date
        const harvested = ids.some(id => today(id).harvested > 0) || Object.keys(farm.firsts).length > 0;
        const intros = pickToday(S, data, { absDay: day + 1, farmLevel: S.farmLevel.level, harvested }).map(i => ({ id: i, ...data.intros[i] }));
        for (const it of intros) {
          for (const g of it.gives || []) post(S, { id: `gift_${it.id}`, from: it.through?.person || 'council', day: day + 1, attach: [{ item: g.item, n: g.n }] }, data);
          if (it.tools) for (const id of ids) for (const [tool, tier] of Object.entries(it.tools)) P(id).tools[tool] ||= tier;
          if (it.recipes) for (const id of ids) for (const rcp of it.recipes) if (!P(id).recipes.includes(rcp)) P(id).recipes.push(rcp);
          events.push({ type: 'ev', kind: 'intro', key: `intro:${it.id}`, data: { id: it.id, through: it.through, page: it.page } });
        }
        fleetGifts();
        const recap = weekdayOf(date.day) === 'sun' ? { coins: S.ledger.filter(l => l.day > day - 7 && l.coins > 0).reduce((a, l) => a + l.coins, 0), firsts: Object.keys(farm.firsts) } : null;
        for (const m of [...overnightMail(S, data, { absDay: day, weekday: weekdayOf(date.day), intros, recap }), ...hookMail(S, data, { absDay: day, players: S.players })]) events.push({ type: 'ev', kind: 'mail', key: `mail:${m.key}`, data: { id: m.id, from: m.from } });
      },
      save() { Object.assign(S, fleet.export()); S.savedAt = now; },
      summary() {
        // 'Tomorrow' on the sheet is the day you wake into: the forecast for it as the TV gave it last night (the day before's outlook)
        const di = dayOfYear(next, data), outl = di > 0 ? farmOutlook(yearOf, next.year, di - 1, 3) : farmOutlook(yearOf, next.year - 1, 4 * daysPerSeason(data) - 1, 3);
        for (const id of ids) {
          const t = today(id), p = P(id);
          const shipped = ship.lines.filter(l => l.by === id || (!l.by && id === ids[0])).map(({ item, q, n, coins }) => ({ item, q, n, coins }));
          const people = Object.entries(t.people).map(([pid, delta]) => ({ id: pid, hearts: p.friends[pid]?.level ?? 0, delta: Math.round(delta), note: null }));
          const birthdays = Object.values(data.people || {}).filter(x => x?.birthday?.season === next.season && x.birthday.day === next.day).map(x => x.id);
          summaries[id] = {
            date, shipped, shippedTotal: shipped.reduce((a, l) => a + l.coins, 0), market: t.market || 0, skills: xpUps[id] || [], people,
            tomorrow: { weather: outl[0] ? { season: outl[0].season, day: outl[0].day, kind: outl[0].kind, sure: outl[0].sure } : null, ripen: Object.entries(grow.ripeTomorrow || {}).map(([crop, n]) => ({ crop, n })), birthdays, events: (S.intros.today || []).map(id => ({ id, text: data.intros?.[id]?.title || id })) },
            animals: nightCtx.animals ? { built: nightCtx.animals.built.map(b => b.kind), arrived: nightCtx.animals.arrived.map(x => x.kind), born: nightCtx.animals.born.map(x => x.kind), ready: nightCtx.animals.ready } : null,
            perks: perkOffers(p, data), milestones: (S.farmLevel.recent || []).map(m => ({ ...m })), purse: { before: t.before ?? purseBefore, after: S.purse }, farmPoints: S.farmLevel.points, farmLevel: levelChange && levelChange.to > levelChange.from ? levelChange : null, notes: t.notes.slice(),
          };
        }
      },
      morning() {
        S.farmLevel.recent = [];
        const wake = rt.passOut ? passOutWake(data) : null;
        // vehicles: the overnight rule's journal lines, and what Pike's delivered
        const name = k => (data.vehicles?.[k]?.name || data.implements?.[k]?.name || k).toLowerCase();
        for (const n of nightCtx.vehicles || []) {
          const text = n.what === 'home' ? `Your ${name(n.kind)} was left out: a neighbour brought it home.` : `Your ${name(n.kind)} was moved off the road to the verge.`;
          for (const id of ids) summaries[id]?.notes.push({ key: 'vehicle_' + n.what, text, data: { vehicle: n.vehicle, kind: n.kind } });
          events.push({ type: 'ev', kind: 'vehicle_home', key: `vehicle_${n.what}:${n.vehicle}`, text, data: { vehicle: n.vehicle, kind: n.kind, what: n.what } });
        }
        for (const d of deliverVehicles()) {
          const text = d.what === 'fixed' ? `Calvin fixed your ${name(d.kind)}: it is in the garage.` : d.what === 'built' ? 'The garage has two more bays.' : `Your ${name(d.kind)} is in the garage.`;
          summaries[d.player]?.notes.push({ key: 'vehicle_' + d.what, text, data: { kind: d.kind } });
          events.push({ type: 'ev', kind: 'vehicle_home', key: `vehicle_${d.what}:${d.kind}`, text, data: { kind: d.kind, what: d.what, player: d.player } });
        }
        for (const o of A.deliverTools()) summaries[o.player]?.notes.push({ key: 'tool_ready', text: `Your ${(itemOf(data, o.item)?.name || o.tool).toLowerCase()} is ready.`, data: { tool: o.tool, tier: o.tier } });
        for (const id of ids) {
          const p = P(id), r = R(id);
          if (rt.passOut && !r.asleep) {
            p.energy = passOutEnergy(p, data);
            summaries[id].notes.push({ key: 'passed_out', text: 'Found you snoozing by the fence — walked you home.' });
            addLog(S, { day, minute: DAY_END, kind: 'farm', key: 'passed_out', player: id });
            events.push({ type: 'ev', kind: 'passed_out', key: 'passed_out', toast: true, text: 'You passed out. A neighbour walked you home.', data: { player: id } });
          } else p.energy = sleepRefill(p, r.bedMinute ?? DAY_START + 900, data);
          p.buff = null; p.warm = null; p.max = maxEnergy(p, data); A.morning(id); p.tired = p.energy <= 0;
          p.pos = spawnPos(); p.yaw = spawnYaw(); p.can.water = p.can.holds;
          r.asleep = false; r.bedMinute = null; r.row = null;
          S.today[id] = { shipped: [], xp: {}, people: {}, notes: [], before: S.purse, harvested: 0 };
        }
        S.clock = { ...next, minute: wake ? wake.minute : dayStartMinute(data) };
        if (next.season !== date.season) seasonStart(farm, { data, season: next.season, rng: forkRng(daySeed(S.seed, next.year, next.season, next.day), 'volunteers') });
        const w = waters(dayRecord(yearOf(next.year), dayOfYear(next, data)), data);
        morningWater(farm, w, data);
        sprinklers();
        rt.passOut = false;
        for (let k = 0; k < farm.ground.length; k++) if (farm.ground[k] !== GROUND.grass || farm.crop[k]) rt.dirty.add(k);
      },
    });
    S.farm = encodeFarm(farm);
    for (const e of events) rt.pending.push(e);
    return { summaries, events };
  }

  /** 06:00: every placed sprinkler waters its pattern (not on snow days). */
  function sprinklers() {
    const P4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const ring = n => { const o = []; for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) if (di || dj) o.push([di, dj]); return o; };
    const pattern = { sprinkler: P4, ring_sprinkler: ring(1), big_sprinkler: ring(2), drip_line: Array.from({ length: 10 }, (_, k) => [k + 1, 0]) };
    if (todayRec()?.kind === 'snow') return;
    for (const s of farm.placed.sprinklers) for (const [di, dj] of pattern[s.kind] || P4) {
      const i = s.i + di, j = s.j + dj; if (!inFarm(farm, i, j)) continue;
      const k = idx(farm, i, j); if (farm.ground[k] === GROUND.tilled) farm.watered[k] |= 1;
    }
  }

  function exportSave() { S.farm = encodeFarm(farm); Object.assign(S, fleet.export()); S.savedAt = now; S.playedAt = now; return structuredClone(S); }
  function events() { const e = rt.pending; rt.pending = []; return e; }

  /**
   * Testers' hooks (the solo Worker's `__dev`, never the co-op server; tests/ui/player-path.mjs; README "Dev hooks"):
   *   { op: 'weather', kind, when: 'today' | 'tomorrow' }   force a day's weather (not saved: gone after a reload)
   *   { op: 'minute', minute }                              set the clock (e.g. to the evening, so the bed takes you)
   *   { op: 'people' }                                      where everyone is now [{ id, pos, activity }]
   *   { op: 'route', from, to }                             walking waypoints round walls / fences / trees (ground.js walkRoute)
   * Round 3 (they change the farm like play does; nothing extra is saved for them):
   *   { op: 'vehicle', kind, at?: [x, z], yaw?, bay? }      a vehicle the farm owns: in a free garage bay (bay: true or no
   *                                                         at), else parked at at (beside the farmer when at is 'me')
   *   { op: 'trailer', kind: 'trailer' }                    a trailer parked straight behind the farmer's nearest vehicle
   *   { op: 'implement', kind }                             an attachment owned (fit it from the tractor seat)
   *   { op: 'look', site, look: 'before'|'scaffold'|'after' }  a town project's look (state layer, walk blockers, snapshot)
   *   { op: 'vehicles' }                                    every vehicle and trailer: [{ id, kind, pos, yaw, seats, broken }]
   *   { op: 'giant', i, j, crop }                           a ripe giant crop on the 3 × 3 tiles from farm tile [i, j]
   */
  function dev(m = {}) {
    if (m.op === 'weather') {
      const c = m.when === 'tomorrow' ? nextDay(S.clock, data) : S.clock, d = dayOfYear(c, data);
      if (!rt.devWeather.has(c.year)) rt.devWeather.set(c.year, new Map());
      rt.devWeather.get(c.year).set(d, m.kind); years.clear();
      return { ok: true, kind: dayRecord(yearOf(c.year), d)?.kind };
    }
    if (m.op === 'route') return { ok: !!G, pts: G ? G.walkRoute(m.from, m.to) : [m.from, m.to] };
    // past midnight is 1440+ (you pass out at 26:00)
    if (m.op === 'minute') { S.clock = { ...S.clock, minute: Math.max(0, Math.min(1559, m.minute | 0)) }; return { ok: true, minute: S.clock.minute }; }
    if (m.op === 'people') return { ok: true, people: peopleNear(S.players[Object.keys(S.players)[0]]?.pos || [0, 0, 0], Infinity).map(p => ({ id: p.id, pos: p.pos, activity: p.activity, meet: meetPoints(data.world?.places, p.pos).at(-1) })) };
    if (m.op === 'vehicle') {
      if (!vehicleSpec(data, m.kind)) return { ok: false, why: 'no such vehicle' };
      const v = fleet.add(m.kind, { at: [farm.x0 - 500, 0, farm.z0 - 500] });
      const p = P(Object.keys(S.players)[0]);
      if (m.at && !m.bay) {
        const at = m.at === 'me' && p ? [p.pos[0] + Math.sin(p.yaw) * 4, p.pos[2] + Math.cos(p.yaw) * 4] : m.at;
        Gar.parkAt(fleet, data, v, { at, yaw: m.yaw ?? 0 }, G?.walk());
      } else if (!Gar.bringHome(fleet, data, farm, v, { walk: G?.walk(), extended: garageExt() }).ok) Gar.parkAt(fleet, data, v, bays()[0], G?.walk());
      return { ok: true, id: v.id, pos: v.pos.slice(), yaw: v.yaw };
    }
    if (m.op === 'trailer') {
      if (data.implements?.[m.kind || 'trailer']?.kind !== 'trailer') return { ok: false, why: 'no such trailer' };
      const p = P(Object.keys(S.players)[0]);
      const v = p ? fleet.vehicles.filter(x => vehicleSpec(data, x.kind)?.hitch).sort((a, b) => Math.hypot(a.pos[0] - p.pos[0], a.pos[2] - p.pos[2]) - Math.hypot(b.pos[0] - p.pos[0], b.pos[2] - p.pos[2]))[0] : null;
      if (!v) { const id = giveImplement(m.kind || 'trailer'); return { ok: true, id }; }
      const sp = vehicleSpec(data, v.kind), ts = data.implements[m.kind || 'trailer'], f = [Math.sin(v.yaw), Math.cos(v.yaw)];
      const h = [v.pos[0] + f[0] * sp.hitch[2], v.pos[2] + f[1] * sp.hitch[2]], d = (ts.tongue || 2.6) + 0.4;
      const tr = fleet.addTrailer(m.kind || 'trailer', { at: [h[0] - f[0] * d, v.pos[1], h[1] - f[1] * d], yaw: v.yaw });
      return { ok: true, id: tr.id, behind: v.id };
    }
    if (m.op === 'implement') { if (!data.implements?.[m.kind]) return { ok: false, why: 'no such attachment' }; return { ok: true, id: giveImplement(m.kind) }; }
    if (m.op === 'look') {
      if (!G?.state?.sites?.[m.site] || !['before', 'scaffold', 'after'].includes(m.look)) return { ok: false, why: 'no such site or look' };
      S.stateLayer ||= { open: [], looks: {} };
      S.stateLayer.looks = { ...S.stateLayer.looks, [m.site]: m.look };
      if (m.look === 'after' && !S.stateLayer.open.includes(m.site)) S.stateLayer.open = [...S.stateLayer.open, m.site].sort();
      G.state.setLook(m.site, m.look);
      return { ok: true, site: m.site, look: G.state.lookOf(m.site) };
    }
    if (m.op === 'vehicles') return { ok: true, vehicles: fleet.vehicles.map(v => ({ id: v.id, kind: v.kind, pos: v.pos.slice(), yaw: v.yaw, seats: v.seats.slice(), trailer: v.trailer || null, ...(v.broken ? { broken: true } : {}) })), trailers: Object.values(fleet.trailers).map(x => ({ id: x.id, kind: x.kind, pos: x.pos.slice(), yaw: x.yaw, hitchedTo: x.hitchedTo || null })) };
    if (m.op === 'giant') {
      const c = data.crops?.[m.crop]; if (!c?.giant) return { ok: false, why: 'that crop has no giant' };
      const ci = farm.cropIds.indexOf(m.crop); if (ci < 0) return { ok: false, why: 'no such crop' };
      const tiles = [];
      for (let dj = 0; dj < 3; dj++) for (let di = 0; di < 3; di++) {
        const i = m.i + di, j = m.j + dj; if (!inFarm(farm, i, j)) return { ok: false, why: 'off the farm' };
        const k = idx(farm, i, j);
        farm.debris[k] = 0; farm.ground[k] = GROUND.tilled; farm.crop[k] = ci + 1; farm.growth[k] = c.days; farm.state[k] = STATE.giant; farm.care[k] = c.days; farm.nights[k] = c.days; tiles.push([i, j]);
      }
      farm.giants = farm.giants.filter(g => Math.abs(g.i - m.i) >= 3 || Math.abs(g.j - m.j) >= 3);
      farm.giants.push({ i: m.i, j: m.j, crop: m.crop });
      markTiles(tiles);
      return { ok: true, giants: farm.giants.length };
    }
    return { ok: false, why: 'unknown dev op' };
  }

  return { dev, step, apply, snapshot, tiles, farmTiles, endDay, dayOver, export: exportSave, events, join, leave, welcome, moveTo, ground: G, fleet, giveVehicle, giveImplement,
    ack: id => R(id).ack, get tick() { return rt.tick; }, get time() { return rt.t; }, get farm() { return farm; }, get save() { return S; }, yearOf };
}
