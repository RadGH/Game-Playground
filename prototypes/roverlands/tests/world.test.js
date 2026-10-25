// Roverlands world generator — node tests.  Run: node --test prototypes/roverlands/tests/world.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, generateWorldSteps, worldHash, objectHeight, SURFACES, bilinear } from '../js/world/worldgen.js';

const SEEDS = [7, 1234];
const worlds = new Map();
const W = (seed) => { if (!worlds.has(seed)) worlds.set(seed, generateWorld({ seed })); return worlds.get(seed); };

test('the same seed gives the same world, a different seed a different one', () => {
  const a = worldHash(W(7));
  const b = worldHash(generateWorld({ seed: 7 }));
  assert.equal(a, b);
  assert.notEqual(a, worldHash(W(1234)));
});

test('generation stays inside its time budget (browser target 1.5 s)', () => {
  let best = Infinity;
  for (let r = 0; r < 2; r++) { const t = performance.now(); generateWorld({ seed: 99 + r }); best = Math.min(best, performance.now() - t); }
  assert.ok(best < 1500, `took ${best.toFixed(0)} ms`);
});

test('the step generator ends with the world and climbs to 1', () => {
  let last = null, prev = -1;
  for (const s of generateWorldSteps({ seed: 3 })) { assert.ok(s.progress >= prev); prev = s.progress; last = s; }
  assert.equal(last.progress, 1);
  assert.equal(last.world.dim, 769);
});

test('the contract shape: sizes, arrays, accessors, surfaces', () => {
  const w = W(7);
  assert.equal(w.size, 1536); assert.equal(w.cell, 2); assert.equal(w.dim, 769);
  assert.equal(w.heights.length, 769 * 769); assert.equal(w.surface.length, 769 * 769);
  const names = ['grass', 'dirt', 'mud', 'sand', 'gravel', 'rock', 'snow', 'road', 'ice', 'farm', 'shallows'];
  names.forEach((n, i) => { assert.equal(SURFACES[i].id, i); assert.equal(SURFACES[i].name, n); });
  for (const s of w.surface) assert.ok(s < SURFACES.length);
  const n = w.normalAt(10, 10);
  assert.equal(n.length, 3); assert.ok(n[1] > 0 && Math.abs(Math.hypot(...n) - 1) < 1e-6);
  assert.equal(typeof w.biomeAt(0, 0), 'string');
  assert.ok(w.surfaceAt(0, 640).name === 'road', 'the home pad is paved');
  // every surface kind is used somewhere — every biome made it onto the map
  const used = new Set(w.surface);
  for (const id of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) assert.ok(used.has(id), `surface ${SURFACES[id].name} never used`);
});

test('heightAt at a grid node is exactly the array value (one ground for physics and drawing)', () => {
  const w = W(7);
  for (let k = 0; k < 2000; k++) {
    const i = (k * 7919) % w.dim, j = (k * 104729) % w.dim;
    const x = -w.size / 2 + i * w.cell, z = -w.size / 2 + j * w.cell;
    assert.equal(w.heightAt(x, z), w.heights[j * w.dim + i]);
  }
  assert.equal(bilinear(w.heights, 0, 0), w.heightAt(0, 0));
});

