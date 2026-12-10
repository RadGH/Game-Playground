// Realm Kit W1 (world-first) — the problems the rebuild must make impossible, checked on the default 32 km realm and a
// few smaller ones (owner 2026-12-10: "a river perched above a deeper canyon", "a lake against a cliff face", "lakes
// that don't fill their basin", "rivers not meeting lakes or the sea", "grid-shaped rivers", "every world the same frame").
//   node --test realmkit/tests/w1.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateRealm } from '../js/realm.js';
import { priorityFill } from '../js/heightfield.js';
import { PRESETS } from '../js/fields.js';

const BIG = generateRealm({}, 1);                       // the default: 32 km, 2048² world grid (16 m cells)
const S = BIG.size, Wd = BIG.world, n = Wd.N;
const WL = BIG.waterLevel();
const isWater = k => WL[k] === WL[k];

test('one world grid: every part reads the same ground (far detail averages to the near ground; the rebuilt realm is byte for byte)', () => {
  assert.equal(n, 2048); assert.equal(Wd.cell, 16);
  // the detail below the grid is zero on average: far ground (detail left out) sits where the near ground does
  let d = 0, c = 0;
  for (let k = 0; k < 3000; k++) { const x = (k * 7919.7) % S, z = (k * 3571.3) % S; d += BIG.heightAt(x, z, 128) - BIG.heightAt(x, z, 2); c++; }
  assert.ok(Math.abs(d / c) < 0.3, `far − near ${(d / c).toFixed(3)} m on average`);
  // same seed → same bytes (the world grid, the water-level field, every river)
  const again = generateRealm({ size: 16384 }, 4), again2 = generateRealm({ size: 16384 }, 4);
  const h = r => createHash('sha1').update(Buffer.from(r.world.G.buffer)).update(Buffer.from(r.waterLevel().buffer)).update(JSON.stringify(r.water.rivers)).update(JSON.stringify(r.water.lakes)).digest('hex');
  assert.equal(h(again), h(again2));
});

test('rivers always run downhill, the drawn ground is under their water all along, the world grid close under it', () => {
  let pts = 0, above = 0, dry = 0;
  for (const rv of BIG.water.rivers) {
    for (let i = 1; i < rv.pts.length; i++) assert.ok(rv.pts[i].y <= rv.pts[i - 1].y + 1e-6, `${rv.id} climbs at ${i}`);
    if (!rv.wet) continue;
    for (let i = 0; i < rv.pts.length; i++) {
      const p = rv.pts[i];
      if (p.x < 32 || p.z < 32 || p.x > S - 32 || p.z > S - 32) continue;
      pts++;
      if (BIG.heightAt(p.x, p.z) > p.y - 0.05) dry++;
      // on gentle water the world grid itself is cut to the river (on rapids and falls a 16 m cell spans more drop)
      const steep = p.r || (i + 2 < rv.pts.length && p.y - rv.pts[i + 2].y > 0.8) || (i > 1 && rv.pts[i - 2].y - p.y > 0.8);
      if (!steep && BIG.shape.macroAt(p.x, p.z) > p.y + 2) above++;
    }
  }
  assert.ok(pts > 3000, `${pts} river points`);
  assert.ok(dry / pts < 0.01, `${dry} of ${pts} river points have the drawn ground at or above their water`);
  assert.ok(above / pts < 0.002, `${above} of ${pts} gentle river points have the world grid 2 m+ above their water`);
});

