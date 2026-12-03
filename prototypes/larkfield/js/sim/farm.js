// Larkfield — the farm grid and its tile verbs (PLAN §2.3). PURE. 1 m tiles; tile (i, j) covers
// [x0 + i, x0 + i + 1) × [z0 + j, z0 + j + 1). State is typed arrays W × H (crops.js says what a crop does over time).
// Hand tools, the tractor and helpers all call the SAME verbs, so a 3-wide implement gives exactly what three hand
// passes give.
//
//   createFarm({ seed, data })                    a new Lark Hollow: 9 tilled tiles in a cleared 40 × 30 field, scrub
//                                                  and debris elsewhere (layout from data.world.brief, else DEFAULT_LAYOUT)
//   VERBS: till · water · plant · harvest · scythe · clear · fertilise · place · pickUp
//     verb(farm, i, j, ctx, arg) → { ok, why?, energy, items?, xp?, tool }   (`why` in plain words: "Needs tilled soil")
//     ctx = { data, player?, season, minute, day, weatherKind, farmingLevel, implement? }
//   contextAt(farm, i, j, ctx)                    the one-button verb for that tile → { verb, label, ok, why?, tool, item? }
//   toolTiles(tile, facing, area)                 the tiles an upgraded tool covers (area [across, ahead])
//   rowNext(farm, tile, facing, verb, ctx)        hold-to-row: the next tile, or { stop: why }
//   useArea(farm, tiles, verb, ctx, arg)          one swing over an area (energy paid once) — tools and implements
//   tilesPatch(farm, tiles, data)                 the protocol `tiles` patch (runs along i) for changed tiles
import { tune } from './clock.js';
import { tileSeed } from './rng.js';
import { itemOf, add, take, count, room } from './items.js';
import { toolEnergy, canHolds, tierOf } from './tools.js';
import { GROUND, DEBRIS, FAMILIES, STATE, MULCH, cropList, cropAt, cropIdAt, isRipe, stageOf, harvestYield, soilAfterHarvest, soilAtPlanting, soilStart, cloverBonus } from './crops.js';

export { GROUND, DEBRIS, STATE };
export const DEFAULT_LAYOUT = Object.freeze({
  size: [260, 220], origin: [-550, 150],
  field: [10, 6, 40, 30], tilled: [18, 13, 3, 3],
  house: [2, 0, 7, 5], bin: [11, 3], well: [12, 1], pond: [56, 10, 12, 9],
  lane: [0, 40, 260, 2],
});

const ARRAYS = { ground: Uint8Array, watered: Uint8Array, soil: Uint8Array, fert: Uint8Array, crop: Uint16Array, growth: Uint8Array,
  care: Uint16Array, nights: Uint16Array, lastFam: Uint8Array, debris: Uint8Array, seed: Uint32Array, state: Uint8Array, grace: Uint8Array,
  heat: Int8Array, untended: Uint8Array, harvests: Uint16Array };
export const ARRAY_NAMES = Object.freeze(Object.keys(ARRAYS));

/**
 * The farm layout in tiles. Reads data/world/brief.json places.lark_hollow (helper A): at [x, z] (the farm's centre), size
 * [w, h], and farm-local metres from that centre (rects [x0, z0, x1, z1]; points [x, z]): field, house, pond (a rect), bin,
 * well, lane. Anything not given falls back to DEFAULT_LAYOUT (tile rects [i, j, w, h]).
 */
