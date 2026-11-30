// Shared test setup: a world with a town, headless.
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { generateMacro } from '../js/planet/macro.js';
import { compileMaterials } from '../js/sim/materials.js';
import { createSim } from '../js/sim/sim.js';
import { addSystems } from '../js/sim/world-systems.js';

const here = fileURLToPath(new URL('..', import.meta.url));
export const load = f => JSON.parse(readFileSync(here + 'data/' + f));
const baseM = load('materials.json');
export const MATERIALS = { ...baseM, list: [...baseM.list, ...(baseM.extras || []).flatMap(f => load(f).list)] };
export const M = compileMaterials(MATERIALS);
import { mergeBuildings } from '../js/data.js';
const baseB = load('buildings.json');
export const BUILDINGS = mergeBuildings(baseB, (baseB.extras || []).map(load));

export function bestSite(macro) {
  let bi = 0; for (let i = 0; i < macro.site.length; i++) if (macro.site[i] > macro.site[bi]) bi = i;
  return { x: (bi % macro.mw + 0.5) * macro.macroCell, y: (Math.floor(bi / macro.mw) + 0.5) * macro.macroCell };
}

/** A sim with a founded town at the best landing site. */
export function townSim({ seed = 7, width = 4096 } = {}) {
  const macro = generateMacro({ seed, width });
  const sim = createSim({ macro, M });
  addSystems(sim, BUILDINGS);
  const s = bestSite(macro);
  const town = sim.order({ t: 'found', x: s.x, y: s.y, name: 'Testhold' });
  return { sim, town, macro };
}

export function days(sim, n) { for (let k = 0; k < n * sim.dayTicks; k++) sim.step(); }
