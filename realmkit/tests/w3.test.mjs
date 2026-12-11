// Realm Kit W3 / S3 — towns, roads and trails (README "Roads, trails + towns (W3/S3)"; docs/realmkit-research.md §8).
// The default realm (32 km, seed 1) on a 1024² world grid, plus a small realm made twice.
//   node --test realmkit/tests/w3.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm, realmFromData } from '../js/realm.js';
import { NET, PRESET_INFO } from '../js/network.js';
import { plantTile } from '../js/plant.js';
import { townPlan, townShapes, bridgeParts } from '../js/townbuild.js';

const realm = generateRealm({ grid: 1024 }, 1);
const net = realm.net, WD = realm.world;
const pts = r => { const o = []; for (let i = 0; i < r.pts.length; i += 4) o.push({ x: r.pts[i], z: r.pts[i + 1], y: r.pts[i + 2], f: r.pts[i + 3] }); return o; };
const stillWet = (x, z) => {
  const i = Math.floor(x / WD.cell), j = Math.floor(z / WD.cell); if (i < 0 || j < 0 || i >= WD.N || j >= WD.N) return false;
  const k = j * WD.N + i; return !!WD.sea[k] || (WD.lake[k] >= 0 && !realm.water.lakes[WD.lake[k]]?.dry);
};
console.log('networks', JSON.stringify(net.stats));

test('towns are placed by fit and every town is on the road network (one network per piece of land)', () => {
  assert.ok(net.towns.length >= 8, 'towns: ' + net.towns.length);
  for (const k of ['market-town', 'farming-village', 'farmstead']) assert.ok(net.towns.some(t => t.preset === k), 'a ' + k);
  // roads join where their ends meet (within 1 m); a town is on a road when a road ends at one of its gates
  const ends = []; net.roads.forEach((r, i) => { const p = pts(r); ends.push([i, p[0]], [i, p[p.length - 1]]); });
  const parent = net.roads.map((_, i) => i), find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let a = 0; a < ends.length; a++) for (let b = a + 1; b < ends.length; b++) if (Math.hypot(ends[a][1].x - ends[b][1].x, ends[a][1].z - ends[b][1].z) < 1) parent[find(ends[a][0])] = find(ends[b][0]);
  // a road may run on through a town (in at one gate, along its main street, out at another): a town's gates are joined
  const atGates = t => ends.filter(([, p]) => t.gates.some(g => Math.hypot(p.x - g.x, p.z - g.z) < 1)).map(([i]) => i);
  for (const t of net.towns) { const rs = atGates(t); assert.ok(rs.length > 0, `${t.id} (${t.preset}) has a road at a gate`); for (const i of rs) parent[find(i)] = find(rs[0]); }
  const groups = new Map();
  for (const t of net.towns) { const g = find(atGates(t)[0]); groups.set(g, (groups.get(g) || 0) + 1); }
  console.log('town networks', [...groups.values()].join(' + '));
  // no town alone: every network joins two or more towns
  for (const [, n] of groups) assert.ok(n >= 2, 'a network of one town');
  assert.ok(groups.size <= 3, 'networks: ' + groups.size);
});

test('each class keeps its grade (switchbacks where the land climbs faster), trails stay walkable', () => {
  const worst = {};
  for (const r of [...net.roads, ...net.trails]) {
    const p = pts(r);
    for (let i = 1; i < p.length; i++) {
      if (p[i].f || p[i - 1].f) continue;
      const L = Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); if (L < 2) continue;
      const g = Math.abs(p[i].y - p[i - 1].y) / L; worst[r.tier] = Math.max(worst[r.tier] || 0, g);
    }
  }
  console.log('worst grade', JSON.stringify(worst), 'cut / fill', net.stats.maxCut, net.stats.maxFill);
  // cuttings deeper than 20 m (a ridge between two pinned decks, no room for switchbacks) stay rare
  assert.ok(net.stats.deepCut < 0.04, 'share of road in cuttings over 20 m: ' + net.stats.deepCut);
  for (const t of ['highway', 'road', 'track']) if (worst[t] !== undefined) assert.ok(worst[t] <= NET.tiers[t].grade * 1.03, `${t} ${worst[t].toFixed(3)} > ${NET.tiers[t].grade}`);
  // trails follow the ground (switchbacks where it climbs, routed round cliff bands): nearly all walkable at ≤ 45°, never a wall
  let tn = 0, tsteep = 0;
  for (const r of net.trails) { const p = pts(r); for (let i = 1; i < p.length; i++) { if (p[i].f || p[i - 1].f) continue; const L = Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); if (L < 2) continue; tn++; if (Math.abs(p[i].y - p[i - 1].y) / L > 1.0) tsteep++; } }
  console.log('trail points steeper than 45°', tsteep, 'of', tn);
  assert.ok(tsteep / tn < 0.005, `${tsteep} of ${tn} trail steps over 45°`);
  for (const t of ['trail', 'footpath']) if (worst[t] !== undefined) assert.ok(worst[t] <= 1.5, `${t} ${worst[t].toFixed(2)} (the walker climbs to 1.6)`);
  // the drawn (walked) ground IS the road: groundAt on the centre line within 15 cm of the profile (decks and fords aside)
  let n = 0, bad = 0;
  for (const r of net.roads) for (const p of pts(r)) { if (p.f) continue; n++; if (Math.abs(realm.groundAt(p.x, p.z) - p.y) > 0.15) bad++; }
  assert.ok(bad / n < 0.01, `ground off the road profile at ${bad} of ${n} points`);
});