export function layoutOf(data) {
  const b = data?.world?.brief?.places?.lark_hollow;
  const L = { ...DEFAULT_LAYOUT };
  if (!b) return L;
  // helper A's tile layout (brief.json places.lark_hollow.layout: the same farmstead the bake and the House Kit drew) wins
  if (b.layout?.origin && b.layout?.size) {
    for (const k of ['size', 'origin', 'field', 'tilled', 'house', 'barn', 'pond', 'lane', 'yard', 'woodlot', 'ruin', 'bin', 'well', 'oak', 'gate']) if (Array.isArray(b.layout[k])) L[k] = b.layout[k].slice();
    if (b.layout.plots) L.plots = Object.fromEntries(Object.entries(b.layout.plots).map(([k, r]) => [k, r.slice()]));
    // the pastures (farm-local metres from the farm's middle, b.farm.pastures) as tile rects: kept as grass for grazing
    const [w, h] = L.size;
    L.pastures = Object.values(b.farm?.pastures || {}).filter(p => p?.rect).map(({ rect: r }) => [Math.floor(r[0] + w / 2), Math.floor(r[1] + h / 2), Math.ceil(r[2] - r[0]), Math.ceil(r[3] - r[1])]);
    return L;
  }
  if (b.size) L.size = b.size;
  const [w, h] = L.size;
  if (Array.isArray(b.at)) { const ax = b.at[0], az = b.at.length === 3 ? b.at[2] : b.at[1]; L.origin = [ax - w / 2, az - h / 2]; }
  const F = b.farm || {};
  const rect = r => (Array.isArray(r) && r.length === 4 ? [Math.round(r[0] + w / 2), Math.round(r[1] + h / 2), Math.round(r[2] - r[0]), Math.round(r[3] - r[1])] : null);
  const pt = p => (Array.isArray(p) && p.length === 2 ? [Math.round(p[0] + w / 2), Math.round(p[1] + h / 2)] : null);
  if (rect(F.field)) {
    L.field = rect(F.field); L.tilled = [L.field[0] + 4, L.field[1] + 4, 3, 3];
    // until the brief names them: the house, bin and well beside the home field (not across the farm)
    L.house = [L.field[0] - 12, L.field[1], 7, 5]; L.bin = [L.field[0] - 2, L.field[1] + 1]; L.well = [L.field[0] - 2, L.field[1] + 6];
  }
  for (const k of ['house', 'pond', 'lane']) if (rect(F[k])) L[k] = rect(F[k]);
  for (const k of ['bin', 'well']) if (pt(F[k])) L[k] = pt(F[k]);
  if (F.tilled && rect(F.tilled)) L.tilled = rect(F.tilled);
  return L;
}

/** An empty farm of the right size (arrays only) — save.js fills one from a save. */
export function blankFarm(w, h, cropIds) {
  const f = { w, h, cropIds: cropIds.slice(), giants: [], placed: { sprinklers: [], scarecrows: [], chests: [], rods: [], cloches: [], logs: [] }, placedAt: {}, firsts: {} };
  for (const [k, T] of Object.entries(ARRAYS)) f[k] = new T(w * h);
  return f;
}

export function createFarm({ seed = 1, data }) {
  const L = layoutOf(data), [w, h] = L.size;
  const f = blankFarm(w, h, cropList(data));
  f.x0 = L.origin[0]; f.z0 = L.origin[1]; f.layout = L;
  const inRect = (i, j, r) => r && i >= r[0] && i < r[0] + r[2] && j >= r[1] && j < r[1] + r[3];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, s = tileSeed(seed, i, j);
    f.seed[k] = s;
    const field = inRect(i, j, L.field);
    f.soil[k] = soilStart(data, field);
    if (inRect(i, j, L.house) || inRect(i, j, L.barn)) { f.ground[k] = GROUND.building; continue; }
    if (inRect(i, j, L.pond)) { f.ground[k] = GROUND.water; continue; }
    if (inRect(i, j, L.lane)) { f.ground[k] = GROUND.path; continue; }
    if ((L.bin && i === L.bin[0] && j === L.bin[1]) || (L.well && i === L.well[0] && j === L.well[1])) { f.ground[k] = GROUND.building; continue; }
    if (inRect(i, j, L.tilled)) { f.ground[k] = GROUND.tilled; continue; }
    if (field) continue;
    // build plots and pastures stay bare grass (a coop or barn goes up on clear ground; animals graze the pasture)
    if (Object.values(L.plots || {}).some(r => inRect(i, j, r)) || (L.pastures || []).some(r => inRect(i, j, r))) continue;
    // scrub to clear over the seasons: weeds, stones, sticks, stumps, logs, branches (seeded per tile)
    const x = (s % 10000) / 10000;
    const d = x < 0.06 ? 1 : x < 0.09 ? 2 : x < 0.11 ? 3 : x < 0.12 ? 4 : x < 0.124 ? 5 : x < 0.126 ? 6 : x < 0.136 ? 7 : 0;
    if (d) { f.debris[k] = d; f.ground[k] = GROUND.debris; }
  }
  return f;
}

