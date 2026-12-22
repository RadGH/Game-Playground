// Loads the game's data the way the worker does, for node tests and tools.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const GAME = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => JSON.parse(readFileSync(join(GAME, p), 'utf8'));
export function loadData() { return { buildings: read('data/buildings.json'), ages: read('data/ages.json'), transit: read('data/transit.json') }; }
export function loadTuning(over = {}) {
  const spec = read('data/tuning.json'), T = {};
  for (const [k, e] of Object.entries(spec)) if (!k.startsWith('_') && e && typeof e.value === 'number') T[k] = e.value;
  return { ...T, ...over };
}
