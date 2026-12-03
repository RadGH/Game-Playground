// Larkfield — forestry and firewood (PLAN §2.7). PURE: no DOM, no clock of its own, seeded random passed in. Trees stand
// where the bake put them (scatter rows, data/farm-dressing.json); the save keeps only what changed: felled trees,
// stumps, swing progress, regrowth, planted saplings and lightning-struck fruit trees. Every number from data/trees.json,
// data/tools.json and data/tuning.json (forest.*, heat.*, tools.axeSwings.*, tools.maulSwings.*).
//
//   newForest() / newWoodpile()                       the save shapes (save.forest, save.woodpile)
//   woodOf(data, species)                             → { id, row } for a Tree Kit species (null if unknown)
//   treeKey(x, z)                                     a tree's id from its position ('t<x10>_<z10>')
//   axeSwings(data, tier, stage) / maulSwings(data, tier)
//   treeState(forest, key, day)                       'standing' | 'stump' | 'gone' | 'regrowing'
//   chop(forest, tree, ctx)                           one swing → { ok, why?, felled, left, items, xp, energy, fall }
//   clearStump(forest, key, ctx)                      → { ok, why?, items, xp, energy }
//   plantTree(forest, seedItem, at, ctx)              a tree seed planted on the farm → { ok, why? }
//   forestNight(forest, ctx)                          step 6: saplings return on forest spots, planted trees grow, hits reset
//   forestView(forest, near, day)                     what the renderer needs near a point (felled / stumps / regrowing / planted)
//   splitLog(pile, logItem, ctx)                      at the chopping block → { ok, why?, pieces, swings, energy, xp }
//   pileView(pile, day, data, perks)                  the woodpile card: seasoned · drying (ready on day) · capacity · steps 0..10
//   takeBundle(pile, data, day, { seasoned, perks })  10 pieces of one class → { ok, why?, item }
//   stoveNight(pile, day, data, { perks, kindling })  step 8: the stove burns its night's wood → { warm, used }
//   bundleSeasonMul(data, item, season)               seasoned bundles sell × forest.autumnMul / winterMul (economy reads it)
//   lightningStrike(forest, strike, ctx)              a storm's strike on the farm → { hit, kind, key?, saved? }
//   fruitOn(forest, tree, ctx) / pickFruit(…)         a fruit tree's waiting fruit (struck this season → none) / pick it all
import { tune } from './clock.js';
import { itemOf } from './items.js';

export const newForest = () => ({ felled: {}, stumps: {}, hits: {}, regrow: {}, planted: [], struck: {}, fruit: {} });
export const newWoodpile = () => ({ capacity: 400, batches: [] });
export const treeKey = (x, z) => `t${Math.round(x * 10)}_${Math.round(z * 10)}`;
const STAGES = ['sapling', 'young', 'mature'];
const rows = data => Object.entries(data?.trees || {}).filter(([k]) => !k.startsWith('_'));

export function woodOf(data, species) {
  for (const [id, row] of rows(data)) if (id === species || row.kit?.species?.includes(species)) return { id, row };
  return null;
}
const perk = (perks, id) => !!perks?.includes?.(id) || !!perks?.[id];

/** Swings to fell a tree: tools.axeSwings.<tier>; a young tree half (rounded up); a sapling one. */
export function axeSwings(data, tier = 'basic', stage = 'mature') {
  const n = tune(data, `tools.axeSwings.${tier}`, tier === 'master' ? 3 : tier === 'sturdy' ? 5 : 8);
  if (stage === 'sapling') return 1;
  return stage === 'young' ? Math.ceil(n / 2) : n;
}
// the literal keys, so the tuning test sees each one read: 'tools.axeSwings.basic' 'tools.axeSwings.sturdy' 'tools.axeSwings.master'
export function maulSwings(data, tier = 'basic') {
  return tier === 'master' ? tune(data, 'tools.maulSwings.master', 1) : tier === 'sturdy' ? tune(data, 'tools.maulSwings.sturdy', 2) : tune(data, 'tools.maulSwings.basic', 4);
}
const AXE_KEYS = ['tools.axeSwings.basic', 'tools.axeSwings.sturdy', 'tools.axeSwings.master'];
export const axeKey = tier => AXE_KEYS[['basic', 'sturdy', 'master'].indexOf(tier)] || AXE_KEYS[0];

