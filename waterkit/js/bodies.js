// Water Kit — BODIES of water and the questions a game asks about them. Pure: no three.js, no DOM, so the server that
// moves swimmers and the browser that draws the water use the very same numbers (lessons rule 22). The drawing
// (draw.js) builds its meshes from these bodies and moves its waves with waveHG below — the same sum of three waves.
//
//   const W = createWaterWorld({ groundAt, swimDepth: 1.1, wadeDepth: 0.35 })
//   W.add({ kind: 'lake' | 'pond', style, level, shape: [[x, z], …] | { x, z, r, wobble, seed }, margin })
//   W.add({ kind: 'river', style, path: [[x, z], …] (first point upstream), width: n | [n per point],
//           surface: n | [n per point] | (x, z) => y, obstacles: [{ x, z, r }], fords: [{ x, z, r }], smooth: 2 })
//           smooth = rounds of corner-cutting on the path (bends come out round; widths and heights follow along)
//   W.add({ kind: 'sea', style, level, bounds: [minX, minZ, maxX, maxZ], dir })     dir = the way the waves travel (radians)
//   W.add({ kind: 'puddle', style, x, z, r, depth })                                (a few cm of water on the ground)
//   W.waterAt(x, z, t)    → { body, kind, style, surface, rest, depth, shore, flow: [fx, fz], speed } | null (dry)
//   W.surfaceAt(x, z, t)  → the water surface height there (waves included at time t) or null
//   W.inWater(x, y, z, t) → { wet, depth, under, wade, swim, surface, flow, ice, onIce }   under = how far y is below the surface;
//                           frozen water (style ice >= 0.5): never wet / wade / swim, onIce = standing on it
//   W.setWaves(mode, which?) mode 'style' (each style's own swell) | 'calm' (none, faint ripples) | 'ripples' (no swell)
//                         | 'rolling' (a swell on lakes, ponds and seas too); which = a kind, a body id or none (all)
//   W.bodies              every body (each has .id, .kind, .style (a look), .bbox, .at(x, z) for the mesher)
//   waveHG(x, z, t, look, dir) → [h, dh/dx, dh/dz]   the waves (metres; 0 when the style has none)
import { waterStyle } from './styles.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- waves: three crossing swells (GLSL twin in draw.js)
export const WAVE_PARTS = Object.freeze([[0, 1, 0.55], [0.6, 0.61, 0.3], [-0.9, 0.37, 0.15]]);   // [angle off, length ×, height ×]
/** Height and slope of the waves at (x, z) at time t, for a look with `waves` (m) and `wavelength` (m). */
export function waveHG(x, z, t, look, dir = 0.6) {
  const A = look.waves || 0;
  if (A <= 0) return [0, 0, 0];
  let h = 0, gx = 0, gz = 0;
  WAVE_PARTS.forEach(([off, ls, as], i) => {
    const dx = Math.cos(dir + off), dz = Math.sin(dir + off), k = TAU / (look.wavelength * ls), w = Math.sqrt(9.81 * k) * 0.6;
    const ph = k * (dx * x + dz * z) - w * t + i * 1.7, c = Math.cos(ph) * k * as;   // (same order of sums as the GLSL)
    h += as * Math.sin(ph); gx += c * dx; gz += c * dz;
  });
  return [h * A, gx * A, gz * A];
}
/** Waves fade out in the last 1.5 m of depth, so the shore line stays where the ground says. */
export const waveDamp = rest => smooth(0, 1.5, rest);

// ---------------------------------------------------------------- shapes
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
/** A round body with a natural wobbly edge: 48 points. */
export function wobblyRing({ x, z, r, wobble = 0.18, seed = 1, points = 48 }) {
  const R = rng(seed * 7919 + 13), p1 = R() * TAU, p2 = R() * TAU, p3 = R() * TAU, out = [];
  for (let i = 0; i < points; i++) {
    const a = i / points * TAU, k = 1 + wobble * (0.55 * Math.sin(2 * a + p1) + 0.3 * Math.sin(3 * a + p2) + 0.15 * Math.sin(5 * a + p3));
    out.push([x + Math.cos(a) * r * k, z + Math.sin(a) * r * k]);
  }
  return out;
}
/** Signed distance to a closed polygon: > 0 inside. */
export function polyDistance(poly, x, z) {
  let inside = false, best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    const dx = xi - xj, dz = zi - zj, L2 = dx * dx + dz * dz || 1, t = clamp(((x - xj) * dx + (z - zj) * dz) / L2, 0, 1);
    best = Math.min(best, Math.hypot(x - xj - dx * t, z - zj - dz * t));
  }
  return inside ? best : -best;
}
const bboxOf = (pts, pad) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of pts) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a - pad, b - pad, c + pad, d + pad]; };

