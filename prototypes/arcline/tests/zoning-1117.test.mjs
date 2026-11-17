// Owner 2026-11-17: "I painted 4x8 rci regions but residential only took 1x1 squares on the edge and left the middle
// empty. Like cities skylines, let's add multiple size buildings 1x1 and 1x2 and 2x2 for each rci. Houses with
// sufficient stats should combine into larger houses when available. It should be smart enough that a 4x2 region fits
// two 2x2 houses without putting one 2x2 in the center which would cause the remaining 4 tiles to only fit 1x2 or 1x1."
//   planBlock: 2×2 first, packed from a corner; odd widths leave 2×1 / 1×1 only along an edge.
//   growth:    a painted 4×8 block fills completely (middle too) for homes, shops and industry, either way round.
//   combine:   settled small buildings in one plot become one building the plot's size (levelUp says what's missing).
//   old saves: lots from before keep working (a 3×2 depot stays, names resolve, growth carries on round them).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity, freshTuning } from './arcline-setup.mjs';
import { planBlock, plots, accessDist } from '../js/sim/plots.js';
import { paintZone, rectTiles, buildRoad, lineTiles, addLot } from '../js/sim/build.js';
import { grow, tick, levelUp, zoneDesign, designName, growableTiles } from '../js/sim/city.js';
import { saveRegion, loadRegion, ZONE } from '../js/sim/region.js';
import { cat } from '../js/sim/catalog.js';
import { T } from '../js/sim/tuning.js';
import { rng } from '../../../citykit/js/kit/rng.js';

const maskOf = (W, H, fn = () => 1) => { const m = new Uint8Array(W * H); for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) m[z * W + x] = fn(x, z) ? 1 : 0; return m; };
const sizes = ps => ps.map(p => `${p.w}x${p.d}`).sort();
/** Every block tile is covered exactly once. */
function coversExactly(mask, W, H, ps) {
  const c = new Uint8Array(W * H);
  for (const p of ps) for (let k = 0; k < p.d; k++) for (let j = 0; j < p.w; j++) { const i = (p.z + k) * W + p.x + j; assert.ok(mask[i], `plot ${JSON.stringify(p)} leaves the block`); c[i]++; }
  for (let i = 0; i < W * H; i++) assert.equal(c[i], mask[i], `tile ${i % W},${(i / W) | 0} covered ${c[i]} times`);
}

test('planBlock: a 4×2 strip is two 2×2 plots side by side, never one in the middle', () => {
  for (const [W, H] of [[4, 2], [2, 4]]) {
    const m = maskOf(W, H), ps = planBlock(m, W, H);
    coversExactly(m, W, H, ps);
    assert.deepEqual(sizes(ps), ['2x2', '2x2']);
    for (const p of ps) assert.ok((W === 4 ? p.x : p.z) % 2 === 0, 'lined up with the corners');
  }
});
test('planBlock: a 4×8 block is eight 2×2 plots, nothing smaller', () => {
  for (const [W, H] of [[4, 8], [8, 4]]) { const m = maskOf(W, H), ps = planBlock(m, W, H); coversExactly(m, W, H, ps); assert.deepEqual(sizes(ps), Array(8).fill('2x2')); }
});
test('planBlock: odd widths leave 2×1 / 1×1 only in a strip along one edge', () => {
  for (const [W, H] of [[5, 4], [4, 5], [5, 5], [3, 6], [7, 3]]) {
    const m = maskOf(W, H), ps = planBlock(m, W, H);
    coversExactly(m, W, H, ps);
    const big = ps.filter(p => p.w * p.d === 4).length;
    assert.equal(big, Math.floor(W / 2) * Math.floor(H / 2), `${W}×${H}: as many 2×2 as fit`);
    for (const p of ps.filter(p => p.w * p.d < 4)) {
      const edge = p.x === 0 || p.z === 0 || p.x + p.w === W || p.z + p.d === H;
      assert.ok(edge, `${W}×${H}: small plot ${JSON.stringify(p)} is not on an edge`);
    }
    assert.ok(ps.filter(p => p.w * p.d === 1).length <= ((W % 2) && (H % 2) ? 1 : 0), `${W}×${H}: at most the one corner tile is a 1×1`);
  }
});
test('planBlock: L-shapes pack 2×2 into both arms', () => {
  // a 6×6 L: 6×2 along the top + 2×4 down the left
  const L = maskOf(6, 6, (x, z) => z < 2 || x < 2), ps = planBlock(L, 6, 6);
  coversExactly(L, 6, 6, ps); assert.deepEqual(sizes(ps), Array(5).fill('2x2'));
  // an L whose arm is 3 wide: the leftover is a 1-wide strip on the arm's outer edge
  const L3 = maskOf(7, 6, (x, z) => z < 2 || x < 3), q = planBlock(L3, 7, 6);
  coversExactly(L3, 7, 6, q);
  assert.equal(q.filter(p => p.w * p.d === 4).length, 5);
  assert.equal(q.filter(p => p.w * p.d === 1).length, 0, 'the 1-wide leftovers pair up: ' + JSON.stringify(q.filter(p => p.w * p.d < 4)));
  // an off-step L (arm starts at an odd row): still every square that fits
  const L4 = maskOf(6, 7, (x, z) => (z >= 1 && z < 3) || x < 2), r4 = planBlock(L4, 6, 7);
  coversExactly(L4, 6, 7, r4);
  assert.ok(r4.filter(p => p.w * p.d === 4).length >= 5, sizes(r4).join(' '));
});
test('planBlock: big buildings already standing keep their plot; small ones are not cut through', () => {
  const m = maskOf(4, 2), ps = planBlock(m, 4, 2, { fixed: [{ x: 1, z: 0, w: 2, d: 2 }] });
  coversExactly(m, 4, 2, ps);
  assert.ok(ps.some(p => p.x === 1 && p.w === 2 && p.d === 2), 'the standing 2×2 is a plot');
  const q = planBlock(maskOf(4, 4), 4, 4, { pieces: [{ x: 1, z: 1, w: 1, d: 1 }, { x: 2, z: 1, w: 1, d: 1 }] });
  for (const piece of [[1, 1], [2, 1]]) assert.ok(q.some(p => piece[0] >= p.x && piece[1] >= p.z && piece[0] < p.x + p.w && piece[1] < p.z + p.d));
});