export function treeState(forest, key, day = 0) {
  if (forest.regrow[key]) return 'regrowing';
  if (forest.gone?.[key]) return 'gone';
  if (forest.stumps[key]) return 'stump';
  if (forest.felled[key] != null) return 'gone';
  return 'standing';
}

/** The stage a tree is at now: a regrowing tree's own stage, else the bake's. */
export const stageNow = (forest, key, bakedStage) => forest.regrow[key]?.stage || bakedStage;

/**
 * One swing of the axe at a tree. tree = { key, species, stage, at: [x, z], farm?: bool }.
 * ctx = { data, tier, day, rng, perks, energyPerSwing }. Felled: logs (young half, Woodsman +1), a seed 50 % (Seedkeeper
 * 100 %), Forestry XP 6 (young 3, sapling 1); the stump stays (small for young, big for mature / ancient).
 */
export function chop(forest, tree, ctx) {
  const { data, tier = 'basic', day = 0, rng, perks } = ctx;
  const w = woodOf(data, tree.species);
  if (!w) return { ok: false, why: 'Nothing to chop' };
  if (w.row.never) return { ok: false, why: w.row.why || "That tree can't be cut" };
  const st = treeState(forest, tree.key, day);
  if (st === 'stump') return { ok: false, why: 'Clear the stump' };
  if (st === 'gone') return { ok: false, why: 'Nothing to chop' };
  const stage = stageNow(forest, tree.key, tree.stage);
  if (stage === 'ancient' && tier !== 'master') return { ok: false, why: 'Needs a Master axe' };
  const need = axeSwings(data, tier, stage === 'ancient' ? 'mature' : stage);
  const hit = forest.hits[tree.key] = { n: (forest.hits[tree.key]?.day === day ? forest.hits[tree.key].n : 0) + 1, day };
  const energy = (ctx.energyPerSwing ?? 3) * (perk(perks, 'light_swing') ? 0.7 : 1);
  if (hit.n < need) return { ok: true, felled: false, left: need - hit.n, items: [], xp: 0, energy };
  delete forest.hits[tree.key];
  delete forest.regrow[tree.key];
  forest.felled[tree.key] = day;
  forest.stumps[tree.key] = { wood: w.id, size: stage === 'sapling' ? 'small' : stage === 'young' ? 'small' : stage === 'ancient' ? 'ancient' : 'big', day, farm: !!tree.farm };
  if (stage === 'sapling') { delete forest.stumps[tree.key]; forest.cleared ||= {}; forest.cleared[tree.key] = { day, wood: w.id, farm: !!tree.farm }; }
  const items = [];
  let logs = stage === 'sapling' ? 0 : stage === 'young' ? Math.ceil(w.row.logs / 2) : stage === 'ancient' ? Math.round(w.row.logs * 1.5) : w.row.logs;
  if (logs && perk(perks, 'woodsman')) logs++;
  if (logs) items.push({ item: w.row.log, q: 0, n: logs });
  if (w.row.seed && stage !== 'sapling' && (perk(perks, 'seedkeeper') || rng?.chance(0.5))) items.push({ item: w.row.seed, q: 0, n: 1 });
  if (w.row.bark && stage !== 'sapling') items.push({ item: w.row.bark.item, q: 0, n: 1 });
  const xp = stage === 'sapling' ? 1 : stage === 'young' ? 3 : 6;
  // the tree falls away from whoever cut it (the renderer's fall direction)
  return { ok: true, felled: true, left: 0, items, xp, energy, fall: ctx.from ? Math.atan2(tree.at[0] - ctx.from[0], tree.at[1] - ctx.from[1]) : 0, wood: w.id };
}