test('every river ends in the sea, a lake, another river or leaves the realm (the world goes on); joins meet at the same water', () => {
  const W = BIG.water, ends = {};
  const reachEnd = new Map();
  for (const rv of W.rivers) if (rv.end !== 'style') reachEnd.set(rv.reach, rv);
  for (const R of W.reaches) {
    ends[R.end] = (ends[R.end] || 0) + 1;
    assert.ok(['sea', 'lake', 'join', 'edge'].includes(R.end), `reach ${R.id} ends in "${R.end}"`);
    const last = reachEnd.get(R.id); if (!last) continue;
    const p = last.pts.at(-1);
    if (R.end === 'sea') assert.ok(p.y < 0.6, `reach ${R.id} meets the sea at ${p.y}`);
    if (R.end === 'lake' && R.lake >= 0) assert.ok(Math.abs(p.y - W.lakes[R.lake].level) < 0.6, `reach ${R.id} meets lake ${R.lake} at ${p.y} (level ${W.lakes[R.lake].level})`);
    if (R.end === 'edge') assert.ok(p.x < 64 || p.z < 64 || p.x > S - 64 || p.z > S - 64 || W.reaches.length < 3, `reach ${R.id} stops inside the realm at ${p.x}, ${p.z}`);
  }
  assert.ok((ends.sea || 0) >= 3 && (ends.join || 0) >= 5, JSON.stringify(ends));
});

test('lakes fill their basin to its spill height; no rim below the water, no dry hollow left', () => {
  const W = BIG.water;
  // the spill: a fresh priority flood of the finished ground with the water surfaces (a lake's outflow channel is
  // water) gives every lake cell exactly its lake's level
  const surf = Float32Array.from(Wd.G); for (let k = 0; k < n * n; k++) if (isWater(WL[k]) && WL[k] > surf[k]) surf[k] = WL[k];
  const fill = priorityFill(surf, n, 0, k => Wd.sea[k] === 1);
  let cells = 0, dryBed = 0, off = 0, rim = 0, rimLow = 0, hollow = 0;
  for (let k = 0; k < n * n; k++) {
    const id = Wd.lake[k];
    if (id >= 0) {
      const lk = W.lakes[id]; if (lk.dry) continue; cells++;
      if (Wd.G[k] >= lk.level) dryBed++;
      if (Math.abs(fill[k] - lk.level) > 0.5) off++;
      const i = k % n, j = (k - i) / n;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const q = jj * n + ii; if (Wd.lake[q] === id) continue;
        rim++; if (Wd.G[q] < lk.level - 0.5 && !isWater(WL[q])) rimLow++;
      }
    } else if (!Wd.sea[k] && !isWater(WL[k]) && fill[k] - Wd.G[k] > 1) hollow++;
  }
  assert.ok(cells > 10000, `${cells} lake cells`);
  assert.equal(dryBed, 0, 'lake cells above their own level');
  assert.equal(off, 0, 'lake cells whose spill is not the lake level');
  assert.ok(rimLow / rim < 0.005, `${rimLow} of ${rim} rim cells below the water (a lake against a drop)`);
  assert.equal(hollow, 0, 'dry hollows deeper than 1 m');
  // the drawn ground round each lake (detail and channels on top of the grid): just outside its cells it never falls
  // under the water (no wall of water against a cliff that drops away)
  let shore = 0, leak = 0;
  for (const lk of W.lakes) {
    if (lk.dry) continue;
    for (const [x, z] of lk.ring.slice(0, 400)) {
      const g = BIG.heightAt(x, z); shore++;
      if (g < lk.level - 0.6 && BIG.waterAt(x, z) === null) leak++;
    }
  }
  assert.ok(shore > 200 && leak / shore < 0.01, `${leak} of ${shore} points just past the shore are dry and under the lake`);
});

test('no river runs above a lower gully or canyon beside it that it could spill into', () => {
  let pts = 0, perched = 0;
  for (const rv of BIG.water.rivers) {
    if (!rv.wet) continue;
    for (let i = 1; i < rv.pts.length - 4; i++) {
      const p = rv.pts[i], q = rv.pts[i + 1];
      if (p.x < 64 || p.z < 64 || p.x > S - 64 || p.z > S - 64 || p.y < 0.5) continue;
      if (rv.pts[i + 4].y < p.y - 3) continue;            // the lip of a fall (the drop is the waterfall)
      const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1, o = p.w / 2 + 24;
      pts++;
      for (const sg of [-1, 1]) { const x = p.x - dz / l * o * sg, z = p.z + dx / l * o * sg; if (BIG.heightAt(x, z) < p.y - 1 && BIG.waterAt(x, z) === null) { perched++; break; } }
    }
  }
  assert.ok(pts > 3000, `${pts} points`);
  assert.ok(perched / pts < 0.005, `${perched} of ${pts} river points (${(100 * perched / pts).toFixed(2)}%) have dry ground 24 m beside them more than 1 m under their water`);
});