/** A painted W×H block at (bx, bz) beside the main road, everything wanted, good land with water. */
function fillBlock(zone, W, H, { side = 'long', days = 0, passes = 40 } = {}) {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 });
  const N = r.size, bx = x0 + 10, bz = z0 + 4;
  if (side === 'end') {   // road only at a short end: a street down x0+9, the block 4 wide and 8 deep beside it… along x
    buildRoad(r, lineTiles(x0 + 9, z0 + 4, x0 + 9, z0 + 16));
  }
  const w = side === 'end' ? 8 : W, h = side === 'end' ? 4 : H;
  const zx = side === 'end' ? bx : bx, zz = side === 'end' ? z0 + 8 : bz;
  assert.ok(paintZone(r, rectTiles(zx, zz, zx + w - 1, zz + h - 1), ZONE[zone]).ok);
  tick(r, 1);
  const R = rng(9);
  r.milestone = 4; r.people.edu = 1;
  for (let k = 0; k < passes; k++) {
    r.tiles.value.fill(0.5); r.waterNet.reach.fill(1);
    r.people.total = 4000; r.people.arriving = 20000;
    for (const l of r.lots) { l.powered = 1; l.wet = 1; }
    r.day += days;
    grow(r, R);
  }
  const tiles = rectTiles(zx, zz, zx + w - 1, zz + h - 1);
  return { r, tiles, built: tiles.filter(([x, z]) => r.tiles.lot[z * N + x] >= 0).length };
}
test('growth: a painted 4×8 block of homes, shops or industry fills completely, middle included', () => {
  for (const zone of ['R', 'C', 'I']) {
    const a = fillBlock(zone, 8, 4);
    assert.equal(a.built, 32, `${zone}: 8×4 along the road — ${a.built} of 32 tiles built`);
    const b = fillBlock(zone, 4, 8, { side: 'end' });
    assert.equal(b.built, 32, `${zone}: road at one end only — ${b.built} of 32 built`);
    for (const l of a.r.lots.filter(l => l.kind === 'zoned')) assert.ok(zoneDesign(l), `${l.recipe} is in the growth table`);
  }
});
test('growth: zoned land deeper than T.zoneDepth from any road does not grow', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 }), N = r.size;
  T.zoneDepth = 2;
  paintZone(r, rectTiles(x0 + 10, z0 + 4, x0 + 13, z0 + 11), ZONE.R);
  tick(r, 1);
  const R = rng(3);
  for (let k = 0; k < 30; k++) { r.tiles.value.fill(0.3); r.people.arriving = 9000; grow(r, R); }
  for (const l of r.lots.filter(l => l.kind === 'zoned')) assert.ok(l.z <= z0 + 5, `a building at z ${l.z - z0} is deeper than 2 from the road`);
  const P = plots(r); assert.equal(P.dist[(z0 + 4) * N + x0 + 10], 1); assert.equal(P.dist[(z0 + 7) * N + x0 + 10], 4);
  freshTuning();
});
test('combine: settled pieces in one plot become one building the plot size; most plots end up whole', () => {
  // poor land (small pieces first), then time passes: every plot of the 8×4 block combines into a 2×2
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 }), N = r.size;
  paintZone(r, rectTiles(x0 + 10, z0 + 4, x0 + 17, z0 + 7), ZONE.R);
  tick(r, 1);
  const R = rng(21); let pieces = 0;
  for (let k = 0; k < 120; k++) {
    r.tiles.value.fill(0.1); r.waterNet.reach.fill(1);
    r.people.total = 4000; r.people.arriving = 20000;
    for (const l of r.lots) { l.powered = 1; l.wet = 1; }
    if (k < 10) pieces = Math.max(pieces, r.lots.filter(l => l.kind === 'zoned' && l.w * l.d < 4).length);
    r.day += 10; grow(r, R);
  }
  assert.ok(pieces >= 3, `small pieces grew first on poor land (${pieces})`);
  const zoned = r.lots.filter(l => l.kind === 'zoned');
  assert.deepEqual(zoned.map(l => `${l.w}x${l.d}`), Array(8).fill('2x2'), 'all eight plots combined');
  // every tile points at its building
  for (const l of zoned) for (let k = 0; k < l.d; k++) for (let j = 0; j < l.w; j++) assert.equal(r.lots[r.tiles.lot[(l.z + k) * N + l.x + j]], l);
});
test('combine: an unsettled neighbour holds it back, and the info panel says so', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 });
  paintZone(r, rectTiles(x0 + 10, z0 + 4, x0 + 11, z0 + 4), ZONE.R);   // a 2×1 plot on the road
  const t = cat().zones.R.find(e => e.tier === 1 && e.size[0] === 1);
  const mk = (x, built) => addLot(r, { n: x, id: 'zone-R-1', kind: 'zoned', zone: 'R', tier: 1, x, z: z0 + 4, w: 1, d: 1, face: 2, recipe: t.recipe, params: { seed: 1, floors: 2 }, people: 12, jobs: 0, power: -1, water: 0, upkeep: 0, built, value: 0.3 });
  r.day = 200; const a = mk(x0 + 10, 50), b = mk(x0 + 11, 180);
  a.powered = b.powered = 1; r.people.total = 400;
  const u = levelUp(r, a);
  assert.equal(u.kind, 'combine'); assert.deepEqual([u.spot.w, u.spot.d], [2, 1]); assert.deepEqual(u.spot.absorb, [b]);
  assert.equal(u.ready, false); assert.match(u.needs.find(n => n.key === 'age').text, /neighbours\): 40 more days/);
  assert.match(u.title, /Combine into 2 × 1: Garden Duplex/);
  b.built = 100;
  const v = levelUp(r, a); assert.ok(v.ready, v.needs.filter(n => !n.ok).map(n => n.text).join(' / '));
  grow(r, rng(1));
  const z = r.lots.filter(l => l.kind === 'zoned');
  assert.equal(z.length, 1); assert.equal(designName(z[0]), 'Garden Duplex'); assert.deepEqual([z[0].w, z[0].d], [2, 1]);
  assert.equal(z[0].face, 2, 'its long side faces the road');
});
test('old saves: lots from before (a 3×2 depot, edge homes) load, keep their place and names, and growth carries on', () => {
  freshTuning();
  const { r, x0, z0 } = startCity({ money: 1e6 }), N = r.size;
  paintZone(r, rectTiles(x0 + 10, z0 + 4, x0 + 17, z0 + 7), ZONE.I);
  const depot = cat().zones.I.find(e => e.recipe === 'ind-depot');
  addLot(r, { n: 1, id: 'zone-I-2', kind: 'zoned', zone: 'I', tier: 2, x: x0 + 11, z: z0 + 4, w: 3, d: 2, face: 2, recipe: 'ind-depot', params: { seed: 3, floors: 2 }, people: 0, jobs: 32, power: -1, water: 0, upkeep: 0, built: 0 });
  const json = JSON.parse(JSON.stringify(saveRegion(r)));
  const back = loadRegion(json);
  const d = back.lots.find(l => l.recipe === 'ind-depot');
  assert.equal(designName(d), depot.name);
  assert.equal(levelUp(back, d).top, true, 'an old-size depot is at its top level');
  tick(back, 1);
  const R = rng(4);
  for (let k = 0; k < 30; k++) { back.tiles.value.fill(0.3); back.waterNet.reach.fill(1); back.people.total = 3000; back.people.arriving = 9000; back.milestone = 2; back.people.edu = 1; grow(back, R); }
  assert.ok(back.lots.includes(d) && d.x === x0 + 11, 'the depot still stands where it was');
  const built = rectTiles(x0 + 10, z0 + 4, x0 + 17, z0 + 7).filter(([x, z]) => back.tiles.lot[z * N + x] >= 0).length;
  assert.equal(built, 32, 'the rest of the block filled round it');
  assert.ok(growableTiles(back, 'I') === 0);
});
test('accessDist walks only through the same zone', () => {
  freshTuning();
  const { r, x0, z0 } = startCity(), N = r.size;
  paintZone(r, rectTiles(x0 + 10, z0 + 4, x0 + 10, z0 + 5), ZONE.R);
  paintZone(r, rectTiles(x0 + 10, z0 + 6, x0 + 10, z0 + 7), ZONE.C);
  const P = plots(r), d = accessDist(r, P.at);
  assert.equal(d[(z0 + 5) * N + x0 + 10], 2);
  assert.equal(d[(z0 + 6) * N + x0 + 10], 255, 'shops behind homes have no road of their own');
});
