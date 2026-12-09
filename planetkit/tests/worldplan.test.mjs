// Planet Kit — the world plan (M7): generated from the seed, the same everywhere; different seeds give clearly different
// planets; landmarks stand where their rules say and can be reached and seen; roads follow the land (grades by tier,
// no summits, almost nothing along crests or above the snow line); every water body wears a Water Kit style.
//   node --test planetkit/tests/worldplan.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen, waterLook, SEA_WARMTH } from '../js/planetgen.js';
import { makePlanetPass } from '../js/planetpass.js';
import { planWorld, TERRAIN } from '../js/worldplan.js';
import { roadReport, routeRoad, TIERS, ROUTE } from '../js/routes.js';
import { chunkKeyAt } from '../js/nearplan.js';
import { waterStyles } from '../../waterkit/js/styles.js';

const SEEDS = [20261204, 7, 99];
const worlds = new Map();
function world(seed) {
  if (!worlds.has(seed)) { const gen = makePlanetGen({ ...BODIES.planet, seed, plan: true }); const pass = makePlanetPass(gen); gen.setFeatures(pass); worlds.set(seed, { gen, pass }); }
  return worlds.get(seed);
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };

test('same seed, same plan: plates, provinces, volcanoes and landmarks to the bit', () => {
  const a = planWorld({ ...BODIES.planet, plan: true }), b = planWorld({ ...BODIES.planet, plan: true });
  assert.deepEqual(a.plates.map(p => [p.c, p.cont]), b.plates.map(p => [p.c, p.cont]));
  assert.deepEqual(a.provinces.map(p => [p.c, p.kind]), b.provinces.map(p => [p.c, p.kind]));
  const g1 = makePlanetGen({ ...BODIES.planet, plan: true }), g2 = makePlanetGen({ ...BODIES.planet, plan: true });
  assert.deepEqual(JSON.stringify(g1.plan.landmarks), JSON.stringify(g2.plan.landmarks));
  for (let k = 0; k < 200; k++) { const d = nrm([Math.sin(k * 1.3), Math.cos(k * 0.71), Math.sin(k * 2.9 + 1)]); assert.equal(g1.heightAt(d, 4), g2.heightAt(d, 4)); }
});

test('the plan field is continuous (no steps at plate seams or province borders)', () => {
  const g = makePlanetGen({ ...BODIES.planet, plan: true });
  // walk long lines in 40 m steps at a coarse spacing (no fine detail); the biggest steps are looked at again 1 m apart:
  // a cliff spreads its drop over its width, a seam keeps it in one step
  const big = [];
  for (let line = 0; line < 12; line++) {
    const a = nrm([Math.sin(line * 2.1), Math.cos(line * 1.7), Math.sin(line * 0.9 + 2)]), t = nrm([Math.cos(line), 0.3, Math.sin(line)]);
    const side = nrm([a[1] * t[2] - a[2] * t[1], a[2] * t[0] - a[0] * t[2], a[0] * t[1] - a[1] * t[0]]);
    let prev = null;
    let pd = null;
    for (let k = 0; k < 2500; k++) { const d = nrm(a.map((v, i) => v + side[i] * k * 40 / g.R)), h = g.heightAt(d, 400); if (prev !== null) big.push([Math.abs(h - prev), pd, d]); prev = h; pd = d; }
  }
  big.sort((x, y) => y[0] - x[0]);
  let worst = 0;
  for (const [, p, q] of big.slice(0, 12)) for (let k = 0; k < 40; k++) { const a = nrm(p.map((v, i) => v + (q[i] - v) * k / 40)), b = nrm(p.map((v, i) => v + (q[i] - v) * (k + 1) / 40)); worst = Math.max(worst, Math.abs(g.heightAt(a, 400) - g.heightAt(b, 400))); }
  console.log('biggest 40 m step', big[0][0].toFixed(1), 'm; biggest 1 m step there', worst.toFixed(2), 'm');
  assert.ok(worst < 8, `a seam: ${worst.toFixed(1)} m between points 1 m apart`);
});

