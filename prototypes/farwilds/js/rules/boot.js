// Far Wilds — the rules: Oathwild's rules engine booted as it is (27 classes, 221 spells, talents, combat, monsters,
// items, affixes — imported from prototypes/oathwild/js/rules, never copied), with Far Wilds' own data beside it and two
// overlays laid on it in memory (the data files are never changed):
//   * every class open from the start (F0: all 27 can be picked; Oathwild opens most of them by play)
//   * a level table with no real ceiling: Oathwild's XP for levels 1-10, then each level needs `xpStepGrowth` × more
// Pure apart from reading files (fetch in a browser, fs under Node), like Oathwild's js/rules/boot.js.
//
//   const { rules, D } = await bootFarWilds({ seed, T })     D = { bands, loadouts, towns, …, travel, T }
import { bootRules } from '../../../oathwild/js/rules/boot.js';
import { makeTuning } from '../../../../shared/tune.js';
import { installBosses } from './bosses.js';
import { installSets } from './sets.js';
import { installSpellcraft } from './spellcraft.js';
import { setTiers } from './gather.js';
import { castingLayer } from './casting.js';
import { freeLoadoutNodes } from './hero.js';

export const FW_FILES = { hazards: '../../data/hazards.json', bands: '../../data/bands.json', loadouts: '../../data/loadouts.json', tuning: '../../data/tuning.json', towns: '../../data/towns.json', achievements: '../../data/achievements.json', unlocks: '../../data/unlocks.json', bounties: '../../data/bounties.json', wilds: '../../data/wilds.json', travel: '../../data/travel.json', elites: '../../data/elites.json', sky: '../../data/sky.json', dungeons: '../../data/dungeons.json', bosses: '../../data/bosses.json', gather: '../../data/gather.json', crafting: '../../data/crafting.json', homestead: '../../data/homestead.json', sets: '../../data/sets.json', spellcraft: '../../data/spellcraft.json', corruption: '../../data/corruption.json', behave: '../../data/behave.json', seasons: '../../data/seasons.json', reputation: '../../data/reputation.json', events: '../../data/events.json', talk: '../../data/talk.json', shops: '../../data/shops.json', base: '../../data/base.json', casting: '../../data/casting.json', recolours: '../../../../model-library/data/recolours.json' };
/** How many levels the table holds: far past anything a hero reaches (the XP numbers stay finite and readable). */
export const LEVEL_ROWS = 400;

export async function readJson(url) {
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`far wilds data ${url} -> HTTP ${r.status}`);
  return r.json();
}

export async function loadFarWildsData(read = readJson) {
  const out = {};
  await Promise.all(Object.entries(FW_FILES).map(async ([k, p]) => { out[k] = await read(new URL(p, import.meta.url)); }));
  return out;
}

/** Oathwild's first ten levels, then each step `growth` × the one before, to LEVEL_ROWS. */
export function levelTable(oathwildTable, growth = 1.07, rows = LEVEL_ROWS) {
  const t = [...oathwildTable];
  let step = t[t.length - 1] - t[t.length - 2];
  while (t.length < rows) { step = Math.round(step * growth); t.push(t[t.length - 1] + step); }
  return t;
}

/** The overlays on a freshly booted Oathwild engine (exported for tests that boot their own). */
export function wrapRules(rules, D) {
  const T = D.T;
  const C = rules.data.classes.classes;
  for (const id of Object.keys(C)) C[id] = { ...C[id], open: true };
  const base = rules.data.levels.xpToReach.slice(0, 10);
  rules.data.levels = { ...rules.data.levels, cap: LEVEL_ROWS, xpToReach: levelTable(base, T.xpStepGrowth ?? 1.07) };
  rules.farwilds = D;
  // F1: Far Wilds' own spell power on every cast row (Oathwild's castRow hook; Oathwild sets none): its spells stop
  // growing past class level 10, the monsters here never do — see spellPower
  rules.rankLayer = (char, spellId, row) => castingLayer(D, rules, char, spellPower(D, char, row));   // (#354: js/rules/casting.js)
  return rules;
}

/**
 * Far Wilds' spell power (F1, tuned with tools/sim-fights.mjs): a spell's damage (`mult`) and its summons (`petPower`)
 * grow by `spellGrow` a level past `statLevel` (where the monsters start growing too), times the class's own `power`
 * (data/loadouts.json: the late classes Oathwild made as second classes are weaker on their own). Heals stay as they are
 * (they are shares of the hero's own health, which already grows). Returns a new row; Oathwild's data is untouched.
 */
export function spellPower(D, char, row) {
  const T = D.T, lv = char?.level || 1;
  const k = Math.pow(T.spellGrow ?? 1, Math.max(0, Math.min(400, lv - (T.statLevel ?? 10))));
  const cls = row.cls || char?.fw?.cls, own = (cls && D.loadouts.classes[cls]?.power) || 1;
  const low = lv <= (T.lowLevel ?? 3) ? (T.lowSpellPower ?? 1) : 1;
  const f = k * own * low;
  if (f === 1) return row;
  const out = { ...row };
  if (out.mult) out.mult *= f;
  if (out.petPower || out.summon || out.pet) out.petPower = (out.petPower || 1) * f;
  out.fwPower = Math.round(f * 1000) / 1000;
  return out;
}

export async function bootFarWilds({ seed = 7, T = null } = {}) {
  const [rules, data] = await Promise.all([bootRules({ seed }), loadFarWildsData()]);
  const D = { bands: data.bands, loadouts: data.loadouts, towns: data.towns, achievements: data.achievements, unlocks: data.unlocks, bounties: data.bounties, wilds: data.wilds, travel: data.travel, elites: data.elites, sky: data.sky, dungeons: data.dungeons, bosses: data.bosses, gather: data.gather, crafting: data.crafting, homestead: data.homestead, sets: data.sets, spellcraft: data.spellcraft, hazards: data.hazards, corruption: data.corruption, behave: data.behave, seasons: data.seasons, events: data.events, talk: data.talk, shops: data.shops, base: data.base, casting: data.casting, reputation: data.reputation, recolours: data.recolours.variants || {}, T: T || makeTuning(data.tuning, { game: 'farwilds' }) };
  setTiers(D.bands.rings.length);  // C1: a material tier per ring
  wrapRules(rules, D);
  freeLoadoutNodes(rules, D);     // C4: the loadout's given spells cost no talent points (the "-1 points" report)
  installBosses(rules, D);         // F3: the dragons' breath and the boss rows, in memory (js/rules/bosses.js)
  installSets(rules, D);           // F5: the biome sets laid into Oathwild's set rules (js/rules/sets.js)
  installSpellcraft(rules, D);     // F5: the crafted-spell slots + their hidden nodes (js/rules/spellcraft.js)
  return { rules, D };
}
