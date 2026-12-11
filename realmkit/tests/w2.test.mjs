// Realm Kit W2 — the water drawn from the water level (docs/realmkit-research.md §4; README "Water (W2)").
// The default 32 km realm, seed 1. ~1 min.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { generateRealm } = await import('../js/realm.js');
const { buildNode } = await import('../js/nodebuild.js');
const { buildRibbons, buildFalls } = await import('../js/water3d.js');

const realm = generateRealm({}, 1);
const W = realm.waterLevel(), WD = realm.world;
const so = realm.newSurfaceOut();
const stillAt = (x, z) => { const h = realm.heightAt(x, z, 4); realm.surfaceAt(x, z, h, 0, so); return so.still > h ? so.still : -1e4; };
const LOOK = { flow: 0.8, clarity: 2, murk: 0.2, foam: 0.3, shoreFoam: 0.3, lin: { shallow: [0.5, 0.6, 0.6], deep: [0.1, 0.2, 0.3] } };
const ribbons = buildRibbons(realm, { lookOf: () => LOOK, stillAt }).pieces;

/** the drawn still water of a piece, inside its triangles (the same split as the ground): [water − ground, water] */
function drawnAt(nd, x, z) {
  const s = nd.size / nd.N, V = nd.N + 1, fx = (x - nd.x0) / s, fz = (z - nd.z0) / s, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const k = (a, b) => (j + b) * V + i + a;
  const w = c => nd.water[k(...c) * 2], g = c => nd.position[k(...c) * 3 + 1];
  const C = u >= v ? [[0, 0], [1, 0], [1, 1]] : [[0, 0], [1, 1], [0, 1]];
  const bw = u >= v ? [1 - u, u - v, v] : [1 - v, u, v - u];
  if (C.some(c => w(c) < -9000)) return null;
  let ww = 0, gg = 0; C.forEach((c, q) => { ww += w(c) * bw[q]; gg += g(c) * bw[q]; });
  return [ww - gg, ww];
}
const lake = realm.water.lakes.filter(l => !l.dry).sort((a, b) => b.area - a.area)[0];
const mouth = realm.water.rivers.filter(r => r.wet && r.end === 'sea').sort((a, b) => b.pts.at(-1).w - a.pts.at(-1).w)[0];

test('the still water the ground pieces draw is the water level W (lakes at their level, the sea at 0) at every level of detail', () => {
  let checked = 0, bad = 0;
  for (const [cx, cz] of [[lake.x, lake.z], ...lake.ring.filter((_, i) => i % 40 === 0), [mouth.pts.at(-1).x, mouth.pts.at(-1).z]]) {
    for (const size of [64, 512, 4096]) {
      const nd = buildNode(realm, { level: 0, i: 0, j: 0, size, x0: Math.floor(cx / size) * size, z0: Math.floor(cz / size) * size, N: 32 });
      const V = 33;
      for (let k = 0; k < V * V; k++) {
        const w = nd.water[k * 2], h = nd.position[k * 3 + 1];
        if (!(w > h + 0.05)) continue;
        const x = nd.x0 + (k % V) * (size / 32), z = nd.z0 + Math.floor(k / V) * (size / 32);
        const i = Math.floor(x / WD.cell), j = Math.floor(z / WD.cell);
        if (i < 0 || j < 0 || i >= WD.N || j >= WD.N) continue;
        // the level of W in the cells round this vertex (the drawn shore may reach a cell past W's own cells)
        let best = Infinity;
        for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const ii = Math.min(WD.N - 1, Math.max(0, i + a)), jj = Math.min(WD.N - 1, Math.max(0, j + b)), L = W[jj * WD.N + ii]; if (L === L) best = Math.min(best, Math.abs(L - w)); }
        checked++; if (!(best < 0.05)) bad++;
      }
    }
  }
  assert.ok(checked > 2000, `${checked} wet vertices`);
  assert.ok(bad / checked < 0.01, `drawn level off W at ${bad} of ${checked}`);
});

