// Biome Kit — RIVER STYLES (K8, 2026-12-04): how a river looks in a biome, as data (data/rivers.json) and a pure planner
// for its banks. Nothing here draws water: the colours and numbers are for whoever draws the surface (the Net Kit's
// rivers, a game's own water, the shared water kit K9). Pure: no three.js, no DOM — a server or a test can run it.
//
//   riverStyles()                       → [{ id, label, about }]
//   riverStyle(id) / riverStyleOf(biome) → the style row (+ id); riverStyleOf picks a biome's style (data/rivers.json biomes)
//   riverWater(style)                   → the surface numbers for a water drawer: { shallow, deep (sRGB hex), shallowRGB,
//                                          deepRGB (linear 0..1), murk, milk, foam, flow, ripple, scum }
//   planRiverBank({ style, biome, path, width, seed, groundAt, waterAt, avoid, sides })
//       → { style, water, bank, bed, shallows, items, shrubs, colliders, counts }
//         path = [[x, z], …] the river's middle line; width = metres (a number, or one per path point); waterAt(x, z) =
//         the water surface height there (default: groundAt at the middle line + 0.3). items are Biome Kit props
//         (buildProps draws them, rocks wear the biome's painted stone); shrubs are Tree Kit items (ferns: makeForest).
import { RIVERS, PROPS, LOOKS } from './data.js';
import { rngOf, hashStr, seat, propFootprint, rockSetOf, rockLook } from './plan.js';

const TAU = Math.PI * 2;
const rand = (r, a, b) => a + (b - a) * r();
const lerp = (a, b, t) => a + (b - a) * t;
const linear = h => { const n = parseInt(h.slice(1), 16); return [16, 8, 0].map(s => { const c = ((n >> s) & 255) / 255; return Math.round((c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)) * 10000) / 10000; }); };

export const riverStyles = () => Object.entries(RIVERS.styles).map(([id, s]) => ({ id, label: s.label, about: s.about }));
export function riverStyle(id) {
  const s = RIVERS.styles[id];
  if (!s) throw new Error(`biomekit: no river style "${id}" (riverStyles() lists them)`);
  return { id, ...s };
}
/** The style a biome's rivers wear (anything not listed: the default, a muddy lowland river). */
export const riverStyleOf = biome => riverStyle(RIVERS.biomes[biome] || RIVERS.default);
/** The water surface numbers of a style (or style id), for any water drawer. Colours as sRGB hex and as linear RGB. */
export function riverWater(style) {
  const s = typeof style === 'string' ? riverStyle(style) : style, w = s.water;
  return { ...w, shallowRGB: linear(w.shallow), deepRGB: linear(w.deep) };
}

/** The middle line as segments with their lengths, so a distance along the river gives a point and its side direction. */
function lineOf(path, width) {
  const seg = [], W = i => (Array.isArray(width) ? width[Math.min(i, width.length - 1)] : width);
  let L = 0;
  for (let i = 0; i < path.length - 1; i++) { const [x0, z0] = path[i], [x1, z1] = path[i + 1], l = Math.hypot(x1 - x0, z1 - z0); if (l < 1e-6) continue; seg.push({ i, x0, z0, dx: (x1 - x0) / l, dz: (z1 - z0) / l, l, at: L, w0: W(i), w1: W(i + 1) }); L += l; }
  const at = s => {
    let k = 0; while (k < seg.length - 1 && seg[k].at + seg[k].l < s) k++;
    const g = seg[k], t = Math.max(0, Math.min(1, (s - g.at) / g.l));
    return { x: g.x0 + g.dx * g.l * t, z: g.z0 + g.dz * g.l * t, nx: -g.dz, nz: g.dx, dir: Math.atan2(g.dz, g.dx), half: lerp(g.w0, g.w1, t) / 2 };
  };
  return { length: L, at };
}