test('rivers follow the ground, not the grid (no 45° staircase)', () => {
  let st = 0, g45 = 0;
  for (const rv of BIG.water.rivers) for (let i = 1; i < rv.pts.length; i++) {
    const a = Math.atan2(rv.pts[i].z - rv.pts[i - 1].z, rv.pts[i].x - rv.pts[i - 1].x) * 180 / Math.PI, r = ((a % 45) + 45) % 45;
    st++; if (r < 3 || r > 42) g45++;
  }
  // a direction with no grid at all lands within 3° of a multiple of 45° 13% of the time
  assert.ok(g45 / st < 0.21, `${(100 * g45 / st).toFixed(1)}% of river steps within 3° of a multiple of 45°`);
});

test('every world is its own: sea where the plates put it (no fixed sea west / wall north), the share the preset asks', () => {
  const sigs = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = seed === 1 ? BIG : generateRealm({ size: 16384 }, seed);
    const N = r.world.N, sea = r.world.sea;
    let tot = 0; for (let k = 0; k < N * N; k++) tot += sea[k];
    const share = tot / (N * N), want = PRESETS[r.L.world.preset].sea;
    // the sea share is set exactly before erosion; erosion and the coast's own shape move it a little
    assert.ok(Math.abs(share - want) < 0.12, `seed ${seed} (${r.L.world.preset}): sea ${share.toFixed(2)}, asked ${want}`);
    // which sides are mostly sea (west, east, north, south)
    const side = f => { let s = 0; for (let t = 0; t < N; t++) s += sea[f(t)]; return s / N > 0.5 ? 1 : 0; };
    sigs.add([side(t => t * N), side(t => t * N + N - 1), side(t => t), side(t => (N - 1) * N + t)].join('') + r.L.world.preset);
  }
  assert.ok(sigs.size >= 4, `only ${sigs.size} different frames in 6 seeds: ${[...sigs].join(' ')}`);
});

test('escarpments keep their steep faces through erosion (hard caprock); ranges are cut into valleys', () => {
  const raw = generateRealm({ erosion: false }, 1);
  const scarps = BIG.features.filter(f => f.kind === 'scarp');
  const steepShare = r => {
    let s = 0, c = 0;
    for (const f of scarps) for (let k = 0; k < 400; k++) {
      const a = k * 2.399, d = 30 + (k % 20) * 40, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d;
      const g = (r.shape.macroAt(x + 8, z) - r.shape.macroAt(x - 8, z)) / 16, h = (r.shape.macroAt(x, z + 8) - r.shape.macroAt(x, z - 8)) / 16;
      c++; if (Math.hypot(g, h) > 1) s++;
    }
    return s / Math.max(1, c);
  };
  if (scarps.length) {
    const a = steepShare(BIG), b = steepShare(raw);
    assert.ok(a >= b * 0.8, `steep (> 45°) share round the escarpments ${(100 * a).toFixed(1)}% with erosion, ${(100 * b).toFixed(1)}% without`);
    assert.ok(a > 0.03, `escarpments have steep faces (${(100 * a).toFixed(1)}%)`);
  }
  // the mountains are worn: where the plates push up a range, erosion took ground away
  let cut = 0, c = 0;
  for (let k = 0; k < 20000; k++) { const x = (k * 7919.7) % S, z = (k * 3571.3) % S; if (BIG.fields.massAt(x, z) < 500) continue; c++; cut += raw.shape.macroAt(x, z) - BIG.shape.macroAt(x, z); }
  assert.ok(c > 100 && cut / c > 3, `ranges lowered by ${(cut / Math.max(1, c)).toFixed(1)} m on average by erosion`);
});