// ---------------------------------------------------------------- one body each
function lakeBody(o, groundAt) {
  const poly = Array.isArray(o.shape) ? o.shape : wobblyRing(o.shape);
  const margin = o.margin ?? 2.5, level = o.level;
  if (!Number.isFinite(level)) throw new Error(`waterkit: a ${o.kind} needs a level (its surface height)`);
  return {
    poly, margin, level, bbox: bboxOf(poly, margin),
    at(x, z) { const sd = polyDistance(poly, x, z); if (sd < -margin) return null; return { rest: level, shore: sd, fx: 0, fz: 0, speed: 0 }; },
  };
}
/** Corner-cutting (Chaikin): each round replaces every corner by two points a quarter in; ends stay put. Each point
 *  keeps `f` = its place along the ORIGINAL path in points (so widths and heights given per point follow it). */
export function roundPath(path, rounds = 2) {
  let pts = path.map(([x, z], i) => [x, z, i]);
  for (let r = 0; r < rounds; r++) {
    if (pts.length < 3) break;
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i], B = pts[i + 1];
      const q = [A[0] * 0.75 + B[0] * 0.25, A[1] * 0.75 + B[1] * 0.25, A[2] * 0.75 + B[2] * 0.25], rr = [A[0] * 0.25 + B[0] * 0.75, A[1] * 0.25 + B[1] * 0.75, A[2] * 0.25 + B[2] * 0.75];
      if (i > 0) out.push(q);
      if (i < pts.length - 2) out.push(rr);
    }
    out.push(pts.at(-1));
    pts = out;
  }
  return pts;
}
function riverBody(o) {
  const raw = o.path;
  if (!Array.isArray(raw) || raw.length < 2) throw new Error('waterkit: a river needs a path of at least two [x, z] points');
  const pts = roundPath(raw, o.smooth ?? 2);
  // a number given per original point, read at a place f along the original path (between points: in between)
  const along = (v, f, dflt) => { if (!Array.isArray(v)) return v ?? dflt; const i = Math.min(v.length - 1, Math.floor(f)), j = Math.min(v.length - 1, i + 1); return lerp(v[i], v[j], f - Math.floor(f)); };
  const segs = []; let L = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0, f0] = pts[i], [x1, z1, f1] = pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0);
    if (l < 1e-6) continue;
    segs.push({ i, x0, z0, dx: (x1 - x0) / l, dz: (z1 - z0) / l, l, at: L, f0, f1 }); L += l;
  }
  const margin = o.margin ?? 1.2, maxW = Math.max(...raw.map((_, i) => along(o.width, i, 8)));
  const surfFn = typeof o.surface === 'function' ? o.surface : null;
  // the place along the river is a soft blend of the nearest segments' (on the inside of a bend two segments are
  // nearly as near, and taking only the nearest would put a crease in the surface there)
  // the segments by cell (Realm Kit 12-10: a ribbon's rows each asked every segment of the river — 1.9 km of river
  // was a 300 ms build). Every segment within C of a point is in the 3 × 3 cells round it, so when the nearest one is
  // closer than C − 3 (every candidate the blend uses lies within best + 3) the answer is the full scan's, exactly;
  // farther away (the mirror asking from across the map) it falls back to the full scan.
  const C = Math.max(24, maxW / 2 + margin + 8), cells = new Map(), key = (i, j) => (i + 32768) * 65536 + (j + 32768);
  segs.forEach((s, k) => {
    const xa = Math.min(s.x0, s.x0 + s.dx * s.l), xb = Math.max(s.x0, s.x0 + s.dx * s.l), za = Math.min(s.z0, s.z0 + s.dz * s.l), zb = Math.max(s.z0, s.z0 + s.dz * s.l);
    for (let j = Math.floor(za / C); j <= Math.floor(zb / C); j++) for (let i = Math.floor(xa / C); i <= Math.floor(xb / C); i++) { const c = key(i, j); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(k); }
  });
  const seen = new Int32Array(segs.length).fill(-1); let stamp = 0;
  const local = (x, z) => {
    const i0 = Math.floor(x / C), j0 = Math.floor(z / C), out = []; stamp++;
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { const L2 = cells.get(key(i, j)); if (L2) for (const k of L2) if (seen[k] !== stamp) { seen[k] = stamp; out.push(k); } }
    return out.sort((a, b) => a - b).map(k => segs[k]);           // in path order, as the full scan meets them
  };
  const near = (x, z) => {
    const r = nearIn(local(x, z), x, z);
    return r && r.d <= C - 3 ? r : nearIn(segs, x, z);
  };
  const nearIn = (list, x, z) => {
    if (!list.length) return null;
    let best = Infinity, g = list[0], t = 0;
    const cand = [];
    for (const s of list) {
      const u = clamp((x - s.x0) * s.dx + (z - s.z0) * s.dz, 0, s.l), d = Math.hypot(x - s.x0 - s.dx * u, z - s.z0 - s.dz * u);
      if (u > 1e-6 && u < s.l - 1e-6) cand.push([d, lerp(s.f0, s.f1, u / s.l)]);   // only segments the point lies beside
      if (d < best) { best = d; g = s; t = u / s.l; }
    }
    let sw = 0, sf = 0;
    const f0 = lerp(g.f0, g.f1, t);
    if (t <= 1e-6 || t >= 1 - 1e-6) cand.push([best, f0]);
    for (const [d, f] of cand) { if (d > best + 3 || Math.abs(f - f0) > 3) continue; const w = Math.exp(-(d - best) / 0.6); sw += w; sf += w * f; }
    const f = sw > 0 ? sf / sw : f0;
    return { d: best, g, t, f, half: along(o.width, f, 8) / 2, s: g.at + g.l * t };
  };
  return {
    path: pts.map(([x, z]) => [x, z]), segs, length: L, margin, obstacles: o.obstacles || [], fords: o.fords || [], near,
    halfAt: f => along(o.width, f, 8) / 2,
    bbox: bboxOf(raw, maxW / 2 + margin + 1),
    at(x, z) {
      const N = near(x, z);
      if (N.d > N.half + margin) return null;
      const rest = surfFn ? surfFn(x, z) : along(o.surface, N.f, 0);
      // faster in the middle, slow at the banks; downstream = along the path
      const across = clamp(N.d / Math.max(0.5, N.half), 0, 1), speed = Math.max(0, this.style.flow * (1 - 0.6 * across * across));
      return { rest, shore: N.half - N.d, fx: N.g.dx * speed, fz: N.g.dz * speed, speed, s: N.s };
    },
  };
}
function seaBody(o) {
  const b = o.bounds;
  if (!Array.isArray(b) || b.length !== 4) throw new Error('waterkit: a sea needs bounds [minX, minZ, maxX, maxZ]');
  return { level: o.level, bbox: b.slice(), dir: o.dir ?? 0.6, at(x, z) { if (x < b[0] || z < b[1] || x > b[2] || z > b[3]) return null; return { rest: o.level, shore: null, fx: 0, fz: 0, speed: 0 }; } };
}
function puddleBody(o, groundAt) {
  const poly = wobblyRing({ x: o.x, z: o.z, r: o.r, wobble: o.wobble ?? 0.3, seed: o.seed ?? Math.round(o.x * 31 + o.z * 17) });
  // the surface: just over the lowest ground inside the inner half, so it fills the dip and fades on the rise
  let lo = Infinity; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, rr = i ? o.r * 0.45 : 0; lo = Math.min(lo, groundAt(o.x + Math.cos(a) * rr, o.z + Math.sin(a) * rr)); }
  const level = lo + (o.depth ?? 0.05);
  return { poly, margin: 0.3, level, bbox: bboxOf(poly, 0.4), at(x, z) { const sd = polyDistance(poly, x, z); if (sd < -0.3) return null; return { rest: level, shore: sd, fx: 0, fz: 0, speed: 0 }; } };
}