/** Where across the river (metres from the middle line) each zone lies, for a river half `h` wide. */
function zoneRange(zone, h, style) {
  const sw = Math.min(style.shallows?.width ?? 1.5, h * 0.8), bw = style.bank?.width ?? 3;
  if (zone === 'water') return [Math.max(0.4, h - sw * 1.6), Math.max(0.5, h - 0.6)];   // slack water by the bank
  if (zone === 'shallows') return [Math.max(0.3, h - sw), Math.max(0.4, h - 0.25)];
  if (zone === 'edge') return [h - 0.6, h + 1.0];
  return [h + 0.9, h + bw];                                                              // bank
}

/**
 * Plan the decorations along a river's banks and shallows (both sides unless `sides` = [1] or [-1]). Same arguments →
 * the same plan. Rocks in the water stand on the river bed (groundAt there); lily pads float on waterAt.
 */
export function planRiverBank({ style = null, biome = null, path, width = 8, seed = 1, groundAt = () => 0, waterAt = null, avoid = null, sides = [-1, 1], density = 1 } = {}) {
  if (!Array.isArray(path) || path.length < 2) throw new Error('biomekit: planRiverBank needs a path of at least two [x, z] points');
  const S = style ? (typeof style === 'string' ? riverStyle(style) : style) : riverStyleOf(biome);
  const line = lineOf(path, width), r = rngOf((seed * 2654435761 ^ hashStr(S.id || 'river')) >>> 0);
  const mid = path.map(([x, z]) => groundAt(x, z));
  const surface = waterAt || ((x, z) => { let best = Infinity, y = 0; path.forEach(([px, pz], i) => { const d = Math.hypot(px - x, pz - z); if (d < best) { best = d; y = mid[i]; } }); return y + 0.3; });
  // the rocks wear the biome's painted stone (river stones: granite with damp moss when no biome is given)
  const set = biome ? rockSetOf(biome) : rockSetOf('riparian');
  const taken = [], items = [], shrubs = [], colliders = [];
  const hits = (x, z, rr) => taken.some(([cx, cz, cr]) => Math.hypot(cx - x, cz - z) < cr + rr);
  for (const e of S.decor || []) {
    const P = e.kind ? PROPS.kinds[e.kind] : null;
    if (e.kind && !P) continue;
    const n = Math.max(0, Math.round(e.per * line.length / 100 * density));
    for (const side of sides) {
      let made = 0, guard = 0;
      while (made < n && guard++ < n * 4 + 8) {
        const s0 = r() * line.length, k = Math.max(1, Math.round(rand(r, (e.cluster || [1, 1])[0], (e.cluster || [1, 1])[1] + 0.999) - 0.5));
        for (let i = 0; i < k && made < n; i++) {
          made++;
          const s = Math.max(0, Math.min(line.length, s0 + (i ? (r() - 0.5) * 2 * (e.spread ?? 2) : 0))), p = line.at(s);
          const [d0, d1] = zoneRange(e.zone, p.half, S), d = rand(r, d0, d1);
          const x = p.x + p.nx * side * d, z = p.z + p.nz * side * d;
          if (avoid && avoid(x, z)) continue;
          const size = lerp(e.size[0], e.size[1], r()), rot = r() * TAU;
          if (e.tree) {
            if (hits(x, z, 0.3)) continue;
            shrubs.push({ id: e.tree, x, z, rot, h: size, state: 'mature', y: seat(groundAt, x, z, 0.5).y, zone: e.zone, side });
            continue;
          }
          const look = Math.floor(r() * LOOKS), F = propFootprint(e.kind, look, size);
          if (P.solid ? hits(x, z, F.reach * 0.85) : hits(x, z, Math.min(F.reach, 0.6) * 0.5)) continue;
          let y, normal = [0, 1, 0];
          if (e.zone === 'water' || P.water) y = surface(x, z) + 0.005;              // floats on the water
          else { const st = seat(groundAt, x, z, F.reach * 0.9, P.align); y = st.y; normal = st.normal; }
          const it = { kind: e.kind, x, y, z, rot, size, scale: F.scale, look, normal, tone: e.tone || P.tone, b: biome || null, solid: !!P.solid, zone: e.zone, side };
          if (P.group === 'rocks' && P.material !== 'prop') Object.assign(it, rockLook(e.kind, set, (rot / TAU * 7.31) % 1, { moss: e.moss }));
          items.push(it);
          if (P.solid) {
            taken.push([x, z, F.reach * 0.85]);
            const c = Math.cos(rot), sn = Math.sin(rot);
            for (const [lx, lz, lr] of F.cols) colliders.push({ x: x + lx * c + lz * sn, z: z - lx * sn + lz * c, r: lr, h: F.height, kind: e.kind, of: e.kind });
          } else if (P.group === 'rocks') taken.push([x, z, F.reach * 0.4]);
        }
      }
    }
  }
  const counts = {}; for (const it of items) counts[it.kind] = (counts[it.kind] || 0) + 1; for (const t of shrubs) counts[t.id] = (counts[t.id] || 0) + 1;
  return { style: S.id, label: S.label, water: riverWater(S), bank: S.bank, bed: S.bed, shallows: S.shallows, length: line.length, items, shrubs, colliders, counts };
}