/** A stump: axe (or the log grapple) → 1 log; Forestry XP 2. Big stumps need a Sturdy axe, ancient ones a Master. */
export function clearStump(forest, key, { data, tier = 'basic', day = 0, implement = false, energyPerSwing = 3 }) {
  const s = forest.stumps[key];
  if (!s) return { ok: false, why: 'No stump here' };
  if (!implement && s.size === 'big' && tier === 'basic') return { ok: false, why: 'Needs a Sturdy axe' };
  if (!implement && s.size === 'ancient' && tier !== 'master') return { ok: false, why: 'Needs a Master axe' };
  const w = data.trees?.[s.wood];
  delete forest.stumps[key];
  forest.cleared ||= {};
  forest.cleared[key] = { day, wood: s.wood, farm: !!s.farm };
  return { ok: true, items: w?.log ? [{ item: w.log, q: 0, n: 1 }] : [], xp: 2, energy: implement ? 0 : energyPerSwing * (s.size === 'small' ? 1 : 2) };
}

/** A tree seed planted on a farm tile (grass, not tilled): seed → sapling → young → mature by the row's regrow days. */
export function plantTree(forest, seedItem, at, { data, day = 0 }) {
  const it = itemOf(data, seedItem);
  if (it?.kind !== 'tree_seed') return { ok: false, why: "That isn't a tree seed" };
  if (forest.planted.some(p => Math.hypot(p.at[0] - at[0], p.at[1] - at[1]) < 3)) return { ok: false, why: 'Too close to another tree' };
  forest.planted.push({ wood: it.grows, at: [at[0], at[1]], stage: 'seed', day, key: treeKey(at[0], at[1]) });
  return { ok: true };
}

/**
 * Step 6 of the night. ctx = { data, day (tonight's absolute day), perks (the farm's forestry perks: Seedkeeper makes
 * saplings 25 % faster) }. A cleared forest stump (not on the farm) comes back as a sapling after forest.respawnDays;
 * regrowing and planted trees move up a stage when their days are done; yesterday's swing progress is forgotten.
 */
export function forestNight(forest, { data, day = 0, perks = null }) {
  const respawn = tune(data, 'forest.respawnDays', 14), fast = perk(perks, 'seedkeeper') ? 0.75 : 1;
  const grew = [];
  for (const [key, c] of Object.entries(forest.cleared || {})) {
    if (day - c.day + 1 < respawn) continue;
    delete forest.cleared[key];
    if (c.farm) { delete forest.felled[key]; forest.gone ||= {}; forest.gone[key] = true; continue; }   // the farm: nothing regrows unless planted
    forest.regrow[key] = { stage: 'sapling', day, wood: c.wood };
    delete forest.felled[key];
    grew.push({ key, stage: 'sapling' });
  }
  const stepDays = (wood, stage) => {
    const r = data.trees?.[wood]?.regrow; if (!r) return Infinity;
    return Math.max(1, Math.round((stage === 'seed' ? r.seedToSapling : stage === 'sapling' ? r.saplingToYoung : r.youngToMature) * fast));
  };
  for (const [key, g] of Object.entries(forest.regrow)) {
    const wood = g.wood || 'oak';
    if (g.stage === 'mature') continue;
    if (day - g.day + 1 >= stepDays(wood, g.stage)) { g.stage = STAGES[STAGES.indexOf(g.stage) + 1]; g.day = day; grew.push({ key, stage: g.stage }); }
  }
  for (const p of forest.planted) {
    if (p.stage === 'mature') continue;
    if (day - p.day + 1 >= stepDays(p.wood, p.stage)) { p.stage = p.stage === 'seed' ? 'sapling' : STAGES[STAGES.indexOf(p.stage) + 1]; p.day = day; grew.push({ key: p.key, stage: p.stage }); }
  }
  for (const [key, h] of Object.entries(forest.hits)) if (h.day <= day) delete forest.hits[key];
  return { grew };
}