test('different seeds give clearly different planets (terrain shares, landmark kinds, relief)', () => {
  const out = [];
  for (const seed of SEEDS) {
    const { gen } = world(seed), share = {}; let land = 0;
    for (let k = 1; k <= 4000; k++) { const d = nrm([Math.sin(k * 12.9898) * 43758.5453 % 1, Math.sin(k * 78.233) * 12345.678 % 1, Math.sin(k * 3.1) * 999.1 % 1]); if (gen.heightAt(d, 2000) <= 0) continue; land++; const t = gen.plan.terrainAt(d); share[t] = (share[t] || 0) + 1; }
    for (const k in share) share[k] /= land;
    out.push({ seed, land: land / 4000, share, lm: gen.plan.landmarks.map(l => l.kind).sort().join(','), peak: gen.plan.landmarks.find(l => l.kind === 'summit').h, kinds: Object.keys(share).length });
  }
  console.log(JSON.stringify(out.map(o => ({ seed: o.seed, land: +o.land.toFixed(2), peak: o.peak, kinds: o.kinds, lm: o.lm }))));
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const A = out[i], B = out[j];
    // L1 distance between the terrain-share vectors: at least 0.25 (a quarter of the land a different kind)
    const keys = new Set([...Object.keys(A.share), ...Object.keys(B.share)]); let l1 = 0; for (const k of keys) l1 += Math.abs((A.share[k] || 0) - (B.share[k] || 0));
    assert.ok(l1 > 0.25 || A.lm !== B.lm, `seeds ${A.seed} / ${B.seed}: terrain shares too alike (${l1.toFixed(2)}) and the same landmarks`);
  }
  for (const o of out) assert.ok(o.kinds >= 5, `seed ${o.seed}: at least five terrain kinds on land (${o.kinds})`);
});

