// Planet Kit — brooks, streams and lakes in the planet pass (js/planetpass.js), carved into the ground
// (js/planetgen.js): narrow channels never climb and run into bigger water at its level; each lake has its water above
// its bed everywhere inside, its shore at its level, a river leaving it from the water, no town, road or launch pad in it,
// the ship floats on it; the same seed gives the same lakes; a patch over a lake shore still morphs exactly.
//   node --test planetkit/tests/lakes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen, waterLook } from '../js/planetgen.js';
import { makeMoonGen } from '../js/moongen.js';
import { makePlanetPass, kindOf, LAKE } from '../js/planetpass.js';
import { makeFrame } from '../js/frame.js';
import { launchSite } from '../js/spot.js';
import { buildPatch } from '../js/chunk.js';
import { makeEnv } from '../js/sim/env.js';
import { cubeToFace } from '../js/sphere.js';

const gen = makePlanetGen(BODIES.planet);
const pass = makePlanetPass(gen);
gen.setFeatures(pass);
const R = gen.R;
const at = (pts, k) => [pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]];
const nrm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
/** A point of a lake's grid as a unit direction (i, j: grid steps from the middle). */
const gridDir = (l, i, j) => { const { E, N, G } = l.box, x = i * G / R, z = j * G / R; return nrm([l.dir[0] + E[0] * x + N[0] * z, l.dir[1] + E[1] * x + N[1] * z, l.dir[2] + E[2] * x + N[2] * z]); };
/** Points inside each lake (grid points well inside its shore). */
function insidePoints(l, step = 2) {
  const out = [], { n, sdf } = l.box;
  for (let j = 0; j < n; j += step) for (let i = 0; i < n; i += step) if (sdf[j * n + i] < -40) out.push(gridDir(l, i - LAKE.half, j - LAKE.half));
  return out;
}

test('brooks, streams and rivers: all three kinds, sized by the land draining into them', () => {
  const k = pass.stats.kinds;
  assert.ok(k.brook > 100 && k.stream > 60 && k.river > 100, JSON.stringify(pass.stats));
  for (const r of pass.rivers) {
    let w = r.width[0]; for (let i = 1; i < r.width.length - 1; i++) w = Math.max(w, r.width[i]);
    assert.equal(r.kind, kindOf(w), `river ${r.id}`);
    assert.ok(Math.min(...r.width) >= 3 - 1e-9, `river ${r.id} narrower than a brook`);
    r.depth.forEach((d, i) => assert.ok(d > 0.2 && d < 8, `river ${r.id} depth ${d} at ${i}`));
  }
  // (M7: with roads routed on the land the pass takes ~3.5–4 s alone, up to ~10 s while the other test files run beside it)
  assert.ok(pass.stats.ms < 12000, `pass took ${pass.stats.ms} ms`);
});

test('narrow channels never climb, and run into bigger water at its level', () => {
  let joins = 0;
  for (const r of pass.rivers) {
    for (let k = 1; k < r.surface.length; k++) assert.ok(r.surface[k] <= r.surface[k - 1] + 1e-9, `river ${r.id} climbs at ${k}`);
    if (r.join?.path == null) continue;
    const m = pass.rivers[r.join.path], k = r.join.k, n = r.surface.length;
    assert.ok(m && k >= 0 && k < m.surface.length, `river ${r.id} joins a real point`);
    const end = at(r.pts, n - 1), there = at(m.pts, k);
    assert.ok(Math.acos(Math.min(1, end[0] * there[0] + end[1] * there[1] + end[2] * there[2])) * R < 1, `river ${r.id} ends on its river's line`);
    assert.ok(r.surface[n - 1] <= m.surface[k] + 1e-6, `river ${r.id} meets ${m.id} at or under its level (${r.surface[n - 1].toFixed(2)} vs ${m.surface[k].toFixed(2)})`);
    assert.ok(m.width[k] >= r.width[n - 2] - 1e-6, `river ${r.id} (${r.width[n - 2].toFixed(1)} m) joins narrower water (${m.width[k].toFixed(1)} m)`);
    joins++;
  }
  assert.ok(joins > 200, `${joins} joins`);
});

