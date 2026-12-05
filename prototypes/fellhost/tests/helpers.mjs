// Shared loading for Fellhost's node tests: the real data files and Oathwild's rules (imported, as the game does).
import { readFile } from 'node:fs/promises';
import { makeTuning } from '../../../shared/tune.js';
import { loadRules } from '../js/rules.js';
const here = p => new URL(p, import.meta.url);
export const readJson = async p => JSON.parse(await readFile(here(p), 'utf8'));
let cached = null;
export async function setup() {
  if (cached) return cached;
  const [R, tuning] = await Promise.all([loadRules(), readJson('../data/tuning.json')]);
  const T = makeTuning(tuning);
  cached = { R, T, troops: R.troops, W: R.world };
  return cached;
}
export const rngOf = (seed = 1) => { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
