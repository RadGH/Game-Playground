// Planet Kit — which ground patches to draw this frame (pure: no three.js; the tests run it in node).
//
//   const lod = createLod(gen.R, { K, maxLevel, occluder, hMin, hMax });
//   lod.setRange(key, minH, maxH)                 // a built patch's true height range (sharper distances below)
//   rangeHint(f, level, i, j) → [minH, maxH]      // optional: a quick estimate for patches not built yet (the tests)
//   const { draw, want } = lod.select(cam, { ready })
//     cam   [x, y, z] metres from the body's centre (full precision)
//     ready(key) → true when that patch is built and on the GPU
//     draw  [{ f, level, i, j, key, coarse, fine }] — the patches to draw; `coarse` / `fine` are 4-bit masks of the sides
//           whose neighbour is a coarser / finer patch (bit 1 = u-min, 2 = u-max, 4 = v-min, 8 = v-max)
//     want  [{ f, level, i, j, key, pri, dist }] — patches to build, most urgent first (dist: metres to the parent)
//     keep  [key] — built children waiting for their brothers before their parent can split (do not evict)
//
// The rule (CDLOD-style): a patch of size s splits when the camera is closer than K·s to it. Its children then morph
// towards it over the far part of their own range (morphRange), reaching it exactly at the distance where the parent
// would take over — so a split or a merge never changes the picture. A patch splits only when all four children are
// built; until then the parent keeps drawing (no holes, ever). Patches entirely behind the horizon are left out.
import { FACES, faceDir, cubePoint, cubeToFace, nodeRect, nodeSize, nodeKey, parseKey } from './sphere.js';

/** A patch as one number (fast map keys): level, face, row, column. Exact up to level 20. */
const nk = (f, level, i, j) => ((level * 6 + f) * 1048576 + j) * 1048576 + i;

export const MORPH_START = 0.7;               // a patch starts morphing to its parent at 70% of its range

/** How early a level splits (× its size). Coarse levels split earlier, so the planet seen from orbit is not a
 *  six-patch ball (the colours and coasts stay sharp); from level 5 on it is the tier's K. */
export const splitK = (K, level) => K * (1 + Math.max(0, 5 - level) * 0.35);

/** The distance band over which a level-L patch morphs into its parent: [start, end] in metres. The end is exactly
 *  where the parent stops being split (the parent's split distance), so a split or merge happens at morph 1. */
export function morphRange(R, K, level) {
  if (level === 0) return [1e15, 2e15];
  const end = splitK(K, level - 1) * nodeSize(R, level - 1);
  return [end * MORPH_START, end];
}

