// Shared by the sim tests.
import { readFileSync } from 'node:fs';
import { createSim } from '../../js/sim/index.js';
import { DATA_FILES } from '../../js/sim/data.js';
import { fakeTown } from '../../js/sim/fake-town.js';

export const dataDir = new URL('../../data/', import.meta.url);
export function loadData() {
  return Object.fromEntries(DATA_FILES.map(f => [f, JSON.parse(readFileSync(new URL(`${f}.json`, dataDir), 'utf8'))]));
}
export const town = fakeTown();
export const newSim = (seed = 1, data = loadData(), t = town) => createSim({ seed, data, town: t });
export const ticksFor = (sim, days) => Math.round(days * sim.clock.ticksPerDay);
export function run(sim, ticks, each = null) {
  for (let i = 0; i < ticks; i++) { sim.tick(each ? each(i) || [] : []); }
}
export const sum = list => list.reduce((a, b) => a + b, 0);

export { problems, createStuckWatch } from '../../js/sim/audit.js';
