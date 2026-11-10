// Wayfare County (generateWorld({ map: 'county' })) — node tests.
// Run: node --test prototypes/roverlands/tests/county.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, worldHash, objectHeight } from '../js/world/worldgen.js';
import { KINDS, ROAD_CLASSES, SURFACES } from '../js/world/world-data.js';

const t0 = performance.now();
const W7 = generateWorld({ seed: 7, map: 'county' });
const GEN_MS = performance.now() - t0;
const SEEDS = [7, 1234];
const worlds = new Map([[7, W7]]);
const W = (seed) => { if (!worlds.has(seed)) worlds.set(seed, generateWorld({ seed, map: 'county' })); return worlds.get(seed); };

/** Share of dry samples steeper than 45 and 63 degrees. */
function slopeStats(w) {
  const { dim, heights, water, cell } = w;
  let land = 0, s45 = 0, s63 = 0;
  const t63 = 1.9626105055051504;   // tan 63 deg
  for (let j = 1; j < dim - 1; j++) for (let i = 1; i < dim - 1; i++) {
    const k = j * dim + i;
    if (!Number.isNaN(water[k])) continue;
    land++;
    const gx = (heights[k + 1] - heights[k - 1]) / (2 * cell), gz = (heights[k + dim] - heights[k - dim]) / (2 * cell);
    const g = Math.sqrt(gx * gx + gz * gz);
    if (g > 1) s45++;
    if (g > t63) s63++;
  }
  return { past45: (100 * s45) / land, past63: (100 * s63) / land };
}
const flatness = (w, x, z, r) => {
  let lo = Infinity, hi = -Infinity;
  for (let dz = -r; dz <= r; dz += 1) for (let dx = -r; dx <= r; dx += 1) { const h = w.heightAt(x + dx, z + dz); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  return hi - lo;
};
const dry = (w, x, z) => w.waterAt(x, z) == null;
/** Metres from (x, z) to the edge of an object's footprint (a box measured as a box, turned by its yaw). */
function clearance(o, x, z) {
  const dx = x - o.x, dz = z - o.z;
  if (o.shape.t === 'cyl' || o.shape.t === 'ball') return Math.hypot(dx, dz) - o.shape.r;
  const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const ex = Math.max(0, Math.abs(lx) - o.shape.hx), ez = Math.max(0, Math.abs(lz) - o.shape.hz);
  return Math.hypot(ex, ez);
}

test('the classic world is unchanged (Sandbox / Flag Run keep their map)', () => {
  // pinned before Wayfare County existed: if these move, every classic room's object ids moved with them
  assert.equal(worldHash(generateWorld({ seed: 7 })), '7ddb12eb');
  assert.equal(worldHash(generateWorld({ seed: 7, map: 'classic' })), '7ddb12eb');
  assert.equal(worldHash(generateWorld({ seed: 1234 })), '2ef6b2b2');
});

test('the same seed gives the same county, another seed another one', () => {
  const a = worldHash(W7), b = worldHash(generateWorld({ seed: 7, map: 'county' }));
  assert.equal(a, b);
  assert.notEqual(a, worldHash(W(1234)));
});

// ~3-4 s alone on this VM (2026-11-09: 3.2 s at load 11; the M3b worker build). The limit is deliberately loose: the
// whole node suite runs every file at once alongside other agents' browsers, and a tight limit failed under that load
// while the code was fine. 15 s still catches the kind of slowdown that matters (an earlier build took minutes).
test(`generation time (node, this machine): ${Math.round(GEN_MS)} ms — about 4 s alone, limit 15 s under load`, () => {
  console.log('county generation ms', Math.round(GEN_MS), JSON.stringify(W7.stats.steps));
  assert.ok(GEN_MS < 15000, `took ${GEN_MS.toFixed(0)} ms`);
  assert.equal(W7.stats.straightRoads, 0, 'every road was routed (none fell back to a straight line)');
});

test('the contract shape', () => {
  const w = W7;
  assert.equal(w.map, 'county'); assert.equal(w.size, 3072); assert.equal(w.cell, 2); assert.equal(w.dim, 1537);
  for (const a of ['heights', 'surface', 'biome', 'water', 'roadDist']) assert.equal(w[a].length, 1537 * 1537, a);
  for (const f of ['heightAt', 'normalAt', 'surfaceAt', 'waterAt', 'biomeAt', 'biomeIdAt', 'surfaceIdAt', 'slopeAt', 'roadDistAt']) assert.equal(typeof w[f], 'function', f);
  assert.equal(w.heightAt(-1536 + 20 * 2, -1536 + 30 * 2), w.heights[30 * 1537 + 20]);
  w.objects.forEach((o, i) => assert.equal(o.id, i));
  for (const o of w.objects) assert.ok(o.shape && Number.isFinite(o.x + o.y + o.z), `object ${o.id} ${o.kind}`);
  assert.equal(w.labels, w.sites.labels);
  assert.ok(w.river.pts.length > 300 && w.lakes.length === 1);
  for (const s of w.surface) if (s > 12) assert.fail('unknown surface id');
});

test('terrain that is not rolling hills: far more cliff than the classic map', () => {
  const c = slopeStats(generateWorld({ seed: 7 })), k = slopeStats(W7);
  console.log('slope past 45 / 63 deg — classic', c.past45.toFixed(2), c.past63.toFixed(3), '%  county', k.past45.toFixed(2), k.past63.toFixed(3), '%');
  assert.ok(k.past45 > c.past45 * 2, 'past 45 degrees');
  assert.ok(k.past63 > c.past63 * 3, 'past 63 degrees (sheer)');
  let hi = -Infinity; for (const h of W7.heights) hi = Math.max(hi, h);
  assert.ok(hi > 250, `the mountains reach ${hi.toFixed(0)} m`);
  // the plateau rim is sheer, the gorge walls are sheer
  const p = W7.plateau;
  let sheer = 0;
  for (let a = 0; a < 64; a++) {
    const t = (a / 64) * Math.PI * 2;
    let best = 0;
    for (let d = p.r - 60; d < p.r + 80; d += 2) {
      const x = p.x + Math.cos(t) * d, z = p.z + Math.sin(t) * d;
      best = Math.max(best, W7.heightAt(x, z) - W7.heightAt(x + Math.cos(t) * 6, z + Math.sin(t) * 6));
    }
    if (best > 12) sheer++;
  }
  assert.ok(sheer > 40, `the plateau rim drops >12 m in 6 m along ${sheer} of 64 bearings`);
  const gorgeBridge = W7.sites.bridges.find(b => b.high);
  const gz = (gorgeBridge.z0 + gorgeBridge.z1) / 2;
  const deep = gorgeBridge.y - W7.heightAt(gorgeBridge.x0, gz);
  assert.ok(deep > 35, `the gorge is ${deep.toFixed(0)} m deep under its bridge`);
});

for (const seed of SEEDS) {
  test(`seed ${seed}: every road stays under its grade cap on the finished ground`, () => {
    const w = W(seed);
    // the profile clamp per class (world-data.js ROAD_CLASSES) + banking + bilinear between samples
    // (the carve stamps each cell with its nearest 2 m sample, which adds up to ~0.04 over a 4 m window)
    const cap = { highway: 0.10, street: 0.12, lane: 0.16, mountain: 0.17, dirt: 0.34 };   // dirt: where two tracks share ground, one pins to the other's banked surface
    let worst = {};
    for (const r of w.roads) {
      if (r.kind === 'bridge' || r.ford) continue;
      const limit = cap[r.cls];
      assert.ok(limit, `class ${r.cls}`);
      for (let i = 2; i < r.pts.length; i++) {
        const a = r.pts[i - 2], b = r.pts[i];
        const g = Math.abs(w.heightAt(b[0], b[1]) - w.heightAt(a[0], a[1])) / 4;
        worst[r.cls] = Math.max(worst[r.cls] || 0, g);
        assert.ok(g <= limit, `road ${r.id} ${r.cls} (${r.from}->${r.to}) grade ${g.toFixed(3)} at ${b[0].toFixed(0)},${b[1].toFixed(0)}`);
      }
      for (let i = 0; i < r.pts.length; i += 10) {
        const p = r.pts[i];
        assert.ok(Math.abs(w.heightAt(p[0], p[1]) - p[2]) < 0.6, `road ${r.id} drifts off its profile at ${i}`);
      }
    }
    if (seed === 7) console.log('steepest 4 m of road by class', JSON.stringify(Object.fromEntries(Object.entries(worst).map(([k, v]) => [k, +v.toFixed(3)]))),
      'clamps', JSON.stringify(Object.fromEntries(Object.keys(cap).map(k => [k, ROAD_CLASSES[k].clamp]))));
  });

  test(`seed ${seed}: the switchback climbs the plateau in hairpins, at one steady grade`, () => {
    const w = W(seed);
    const sb = w.roads.find(r => r.kind === 'switchback');
    assert.ok(sb && w.switchback.legs >= 6);
    assert.ok(w.switchback.grade < ROAD_CLASSES.lane.clamp, `grade ${w.switchback.grade}`);
    const rise = sb.pts[sb.pts.length - 1][2] - sb.pts[0][2];
    assert.ok(rise > 90, `it climbs ${rise.toFixed(0)} m`);
    // the legs really double back: count direction reversals in x
    let flips = 0, last = 0;
    for (let i = 4; i < sb.pts.length; i += 4) { const dx = Math.sign(sb.pts[i][0] - sb.pts[i - 4][0]); if (dx && last && dx !== last) flips++; if (dx) last = dx; }
    assert.ok(flips >= 6, `${flips} hairpins`);
    // a road a driver would love, not a staircase: legs of different lengths, round hairpins with room to swing,
    // guard posts on the outside of every hairpin, and no shelves cut into a sheer wall
    const hp = w.switchback.hairpins;
    assert.ok(hp.length >= 5 && hp.every(h => h.r >= 13.9 && h.r <= 20.1), 'hairpin radii');
    const along = (p) => { let best = 0, bd = Infinity; sb.pts.forEach((q, i) => { const d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d < bd) { bd = d; best = i; } }); return best; };
    const at = hp.map(h => along(h)).sort((a, b) => a - b), legs = at.slice(1).map((v, i) => (v - at[i]) * 2);
    assert.ok(Math.max(...legs) - Math.min(...legs) > 15, `legs ${legs.join(', ')} m — all alike`);
    const posts = w.objects.filter(o => o.kind === 'guard_post');
    for (const h of hp) assert.ok(posts.filter(o => Math.hypot(o.x - h.x, o.z - h.z) < h.r + 8).length >= 4, `posts round the hairpin at ${h.x.toFixed(0)},${h.z.toFixed(0)}`);
    // between two legs the slope is a bank you could stand on, not a cliff: sample halfway between neighbouring legs
    let steep = 0, n = 0;
    for (let i = 0; i < sb.pts.length; i += 6) {
      const [x, z] = sb.pts[i];
      const h0 = w.heightAt(x, z), h1 = w.heightAt(x, z - 14);
      if (w.roadDistAt(x, z - 14) < 2) continue;
      n++; if (Math.abs(h1 - h0) / 14 > 1.6) steep++;
    }
    assert.ok(steep / n < 0.1, `${steep} of ${n} samples beside the legs are sheer`);
  });

  test(`seed ${seed}: town buildings never stand on a road`, () => {
    const w = W(seed);
    const bs = w.objects.filter(o => o.kind === 'building');
    assert.ok(bs.length > 150, `${bs.length} buildings`);
    for (const b of bs) {
      for (let dz = -b.shape.hz; dz <= b.shape.hz + 1e-6; dz += Math.max(1, b.shape.hz / 4)) for (let dx = -b.shape.hx; dx <= b.shape.hx + 1e-6; dx += Math.max(1, b.shape.hx / 4)) {
        const rd = w.roadDistAt(b.x + dx, b.z + dz);
        assert.ok(rd > 0.3, `building ${b.id} (${b.role}, ${b.town}) is on a road at ${(b.x + dx).toFixed(0)},${(b.z + dz).toFixed(0)}`);
      }
      assert.equal(b.breakAt, null);
      assert.equal(b.shape.t, 'box');
    }
    // and no two buildings overlap
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j];
      const ox = Math.abs(a.x - b.x) < a.shape.hx + b.shape.hx, oz = Math.abs(a.z - b.z) < a.shape.hz + b.shape.hz;
      assert.ok(!(ox && oz), `buildings ${a.id} and ${b.id} overlap`);
    }
  });

  test(`seed ${seed}: every site exists and stands on dry, flat-enough ground`, () => {
    const w = W(seed), s = w.sites;
    assert.equal(s.cities.length, 4);
    const kinds = (k) => s.places.filter(p => p.kind === k);
    for (const c of s.cities) {
      assert.ok(kinds('garage').some(p => p.city === c.id), `${c.id} has a garage`);
      assert.equal(kinds('depot').filter(p => p.city === c.id).length, 1, `${c.id} has one depot`);
    }
    assert.deepEqual(kinds('hospital').map(p => p.city).sort(), ['highgate', 'port_lindell']);
    assert.equal(kinds('fire_station').length, 2);
    assert.deepEqual(kinds('market').map(p => p.city), ['marrow_flats']);
    assert.deepEqual(kinds('survey_office').map(p => p.city), ['highgate']);
    assert.ok(kinds('tow_yard').length >= 1 && kinds('outfitter').length >= 1 && kinds('supply').length >= 1);
    assert.equal(kinds('jump_point').length, 1);
    for (const p of s.places) {
      assert.ok(dry(w, p.x, p.z), `${p.id} is dry`);
      assert.ok(flatness(w, p.x, p.z, 3) < 0.4, `${p.id} is flat`);
      assert.equal(w.objects[p.building].kind, 'building', `${p.id} names its building`);
    }
    assert.ok(s.home && s.home.city === 'marrow_flats' && dry(w, s.home.x, s.home.z));
    // pads: flat, dry, clear of every object and of each other
    assert.ok(s.pads.filter(p => !p.prop).length >= 20);
    for (const p of s.pads) {
      assert.ok(dry(w, p.x, p.z), `pad ${p.vehicle} at ${p.area} is dry`);
      assert.ok(flatness(w, p.x, p.z, 3) < 0.3, `pad ${p.vehicle} at ${p.area} is flat`);
      for (const o of w.objects) assert.ok(clearance(o, p.x, p.z) > (p.prop ? 0.6 : 3), `object ${o.id} (${o.kind}) sits on pad ${p.vehicle}@${p.area}`);
      for (const q of s.pads) if (q !== p) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > (p.prop || q.prop ? 1.2 : 10), 'pads crowd each other');
    }
    for (const id of s.garagePads || []) assert.ok(s.pads[id]);
    // farm plots: flat rectangles of farm soil
    assert.ok(s.farms.plots.length >= 8 && s.farms.plots.length <= 12);
    for (const p of s.farms.plots) {
      let lo = Infinity, hi = -Infinity, farm = 0, n = 0;
      for (let dz = -p.h / 2 + 1; dz <= p.h / 2 - 1; dz += 3) for (let dx = -p.w / 2 + 1; dx <= p.w / 2 - 1; dx += 3) {
        const h = w.heightAt(p.x + dx, p.z + dz); lo = Math.min(lo, h); hi = Math.max(hi, h);
        n++; if (w.surfaceAt(p.x + dx, p.z + dz).name === 'farm') farm++;
        assert.ok(dry(w, p.x + dx, p.z + dz), `${p.id} is dry`);
      }
      assert.ok(hi - lo < 0.6, `${p.id} is flat (${(hi - lo).toFixed(2)} m)`);
      assert.ok(farm / n > 0.95, `${p.id} is farm soil`);
    }
    assert.equal(w.objects[s.farms.barn.building].role, 'barn');
    assert.ok(s.fireRisk.length >= 10 && ['barn', 'hay', 'house', 'grass'].every(k => s.fireRisk.some(f => f.kind === k)));
    for (const f of s.fireRisk) assert.ok(dry(w, f.x, f.z), `${f.id} is dry`);
    // the Rustwild: a polygon with 4-6 camps inside it
    const inPoly = (x, z, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
    assert.ok(s.rustwild.camps.length >= 4 && s.rustwild.camps.length <= 6);
    for (const c of s.rustwild.camps) {
      assert.ok(inPoly(c.x, c.z, s.rustwild.poly), `${c.id} is in the Rustwild`);
      assert.ok(dry(w, c.x, c.z) && flatness(w, c.x, c.z, 10) < 0.6, `${c.id} is a flat dry clearing`);
    }
    // the launch site: flat, far from every town
    assert.ok(flatness(w, s.launch.x, s.launch.z, 20) < 0.3);
    for (const c of s.cities) assert.ok(Math.hypot(c.x - s.launch.x, c.z - s.launch.z) > 700, `launch is far from ${c.id}`);
    assert.ok(s.launch.road != null && w.roads[s.launch.road].to === 'launch');
    assert.ok(s.survey.length >= 5);
    for (const v of s.survey) assert.ok(dry(w, v.x, v.z), `${v.id} is dry`);
    assert.ok(s.survey.some(v => v.kind === 'summit' && v.y > 200), 'a high summit');
    assert.ok(s.survey.some(v => v.kind === 'basin'), 'a flat basin');
    assert.ok(s.labels.length > 40 && s.labels.every(l => typeof l.text === 'string' && l.text.length));
  });

  test(`seed ${seed}: the runway is long, flat, paved and clear`, () => {
    const w = W(seed), r = w.sites.runway;
    assert.ok(r.x1 - r.x0 >= 900, `runway ${r.x1 - r.x0} m`);
    for (let x = r.x0; x <= r.x1; x += 4) for (const dz of [-r.w / 2 + 1, 0, r.w / 2 - 1]) {
      assert.ok(Math.abs(w.heightAt(x, r.z0 + dz) - r.y) < 0.35, `runway height at ${x}`);
      assert.equal(w.surfaceAt(x, r.z0 + dz).name, 'concrete');
    }
    for (const o of w.objects) {
      const cx = Math.min(r.x1, Math.max(r.x0, o.x)), cz = Math.min(r.z0 + r.w / 2, Math.max(r.z0 - r.w / 2, o.z));
      assert.ok(clearance(o, cx, cz) > 5 || (Math.abs(o.z - r.z0) > r.w / 2 + 5 + Math.max(o.shape.hx || 0, o.shape.hz || 0, o.shape.r || 0) || o.x < r.x0 - 60 || o.x > r.x1 + 60), `object ${o.id} ${o.kind} is on the runway`);
    }
    assert.ok(w.sites.airport.hangars.length >= 2 && w.sites.airport.jumpPoint);
  });

  test(`seed ${seed}: the road graph joins every town, the airfield, the launch site, the camps and the summit`, () => {
    const w = W(seed);
    const adj = new Map();
    for (const e of w.roadGraph.edges) { for (const [p, q] of [[e.a, e.b], [e.b, e.a]]) { if (!adj.has(p)) adj.set(p, []); adj.get(p).push(q); } }
    // a town's gates are joined by its own streets
    for (const c of w.sites.cities) { const g = Object.values(c.gates).map(x => x.node); for (const a of g) for (const b of g) if (a !== b) { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); } }
    const start = w.sites.cities[0].gates.n.node;
    const seen = new Set([start]), q = [start];
    while (q.length) for (const nb of adj.get(q.shift()) || []) if (!seen.has(nb)) { seen.add(nb); q.push(nb); }
    for (const c of w.sites.cities) assert.ok(seen.has(c.gates.n.node), c.id);
    for (const id of ['airfield', 'launch', 'summit', 'rustwild_gate', ...w.sites.rustwild.camps.map(c => c.id), 'elderwood_gate', 'switchback_top', 'farm_yard'])
      assert.ok(seen.has(id), `${id} is on the network`);
    assert.equal(w.sites.bridges.length, 3);
    assert.ok(w.sites.bridges.some(b => b.high));
    for (const b of w.sites.bridges) assert.equal(w.objects[b.id].kind, 'bridge_deck');
  });
}