export const inFarm = (f, i, j) => i >= 0 && j >= 0 && i < f.w && j < f.h;
export const idx = (f, i, j) => j * f.w + i;
export const tileAt = (f, x, z) => [Math.floor(x - f.x0), Math.floor(z - f.z0)];
export const tileCentre = (f, i, j) => [f.x0 + i + 0.5, 0, f.z0 + j + 0.5];

const NO = (why, tool = null) => ({ ok: false, why, energy: 0, tool });
const cropName = (data, id) => data.crops[id]?.name || id;
const isWater = (f, k) => f.ground[k] === GROUND.water;

function toolCost(ctx, tool) {
  if (ctx.implement) return 0;                                       // machines cost no energy (that's the point)
  return toolEnergy(ctx.data, tool, tierOf(ctx.player, tool) || 'basic');
}

// ------------------------------------------------------------------ the verbs
export function till(f, i, j, ctx) {
  if (!inFarm(f, i, j)) return NO('Off the farm', 'hoe');
  const k = idx(f, i, j), g = f.ground[k];
  if (g === GROUND.water) return NO("Can't dig in water", 'hoe');
  if (g === GROUND.building || g === GROUND.path) return NO("Can't dig here", 'hoe');
  if (f.debris[k]) return NO(`Clear the ${DEBRIS[f.debris[k]].replace('_', ' ')} first`, 'hoe');
  if (f.placedAt[k]) return NO('Something stands here', 'hoe');
  if (g === GROUND.tilled) {
    const c = cropAt(f, k, ctx.data);
    if (c?.cover) {                                                    // clover tilled in: +soil.clover
      f.soil[k] = Math.min(100, f.soil[k] + cloverBonus(ctx.data));
      clearCrop(f, k);
      return { ok: true, energy: toolCost(ctx, 'hoe'), tool: 'hoe', soil: f.soil[k] };
    }
    return NO(f.crop[k] ? 'Something is growing here' : 'Already tilled', 'hoe');
  }
  f.ground[k] = GROUND.tilled; f.untended[k] = 0;
  return { ok: true, energy: toolCost(ctx, 'hoe'), tool: 'hoe' };
}

export function water(f, i, j, ctx) {
  if (!inFarm(f, i, j)) return NO('Off the farm', 'watering_can');
  const k = idx(f, i, j);
  if (f.ground[k] !== GROUND.tilled) return NO('Needs tilled soil', 'watering_can');
  const can = ctx.player?.can;
  if (!ctx.implement && can && can.water <= 0) return NO('The can is empty: fill it at the well', 'watering_can');
  const late = ctx.weatherKind === 'heatwave' && (ctx.minute ?? 0) >= 14 * 60;
  if ((f.watered[k] & 1) && !(late && !(f.watered[k] & 4))) return NO('Already watered', 'watering_can');
  f.watered[k] |= 1;
  if (late) f.watered[k] |= 4;
  if (!ctx.implement && can) can.water--;
  return { ok: true, energy: toolCost(ctx, 'watering_can'), tool: 'watering_can' };
}

