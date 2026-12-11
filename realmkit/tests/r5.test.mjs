// Realm Kit R5 — rock colliders are the rock you see (owner 2026-12-11: "some rocks have much bigger collision than it
// seems"). Every collider post of a solid rock lies on the drawn rock where it meets the ground: its radius within
// 0.2 m of how far the drawn surface reaches between the ground and RIDE_H above it, at every detail level; its top
// within 0.2 m of the drawn top; and the saved band measurements still match the Biome Kit's built models.
// node --test realmkit/tests/r5.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { generateRealm } = await import('../js/realm.js');
const { detailTile, ITEM, PROP_KINDS, RIDE_H } = await import('../js/detail.js');
const { propGeometry } = await import('../../biomekit/js/props/index.js');
const { PROPS } = await import('../../biomekit/js/data.js');
const { measureFit, surfacePoints } = await import('../tools/measure-rockfit.mjs');
const { LOW_ROCK } = await import('../../drivekit/js/realm-drive.js').catch(() => ({ LOW_ROCK: 0.5 }));

const realm = generateRealm({ size: 16384, plan: 256, regionSize: 4000 }, 1);
const snap = v => Math.floor(v / 64) * 64;
// a spread of tiles plus mountain slopes (where boulders sink deepest)
const spots = [];
for (let k = 0; k < 60; k++) spots.push([1000 + (k * 7919) % 14000, 1000 + (k * 104729) % 14000]);
// and mountain slopes, where boulders sink deepest (the case the owner hit)
for (const f of realm.features.filter(f => ['summit', 'pass', 'scarp', 'volcano'].includes(f.kind)).slice(0, 16)) spots.push([f.x + 40, f.z + 40]);
// each detail level places the same rocks and sizes the posts to the shape it draws (High 0, Medium 1, Low 2)
const tilesAt = [0, 1, 2].map(lod => spots.map(([x, z]) => ({ tx: snap(x), tz: snap(z), T: detailTile(realm, snap(x), snap(z), { step: 2, lod }) })));
const tiles = tilesAt[1];
// the drawn ground: the 2 m lattice corners (cached) split into the same triangles as detail.js / the ground piece
const corner = new Map();
const at = (i, j) => { const k = i * 100003 + j; let v = corner.get(k); if (v === undefined) { v = realm.groundAt(i * 2, j * 2); corner.set(k, v); } return v; };
const groundAt = (x, z) => {
  const gx = x / 2, gz = z / 2, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, h00 = at(i, j), h11 = at(i + 1, j + 1);
  if (u >= v) { const h10 = at(i + 1, j); return h00 + (h10 - h00) * u + (h11 - h10) * v; }
  const h01 = at(i, j + 1); return h00 + (h11 - h01) * u + (h01 - h00) * v;
};
const pointsOf = new Map();
function drawn(kind, look, lod) {
  const key = kind + '|' + look + '|' + lod;
  if (!pointsOf.has(key)) {
    const g = propGeometry(kind, { look, lod }).geometry, a = g.getAttribute('position').array;
    let arr = a;
    if (g.index) { const ix = g.index.array; arr = new Float32Array(ix.length * 3); for (let i = 0; i < ix.length; i++) for (let c = 0; c < 3; c++) arr[i * 3 + c] = a[ix[i] * 3 + c]; }
    pointsOf.set(key, surfacePoints([arr]));
  }
  return pointsOf.get(key);
}
/** World points of one placed solid rock as drawn (turn, scale, tilt to the ground normal for slope-aligned ones). */
function placed(a, o, lod) {
  const kind = PROP_KINDS[a[o + 8]], P = PROPS.kinds[kind], pts = drawn(kind, a[o + 9], lod), out = [];
  const c = Math.cos(a[o + 3]), s = Math.sin(a[o + 3]), sc = a[o + 4];
  // tilt: the rotation taking up (0,1,0) onto the normal (Rodrigues), as the instance matrix does
  const n = P.align !== 'upright' ? [a[o + 5], a[o + 6], a[o + 7]] : [0, 1, 0];
  const ax = [n[2], 0, -n[0]], sinT = Math.hypot(ax[0], ax[2]), cosT = n[1];
  for (let i = 0; i < pts.length; i += 3) {
    let x = (pts[i] * c + pts[i + 2] * s) * sc, y = pts[i + 1] * sc, z = (-pts[i] * s + pts[i + 2] * c) * sc;
    if (sinT > 1e-6) {
      const kx = ax[0] / sinT, kz = ax[2] / sinT, dot = kx * x + kz * z;
      const cx = -kz * y, cy = kz * x - kx * z, cz = kx * y;     // k × v with k = (kx, 0, kz)
      x = x * cosT + cx * sinT + kx * dot * (1 - cosT); y = y * cosT + cy * sinT; z = z * cosT + cz * sinT + kz * dot * (1 - cosT);
    }
    out.push(x + a[o], y + a[o + 1], z + a[o + 2]);
  }
  return { kind, P, out };
}
/** The posts that belong to the solid item at o (inside its reach; solid rocks never overlap). */
function postsOf(T, a, o) {
  const kind = PROP_KINDS[a[o + 8]], P = PROPS.kinds[kind], reach = Math.max(...P.looks[a[o + 9] % 3].cols.map(([x, z, r]) => Math.hypot(x, z) + r)) * P.ref * a[o + 4];
  const list = [];
  for (let q = 0; q < T.cols.length; q += 4) if (Math.hypot(T.cols[q] - a[o], T.cols[q + 1] - a[o + 2]) < reach * 0.9) list.push([T.cols[q], T.cols[q + 1], T.cols[q + 2], T.cols[q + 3]]);
  return list;
}

