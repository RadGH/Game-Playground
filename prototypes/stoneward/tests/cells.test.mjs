// M1 — cell rules on the chunked, wrapping world.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateMacro } from '../js/planet/macro.js';
import { compileMaterials } from '../js/sim/materials.js';
import { createSim } from '../js/sim/sim.js';
import { BURN, STILL } from '../js/sim/cells.js';

const here = new URL('..', import.meta.url).pathname;
const M = compileMaterials(JSON.parse(readFileSync(here + 'data/materials.json')));
const macro = generateMacro({ seed: 7, width: 4096 });

function forestSpot(sim) {
  // find a chunk with lots of trees
  for (let cy = 6; cy < sim.chunksY - 6; cy++) for (let cx = 0; cx < sim.chunksX; cx++) {
    const c = sim.getChunk(cx, cy); let trees = 0;
    for (let i = 0; i < c.mat.length; i++) if (M.tree[c.mat[i]]) trees++;
    if (trees > 600) return { cx, cy };
  }
  throw new Error('no forest');
}

test('a fire spreads through a forest and burns trees down', () => {
  const sim = createSim({ macro, M });
  const { cx, cy } = forestSpot(sim);
  sim.setFocus([{ x0: cx - 2, y0: cy - 2, x1: cx + 2, y1: cy + 2 }]);
  const x = cx * 64 + 32, y = cy * 64 + 32;
  sim.order({ t: 'poke', kind: 'fire', x, y, r: 2 });
  for (let k = 0; k < 400; k++) sim.step();
  let burning = 0, charred = 0;
  for (let dy = -40; dy <= 40; dy++) for (let dx = -40; dx <= 40; dx++) {
    const p = sim.cell(x + dx, y + dy); if (!p) continue;
    if (p.c.flag[p.i] & BURN) burning++;
    if (p.c.mat[p.i] === M.id.charwood || p.c.ground[p.i] === M.id.ashfloor || p.c.ground[p.i] === M.id.scorched) charred++;
  }
  assert.ok(burning + charred > 60, `burning ${burning}, burnt ${charred}`);
});

test('the sea stays where it is (still water does not drain)', () => {
  const sim = createSim({ macro, M });
  let c = null;
  for (let cx = 0; cx < sim.chunksX && !c; cx++) { const k = sim.getChunk(cx, 20); let w = 0; for (const m of k.mat) if (m === M.id.water) w++; if (w > 3000) c = k; }
  const before = c.mat.filter(m => m === M.id.water).length;
  sim.wake(c);
  for (let k = 0; k < 50; k++) sim.step();
  assert.equal(c.mat.filter(m => m === M.id.water).length, before);
  assert.ok(c.flag.every((f, i) => c.mat[i] !== M.id.water || (f & STILL)));
});

test('lava runs downhill and cools to crust, then basalt', () => {
  const sim = createSim({ macro, M });
  const { cx, cy } = forestSpot(sim);
  sim.setFocus([{ x0: cx - 2, y0: cy - 2, x1: cx + 2, y1: cy + 2 }]);
  const x = cx * 64 + 20, y = cy * 64 + 20;
  // clear a patch and make a slope so the lava has somewhere to go
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 30; dx++) {
    const p = sim.cell(x + dx, y + dy); p.c.mat[p.i] = 0; p.c.ground[p.i] = M.id.rock; p.c.height[p.i] = 140 - dx;
  }
  sim.order({ t: 'poke', kind: 'lava', x, y, r: 2 });
  let reached = 0;
  for (let k = 0; k < 900; k++) { sim.step(); for (let dx = 4; dx <= 30; dx++) { const p = sim.cell(x + dx, y); if (p.c.mat[p.i] === M.id.lava || p.c.mat[p.i] === M.id.crust || p.c.ground[p.i] === M.id.basalt) reached = Math.max(reached, dx); } }
  assert.ok(reached >= 6, `lava went ${reached} cells downhill`);
});

test('a fire crosses the seam like anywhere else', () => {
  const sim = createSim({ macro, M });
  // a strip of grass with no trees across x = 0
  const y = 30 * 64 + 10;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -20; dx <= 20; dx++) {
    const p = sim.cell(dx, y + dy); p.c.mat[p.i] = 0; p.c.tall[p.i] = 0; p.c.ground[p.i] = M.id.grass; p.c.flag[p.i] = 0; p.c.temp[p.i] = 40;
  }
  sim.setFocus([{ x0: -1, y0: 29, x1: 1, y1: 31 }]);
  sim.wind = { x: 1, y: 0, strength: 0.6 };      // blowing east, so it runs across x = 0
  sim.order({ t: 'poke', kind: 'fire', x: -10, y, r: 1 });
  let crossed = false;
  for (let k = 0; k < 600 && !crossed; k++) { sim.step(); const p = sim.cell(6, y); crossed = !!(p.c.flag[p.i] & BURN) || p.c.ground[p.i] === M.id.scorched; }
  assert.ok(crossed, 'the fire reached x = 6 from x = -10');
});

test('same seed, same orders → same world', () => {
  const run = () => {
    const sim = createSim({ macro, M });
    const { cx, cy } = forestSpot(sim);
    sim.setFocus([{ x0: cx - 1, y0: cy - 1, x1: cx + 1, y1: cy + 1 }]);
    sim.order({ t: 'poke', kind: 'fire', x: cx * 64 + 30, y: cy * 64 + 30 });
    for (let k = 0; k < 150; k++) sim.step();
    const c = sim.getChunk(cx, cy); let h = 0; for (let i = 0; i < c.mat.length; i++) h = (h * 31 + c.mat[i] * 7 + c.flag[i] + c.ground[i] * 3) >>> 0; return h;
  };
  assert.equal(run(), run());
});
