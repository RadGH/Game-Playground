// Water Kit — rivers have NO gaps, squares or steps (owner 2026-12-04): each river is one continuous ribbon; walking
// along it every 25 cm at many places across, the drawn surface is always there, sits on the river's own surface, and
// never jumps — round tight bends, across chunk cuts (a game's tile borders), where a stream joins, and on Oathwild's
// real rivers (whose swim grid must agree with what is drawn, lessons rule 22).  node --test waterkit/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { createWaterWorld, createWaterView, riverFromLine } = await import('../js/kit.js');
const { createTerrain } = await import('../../prototypes/oathwild/js/world/terrain.js');

/** Every triangle of the given meshes in a 2 m bucket grid; at(x, z) → the drawn height there (null = a hole). */
function sampler(meshes) {
  const B = new Map(), key = (i, k) => i * 100003 + k, tris = [];
  for (const m of meshes) {
    const P = m.geometry.getAttribute('position'), I = m.geometry.index.array;
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t], I[t + 1], I[t + 2]].map(j => [P.getX(j), P.getY(j), P.getZ(j)]), n = tris.push(v) - 1;
      const xs = v.map(p => p[0]), zs = v.map(p => p[2]);
      for (let i = Math.floor(Math.min(...xs) / 2); i <= Math.floor(Math.max(...xs) / 2); i++) for (let k = Math.floor(Math.min(...zs) / 2); k <= Math.floor(Math.max(...zs) / 2); k++) {
        const kk = key(i, k); if (!B.has(kk)) B.set(kk, []); B.get(kk).push(n);
      }
    }
  }
  return (x, z) => {
    for (const n of B.get(key(Math.floor(x / 2), Math.floor(z / 2))) || []) {
      const [a, b, c] = tris[n], d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, l3 = 1 - l1 - l2;
      if (l1 >= -1e-6 && l2 >= -1e-6 && l3 >= -1e-6) return l1 * a[1] + l2 * b[1] + l3 * c[1];
    }
    return null;
  };
}
/** Walk a river body every 25 cm at 11 places across (95% of its half width): returns the problems found. */
function walk(body, at, { tol = 0.03, maxStep = 0.025, surfaceAt = null } = {}) {
  const bad = [];
  for (const f of [-0.95, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 0.95]) {
    let prev = null, prevWant = null;
    for (let s = 0.05; s <= body.length - 0.05; s += 0.25) {
      let g = body.segs[0]; for (const q of body.segs) if (q.at <= s) g = q;
      const u = Math.min(g.l, s - g.at), cx = g.x0 + g.dx * u, cz = g.z0 + g.dz * u;
      const half = body.near(cx, cz).half, x = cx - g.dz * f * half, z = cz + g.dx * f * half;
      const y = at(x, z);
      if (y == null) { bad.push(`hole at ${x.toFixed(2)}, ${z.toFixed(2)} (s ${s.toFixed(2)}, across ${f})`); prev = null; continue; }
      const want = surfaceAt ? surfaceAt(x, z) : body.at(x, z)?.rest;
      if (want != null && Math.abs(y - want) > tol) bad.push(`off the surface by ${(y - want).toFixed(3)} m at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      // a step = the drawn surface jumping more than the river's own surface does over the same 25 cm
      if (prev != null && want != null && prevWant != null && Math.abs((y - prev) - (want - prevWant)) > maxStep + 0.1 * Math.abs(want - prevWant)) bad.push(`a step of ${(y - prev).toFixed(3)} m (the river falls ${(want - prevWant).toFixed(3)}) at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      prev = y; prevWant = want;
    }
  }
  return bad;
}
const flat = () => -3;

test('a winding river with tight bends, changing width and a falling surface: one ribbon, no hole, no step', () => {
  const W = createWaterWorld({ groundAt: flat });
  const path = [[0, 0], [30, 5], [40, 30], [20, 45], [35, 70], [70, 72], [80, 50], [110, 48]];
  const b = W.add({ kind: 'river', style: 'forest_brook', path, width: [6, 8, 12, 9, 7, 10, 14, 16], surface: [5, 4.6, 4.3, 4.0, 3.6, 3.1, 2.9, 2.5] });
  const V = createWaterView(W, { quality: 'medium' });
  assert.equal(V.meshes.length, 1, 'one mesh');
  const bad = walk(b, sampler(V.meshes.map(m => m.mesh)));
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} problems`);
  // uv runs along the river: metres along (v) grows from source to mouth
  const uv = V.meshes[0].mesh.geometry.getAttribute('uv');
  assert.ok(uv.getY(uv.count - 1) > uv.getY(0) + b.length * 0.95);
});

test('cut into chunks (a game\'s tiles): the cut rows are shared, so still no hole and no step', () => {
  const W = createWaterWorld({ groundAt: flat });
  const b = W.add({ kind: 'river', style: 'mountain_stream', path: [[0, 0], [60, 20], [90, 80], [150, 90], [200, 40]], width: 11, surface: [6, 5, 4, 3.5, 2] });
  const V = createWaterView(W, { quality: 'low', chunk: 40 });
  assert.ok(V.meshes.length >= 5, `${V.meshes.length} chunks`);
  const bad = walk(b, sampler(V.meshes.map(m => m.mesh)));
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} problems`);
});