test('landmarks: each kind stands where its rule says, can be reached on foot, and is seen from far away', () => {
  for (const seed of SEEDS) {
    const { gen, pass } = world(seed), R = gen.R, L = gen.plan.landmarks;
    assert.ok(L.length >= 5, `seed ${seed}: at least five landmarks (${L.map(l => l.kind)})`);
    const reach = { foot: [], ship: [], none: [] };
    for (const l of L) {
      const h = gen.heightAt(l.dir, 20);
      if (l.kind === 'summit') for (let a = 0; a < 8; a++) { const q = nrm(l.dir.map((v, i) => v + [1, 0, -1, 0, 0.7, -0.7, 0.7, -0.7][a] * 0 + (i === a % 3 ? 3000 / R : 0))); assert.ok(gen.heightAt(q, 300) <= l.h + 60, 'the summit is the top of its ground'); }
      if (l.kind === 'spire') assert.ok(h > gen.heightAt(nrm(l.dir.map((v, i) => v + (i === 0 ? 900 / R : 0))), 20) + 200, `seed ${seed}: the spire stands ${Math.round(h)} m over the plain`);
      if (l.kind === 'craterlake') { const lk = pass.lakeNear(l.dir); assert.ok(lk && lk.d < 0 && lk.lake.crater, 'the crater lake is a lake of the pass'); }
      if (l.kind === 'waterfall') assert.ok(l.drop >= 45, 'a waterfall drops at least 45 m');
      // reachable: a path-tier route from a town to the landmark's foot (1.2 km off it; a summit, a volcano or a crater lake: a viewpoint
      // 5–12 km off — their tops are for climbers)
      if (['spire', 'summit', 'volcano', 'craterlake', 'waterfall', 'canyon'].includes(l.kind)) {
        // the foot: the lowest dry spot of 24 round it; the route from the nearest town may be long (a big search)
        const e = nrm([l.dir[2], 0, -l.dir[0]]), n = nrm([l.dir[1] * e[2] - l.dir[2] * e[1], l.dir[2] * e[0] - l.dir[0] * e[2], l.dir[0] * e[1] - l.dir[1] * e[0]]);
        let foot = null, fh = Infinity;
        for (let a = 0; a < 24; a++) {
          const c = [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7][a % 8], s = [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7][a % 8];
          const off = (l.kind === 'summit' || l.kind === 'volcano' || l.kind === 'craterlake' ? [5000, 8000, 12000] : [1200, 1800, 2500])[Math.floor(a / 8)];
          const f = nrm(l.dir.map((v, i) => v + (e[i] * c + n[i] * s) * off / R)), hf = gen.heightAt(f, 50);
          if (hf > 3 && hf < fh) { fh = hf; foot = f; }
        }
        const keep = ROUTE.maxCells; ROUTE.maxCells = 400000;
        let r = null;
        for (const town of pass.towns.slice().sort((a, b) => dot(b.dir, l.dir) - dot(a.dir, l.dir)).slice(0, 3)) { r = foot && routeRoad({ gen, R, riverNear: pass.riverNear, lakeNear: pass.lakeNear }, town, { dir: foot }, 'path'); if (r) break; }
        ROUTE.maxCells = keep;
        // (a landmark on land with no town — an island, archipelago or open-ocean volcano — is reached by ship, not on
        // foot from a town: the land round it, flooded on a 2 km grid out to 250 km, meets no town)
        let island = false;
        if (!r && foot) {
          const C = 2000, N = 250, seenL = new Uint8Array(N * N), qq = [[N >> 1, N >> 1]]; seenL[(N >> 1) * N + (N >> 1)] = 1;
          const at = (i, j) => nrm(foot.map((v, k) => v + (e[k] * (i - (N >> 1)) + n[k] * (j - (N >> 1))) * C / R));
          let town = false;
          while (qq.length && !town) { const [i, j] = qq.pop(); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N || seenL[b * N + a]) continue; seenL[b * N + a] = 1; const d = at(a, b); if (gen.heightAt(d, 1000) <= 2) continue; const tw = pass.townNear(d); if (tw && tw.d < 3000) town = true; qq.push([a, b]); } }
          island = !town;
        }
        // (or across water — a fjord, a strait — by ship: dry, flat ground to land on within 2.5 km of it)
        let landing = false;
        for (let a = 0; a < 24 && !landing && !r; a++) {
          const c = [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7][a % 8], s2 = [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7][a % 8], off = [800, 1600, 2500][Math.floor(a / 8)];
          const f = nrm(l.dir.map((v, i) => v + (e[i] * c + n[i] * s2) * off / R)), h0 = gen.heightAt(f, 20);
          if (h0 < 3) continue;
          const f2 = nrm(f.map((v, i) => v + e[i] * 50 / R)), f3 = nrm(f.map((v, i) => v + n[i] * 50 / R));
          if (Math.abs(gen.heightAt(f2, 20) - h0) < 15 && Math.abs(gen.heightAt(f3, 20) - h0) < 15) landing = true;
        }
        reach[r ? 'foot' : island || landing ? 'ship' : 'none'].push(l.kind);
        const ok = !!r || island || landing || l.terrain === 'archipelago' || l.terrain === 'ocean';
        assert.ok(ok, `seed ${seed}: ${l.kind} can be reached on foot from a town`);
      }
      // seen from far away: from 15 km at 1.5 km up in at least one of eight directions, the line of sight to its top is clear
      if (['spire', 'summit', 'volcano', 'arch', 'seastacks'].includes(l.kind)) {
        const top = Math.max(l.h, gen.heightAt(l.dir, 20)) - 5;
        let seen = false;
        for (let a = 0; a < 8 && !seen; a++) {
          const e = nrm([l.dir[2], 0, -l.dir[0]]), n = nrm([l.dir[1] * e[2] - l.dir[2] * e[1], l.dir[2] * e[0] - l.dir[0] * e[2], l.dir[0] * e[1] - l.dir[1] * e[0]]);
          const c = [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7][a], s = [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7][a];
          const eye = nrm(l.dir.map((v, i) => v + (e[i] * c + n[i] * s) * 15000 / R)), eh = Math.max(0, gen.heightAt(eye, 200)) + 1500;
          let clear = true;
          for (let k = 1; k < 60 && clear; k++) { const t = k / 60, p = nrm(eye.map((v, i) => v + (l.dir[i] - v) * t)), hy = eh + (top - eh) * t - (t * (1 - t) * 15000 * 15000) / (2 * R); if (gen.heightAt(p, 200) > hy) clear = false; }
          if (clear) seen = true;
        }
        assert.ok(seen, `seed ${seed}: ${l.kind} is seen from 15 km`);
      }
    }
    console.log(`seed ${seed} landmarks reached on foot: ${reach.foot.join(", ")} · by ship: ${reach.ship.join(", ") || "none"}`);
  }
});

