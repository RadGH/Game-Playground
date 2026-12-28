// Realm Kit — the ground detail near the camera (S2b, owner 2026-12-10 on his iPhone: "missing grass and other details
// from the biome kit"). Pure: the workers run it, and the Node tests. One 64 m tile at a time, the same every time:
//
//   detailTile(realm, tx, tz, { step, low }) → {
//     h     Float32 cells²     the DRAWN ground's lattice heights (step 2 m, or 4 m on Low — the finest ground piece's
//                              own vertices, so the plants stand exactly on the triangles you see)
//     mask  Uint8 cells² × 4   per lattice point: how much grows (0..255), how dry, which plant mix (COVER_MIXES row), 0
//     items Float32 × ITEM     rocks, stones, pebbles and small props: x, y, z, turn, scale, normal xyz, kind, look,
//                              stone, moss, snow, tone rgb (PROP_KINDS / STONES indices; stone −1 = its own colours)
//     cols  Float32 × 4        the solid ones' circles (x, z, r, top): r = the drawn rock between the ground and RIDE_H
//                              above it (R5), top = how high it stands there (vehicles roll over low ones)
//   }
//
// What grows comes from the Biome Kit: each biome's grass numbers (density, dry) and its ground-cover plant mix
// (biomekit/data/groundcover.json), none on water, rock, snow, bare sand or steep ground. What lies about is each biome's
// rock and prop list (per hectare, in clusters, biomekit/data/biomes.json), its K8 rock family (moss, snow) in the
// painted stone of the province's own rock (granite, sandstone, basalt, limestone, slate, frost granite) — and some
// placed by FIT: scree and fallen stones at the foot of cliffs, boulders on mountain slopes, river stones along wet
// banks and over braided gravel beds, stones down dry washes. Nothing on water or on a cliff face.
import { PROPS, ROCKS, BIOMES as BK } from '../../biomekit/js/data.js';
import { latticeHeights } from './nodebuild.js';
import { rngOf, propFootprint, rockSetOf, rockLook, seat, grassOf } from '../../biomekit/js/plan.js';
import { GC, coverOf } from '../../biomekit/js/groundcover-plan.js';
import { loadJSON, PROVINCES } from './provinces.js';
import { BRAID_WATER } from './surface.js';
import { editUnder } from './plant.js';
import { treeId } from '../../treekit/js/edits.js';

const OWN_ALL = await loadJSON(new URL('../data/biomes.json', import.meta.url)), OWN = OWN_ALL.biomes;
/** A multiplier per ground-cover mix (data/biomes.json coverTone; Far Wilds C2: the gloom mix grey-violet). */
export const COVER_TONE = Object.fromEntries(Object.entries(OWN_ALL.coverTone || {}).filter(([k, v]) => Array.isArray(v)));
// R5 (owner 2026-12-11: "some rocks have much bigger collision than it seems"): each solid look's drawn reach band by
// band (tools/measure-rockfit.mjs), so a collider is the part that shows above the ground, not the widest bulge of a
// boulder sunk half into a slope
const FIT_DATA = await loadJSON(new URL('../data/rockfit.json', import.meta.url));
// 3 bytes a cell (tools/measure-rockfit.mjs): reach in unit steps, across the slice, up the band (0..255), kept as bytes
const unpack = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const FIT_UNIT = FIT_DATA.unit;
/** kind → [look][lod] → { y0, dy, nb, ns, cols, r: Uint8Array } */
const FIT = Object.fromEntries(Object.entries(FIT_DATA.kinds).map(([k, looks]) => [k, looks.map(lods => lods.map(f => ({ ...f, r: unpack(f.r) })))]));
/** How high above the ground a collider looks for rock (body / bumper height), metres. */
export const RIDE_H = 1.2;

export const DETAIL_TILE = 64;
export const ITEM = 16;
export const PROP_KINDS = Object.keys(PROPS.kinds);
export const STONES = Object.keys(ROCKS.stones);
/** The plant mixes the cover draws, one row each (16: Biome Kit's limit); 'default' grows as a meadow. */
export const COVER_MIXES = Object.keys(GC.mixes).filter(m => m !== 'default').slice(0, 16);
const ROW = Object.fromEntries(COVER_MIXES.map((m, i) => [m, i]));
const KIND_IX = Object.fromEntries(PROP_KINDS.map((k, i) => [k, i]));
const STONE_IX = Object.fromEntries(STONES.map((k, i) => [k, i]));
/** The painted stone of each province rock style (data/provinces.json `rock`). */
export const PROV_STONE = { granite: 'granite', sandstone: 'sandstone', basalt: 'basalt', limestone: 'limestone', slate: 'slate', snowgranite: 'frost_granite' };
// the ground cover draws grass; the Biome Kit's old blade tufts would double it
const SKIP = new Set(['grass_tuft']);

