// Shared helpers for the M3 (economy) node tests: a flat test base, painting outcrops, running ticks.
import { loadData } from '../tools/lib-data.mjs';
import { createSim } from '../js/sim/index.js';
import { cell } from '../js/world/grid.js';

export const data = () => loadData();

/**
 * A flat grass base, `size` cells square, HQ in the middle (or at `hq`), everything seen. `edit(d)` may change the
 * data first (odd-knob tests). `stock` replaces the landing stock.
 */
export function flat({ size = 512, edit = null, stock = null, hq = null, seed = 3, mat = 'grass' } = {}) {
  const d = loadData();
  if (stock) d.balance.start.stock = stock;
  if (edit) edit(d);
  const sim = createSim(d, { seed, W: size, H: size, blank: mat, noHq: true });
  const at = hq || [size >> 1, size >> 1];
  const r = sim.buildings.place('hq', at[0], at[1], { free: true, instant: true });
  if (!r.ok) throw new Error(r.why);
  sim.world.g.fog.fill(1); // the whole test map has been seen
  sim.updateFog();
  sim.drainEvents();
  return sim;
}

/** Paint a disc of material `mat` (an ore holds `amt` per cell). Marks it as an outcrop the survey knows. */
export function paintOre(sim, x, y, r, mat = 'ore_copper', amt = 2, { outcrop = true } = {}) {
  const { g, M } = sim.world;
  let n = 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r) continue;
    g.set(x + dx, y + dy, cell(M.id[mat], M.ambient, amt, 0)); n++;
  }
  if (outcrop) {
    const res = { ore_copper: 'copper_ore', ore_iron: 'iron_ore', ore_coal: 'coal', ore_stone: 'stone', ore_sand: 'sand' }[mat];
    const o = { id: 900 + sim.survey.outcrops.length, res, x, y, r, cells: n, known: true, remaining: 0, start: 0, dirty: true, worked: false };
    sim.survey.outcrops.push(o);
    o.remaining = sim.survey.count(o); o.start = o.remaining; o.dirty = false;
  }
  sim.routeVer++;
  return n;
}

export function paint(sim, x0, y0, x1, y1, mat) {
  const { g, M } = sim.world;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.set(x, y, cell(M.id[mat], M.hot[M.id[mat]] || M.ambient, 0, 0));
  sim.routeVer++;
}

export function run(sim, n, until = null) { for (let i = 0; i < n; i++) { sim.step(); if (until && until(sim)) return i + 1; } return n; }

/** Place a building or throw with the sim's reason. Builds it at once when `instant`; `free` skips the cost/unlock/fog checks (placement rules are tested through canPlace). */
export function put(sim, type, x, y, { instant = false, free = true } = {}) {
  const r = sim.buildings.place(type, x, y, { instant, free });
  if (!r.ok) throw new Error(`${type} at ${x},${y}: ${r.why}`);
  return r.b;
}

export const hqOf = (sim) => sim.ents.list('building').find((b) => b.type === 'hq');
export const stock = (sim, r) => sim.stores.baseStock()[r] || 0;
export const hqStock = (sim, r) => sim.stores.stock(sim.stores.hqPool(), r);