export const WAVE_MODES = Object.freeze(['style', 'calm', 'ripples', 'rolling']);
/** The least swell a body rolls with in 'rolling' mode (rivers never get one: they flow). */
const ROLLING = { lake: 0.09, pond: 0.035, sea: 0.32, river: 0, puddle: 0 };
function setWave(b, mode) {
  const s = b.style;
  b.waveMode = mode;
  const iced = (s.ice || 0) >= 0.5;               // frozen water never rolls (S7 ice)
  b.wave = { waves: iced || mode === 'calm' || mode === 'ripples' ? 0 : mode === 'rolling' ? Math.max(s.waves, ROLLING[b.kind] || 0) : s.waves, wavelength: mode === 'rolling' && !s.waves ? (b.kind === 'pond' ? 3 : b.kind === 'sea' ? 16 : 7) : s.wavelength };
  b.ripple = mode === 'calm' ? 0.25 : 1;
}

/** All the water in a place, and the questions a game asks about it. See the header. */
export function createWaterWorld({ groundAt = () => 0, swimDepth = 1.1, wadeDepth = 0.35 } = {}) {
  const bodies = [];
  let n = 0;
  const W = {
    bodies, groundAt, swimDepth, wadeDepth,
    add(o) {
      const kind = o.kind;
      const make = { lake: lakeBody, pond: lakeBody, river: riverBody, sea: seaBody, puddle: puddleBody }[kind];
      if (!make) throw new Error(`waterkit: no kind of water "${kind}"`);
      const style = waterStyle(o.style);
      const b = make(o, groundAt);
      Object.assign(b, { id: o.id || `${kind}${++n}`, kind, style, dir: o.dir ?? b.dir ?? 0.6, flowOn: 1 });
      b.wave = { waves: style.waves, wavelength: style.wavelength };      // the swell this body moves with (setWaves)
      if (W.waveMode !== 'style') setWave(b, W.waveMode);
      bodies.push(b);
      return b;
    },
    waveMode: 'style',
    setWaves(mode, which = null) {
      if (!WAVE_MODES.includes(mode)) throw new Error(`waterkit: no wave mode "${mode}" (${WAVE_MODES.join(', ')})`);
      if (!which) W.waveMode = mode;
      for (const b of bodies) if (!which || b.kind === which || b.id === which) setWave(b, mode);
    },
    remove(b) { const i = bodies.indexOf(b); if (i >= 0) bodies.splice(i, 1); },
    /** The water at (x, z): the topmost body with water over the ground there, waves at time t. null = dry. */
    waterAt(x, z, t = 0) {
      let best = null;
      const g = groundAt(x, z);
      for (const b of bodies) {
        const [a0, b0, a1, b1] = b.bbox;
        if (x < a0 || z < b0 || x > a1 || z > b1) continue;
        const p = b.at(x, z);
        if (!p) continue;
        const rest = p.rest, depthRest = rest - g;
        if (depthRest <= 0) continue;
        const surface = rest + waveHG(x, z, t, b.wave, b.dir)[0] * waveDamp(depthRest);
        if (best && best.surface >= surface) continue;
        const fl = b.flowOn ?? 1;
        best = { body: b, id: b.id, kind: b.kind, style: b.style.id, surface, rest, depth: surface - g, shore: p.shore ?? depthRest * 6, flow: [p.fx * fl, p.fz * fl], speed: p.speed * fl };
      }
      return best;
    },
    surfaceAt(x, z, t = 0) { return W.waterAt(x, z, t)?.surface ?? null; },
    /** Is a point (feet, a thrown rock, a boat's keel) in the water, and how: wading (shallow) or swimming (deep). */
    inWater(x, y, z, t = 0) {
      const w = W.waterAt(x, z, t);
      if (!w) return { wet: false, depth: 0, under: 0, wade: false, swim: false, surface: null, flow: [0, 0] };
      const under = w.surface - y;
      // S7 ice: frozen water (style.ice >= 0.5) is a floor — you stand on it, never wade or swim; thin ice (below 0.5)
      // is water with a skin of ice and acts as water. ice = 0..1 as styled (a game can let thin ice break).
      const ice = w.body.style.ice || 0;
      if (ice >= 0.5) return { wet: false, depth: w.depth, under, wade: false, swim: false, surface: w.surface, flow: [0, 0], kind: w.kind, ice, onIce: under >= -0.05 && under < 0.6 };
      return { wet: under > 0, depth: w.depth, under, wade: under > 0 && w.depth > 0.05 && w.depth < swimDepth, swim: w.depth >= swimDepth && under > 0, surface: w.surface, flow: w.flow, kind: w.kind, ice };
    },
  };
  return W;
}

