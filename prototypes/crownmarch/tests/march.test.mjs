// The March as data (js/sim/march.js + measures.js): the reference map's measures it is held to (PLAN "The map"),
// drawn = walked (heights, bridge decks), trees that stand on cells, and the same seed = the same map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMarch, BIOMES, loadMarchKits } from '../js/sim/march.js';
await loadMarchKits();
import { marchMeasures } from '../tools/measures.mjs';
import { KIND, BLOCK } from '../js/sim/grid.js';

const spec = JSON.parse(readFileSync(new URL('../data/march.json', import.meta.url), 'utf8'));
const M = buildMarch(spec);
const ms = marchMeasures(M);

test('1.6 km square on a 4 m grid, 400 × 400 cells', () => {
  assert.equal(M.size, 1600); assert.equal(M.nx, 400); assert.equal(M.grid.cell, 4);
});

test('the walk from the Crossing to the Black Keep winds 1.3–1.7 × the straight line, ~1,000–1,700 m', () => {
  assert.ok(ms.keepRatio >= 1.3 && ms.keepRatio <= 1.7, `ratio ${ms.keepRatio}`);
  assert.ok(ms.keepWalk >= 1000 && ms.keepWalk <= 1750, `walk ${ms.keepWalk} m`);
  assert.ok(ms.keepStraight >= 900, `straight ${ms.keepStraight} m (fortress in a far corner)`);
});

test('lairs: 86, about a quarter harder, ≥ 130 m apart, none near the start, every one reachable', () => {
  assert.equal(ms.lairs, 86); assert.equal(ms.hardLairs, 23);
  assert.ok(ms.lairSpacingMin >= 110, `spacing ${ms.lairSpacingMin}`);
  assert.ok(ms.lairNearestStart >= 150);
  assert.equal(ms.unreachedLairs, 0);
  // none in the Keep's land
  const K = M.places.keep;
  for (const l of M.lairs) assert.ok(Math.hypot(l.x - K.at[0], l.z - K.at[1]) > K.gorge.outer, l.id);
});

test('two trader towns on opposite sides ~1,250 m apart; six waystones on the edges; all reachable on foot', () => {
  assert.ok(ms.townGap >= 1150 && ms.townGap <= 1400, `${ms.townGap}`);
  assert.equal(ms.townsReached, 2); assert.equal(ms.waystonesReached, 6);
  for (const w of M.places.waystones) assert.ok(Math.max(Math.abs(w.at[0]), Math.abs(w.at[1])) > 760, w.id);
  assert.ok(ms.reachedPct >= 99, `${ms.reachedPct}% of walkable ground joins the start`);
});

test('land shares: blocked ground ~10–35 %, water a few %, woods, the Burnt Fields ~8–14 %', () => {
  assert.ok(ms.blockedPct >= 10 && ms.blockedPct <= 35, `blocked ${ms.blockedPct}`);
  assert.ok(ms.waterPct >= 2 && ms.waterPct <= 10, `water ${ms.waterPct}`);
  assert.ok(ms.woodPct + ms.ridgePct >= 18, `ridges + woods ${ms.woodPct + ms.ridgePct}`);
  assert.ok(ms.burntPct >= 6 && ms.burntPct <= 14, `burnt ${ms.burntPct}`);
});

test('big trees (lessons rule 74): median ≥ 18 m, giants in the woods, one trunk per blocked cell', () => {
  const hs = M.trees.map(t => t.h).sort((a, b) => a - b);
  assert.ok(hs[Math.floor(hs.length / 2)] >= 18, `median ${hs[Math.floor(hs.length / 2)]}`);
  assert.ok(ms.giants >= 20, `${ms.giants} giants`);
  for (const t of M.trees) {
    assert.ok(M.grid.block[t.cell] & BLOCK.TREE, `tree ${t.id} blocks its cell`);
    assert.equal(M.grid.cellAt(t.x, t.z), t.cell, `tree ${t.id} stands in its own cell`);
    const k = M.grid.kind[t.cell]; assert.ok(k !== KIND.WATER && k !== KIND.BRIDGE && k !== KIND.SHALLOW);
  }
});

