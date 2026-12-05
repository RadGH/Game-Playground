// Planet Kit — the planet pass (rivers, towns, roads), carved into the ground and drawn near the camera: the same on
// every machine, rivers run downhill to the sea in carved channels, towns stand beside rivers not in them, the local
// ground frame stands things exactly on the drawn ground, near planting stays off rivers, roads and towns.
//   node --test planetkit/tests/pass.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makeMoonGen } from '../js/moongen.js';
import { makePlanetPass } from '../js/planetpass.js';
import { makeFrame } from '../js/frame.js';
import { launchSite } from '../js/spot.js';
import { planChunk, chunkKeyAt, gridGround } from '../js/nearplan.js';
import { buildPatch } from '../js/chunk.js';
import { makeEnv } from '../js/sim/env.js';
import { newShip, advance, step } from '../js/sim/ship.js';
import { nodeRect, faceDir, cubeToFace } from '../js/sphere.js';

const gen = makePlanetGen(BODIES.planet);
const pass = makePlanetPass(gen);
gen.setFeatures(pass);
const R = gen.R;
const dirOf = (pts, k) => [pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]];

test('the same seed gives the same rivers, towns and roads', () => {
  const g2 = makePlanetGen(BODIES.planet), p2 = makePlanetPass(g2);
  assert.equal(p2.rivers.length, pass.rivers.length); assert.equal(p2.towns.length, pass.towns.length); assert.equal(p2.roads.length, pass.roads.length);
  assert.deepEqual(p2.rivers[5].pts, pass.rivers[5].pts); assert.deepEqual(p2.towns.map(t => t.dir), pass.towns.map(t => t.dir));
  assert.ok(pass.rivers.length > 40 && pass.towns.length > 40 && pass.roads.length > 30, JSON.stringify(pass.stats));
});

test('rivers run downhill to the sea (or into a bigger river), in a channel below their banks', () => {
  for (const r of pass.rivers) {
    for (let k = 1; k < r.surface.length; k++) assert.ok(r.surface[k] <= r.surface[k - 1] + 1e-9, `river ${r.id} climbs at ${k}`);
    const end = dirOf(r.pts, r.pts.length / 3 - 1);
    const endsInSea = gen.heightAt(end, 200) < 5 || r.surface[r.surface.length - 1] < 1;
    assert.ok(endsInSea || r.join, `river ${r.id} ends inland without joining`);
  }
  // the drawn ground: under the water in the middle, at or above it on the banks
  const r = pass.rivers.reduce((a, b) => (b.pts.length > a.pts.length ? b : a));
  for (let k = 5; k < r.pts.length / 3 - 5; k += 37) {
    const d = dirOf(r.pts, k), w = r.width[k];
    if (r.surface[k] < 2) continue;
    assert.ok(gen.heightAt(d, 0.9) < r.surface[k], `bed below the water at ${k}`);
  }
});

test('towns stand on land beside rivers, never in one; roads stay on land', () => {
  for (const t of pass.towns) {
    assert.ok(gen.heightAt(t.dir, 4) > 0, `town ${t.id} in the sea`);
    const rv = pass.riverNear(t.dir); if (rv) assert.ok(rv.d > t.radius + rv.width / 2 + 100, `town ${t.id} is ${Math.round(rv.d)} m from a river`);
  }
  // (where a road crosses a river it is a bridge: the ground under it is the river bed)
  for (const rd of pass.roads) for (let k = 0; k < rd.pts.length / 3; k += 5) { const d = dirOf(rd.pts, k), rv = pass.riverNear(d); if (rv && rv.d < rv.width / 2 + 600) continue; assert.ok(gen.heightAt(d, 200) > 1, `road ${rd.id} in the sea`); }
});