/** Fill the can at the well, the pond, the river or the greenhouse pump. */
export function refill(f, i, j, ctx) {
  const k = inFarm(f, i, j) ? idx(f, i, j) : -1, L = f.layout || DEFAULT_LAYOUT;
  const atWell = L.well && i === L.well[0] && j === L.well[1];
  if (!(atWell || (k >= 0 && isWater(f, k)) || ctx.atWater)) return NO('Fill the can at the well or the pond', 'watering_can');
  const can = ctx.player?.can; if (!can) return NO('No watering can', 'watering_can');
  can.holds = canHolds(ctx.data, tierOf(ctx.player, 'watering_can') || 'basic');
  if (can.water >= can.holds) return NO('The can is full', 'watering_can');
  can.water = can.holds;
  return { ok: true, energy: 0, tool: 'watering_can' };
}

function clearCrop(f, k) {
  f.crop[k] = 0; f.growth[k] = 0; f.care[k] = 0; f.nights[k] = 0; f.state[k] = 0; f.grace[k] = 0; f.heat[k] = 0; f.fert[k] &= 0;
}

export function plant(f, i, j, ctx, seedId) {
  const { data } = ctx;
  if (!inFarm(f, i, j)) return NO('Off the farm');
  const k = idx(f, i, j), it = itemOf(data, seedId), cropId = it?.plants, c = cropId && data.crops[cropId];
  if (!c) return NO('Pick seeds from your bag');
  if (f.ground[k] !== GROUND.tilled) return NO('Needs tilled soil');
  if (f.crop[k]) return NO('Something is growing here');
  if (!c.seasons.includes(ctx.season) && !ctx.greenhouse) return NO(`${c.name} grows in ${c.seasons.join(' and ')}`);
  if (c.needs === 'cloche' && !f.placed.cloches.some(p => p.i === i && p.j === j)) return NO('Needs a cloche over it');
  if (c.needs === 'log') return NO('Grows on a log in the shade');
  if (!ctx.implement || ctx.player) {
    if (!ctx.player || count(ctx.player.bag, seedId) < 1) return NO(`No ${it.name.toLowerCase()} left`);
    take(ctx.player.bag, seedId, 1);
  }
  const fam = FAMILIES.indexOf(c.family);
  f.soil[k] = soilAtPlanting(f.soil[k], f.lastFam[k] ? FAMILIES[f.lastFam[k]] : null, c.family, data);
  const keepFert = f.fert[k];
  clearCrop(f, k); f.fert[k] = keepFert;
  f.crop[k] = f.cropIds.indexOf(cropId) + 1; f.untended[k] = 0;
  if (fam > 0) f.lastFam[k] = fam;
  return { ok: true, energy: 0, tool: null, crop: cropId };
}

export function harvest(f, i, j, ctx) {
  const { data } = ctx;
  if (!inFarm(f, i, j)) return NO('Off the farm');
  const k = idx(f, i, j);
  if (!f.crop[k]) return NO('Nothing growing here');
  if (f.state[k] === STATE.spent) return NO('Past its season: clear it');
  if (!isRipe(f, k, data)) return NO('Not ripe yet');
  const c = cropAt(f, k, data), id = cropIdAt(f, k);
  if (c.cover) return NO('Till clover in to feed the soil');
  if (f.state[k] === STATE.giant) return harvestGiant(f, k, ctx);
  const y = harvestYield(f, k, ctx);
  if (ctx.player) {
    for (const it of y.items) if (room(ctx.player.bag, data, it.item, it.q) < it.n) return NO('Your bag is full');
    for (const it of y.items) add(ctx.player.bag, data, it.item, it.q, it.n);
  }
  f.harvests[k]++;
  f.soil[k] = soilAfterHarvest(f.soil[k], c, y.regrow);
  if (y.regrow) { f.growth[k] = Math.max(0, f.growth[k] - c.regrow); f.care[k] = 0; f.nights[k] = 0; f.heat[k] = 0; }
  else clearCrop(f, k);
  return { ok: true, energy: 0, tool: null, items: y.items, xp: y.xp ? { farming: y.xp } : null, crop: id, q: y.q };
}