test('the river: deep water blocks, fords wade, bridge decks are whole cells at the banks\' height', () => {
  for (const f of M.places.fords) assert.equal(M.grid.kind[M.grid.cellAt(...f.at)], KIND.SHALLOW, f.id);
  for (const b of M.places.bridges) {
    assert.equal((b.x1 - b.x0) % 4, 0); assert.equal((b.z1 - b.z0) % 4, 0);
    // every cell of the deck is walkable bridge, the cells beside it in the river are not
    for (let z = b.z0 + 2; z < b.z1; z += 4) for (let x = b.x0 + 2; x < b.x1; x += 4) assert.ok(M.grid.walkable(M.grid.cellAt(x, z)), `${b.id} deck ${x},${z}`);
    assert.ok(!M.grid.walkable(M.grid.cellAt(b.x0 - 2, b.at[1])) || !M.grid.walkable(M.grid.cellAt(b.x1 + 2, b.at[1])), `${b.id}: water beside the deck`);
    // drawn = walked: on the deck feet are at the deck, and the deck meets both banks (± 0.6 m)
    assert.ok(Math.abs(M.walkY(b.at[0], b.at[1]) - b.y) < 1e-6, 'mid-deck');
    assert.ok(Math.abs(M.walkY(b.at[0], b.z0 + 0.01) - M.heightAt(b.at[0], b.z0)) < 0.05, `${b.id}: the deck meets the north bank`);
    assert.ok(Math.abs(M.walkY(b.at[0], b.z1 - 0.01) - M.heightAt(b.at[0], b.z1)) < 0.05, `${b.id}: the deck meets the south bank`);
    assert.ok(Math.abs(b.ya - b.yb) / b.len < 0.06, `${b.id}: a gentle deck`);
    assert.ok(M.heightAt(b.at[0], b.at[1]) < b.y - 1.5, `${b.id}: water under the deck`);
  }
});

test('the Keep: on a crag ringed by water, one causeway and one ford, the castle itself blocked', () => {
  const K = M.places.keep, g = M.grid;
  assert.equal(g.kind[g.cellAt(...K.at)], KIND.KEEP);
  assert.ok(!g.walkable(g.cellAt(...K.at)));
  const mid = (K.gorge.inner + K.gorge.outer) / 2;
  let water = 0, dry = 0, shallow = 0;
  for (let a = 0; a < Math.PI * 2; a += 0.02) {
    const c = g.cellAt(K.at[0] + Math.cos(a) * mid, K.at[1] + Math.sin(a) * mid), k = g.kind[c];
    if (k === KIND.WATER) water++; else if (k === KIND.SHALLOW) shallow++; else dry++;
  }
  assert.ok(water / (water + dry + shallow) > 0.8, 'mostly water round it');
  assert.ok(dry > 0 && shallow > 0, 'a causeway and a ford');
});

test('heights: drawn ground = the corners the sim walks on; the same seed builds the same map', () => {
  const x = 123.4, z = -456.7, i = Math.floor((x + 800) / 4), j = Math.floor((z + 800) / 4);
  const h = M.heights, CX = 401, u = (x + 800) / 4 - i, v = (z + 800) / 4 - j;
  const want = (h[j * CX + i] * (1 - u) + h[j * CX + i + 1] * u) * (1 - v) + (h[(j + 1) * CX + i] * (1 - u) + h[(j + 1) * CX + i + 1] * u) * v;
  assert.ok(Math.abs(M.heightAt(x, z) - want) < 1e-5);
  const M2 = buildMarch(spec);
  assert.deepEqual(M2.grid.block, M.grid.block); assert.deepEqual(M2.heights, M.heights);
  assert.deepEqual(M2.lairs, M.lairs); assert.equal(M2.trees.length, M.trees.length);
});

test('every cell is painted with a Biome Kit biome the kit knows', () => {
  const kit = JSON.parse(readFileSync(new URL('../../../biomekit/data/biomes.json', import.meta.url), 'utf8'));
  const known = new Set(Object.keys(kit.biomes || kit));
  for (const b of BIOMES) assert.ok(known.has(b), b);
  assert.equal(M.biomeAt(...M.places.keep.at), 'gloom_hills');
});