for (const seed of SEEDS) {
  test(`seed ${seed}: every flag is reachable from home along the road graph`, () => {
    const w = W(seed);
    const adj = new Map();
    for (const e of w.roadGraph.edges) {
      if (!adj.has(e.a)) adj.set(e.a, []); if (!adj.has(e.b)) adj.set(e.b, []);
      adj.get(e.a).push(e.b); adj.get(e.b).push(e.a);
    }
    const seen = new Set(['home']), q = ['home'];
    while (q.length) for (const nb of adj.get(q.shift()) || []) if (!seen.has(nb)) { seen.add(nb); q.push(nb); }
    assert.equal(w.sites.flags.length, 4);
    for (const f of w.sites.flags) {
      assert.ok(seen.has('flag_' + f.id), `flag ${f.id} not on the network`);
      // and the road really ends at the flag
      const road = w.roads.find(r => r.to === 'flag_' + f.id || r.from === 'flag_' + f.id);
      const end = road.to === 'flag_' + f.id ? road.pts[road.pts.length - 1] : road.pts[0];
      assert.ok(Math.hypot(end[0] - f.x, end[1] - f.z) < 1, `road to ${f.id} stops short`);
      assert.ok(Math.hypot(f.x - w.sites.home.x, f.z - w.sites.home.z) > 400, `flag ${f.id} too close to home`);
    }
    // each flag sits in its own biome
    const bio = Object.fromEntries(w.sites.flags.map(f => [f.id, w.biomeAt(f.x, f.z)]));
    assert.equal(bio.bog, 'Mudflats'); assert.equal(bio.canyon, 'Red-rock canyon'); assert.equal(bio.summit, 'Snowy uplands');
    assert.equal(bio.river, 'River valley');
  });

  test(`seed ${seed}: roads and gravel roads never climb faster than ~25% (tracks are the rough way)`, () => {
    const w = W(seed);
    for (const r of w.roads) {
      if (r.kind === 'bridge') continue;
      const limit = r.cls === 'track' ? 0.5 : 0.28;   // 0.18-0.19 profile clamp + banking + bilinear between samples
      for (let i = 2; i < r.pts.length; i++) {
        const a = r.pts[i - 2], b = r.pts[i];
        const g = Math.abs(w.heightAt(b[0], b[1]) - w.heightAt(a[0], a[1])) / 4;
        assert.ok(g <= limit, `road ${r.id} (${r.from}->${r.to}) grade ${g.toFixed(2)} at ${b[0].toFixed(0)},${b[1].toFixed(0)}`);
      }
      // and the road surface is where the road says it is
      for (let i = 0; i < r.pts.length; i += 10) {
        const p = r.pts[i];
        if (r.ford) continue;
        assert.ok(Math.abs(w.heightAt(p[0], p[1]) - p[2]) < 0.6, `road ${r.id} drifts off its profile at ${i}`);
      }
    }
  });

  test(`seed ${seed}: the fords are shallow water, the river elsewhere is deep, the bridge spans it`, () => {
    const w = W(seed);
    const fords = w.roads.filter(r => r.ford);
    assert.equal(fords.length, 2);
    for (const r of fords) {
      const wet = r.pts.filter(p => w.waterAt(p[0], p[1]) != null);
      assert.ok(wet.length >= 8, 'a ford crosses water');
      for (const p of wet) {
        const d = w.waterAt(p[0], p[1]) - w.heightAt(p[0], p[1]);
        assert.ok(d > 0 && d <= 0.6, `ford water ${d.toFixed(2)} m deep`);
      }
      const mid = wet[wet.length >> 1];
      assert.equal(w.surfaceAt(mid[0], mid[1]).name, 'shallows');
    }
    let deep = 0;
    for (const [x, z] of w.river.pts) { const lv = w.waterAt(x, z); if (lv != null && lv - w.heightAt(x, z) > 2) deep++; }
    assert.ok(deep > w.river.pts.length * 0.6, 'most of the river is too deep to drive');
    const br = w.sites.bridges[0];
    assert.ok(br && w.objects[br.id].kind === 'bridge_deck');
    const deck = w.objects[br.id];
    assert.ok(deck.y + 2 * deck.shape.hy - br.y < 1e-6 && deck.y + 2 * deck.shape.hy - br.y > -1e-6, 'deck top = bridge y');
    const midZ = (br.z0 + br.z1) / 2;
    assert.ok(w.waterAt(br.x0, midZ) != null && br.y > w.waterAt(br.x0, midZ) + 2, 'the deck is above the water');
  });

  test(`seed ${seed}: objects — ids are indices, none in deep water, none on a road, sane shapes, count for physics`, () => {
    const w = W(seed);
    assert.ok(w.objects.length >= 3000 && w.objects.length <= 6500, `${w.objects.length} objects`);
    const ok = new Set(['bridge_deck', 'bridge_rail', 'bridge_pier']);
    w.objects.forEach((o, i) => {
      assert.equal(o.id, i);
      assert.ok(['cyl', 'box', 'ball', 'wedge'].includes(o.shape.t));
      assert.ok(o.breakAt === null || o.breakAt > 0);
      assert.ok(['topple', 'shatter', 'flatten'].includes(o.fall));
      assert.ok(objectHeight(o) > 0);
      if (ok.has(o.kind)) return;
      const lv = w.waterAt(o.x, o.z);
      if (lv != null) assert.ok(lv - w.heightAt(o.x, o.z) < 0.4, `${o.kind} ${i} stands in ${(lv - w.heightAt(o.x, o.z)).toFixed(2)} m of water`);
      assert.ok(w.roadDistAt(o.x, o.z) > 0, `${o.kind} ${i} on a road at ${o.x.toFixed(0)},${o.z.toFixed(0)}`);
      // standing on the ground: base within a metre of the land (logs and ramps rest on their low point)
      assert.ok(Math.abs(o.y - w.heightAt(o.x, o.z)) < 1.2, `${o.kind} ${i} floats or is buried`);
    });
    const kinds = new Set(w.objects.map(o => o.kind));
    for (const k of ['tree_pine', 'tree_birch', 'tree_oak', 'sapling', 'bush', 'reeds', 'fence', 'log', 'rock_m', 'boulder', 'ramp', 'hay_bale', 'crate', 'barrel', 'sign', 'bridge_deck'])
      assert.ok(kinds.has(k), `no ${k}`);
    // breakable things break, big ones do not
    for (const o of w.objects) {
      if (o.kind === 'bush') assert.equal(o.fall, 'flatten');
      if (o.kind === 'boulder' || o.kind === 'log') assert.equal(o.breakAt, null);
    }
    assert.ok(w.decor.length > 2000);
  });

  test(`seed ${seed}: sites — home, pads, ramps, labels`, () => {
    const w = W(seed);
    const s = w.sites;
    assert.ok(s.pads.length >= 24);
    assert.equal(s.pads[0].vehicle, 'trail_jeep'); assert.equal(s.pads[1].vehicle, 'dirtbike');
    for (const p of s.pads) assert.ok(Math.abs(w.heightAt(p.x, p.z) - p.y) < 0.15, 'pads are level');
    assert.ok(s.ramps.length >= 7);
    for (const r of s.ramps) assert.equal(w.objects[r.id].shape.t, 'wedge');
    assert.ok(s.labels.length >= 12 && w.labels === s.labels);
    assert.ok(Math.abs(w.heightAt(s.home.x, s.home.z) - s.home.y) < 0.05);
  });
}

