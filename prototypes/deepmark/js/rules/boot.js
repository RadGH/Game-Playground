// Deepmark — the rules: Oathwild's rules engine booted as it is (classes, spells, combat, monsters, items, affixes,
// uniques — imported, never copied), with Deepmark's own data laid beside it and two small overlays in memory:
//   * the level table (data/levels.json: Oathwild's XP for 1-10, a higher cap)
//   * the rank layer (js/rules/ranks.js): Oathwild's castRow asks `rules.rankLayer` for the final row of every cast
// Pure apart from reading files (fetch in a browser, fs under Node), like Oathwild's js/rules/boot.js.
//
//   const R = await bootDeepmark({ seed })   → { rules, D }   rules = Oathwild's engine, D = Deepmark's data by key
import { bootRules } from '../../../oathwild/js/rules/boot.js';
import { installRankLayer } from './ranks.js';
import { installBossMonsters } from './bosses.js';
import { installLateGear } from './late-gear.js';

export const DEEPMARK_FILES = {
  slots: '../../data/slots.json',
  pools: '../../data/loot-pools.json',
  tiers: '../../data/affix-tiers.json',
  trees: '../../data/skill-trees.json',
  ranks: '../../data/ranks.json',
  world: '../../data/world.json',
  themes: '../../data/dungeon-themes.json',
  levels: '../../data/levels.json',
  wants: '../../data/class-wants.json',
  enchanting: '../../data/enchanting.json',
  bosses: '../../data/bosses.json',
  quests: '../../data/quests.json',
  lateGear: '../../data/late-gear.json',
};

export async function readJson(url) {
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`deepmark data ${url} -> HTTP ${r.status}`);
  return r.json();
}

/** Deepmark's own data files by key (fresh objects every call). */
export async function loadDeepmarkData(read = readJson) {
  const out = {};
  await Promise.all(Object.entries(DEEPMARK_FILES).map(async ([k, p]) => { out[k] = await read(new URL(p, import.meta.url)); }));
  return out;
}

/** Lay Deepmark's overlays on a freshly booted Oathwild engine (exported for tests that boot their own). */
export function wrapRules(rules, D) {
  // the level table: Oathwild's row keeps every other field (kill XP, level gap, group share, respec prices)
  rules.data.levels = { ...rules.data.levels, cap: D.levels.cap, xpToReach: [...D.levels.xpToReach] };
  // (round D14) Deepmark has no smith's repair, so a fall wears nothing: Oathwild's respawn took 10 of 100 durability off every
  // worn piece (a party member rising in a dungeon went through it on the room's copy of the hero) and a piece at 0 gives nothing
  rules.data.inventory = { ...rules.data.inventory, durability: { ...rules.data.inventory.durability, respawnLoss: 0 } };
  // (round D16, a real act-1 run on a phone) the flask fills from the spare draughts sooner out of a fight: Oathwild's 30 s a
  // sip suits a walk between camps; here the next pack is ten steps on, and a new hero fell twice in the first cellar with
  // an empty flask and four spares in the bag (world.json flask.refillSeconds; the sip's 30 s cooldown in a fight is Oathwild's)
  if (D.world.flask?.refillSeconds && rules.data.combat?.potion) rules.data.combat = { ...rules.data.combat, potion: { ...rules.data.combat.potion, refillSeconds: D.world.flask.refillSeconds } };
  installRankLayer(rules, D);
  installLateGear(rules, D);                     // round D5: shoulders / waist / wrists / back / trinket bases + Oathwild's slot and Tabard hooks
  installBossMonsters(rules, D);                 // round D5: the act boss's row + its first phase's specials, in memory
  rules.deepmark = D;
  return rules;
}

export async function bootDeepmark({ seed = 7 } = {}) {
  const [rules, D] = await Promise.all([bootRules({ seed }), loadDeepmarkData()]);
  return { rules: wrapRules(rules, D), D };
}