/** A biome's grass numbers and plant mix (Realm Kit's own biomes carry theirs in data/biomes.json). */
export function grassFor(id) { return OWN[id]?.grass || grassOf(id); }
export function coverFor(id) {
  const o = OWN[id]?.cover;
  const C = o ? { mix: o.mix, dens: o.dens ?? 1 } : { mix: (BK.biomes[id] && GC.biomes[id]?.mix) || 'default', dens: coverOf(id).dens };
  return { row: ROW[C.mix] ?? 0, mix: C.mix, dens: C.dens };
}
const rocksOf = id => (OWN[id] ? OWN[id].rocks || [] : BK.biomes[id]?.rocks || []);
const propsOf = id => (OWN[id] ? OWN[id].props || [] : BK.biomes[id]?.props || []).filter(e => !SKIP.has(e.kind));
const setOf = id => (OWN[id]?.rockSet ? { id: OWN[id].rockSet, ...ROCKS.sets[OWN[id].rockSet], tint: null, moss: ROCKS.sets[OWN[id].rockSet]?.moss || 0, snow: 0 } : rockSetOf(id));
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much the ground itself lets grow (0..1) — the rule the tests check: none on water, rock, snow, sand, steep. */
export function groundShare(so, h, steep) {
  if (so.water > h - 0.05) return 0;
  const w = so.w, bare = Math.min(1, w[5] + w[6] + w[7] + 0.9 * w[3]);
  return Math.max(0, (1 - bare) * (1 - smooth(0.3, 0.5, steep)) * (1 - (so.bare || 0)));      // W3: none on roads, trails, little in towns
}
/** The biome's own amount of grass (its grass density × its cover thickness). */
export const biomeGrass = id => Math.min(1, (grassFor(id).density || 0) * coverFor(id).dens);
/** How much grows at a point (0..1). */
export const growth = (so, h, steep) => groundShare(so, h, steep) * biomeGrass(so.biome);

/**
 * R5: the colliders of one placed solid prop as drawn — for each Biome Kit col, every measured bit of its surface
 * (height band × direction, data/rockfit.json) is put where the instance draws it (turn, scale, tilt to the ground
 * for slope-laid ones, sunk to s.y), and the post is as wide as the bits between the ground right under them and
 * RIDE_H above; top = the highest bit above the ground under it. A col with nothing showing gets no post.
 * Pushes x, z, r, top into `out`.
 */
export function fitCols(Fit, x, y, z, c, s, sc, normal, ground, out) {
  const nc = Fit.cols.length, B = Fit.nb, S = Fit.ns;
  // the tilt (up → normal, Rodrigues) as the instance matrix applies it after the turn
  let kx = 0, kz = 0, sinT = 0, cosT = 1;
  if (normal) { const ax = normal[2], az = -normal[0]; sinT = Math.hypot(ax, az); cosT = normal[1]; if (sinT > 1e-6) { kx = ax / sinT; kz = az / sinT; } else sinT = 0; }
  const W = [0, 0, 0];
  const place = (mx, my, mz) => {
    let px = (mx * c + mz * s) * sc, py = my * sc, pz = (-mx * s + mz * c) * sc;
    if (sinT) { const dot = kx * px + kz * pz, cx = -kz * py, cy = kz * px - kx * pz, cz = kx * py; px = px * cosT + cx * sinT + kx * dot * (1 - cosT); py = py * cosT + cy * sinT; pz = pz * cosT + cz * sinT + kz * dot * (1 - cosT); }
    W[0] = x + px; W[1] = y + py; W[2] = z + pz;
  };
  for (let q = 0; q < nc; q++) {
    const [cx0, cz0] = Fit.cols[q];
    place(cx0, 0, cz0); const px = W[0], pz = W[2];
    // from just under the ground line (half a band deeper: the stored point of a cell may sit a little below where the
    // rock meets the ground) to RIDE_H above it
    let rr = 0, top = -Infinity; const low = -0.05 - 0.5 * Fit.dy * sc;
    for (let k = 0; k < B; k++) for (let t = 0; t < S; t++) {
      const o = ((k * nc + q) * S + t) * 3, r = Fit.r[o] * FIT_UNIT; if (!r) continue;
      // the measured point itself: its direction and height inside the cell
      const a = (t + Fit.r[o + 1] / 255) / S * 6.283185307, my = Fit.y0 + (k + Fit.r[o + 2] / 255) * Fit.dy;
      place(cx0 + Math.cos(a) * r, my, cz0 + Math.sin(a) * r);
      const above = W[1] - ground(W[0], W[2]);
      if (above >= low && above <= RIDE_H) rr = Math.max(rr, Math.hypot(W[0] - px, W[2] - pz));
      if (above > top) top = above;
    }
    if (rr > 0 && top > 0.05) out.push(px, pz, rr, top);           // nothing showing: no post
  }
}