/** What the renderer and the context button need within `r` metres of [x, z]. Keys carry their position. */
export function forestView(forest, near = null, r = 80) {
  const pos = k => { const m = /^t(-?\d+)_(-?\d+)$/.exec(k); return m ? [+m[1] / 10, +m[2] / 10] : null; };
  const within = k => { if (!near) return true; const p = pos(k); return p && Math.hypot(p[0] - near[0], p[1] - near[1]) <= r; };
  const felled = [...new Set([...Object.keys(forest.felled), ...Object.keys(forest.gone || {})])].filter(k => !forest.stumps[k] && !forest.regrow[k] && within(k));
  const stumps = Object.entries(forest.stumps).filter(([k]) => within(k)).map(([k, s]) => ({ key: k, at: pos(k), size: s.size, wood: s.wood }));
  const regrowing = Object.entries(forest.regrow).filter(([k]) => within(k)).map(([k, g]) => ({ key: k, at: pos(k), stage: g.stage }));
  const planted = forest.planted.filter(p => !near || Math.hypot(p.at[0] - near[0], p.at[1] - near[1]) <= r).map(p => ({ key: p.key, at: p.at.slice(), wood: p.wood, stage: p.stage }));
  const hits = Object.entries(forest.hits).filter(([k]) => within(k)).map(([k, h]) => ({ key: k, n: h.n }));
  const struck = Object.entries(forest.struck || {}).filter(([k]) => within(k)).map(([k, s]) => ({ key: k, at: pos(k), season: s.season, year: s.year }));
  return { felled, stumps, regrowing, planted, hits, struck };
}

// ------------------------------------------------------------------ the woodpile
const seasonDays = (data, perks) => (perk(perks, 'seasoner') ? 4 : tune(data, 'forest.seasonDays', 7));
const piecesOf = (data, wood) => data.trees?.[wood]?.firewood?.pieces ?? tune(data, 'forest.piecesPerLog', 4);
export const pileTotal = pile => pile.batches.reduce((a, b) => a + b.n, 0);

/** Split one log at the chopping block: tools.maulSwings.<tier> swings, its pieces go on the pile green (dated today). */
export function splitLog(pile, logItem, { data, tier = 'basic', day = 0, energyPerSwing = 2, perks = null }) {
  const it = itemOf(data, logItem);
  if (!it?.tags?.includes('log')) return { ok: false, why: "That isn't a log" };
  const wood = it.wood || 'oak';
  const pieces = piecesOf(data, wood);
  if (pileTotal(pile) + pieces > pile.capacity) return { ok: false, why: 'The woodpile is full' };
  const swings = maulSwings(data, tier);
  const dry = !!data.trees?.[wood]?.dry;
  const b = pile.batches.find(x => x.wood === wood && x.day === day && !!x.dry === dry);
  if (b) b.n += pieces; else pile.batches.push({ wood, n: pieces, day, ...(dry ? { dry: true } : {}) });
  return { ok: true, pieces, swings, energy: swings * energyPerSwing * (perk(perks, 'light_swing') ? 0.7 : 1), xp: 1 };
}

const isSeasoned = (b, day, data, perks) => b.dry || day - b.day >= seasonDays(data, perks);

/** The woodpile card: "Seasoned 120 · Drying 48 (ready Thursday)" — numbers only; the UI words the day. */
export function pileView(pile, day, data, perks = null) {
  let seasoned = 0, drying = 0, ready = null;
  for (const b of pile.batches) {
    if (isSeasoned(b, day, data, perks)) seasoned += b.n;
    else { drying += b.n; const r = b.day + seasonDays(data, perks); ready = ready == null ? r : Math.min(ready, r); }
  }
  const total = seasoned + drying;
  return { seasoned, drying, ready, capacity: pile.capacity, total, steps: Math.min(10, Math.ceil((total / pile.capacity) * 10)) };
}

