// Far Wilds — the rules: Oathwild's rules engine booted as it is (27 classes, 221 spells, talents, combat, monsters,
// items, affixes — imported from prototypes/oathwild/js/rules, never copied), with Far Wilds' own data beside it and two
// overlays laid on it in memory (the data files are never changed):
//   * every class open from the start (F0: all 27 can be picked; Oathwild opens most of them by play)
//   * a level table with no real ceiling: Oathwild's XP for levels 1-10, then each level needs `xpStepGrowth` × more
// Pure apart from reading files (fetch in a browser, fs under Node), like Oathwild's js/rules/boot.js.
//
//   const { rules, D } = await bootFarWilds({ seed, T })     D = { bands, loadouts, T }
import { bootRules } from '../../../oathwild/js/rules/boot.js';
import { makeTuning } from '../../../../shared/tune.js';

export const FW_FILES = { bands: '../../data/bands.json', loadouts: '../../data/loadouts.json', tuning: '../../data/tuning.json' };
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
  return rules;
}

export async function bootFarWilds({ seed = 7, T = null } = {}) {
  const [rules, data] = await Promise.all([bootRules({ seed }), loadFarWildsData()]);
  const D = { bands: data.bands, loadouts: data.loadouts, T: T || makeTuning(data.tuning, { game: 'farwilds' }) };
  return { rules: wrapRules(rules, D), D };
}