test('no road or trail through a lake or the sea; rivers crossed only by a bridge or a ford', () => {
  for (const r of [...net.roads, ...net.trails]) for (const p of pts(r)) assert.ok(!stillWet(p.x, p.z) || p.f === 1, `${r.id} in still water at ${p.x}, ${p.z}`);
  // a point in a river's water is on a bridge deck or a ford
  let wetDry = 0, n = 0;
  for (const r of [...net.roads, ...net.trails]) for (const p of pts(r)) {
    n++; const nr = realm.water.near(p.x, p.z);
    if (nr && nr.seg >= 0 && nr.wet && nr.d < nr.w * 0.8 && p.f === 0) wetDry++;
  }
  assert.ok(wetDry / n < 0.002, `${wetDry} road points in a river with no bridge or ford`);
  // every bridge spans water, both its ends on dry ground; fords are shallow
  for (const b of net.bridges) {
    if (b.dry) { assert.ok(['viaduct', 'trestle'].includes(b.kind) && b.span > 15, `${b.id} a dry viaduct over a gully`); continue; }
    const mx = (b.spec.a[0] + b.spec.b[0]) / 2, mz = (b.spec.a[1] + b.spec.b[1]) / 2, nr = realm.water.near(mx, mz);
    assert.ok(nr && nr.seg >= 0 && nr.d < nr.w + 12, `${b.id} (${b.kind}) is over a river`);
    for (const e of [b.spec.a, b.spec.b]) assert.ok(realm.waterAt(e[0], e[1]) === null || realm.waterAt(e[0], e[1]) < realm.groundAt(e[0], e[1]) + 0.05, `${b.id} ends on dry ground`);
    assert.ok(Math.max(b.spec.ya, b.spec.yb) > b.surface + 0.5, `${b.id} deck over the water`);
  }
  for (const f of net.fords) assert.ok(f.depth <= 1.1, `${f.id} ${f.depth} m deep`);
  assert.ok(net.bridges.length >= 3 && net.fords.length >= 1, `bridges ${net.bridges.length}, fords ${net.fords.length}`);
});

test('no trees, shrubs or ground detail on roads and trails, none in towns', () => {
  const R = realm.netQuery, o = { road: 0, trail: 0, town: 0 };
  // the tiles under a few roads and towns
  const tiles = new Set();
  for (const r of net.roads.slice(0, 8)) for (const p of pts(r).filter((_, i) => i % 15 === 0)) tiles.add(Math.floor(p.x / 128) + ',' + Math.floor(p.z / 128));
  for (const t of net.towns.slice(0, 3)) tiles.add(Math.floor(t.x / 128) + ',' + Math.floor(t.z / 128));
  let trees = 0;
  for (const k of [...tiles].slice(0, 60)) {
    const [i, j] = k.split(',').map(Number), r = plantTile(realm, i * 128, j * 128, 128);
    for (let q = 0; q < r.trees.length; q += 6) {
      trees++; R.at(r.trees[q], r.trees[q + 2], o);
      assert.ok(o.road > 2 && o.trail > 0.5 && o.town < 0.3, `a tree at ${r.trees[q].toFixed(1)}, ${r.trees[q + 2].toFixed(1)} on a road (${o.road.toFixed(1)}), trail (${o.trail.toFixed(1)}) or in a town`);
    }
  }
  assert.ok(trees > 50, 'trees checked: ' + trees);
  const so = realm.newSurfaceOut();
  const p = pts(net.roads[0])[5]; realm.surfaceAt(p.x, p.z, p.y, 0, so);
  assert.equal(so.trees, 0); assert.ok(so.bare > 0.9, 'grass cleared on a road');
});