/** Take n pieces: seasoned first (oldest first) when `seasoned` is true, green only when false, any when null. */
function takePieces(pile, n, day, data, perks, { seasoned = null, cls = null } = {}) {
  const ok = b => (seasoned == null || isSeasoned(b, day, data, perks) === seasoned) && (!cls || classOf(data, b.wood) === cls);
  const order = pile.batches.filter(ok).sort((a, b) => a.day - b.day);
  if (order.reduce((a, b) => a + b.n, 0) < n) return null;
  const got = [];
  let left = n;
  for (const b of order) { if (!left) break; const k = Math.min(left, b.n); b.n -= k; left -= k; got.push({ wood: b.wood, n: k }); }
  pile.batches = pile.batches.filter(b => b.n > 0);
  return got;
}
const classOf = (data, wood) => { const c = data.trees?.[wood]?.class; return c === 'dry' ? 'light' : c || 'hardwood'; };

/** Bundle 10 pieces of one wood class (the class with the most pieces of the wanted kind) → the bundle item. */
export function takeBundle(pile, data, day, { seasoned = true, perks = null, cls = null } = {}) {
  const tally = {};
  for (const b of pile.batches) if (isSeasoned(b, day, data, perks) === seasoned) tally[classOf(data, b.wood)] = (tally[classOf(data, b.wood)] || 0) + b.n;
  const pick = cls || Object.entries(tally).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0];
  if (!pick || (tally[pick] || 0) < 10) return { ok: false, why: seasoned ? 'Not 10 seasoned pieces yet' : 'Not 10 green pieces' };
  takePieces(pile, 10, day, data, perks, { seasoned, cls: pick });
  return { ok: true, item: `bundle_${pick}_${seasoned ? 'seasoned' : 'green'}` };
}

/**
 * Step 8: a lit stove burns heat.seasonedPerNight seasoned pieces (or heat.greenPerNight green ones). Warm house (−30 %)
 * and a kindling bundle (halves it) lower it. A warm night = Warm start tomorrow. Nothing is lost on a cold night.
 */
export function stoveNight(pile, day, data, { perks = null, kindling = false, lit = true, extraStoves = 0 } = {}) {
  if (!lit) return { warm: false, used: null };
  const cut = (perk(perks, 'warm_house') ? 0.7 : 1) * (kindling ? 0.5 : 1);
  const seasonedNeed = Math.ceil(tune(data, 'heat.seasonedPerNight', 6) * cut) + extraStoves * 4;
  const greenNeed = Math.ceil(tune(data, 'heat.greenPerNight', 10) * cut) + extraStoves * 4;
  if (takePieces(pile, seasonedNeed, day, data, perks, { seasoned: true })) return { warm: true, used: { seasoned: seasonedNeed } };
  if (takePieces(pile, greenNeed, day, data, perks, { seasoned: false })) return { warm: true, used: { green: greenNeed } };
  return { warm: false, used: null, why: 'Not enough firewood' };
}

/** Seasoned bundles fetch more when it is cold (green ones never do). */
export function bundleSeasonMul(data, id, season) {
  const it = itemOf(data, id);
  if (!it?.seasonal) return 1;
  if (season === 'autumn') return tune(data, 'forest.autumnMul', 1.4);
  if (season === 'winter') return tune(data, 'forest.winterMul', 1.8);
  return 1;
}

/**
 * A lightning strike on the farm (B14). strike = { at: [x, z] } (weather-day lightningPlan cells → a point); trees =
 * [{ key, species, at }] near it; rods = [[x, z]…]; on = Settings → Game "Lightning may hit fruit trees" AND tuning
 * weather.lightningFruitTrees. A fruit tree loses this season's fruit (it lives); a rod within weather.rodRadius saves
 * it. Other trees only get scorched (a look); open ground just gets a flash.
 */
