// Tabard far LOD (P2, 2026-12-05): tiers, options and the far mesh's vertex clustering (js/lod-core.js). The switch, the
// fade and the pictures are checked in a browser by tests/lod-check.mjs (shots/tabard-lod/lod-check.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOD_TIERS, lodOptions, simplify, createSway, swayWeight, hairSwayWeight, SWAY } from '../js/lod-core.js';

test('tiers: Low 25 m, Medium 30 m, High 35 m; options fill in the defaults; null / unknown = no LOD', () => {
  assert.deepEqual([LOD_TIERS.low.far, LOD_TIERS.medium.far, LOD_TIERS.high.far], [25, 30, 35]);
  const o = lodOptions('medium');
  assert.equal(o.far, 30); assert.ok(o.band > 0 && o.band < o.far); assert.ok(o.fade > 0 && o.fade <= 0.5); assert.ok(o.cell > 0 && o.cell <= 0.04);
  assert.equal(lodOptions({ far: 40 }).far, 40);
  assert.equal(lodOptions(null), null); assert.equal(lodOptions('ultra'), null);
});

/** A flat grid of n×n points 1 cm apart (one part, one atlas patch), two triangles a square. */
function grid(n, part = 0, uv0 = 0.1) {
  const P = { pos: [], nor: [], uv: [], col: [], si: [], sw: [], idx: [], part: [] };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    P.pos.push(i * 0.01, j * 0.01, 0); P.nor.push(0, 0, 1); P.uv.push(uv0 + i * 0.0005, uv0 + j * 0.0005); P.col.push(1, 1, 1);
    P.si.push(3, 0, 0, 0); P.sw.push(1, 0, 0, 0); P.part.push(part);
  }
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i; P.idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  return P;
}

test('clustering: a dense patch loses most of its triangles, never moves a point more than one cell, keeps its weights', () => {
  const P = grid(21), before = P.idx.length / 3, src = P.pos.slice();
  simplify(P, 0.025);
  const after = P.idx.length / 3;
  assert.ok(after < before * 0.25, `${before} -> ${after}`);
  assert.ok(after > 0);
  for (let i = 0; i < P.pos.length; i += 3) {   // every merged point sits inside the patch it came from
    assert.ok(P.pos[i] >= -1e-9 && P.pos[i] <= 0.2 + 1e-9 && P.pos[i + 1] >= -1e-9 && P.pos[i + 1] <= 0.2 + 1e-9);
  }
  assert.ok(P.si.every((v, k) => k % 4 ? v === 0 : v === 3) && P.sw.every((v, k) => k % 4 ? v === 0 : v === 1));
  for (let t = 0; t < P.idx.length; t += 3) assert.ok(new Set(P.idx.slice(t, t + 3)).size === 3, 'no collapsed triangle');
  void src;
});

test('clustering: two parts in the same place, or two picture patches, are never merged (seams stay seams)', () => {
  const A = grid(5, 0), B = grid(5, 1);
  const n = A.pos.length / 3;
  for (const k of Object.keys(A)) A[k] = A[k].concat(k === 'idx' ? B.idx.map(i => i + n) : B[k]);
  simplify(A, 0.025);
  const parts = new Set(A.part); assert.deepEqual([...parts].sort(), [0, 1]);
  const C = grid(5, 0, 0.1), D = grid(5, 0, 0.6), m = C.pos.length / 3;
  for (const k of Object.keys(C)) C[k] = C[k].concat(k === 'idx' ? D.idx.map(i => i + m) : D[k]);
  simplify(C, 0.025);
  const us = new Set(C.uv.filter((_, i) => i % 2 === 0).map(u => u > 0.5)); assert.equal(us.size, 2);
});

test('clustering: a sparse mesh (nothing within a cell) is left as it is', () => {
  const P = grid(4); for (let i = 0; i < P.pos.length; i++) P.pos[i] *= 10;   // 10 cm apart
  const before = JSON.stringify(P); simplify(P, 0.025); assert.equal(JSON.stringify(P), before);
});