test('lakes: a few, each with its level, depth, area and the river that drains it', () => {
  // (crater lakes from the world plan come on top of the drainage's own)
  const drained = pass.lakes.filter(l => !l.crater).length;
  assert.ok(drained >= 6 && drained <= LAKE.max, `${drained} lakes (+ ${pass.lakes.length - drained} crater lakes)`);
  for (const l of pass.lakes) {
    assert.ok(l.level > 2 && l.depth >= 3 && l.area >= 0.4e6 && l.area <= LAKE.maxArea * 1.2, JSON.stringify({ level: l.level, depth: l.depth, area: l.area }));
    const out = pass.rivers[l.river];
    if (l.crater) continue;                 // (a crater lake fills its caldera: no river drains it)
    assert.ok(out && out.from?.lake === l.id, `lake ${l.id} has an outflow`);
    const d0 = pass.lakeNear(at(out.pts, 0));
    assert.ok(d0 && d0.lake === l && d0.d < 0, `lake ${l.id}: the outflow starts in the water`);
    assert.equal(out.surface[0], l.level, `lake ${l.id}: the outflow leaves at the lake's level`);
    for (const id of l.inflows) {
      const r = pass.rivers[id], n = r.pts.length / 3, e = pass.lakeNear(at(r.pts, n - 1));
      assert.ok(e && e.lake === l && e.d < 0, `river ${id} ends in lake ${l.id}`);
      assert.ok(r.surface[n - 1] <= l.level + 1e-9 && r.surface[n - 1] > l.level - 1.5, `river ${id} meets lake ${l.id} at its level (${r.surface[n - 1].toFixed(2)} vs ${l.level})`);
      assert.deepEqual(r.join, { lake: l.id });
    }
    // no river runs on through a lake (each stops at the shore or starts in it)
    for (const r of pass.rivers) {
      const n = r.pts.length / 3;
      for (let k = 1; k < n - 1; k++) { const q = pass.lakeNear(at(r.pts, k)); assert.ok(!(q && q.d < -60), `river ${r.id} runs through lake ${q?.lake.id} at ${k}`); }
    }
  }
});

test('a lake holds its water: the bed below the level everywhere inside, the shore at the level, the land rising from it', () => {
  let all = 0;
  for (const l of pass.lakes) {
    const pts = insidePoints(l);
    assert.ok(pts.length >= 4, `lake ${l.id}: ${pts.length} inside points`);
    for (const d of pts) { const lk = pass.lakeNear(d), h = gen.heightAt(d, 0.9); if (lk.d < 0) assert.ok(h < l.level - 0.1, `lake ${l.id}: bed ${h.toFixed(2)} over the level ${l.level}`); }
    // the shore: between grid points either side of it (on every other row), where lakeNear says 0 (bisection), ground there ≈ level
    let shores = 0;
    const { n, sdf } = l.box, h0 = LAKE.half;
    for (let j = 0; j < n - 1 && shores < 40; j += 2) for (let i = 0; i < n - 1; i++) {
      const o = j * n + i; if ((sdf[o] < 0) === (sdf[o + 1] < 0)) continue;
      const w = sdf[o] < 0 ? 1 : -1, i0 = sdf[o] < 0 ? i : i + 1;          // from the wet point towards the dry one
      const dirAt = t => gridDir(l, i0 + w * t - h0, j - h0);
      if (!(pass.lakeNear(dirAt(0))?.d < 0) || !(pass.lakeNear(dirAt(1))?.d > 0)) continue;
      let lo = 0, hi = 1;
      for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2, q = pass.lakeNear(dirAt(m)); if (q && q.d < 0) lo = m; else hi = m; }
      const h = gen.heightAt(dirAt(hi), 0.9), rv0 = pass.riverNear(dirAt(hi));
      if (rv0 && rv0.d < rv0.width * 3 + 200) continue;             // (a river's mouth or the outflow: its own channel and banks)
      assert.ok(Math.abs(h - l.level) < 0.8, `lake ${l.id}: shore ground ${h.toFixed(2)} vs level ${l.level}`);
      // a little further out the land stands at or above the water
      const out = dirAt(hi + 25 / l.box.G);   // (25 m on, the same way)
      if ((pass.lakeNear(out)?.d ?? 99) > 0) assert.ok(gen.heightAt(out, 0.9) > l.level - 0.05, `lake ${l.id}: land beside the shore under the water`);
      shores++;
    }
    assert.ok(shores >= 3, `lake ${l.id}: found its shore ${shores} times`);
    all += shores;
  }
  assert.ok(all > 150, `${all} shore points checked`);
});

test('no town, road or launch pad in a lake; the near planting keeps off it', () => {
  for (const t of pass.towns) { const lk = pass.lakeNear(t.dir); assert.ok(!lk || lk.d > t.radius * 1.5, `town ${t.id} by lake ${lk?.lake.id} (${lk?.d.toFixed(0)} m)`); }
  for (const rd of pass.roads) for (let k = 0; k < rd.pts.length / 3; k++) { const lk = pass.lakeNear(at(rd.pts, k)); assert.ok(!lk || lk.d > rd.width, `road ${rd.id} in lake ${lk?.lake.id}`); }
  const site = launchSite(gen, pass); const lk = pass.lakeNear(site.dir); assert.ok(!lk || lk.d > 60, 'the pad is off any lake');
  const l = pass.lakes[0], F = makeFrame(gen, l.dir, { spacing: 0.9 });
  assert.equal(F.avoid(0, 0), true, 'nothing planted in the lake');
  const w = F.waterAt(0, 0);
  assert.equal(w.kind, 'lake'); assert.ok(w.depth > 0.1 && Math.abs(w.surface - (l.level - gen.heightAt(l.dir, 0.9))) < 0.05, JSON.stringify(w));
});