test('settlements stand on flattened ground (flat within 0.3 m, no cliff cut in the blend ring)', () => {
  for (const t of net.towns) {
    let mn = Infinity, mx = -Infinity;
    for (let k = 0; k < 120; k++) { const a = k * 2.39996, r = Math.sqrt(k / 120) * (t.R - 4), h = realm.groundAt(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r); mn = Math.min(mn, h); mx = Math.max(mx, h); }
    assert.ok(mx - mn <= 0.3, `${t.id} ${t.preset} flat: ${(mx - mn).toFixed(2)} m`);
    assert.ok(Math.abs(mn - t.level) < 0.3, `${t.id} at its level`);
    // the ring out to the ground cuts no cliff: its inner half (where the blend works) is no steeper than the natural
    // ground just outside it (+0.15), or gentle (≤ 0.6) — steepest 4 m step round 72 directions
    const steepest = (d0, d1) => { let m = 0; for (let k = 0; k < 72; k++) { const a = k / 72 * 6.2832, c = Math.cos(a), sn = Math.sin(a); for (let d = d0; d < d1; d += 4) m = Math.max(m, Math.abs(realm.heightAt(t.x + c * (d + 4), t.z + sn * (d + 4), 4) - realm.heightAt(t.x + c * d, t.z + sn * d, 4)) / 4); } return m; };
    const inner = steepest(t.R, t.R + t.B * 0.5), natural = steepest(t.R + t.B, t.R + t.B + 40);
    assert.ok(inner <= Math.max(0.6, natural + 0.15), `${t.id} ${t.preset} blend ring ${inner.toFixed(2)} vs the land round it ${natural.toFixed(2)}`);
    assert.ok(t.R === PRESET_INFO[t.preset].R);
  }
  // the House Kit plans them (every preset placed), houses inside the plateau
  for (const t of net.towns.filter((t, i, a) => a.findIndex(o => o.preset === t.preset) === i)) {
    const p = townPlan(realm, t.id, 'low'), sh = townShapes(realm, t.id);
    assert.ok(p.batches > 0 && p.boxes.length > 0, t.preset + ' laid out');
    for (const h of sh) assert.ok(Math.hypot(h.x - t.x, h.z - t.z) < t.R + 2, `${t.preset} house inside its plateau`);
  }
  if (net.bridges.length) { const b = bridgeParts(realm, 0); assert.ok(b.world.length > 10, 'a bridge built from House Kit parts'); }
});

test('trails: worn paths reach passes and fords, mostly cross water at fords, climb at walkable grades', () => {
  assert.ok(net.trails.length >= 15, 'trails: ' + net.trails.length);
  const passes = realm.features.filter(f => f.kind === 'pass');
  const near = (x, z, r) => net.trails.some(t => pts(t).some(p => Math.hypot(p.x - x, p.z - z) < r)) || net.roads.some(t => pts(t).some(p => Math.hypot(p.x - x, p.z - z) < r));
  const reached = passes.filter(p => near(p.x, p.z, 1000)).length;
  console.log('passes reached', reached, 'of', passes.length, '· trail fords', net.fords.filter(f => f.trail).length, '· trail bridges', net.bridges.filter(b => b.trail).length);
  assert.ok(passes.length === 0 || reached >= Math.ceil(passes.length * 0.4), `passes reached ${reached} of ${passes.length}`);
  assert.ok(net.fords.some(f => f.trail), 'a trail fords a river');
  for (const b of net.bridges.filter(b => b.trail)) assert.ok(['stepping', 'footbridge', 'wood', 'flat-timber', 'culvert'].includes(b.kind), `a trail bridge is a light one: ${b.kind}`);
  // footpaths and trails both exist, trails are the worn ones
  const tw = net.trails.filter(t => t.tier === 'trail'), fw = net.trails.filter(t => t.tier === 'footpath');
  assert.ok(tw.length && fw.length, 'trails and footpaths');
});

test('the networks survive the data round trip; same seed, same networks', () => {
  const again = realmFromData(realm.data());
  assert.deepEqual(again.net, net);
  for (const r of net.roads.slice(0, 5)) { const p = pts(r)[3]; assert.ok(Math.abs(again.heightAt(p.x, p.z) - realm.heightAt(p.x, p.z)) < 1e-6); }
  const a = generateRealm({ size: 16384, plan: 256, grid: 512 }, 3), b = generateRealm({ size: 16384, plan: 256, grid: 512 }, 3);
  const plain = n => JSON.stringify({ ...n, stats: { ...n.stats, ms: null } });       // (timings differ run to run)
  assert.equal(plain(a.net), plain(b.net));
  assert.ok(a.net.towns.length >= 1);
  const none = generateRealm({ size: 16384, plan: 256, grid: 512, networks: false }, 3);
  assert.equal(none.net.towns.length, 0);
});