function harvestGiant(f, k, ctx) {
  const g = f.giants.find(g => { const i = k % f.w, j = Math.floor(k / f.w); return i >= g.i && i < g.i + 3 && j >= g.j && j < g.j + 3; });
  if (!g) { f.state[k] = STATE.growing; return harvest(f, k % f.w, Math.floor(k / f.w), ctx); }
  const k0 = g.j * f.w + g.i, y = harvestYield(f, k0, ctx), c = cropAt(f, k0, ctx.data);
  if (ctx.player) {
    for (const it of y.items) if (room(ctx.player.bag, ctx.data, it.item, it.q) < it.n) return NO('Your bag is full');
    for (const it of y.items) add(ctx.player.bag, ctx.data, it.item, it.q, it.n);
  }
  for (let dj = 0; dj < 3; dj++) for (let di = 0; di < 3; di++) { const kk = k0 + dj * f.w + di; f.soil[kk] = soilAfterHarvest(f.soil[kk], c, false); clearCrop(f, kk); }
  f.giants.splice(f.giants.indexOf(g), 1);
  return { ok: true, energy: 0, tool: null, items: y.items, xp: { farming: y.xp }, crop: g.crop, q: y.q, giant: true };
}

/** The scythe: ripe crops (grain especially), weeds and spent plants. */
export function scythe(f, i, j, ctx) {
  if (!inFarm(f, i, j)) return NO('Off the farm', 'scythe');
  const k = idx(f, i, j);
  if (f.debris[k] === 1) { const r = clear(f, i, j, ctx); return r.ok ? { ...r, energy: toolCost(ctx, 'scythe'), tool: 'scythe' } : r; }
  if (f.crop[k] && f.state[k] === STATE.spent) { const r = clear(f, i, j, ctx); return r.ok ? { ...r, energy: toolCost(ctx, 'scythe'), tool: 'scythe' } : r; }
  if (f.crop[k] && isRipe(f, k, ctx.data)) { const r = harvest(f, i, j, ctx); return r.ok ? { ...r, energy: toolCost(ctx, 'scythe'), tool: 'scythe' } : r; }
  return NO('Nothing to cut', 'scythe');
}

const CLEAR = { weed: { energy: 0, tool: null }, stick: { energy: 0, tool: null, item: 'kindling' }, branch: { energy: 0, tool: null, item: 'kindling' },
  stone: { energy: 2, tool: null }, stump_small: { energy: 'axe', tool: 'axe', swings: 2 }, stump_big: { energy: 'axe', tool: 'axe', swings: 4, tier: 'sturdy' },
  log: { energy: 'axe', tool: 'axe', swings: 3, item: 'log' } };
/** Clear debris (stones are hauled to the stone pile, never mined) or a spent crop (gives 1 Compost). */
export function clear(f, i, j, ctx) {
  const { data } = ctx;
  if (!inFarm(f, i, j)) return NO('Off the farm');
  const k = idx(f, i, j);
  if (f.crop[k] && f.state[k] === STATE.spent) {
    if (ctx.player && room(ctx.player.bag, data, 'compost', 0) < 1) return NO('Your bag is full');
    if (ctx.player) add(ctx.player.bag, data, 'compost', 0, 1);
    clearCrop(f, k);
    return { ok: true, energy: 0, tool: null, items: [{ item: 'compost', q: 0, n: 1 }] };
  }
  const d = DEBRIS[f.debris[k]];
  if (!d) return NO('Nothing to clear');
  const rule = CLEAR[d];
  if (rule.tool && !ctx.implement) {
    const t = tierOf(ctx.player, rule.tool);
    if (!t) return NO(`Needs an ${rule.tool}`);
    if (rule.tier && ['basic'].includes(t)) return NO('Needs a Sturdy axe');
  }
  const items = rule.item && itemOf(data, rule.item) ? [{ item: rule.item, q: 0, n: 1 }] : [];
  if (ctx.player) { for (const it of items) if (room(ctx.player.bag, data, it.item, 0) < it.n) return NO('Your bag is full'); for (const it of items) add(ctx.player.bag, data, it.item, 0, it.n); }
  f.debris[k] = 0; f.ground[k] = GROUND.grass;
  const energy = ctx.implement ? 0 : rule.energy === 'axe' ? toolEnergy(data, 'axe', tierOf(ctx.player, 'axe') || 'basic') * (rule.swings || 1) : rule.energy;
  return { ok: true, energy, tool: rule.tool, items, cleared: d };
}