test('huge trees: a giant forest of 40-60 m trunks 2.8-4.1 m across, and fallen giants you can drive over', () => {
  const g = W7.objects.filter(o => o.kind === 'tree_giant');
  assert.ok(g.length >= 30, `${g.length} giants`);
  for (const o of g) {
    const h = objectHeight(o);
    assert.ok(h >= 39.9 && h <= 60.1, `giant ${o.id} is ${h} m`);
    assert.ok(o.shape.r * 2 >= 2.7 && o.shape.r * 2 <= 4.2, `giant ${o.id} is ${(o.shape.r * 2).toFixed(2)} m across`);
    assert.equal(o.breakAt, null);
    assert.equal(W7.biomeAt(o.x, o.z), 'Elderwood');
  }
  assert.equal(KINDS.tree_giant.breakAt, null);
  const logs = W7.objects.filter(o => o.kind === 'log' && o.giant);
  assert.ok(logs.length >= 4, `${logs.length} fallen giants`);
  for (const l of logs) {
    // the berm comes up to within ~0.4 m of the log's top beside it, so a wheel can climb on
    const top = l.y + l.shape.lift + l.shape.hy;
    const side = Math.max(...[-1, 1].map(s => W7.heightAt(l.x + Math.cos(l.yaw) * s * (l.shape.hx + 0.6), l.z - Math.sin(l.yaw) * s * (l.shape.hx + 0.6))));
    assert.ok(top - side < 0.9, `fallen giant ${l.id}: ${(top - side).toFixed(2)} m step`);
  }
});