test('what is drawn wet is what the walker feels (still water: wading and swimming depth)', () => {
  let n = 0, drawnDry = 0, feltDry = 0, depthOff = 0;
  for (const [cx, cz] of lake.ring.filter((_, i) => i % 25 === 0).concat([[mouth.pts.at(-1).x, mouth.pts.at(-1).z]])) {
    const size = 64, x0 = Math.floor(cx / size) * size, z0 = Math.floor(cz / size) * size;
    const nd = buildNode(realm, { level: 0, i: 0, j: 0, size, x0, z0, N: 32 });
    for (let q = 0; q < 400; q++) {
      const x = x0 + 0.5 + ((q * 7919) % 631) / 631 * (size - 1), z = z0 + 0.5 + ((q * 104729) % 619) / 619 * (size - 1);
      const d = drawnAt(nd, x, z), w = realm.waterAt(x, z), g = realm.groundAt(x, z);
      const felt = w === null ? 0 : w - g, drawn = d ? d[0] : -1;
      if (Math.abs(felt) < 0.15 && Math.abs(drawn) < 0.15) continue;           // right on the shore line
      if (realm.water.near(x, z)?.seg >= 0 && realm.water.near(x, z).d < realm.water.near(x, z).w + 2) continue;   // river water (ribbons)
      n++;
      if (felt > 0.3 && drawn <= 0) drawnDry++;
      if (drawn > 0.3 && felt <= 0) feltDry++;
      if (felt > 0.3 && drawn > 0.3 && Math.abs(felt - drawn) > 0.35) depthOff++;
    }
  }
  assert.ok(n > 1500, `${n} points`);
  assert.ok(drawnDry / n < 0.02, `felt wet, drawn dry: ${drawnDry} of ${n}`);
  assert.ok(feltDry / n < 0.02, `drawn wet, felt dry: ${feltDry} of ${n}`);
  assert.ok(depthOff / n < 0.03, `depth differs > 0.35 m: ${depthOff} of ${n}`);
});

test('river ribbons are at the river surface the walker feels, and every river end runs on under its parent', () => {
  let n = 0, off = 0;
  for (const P of ribbons) for (let k = 0; k < P.rows.length; k += 2) {
    const v = k * 9 + 4; if (P.rib[v * 4] < 0 || P.rows[k].sunk !== null || P.rows[k].join) continue;
    const x = P.position[v * 3], y = P.position[v * 3 + 1], z = P.position[v * 3 + 2], w = realm.waterAt(x, z);
    n++; if (w === null || Math.abs(w - y) > 0.35) off++;
  }
  assert.ok(n > 2000, `${n} ribbon rows`);
  assert.ok(off / n < 0.02, `ribbon off the felt water at ${off} of ${n}`);
  // ends: into the sea / a lake → the last row is under that still water; into a river → inside the parent's channel,
  // at or under its surface
  const byRiver = new Map(); for (const P of ribbons) { const L = byRiver.get(P.river) || []; L.push(P); byRiver.set(P.river, L); }
  let ends = 0;
  for (const rv of realm.water.rivers.filter(r => r.wet && (r.end === 'sea' || r.end === 'lake' || r.end === 'join'))) {
    const L = byRiver.get(rv.id); if (!L) continue;
    const last = L.at(-1).rows.at(-1);
    ends++;
    if (rv.end === 'join') {
      assert.ok(last.join, `${rv.id}: a join end runs on`);
      let inside = false;
      for (const o of realm.water.rivers) { if (o === rv || !o.wet) continue; for (const p of o.pts) if (Math.hypot(p.x - last.x, p.z - last.z) < p.w / 2 + 12 && last.y <= p.y + 0.05 + Math.abs(p.y - last.y) * 0) { inside = true; break; } if (inside) break; }
      assert.ok(inside, `${rv.id}: its end is inside the river it joins (${last.x.toFixed(0)}, ${last.z.toFixed(0)})`);
    } else {
      const rows = L.at(-1).rows;
      const under = [rows.at(-1), rows.at(-2)].some(r => { const st = stillAt(r.x, r.z); return r.sunk !== null && st > -9999 && Math.min(r.y, r.sunk) - 0.4 < st - 0.2; });
      assert.ok(under, `${rv.id}: its end is under the ${rv.end} (${last.x.toFixed(0)}, ${last.z.toFixed(0)})`);
    }
  }
  assert.ok(ends >= 10, `${ends} ends checked`);
});