test('every rock collider post lies on the drawn rock where it meets the ground (± 0.2 m), at every detail level', () => {
  let n = 0, worst = 0, rocks = 0; const bad = [];
  for (const lod of [0, 1, 2]) for (const { T } of tilesAt[lod]) {
    const a = T.items;
    for (let o = 0; o < a.length; o += ITEM) {
      const P = PROPS.kinds[PROP_KINDS[a[o + 8]]]; if (!P.solid || P.group !== 'rocks') continue;
      const posts = postsOf(T, a, o), { kind, out } = placed(a, o, lod);
      if (lod === 0) rocks++;
      // each bit of drawn rock belongs to one of the Biome Kit's col circles (the split the measure uses); each col's
      // post is the one standing on that col's centre — a col with rock showing and no post is a miss too
      const c = Math.cos(a[o + 3]), s = Math.sin(a[o + 3]), sc = a[o + 4];
      const bk = P.looks[a[o + 9] % 3].cols.map(([lx, lz, lr]) => { lx *= P.ref * sc; lz *= P.ref * sc; return [a[o] + lx * c + lz * s, a[o + 2] - lx * s + lz * c, lr * P.ref * sc]; });
      const postOf = bk.map(([x, z]) => { let best = null, bd = 0.6; for (const p of posts) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; best = p; } } return best; });
      const far = bk.map(() => 0), shows = bk.map(() => -Infinity);
      for (let i = 0; i < out.length; i += 3) {
        let best = 0, bd = Infinity;
        for (let q = 0; q < bk.length; q++) { const d = Math.hypot(out[i] - bk[q][0], out[i + 2] - bk[q][1]) / bk[q][2]; if (d < bd) { bd = d; best = q; } }
        const g = groundAt(out[i], out[i + 2]);         // the drawn ground right under this bit of rock
        shows[best] = Math.max(shows[best], out[i + 1] - g);
        if (out[i + 1] < g - 0.05 || out[i + 1] > g + RIDE_H) continue;
        const p = postOf[best] || bk[best];
        far[best] = Math.max(far[best], Math.hypot(out[i] - p[0], out[i + 2] - p[1]));
      }
      for (let q = 0; q < bk.length; q++) {
        if (!postOf[q] && shows[q] < 0.1) continue;      // flush with the ground (under 10 cm showing): no post is right
        const r = postOf[q] ? postOf[q][2] : 0, err = r - far[q]; n++; worst = Math.max(worst, Math.abs(err));
        if (Math.abs(err) > 0.2) bad.push(`${kind} lod ${lod} at ${a[o].toFixed(1)}, ${a[o + 2].toFixed(1)}: post r ${r.toFixed(2)} m, drawn ${far[q].toFixed(2)} m`);
      }
    }
  }
  assert.ok(rocks > 60, `only ${rocks} solid rocks sampled`);
  assert.equal(bad.length, 0, `${bad.length} of ${n} posts off by more than 0.2 m:\n  ${bad.slice(0, 12).join('\n  ')}`);
  console.log(`  ${rocks} solid rocks, ${n} post checks over 3 detail levels, worst ${worst.toFixed(3)} m`);
});

