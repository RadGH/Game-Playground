// The hand-made county: does it meet the plan's numbers, and do the road, the ground and the bridge agree?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_MAP } from '../js/world/first-map.js';
import { buildWorld } from '../js/world/build-world.js';

const world = buildWorld(FIRST_MAP);
const county = world.roads.find(r => r.cls === 'county');
const len = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };

test('size and grid are the plan\'s: 3,072 m at 4 m', () => {
  assert.equal(world.size, 3072); assert.equal(world.cell, 4); assert.equal(world.dim, 769);
  assert.equal(world.heights.length, 769 * 769);
});

test('two towns about 2.3-2.8 km apart, each 140 m in radius, a road between them', () => {
  assert.equal(world.towns.length, 2);
  const [a, b] = world.towns, gap = Math.hypot(a.x - b.x, a.z - b.z);
  assert.ok(gap > 2200 && gap < 2800, `towns ${gap} m apart`);
  for (const t of world.towns) assert.ok(t.radius >= 130 && t.radius <= 175, `${t.name} radius ${t.radius}`);
  const secs = len(county.pts) / 20;                  // the plan's ~105 s by car, on an open road
  assert.ok(secs > 80 && secs < 135, `${secs} s between towns`);
});

test('same map in, same world out', () => {
  const again = buildWorld(FIRST_MAP);
  assert.deepEqual(again.buildings, world.buildings);
  assert.equal(Buffer.compare(Buffer.from(again.heights.buffer), Buffer.from(world.heights.buffer)), 0);
});

test('the ground under every road is the road (a tyre, a ribbon and a rail agree)', () => {
  let worst = 0;
  for (const r of world.roads) {
    const { from, to } = world.bridge?.road === r.id ? world.bridge : { from: 1e9, to: -1 };
    r.pts.forEach(([x, z, y], i) => {
      if (i >= from - 4 && i <= to + 4) return;           // the deck, not the ground, carries it here
      worst = Math.max(worst, Math.abs(world.heightAt(x, z) - y));
    });
  }
  assert.ok(worst < 0.25, `road and ground differ by ${worst} m`);
});

test('the county road never climbs more than a car can take at speed', () => {
  let worst = 0;
  for (let i = 4; i < county.pts.length; i++) worst = Math.max(worst, Math.abs(county.pts[i][2] - county.pts[i - 4][2]) / 8);
  assert.ok(worst <= 0.06, `grade ${worst}`);
});

test('the bridge: a straight deck, above the water, reaching dry ground at both ends', () => {
  const b = world.bridge;
  assert.ok(b && b.len > 50);
  assert.ok(b.deck - world.river.level >= 4.5);
  // every deck point sits on the chord of the box the wheels roll on
  const ux = (b.b[0] - b.a[0]) / b.len, uz = (b.b[1] - b.a[1]) / b.len;
  for (let i = b.from; i <= b.to; i++) {
    const [x, z, y] = county.pts[i], off = Math.abs((x - b.a[0]) * uz - (z - b.a[1]) * ux);
    assert.ok(off < 0.6, `deck point ${off} m off the box`); assert.equal(y, b.deck);
  }
  for (const end of [b.a, b.b]) {
    assert.ok(world.waterAt(end[0], end[1]) == null, 'abutment is in the river');
    assert.ok(Math.abs(world.heightAt(end[0], end[1]) - b.deck) < 1.3, 'the deck must meet the ground');
  }
  // and the river really is under the middle
  assert.equal(world.waterAt(b.cx, b.cz), world.river.level);
  assert.ok(world.heightAt(b.cx, b.cz) < world.river.level);
});

const pathGap = (x, z) => Math.min(1e9, ...world.footpaths.map(f => { const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1], t = Math.max(0, Math.min(1, ((x - f.a[0]) * dx + (z - f.a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - f.a[0] - dx * t, z - f.a[1] - dz * t); }));

test('nothing stands on a road, and every building fronts a pavement', () => {
  const { halfW, pavement } = world.lane;
  for (const b of world.buildings) {
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
    for (const [lx, lz] of [[-b.w / 2, b.d / 2], [b.w / 2, b.d / 2], [b.w / 2, -b.d / 2], [-b.w / 2, -b.d / 2], [0, 0]]) {
      const d = world.roadDistance(b.x + lx * c + lz * s, b.z - lx * s + lz * c);
      assert.ok(d >= halfW + pavement - 0.4, `${b.id} is ${d} m from a road centre`);
    }
    if (b.kind !== 'civic' && !b.site) assert.ok(world.roadDistance(b.door[0], b.door[1]) < halfW + pavement + 6.5 || pathGap(b.door[0], b.door[1]) < 8.5, `${b.id}'s door faces no street`);
  }
  for (const t of world.trees) assert.ok(world.roadDistance(t.x, t.z) > halfW + pavement, 'a tree on a road');
});

test('buildings do not overlap each other', () => {
  const bx = b => { const r = Math.hypot(b.w, b.d) / 2; return { b, r }; };
  const all = world.buildings.map(bx);
  const corners = b => { const s = Math.sin(b.yaw), c = Math.cos(b.yaw); return [[-b.w / 2, b.d / 2], [b.w / 2, b.d / 2], [b.w / 2, -b.d / 2], [-b.w / 2, -b.d / 2]].map(([x, z]) => [b.x + x * c + z * s, b.z - x * s + z * c]); };
  const inside = (b, [x, z]) => { const s = Math.sin(b.yaw), c = Math.cos(b.yaw), dx = x - b.x, dz = z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < b.w / 2 - 0.05 && Math.abs(lz) < b.d / 2 - 0.05; };
  for (const A of all) for (const B of all) if (A !== B && Math.hypot(A.b.x - B.b.x, A.b.z - B.b.z) < A.r + B.r) for (const p of corners(A.b)) assert.ok(!inside(B.b, p), `${A.b.id} runs into ${B.b.id}`);
});

test('the pavement loops are on pavement', () => {
  const { halfW, pavement } = world.lane;
  for (const b of world.blocks) for (const [x, z] of b.loop) {
    const d = world.roadDistance(x, z);
    assert.ok(d > halfW - 0.5 && (d < halfW + pavement + 0.5 || pathGap(x, z) < 0.1), `${b.id} corner off the pavement`);
  }
});

test('ids hold no coordinates, and the map carries a zone (the bigger map needs both)', () => {
  assert.ok(world.zone);
  for (const r of world.roads) assert.ok(!/\d{3,}/.test(r.id), r.id);
  for (const b of world.buildings) assert.ok(!/-?\d+\.\d+/.test(b.id), b.id);
});

test('the sim can read this without a browser, a canvas or three.js', async () => {
  const fs = await import('node:fs');
  for (const f of ['first-map', 'build-world', 'routes', 'rails', 'pavement', 'autopilot']) {
    const src = fs.readFileSync(new URL(`../js/world/${f}.js`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.ok(!/from 'three'|document\.|window\.|Math\.random|Date\.now|performance\./.test(src), `${f}.js must stay pure`);
  }
});
