// Shared setup for the node tests: real tuning + catalog, and a founded city on a guaranteed flat dry patch.
// (Not a test file itself: node --test only runs *.test.mjs.)
import { readFileSync } from 'node:fs';
import { useTuning, T } from '../js/sim/tuning.js';
import { useCatalog } from '../js/sim/catalog.js';
import { generateWorld } from '../js/sim/world.js';
import { newRegion, found } from '../js/sim/region.js';
import { level } from '../js/sim/terrain.js';
import { place, buildRoad, lineTiles } from '../js/sim/build.js';
import { solvePower } from '../js/sim/networks.js';

const here = new URL('../data/', import.meta.url);
export const TUNING = JSON.parse(readFileSync(new URL('tuning.json', here)));
export function freshTuning() { useTuning(TUNING); return T; }
freshTuning();
useCatalog(JSON.parse(readFileSync(new URL('catalog.json', here))));

/**
 * A founded city: an S×S flat dry patch at (x0, z0), the core at (x0+2, z0+2), a main road east along z0+3.
 * opts.comms: place a powered Comms Array beside the road. opts.money: override money.
 */
export function startCity({ seed = 12, comms = false, S = 40, money = null } = {}) {
  const world = generateWorld({ seed, cells: 8 });
  const wr = world.regions.find(r => r.span === 2 && r.land > 0.7) || world.regions.find(r => r.land > 0.7);
  const r = newRegion(world, wr);
  const N = r.size, x0 = 20, z0 = 20;
  for (let z = z0; z < z0 + S; z++) for (let x = x0; x < x0 + S; x++) { const i = z * N + x; r.ter.water[i] = 0; r.ter.deposit[i] = 0; }
  level(r.ter, x0, z0, S, S, 2);
  found(r, x0 + 2, z0 + 2);
  place(r, 'col-core', x0 + 2, z0 + 2);
  buildRoad(r, lineTiles(x0 + 5, z0 + 3, x0 + 34, z0 + 3));
  if (comms) { const q = place(r, 'col-comms', x0 + 6, z0 + 4); if (!q.ok) throw new Error(q.why); }
  if (money != null) r.money = money;
  solvePower(r);
  return { world, wr, r, x0, z0 };
}