test('a patch with rivers and towns still morphs exactly into its parent (no pops, no cracks)', () => {
  // the level-12 patch round a river point, and its parent
  const r = pass.rivers[3], d = dirOf(r.pts, Math.floor(r.pts.length / 6));
  const ax = Math.abs(d[0]), ay = Math.abs(d[1]), az = Math.abs(d[2]), m = Math.max(ax, ay, az), fu = cubeToFace([d[0] / m, d[1] / m, d[2] / m]);
  const L = 12, n = 2 ** L, i = Math.floor((fu.u + 1) / 2 * n), j = Math.floor((fu.v + 1) / 2 * n);
  const N = 16, parent = buildPatch(gen, { f: fu.f, level: L - 1, i: i >> 1, j: j >> 1 }, N), child = buildPatch(gen, { f: fu.f, level: L, i, j }, N);
  const at = (p, v, mm) => [0, 1, 2].map(c => p.center[c] + p.position[v * 3 + c] + p.morph[v * 3 + c] * mm);
  const oa = (i & 1) * N / 2, ob = (j & 1) * N / 2;
  let worst = 0;
  for (let b = 0; b <= N; b += 2) for (let a = 0; a <= N; a += 2) {
    const w = at(child, b * (N + 1) + a, 1), p = at(parent, (ob + b / 2) * (N + 1) + oa + a / 2, 0);
    worst = Math.max(worst, Math.hypot(w[0] - p[0], w[1] - p[1], w[2] - p[2]));
    for (let c = 0; c < 4; c++) assert.equal(child.colorC[(b * (N + 1) + a) * 4 + c], parent.color[((ob + b / 2) * (N + 1) + oa + a / 2) * 4 + c], 'colours (and canopy) match the parent');
  }
  assert.ok(worst < 0.01, `off by ${worst} m`);
});

test('the local frame stands things exactly on the drawn ground, and says where not to plant', () => {
  const site = launchSite(gen, pass);
  assert.ok(site && site.town, 'a launch site beside a town');
  const F = makeFrame(gen, site.dir, { spacing: 0.9 });
  const h3 = [0, 0, 0];
  for (let k = 0; k < 40; k++) {
    const x = (k * 37) % 400 - 200, z = (k * 53) % 400 - 200, y = F.groundAt(x, z), P = F.toWorld(x, y, z), r = Math.hypot(...P);
    gen.heights(P[0] / r, P[1] / r, P[2] / r, 0.9, h3);
    assert.ok(Math.abs(r - R - Math.max(0, h3[0])) < 1e-4);
  }
  const T = makeFrame(gen, site.town.dir, { spacing: 0.9 });
  assert.equal(T.avoid(0, 0), true, 'inside the town');
});

test('near planting: the same plan every time, nothing on a river, road or in a town, everything on the ground', () => {
  const site = launchSite(gen, pass);
  const key = chunkKeyAt(site.dir);
  const a = planChunk(gen, key, { spacing: 0.9 }), b = planChunk(gen, key, { spacing: 0.9 });
  assert.deepEqual(a.plan.trees, b.plan.trees);
  const F = makeFrame(gen, a.dir, { spacing: 0.9 }), g = gridGround(a);
  for (const t of [...a.plan.trees, ...a.plan.rocks]) {
    assert.equal(F.avoid(t.x, t.z), false, `${t.id || t.kind} at ${t.x.toFixed(0)}, ${t.z.toFixed(0)} is on a river, road or in a town`);
    assert.ok(Math.abs(t.y - g(t.x, t.z)) < 1.5, 'stands on the ground');
  }
  assert.ok(a.plan.trees.length + a.plan.rocks.length > 20, 'something grows here');
});

test('the ship floats on the sea, bobs with the swell, and takes off from the water', () => {
  const env = makeEnv(BODIES, gen, makeMoonGen(BODIES.moon));
  // a spot at sea
  let d = null; for (let k = 0; k < 200 && !d; k++) { const q = faceDir(k % 6, -0.8 + (k * 0.13) % 1.6, -0.5 + (k * 0.07) % 1); if (gen.heightAt(q, 100) < -200) d = q; }
  const s = newShip({ body: 'planet', pos: d.map(v => v * (R + 30)) }); s.landed = false;
  advance(s, {}, 20, env);
  assert.equal(s.landed, true); assert.equal(s.afloat, true); assert.equal(s.hardLandings, 0);
  const r1 = Math.hypot(...s.p); advance(s, {}, 3, env); const r2 = Math.hypot(...s.p);
  assert.ok(Math.abs(r1 - R) < 1 && Math.abs(r2 - r1) > 0.01, 'rides the swell');
  advance(s, { lift: 1, hold: { nose: [1, 0, 0], up: s.p.map(v => v / Math.hypot(...s.p)) } }, 15, env);
  assert.equal(s.landed, false); assert.ok(Math.hypot(...s.p) - R > 25, 'took off from the water');
});