// ---------------------------------------------------------------- a game's own water grid (Oathwild's terrain shape)
/**
 * The per-point numbers the water shader wants, for a game that already keeps its water as a height grid
 * ({ nx, nz, cell, minX, minZ, water: Float32Array (NaN = dry) }): how far each wet point is from dry land (shore,
 * metres, capped at `reach` cells) and which way and how fast its surface runs (downhill: a river falls, a pool is
 * flat). → { at(x, z) → { shore, fx, fz, speed } }   Pure; one pass over the grid.
 */
export function gridWater(grid, { flow = 1.2, slopeFull = 0.012, reach = 8 } = {}) {
  const { nx, nz, cell, minX, minZ, water } = grid, N = nx * nz;
  const dist = new Float32Array(N).fill(reach);
  // distance (in cells) to the nearest dry point: a breadth-first spread from every dry point next to water
  const q = new Int32Array(N); let qh = 0, qt = 0;
  for (let j = 0; j < N; j++) if (Number.isNaN(water[j])) { dist[j] = 0; q[qt++] = j; }
  while (qh < qt) {
    const j = q[qh++], i = j % nx, k = (j - i) / nx, d = dist[j] + 1;
    if (d >= reach) continue;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, kk = k + dk; if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
      const m = kk * nx + ii; if (dist[m] > d) { dist[m] = d; q[qt++] = m; }
    }
  }
  const wv = (i, k) => { i = clamp(i, 0, nx - 1); k = clamp(k, 0, nz - 1); return water[k * nx + i]; };
  return {
    at(x, z) {
      const i = Math.round((x - minX) / cell), k = Math.round((z - minZ) / cell);
      if (i < 0 || k < 0 || i >= nx || k >= nz) return { shore: 0, fx: 0, fz: 0, speed: 0 };
      const c = wv(i, k), sh = dist[k * nx + i] * cell;
      if (Number.isNaN(c)) return { shore: -cell * 0.5, fx: 0, fz: 0, speed: 0 };
      // the surface slope from wet neighbours (a dry one counts as level with this point)
      const s = (a, b) => (Number.isNaN(a) ? c : a) - (Number.isNaN(b) ? c : b);
      const gx = s(wv(i + 1, k), wv(i - 1, k)) / (2 * cell), gz = s(wv(i, k + 1), wv(i, k - 1)) / (2 * cell), g = Math.hypot(gx, gz);
      if (g < 1e-5) return { shore: sh, fx: 0, fz: 0, speed: 0 };
      const speed = flow * Math.min(1, g / slopeFull);
      return { shore: sh, fx: -gx / g * speed, fz: -gz / g * speed, speed };
    },
  };
}

/** A game's river centre line → a river body's options: { pts: [{ x, z, y (water surface) }], width } (Oathwild's
 *  T.rivers, the Net Kit's rivers with a surface per point). smooth 0: a dense line is used as it is. */
export function riverFromLine(line, { style, margin = 2, smooth = 0, extra = 0 } = {}) {
  const pts = line.pts || line.points;
  return {
    id: line.id, kind: 'river', style, smooth, margin,
    path: pts.map(p => (Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z])),
    surface: pts.map((p, i) => (Array.isArray(p) ? (line.surface?.[i] ?? 0) : p.y)),
    width: Array.isArray(line.width) ? line.width.map(w => w + extra) : (line.width ?? 8) + extra,
  };
}