test('paved roads look paved: asphalt highways and lanes, concrete yards and runway; the classic map never paints either', () => {
  const surfOn = (cls) => { const r = W7.roads.find(q => q.cls === cls && q.kind !== 'bridge'); const p = r.pts[Math.floor(r.pts.length / 2)]; return W7.surfaceAt(p[0], p[1]).name; };
  assert.equal(surfOn('highway'), 'asphalt');
  assert.equal(surfOn('lane'), 'asphalt');
  assert.equal(surfOn('street'), 'asphalt');
  const l = W7.sites.launch;
  assert.equal(W7.surfaceAt(l.pad.x, l.pad.z).name, 'concrete');
  const ap = W7.sites.airport.apron;
  assert.equal(W7.surfaceAt((ap.x0 + ap.x1) / 2, (ap.z0 + ap.z1) / 2).name, 'concrete');
  for (const p of W7.sites.places.filter(q => q.yard)) assert.equal(W7.surfaceAt(p.x, p.z).name, 'concrete', p.id);
  const c = generateWorld({ seed: 7 });
  for (const s of c.surface) if (s > 10) assert.fail('the classic world painted a county surface');
  const S = Object.fromEntries(SURFACES.map(x => [x.name, x]));
  for (const k of ['grip', 'sink', 'drag']) { assert.equal(S.asphalt[k], S.road[k], k); assert.equal(S.concrete[k], S.road[k], k); }
});

