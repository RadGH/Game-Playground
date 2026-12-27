// Shared by the node tests: the data files, a fresh simulation, and small ways to stage a scene.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createSim } from '../js/sim/sim.js';
import { W, G, SUB, SW } from '../js/sim/defs.js';
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const J = n => JSON.parse(readFileSync(join(ROOT, 'data', n), 'utf8'));
export const data = () => ({ materials: J('materials.json'), pieces: J('pieces.json'), upgrades: J('upgrades.json') });
export const tuning = () => { const t = {}; for (const [k, e] of Object.entries(J('tuning.json'))) if (e && typeof e.value === 'number') t[k] = e.value; return t; };
export const newSim = (o = {}) => createSim({ data: data(), tuning: { ...tuning(), ...(o.tuning || {}) }, seed: o.seed ?? 1, save: o.save });
/** Run for some seconds with the stick held; `each(sim)` returning false stops early. Returns every event. */
export function run(sim, secs, ix = 0, iy = 0, each = null) { sim.setInput(ix, iy); const evs = []; for (let i = 0; i < Math.round(secs * 30); i++) { for (const e of sim.step()) evs.push(e); if (each && each(sim) === false) break; } sim.setInput(0, 0); return evs; }
export const cell = (x, y) => y * W + x;
/** Plenty of everything, every upgrade tier open, signal everywhere: for tests of one piece. */
export function rich(sim, { signal = true } = {}) { const h = sim.S.hq; h.credits = 1e7; h.level = 6; for (const l of sim.D.lumps) if (l) h.stock[l.key] = 9999; for (const k of ['sorter', 'splitter', 'tube', 'breaker', 'cutter', 'charges', 'heavy']) h.up[k] = 1; if (signal) { sim.S.hq.up.aerial = 0; sim.rig.signal(); sim.S.sig.fill(1); } }
/** Open a box of tiles (no lumps, no gravel falls). */
export function carve(sim, x0, y0, x1, y1) { const S = sim.S; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = y * W + x; S.tile[c] = 0; S.ore[c] = 0; S.rich[c] = 0; sim.rig.refresh(c); } }
/** Fill a box with one rock (and ore). */
export function fill(sim, x0, y0, x1, y1, rock, ore = null, n = 4) { const S = sim.S; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = y * W + x; S.tile[c] = sim.D.rockId[rock]; S.ore[c] = ore ? sim.D.lumpId[ore] : 0; S.rich[c] = ore ? n : 0; sim.rig.refresh(c); } }
/** Drop a lump into the top-middle of a tile. */
export function drop(sim, x, y, kind = 'copper', cx = 1, cy = 0) { return sim.spawn((y * SUB + cy) * SW + x * SUB + cx, sim.D.lumpId[kind]); }
/** Lumps lying in a box of tiles. */
export function lumpsIn(sim, x0, y0, x1, y1) { let n = 0; const S = sim.S; for (let sy = y0 * SUB; sy < (y1 + 1) * SUB; sy++) for (let sx = x0 * SUB; sx < (x1 + 1) * SUB; sx++) if (S.lk[sy * SW + sx]) n++; return n; }
export const put = (sim, x, y) => { const m = sim.S.m; m.x = m.fx = x; m.y = m.fy = y; m.p = 1; m.mode = 'idle'; m.falls = 0; };
export { W, G };