export function lightningStrike(forest, { at, trees = [], rods = [], on = true, season, year, data }) {
  const R = tune(data, 'weather.rodRadius', 10);
  const nearest = trees.filter(t => treeState(forest, t.key) === 'standing').map(t => ({ ...t, d: Math.hypot(t.at[0] - at[0], t.at[1] - at[1]) })).sort((a, b) => a.d - b.d)[0];
  if (!nearest || nearest.d > 12) return { hit: false, kind: 'ground', at };
  if (rods.some(([x, z]) => Math.hypot(x - nearest.at[0], z - nearest.at[1]) <= R)) return { hit: false, kind: 'rod', saved: nearest.key, at: rods.find(([x, z]) => Math.hypot(x - nearest.at[0], z - nearest.at[1]) <= R) };
  const fruit = !!woodOf(data, nearest.species)?.row?.fruit;
  if (fruit && !on) return { hit: false, kind: 'ground', at };
  forest.struck ||= {};
  forest.struck[nearest.key] = { season, year, fruit };
  return { hit: true, kind: fruit ? 'fruit_tree' : 'tree', key: nearest.key, at: nearest.at, lostFruit: fruit };
}

// ------------------------------------------------------------------ fruit trees (PLAN §2.3 "Orchard", G4)
/**
 * The fruit a fruit tree holds today. tree = { key, species, stage?, planted? } (a ground / dressing / planted row);
 * ctx = { data, absDay, season, day (1..28), year }. One fruit a day in its season (trees.json fruit.fruitPerDay), up to
 * fruit.fruitCap waiting; picking empties it. A tree lightning struck this season (forest.struck, B14) holds nothing
 * until next season. Quality: a tier a year (an old farm tree starts Fair in year 1, Prize from year 4).
 * → { item, n, q, why? } (n 0 with a reason when there is none) | null (not a fruit tree)
 */
export function fruitOn(forest, tree, { data, absDay, season, day, year }) {
  const w = woodOf(data, tree?.species);
  if (!w?.row?.fruit) return null;
  const f = w.row.fruits?.[tree.species] || w.row.fruits?.[w.row.kit?.species?.[0]];
  if (!f) return null;
  const q = Math.min(3, Math.max(0, tree.planted ? Math.floor((absDay - (tree.plantedDay ?? absDay)) / 112) : year - 1));
  const none = why => ({ item: f.item, n: 0, q, why, season: f.season });
  if (tree.stage && tree.stage !== 'mature') return none('Not old enough to fruit');
  if (treeState(forest, tree.key) !== 'standing') return none('Nothing to pick');
  if (f.season !== season) return none(`Fruits in ${f.season}`);
  const s = forest.struck?.[tree.key];
  if (s && s.season === season && s.year === year) return none('Lightning took its fruit this season');
  const seasonStart = absDay - (day - 1);
  const from = Math.max(seasonStart, (forest.fruit?.[tree.key]?.picked ?? -1) + 1);
  const n = Math.min(w.row.fruitCap ?? 3, Math.max(0, absDay - from + 1) * (w.row.fruitPerDay ?? 1));
  return n > 0 ? { item: f.item, n, q, season: f.season } : none('Picked today: more tomorrow');
}

/** Pick everything waiting → { ok, why?, items: [{ item, q, n }], xp } (Farming XP: max(1, base / 15) a fruit, as crops). */
export function pickFruit(forest, tree, ctx) {
  const r = fruitOn(forest, tree, ctx);
  if (!r) return { ok: false, why: 'Not a fruit tree' };
  if (!r.n) return { ok: false, why: r.why };
  (forest.fruit ||= {})[tree.key] = { picked: ctx.absDay };
  const base = itemOf(ctx.data, r.item)?.base || 0;
  return { ok: true, items: [{ item: r.item, q: r.q, n: r.n }], xp: r.n * Math.max(1, Math.round(base / 15)) };
}
