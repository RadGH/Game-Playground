// A small fake world for physics tests: flat ground at y=0 with optional hills, mud strip and objects.
import RAPIER from '../../../vendor/rapier/rapier.mjs';
import { readFileSync } from 'node:fs';
import { createPhysics } from '../js/phys/physics.js';

await RAPIER.init();
export { RAPIER };
export const VEHICLES = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url))).vehicles;
export const vdef = id => VEHICLES.find(v => v.id === id);

export const SURF = {
  grass: { id: 0, name: 'grass', grip: 1.0, sink: 0, drag: 1.0, rut: 0.15 },
  mud: { id: 2, name: 'mud', grip: 0.55, sink: 0.12, drag: 2.6, rut: 1 },
  ice: { id: 8, name: 'ice', grip: 0.25, sink: 0, drag: 0.9, rut: 0.05 },
};

export function fakeWorld({ size = 512, cell = 2, hill = null, mud = null, ice = null, objects = [] } = {}) {
  const dim = size / cell + 1, half = size / 2;
  const heights = new Float32Array(dim * dim);
  for (let j = 0; j < dim; j++) for (let i = 0; i < dim; i++) {
    const x = -half + i * cell, z = -half + j * cell;
    heights[j * dim + i] = hill ? hill(x, z) : 0;
  }
  const w = {
    size, cell, dim, heights, objects, waterLevel: -100,
    heightAt(x, z) {
      const fi = (x + half) / cell, fj = (z + half) / cell;
      const i = Math.max(0, Math.min(dim - 2, Math.floor(fi))), j = Math.max(0, Math.min(dim - 2, Math.floor(fj)));
      const u = fi - i, v = fj - j, h = heights;
      return (h[j * dim + i] * (1 - u) + h[j * dim + i + 1] * u) * (1 - v) + (h[(j + 1) * dim + i] * (1 - u) + h[(j + 1) * dim + i + 1] * u) * v;
    },
    surfaceAt(x, z) {
      if (mud && x > mud[0] && x < mud[1]) return SURF.mud;
      if (ice && x > ice[0] && x < ice[1]) return SURF.ice;
      return SURF.grass;
    },
    waterAt() { return null; },
  };
  return w;
}

export function makePhys(opts) { const world = fakeWorld(opts); return createPhysics(RAPIER, world); }
export function run(phys, seconds, each) { const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) { each?.(i / 60); phys.tick(); } }
