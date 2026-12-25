// Node helpers: the game's data files + a sim, the way the worker builds them (no Lingo / Name Forge unless asked).
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../shared/tune.js';
import { createSim } from '../js/sim/sim.js';
import { W, D, H, GROUND, idx, xOf, yOf, zOf } from '../js/sim/consts.js';

const read = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
export function loadData() { return { races: read('races'), rooms: read('rooms'), furniture: read('furniture'), thoughts: read('thoughts'), talk: read('talk'), events: read('events'), artefacts: read('artefacts'), fame: read('fame') }; }
export function tuning(over = {}) { const T = makeTuning(read('tuning')); return Object.assign(T, over); }
export function newSim({ seed = 7, mode = 'calm', T = {}, data = loadData() } = {}) { const sim = createSim(data, tuning(T)); sim.newGame({ seed, race: 'dwarf', mode, name: 'Testhold' }); return sim; }
export const run = (sim, n) => { for (let i = 0; i < n; i++) sim.step(); };

/** A box of mountain cells on one level, just north of the wagon (the mountain face). */
export function mountainBox(S, w = 6, d = 4) {
  const wx = xOf(S.g.spots.wagon), y = GROUND;
  // walk north from the wagon until we hit rock at ground level
  let z = zOf(S.g.spots.wagon); while (z > 0 && !S.g.mat[idx(wx, y, z)]) z--;
  const cells = []; for (let dz = 0; dz < d; dz++) for (let dx = -Math.floor(w / 2); dx < Math.ceil(w / 2); dx++) { const c = idx(wx + dx, y, z - dz); if (S.g.mat[c]) cells.push(c); }
  return cells;
}
export { W, D, H, GROUND, idx, xOf, yOf, zOf };