/** One quality slot (Compost / Rich compost / Prize feed) + one growth / mulch slot (Grow feed / Quick grow / Straw mulch). */
export function fertilise(f, i, j, ctx, itemId) {
  const { data } = ctx, it = itemOf(data, itemId), F = it?.fert;
  if (!F) return NO('That is not a fertiliser');
  if (!inFarm(f, i, j)) return NO('Off the farm');
  const k = idx(f, i, j);
  if (f.ground[k] !== GROUND.tilled) return NO('Needs tilled soil');
  let low = f.fert[k] & 15, high = f.fert[k] >> 4;
  if (F.quality) { if (low) return NO('Already fed'); low = Math.min(3, Math.round(F.quality / 10)); }
  else if (F.growth || F.mulch) { if (high) return NO('Already has a growth feed'); high = F.mulch ? MULCH : F.growth >= 0.2 ? 2 : 1; }
  if (ctx.player) { if (count(ctx.player.bag, itemId) < 1) return NO(`No ${it.name.toLowerCase()} left`); take(ctx.player.bag, itemId, 1); }
  f.fert[k] = (high << 4) | low;
  if (F.soil) f.soil[k] = Math.min(100, f.soil[k] + F.soil);
  return { ok: true, energy: 0, tool: null };
}

const PLACE_LIST = { sprinkler: 'sprinklers', ring_sprinkler: 'sprinklers', big_sprinkler: 'sprinklers', drip_line: 'sprinklers', scarecrow: 'scarecrows', chest: 'chests', lightning_rod: 'rods', cloche: 'cloches' };
export function place(f, i, j, ctx, itemId) {
  const list = PLACE_LIST[itemId];
  if (!list) return NO("That can't be placed");
  if (!inFarm(f, i, j)) return NO('Off the farm');
  const k = idx(f, i, j);
  if (f.placedAt[k]) return NO('Something stands here');
  if (f.debris[k] || [GROUND.water, GROUND.building, GROUND.path].includes(f.ground[k])) return NO("Can't place it here");
  if (f.crop[k] && itemId !== 'cloche') return NO('Something is growing here');
  if (ctx.player) { if (count(ctx.player.bag, itemId) < 1) return NO('None left in your bag'); take(ctx.player.bag, itemId, 1); }
  f.placed[list].push({ i, j, kind: itemId });
  f.placedAt[k] = itemId;
  return { ok: true, energy: 0, tool: null };
}
export function pickUp(f, i, j, ctx) {
  if (!inFarm(f, i, j)) return NO('Off the farm');
  const k = idx(f, i, j), kind = f.placedAt[k];
  if (!kind) return NO('Nothing to pick up');
  if (ctx.player && room(ctx.player.bag, ctx.data, kind, 0) < 1) return NO('Your bag is full');
  const list = f.placed[PLACE_LIST[kind]];
  list.splice(list.findIndex(p => p.i === i && p.j === j), 1);
  delete f.placedAt[k];
  if (ctx.player) add(ctx.player.bag, ctx.data, kind, 0, 1);
  return { ok: true, energy: 0, tool: null, items: [{ item: kind, q: 0, n: 1 }] };
}

export const VERBS = Object.freeze({ till, water, plant, harvest, scythe, clear, fertilise, place, pick_up: pickUp, refill });