test('the ship floats on a lake at its level', () => {
  const env = makeEnv(BODIES, gen, makeMoonGen(BODIES.moon));
  for (const l of pass.lakes.slice(0, 4)) assert.equal(env.water('planet', l.dir, 0), l.level);
  const l = pass.lakes[0];
  const far = gridDir(l, LAKE.half - 1, LAKE.half - 1);
  assert.notEqual(env.water('planet', far, 0), l.level, 'not outside it');
});

test('the same seed gives the same lakes, to the bit', () => {
  const g2 = makePlanetGen(BODIES.planet), p2 = makePlanetPass(g2);
  assert.equal(p2.lakes.length, pass.lakes.length);
  pass.lakes.forEach((l, i) => {
    const m = p2.lakes[i];
    assert.deepEqual([m.dir, m.level, m.depth, m.area, m.river, m.inflows], [l.dir, l.level, l.depth, l.area, l.river, l.inflows]);
    assert.deepEqual(Array.from(m.box.sdf), Array.from(l.box.sdf));
  });
  assert.deepEqual(p2.rivers.map(r => r.kind), pass.rivers.map(r => r.kind));
  const q = gridDir(pass.lakes[2], 3.3, -7.7); assert.deepEqual(p2.lakeNear(q).d, pass.lakeNear(q).d);
});

test('a patch over a lake shore still morphs exactly into its parent (heights and colours)', () => {
  // a level-12 patch on the shore of the first lake (≈ 70 m), and its parent
  const l = pass.lakes[0];
  let d = null;
  for (let s = 50; s < 5000 && !d; s += 50) { const q = gridDir(l, s / l.box.G, 0), lk = pass.lakeNear(q); if (lk && lk.d > 0) d = q; }
  const ax = Math.abs(d[0]), ay = Math.abs(d[1]), az = Math.abs(d[2]), m = Math.max(ax, ay, az), fu = cubeToFace([d[0] / m, d[1] / m, d[2] / m]);
  for (const L of [12, 9]) {
    const n = 2 ** L, i = Math.floor((fu.u + 1) / 2 * n), j = Math.floor((fu.v + 1) / 2 * n);
    const N = 16, parent = buildPatch(gen, { f: fu.f, level: L - 1, i: i >> 1, j: j >> 1 }, N), child = buildPatch(gen, { f: fu.f, level: L, i, j }, N);
    const pos = (p, v, mm) => [0, 1, 2].map(c => p.center[c] + p.position[v * 3 + c] + p.morph[v * 3 + c] * mm);
    const oa = (i & 1) * N / 2, ob = (j & 1) * N / 2;
    let worst = 0;
    for (let b = 0; b <= N; b += 2) for (let a = 0; a <= N; a += 2) {
      const w = pos(child, b * (N + 1) + a, 1), p = pos(parent, (ob + b / 2) * (N + 1) + oa + a / 2, 0);
      worst = Math.max(worst, Math.hypot(w[0] - p[0], w[1] - p[1], w[2] - p[2]));
      for (let c = 0; c < 4; c++) assert.equal(child.colorC[(b * (N + 1) + a) * 4 + c], parent.color[((ob + b / 2) * (N + 1) + oa + a / 2) * 4 + c], 'colours match the parent');
    }
    assert.ok(worst < 0.01, `level ${L}: off by ${worst} m`);
  }
});

test('the far ground shows a lake as water colour, without forest', () => {
  const l = pass.lakes[1], o = [0, 0, 0, 0], h = [0, 0, 0];
  gen.heights(l.dir[0], l.dir[1], l.dir[2], 30, h);
  gen.colorAt(l.dir[0], l.dir[1], l.dir[2], h[2], o, 30);
  // (M7) the lake's own Water Kit style for the biome there (clear mountain blue, peat brown, …), shallow → deep
  const L = waterLook('lake', gen.biomeAt(l.dir[0], l.dir[1], l.dir[2]));
  const near = [0, 1, 2].every(c => o[c] >= Math.min(L.shallow[c], L.deep[c]) - 0.08 && o[c] <= Math.max(L.shallow[c], L.deep[c]) + 0.08);
  assert.ok(near && o[3] === 0, `lake colour ${o.map(v => v.toFixed(2))} vs its style ${L.id}`);
});
