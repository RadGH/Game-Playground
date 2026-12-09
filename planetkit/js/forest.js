// Planet Kit — forests from far away (M3.5, owner: "trees stay visible from altitude"). Beyond the near ring's crowns
// (~1 km) a forest is drawn as clumps of canopy — each a soft lump the size of a group of trees — in three rings that get
// sparser and bigger with distance (80 m, 170 m and 340 m apart), out to ~20 km; past that the ground's own painted
// canopy (the alpha of the ground colour) carries it, so from orbit a forest is a textured green. Every ring fades in
// and out over a band (dithered), the first one where the near crowns fade out — no pops.
//
//   planForestTile(gen, key) → plain data (in a worker): the clumps of one level-9 patch (~1.8 km), three densities
//   const forest = createForest({ THREE, scene, gen, pool, tier, atmo })
//   forest.update(cam, sunDir, day, now)
import { faceDir, nodeRect, nodeSize, nodeKey, parseKey, cubeToFace, sphereToCube, cubePoint } from './sphere.js';
import { canopyOf } from './planetgen.js';
import { makeNoise3 } from './noise.js';
import { chunkKeyAt } from './nearplan.js';
import { planBiome } from '../../biomekit/js/plan.js';

// (M6) groves and gaps: one noise field over the whole planet (the same for every ring, so the rings agree where they
// hand over) — woods gather into groves (~700 m and ~220 m) with clearings between, and each grove has its own tint
const groveNoise = makeNoise3(4711), tintNoise = makeNoise3(9127);
export function groveAt(x, y, z) {   // planet-centred metres → 0 (clearing) … 1 (deep grove)
  const a = groveNoise(x / 700, y / 700, z / 700), b = groveNoise(x / 220 + 31.7, y / 220, z / 220);
  const v = 0.5 + 0.62 * a + 0.3 * b;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export const TILE_LEVEL = 9;
const SPACINGS = [80, 170, 340];
const hash = (a, b, c) => { let h = Math.imul(a | 0, 0x8da6b343) ^ Math.imul(b | 0, 0xd8163841) ^ Math.imul(c | 0, 0xcb1ab31f); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

export function tileKeyAt(dir) {
  const fu = cubeToFace(sphereToCube(dir)), n = 2 ** TILE_LEVEL;
  return nodeKey(fu.f, TILE_LEVEL, Math.min(n - 1, Math.max(0, Math.floor((fu.u + 1) / 2 * n))), Math.min(n - 1, Math.max(0, Math.floor((fu.v + 1) / 2 * n))));
}
export function tileCentre(key) { const { f, level, i, j } = parseKey(key), { u0, v0, s } = nodeRect(level, i, j); return faceDir(f, u0 + s / 2, v0 + s / 2); }

/** The clumps of one tile: for each ring a Float32Array of [x, y, z (planet-centred, relative to the tile's centre on
 *  the sea-level sphere), radius, height, r, g, b] per clump. */
export function planForestTile(gen, key) {
  const { f, level, i, j } = parseKey(key), { u0, v0, s } = nodeRect(level, i, j);
  const R = gen.R, F = gen.features, c0 = tileCentre(key).map(v => v * R);
  const tileM = nodeSize(R, level), h3 = [0, 0, 0], col = [0, 0, 0, 0], d = [0, 0, 0];
  // (M7) each clump also keeps the biome it stands in (an index into the tile's biomes list): the page dresses it as
  // that biome's own Tree Kit trees (js/impostors.js), not a flat green
  const biomes = [], bIndex = new Map(), kinds = [];
  const rings = SPACINGS.map((sp, ring) => {
    const bk = [];
    const n = Math.max(1, Math.round(tileM / sp)), out = [];
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const r1 = hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 1), r2 = hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 2), r3 = hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 3);
      faceDir(f, u0 + (a + r1) / n * s, v0 + (b + r2) / n * s, d);       // anywhere in its cell: no grid shows
      gen.heights(d[0], d[1], d[2], sp / 4, h3);
      if (h3[0] < 1.5) continue;
      gen.colorAt(d[0], d[1], d[2], h3[2], col, sp);
      const canopy = col[3];
      const px = d[0] * R, py = d[1] * R, pz = d[2] * R, grove = groveAt(px, py, pz);
      // groves and clearings: the noise decides how many cells keep a clump (full in a grove, few at its edge, none in
      // a clearing); the forest's overall share stays near the ground's canopy share
      const gs = Math.min(1, Math.max(0, (grove - 0.2) / 0.55)), gk = gs * gs * (3 - 2 * gs);
      if (!(r3 < canopy * (0.22 + 1.5 * gk))) continue;
      if (F) { const rv = F.riverNear(d); if (rv && rv.d < rv.width / 2 + sp * 0.4) continue; const tw = F.townNear(d); if (tw && tw.d < tw.town.radius * 1.2 + sp * 0.4) continue; const lk = F.lakeNear?.(d); if (lk && lk.d < sp * 0.4) continue; }
      const r4 = hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 4);
      // a clump of crowns: round, about as tall as it is wide (flat discs read as ripples from above, not as trees)
      // sizes vary a lot (a few big old crowns, many small ones), bigger in the heart of a grove; heights vary too
      const r6 = hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 6);
      const rad = sp * (0.18 + 0.2 * r4 + 0.22 * r4 * r4 * r4 + 0.2 * gk), hgt = rad * (0.95 + 0.85 * r2 * r2 + 0.3 * r6);
      const g = h3[0];
      // a crown green from the ground's own colour (the forest floor of that biome), lifted a little
      // a crown green from the ground's own colour (the forest floor of that biome), each clump a little lighter or darker
      const sh = 0.8 + 0.4 * hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 5);
      // each grove its own tint (yellower, bluer, darker), each clump a little off that
      const tn = tintNoise(px / 900, py / 900, pz / 900), tw2 = (r6 - 0.5) * 0.12;
      const cr = col[0] * 0.72 * sh * (1 + 0.22 * tn + tw2), cg = col[1] * 1.08 * sh * (1 + 0.05 * tn), cb = col[2] * 0.58 * sh * (1 - 0.25 * tn - tw2);   // a little brighter than the floor: blobs, not holes
      out.push(d[0] * (R + g) - c0[0], d[1] * (R + g) - c0[1], d[2] * (R + g) - c0[2], rad, hgt, cr, cg, cb);
      const bid = gen.biomeAt(d[0], d[1], d[2]) || '';
      if (!bIndex.has(bid)) { bIndex.set(bid, biomes.length); biomes.push(bid); }
      bk.push(bIndex.get(bid));
    }
    kinds.push(Uint8Array.from(bk));
    return new Float32Array(out);
  });
  return { key, centre: c0, rings, biomes, biomeOf: kinds };
}