/** The morph amount (0 = this patch, 1 = its parent) at distance d — the same formula as the shader. */
export function morphAt(d, R, K, level) {
  const [a, b] = morphRange(R, K, level);
  const t = (d - a) / (b - a);
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

export function createLod(R, { K = 3, maxLevel = 16, occluder = R, hMin = 0, hMax = 7000, rangeHint = null } = {}) {
  const ranges = new Map();
  const samples = new Map();                  // key → Float64Array of unit directions (3×3 or 5×5)
  function dirsOf(f, level, i, j) {
    const key = nk(f, level, i, j);
    let s = samples.get(key);
    if (s) return s;
    const n = 5;
    const { u0, v0, s: sz } = nodeRect(level, i, j);
    s = new Float64Array(n * n * 3);
    const d = [0, 0, 0];
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      faceDir(f, u0 + (a / (n - 1)) * sz, v0 + (b / (n - 1)) * sz, d);
      const k = (b * n + a) * 3; s[k] = d[0]; s[k + 1] = d[1]; s[k + 2] = d[2];
    }
    if (samples.size > 60000) samples.clear();
    samples.set(key, s);
    return s;
  }
  function rangeOf(f, level, i, j) {
    const key = nk(f, level, i, j);
    const r = ranges.get(key);
    if (r) return r;
    if (rangeHint) { const h = rangeHint(f, level, i, j); ranges.set(key, h); return h; }
    if (level === 0) return [hMin, hMax];
    const p = rangeOf(f, level - 1, i >> 1, j >> 1);
    const m = 0.5 * nodeSize(R, level - 1) / 32 + 5;          // detail the parent could not show
    return [p[0] - m, p[1] + m];
  }

  /** The point of a patch nearest the camera's direction: the camera's direction pushed onto the patch's face and
   *  held inside the patch (a big patch's 5 × 5 samples can all be far from the camera standing in its middle). */
  const near3 = [0, 0, 0];
  function nearestDir(cam, f, level, i, j) {
    const F = FACES[f], cl = Math.hypot(cam[0], cam[1], cam[2]);
    const dn = (cam[0] * F.n[0] + cam[1] * F.n[1] + cam[2] * F.n[2]) / cl;
    const { u0, v0, s } = nodeRect(level, i, j);
    let u, v;
    if (dn > 1e-3) { u = (cam[0] * F.a[0] + cam[1] * F.a[1] + cam[2] * F.a[2]) / cl / dn; v = (cam[0] * F.b[0] + cam[1] * F.b[1] + cam[2] * F.b[2]) / cl / dn; }
    else { u = u0 + s / 2; v = v0 + s / 2; }
    return faceDir(f, Math.min(u0 + s, Math.max(u0, u)), Math.min(v0 + s, Math.max(v0, v)), near3);
  }
  /** Lower bound of the distance from the camera to a patch (never more than the truth: splits happen early, not late). */
  // (M6) the 5 × 5 samples and the nearest point are read in place (no new arrays per patch: select() runs every few
  // frames while walking, over ~1,000 patches)
  function minDist(cam, f, level, i, j) {
    const dirs = dirsOf(f, level, i, j), nd = nearestDir(cam, f, level, i, j);
    const [h0, h1] = rangeOf(f, level, i, j);
    const cr = Math.hypot(cam[0], cam[1], cam[2]);
    const r = Math.min(R + h1, Math.max(R + h0, cr));
    let best = Infinity;
    for (let k = 0; k <= dirs.length; k += 3) {
      const D = k < dirs.length ? dirs : nd, o = k < dirs.length ? k : 0;
      const dx = cam[0] - D[o] * r, dy = cam[1] - D[o + 1] * r, dz = cam[2] - D[o + 2] * r;
      const dd = dx * dx + dy * dy + dz * dz; if (dd < best) best = dd;
    }
    const n = Math.round(Math.sqrt(dirs.length / 3));
    const gap = nodeSize(R, level) / (n - 1) * 0.75;               // half a sample cell's diagonal, rounded up
    return Math.max(0, Math.sqrt(best) - gap);
  }

  /** True when every sample of the patch (at its highest) is hidden behind the occluding sphere. */
  function behindHorizon(cam, f, level, i, j) {
    const dirs = dirsOf(f, level, i, j), nd = nearestDir(cam, f, level, i, j);
    const top = R + rangeOf(f, level, i, j)[1] + 2;
    const cc = cam[0] * cam[0] + cam[1] * cam[1] + cam[2] * cam[2];
    const o2 = occluder * occluder;
    if (cc <= o2) return false;
    for (let k = 0; k <= dirs.length; k += 3) {
      const D = k < dirs.length ? dirs : nd, o = k < dirs.length ? k : 0;
      const px = D[o] * top, py = D[o + 1] * top, pz = D[o + 2] * top;
      // segment cam → p against the sphere: hidden if it dips inside
      const vx = px - cam[0], vy = py - cam[1], vz = pz - cam[2];
      const vv = vx * vx + vy * vy + vz * vz;
      const t = -(cam[0] * vx + cam[1] * vy + cam[2] * vz) / vv;          // closest approach to the centre
      if (t <= 0 || t >= 1) return false;                                   // closest point is an end: visible
      const qx = cam[0] + vx * t, qy = cam[1] + vy * t, qz = cam[2] + vz * t;
      if (qx * qx + qy * qy + qz * qz >= o2) return false;
    }
    return true;
  }

  function select(cam, { ready = () => true, prefetch = 1.25 } = {}) {
    const drawn = new Map(), split = new Set(), want = new Map(), keep = [];
    const ask = (f, level, i, j, pri, dist = 0) => {
      const key = nodeKey(f, level, i, j);
      if (ready(key)) return;
      const w = want.get(key);
      if (!w || w.pri > pri) want.set(key, { f, level, i, j, key, pri, dist });
    };
    function visit(f, level, i, j) {
      if (behindHorizon(cam, f, level, i, j)) return;
      const d = minDist(cam, f, level, i, j);
      const s = nodeSize(R, level);
      const ks = splitK(K, level) * s;
      const wantSplit = level < maxLevel && d < ks;
      if (level < maxLevel && d < ks * prefetch) {
        // build children ahead of need (urgent when the split is due now)
        for (let c = 0; c < 4; c++) ask(f, level + 1, i * 2 + (c & 1), j * 2 + (c >> 1), (wantSplit ? 0 : 100) + level + d / ks, d);
      }
      if (wantSplit) {
        let all = true;
        for (let c = 0; c < 4; c++) if (!ready(nodeKey(f, level + 1, i * 2 + (c & 1), j * 2 + (c >> 1)))) { all = false; break; }
        if (all) {
          split.add(nk(f, level, i, j));
          for (let c = 0; c < 4; c++) visit(f, level + 1, i * 2 + (c & 1), j * 2 + (c >> 1));
          return;
        }
        // the children already built wait for their brothers: keep them (never evicted while needed)
        for (let c = 0; c < 4; c++) { const k = nodeKey(f, level + 1, i * 2 + (c & 1), j * 2 + (c >> 1)); if (ready(k)) keep.push(k); }
      }
      drawn.set(nk(f, level, i, j), { f, level, i, j, key: nodeKey(f, level, i, j), coarse: 0, fine: 0, dist: d });
    }
    for (let f = 0; f < 6; f++) {
      if (!ready(nodeKey(f, 0, 0, 0))) { ask(f, 0, 0, 0, -1); continue; }
      visit(f, 0, 0, 0);
    }
    // neighbours: probe just outside each side at ¼ and ¾ along it; find the drawn patch there
    const c3 = [0, 0, 0];
    // neighbours are within one level (the split rule keeps them so), so only three levels need looking at
    function leafAt(fu, around) {
      for (let level = Math.max(0, around - 1); level <= Math.min(maxLevel, around + 1); level++) {
        const n = 2 ** level;
        const i = Math.min(n - 1, Math.floor((fu.u + 1) * 0.5 * n)), j = Math.min(n - 1, Math.floor((fu.v + 1) * 0.5 * n));
        const hit = drawn.get(nk(fu.f, level, i, j)); if (hit) return hit;
      }
      return null;
    }
    for (const n of drawn.values()) {
      const { u0, v0, s } = nodeRect(n.level, n.i, n.j);
      const eps = s * 1e-3;
      for (let side = 0; side < 4; side++) {
        for (const t of [0.25, 0.75]) {
          const u = side === 0 ? u0 - eps : side === 1 ? u0 + s + eps : u0 + t * s;
          const v = side === 2 ? v0 - eps : side === 3 ? v0 + s + eps : v0 + t * s;
          cubePoint(n.f, u, v, c3);
          const nb = leafAt(cubeToFace(c3), n.level);
          if (!nb) continue;
          if (nb.level < n.level) n.coarse |= 1 << side;
          else if (nb.level > n.level) n.fine |= 1 << side;
        }
      }
      n.fine &= ~n.coarse;
    }
    return { draw: [...drawn.values()], want: [...want.values()].sort((a, b) => a.pri - b.pri), keep };
  }

  return {
    select, minDist: (cam, f, level, i, j) => minDist(cam, f, level, i, j),
    setRange: (key, a, b) => { const p = parseKey(key); ranges.set(nk(p.f, p.level, p.i, p.j), [a, b]); },
    forget: key => { const p = parseKey(key); ranges.delete(nk(p.f, p.level, p.i, p.j)); }, K, maxLevel, R,
  };
}