test('mountains: named peaks stand above the range, scree lies at cliff feet', () => {
  const peaks = W7.sites.survey.filter(v => v.kind === 'summit');
  for (const name of ['Thornhorn', 'Wardenspire']) {
    const p = peaks.find(v => v.name === name);
    assert.ok(p, name);
    // the summit is the top of its own neighbourhood: nothing within 400 m is higher
    let hi = -Infinity;
    for (let z = -400; z <= 400; z += 8) for (let x = -400; x <= 400; x += 8) if (x * x + z * z < 160000) hi = Math.max(hi, W7.heightAt(p.x + x, p.z + z));
    assert.ok(p.y > 300 && p.y >= hi - 1.5, `${name} ${p.y} m, highest nearby ${hi.toFixed(0)} m`);
    assert.ok(W7.labels.some(l => l.text === name), `${name} is on the map`);
  }
  let scree = 0;
  for (let k = 0; k < W7.surface.length; k += 7) if (W7.biome[k] === 13 && W7.surface[k] === 4) scree++;
  assert.ok(scree > 500, `${scree} scree samples in the mountains`);
});

test('a world sent from the worker (no functions) gets the same accessors back', async () => {
  const { attachWorldFns } = await import('../js/world/world-async.js');
  const plain = {};
  for (const k of Object.keys(W7)) if (typeof W7[k] !== 'function') plain[k] = W7[k];
  const w = attachWorldFns(structuredClone(plain));
  assert.equal(w.labels, w.sites.labels, 'labels stay one array');
  assert.equal(worldHash(w), worldHash(W7));
  for (let q = 0; q < 400; q++) {
    const x = -1500 + (q * 7919) % 3000 + 0.37, z = -1500 + (q * 104729) % 3000 + 0.61;
    assert.equal(w.heightAt(x, z), W7.heightAt(x, z));
    assert.deepEqual(w.normalAt(x, z), W7.normalAt(x, z));
    assert.equal(w.waterAt(x, z), W7.waterAt(x, z));
    assert.equal(w.surfaceAt(x, z), W7.surfaceAt(x, z));
    assert.equal(w.biomeAt(x, z), W7.biomeAt(x, z));
    assert.equal(w.roadDistAt(x, z), W7.roadDistAt(x, z));
  }
});