/**
 * A river cut into any ground, for previews and small maps (a world generator carves its own — the Net Kit's
 * carveRivers). → { groundAt, waterAt, near(x, z) → { d, s, half, surf } }. The surface follows the ground along the
 * middle line, smoothed and never rising downstream (the path's first point is upstream), `drop` metres below it; the
 * bed dips `depth` in the middle, the banks rise gently over `bank` metres and blend back into the land over `blend`.
 */
export function carveRiver(groundAt, path, { width = 8, depth = 1.2, bank = 3, blend = 12, drop = 0.8 } = {}) {
  const line = lineOf(path, width), n = Math.max(2, Math.ceil(line.length / 2));
  const surf = []; for (let i = 0; i <= n; i++) { const p = line.at(i / n * line.length); surf.push(groundAt(p.x, p.z)); }
  const raw = surf.map((_, i) => { let s = 0, c = 0; for (let k = -4; k <= 4; k++) { const j = Math.max(0, Math.min(n, i + k)); s += surf[j]; c++; } return s / c - drop; });
  const sm = raw.slice(); for (let i = 1; i <= n; i++) sm[i] = Math.min(sm[i], sm[i - 1]);
  // where the water has to cut down through a rise, the valley widens with the cut (a valley, never a slot)
  const cutK = raw.map((v, i) => Math.max(0, v - sm[i]));
  const at = (arr, s) => { const u = Math.max(0, Math.min(n, s / line.length * n)), i = Math.min(n - 1, Math.floor(u)); return lerp(arr[i], arr[i + 1], u - i); };
  const surfAt = s => at(sm, s);
  const segs = []; for (let i = 0; i < path.length - 1; i++) segs.push([path[i], path[i + 1]]);
  let acc = 0; const at0 = segs.map(([a, b]) => { const v = acc; acc += Math.hypot(b[0] - a[0], b[1] - a[1]); return v; });
  const W = i => (Array.isArray(width) ? width[Math.min(i, width.length - 1)] : width);
  const near = (x, z) => {
    let best = Infinity, s = 0, half = W(0) / 2;
    segs.forEach(([a, b], i) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
      const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (d < best) { best = d; s = at0[i] + Math.sqrt(L2) * t; half = lerp(W(i), W(i + 1), t) / 2; }
    });
    return { d: best, s, half, surf: surfAt(s) };
  };
  const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const carved = (x, z) => {
    const g = groundAt(x, z), N = near(x, z), { d, half, surf: w } = N, bl = Math.max(blend, at(cutK, N.s) * 7);
    if (d > half + bank + bl) return g;
    const t = d / half;
    const bed = w - 0.12 - depth * Math.max(0, 1 - t * t);
    const bankY = lerp(w - 0.12, w + 0.4, smooth(half, half + bank, d));
    const inner = d <= half ? bed : bankY;
    const k = smooth(half + bank, half + bank + bl, d);
    return d <= half + bank ? inner : lerp(bankY, lerp(Math.max(g, w + 0.4), g, k), k);
  };
  return { groundAt: carved, waterAt: (x, z) => near(x, z).surf, near, length: line.length };
}
