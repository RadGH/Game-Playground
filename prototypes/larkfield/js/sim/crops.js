// Larkfield — crops on the farm grid (PLAN §2.3). PURE. Growth by watered nights, waiting (never dying), the season's
// grace, spent plants, quality, soil health, fertiliser slots and the delights (giants, lucky doubles, heirlooms,
// volunteers). farm.js owns the grid and the verbs; this module owns what a crop does over time and at harvest.
// Every number from data/crops.json + data/tuning.json (read when used).
//
//   GROUND / DEBRIS / FAMILIES                      the tile codes shared with farm.js and the tiles patch
//   cropList(data) / cropAt(farm, k, data)          crop ids in a stable order / the crop row on tile k
//   daysNeeded(crop, fertHigh, firstYear)           growth days to ripe (Grow feed −10 %, Quick grow −25 %)
//   stageOf(farm, k, data) / isRipe(farm, k, data)  the drawn stage (0..stages−1) / ready to pick
//   qualityScore(farm, k, ctx) / tierOf(score, data) / qualityAt(farm, k, ctx)
//   harvestYield(farm, k, ctx)                      → { items: [{ item, q, n }], xp, soil, regrow, giant } (no change)
//   growNight(farm, ctx)                            step 4 of the night: growth, waiting, grace → spent, heat, giants
//   soilNight(farm, ctx)                            step 5: watered flags, mulch, untended revert, fallow
//   morningWater(farm, waters, data)                06:00: rain waters every outdoor tile (snow: winter crops)
//   seasonStart(farm, ctx)                          the first morning of a season: volunteers
import { tune } from './clock.js';
import { createRng, hashSeed } from './rng.js';

export const GROUND = Object.freeze({ grass: 0, tilled: 1, path: 2, building: 3, water: 4, debris: 5 });
export const DEBRIS = Object.freeze([null, 'weed', 'stone', 'stick', 'stump_small', 'stump_big', 'log', 'branch']);
export const FAMILIES = Object.freeze(['', 'R', 'L', 'P', 'F', 'G', 'C', 'W', 'B', 'A', 'K', 'M']);
export const STATE = Object.freeze({ growing: 0, spent: 1, giant: 2 });
export const FERT_GROWTH = Object.freeze([0, 0.10, 0.25, 0]);         // high nibble: 1 grow feed, 2 quick grow, 3 mulch
export const MULCH = 3;

export const cropList = data => Object.keys(data?.crops || {}).filter(k => !k.startsWith('_'));
export function cropAt(farm, k, data) { const c = farm.crop[k]; return c ? data.crops[farm.cropIds[c - 1]] || null : null; }
export const cropIdAt = (farm, k) => (farm.crop[k] ? farm.cropIds[farm.crop[k] - 1] : null);

export function daysNeeded(crop, fertHigh = 0, firstYear = false) {
  const base = firstYear && crop.firstDays ? crop.firstDays : crop.days;
  return Math.max(1, Math.round(base * (1 - (FERT_GROWTH[fertHigh] || 0))));
}
const fertHigh = (farm, k) => farm.fert[k] >> 4;
const fertLow = (farm, k) => farm.fert[k] & 15;
export const need = (farm, k, data) => { const c = cropAt(farm, k, data); return c ? daysNeeded(c, fertHigh(farm, k), !!(farm.firstYear?.[k])) : 0; };
export function isRipe(farm, k, data) {
  if (!farm.crop[k] || farm.state[k] === STATE.spent) return false;
  return farm.growth[k] >= need(farm, k, data);
}
export function stageOf(farm, k, data) {
  const c = cropAt(farm, k, data); if (!c) return 0;
  const stages = c.look?.stages || 5, n = need(farm, k, data);
  return Math.min(stages - 1, Math.floor((farm.growth[k] / n) * (stages - 1)));
}

/** score = waterWeight × watered share + soilWeight × soil/100 + fertiliser + levelWeight × Farming level + heat + bees
 *  + random(±quality.random, seeded per tile and harvest). PLAN §2.3 — a new player lands mostly Good. */
export function qualityScore(farm, k, ctx) {
  const { data } = ctx;
  const nights = farm.nights[k], share = nights > 0 ? Math.min(1, farm.care[k] / nights) : 1;
  const r = createRng(hashSeed(farm.seed[k], farm.harvests?.[k] || 0, ctx.day ?? 0)).next();
  const c = cropAt(farm, k, data);
  return tune(data, 'quality.waterWeight', 40) * share
    + tune(data, 'quality.soilWeight', 25) * farm.soil[k] / 100
    + fertLow(farm, k) * 10
    + tune(data, 'quality.levelWeight', 1.5) * (ctx.farmingLevel ?? 1)
    + (ctx.qualityBonus || 0)                                        // Green thumb, a Lucky dish
    + farm.heat[k]
    + (ctx.bees ? 5 : 0)
    + (c?.frostQuality && farm.frosted?.[k] ? c.frostQuality : 0)
    + (r * 2 - 1) * tune(data, 'quality.random', 8);
}
export function tierOf(score, data) {
  if (score >= tune(data, 'quality.prize', 85)) return 3;
  if (score >= tune(data, 'quality.fine', 65)) return 2;
  if (score >= tune(data, 'quality.good', 45)) return 1;
  return 0;
}
export const qualityAt = (farm, k, ctx) => tierOf(qualityScore(farm, k, ctx), ctx.data);