/** H4: the rock (or prop) id a clearing keeps in the felled list (Tree Kit treeId form, species 'rock.<kind>'). */
export const rockId = (x, z, kind) => treeId(x, z, 'rock.' + kind);

export function detailTile(realm, tx, tz, opts = {}) {
  // H4 (the player edits layer, js/groundedits.js): a tile an edit reaches into lays its rocks and props as the ground
  // was made (none moved, none added), drops what lies on an edit (cleared: [x, z, kind, edit id] — the page keeps the
  // rocks in the felled list) and takes its heights and grass from the edited ground. realm.clearedRocks (a Set of
  // rockId, from the felled list) are left out wherever they are, so a cleared rock stays gone when its edit goes.
  const ge = realm.edits, CR = realm.clearedRocks;
  const touch = !!(ge && ge.size && ge.touches(tx - 8, tz - 8, tx + DETAIL_TILE + 8, tz + DETAIL_TILE + 8));
  if (!touch && !(CR && CR.size)) { const r = detailRaw(realm, tx, tz, opts); delete r.ireach; delete r.colItem; r.cleared = []; return r; }
  const base = touch ? ge.suspend(() => detailRaw(realm, tx, tz, opts)) : detailRaw(realm, tx, tz, opts);
  const out = touch ? detailRaw(realm, tx, tz, { ...opts, items: false }) : base;
  const it = base.items, keep = new Uint8Array(it.length / ITEM), cleared = [];
  for (let n = 0; n < keep.length; n++) {
    const o = n * ITEM, x = it[o], z = it[o + 2], kind = PROP_KINDS[it[o + 8]], P = PROPS.kinds[kind];
    if (CR && CR.size && P.group === 'rocks' && CR.has(rockId(x, z, kind))) continue;
    const id = touch ? editUnder(realm, x, z, Math.max(0.3, base.ireach[n] * 0.8)) : null;
    if (id !== null) { if (P.group === 'rocks') cleared.push([x, z, kind, id]); continue; }
    keep[n] = 1;
  }
  const items = [], cols = [];
  for (let n = 0; n < keep.length; n++) if (keep[n]) for (let q = 0; q < ITEM; q++) items.push(it[n * ITEM + q]);
  for (let c = 0; c < base.colItem.length; c++) if (keep[base.colItem[c]]) for (let q = 0; q < 4; q++) cols.push(base.cols[c * 4 + q]);
  return { h: out.h, mask: out.mask, items: Float32Array.from(items), cols: Float32Array.from(cols), cells: out.cells, step: out.step, counts: base.counts, cleared };
}