// ring 0's inner edge is not a distance (M7): the near trees own whole chunks (js/near.js ownership) and the far forest
// is drawn exactly where no chunk of the per-tree tiers stands, with a crossfade when a chunk changes hands
const RANGES = { low: [[-2, -1, 1800, 2300], [1800, 2300, 4500, 5500]], medium: [[-2, -1, 2800, 3300], [2800, 3300, 7500, 8500], [7500, 8500, 17000, 20000]], high: [[-2, -1, 2800, 3300], [2800, 3300, 7500, 8500], [7500, 8500, 18000, 21000]] };
// per ring: trees drawn per clump and how big each stands (×): close, a clump is its trees; further, fewer and bigger,
// so a wood far away is a few large crowns of the same trees, not a sparkle of single pixels
const PER = [{ k: 4, s: 2.3 }, { k: 3, s: 4.2 }, { k: 2, s: 7 }];
const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hashOf = (a, b) => { const x = (a * 5.173 + b * 2.297) % 1; return x < 0 ? x + 1 : x; };

export function createForest({ THREE, scene, gen, pool, tier = 'medium', atmo, near = null }) {
  void atmo;
  const ranges = RANGES[tier] || RANGES.medium;
  const reach = ranges[ranges.length - 1][3];
  const R = gen.R;
  const tiles = new Map();             // key → data | 'pending'
  const imp = near?.imp;
  const CAP = tier === 'low' ? 30000 : tier === 'high' ? 120000 : 90000;
  // (M7) the far forest IS the near trees' impostors: the same atlas (baked from the Tree Kit trees), the same shader,
  // the same lights and haze — only its own anchor
  const geo = imp.geometry(CAP), mat = imp.materialCopy();
  const aOff = geo.attributes.aOff, aS = geo.attributes.aS, aT = geo.attributes.aTint, aF = geo.attributes.aFade, aB = geo.attributes.aBand;
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.name = 'far forest';
  scene.add(mesh);
  let anchor = null, lastCam = null, dirty = false, frameNo = 0, drawnN = 0, seenOwn = -1, seenBaked = -1;
  const stats = { tiles: 0, clumps: 0, trees: 0, pending: 0, kinds: 0 };
  const byChunk = new Map();           // ring-0 trees by the near chunk they stand in → instance indices
  const instChunk = [];                // (probe) chunk key per ring-0 instance
  const tileM = nodeSize(R, TILE_LEVEL), NT = 2 ** TILE_LEVEL, cp = [0, 0, 0], cd = [0, 0, 0];

  // ---- what trees a biome's woods are: the Biome Kit plants a sample square, its commonest kinds are baked
  const biomeKinds = new Map();        // biome id → [{ key, w, unit, index }]
  function kindsOf(id) {
    if (!id) return null;
    let k = biomeKinds.get(id);
    if (k === undefined) {
      try {
        const p = planBiome(id, { size: 120, seed: 7 });
        const count = new Map();
        for (const t of p.trees) { const key = imp.kindOf({ ...t, season: t.season || p.season || 'summer' }, tier === 'low' ? 'low' : 'medium'); if (key) count.set(key, (count.get(key) || 0) + (t.h || 10)); }
        const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3), tot = top.reduce((s, x) => s + x[1], 0);
        k = top.map(([key, w]) => ({ key, w: w / tot }));
      } catch { k = []; }
      biomeKinds.set(id, k);
    }
    for (const x of k) if (imp.request(x.key) === -1) return null;
    return k;
  }

  function wantedTiles(cam) {
    const r = Math.hypot(...cam), alt = r - R;
    const flat = Math.sqrt(Math.max(0, reach * reach - alt * alt)) + tileM;
    const here = parseKey(tileKeyAt(cam.map(v => v / r)));
    const n = Math.ceil(flat / tileM) + 1, out = new Map();
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      if ((di * di + dj * dj) * tileM * tileM > (flat + tileM) * (flat + tileM)) continue;
      const i = here.i + di, j = here.j + dj;
      let key;
      if (i >= 0 && j >= 0 && i < NT && j < NT) key = nodeKey(here.f, TILE_LEVEL, i, j);
      else {
        cubePoint(here.f, -1 + (i + 0.5) * 2 / NT, -1 + (j + 0.5) * 2 / NT, cp);
        const l = Math.hypot(...cp); cd[0] = cp[0] / l; cd[1] = cp[1] / l; cd[2] = cp[2] / l;
        key = tileKeyAt(cd);
      }
      if (out.has(key)) continue;
      const c = tileCentre(key), dist = Math.hypot(c[0] * R - cam[0], c[1] * R - cam[1], c[2] * R - cam[2]);
      if (dist < reach + tileM) out.set(key, dist);
    }
    return out;
  }
  let wantCache = null, wantAt = null;
  function wanted(cam) {
    if (wantCache && Math.hypot(cam[0] - wantAt[0], cam[1] - wantAt[1], cam[2] - wantAt[2]) < 400) return wantCache;
    wantCache = wantedTiles(cam); wantAt = cam.slice(); return wantCache;
  }
  function chunksOf(t) {
    if (t.ck) return t.ck;
    const A = t.rings[0], out = new Array(A.length / 8);
    for (let k = 0; k < A.length; k += 8) { const x = t.centre[0] + A[k], y = t.centre[1] + A[k + 1], z = t.centre[2] + A[k + 2], l = Math.hypot(x, y, z); out[k / 8] = chunkKeyAt([x / l, y / l, z / l]); }
    return (t.ck = out);
  }
  const fadeFor = ck => { const o = near?.ownership?.map.get(ck); if (!o) return [0, 0]; return o.on ? [o.t0, -1] : [o.t0, 1]; };
  function rebuild(cam, want) {
    anchor = cam.slice();
    byChunk.clear(); instChunk.length = 0;
    let n = 0, clumps = 0;
    outer: for (const [key, dist] of [...want.entries()].sort((x, y) => x[1] - y[1])) {
      const t = tiles.get(key); if (!t || t === 'pending') continue;
      for (let ring = 0; ring < ranges.length; ring++) {
        const [, , , out1] = ranges[ring], in0 = ranges[ring][0];
        if (dist - tileM > out1 || dist + tileM < in0) continue;
        const A = t.rings[ring], B = t.biomeOf?.[ring], ck = ring === 0 && near ? chunksOf(t) : null, per = PER[ring], rg = ranges[ring];
        for (let k = 0; k < A.length; k += 8) {
          if (n + per.k > CAP) break outer;
          const ks = B ? kindsOf(t.biomes[B[k / 8]]) : null;
          if (!ks || !ks.length) continue;
          const px = t.centre[0] + A[k], py = t.centre[1] + A[k + 1], pz = t.centre[2] + A[k + 2], pl = Math.hypot(px, py, pz);
          const up = [px / pl, py / pl, pz / pl];
          let E = [up[2], 0, -up[0]]; const el = Math.hypot(...E) || 1; E = [E[0] / el, 0, E[2] / el];
          const N = [up[1] * E[2] - up[2] * E[1], up[2] * E[0] - up[0] * E[2], up[0] * E[1] - up[1] * E[0]];
          const rad = A[k + 3], shade0 = 0.82 + 0.36 * ((A[k + 5] * 7.31 + A[k + 6] * 3.7) % 1);
          const c = ck ? ck[k / 8] : null, [t0, dir] = c ? fadeFor(c) : [0, 0];
          clumps++;
          for (let m = 0; m < per.k; m++) {
            const h1 = hashOf(A[k + 3] + m * 1.618, A[k + 4] + m * 0.577), h2 = hashOf(A[k + 4] * 1.3 + m, A[k + 3] * 0.7 + m * 2.1), h3 = hashOf(h1 * 91.7, h2 * 33.1);
            let acc = 0, pick = ks[ks.length - 1]; for (const x of ks) { acc += x.w; if (h3 < acc) { pick = x; break; } }
            const info = imp.info(pick.key); if (!info?.ready || info.index < 0) continue;
            // trees round the clump's middle (the first in it), each its own size
            const off = m === 0 ? 0 : rad * (0.35 + 0.55 * h1), ax = (h2 - 0.5) * 2, az = (h1 - 0.5) * 2, al = Math.hypot(ax, az) || 1;
            const ox = E[0] * ax / al * off + N[0] * az / al * off, oy = E[1] * ax / al * off + N[1] * az / al * off, oz = E[2] * ax / al * off + N[2] * az / al * off;
            aOff.setXYZ(n, px + ox - anchor[0], py + oy - anchor[1], pz + oz - anchor[2]);
            aS.setXYZW(n, per.s * (0.75 + 0.5 * h3), h2 * 6.283, info.index, (h1 * 0.6 + h3 * 0.4) % 1);
            const sh = shade0 * (0.92 + 0.16 * h2);
            aT.setXYZ(n, sh * (1 + 0.05 * (h1 - 0.5)), sh, sh * (1 - 0.06 * (h1 - 0.5)));
            aF.setXY(n, t0, dir); aB.setXYZW(n, rg[0], rg[1], rg[2], rg[3]);
            if (c) { (byChunk.get(c) || byChunk.set(c, []).get(c)).push(n); instChunk[n] = c; }
            n++;
          }
        }
      }
    }
    geo.instanceCount = n; drawnN = n;
    for (const a of [aOff, aS, aT, aF, aB]) { a.needsUpdate = true; a.clearUpdateRanges?.(); }
    mat.uniforms.uAnchor.value.set(anchor[0], anchor[1], anchor[2]);
    stats.clumps = clumps; stats.trees = n; stats.kinds = biomeKinds.size; dirty = false;
    if (near?.ownership) { seenOwn = near.ownership.version; near.ownership.changed.clear(); }
    seenBaked = imp.stats.baked;
  }
  function ownUpdates() {
    if (!near?.ownership || seenOwn === near.ownership.version) return;
    seenOwn = near.ownership.version;
    let any = false;
    for (const c of near.ownership.changed) { const list = byChunk.get(c); if (!list) continue; const [t0, dir] = fadeFor(c); for (const i of list) aF.setXY(i, t0, dir); any = true; }
    near.ownership.changed.clear();
    if (any) aF.needsUpdate = true;
  }

  function update(cam, sunDir, day = 1, now = 0) {
    frameNo++;
    const alt = Math.hypot(...cam) - R;
    mesh.visible = alt < reach && !api.hidden;
    if (!mesh.visible) return;
    if (anchor) mesh.position.set(anchor[0] - cam[0], anchor[1] - cam[1], anchor[2] - cam[2]);
    ownUpdates();
    if (seenBaked !== imp.stats.baked && !imp.pending()) dirty = true;      // new kinds baked: the clumps wearing them appear
    const moved = !lastCam || Math.hypot(cam[0] - lastCam[0], cam[1] - lastCam[1], cam[2] - lastCam[2]) > 250;
    if (!moved && frameNo % 30 !== 0 && !dirty) return;
    if (moved) lastCam = cam.slice();
    const want = wanted(cam);
    for (const [key] of [...want.entries()].sort((x, y) => x[1] - y[1])) {
      if (tiles.has(key)) continue;
      if (pool.free() < 2) break;
      const job = pool.request({ type: 'forest', key }); if (!job) break;
      tiles.set(key, 'pending');
      job.then(t => { tiles.set(key, t); dirty = true; }, () => tiles.delete(key));
    }
    if (tiles.size > 900) for (const k of tiles.keys()) { if (!want.has(k) && tiles.get(k) !== 'pending') tiles.delete(k); if (tiles.size < 700) break; }
    stats.tiles = [...tiles.values()].filter(t => t !== 'pending').length; stats.pending = tiles.size - stats.tiles;
    if (dirty || moved && (!anchor || Math.hypot(cam[0] - anchor[0], cam[1] - anchor[1], cam[2] - anchor[2]) > 600)) rebuild(cam, want);
  }
  const settled = () => ![...tiles.values()].includes('pending');
  function warmMesh() { const g = imp.geometry(1); g.instanceCount = 1; g.attributes.aOff.setXYZ(0, 0, -1e5, 0); g.attributes.aS.setXYZW(0, 1, 0, 0, 0.5); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m; }
  /** (M7 probe) far trees drawn this frame, and those drawn whole inside a chunk the per-tree tiers own outright (settled,
   *  not in a crossfade) — the same patch of forest drawn twice. */
  function probeOverlap(cam, owned, now = 0) {
    if (!mesh.visible || !anchor) return { drawn: 0, overlap: 0 };
    let drawn = 0, overlap = 0; const fl = mat.uniforms.uFadeLen.value, own = near?.ownership?.map;
    for (let k = 0; k < drawnN; k++) {
      const x = aOff.getX(k) + anchor[0], y = aOff.getY(k) + anchor[1], z = aOff.getZ(k) + anchor[2];
      const d = Math.hypot(x - cam[0], y - cam[1], z - cam[2]);
      const band = sm(aB.getX(k), aB.getY(k), d) * (1 - sm(aB.getZ(k), aB.getW(k), d)), w = aS.getW(k);
      if (sm(w - 0.12, w + 0.12, band * 1.24 - 0.12) < 0.02) continue;
      const t0 = aF.getX(k), dir = aF.getY(k), f = dir === 0 ? 1 : Math.min(1, Math.max(0, (now - t0) / fl)), show = dir >= 0 ? f : 1 - f;
      if (show < w * 0.98 + 0.01) continue;
      drawn++;
      const ck = instChunk[k];
      if (ck && owned?.has(ck)) { const o = own?.get(ck); if (!o || now - o.t0 > fl) overlap++; }
    }
    return { drawn, overlap };
  }
  const api = { update, stats, mesh, settled, warmMesh, material: mat, hidden: false, probeOverlap };
  return api;
}