/** What picking tile k gives (does not change the farm). Lucky doubles, heirlooms, extras and rares are seeded per tile. */
export function harvestYield(farm, k, ctx) {
  const { data } = ctx, c = cropAt(farm, k, data), id = cropIdAt(farm, k);
  const r = createRng(hashSeed('harvest', farm.seed[k], farm.harvests?.[k] || 0, ctx.day ?? 0));
  const q = qualityAt(farm, k, ctx);
  const giant = farm.state[k] === STATE.giant;
  let n = giant ? 12 : r.int(c.yield[0], c.yield[1]);
  if (c.extraChance && r.chance(c.extraChance)) n++;
  if (ctx.extraCrop && !giant && r.chance(ctx.extraCrop)) n++;                         // Big harvest
  if (!giant && r.chance(tune(data, 'crops.doubleChance', 0.03))) n *= 2;
  const items = [];
  if (c.cover) return { items, xp: 0, q, n: 0, giant: false, regrow: false };
  if (c.heirloom && r.chance(tune(data, 'crops.heirloomChance', 0.005))) { items.push({ item: c.heirloom.id, q, n: 1 }); n = Math.max(0, n - 1); }
  if (c.rare && r.chance(c.rare.chance)) { items.push({ item: c.rare.id, q, n: 1 }); n = Math.max(0, n - 1); }
  if (n > 0) items.unshift({ item: id, q, n });
  if (c.bonus) items.push({ item: c.bonus.item, q: 0, n: c.bonus.n });
  const picked = items.filter(x => x.item !== c.bonus?.item).reduce((s, x) => s + x.n, 0);
  return { items, xp: picked * (c.xp || 0), q, n: picked, giant, regrow: !!c.regrow && !giant };
}

const inSeason = (c, season) => c.seasons.includes(season);
const clampSoil = v => Math.max(0, Math.min(100, Math.round(v)));

/**
 * Step 4 of the night. ctx: { data, season (today's), nextSeason (tomorrow's), weatherKind, rng }.
 * A planted tile that was watered (can, sprinkler, rain — set in farm.watered bit 0) and is in season gains a growth
 * day; not watered → it WAITS (nights still count, so the watered share — and so quality — dips a little). Never dies.
 * Out of tomorrow's season → grace days, then spent. Heatwave: thirsty (watered once, before 14:00) −3; watered again
 * after 14:00 +2 on fruiting / gourds (cap +6). Giants: a ripe, watered 3 × 3 block of a giant crop, crops.giantChance.
 */
export function growNight(farm, ctx) {
  const { data, season, nextSeason, weatherKind } = ctx;
  const grace = tune(data, 'crops.graceDays', 3), out = { grew: 0, waited: 0, spent: 0, giants: 0, ripeTomorrow: {} };
  const heat = weatherKind === 'heatwave';
  for (let k = 0; k < farm.crop.length; k++) {
    if (!farm.crop[k]) continue;
    const c = cropAt(farm, k, data);
    if (!c || farm.state[k] === STATE.spent) continue;
    const watered = (farm.watered[k] & 1) === 1;
    farm.nights[k] = Math.min(65535, farm.nights[k] + 1);
    if (inSeason(c, season)) {
      if (watered) {
        const n = need(farm, k, data);
        if (farm.growth[k] < n) { farm.growth[k]++; out.grew++; if (ctx.swift && farm.growth[k] === 1 && farm.growth[k] < n) { const cut = c.days >= 7 ? Math.max(1, Math.round(n * 0.1)) : Math.round(n * 0.1); farm.growth[k] = Math.min(n, farm.growth[k] + cut); } }   // Swift growth: 10 % fewer days (≥ 7-day crops at least one)
        farm.care[k] = Math.min(65535, farm.care[k] + 1);
      } else out.waited++;
      if (heat && !c.cover) {
        const second = (farm.watered[k] & 4) === 4, mulched = (farm.fert[k] >> 4) === MULCH;
        if (watered && (second || mulched)) { if (c.family === 'F' || c.family === 'G') farm.heat[k] = Math.min(6, farm.heat[k] + 2); }
        else farm.heat[k] = Math.max(-30, farm.heat[k] - 3);
      }
    }
    if (!inSeason(c, nextSeason) && !c.perennial) {
      farm.grace[k]++;
      if (farm.grace[k] > grace) { farm.state[k] = STATE.spent; out.spent++; }
    } else farm.grace[k] = 0;
    if (isRipe(farm, k, data)) { const id = cropIdAt(farm, k); out.ripeTomorrow[id] = (out.ripeTomorrow[id] || 0) + 1; }
  }
  // giants: a ripe, watered 3 × 3 block (top-left tile rolls)
  const chance = tune(data, 'crops.giantChance', 0.01) * (ctx.giantMul || 1);       // Giant grower ×3
  if (chance > 0) for (let j = 0; j + 2 < farm.h; j++) for (let i = 0; i + 2 < farm.w; i++) {
    const k0 = j * farm.w + i, c = cropAt(farm, k0, data);
    if (!c?.giant || farm.state[k0] !== STATE.growing || !isRipe(farm, k0, data)) continue;
    let ok = true;
    for (let dj = 0; dj < 3 && ok; dj++) for (let di = 0; di < 3 && ok; di++) {
      const k = k0 + dj * farm.w + di;
      ok = farm.crop[k] === farm.crop[k0] && farm.state[k] === STATE.growing && isRipe(farm, k, data) && farm.care[k] >= farm.nights[k];
    }
    if (!ok || !ctx.rng.chance(chance)) continue;
    for (let dj = 0; dj < 3; dj++) for (let di = 0; di < 3; di++) farm.state[k0 + dj * farm.w + di] = STATE.giant;
    farm.giants.push({ i, j, crop: cropIdAt(farm, k0) });
    out.giants++;
  }
  return out;
}

