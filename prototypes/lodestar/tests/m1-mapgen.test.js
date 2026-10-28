// M1 map generator: 50 seeds — every land area reachable on foot from the HQ spot, the river is one
// long chain with at least two fords, outcrops are where they should be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../tools/lib-data.mjs';
import { createWorld } from '../js/world/world.js';
import { floodWalk, walkable } from '../js/world/edges.js';
import { EDGE } from '../js/world/grid.js';

const data = loadData();
const SEEDS = Array.from({ length: 50 }, (_, i) => 1000 + i * 7919);

test('50 seeds: every walkable cell is reachable from the HQ spot; the river crosses the map with ≥ 2 fords', () => {
  for (const seed of SEEDS) {
    const w = createWorld(data, { seed, size: 'small' });
    const { g, M, meta } = w;
    // reachability, measured independently of the generator's own fixer
    const seen = floodWalk(g, M, meta.hq.x, meta.hq.y);
    let lost = 0, land = 0;
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) {
      if (!walkable(M, g.cells[g.idx(x, y)])) continue;
      land++;
      if (!seen[y * g.W + x]) lost++;
    }
    assert.equal(lost, 0, `seed ${seed}: ${lost} of ${land} walkable cells cannot be reached from the HQ`);
    // HQ spot is open land
    assert.ok(walkable(M, g.get(meta.hq.x, meta.hq.y)), `seed ${seed}: HQ on open land`);
    // the river runs edge to edge
    const pts = meta.river.pts;
    const a = pts[0], b = pts[pts.length - 1];
    const spans = meta.river.vertical ? a[1] <= 0 && b[1] >= g.H - 1 : a[0] <= 0 && b[0] >= g.W - 1;
    assert.ok(spans, `seed ${seed}: river runs from one map edge to the other`);
    // fords: walk straight across each one, never stepping in deep water
    assert.ok(meta.fords.length >= 2, `seed ${seed}: ${meta.fords.length} fords`);
    for (const f of meta.fords) {
      let deep = 0, wet = 0;
      for (let s = -f.half; s <= f.half; s++) {
        const x = Math.round(f.x + f.nx * s), y = Math.round(f.y + f.ny * s);
        if (!g.inside(x, y)) continue;
        const c = g.get(x, y);
        if (!walkable(M, c)) deep++;
        if (M.water[c & 255]) wet++;
      }
      assert.equal(deep, 0, `seed ${seed}: ford at ${f.x},${f.y} has a blocked cell on the crossing`);
      assert.ok(wet > 0, `seed ${seed}: ford at ${f.x},${f.y} is in the river`);
    }
  }
});

test('the home map has every feature the plan lists', () => {
  const w = createWorld(data, { seed: 4242, size: 'normal' });
  const { g, M, meta } = w;
  const counts = {};
  for (let i = 0; i < g.cells.length; i++) { const id = M.list[g.cells[i] & 255].id; counts[id] = (counts[id] || 0) + 1; }
  for (const id of ['grass', 'dry_grass', 'tree', 'sand', 'rock', 'ore_copper', 'ore_iron', 'ore_coal', 'ore_stone', 'ore_sand', 'crystal', 'shallow', 'deep', 'lava', 'cliff'])
    assert.ok(counts[id] > 0, `no ${id} on the map`);
  assert.ok(meta.lava.length >= 1 && meta.plateaus.length >= 1 && meta.lakes.length >= 1);
  // cliffs are edge cells (they block walking)
  let edges = 0;
  for (let i = 0; i < g.cells.length; i++) if (g.cells[i] & EDGE) edges++;
  assert.ok(edges > 100);
  // the four basics are near the HQ (surface outcrops you can see at the start)
  for (const res of data.mapgen.home.nearHq) {
    const near = meta.outcrops.filter((o) => o.res === res && Math.hypot(o.x - meta.hq.x, o.y - meta.hq.y) <= data.mapgen.home.nearHqR[1] + 5);
    assert.ok(near.length >= 1, `${res} outcrop near the HQ`);
  }
  // ore cells hold a limited amount
  for (const o of meta.outcrops) assert.ok(o.cells > 0, `${o.res} outcrop has ore cells`);
});

test('same seed, same map; different seed, different map', () => {
  const a = createWorld(data, { seed: 77, size: 'small' }).hash();
  const b = createWorld(data, { seed: 77, size: 'small' }).hash();
  const c = createWorld(data, { seed: 78, size: 'small' }).hash();
  assert.equal(a, b);
  assert.notEqual(a, c);
});
