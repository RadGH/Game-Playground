// Shared by the node tests: the data files and a fresh simulation.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createSim } from '../js/sim/sim.js';
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const J = n => JSON.parse(readFileSync(join(ROOT, 'data', n), 'utf8'));
export const data = () => ({ materials: J('materials.json'), structures: J('structures.json'), town: J('town.json') });
export const tuning = () => { const t = {}; for (const [k, e] of Object.entries(J('tuning.json'))) if (e && typeof e.value === 'number') t[k] = e.value; return t; };
export const newSim = (o = {}) => createSim({ data: data(), tuning: { ...tuning(), ...(o.tuning || {}) }, seed: o.seed ?? 1, save: o.save });
/** Run the sim for some seconds with the stick held. */
export function run(sim, secs, mx = 0, my = 0, each = null) { sim.setInput(mx, my); const evs = []; for (let i = 0; i < Math.round(secs * 30); i++) { for (const e of sim.step()) evs.push(e); if (each && each(sim) === false) break; } sim.setInput(0, 0); return evs; }
/** Everything free and unlocked: for tests of one machine. */
export function rich(sim) { const t = sim.S.town; t.coins = 1e6; for (const k of Object.keys(t.stock)) t.stock[k] = 500; for (const p of sim.D.town.projects) t.built[p.key] = 1; for (const r of sim.D.town.recipes) t.off[r.key] = 1; }