/** Step 5: watered flags clear (mulch keeps tomorrow watered, not after a heatwave); empty tilled tiles revert to grass
 *  after crops.untendedRevertDays (droughtRevertDays in a dry spell; never in winter); fallow ground heals. */
export function soilNight(farm, ctx) {
  const { data, season, weatherKind } = ctx;
  const revert = weatherKind === 'drought' ? tune(data, 'crops.droughtRevertDays', 1) : tune(data, 'crops.untendedRevertDays', 3);
  const fallow = tune(data, 'soil.fallowPerDay', 2);
  let reverted = 0;
  for (let k = 0; k < farm.ground.length; k++) {
    const w = farm.watered[k];
    const keep = (w & 1) && (farm.fert[k] >> 4) === MULCH && weatherKind !== 'heatwave';
    farm.watered[k] = keep ? 1 : 0;
    const g = farm.ground[k];
    if (g === GROUND.tilled && !farm.crop[k]) {
      farm.untended[k] = Math.min(255, farm.untended[k] + 1);
      if (farm.soil[k] < 100) farm.soil[k] = clampSoil(farm.soil[k] + fallow);
      if (season !== 'winter' && farm.untended[k] >= revert && !farm.placedAt?.[k]) { farm.ground[k] = GROUND.grass; farm.fert[k] = 0; farm.untended[k] = 0; reverted++; }
    } else if (g === GROUND.grass && farm.soil[k] < 100) farm.soil[k] = clampSoil(farm.soil[k] + fallow);
    else if (farm.crop[k]) farm.untended[k] = 0;
  }
  return { reverted };
}

/** 06:00: rain waters every outdoor tilled tile (the soil is dark when you wake); snow waters winter crops only. */
export function morningWater(farm, waters, data) {
  if (!waters) return 0;
  let n = 0;
  for (let k = 0; k < farm.ground.length; k++) {
    if (farm.ground[k] !== GROUND.tilled) continue;
    if (waters === 'winter') { const c = cropAt(farm, k, data); if (!c || !c.seasons.includes('winter')) continue; }
    if (!(farm.watered[k] & 1)) { farm.watered[k] |= 1; n++; }
  }
  return n;
}

/** The first morning of a season: volunteers (crops.volunteerChance per empty tilled tile, a start crop of the season). */
export function seasonStart(farm, ctx) {
  const { data, season, rng } = ctx;
  const pool = cropList(data).filter(id => { const c = data.crops[id]; return !c.cover && c.seasons.includes(season) && !c.seed?.unlock?.project && !c.seed?.unlock?.shelf && !c.needs; });
  const chance = tune(data, 'crops.volunteerChance', 0.01);
  let n = 0;
  if (!pool.length) return 0;
  for (let k = 0; k < farm.ground.length; k++) {
    if (farm.ground[k] !== GROUND.tilled || farm.crop[k]) continue;
    if (!rng.chance(chance)) continue;
    const id = pool[rng.int(0, pool.length - 1)];
    farm.crop[k] = farm.cropIds.indexOf(id) + 1; farm.growth[k] = 0; farm.care[k] = 0; farm.nights[k] = 0; farm.state[k] = 0; farm.grace[k] = 0; farm.heat[k] = 0;
    n++;
  }
  return n;
}

/** Soil change at harvest (single −8, roots −10, leafy −6, legumes +10; regrow −2). */
export const soilAfterHarvest = (soil, c, regrow) => clampSoil(soil + (regrow ? c.soil.regrow : c.soil.harvest));
/** Rotation at planting: same family as last time −soil.sameFamilyPenalty, a different one +soil.rotationBonus. */
export function soilAtPlanting(soil, lastFam, fam, data) {
  if (!lastFam) return soil;
  return clampSoil(soil + (lastFam === fam ? -tune(data, 'soil.sameFamilyPenalty', 5) : tune(data, 'soil.rotationBonus', 5)));
}
export const soilStart = (data, inherited) => (inherited ? tune(data, 'soil.start', 60) : tune(data, 'soil.startNew', 70));
export const cloverBonus = data => tune(data, 'soil.clover', 35);