// ------------------------------------------------------------------ the one context button
const isSeed = (data, id) => !!itemOf(data, id)?.plants;
const isFert = (data, id) => !!itemOf(data, id)?.fert;
const TOOL_VERB = { hoe: 'till', watering_can: 'water', scythe: 'scythe', axe: 'clear' };
/**
 * What the context button does on a tile (§2.3): grass → till; tilled empty → the held seed (or the first in-season seed
 * in the bag); planted dry → water; ripe → harvest; debris → clear; water → refill. ctx.held = the hotbar item id; a held
 * TOOL forces its verb until the tile type changes.
 */
export function contextAt(f, i, j, ctx) {
  const { data, player } = ctx;
  const none = (why = 'Nothing here') => ({ verb: 'none', label: '', ok: false, why, tool: null });
  if (!inFarm(f, i, j)) return none();
  const k = idx(f, i, j), held = ctx.held || null;
  const run = (verb, label, arg) => { const probe = probeVerb(f, i, j, ctx, verb, arg); return { verb, label, ok: probe.ok, why: probe.why, tool: probe.tool ?? null, ...(arg ? { item: arg } : {}) }; };
  if (held && TOOL_VERB[held]) {
    const v = TOOL_VERB[held];
    if (v === 'water' && isWater(f, k)) return run('refill', 'Fill the can');
    return run(v, { till: 'Till', water: 'Water', scythe: 'Cut', clear: 'Chop' }[v]);
  }
  if (isWater(f, k) || (f.layout?.well && i === f.layout.well[0] && j === f.layout.well[1])) return run('refill', 'Fill the can');
  if (f.debris[k]) {
    const d = DEBRIS[f.debris[k]];
    return run('clear', { weed: 'Pull the weed', stone: 'Haul the stone', stick: 'Pick up the stick', branch: 'Pick up the branch', stump_small: 'Chop the stump', stump_big: 'Chop the stump', log: 'Chop the log' }[d]);
  }
  if (f.crop[k]) {
    const id = cropIdAt(f, k), name = cropName(data, id);
    if (f.state[k] === STATE.spent) return run('clear', 'Clear the old plants');
    if (isRipe(f, k, data)) return data.crops[id].cover ? run('till', 'Till in the clover') : run('harvest', `Harvest ${name}`);
    if (held && isFert(data, held)) return run('fertilise', `Feed with ${itemOf(data, held).name}`, held);
    if (!(f.watered[k] & 1)) return run('water', 'Water');
    return { verb: 'none', label: name, ok: false, why: 'Already watered', tool: null };
  }
  if (f.ground[k] === GROUND.tilled) {
    if (held && isFert(data, held)) return run('fertilise', `Feed with ${itemOf(data, held).name}`, held);
    let seed = held && isSeed(data, held) ? held : null;
    if (!seed && player) seed = player.bag.find(s => s && isSeed(data, s.item) && data.crops[itemOf(data, s.item).plants]?.seasons.includes(ctx.season))?.item || null;
    if (!seed) return { verb: 'plant', label: 'Plant', ok: false, why: 'Pick seeds from your bag', tool: null };
    return run('plant', `Plant ${cropName(data, itemOf(data, seed).plants)}`, seed);
  }
  if (f.ground[k] === GROUND.grass) return run('till', 'Till');
  if (f.placedAt[k]) return run('pick_up', `Pick up the ${itemOf(data, f.placedAt[k])?.name?.toLowerCase() || 'thing'}`);
  return none();
}

/** Would `verb` work here? (Runs it on a throwaway copy of the touched tile and the player — never changes the farm.) */
export function probeVerb(f, i, j, ctx, verb, arg) {
  const fn = VERBS[verb]; if (!fn) return { ok: false, why: 'Nothing here' };
  if (!inFarm(f, i, j)) return fn(f, i, j, ctx, arg);
  const k = idx(f, i, j), saved = {};
  for (const n of ARRAY_NAMES) saved[n] = f[n][k];
  const savedPlaced = JSON.stringify(f.placed), savedAt = f.placedAt[k], savedGiants = f.giants.slice();
  const p = ctx.player ? { ...ctx.player, bag: ctx.player.bag.map(s => (s ? { ...s } : null)), can: ctx.player.can ? { ...ctx.player.can } : undefined } : null;
  const r = fn(f, i, j, { ...ctx, player: p }, arg);
  for (const n of ARRAY_NAMES) f[n][k] = saved[n];
  f.placed = JSON.parse(savedPlaced); if (savedAt) f.placedAt[k] = savedAt; else delete f.placedAt[k]; f.giants = savedGiants;
  return r;
}