test('a river mouth opens into the sea: no lip of land across it', () => {
  const p = mouth.pts.at(-1), q = mouth.pts.at(-4);
  const l = Math.hypot(p.x - q.x, p.z - q.z), tx = (p.x - q.x) / l, tz = (p.z - q.z) / l;
  let dry = 0, n = 0;
  for (let o = -1; o <= 1; o += 0.05) for (const back of [0, 20]) {
    const x = p.x - tz * o * p.w / 2 - tx * back, z = p.z + tx * o * p.w / 2 - tz * back; n++;
    if (realm.waterAt(x, z) === null || realm.groundAt(x, z) > (realm.waterAt(x, z) ?? -1)) dry++;
  }
  assert.ok(dry <= 2, `${dry} dry points of ${n} across the mouth`);
});

test('waterfalls are built from their records: a sheet as wide as the river and as tall as the drop, clear of the cliff; spray by flow × drop', () => {
  const F = buildFalls(realm);
  assert.equal(F.length, realm.water.falls.length);
  assert.ok(F.length >= 10, `${F.length} falls`);
  for (const f of F) {
    const P = f.sheet.position, cols = Math.round(P.length / 3 / (f.sheet.fall.filter((_, i) => i % 4 === 2 && _ === 0).length || 1));
    // first row: the lip, its width
    const C = f.sheet.fall.reduce((a, v, i) => a + (i % 4 === 2 && v === 0 ? 1 : 0), 0);
    const w0 = Math.hypot(P[0] - P[(C - 1) * 3], P[2] - P[(C - 1) * 3 + 2]);
    assert.ok(Math.abs(w0 - f.w) < f.w * 0.06 + 0.5, `sheet ${w0.toFixed(1)} m wide for a ${f.w} m river`);
    let top = -1e9, bot = 1e9; for (let i = 1; i < P.length; i += 3) { top = Math.max(top, P[i]); bot = Math.min(bot, P[i]); }
    assert.ok(Math.abs(top - bot - f.h) < 1, `sheet drops ${(top - bot).toFixed(1)} for h ${f.h}`);
    // clear of the cliff: the middle column at every row stands over ground at least 1 m lower
    const rows = P.length / 3 / C;
    for (let r = 1; r < rows - 1; r++) { const v = r * C + (C >> 1); const g = realm.heightAt(P[v * 3], P[v * 3 + 2], 4); assert.ok(g < P[v * 3 + 1] - 1, `fall at ${f.fall.x.toFixed(0)}, ${f.fall.z.toFixed(0)}: row ${r} inside the cliff (${g.toFixed(1)} vs ${P[v * 3 + 1].toFixed(1)})`); }
    void cols;
  }
  // more water falling further makes more spray
  const sorted = F.slice().sort((a, b) => a.h * a.q - b.h * b.q);
  assert.ok(sorted.at(-1).mist >= sorted[0].mist && sorted.at(-1).pool >= sorted[0].pool, 'spray grows with flow × drop');
  // the biggest falls are big: the tallest one's mist and pool
  const tall = F.slice().sort((a, b) => b.h - a.h)[0];
  assert.ok(tall.h > 100 && tall.mist >= 10 && tall.pool >= 30, `the tallest fall ${tall.h} m: mist ${tall.mist}, pool ${tall.pool.toFixed(0)} m`);
});

test('rivers are cut at their waterfalls (the sheet draws the drop): no ribbon row spans a fall', () => {
  for (const P of ribbons) for (let k = 1; k < P.rows.length; k++) {
    const a = P.rows[k - 1], b = P.rows[k], len = Math.hypot(b.x - a.x, b.z - a.z), drop = a.y - b.y;
    assert.ok(!(drop > 4 && drop > len * 0.5), `${P.river}: a ${drop.toFixed(1)} m drop in ${len.toFixed(1)} m drawn as river`);
  }
});