test('a stream joining a river: both are whole up to the join, and the join has no hole', () => {
  const W = createWaterWorld({ groundAt: flat });
  const main = W.add({ id: 'main', kind: 'river', style: 'lowland', path: [[0, 0], [100, 0], [200, 10]], width: 14, surface: [3, 2.5, 2] });
  const trib = W.add({ id: 'trib', kind: 'river', style: 'mountain_stream', path: [[60, 80], [80, 40], [100, 0]], width: 6, surface: [4, 3, 2.5] });
  const V = createWaterView(W, { quality: 'medium' });
  const at = sampler(V.meshes.map(m => m.mesh));
  // the drawn height is the nearer (higher) of the two where they overlap — the queries agree (topmost wins)
  const surf = (x, z) => W.waterAt(x, z)?.surface ?? null;
  assert.deepEqual(walk(main, at, { surfaceAt: surf, tol: 0.06, maxStep: 0.6 }).filter(s => s.startsWith('hole')).slice(0, 5), []);
  assert.deepEqual(walk(trib, at, { surfaceAt: surf, tol: 0.06, maxStep: 0.6 }).filter(s => s.startsWith('hole')).slice(0, 5), []);
  // where they meet, the water is continuous: a line from the stream's last metres into the main river never leaves water
  for (let k = 0; k <= 40; k++) { const x = 90 + k * 0.25 * 0.447, z = 20 - k * 0.25 * 0.894 * 2; assert.ok(at(x, z) != null, `gap at the join ${x.toFixed(2)}, ${z.toFixed(2)}`); }
  // materials write depth, so the overlap draws once (no darker doubled patch)
  for (const { mesh } of V.meshes) assert.equal(mesh.material.depthWrite, true);
});

test('Oathwild\'s rivers: one seamless ribbon each, on the same surface the game swims in', () => {
  const T = createTerrain(JSON.parse(readFileSync(new URL('../../prototypes/oathwild/data/map.json', import.meta.url), 'utf8')));
  const W = createWaterWorld({ groundAt: T.heightAt });
  const bodies = T.rivers.map(r => W.add(riverFromLine(r, { style: 'mountain_stream', extra: 1 })));
  const V = createWaterView(W, { quality: 'medium', chunk: 128 });
  const at = sampler(V.meshes.map(m => m.mesh));
  for (const b of bodies) {
    const bad = walk(b, at);
    assert.deepEqual(bad.slice(0, 6), [], `${b.id}: ${bad.length} problems`);
    // what is drawn is what is swum: where the game's grid has water well inside the river, the heights agree
    let n = 0, worst = 0, cascade = 0;
    for (let s = 0; s < b.length; s += 3) {
      let g = b.segs[0]; for (const q of b.segs) if (q.at <= s) g = q;
      const x = g.x0 + g.dx * (s - g.at), z = g.z0 + g.dz * (s - g.at), w = T.waterAt(x, z), y = at(x, z);
      if (!w || y == null || !T.inPlay(x, z)) continue;          // (outside the play area nobody swims: the map's frame)
      // the game's swim grid is 2 m cells: on a cascade (the river falling over 5 cm a metre) it cannot follow, so the
      // check is on the reaches where the water runs, and the cascades are counted
      const ahead = b.at(x + g.dx, z + g.dz)?.rest, slope = ahead == null ? 0 : Math.abs(ahead - b.at(x, z).rest);
      if (slope > 0.05) { cascade++; continue; }
      n++; worst = Math.max(worst, Math.abs(w.surface - y));
    }
    assert.ok(n > 50 && worst < 0.1, `${b.id}: drawn vs swum surface differ by up to ${worst.toFixed(3)} m over ${n} points`);
    assert.ok(cascade < n * 0.25, `${b.id}: ${cascade} cascade points`);
  }
});
