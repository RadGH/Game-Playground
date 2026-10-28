// Shared helpers for the M1 (cell world) node tests.
import { loadData } from '../tools/lib-data.mjs';
import { createWorld } from '../js/world/world.js';
import { BURN, SCORCH, WET } from '../js/world/grid.js';

export { BURN, SCORCH, WET };

/** Fresh parsed copy of the data files (safe to edit per test). */
export const data = () => loadData();

/** A flat test world of one material. `edit(d)` may change the data first (odd-knob tests). */
export function blank(mat, size = 256, edit = null, seed = 1) {
  const d = loadData();
  if (edit) edit(d);
  return createWorld(d, { W: size, H: size, blank: mat, seed });
}

/** Count cells in a box that pass fn(cell, x, y). */
export function count(w, x0, y0, x1, y1, fn) {
  let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (fn(w.g.get(x, y), x, y)) n++;
  return n;
}

export const matOf = (w, c) => w.M.list[c & 255].id;
/** Has this cell burned or is it burning? */
export const touchedByFire = (w, c) => (c & BURN) !== 0 || (c & SCORCH) !== 0 || ['scorched', 'ash'].includes(matOf(w, c));

export function run(w, n) { for (let i = 0; i < n; i++) w.step(); }