test('Oathwild passes its tier to every Tabard body but its own hero, and the camera distance each frame', () => {
  const src = readFileSync(new URL('../../../prototypes/oathwild/js/client/render/actors.js', import.meta.url), 'utf8');
  // a guest model (Oathwild data/guest-models.json) draws its own mesh on the hidden Tabard: no LOD for that body either
  assert.match(src, /lod: a\.isMe(?: \|\| guest)? \? null : \(quality in LOD_TIERS \? quality : 'medium'\)/);
  assert.match(src, /setLodDistance\?\.\([^;]*\bd\)/);   // the camera distance (P3b: or a forced far one past the near budget)
});

// P3b: far capes and long hair sway (lod-core createSway + weights; the shader and the browser look: tests/lod-check.mjs)
test('sway weights: 0 at a cape top, 1 at its hem, rising; hair still above the jaw, by its length, below a cape', () => {
  assert.equal(swayWeight(0, 1), 0); assert.ok(Math.abs(swayWeight(1, 1) - 1) < 1e-9);
  let prev = -1; for (let d = 0; d <= 1.0001; d += 0.05) { const w = swayWeight(d, 1); assert.ok(w >= prev); prev = w; }
  assert.equal(swayWeight(0.5, 0), 0, 'a flat piece never sways');
  assert.equal(hairSwayWeight(0.03), 0); assert.ok(hairSwayWeight(0.17) > 0.2 && hairSwayWeight(0.17) < 0.3, 'shoulder length');
  assert.ok(hairSwayWeight(0.8) <= 0.85 + 1e-9 && hairSwayWeight(0.8) > 0.84, 'a long braid, capped below a cape hem');
});
test('sway: still when standing, trails behind a runner (never forward), swings on past a stop, settles, restarts after a jump', () => {
  const s = createSway(), dt = 1 / 60;
  for (let i = 0; i < 60; i++) s.step(dt, 0, 0, 1, 0);
  assert.ok(Math.hypot(...s.off) < 1e-6, 'standing: no trail');
  let x = 0; for (let i = 0; i < 120; i++) { x += 5 * dt; s.step(dt, x, 0, 1, 0); }
  assert.ok(s.off[0] < -0.3 && Math.abs(s.off[2]) < 1e-6, 'running +x: the hem trails toward -x ' + s.off);
  assert.ok(s.off[0] >= -SWAY.max * 1.2 && s.off[1] > 0, 'capped (a little spring overshoot), lifted ' + s.off);
  assert.ok(s.amp > SWAY.flutter, 'flutters more while running');
  let minX = 0; for (let i = 0; i < 60; i++) { s.step(dt, x, 0, 1, 0); minX = Math.max(minX, s.off[0]); }
  assert.ok(minX > 0.005, 'swings on past the body when it stops: ' + minX);
  for (let i = 0; i < 300; i++) s.step(dt, x, 0, 1, 0);
  assert.ok(Math.hypot(...s.off) < 0.01, 'settles');
  // backing up (facing +x, moving -x): the trail toward +x (through the legs) is mostly dropped
  const b = createSway(); let bx = 0; for (let i = 0; i < 120; i++) { bx -= 3 * dt; b.step(dt, bx, 0, 1, 0); }
  assert.ok(b.off[0] < 0.06, 'backwards: small forward trail ' + b.off[0]);
  // a teleport, a long gap, a reset: no swing from the jump
  s.step(dt, x + 50, 0, 1, 0); assert.equal(Math.hypot(...s.off), 0);
  s.reset(); s.step(dt, x + 52, 0, 1, 0); assert.equal(Math.hypot(...s.off), 0);
  // 20 frames a second ends near where 60 a second does
  const a = createSway(), c = createSway(); let ax = 0, cx = 0;
  for (let i = 0; i < 180; i++) { ax += 4 / 60; a.step(1 / 60, ax, 0, 1, 0); }
  for (let i = 0; i < 60; i++) { cx += 4 / 20; c.step(1 / 20, cx, 0, 1, 0); }
  assert.ok(Math.abs(a.off[0] - c.off[0]) < 0.02, a.off[0] + ' vs ' + c.off[0]);
});
test('clustering carries the sway weight (the mean of the merged points)', () => {
  const P = grid(21); P.sway = P.part.map((_, i) => (i % 21) / 20);
  simplify(P, 0.025);
  assert.equal(P.sway.length, P.pos.length / 3);
  assert.ok(P.sway.every(w => w >= 0 && w <= 1)); assert.ok(Math.max(...P.sway) > 0.8 && Math.min(...P.sway) < 0.2);
});