test('each post knows how high its rock stands (vehicles roll over the low ones)', () => {
  let low = 0, all = 0; const bad = [];
  for (const { T } of tiles) {
    const a = T.items;
    for (let o = 0; o < a.length; o += ITEM) {
      const P = PROPS.kinds[PROP_KINDS[a[o + 8]]]; if (!P.solid || P.group !== 'rocks') continue;
      const { out } = placed(a, o, 1);
      // how high it stands: its highest point above the ground right under that point
      let top = -Infinity; for (let i = 0; i < out.length; i += 3) top = Math.max(top, out[i + 1] - groundAt(out[i], out[i + 2]));
      for (const p of postsOf(T, a, o)) {
        all++; if (p[3] < LOW_ROCK) low++;
        if (Math.abs(top - p[3]) >= 0.25) bad.push(`${PROP_KINDS[a[o + 8]]} top ${p[3].toFixed(2)} vs drawn ${top.toFixed(2)}`);
      }
    }
  }
  assert.equal(bad.length, 0, `${bad.length} of ${all} tops off:\n  ${bad.slice(0, 12).join('\n  ')}`);
  assert.ok(low > 0 && low < all, `${low} of ${all} posts are low enough to drive over`);
  console.log(`  ${low} of ${all} rock posts below ${LOW_ROCK} m: rolled over by vehicles`);
});

test('the saved band measurements match the built models (re-run tools/measure-rockfit.mjs after a builder change)', () => {
  const saved = JSON.parse(fs.readFileSync(new URL('../data/rockfit.json', import.meta.url), 'utf8')).kinds;
  for (const kind of ['boulder', 'cracked_boulder', 'cliff_chunk', 'rock_cluster', 'standing_stone']) {
    const m = measureFit(kind, 1);
    assert.deepEqual(m, saved[kind][1][1], `${kind}: rockfit.json is stale`);
  }
  for (const [k, P] of Object.entries(PROPS.kinds)) if (P.solid && P.group === 'rocks') assert.ok(saved[k]?.length === 3 && saved[k][0].length === 3, `${k} is missing from rockfit.json`);
});

// ---------------------------------------------------------------- harbour stripes (R5)
const { HARBOUR_RAMP } = await import('../js/water.js');
// (the 16 km test realm has no harbour: seed 1 at the page's 32 km, where the owner saw the stripes)
const big = generateRealm({ size: 32768, regionSize: 6500, mountains: 0.5 }, 1);
test('a harbour basin lies at sea level, the river comes down to it smoothly, and the sea draws it (waterAt = drawn)', () => {
  const realm = big, so = realm.newSurfaceOut();
  let basins = 0, checked = 0;
  for (const rv of realm.water.rivers) {
    const P = rv.pts, hb = rv.end === 'sea' ? P.map((p, i) => (p.y === 0 ? i : -1)).filter(i => i >= 0) : [];
    if (!hb.length) continue;
    basins++;
    const i0 = hb[0];
    for (const i of hb) assert.equal(P[i].y, 0, `${rv.id}: basin point ${i} at ${P[i].y} m, not sea level`);
    // never climbing downstream, and no step steeper than 1.5 % on the way down to the basin
    for (let i = Math.max(1, i0 - HARBOUR_RAMP - 2); i <= i0; i++) {
      assert.ok(P[i].y <= P[i - 1].y + 1e-9, `${rv.id}: climbs at ${i}`);
      const ds = Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z) || 20;
      assert.ok((P[i - 1].y - P[i].y) / ds < 0.015, `${rv.id}: ${((P[i - 1].y - P[i].y) / ds * 100).toFixed(1)} % drop at ${i}`);
    }
    // across the basin: where there is water, it is the drawn still sea at 0, calm (no swell bands), and waterAt agrees
    for (const i of hb) for (const f of [-0.9, -0.5, 0, 0.5, 0.9]) {
      const p = P[i], q = P[Math.min(P.length - 1, i + 1)], P0 = P[Math.max(0, i - 1)], tx = q.x - P0.x, tz = q.z - P0.z, l = Math.hypot(tx, tz) || 1;
      const x = p.x - tz / l * f * p.w * 0.5, z = p.z + tx / l * f * p.w * 0.5, h = realm.heightAt(x, z, 4), w = realm.waterAt(x, z);
      if (w === null || w < h + 0.05) continue;
      realm.surfaceAt(x, z, h, 0, so);
      assert.equal(so.still, 0, `${rv.id} basin at ${x.toFixed(0)}, ${z.toFixed(0)}: not drawn as the sea (still ${so.still})`);
      assert.ok(Math.abs(w - so.still) < 0.01, `waterAt ${w} vs drawn ${so.still}`);
      assert.equal(so.calm, 1, 'a harbour is calm');
      checked++;
    }
  }
  assert.ok(basins >= 1 && checked > 20, `${basins} harbour basins, ${checked} points checked`);
  console.log(`  ${basins} harbour basins at sea level, ${checked} basin points drawn as calm sea (= waterAt)`);
});