// ------------------------------------------------------------------ areas and rows
/** The tiles an upgraded tool covers: area [across, ahead] from `tile` facing [di, dj] (one of the 4 directions). */
export function toolTiles(tile, facing, area = [1, 1]) {
  const [di, dj] = facing, [across, ahead] = area, out = [];
  const si = -dj, sj = di;                                           // sideways
  const half = Math.floor(across / 2);
  for (let a = 0; a < ahead; a++) for (let s = -half; s <= half; s++) out.push([tile[0] + di * a + si * s, tile[1] + dj * a + sj * s]);
  return out;
}

/** One swing over many tiles: each tile through the same verb; energy is the swing's (paid once if anything worked). */
export function useArea(f, tiles, verb, ctx, arg) {
  const fn = VERBS[verb], results = [];
  let energy = 0, ok = false, why = null;
  for (const [i, j] of tiles) {
    const r = fn(f, i, j, ctx, arg);
    results.push({ tile: [i, j], ...r });
    if (r.ok) { ok = true; energy = Math.max(energy, r.energy); } else if (!why) why = r.why;
  }
  return { ok, why: ok ? undefined : why, energy, results, items: results.flatMap(r => r.items || []) };
}

/** Hold-to-row: after an action, step to the next tile in the facing direction — stop at the row end, at a tile that
 *  needs another tool, or on release (the caller). */
export function rowNext(f, tile, facing, verb, ctx) {
  const n = [tile[0] + facing[0], tile[1] + facing[1]];
  if (!inFarm(f, n[0], n[1])) return { stop: 'Row end' };
  const c = contextAt(f, n[0], n[1], ctx);
  if (c.verb !== verb) return { stop: c.verb === 'none' ? 'Row end' : 'Needs another tool' };
  if (!c.ok) return { stop: c.why };
  return { tile: n, item: c.item };
}

// ------------------------------------------------------------------ the protocol `tiles` patch
const soilWord = v => (v < 40 ? 'tired' : v < 65 ? 'fair' : v < 85 ? 'rich' : 'very_rich');
/** Changed tiles → runs along i ({ i, j, n, g, w, c, s, r, d, p }). p (soil word) only from Farm Level 4 (ctx.soilWords). */
export function tilesPatch(f, tiles, data, { soilWords = false } = {}) {
  const keys = [...new Set(tiles.filter(([i, j]) => inFarm(f, i, j)).map(([i, j]) => j * f.w + i))].sort((a, b) => a - b);
  const runs = [];
  for (const k of keys) {
    const i = k % f.w, j = Math.floor(k / f.w), last = runs.at(-1);
    const run = last && last.j === j && last.i + last.n === i ? last : (runs.push({ i, j, n: 0, g: [], w: [], c: [], s: [], r: [], d: [], p: [] }), runs.at(-1));
    run.n++;
    run.g.push(f.ground[k]); run.w.push(f.watered[k] & 1); run.c.push(f.crop[k] ? (f.state[k] === STATE.spent ? 'spent' : cropIdAt(f, k)) : null);
    run.s.push(f.crop[k] ? stageOf(f, k, data) : 0); run.r.push(isRipe(f, k, data) ? 1 : 0); run.d.push(DEBRIS[f.debris[k]]);
    run.p.push(soilWords && f.ground[k] === GROUND.tilled ? soilWord(f.soil[k]) : null);
  }
  return runs;
}
export const farmRect = f => ({ x0: f.x0, z0: f.z0, w: f.w, h: f.h });