function detailRaw(realm, tx, tz, { step = 2, low = false, lod = low ? 2 : 1, items: withItems = true } = {}) {
  const C = Math.round(DETAIL_TILE / step), M = Math.ceil(8 / step), G = C + 2 * M + 1, wave = step * 2;
  const hs = Float32Array.from(latticeHeights(realm, tx - M * step, tz - M * step, step, G, G));      // the drawn lattice (prefiltered on steps)
  const at = (i, j) => hs[Math.max(0, Math.min(G - 1, j)) * G + Math.max(0, Math.min(G - 1, i))];
  /** The drawn ground (the same triangles as the ground piece: split from (i, j) to (i+1, j+1)). */
  const ground = (x, z) => {
    const gx = (x - tx) / step + M, gz = (z - tz) / step + M, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
    const h00 = at(i, j), h11 = at(i + 1, j + 1);
    if (u >= v) { const h10 = at(i + 1, j); return h00 + (h10 - h00) * u + (h11 - h10) * v; }
    const h01 = at(i, j + 1); return h00 + (h11 - h01) * u + (h01 - h00) * v;
  };
  /** 1 − normal.y at a lattice point (0 flat … 1 vertical), as js/plant.js and the surface measure it. */
  // (the steepest of the triangles round the point, not the centred difference: on a prefiltered step the centred
  // difference reads gentler than the triangles the plants would stand on)
  const steepIJ = (i, j) => { const h = at(i, j), gx = Math.max(Math.abs(at(i + 1, j) - h), Math.abs(h - at(i - 1, j))) / step, gz = Math.max(Math.abs(at(i, j + 1) - h), Math.abs(h - at(i, j - 1))) / step; return 1 - 1 / Math.hypot(gx, 1, gz); };
  const steepAt = (x, z) => { const e = step, gx = (ground(x + e, z) - ground(x - e, z)) / (2 * e), gz = (ground(x, z + e) - ground(x, z - e)) / (2 * e); return 1 - 1 / Math.hypot(gx, 1, gz); };
  const so = realm.newSurfaceOut();
  // H5: the grass mask is a lattice `step` apart, drawn between its points: a point within a step of an edit's flat core
  // grows nothing, so no blade leans in over a road or a pad's edge (the paint draws a road to its exact line)
  const GE = realm.edits, geNear = GE && GE.size && GE.touches(tx - step * 4, tz - step * 4, tx + DETAIL_TILE + step * 4, tz + DETAIL_TILE + step * 4), geo = { on: false, id: null, kind: null, core: 1e9 };

  // ------------------------------------------------------------ the lattice: heights + what grows
  // the biome's amount is softened over ~10 m across a biome border (no straight line where a meadow meets a wood);
  // what the ground itself allows (water, rock, snow, sand, steep) is NOT softened: nothing spills onto water or rock
  const h = new Float32Array(C * C), mask = new Uint8Array(C * C * 4);
  const bg = new Float32Array(G * G), gs = new Float32Array(C * C), dry = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const x = tx + (i - M) * step, z = tz + (j - M) * step, inner = i >= M && j >= M && i < M + C && j < M + C;
    if (!inner && (i + j) % 2) { bg[j * G + i] = -1; continue; }                 // the border: every other point is enough
    const y = at(i, j), st = steepIJ(i, j);
    realm.surfaceAt(x, z, y, st, so);
    bg[j * G + i] = biomeGrass(so.biome); dry[j * G + i] = Math.min(1, grassFor(so.biome).dry || 0);
    if (inner) { const o = (j - M) * C + (i - M); h[o] = y; gs[o] = geNear && GE.at(x, z, y, geo).core < step * 0.5 ? 0 : groundShare(so, y, st); mask[o * 4 + 2] = coverFor(so.biome).row; }
  }
  const BR = Math.max(1, Math.round(5 / step));
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    let sb = 0, sd = 0, n = 0;
    for (let b = -BR; b <= BR; b++) for (let a = -BR; a <= BR; a++) { const k = (j + M + b) * G + (i + M + a), v = bg[k]; if (v < 0) continue; sb += v; sd += dry[k]; n++; }
    const o = j * C + i;
    mask[o * 4] = Math.round(gs[o] * (sb / n) * 255); mask[o * 4 + 1] = Math.round((sd / n) * 255);
  }

  if (!withItems) return { h, mask, items: new Float32Array(0), cols: new Float32Array(0), cells: C, step, counts: { rocks: 0, props: 0, fit: 0 }, ireach: [], colItem: [] };
  // ------------------------------------------------------------ rocks and small props
  const seed = (realm.seed | 0) * 7919;
  const r = rngOf((Math.imul(Math.round(tx / DETAIL_TILE), 73856093) ^ Math.imul(Math.round(tz / DETAIL_TILE), 19349663) ^ seed) >>> 0);
  const items = [], cols = [], solids = [], ireach = [], colItem = [];
  const pad = M * step - 0.5;
  const inTile = (x, z, R) => x - R >= tx - pad && z - R >= tz - pad && x + R <= tx + DETAIL_TILE + pad && z + R <= tz + DETAIL_TILE + pad;
  const counts = { rocks: 0, props: 0, fit: 0 };
  /** Place one thing (an entry of a biome list, or a fit rule's) at x, z if the ground there allows it. */
  function put(kind, x, z, size, { set, prov, tone = null, fit = false, moss = null, look = null, ownTile = true } = {}) {
    const P = PROPS.kinds[kind]; if (!P) return false;
    if (ownTile && (x < tx || z < tz || x >= tx + DETAIL_TILE || z >= tz + DETAIL_TILE)) return false;   // a cluster spilling out: the neighbour's
    const lk = look ?? (low ? 0 : Math.floor(r() * 3)), F = propFootprint(kind, lk, size);
    if (!inTile(x, z, F.reach)) return false;
    const y0 = ground(x, z), st = steepAt(x, z);
    const maxSt = P.solid ? 0.45 : 0.42;
    if (st > maxSt) return false;                                                      // never on a cliff face
    // nor half on one: the slope under its whole footprint
    if (F.reach > 0.4) for (let k = 0; k < 6; k++) { const a = k * 1.047, px = x + Math.cos(a) * F.reach * 0.8, pz = z + Math.sin(a) * F.reach * 0.8; if (steepAt(px, pz) > maxSt + 0.08) return false; }
    realm.surfaceAt(x, z, y0, st, so);
    if (so.water > y0 - 0.03) return false;                                           // never in water
    if (so.road < F.reach + 0.6 || so.trail < F.reach + 0.2 || so.town > 0.1) return false;   // W3: nothing on a road, a trail or in a town
    // the whole footprint dry (a slab or patch reaching into a river)
    if (F.reach > 0.6) for (let k = 0; k < 4; k++) { const a = k * 1.5708 + 0.4, px = x + Math.cos(a) * F.reach, pz = z + Math.sin(a) * F.reach; if (realm.waterAt(px, pz) !== null && realm.waterAt(px, pz) > ground(px, pz) - 0.03) return false; }
    const snowW = so.w[7];
    if (P.group !== 'rocks' && (snowW > 0.5 || so.w[6] + so.w[5] > 0.7) && !['snow_drift', 'lichen_patch'].includes(kind)) return false;   // no flowers on bare rock or snow
    if (P.solid) { for (const [sx, sz, sr] of solids) if (Math.hypot(sx - x, sz - z) < sr + F.reach * 0.85 + 0.3) return false; }
    // Low halves the small things nothing collides with (Biome Kit's rule) — never a solid one
    if (low && !P.solid && (P.group === 'ground' || P.group === 'plants' || kind === 'pebble' || kind === 'river_stones') && r() < 0.5) return false;
    const rot = r() * Math.PI * 2, s = seat(ground, x, z, F.reach * 0.9, P.align);
    let stone = -1, mo = 0, sn = 0, rgb = hexRgb(tone || P.tone || '#ffffff');
    if (P.group === 'rocks' && P.material !== 'prop') {
      const L = rockLook(kind, set, (rot / 6.2832 * 7.31) % 1, {});
      let sid = L.stone;
      // the province's own rock, so the stones match the cliffs above them (a family's special stones stay: obsidian…)
      if (sid && !set.kindStone?.[kind] && PROV_STONE[prov?.rock]) {
        sid = PROV_STONE[prov.rock];
        const S = ROCKS.stones[sid];
        rgb = hexRgb(S.tones[Math.floor(r() * S.tones.length)]);
      } else rgb = hexRgb(L.tone);
      stone = sid ? STONE_IX[sid] ?? -1 : -1;
      mo = moss ?? L.moss; sn = Math.max(L.snow || 0, smooth(0.2, 0.7, snowW));
    }
    items.push(x, s.y, z, rot, F.scale, s.normal[0], s.normal[1], s.normal[2], KIND_IX[kind], lk, stone, mo, sn, rgb[0], rgb[1], rgb[2]);
    ireach.push(F.reach);
    const nc0 = cols.length;
    if (P.solid) {
      solids.push([x, z, F.reach * 0.85]);
      const c = Math.cos(rot), sn2 = Math.sin(rot), Fit = FIT[kind]?.[lk]?.[lod];   // the shape this tier draws
      if (!Fit) for (const [lx, lz, lr] of F.cols) cols.push(x + lx * c + lz * sn2, z - lx * sn2 + lz * c, lr, F.height);
      else fitCols(Fit, x, s.y, z, c, sn2, F.scale, P.align !== 'upright' ? s.normal : null, ground, cols);
    }
    for (let q = nc0; q < cols.length; q += 4) colItem.push(ireach.length - 1);
    if (fit) counts.fit++; else if (P.group === 'rocks') counts.rocks++; else counts.props++;
    return true;
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const SUB = 16, NS = DETAIL_TILE / SUB, ha = (SUB * SUB) / 10000;
  for (let sj = 0; sj < NS; sj++) for (let si = 0; si < NS; si++) {
    const cx = tx + (si + 0.5) * SUB, cz = tz + (sj + 0.5) * SUB, cy = ground(cx, cz), cst = steepAt(cx, cz);
    realm.surfaceAt(cx, cz, cy, cst, so);
    const biome = so.biome, prov = PROVINCES[so.prov] || {}, set = setOf(biome);
    // the biome's own lists, per hectare, in clusters (as the Biome Kit plans them)
    for (const e of [...rocksOf(biome), ...propsOf(biome)]) {
      const want = e.per * ha, n = Math.floor(want) + (r() < want - Math.floor(want) ? 1 : 0);
      if (!n) continue;
      const [c0, c1] = e.cluster || [1, 1], spread = e.spread ?? 2;
      let made = 0;
      while (made < n) {
        const gx = cx + (r() - 0.5) * SUB, gz = cz + (r() - 0.5) * SUB, k = Math.max(1, Math.round(lerp(c0, c1 + 0.999, r()) - 0.5));
        for (let q = 0; q < k && made < n; q++, made++) {
          const a = r() * 6.2832, d = q === 0 ? 0 : Math.sqrt(r()) * spread;
          const size = lerp(e.size[0], e.size[1], q === 0 ? 0.5 + r() * 0.5 : r() * 0.75);
          put(e.kind, gx + Math.cos(a) * d, gz + Math.sin(a) * d, size, { set, prov, tone: e.tone });
        }
      }
    }
    // FIT: the foot of a cliff — scree, fallen stones and the odd boulder where steep rock meets level ground
    for (let k = 0; k < 6; k++) {
      const x = cx + (r() - 0.5) * SUB, z = cz + (r() - 0.5) * SUB, st = steepAt(x, z);
      if (st > 0.28) continue;
      let up = 0;
      for (let a = 0; a < 8; a++) {
        const ax = Math.cos(a * 0.785), az = Math.sin(a * 0.785), px = x + ax * 7, pz = z + az * 7;
        if (steepAt(px, pz) > 0.55 && ground(px, pz) > ground(x, z) + 2) { up = 1; break; }
      }
      if (!up) continue;
      put('scree_patch', x, z, 2 + r() * 2.5, { set, prov, fit: true });
      for (let q = 0; q < 3; q++) put('stone', x + (r() - 0.5) * 5, z + (r() - 0.5) * 5, 0.3 + r() * 0.5, { set, prov, fit: true });
      if (r() < 0.35) put(set.shapes?.boulder || 'boulder', x + (r() - 0.5) * 4, z + (r() - 0.5) * 4, 1 + r() * 1.6, { set, prov, fit: true });
    }
    // FIT: boulders on mountain slopes (alpine and high lands)
    const highLand = prov.relief?.kind === 'alpine' || prov.tier >= 3 || /alpine|mountain|tundra/.test(biome);
    if (highLand && cst > 0.08 && cst < 0.45 && r() < 0.35) put(r() < 0.6 ? 'boulder' : 'cracked_boulder', cx + (r() - 0.5) * SUB, cz + (r() - 0.5) * SUB, 1.2 + r() * 1.8, { set, prov, fit: true });
    // FIT: river stones on wet banks and over braided gravel beds; stones down a dry wash
    for (let k = 0; k < 8; k++) {
      const x = cx + (r() - 0.5) * SUB, z = cz + (r() - 0.5) * SUB, nr = realm.water.near(x, z);
      if (!nr || nr.seg < 0) break;
      const braid = nr.valley === 1 && nr.d < nr.w * BRAID_WATER * 1.15;
      const bank = nr.wet && nr.d > nr.w - 2 && nr.d < nr.w + 7;
      const wash = !nr.wet && nr.d < nr.w + 5;
      if (!braid && !bank && !wash) continue;
      const bset = nr.wet ? { ...ROCKS.sets.riverbank, id: 'riverbank', moss: Math.min(set.moss || 0, ROCKS.sets.riverbank.moss), snow: set.snow || 0 } : set;
      const u = r();
      if (u < 0.4) put('river_stones', x, z, 1.4 + r() * 1.4, { set: bset, prov, fit: true });
      else if (u < 0.75) for (let q = 0; q < 3; q++) put('pebble', x + (r() - 0.5) * 2, z + (r() - 0.5) * 2, 0.15 + r() * 0.2, { set: bset, prov, fit: true });
      else if (u < 0.95) put('stone', x, z, 0.35 + r() * 0.45, { set: bset, prov, fit: true });
      else put(bset.shapes?.boulder || 'boulder', x, z, 1 + r() * 1.2, { set: bset, prov, fit: true });
    }
  }
  return { h, mask, items: Float32Array.from(items), cols: Float32Array.from(cols), cells: C, step, counts, ireach, colItem };
}