test('prop pads come after the vehicle pads, on clear ground; the runway is long, flat, paved and empty', () => {
  const w = W(7);
  const pads = w.sites.pads;
  assert.ok(pads.length <= 72, `${pads.length} pads`);      // room cap is MAX_ENTS = 96: keep room for spawns
  const first = pads.findIndex(p => p.prop);
  assert.ok(first > 0 && pads.slice(first).every(p => p.prop), 'every prop pad is after every vehicle pad');
  const count = (id, area) => pads.filter(p => p.vehicle === id && (!area || p.area === area)).length;
  assert.equal(count('crate', 'home'), 6); assert.equal(count('bag'), 4); assert.equal(count('barrel'), 3);
  assert.equal(count('jetpack'), 2); assert.equal(count('ball'), 2); assert.equal(count('crate', 'sandbox'), 4);
  for (const f of w.sites.flags) assert.equal(count('crate', 'flag_' + f.id), 1);
  for (const p of pads) {
    const clear = p.vehicle === 'ball' ? 3 : p.prop ? 0.9 : 2.5;
    for (const o of w.objects) {
      // distance from the pad to the object's footprint (a box in its own frame, or a circle)
      const dx = p.x - o.x, dz = p.z - o.z, c = Math.cos(o.yaw || 0), sn = Math.sin(o.yaw || 0);
      let d;
      if (o.shape.t === 'box' || o.shape.t === 'wedge') {
        const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
        d = Math.hypot(Math.max(0, Math.abs(lx) - o.shape.hx), Math.max(0, Math.abs(lz) - o.shape.hz));
      } else d = Math.hypot(dx, dz) - o.shape.r;
      assert.ok(d > clear, `${p.vehicle} pad at ${p.x.toFixed(0)},${p.z.toFixed(0)} overlaps ${o.kind} ${o.id}`);
    }
    for (const q of pads) if (q !== p) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) >= 1.0, 'pads overlap');
    assert.equal(w.waterAt(p.x, p.z), null);
  }
  const rw = w.sites.runway;
  assert.ok(Math.hypot(rw.x1 - rw.x0, rw.z1 - rw.z0) >= 300 && rw.w >= 20);
  for (let t = 0; t <= 1; t += 1 / 150) {
    const x = rw.x0 + (rw.x1 - rw.x0) * t, z = rw.z0 + (rw.z1 - rw.z0) * t;
    for (const off of [-rw.w / 2 + 1, 0, rw.w / 2 - 1]) {
      assert.ok(Math.abs(w.heightAt(x, z + off) - rw.y) < 0.35, `runway not flat at ${x.toFixed(0)}`);
      assert.equal(w.surfaceAt(x, z + off).name, 'road');
    }
  }
  for (const o of w.objects) {
    const inside = o.x > rw.x0 - 5 && o.x < rw.x1 + 5 && Math.abs(o.z - rw.z0) < rw.w / 2 + 5;
    assert.ok(!inside, `${o.kind} ${o.id} on the runway`);
  }
});

test('opts.vehicles fills the pads in turn', () => {
  const w = generateWorld({ seed: 5, vehicles: ['a', 'b', 'c'] });
  assert.deepEqual(w.sites.pads.slice(0, 4).map(p => p.vehicle), ['a', 'b', 'c', 'a']);
});