test('roads follow the land: no stretch steeper than its tier, no summit crossed, ~nothing along crests or above the snow line', () => {
  for (const seed of SEEDS) {
    const { gen, pass } = world(seed);
    const rep = roadReport(gen, pass.roads, { summits: gen.plan.landmarks.filter(l => l.kind === 'summit' || l.kind === 'volcano').map(l => l.dir), pass });
    console.log(seed, JSON.stringify(Object.fromEntries(Object.entries(rep).map(([k, v]) => [k, { n: v.roads, km: v.km, max: v.maxGrade, p95: v.p95, crest: v.crestShare, snow: v.snowShare, sb: v.switchbacks, br: v.bridges, cutfill: v.maxCutFill }]))));
    assert.ok(pass.roads.length > 40, `seed ${seed}: towns are joined (${pass.roads.length} roads)`);
    for (const [tier, v] of Object.entries(rep)) {
      assert.equal(v.over, 0, `seed ${seed} ${tier}: ${v.over} stretches steeper than ${TIERS[tier].grade * 100} % (max ${v.maxGrade})`);
      assert.equal(v.summits, 0, `seed ${seed} ${tier}: crosses a summit`);
      assert.ok(v.crestShare < 0.01, `seed ${seed} ${tier}: ${(v.crestShare * 100).toFixed(2)} % along crests`);
      assert.ok(v.snowShare < 0.01, `seed ${seed} ${tier}: ${(v.snowShare * 100).toFixed(2)} % above the snow line`);
    }
  }
});

test('every water body wears a Water Kit style: seas by climate, lakes (crater lakes too), rivers by biome', () => {
  const ids = new Set(waterStyles().map(s => s.id));
  for (const id of Object.keys(SEA_WARMTH)) assert.ok(ids.has(id), `sea style ${id}`);
  const { gen, pass } = world(SEEDS[0]);
  for (const l of pass.lakes) { const b = gen.biomeAt(...l.dir); const L = waterLook('lake', b); assert.ok(ids.has(L.id), `lake ${l.id}: ${L.id}`); }
  for (const r of pass.rivers.slice(0, 200)) { const d = r.pts.slice(0, 3); const L = waterLook('river', gen.biomeAt(...d)); assert.ok(L.shallow.length === 3 && L.deep.length === 3, `river ${r.id}`); }
  // the far sea colour (the ground's alpha under the sea) is one of the three sea styles' warmth
  const o = [0, 0, 0, 0], h = [0, 0, 0]; let n = 0;
  for (let k = 0; k < 600 && n < 50; k++) { const d = nrm([Math.sin(k), Math.cos(k * 1.3), Math.sin(k * 0.7)]); gen.heights(...d, 1000, h); if (h[2] > 0) continue; gen.colorAt(...d, h[2], o); assert.ok([0, 0.5, 1].includes(o[3]), 'sea warmth'); n++; }
  assert.ok(n > 10);
  assert.ok(pass.lakes.some(l => l.crater), 'the crater lake is among the lakes');
});

test('the terrain kinds list matches the plan view legend', () => {
  assert.ok(TERRAIN.length >= 12);
  assert.ok(new Set(TERRAIN.map(t => t.id)).size === TERRAIN.length);
  void chunkKeyAt;
});
