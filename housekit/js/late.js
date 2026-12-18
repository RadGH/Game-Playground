// House Kit — LATE-AGE LANDMARKS (Crownmarch R9, 2026-12-18; any game with an industrial age and a bright future): an
// industrial works, an advanced lab, two bomb works, a helipad, a robot works, a light tower, an atom plant, a sun plant,
// a star furnace, a missile silo, the Rift Engine and a power plant yard. Pure (no three.js, no files): code-built parts
// on the kit's one atlas (no Kenney pieces), so each costs nothing extra to draw — it joins its chunk's one mesh.
//
// A landmark in data/styles.json with `late: '<id>'` is drawn here (describe.js describeHouse sends it), e.g.
//   { kind: 'factory', at, facing, seed }                          → a house record like any landmark (layout.js houseRecord)
//   describeLate(h, S, ctx) → { parts, look, smoke, w, d }          house frame: x along the front, z away from it (front
//                                                                   = −z, the door side), y = world height
//   lateBoxes(h, S)         → colliders { kind, id, at, w, d, yaw, y0, y1 } = what is drawn (tests/late.test.mjs)
//   LATE_IDS                → the ids;  isLate(h, S) → is this house one of them
//   partTris(parts)         → triangles the parts make (the budget checks; generated shapes only)
//
// Every one works as a BUILDING SITE (house.site: true, js/frontier.js): its slab is drawn from the foundation stage, the
// parts flagged site: 'frame' (steel frames, gantries, lattice legs) stand whole from the frame stage, the rest rises with
// the stage's clip height; the stakes and scaffold go round the footprint. Glow: look 'glow' (build.js flag 128) lights a
// part in its own tint — orbs, warning lamps, cores — a little by day and fully at night; look 'strip' = the frontier's
// cyan light strips.
import { r3 } from './pen.js';

const TAU = Math.PI * 2, PI = Math.PI;
const BRICK = '#c47a5e', BRICK_D = '#a85f48', TRIM = '#ddd4c4', IRON = '#5a5f66', STEEL = '#9aa2aa', GRAPHITE = '#5c636c',
  CONC = '#d8d6d0', CONC_D = '#bdbab2', GLASS = '#6f97a6', YELLOW = '#efbf34', BLACK = '#2c2e32', ROOF = '#c9cfd4', STRIP = '#86eaea';

/** xorshift stream from a seed + key (the same arithmetic as describe.js rngFor) */
function rngFor(seed, key) { let h = 2166136261 ^ (seed >>> 0); for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); } let a = (h >>> 0) || 1; return () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return ((a >>> 0) % 10000) / 10000; }; }

/** A drawing kit in the house's local frame, y from the floor (0); describeLate lifts it to the floor at the end. */
export function lateKit() {
  const parts = [], solids = [];
  const P = (o, tag, ex) => { o.tag = tag; if (ex) { for (const [k, v] of Object.entries(ex)) if (k !== 'n') o[k] = v; } parts.push(o); return o; };
  const k = {
    parts, solids,
    box: (m, t, w, h, d, x, y, z, tag, ex) => P({ s: 'box', m, t, w: r3(w), h: r3(h), d: r3(d), p: [r3(x), r3(y), r3(z)] }, tag, ex),
    /** a box from y0 to y1 */
    col: (m, t, w, y0, y1, d, x, z, tag, ex) => k.box(m, t, w, y1 - y0, d, x, (y0 + y1) / 2, z, tag, ex),
    cyl: (m, t, rt, rb, h, x, y, z, tag, ex = {}) => P({ s: 'cyl', m, t, rt: r3(rt), rb: r3(rb), h: r3(h), n: ex.n || 10, p: [r3(x), r3(y), r3(z)] }, tag, ex),
    cone: (m, t, rb, h, x, y, z, tag, ex = {}) => P({ s: 'cone', m, t, rb: r3(rb), h: r3(h), n: ex.n || 10, p: [r3(x), r3(y), r3(z)] }, tag, ex),
    sphere: (m, t, rad, x, y, z, tag, ex = {}) => P({ s: 'sphere', m, t, rad: r3(rad), n: ex.n || 12, rings: ex.rings || 6, ...(ex.half ? { half: true } : {}), p: [r3(x), r3(y), r3(z)] }, tag, ex),
    torus: (m, t, R, rad, x, y, z, tag, ex = {}) => P({ s: 'torus', m, t, R: r3(R), rad: r3(rad), n: ex.n || 16, seg: ex.seg || 6, p: [r3(x), r3(y), r3(z)] }, tag, ex),
    /** a profile [[u, v]…] (u across, v up) stood up and pushed `thick` along the other axis; axis 'x': u along x, pushed
     *  along z; axis 'z': u along z, pushed along x; axis 'y': lying flat (u along x, v along z), `thick` tall — centred on (x, y, z) */
    profile: (m, t, pts, thick, x, y, z, axis, tag, ex) => P({ s: 'prism', m, t, pts: pts.map(q => q.map(r3)), h: r3(thick), p: [r3(x), r3(y), r3(z)], r: axis === 'z' ? [-PI / 2, -PI / 2, 0] : axis === 'y' ? [0, 0, 0] : [-PI / 2, 0, 0] }, tag, ex),
    /** one triangle (local points; seen from both sides) */
    tri: (m, t, a, b, c, tag) => P({ s: 'tri', m, t, pts: [a, b, c].map(q => q.map(r3)) }, tag),
    /** a tapered rod from a (radius ra) to b (radius rb) */
    taper: (m, t, a, b, ra, rb, tag, n = 8) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
      return P({ s: 'cyl', m, t, rt: r3(rb), rb: r3(ra), h: r3(l), n, p: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2), r3((a[2] + b[2]) / 2)], r: [r3(Math.atan2(Math.hypot(dx, dz), dy)), r3(Math.atan2(dx, dz)), 0] }, tag);
    },
    /** a beam (box) from a to b, w wide, h tall */
    beam: (m, t, a, b, w, h, tag, ex) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
      return P({ s: 'box', m, t, w: r3(w), h: r3(h), d: r3(l), p: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2), r3((a[2] + b[2]) / 2)], r: [r3(-Math.atan2(dy, Math.hypot(dx, dz))), r3(Math.atan2(dx, dz)), 0] }, tag, ex);
    },
    /** a round rod from a to b */
    rod: (m, t, a, b, rad, tag, n = 6, ex) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
      return P({ s: 'cyl', m, t, rt: r3(rad), rb: r3(rad), h: r3(l), n, p: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2), r3((a[2] + b[2]) / 2)], r: [r3(Math.atan2(Math.hypot(dx, dz), dy)), r3(Math.atan2(dx, dz)), 0] }, tag, ex);
    },
    /** a collider (local): centre x, z, size w × d, from y0 to y1 (y from the floor; y0 null = the plinth's foot), turned by yaw */
    solid: (kind, x, z, w, d, y0, y1, yaw = 0) => solids.push({ kind, x: r3(x), z: r3(z), w: r3(w), d: r3(d), y0, y1: r3(y1), yaw: r3(yaw) }),
  };
  return k;
}

/** clip a polygon [[x, y]…] to the rectangle x0..x1, y0..y1 (Sutherland–Hodgman) */
function clipRect(poly, x0, y0, x1, y1) {
  const edges = [[p => p[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]], [p => p[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]],
    [p => p[1] >= y0, (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0]], [p => p[1] <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]]];
  let out = poly;
  for (const [inside, cut] of edges) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) return out;
  }
  return out;
}

/** Hazard stripes (yellow and black, slanting) on a face w × h centred at (x, y, z): axis 'x' = a face square to z (its
 *  front toward −z when out < 0), 'z' = a face square to x. Painted as thin slabs just proud of the face. */
function hazard(k, w, h, x, y, z, axis, tag = 'hazard stripes', band = 0.55) {
  const n = Math.ceil((w + h) / band) + 1;
  if (axis === 'y') k.box('steel', BLACK, w, 0.05, h, x, y, z, tag);
  else k.box('steel', BLACK, axis === 'x' ? w : 0.05, h, axis === 'x' ? 0.05 : w, x, y, z, tag);
  for (let i = 0; i < n; i += 2) {
    const u0 = -w / 2 - h + i * band, poly = clipRect([[u0, -h / 2], [u0 + band, -h / 2], [u0 + band + h, h / 2], [u0 + h, h / 2]], -w / 2, -h / 2, w / 2, h / 2);
    if (poly.length < 3) continue;
    k.profile('steel', YELLOW, poly, 0.07, x, y, z, axis, tag);
  }
}

/** a row of tall steel-framed factory windows on a face (axis 'x': along x at depth z; 'z': along z at x); out = ±1 the face's outward side */
function factoryWindows(k, axis, out, from, to, at, y0, y1, n, tag = 'window glass') {
  const L = to - from, w = L / n;
  for (let i = 0; i < n; i++) {
    const u = from + w * (i + 0.5), ww = w - 0.7;
    const [x, z] = axis === 'x' ? [u, at + out * 0.04] : [at + out * 0.04, u];
    k.box('pane', GLASS, axis === 'x' ? ww : 0.04, y1 - y0, axis === 'x' ? 0.04 : ww, x, (y0 + y1) / 2, z, tag);
    for (const f of [0.5]) { const [mx, mz] = axis === 'x' ? [u, at + out * 0.08] : [at + out * 0.08, u]; k.box('steel', GRAPHITE, axis === 'x' ? 0.08 : 0.06, y1 - y0, axis === 'x' ? 0.06 : 0.08, mx + (axis === 'x' ? (f - 0.5) * ww : 0), (y0 + y1) / 2, mz + (axis === 'z' ? (f - 0.5) * ww : 0), 'mullion'); }
    for (const yy of [y0 + (y1 - y0) * 0.5]) { const [mx, mz] = axis === 'x' ? [u, at + out * 0.08] : [at + out * 0.08, u]; k.box('steel', GRAPHITE, axis === 'x' ? ww : 0.06, 0.08, axis === 'x' ? 0.06 : ww, mx, yy, mz, 'transom'); }
    const [sx, sz] = axis === 'x' ? [u, at + out * 0.14] : [at + out * 0.14, u];
    k.box('dressed', TRIM, axis === 'x' ? ww + 0.3 : 0.24, 0.16, axis === 'x' ? 0.24 : ww + 0.3, sx, y0 - 0.08, sz, 'sill');
    k.box('dressed', TRIM, axis === 'x' ? ww + 0.3 : 0.2, 0.3, axis === 'x' ? 0.2 : ww + 0.3, sx, y1 + 0.15, sz, 'lintel');
  }
}

/** a lattice leg set: four legs from the corners of a square (half size a at the foot, b at the top) up H, braced every `step` */
function lattice4(k, x, z, y0, a, b, H, step, tint = GRAPHITE, tag = 'lattice', site = 'frame') {
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = (c, t) => [x + c[0] * (a + (b - a) * t), y0 + H * t, z + c[1] * (a + (b - a) * t)];
  for (const c of C) k.beam('steel', tint, at(c, 0), at(c, 1), 0.16, 0.16, tag + ' leg', { site });
  const n = Math.max(1, Math.round(H / step));
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
    const c0 = C[j], c1 = C[(j + 1) % 4];
    k.beam('steel', tint, at(c0, i / n), at(c1, (i + 1) / n), 0.07, 0.07, tag + ' brace', { site });
    k.beam('steel', tint, at(c0, (i + 1) / n), at(c1, (i + 1) / n), 0.08, 0.08, tag + ' ring', { site });
  }
}

/** the lot's slab: from the plinth's foot up to the floor, inset 0.2 m from the lot's edge */
function slab(k, W, D, foot, look = 'concrete', tint = CONC_D, tag = 'foundation') {
  k.col(look, tint, W - 0.4, foot, 0, D - 0.4, 0, 0, tag);
  k.solid('slab', 0, 0, W - 0.4, D - 0.4, null, 0);
}

// ------------------------------------------------------------------------------------------------ the buildings
const B = {
  /** Steam Age works: a brick hall under a sawtooth roof (glazed north lights to the back), a big roller door, a boiler
   *  house and two tall brick smokestacks behind it. */
  factory(k, W, D, h, R) {
    const x0 = -W / 2 + 0.5, x1 = W / 2 - 0.5, z0 = -D / 2 + 0.9, z1 = D / 2 - 2.6, H = 6.2, wl = x1 - x0, dl = z1 - z0;
    // the hall: brick walls on a stone base course, brick pilasters, a stone string course
    k.col('ashlar-grey', BRICK, wl, 0, H, dl, (x0 + x1) / 2, (z0 + z1) / 2, 'wall');
    k.col('dressed', TRIM, wl + 0.16, 0, 0.7, dl + 0.16, (x0 + x1) / 2, (z0 + z1) / 2, 'base course');
    k.col('dressed', TRIM, wl + 0.14, 4.5, 4.7, dl + 0.14, (x0 + x1) / 2, (z0 + z1) / 2, 'string course');
    const pil = [x0, x0 + wl / 3, x0 + 2 * wl / 3, x1];
    for (const x of pil) for (const z of [z0, z1]) k.col('ashlar-grey', BRICK_D, 0.6, 0, H + 0.25, 0.3, x, z + (z === z0 ? -0.1 : 0.1), 'pilaster');
    for (const z of [z0 + dl / 3, z0 + 2 * dl / 3]) for (const x of [x0, x1]) k.col('ashlar-grey', BRICK_D, 0.3, 0, H + 0.25, 0.6, x + (x === x0 ? -0.1 : 0.1), z, 'pilaster');
    // front: the roller door (left bay), a door and windows in the other bays
    const dw = 3.8, dh = 4.3, dx = x0 + wl / 6;
    k.box('rollerdoor', '#b8bec4', dw, dh, 0.1, dx, dh / 2, z0 - 0.06, 'roller door');
    k.box('steel', GRAPHITE, dw + 0.5, 0.35, 0.3, dx, dh + 0.17, z0 - 0.12, 'door lintel');
    for (const sx of [-1, 1]) k.box('steel', YELLOW, 0.18, dh, 0.14, dx + sx * (dw / 2 + 0.1), dh / 2, z0 - 0.1, 'door guard');
    factoryWindows(k, 'x', -1, x0 + wl / 3, x1, z0, 1.6, 4.1, 2);
    factoryWindows(k, 'x', -1, x0, x1, z0, 5.0, 5.9, 3, 'clerestory glass');
    k.box('door', '#4a5560', 1.2, 2.3, 0.1, x0 + wl * 0.5, 1.15, z0 - 0.06, 'door');
    for (const s of [-1, 1]) factoryWindows(k, 'z', s, z0, z1, s < 0 ? x0 : x1, 1.6, 4.1, 3);
    // the sawtooth roof: four teeth, their glazed upright faces to the back (+z), metal slopes to the front
    const nT = 4, tw = dl / nT, rise = 2.0;
    for (let i = 0; i < nT; i++) {
      const za = z0 + i * tw, zb = za + tw;
      k.profile('steel', GRAPHITE, [[za - 0.25, H - 0.05], [zb + 0.05, H + rise - 0.05], [zb + 0.05, H + rise + 0.15], [za - 0.25, H + 0.15]], wl + 0.3, (x0 + x1) / 2, 0, 0, 'z', 'roof', { top: ['metalroof', ROOF] });
      k.box('pane', GLASS, wl - 0.4, rise - 0.3, 0.06, (x0 + x1) / 2, H + rise / 2 - 0.05, zb - 0.05, 'roof glass');
      for (let j = 1; j < 6; j++) k.box('steel', GRAPHITE, 0.08, rise - 0.3, 0.1, x0 + wl * j / 6, H + rise / 2 - 0.05, zb - 0.02, 'roof mullion');
      for (const x of [x0 - 0.1, x1 + 0.1]) k.profile('ashlar-grey', BRICK, [[za, H], [zb, H], [zb, H + rise]], 0.3, x, 0, 0, 'z', 'gable');
    }
    k.solid('house', (x0 + x1) / 2, (z0 + z1) / 2, wl + 0.6, dl + 0.6, null, H + rise + 0.2);
    // behind: the boiler house (lead roof, a stack of coal) and two smokestacks on brick plinths
    const bz = (z1 + D / 2 - 0.3) / 2, bd = D / 2 - 0.3 - z1 - 0.1;
    k.col('ashlar-grey', BRICK_D, 4.4, 0, 3.4, bd, x0 + 2.2, bz, 'boiler house');
    k.col('lead', '#8a9098', 4.7, 3.4, 3.7, bd + 0.3, x0 + 2.2, bz, 'roof');
    k.box('door', '#4a5560', 1.1, 2.1, 0.08, x0 + 1.4, 1.05, bz - bd / 2 - 0.05, 'door');
    k.solid('boiler house', x0 + 2.2, bz, 4.7, bd + 0.3, null, 3.7);
    const smoke = [];
    [[x1 - 1.1, 17.5], [x1 - 3.6, 15]].forEach(([x, top], i) => {
      k.col('ashlar-grey', BRICK_D, 1.9, 0, 2.6, 1.9, x, bz, 'stack plinth');
      k.col('dressed', TRIM, 2.05, 2.6, 2.85, 2.05, x, bz, 'stack plinth');
      k.cyl('ashlar-grey', BRICK, 0.55, 0.82, top - 2.85, x, (top + 2.85) / 2, bz, 'smokestack', { n: 10 });
      for (const y of [top - 2.6, top - 0.5]) k.cyl('iron', IRON, 0.64, 0.64, 0.28, x, y, bz, 'stack band', { n: 10 });
      k.cyl('ashlar-grey', BRICK_D, 0.72, 0.6, 0.6, x, top + 0.2, bz, 'stack cap', { n: 10 });
      k.solid('smokestack', x, bz, 1.9, 1.9, null, top + 0.5);
      smoke.push([x, top + 0.6, bz]); void i;
    });
    for (let i = 0; i < 5; i++) k.box('charcoal', '#ffffff', 0.9 + R() * 0.5, 0.45, 0.8, x0 + 5.4 + R() * 1.2, 0.22 + (i > 2 ? 0.4 : 0), bz - 0.2 + R() * 0.6, 'coal');
    return smoke;
  },

  /** An advanced lab: a white two-storey block with strip windows and cyan light strips, an observatory dome on a drum
   *  with its shutter slit, a lattice antenna and dishes on the roof, a lightning coil in the yard behind. */
  advlab(k, W, D, h, R) {
    const x0 = -W / 2 + 0.6, x1 = W / 2 - 0.6, z0 = -D / 2 + 1.7, z1 = D / 2 - 3.0, H = 6.4, wl = x1 - x0, dl = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    k.col('panel', '#eceae4', wl, 0, H, dl, cx, cz, 'wall');
    k.col('concrete', CONC_D, wl + 0.2, 0, 0.5, dl + 0.2, cx, cz, 'base course');
    for (const y of [3.1, H]) k.col('steel', GRAPHITE, wl + 0.24, y - 0.22, y, dl + 0.24, cx, cz, 'ring beam', { site: 'frame' });
    for (const x of [x0, cx - wl / 6, cx + wl / 6, x1]) for (const z of [z0, z1]) k.col('steel', GRAPHITE, 0.26, 0, H + 0.6, 0.26, x, z, 'column', { site: 'frame' });
    for (const yy of [1.0, 4.1]) {
      for (const z of [z0, z1]) k.box('pane', GLASS, wl - 0.8, 1.3, 0.06, cx, yy + 0.65, z + (z === z0 ? -0.05 : 0.05), 'window glass');
      for (const x of [x0, x1]) k.box('pane', GLASS, 0.06, 1.3, dl - 0.8, x + (x === x0 ? -0.05 : 0.05), yy + 0.65, cz, 'window glass');
    }
    k.box('strip', STRIP, wl - 0.6, 0.08, 0.06, cx, H - 0.5, z0 - 0.08, 'light strip');
    k.box('strip', STRIP, wl - 0.6, 0.08, 0.06, cx, 2.75, z0 - 0.08, 'light strip');
    // entrance: glass doors under a canopy
    k.box('pane', '#5a8494', 2.2, 2.4, 0.08, cx - wl / 4, 1.2, z0 - 0.08, 'door glass');
    k.box('steel', GRAPHITE, 3.2, 0.14, 1.4, cx - wl / 4, 2.75, z0 - 0.7, 'door canopy');
    k.box('strip', STRIP, 3.0, 0.06, 0.06, cx - wl / 4, 2.66, z0 - 1.38, 'light strip');
    // roof: parapet, the observatory drum + dome with a shutter slit, antenna, dishes
    k.col('panel', '#e2e0da', wl, H, H + 0.5, 0.2, cx, z0 + 0.1, 'parapet'); k.col('panel', '#e2e0da', wl, H, H + 0.5, 0.2, cx, z1 - 0.1, 'parapet');
    k.col('panel', '#e2e0da', 0.2, H, H + 0.5, dl, x0 + 0.1, cz, 'parapet'); k.col('panel', '#e2e0da', 0.2, H, H + 0.5, dl, x1 - 0.1, cz, 'parapet');
    const dx = cx + 1.4, dz = cz + 0.2, dr = 2.6;
    k.cyl('concrete', '#e4e2dc', dr, dr, 1.4, dx, H + 0.7, dz, 'dome drum', { n: 18 });
    k.cyl('steel', GRAPHITE, dr + 0.08, dr + 0.08, 0.16, dx, H + 1.4, dz, 'dome ring', { n: 18 });
    k.sphere('metalroof', '#dfe4e8', dr, dx, H + 1.45, dz, 'dome', { half: true, n: 18, rings: 6 });
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * PI / 2, a2 = (i + 1.5) / 6 * PI / 2; k.beam('steel', '#3a4048', [dx, H + 1.45 + Math.sin(a) * (dr + 0.03), dz - Math.cos(a) * (dr + 0.03)], [dx, H + 1.45 + Math.sin(Math.min(a2, PI / 2)) * (dr + 0.03), dz - Math.cos(Math.min(a2, PI / 2)) * (dr + 0.03)], 0.9, 0.06, 'dome slit'); }
    k.rod('steel', GRAPHITE, [dx, H + 2.6, dz - 0.6], [dx, H + 3.6, dz - 2.3], 0.22, 'telescope', 8);
    k.solid('house', cx, cz, wl + 0.3, dl + 0.3, null, H + 0.5);
    k.solid('dome', dx, dz, 2 * dr, 2 * dr, H, H + 1.45 + dr);
    // the antenna mast and two dishes at the back corner
    lattice4(k, x0 + 1.0, z1 - 1.0, H, 0.35, 0.12, 6.5, 1.2, GRAPHITE, 'mast');
    k.box('glow', '#ff6a50', 0.22, 0.22, 0.22, x0 + 1.0, H + 6.75, z1 - 1.0, 'mast light');
    k.solid('mast', x0 + 1.0, z1 - 1.0, 0.9, 0.9, H, H + 6.5);
    for (const [x, z, a] of [[x0 + 2.6, z0 + 1.6, -0.9], [x1 - 1.0, z0 + 1.2, -1.1]]) {
      k.cyl('steel', GRAPHITE, 0.08, 0.08, 1.0, x, H + 0.5, z, 'dish post', { n: 6 });
      k.cyl('steel', '#e6eaec', 0.75, 0.12, 0.32, x, H + 1.15, z, 'dish', { n: 14, r: [a, 0.3, 0] });
    }
    // the yard behind: a lightning coil on a pad inside a low fence
    const yz = (z1 + D / 2 - 0.3) / 2, yx = cx + 1.8;
    k.cyl('concrete', CONC_D, 1.3, 1.4, 0.35, yx, 0.17, yz, 'coil pad', { n: 12 });
    coil(k, yx, 0.35, yz, 3.6, 0.42, 0.95, '#b9a6ff');
    k.solid('coil', yx, yz, 2.0, 2.0, null, 5.2);
    for (const [ax, az, bx, bz] of [[x0, z1 + 0.2, x0, D / 2 - 0.4], [x0, D / 2 - 0.4, x1, D / 2 - 0.4], [x1, D / 2 - 0.4, x1, z1 + 0.2]]) fence(k, ax, az, bx, bz, 1.4);
    k.box('glow', '#ffcf70', 0.5, 0.18, 0.5, cx - wl / 4, H + 0.7, z0 + 0.6, 'beacon');
    return [];
  },

  /** The walking-bomb works: a squat concrete bunker, its top edges chamfered, a wide yard door in a hazard-striped frame
   *  on a striped apron, roof vents and an amber beacon. */
  sparkworks(k, W, D, h, R) {
    const x0 = -W / 2 + 0.7, x1 = W / 2 - 0.7, z0 = -D / 2 + 2.2, z1 = D / 2 - 0.7, H = 4.6, c = 0.9, wl = x1 - x0, dl = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    // body: an octagon-ish section along x (chamfered top edges front and back)
    k.profile('concrete', '#d0cec6', [[z0, 0], [z1, 0], [z1, H - c], [z1 - c, H], [z0 + c, H], [z0, H - c]], wl, cx, 0, 0, 'z', 'bunker', { top: ['concrete', '#c4c2ba'] });
    k.col('concrete', '#b8b4ac', wl + 0.3, 0, 0.6, dl + 0.3, cx, cz, 'base course');
    for (const x of [x0 + 0.2, x1 - 0.2]) k.profile('concrete', '#c8c5bd', [[z0 - 0.15, 0], [z1 + 0.15, 0], [z1 + 0.15, H - c], [z1 - c + 0.1, H + 0.15], [z0 + c - 0.1, H + 0.15], [z0 - 0.15, H - c]], 0.45, x, 0, 0, 'z', 'bunker rib');
    // the yard door: steel leaves with hazard stripes round it
    const dw = 5.2, dh = 3.4;
    k.box('rollerdoor', '#9aa0a6', dw, dh, 0.12, cx, dh / 2, z0 - 0.07, 'yard door');
    for (const sx of [-1, 1]) hazard(k, 0.55, dh + 0.55, cx + sx * (dw / 2 + 0.28), (dh + 0.55) / 2, z0 - 0.12, 'x', 'door frame');
    hazard(k, dw + 1.1, 0.55, cx, dh + 0.28, z0 - 0.12, 'x', 'door frame');
    // the apron: a striped kerb line across the front
    k.col('concrete', '#c8c6c0', wl + 0.4, 0, 0.06, 2.0, cx, z0 - 1.1, 'apron');
    hazard(k, dw + 1.2, 0.5, cx, 0.08, z0 - 1.85, 'y', 'apron line');
    // roof: two vents, a short stack, the beacon
    for (const x of [x0 + 1.8, x0 + 3.6]) { k.col('steel', GRAPHITE, 1.0, H, H + 0.8, 1.0, x, cz + 0.4, 'roof vent'); k.col('steel', '#7a8088', 1.2, H + 0.8, H + 0.9, 1.2, x, cz + 0.4, 'roof vent'); }
    k.cyl('steel', GRAPHITE, 0.3, 0.34, 2.2, x1 - 1.6, H + 1.1, cz + 0.6, 'stack', { n: 8 });
    k.solid('stack', x1 - 1.6, cz + 0.6, 0.7, 0.7, H, H + 2.2);
    k.col('steel', GRAPHITE, 0.2, H, H + 1.0, 0.2, cx + 1.6, z0 + c + 0.3, 'beacon post');
    k.box('glow', '#ffb13a', 0.42, 0.36, 0.42, cx + 1.6, H + 1.2, z0 + c + 0.3, 'beacon');
    k.box('strip', STRIP, wl - 1.4, 0.08, 0.06, cx, H - c - 0.25, z0 - 0.06, 'light strip');
    k.solid('house', cx, cz, wl + 0.3, dl + 0.3, null, H + 0.15);
    return [[x1 - 1.6, H + 2.3, cz + 0.6]];
  },

  /** The bomb works: a bigger bunker under an earth mound (sloped grass sides, a concrete face), a deep blast door in a
   *  hazard frame, two freestanding blast walls flanking the apron, vent towers and red warning lamps. */
  bombworks(k, W, D, h, R) {
    const x0 = -W / 2 + 0.3, x1 = W / 2 - 0.3, z0 = -D / 2 + 3.2, z1 = D / 2 - 0.3, H = 4.8, wl = x1 - x0, cx = (x0 + x1) / 2;
    // the mound: a trapezoid section along x (grass on its slopes), the back sloping down to the ground
    const lo = [[x0, 0, z0 + 0.4], [x1, 0, z0 + 0.4], [x1, 0, z1], [x0, 0, z1]], hi = [[x0 + 1.4, H + 0.1, z0 + 0.9], [x1 - 1.4, H + 0.1, z0 + 0.9], [x1 - 1.4, H + 0.1, z1 - 1.7], [x0 + 1.4, H + 0.1, z1 - 1.7]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.tri('sod', '#ffffff', lo[i], lo[j], hi[j], 'mound'); k.tri('sod', '#ffffff', lo[i], hi[j], hi[i], 'mound'); }
    k.tri('sod', '#f2f6ea', hi[0], hi[1], hi[2], 'mound'); k.tri('sod', '#f2f6ea', hi[0], hi[2], hi[3], 'mound');
    // the concrete face with its blast door
    const fw = wl - 2.4, dw = 4.0, dh = 3.4;
    k.col('concrete', '#cfccc4', fw, 0, H + 0.5, 1.0, cx, z0 + 0.3, 'bunker face');
    k.col('concrete', '#bdbab2', fw + 0.4, H + 0.5, H + 0.9, 1.3, cx, z0 + 0.35, 'face coping');
    k.col('iron', '#7c828a', dw, 0.05, dh, 0.3, cx, z0 - 0.3, 'blast door');
    for (let i = 1; i < 4; i++) k.box('steel', '#5c626a', dw - 0.2, 0.12, 0.08, cx, dh * i / 4, z0 - 0.48, 'door rib');
    hazard(k, dw + 1.2, 0.6, cx, dh + 0.32, z0 - 0.24, 'x', 'door frame');
    for (const sx of [-1, 1]) hazard(k, 0.6, dh, cx + sx * (dw / 2 + 0.3), dh / 2, z0 - 0.24, 'x', 'door frame');
    // the apron and two blast walls (thick, battered) either side of it, their ends to the street
    k.col('concrete', '#c8c6c0', wl, 0, 0.06, z0 + D / 2 - 0.3, cx, (z0 - D / 2 + 0.3) / 2, 'apron');
    for (const sx of [-1, 1]) {
      const x = cx + sx * (dw / 2 + 1.6);
      k.profile('concrete', '#c4c1b8', [[-0.7, 0], [0.7, 0], [0.35, 2.8], [-0.35, 2.8]], 2.6, x, 0, z0 - 1.6, 'x', 'blast wall');
      k.box('steel', YELLOW, 0.72, 0.3, 0.06, x, 2.4, z0 - 2.92, 'blast wall stripe');
      k.box('glow', '#ff3b30', 0.3, 0.3, 0.3, x, 3.0, z0 - 1.6, 'warning lamp');
      k.solid('blast wall', x, z0 - 1.6, 1.4, 2.6, null, 2.8);
    }
    // vent towers on the mound, warning lamps on the face
    for (const x of [x0 + 2.4, x1 - 2.4]) {
      k.col('concrete', '#c8c5bd', 1.1, H - 0.4, H + 1.6, 1.1, x, z1 - 3.4, 'vent tower');
      k.col('steel', GRAPHITE, 1.3, H + 1.6, H + 1.8, 1.3, x, z1 - 3.4, 'vent cap');
      k.solid('vent tower', x, z1 - 3.4, 1.3, 1.3, H - 0.4, H + 1.8);
    }
    for (const sx of [-1, 1]) k.box('glow', '#ff3b30', 0.28, 0.28, 0.2, cx + sx * (fw / 2 - 0.5), H + 0.2, z0 - 0.25, 'warning lamp');
    k.solid('house', cx, (z0 - 0.2 + z1) / 2, wl, z1 - z0 + 0.2, null, H + 0.9);
    return [[x0 + 2.4, H + 1.9, z1 - 3.4], [x1 - 2.4, H + 1.9, z1 - 3.4]];
  },

  /** A raised landing pad: a concrete deck on four legs with a painted circle and corner marks (no letters), edge lights,
   *  steps up, a little glazed control hut and a windsock. */
  helipad(k, W, D, h, R) {
    const pw = 8.4, px = -W / 2 + 0.4 + pw / 2, pz = D / 2 - 0.4 - pw / 2, Y = 1.6;
    k.col('concrete', '#d4d2cc', pw, Y - 0.35, Y, pw, px, pz, 'pad deck', { top: ['concrete', '#bcbcb8'] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.col('concrete', CONC_D, 0.7, 0, Y - 0.35, 0.7, px + sx * (pw / 2 - 1.1), pz + sz * (pw / 2 - 1.1), 'pad leg'); k.solid('pad leg', px + sx * (pw / 2 - 1.1), pz + sz * (pw / 2 - 1.1), 0.7, 0.7, null, Y); }
    for (const sz of [-1, 1]) k.beam('steel', GRAPHITE, [px - pw / 2 + 1.1, 0.2, pz + sz * (pw / 2 - 1.1)], [px + pw / 2 - 1.1, Y - 0.4, pz + sz * (pw / 2 - 1.1)], 0.14, 0.14, 'pad brace', { site: 'frame' });
    // the markings: a ring, a dot, corner chevrons, an edge line
    k.torus('steel', '#f4f4f0', 2.8, 0.26, px, Y + 0.01, pz, 'pad ring', { n: 24, seg: 4, sc: [1, 0.12, 1] });
    k.cyl('steel', '#f4f4f0', 0.7, 0.7, 0.03, px, Y + 0.015, pz, 'pad dot', { n: 12 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = px + sx * (pw / 2 - 0.75), cz = pz + sz * (pw / 2 - 0.75);
      k.box('steel', YELLOW, 1.1, 0.03, 0.22, cx - sx * 0.44, Y + 0.015, cz, 'pad mark'); k.box('steel', YELLOW, 0.22, 0.03, 1.1, cx, Y + 0.015, cz - sz * 0.44, 'pad mark');
    }
    for (const sx of [-1, 1]) { k.box('steel', '#f4f4f0', 0.12, 0.02, pw - 0.6, px + sx * (pw / 2 - 0.25), Y + 0.012, pz, 'pad edge line'); k.box('steel', '#f4f4f0', pw - 0.6, 0.02, 0.12, px, Y + 0.012, pz + sx * (pw / 2 - 0.25), 'pad edge line'); }
    // edge lights (green), the low kerb rail
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const u = -pw / 2 + 0.3 + (pw - 0.6) * (i + 0.5) / 4;
      k.box('glow', '#64ff9a', 0.18, 0.14, 0.18, px + u, Y + 0.07, pz + s * (pw / 2 - 0.12), 'pad light');
      k.box('glow', '#64ff9a', 0.18, 0.14, 0.18, px + s * (pw / 2 - 0.12), Y + 0.07, pz + u, 'pad light');
    }
    k.solid('pad', px, pz, pw, pw, null, Y);
    // steps up from the front (to the right of the pad's front edge)
    const sx0 = px + pw / 2 - 1.2, sz0 = pz - pw / 2;
    for (let i = 0; i < 5; i++) k.col('concrete', CONC, 1.4, 0, Y * (i + 1) / 5, 0.36, sx0, sz0 - 0.18 - (4 - i) * 0.36 , 'step');
    k.solid('steps', sx0, sz0 - 0.9, 1.4, 1.8, null, Y * 0.6);
    // the control hut: front right, a glazed cab on a panel base
    const hx = W / 2 - 1.7, hz = -D / 2 + 1.8;
    k.col('panel', '#e6e4de', 2.6, 0, 2.6, 2.6, hx, hz, 'control hut');
    k.col('pane', GLASS, 2.4, 2.6, 3.8, 2.4, hx, hz, 'window glass');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.col('steel', GRAPHITE, 0.12, 2.6, 3.8, 0.12, hx + sx * 1.2, hz + sz * 1.2, 'cab post');
    k.col('steel', GRAPHITE, 3.0, 3.8, 4.0, 3.0, hx, hz, 'roof');
    k.box('door', '#4a5560', 0.9, 2.1, 0.06, hx - 0.5, 1.05, hz - 1.33, 'door');
    k.box('strip', STRIP, 2.4, 0.06, 0.06, hx, 2.55, hz - 1.33, 'light strip');
    k.box('glow', '#ff4a3a', 0.2, 0.2, 0.2, hx + 1.2, 4.12, hz + 1.2, 'mast light');
    k.solid('control hut', hx, hz, 3.0, 3.0, null, 4.0);
    // the windsock: a pole and an orange-and-white sock streaming out
    const wx = W / 2 - 0.8, wz = D / 2 - 0.8, wy = 5.6;
    k.cyl('steel', GRAPHITE, 0.06, 0.09, wy, wx, wy / 2, wz, 'windsock pole', { n: 6 });
    const dl = Math.hypot(1, 0.12, 0.18), d = [-1 / dl, -0.12 / dl, 0.18 / dl], b0 = [wx, wy - 0.25, wz];
    k.torus('steel', GRAPHITE, 0.34, 0.035, b0[0], b0[1], b0[2], 'windsock hoop', { n: 10, seg: 3, r: [PI / 2 - 0.12, Math.atan2(d[0], d[2]), 0] });
    [['#ff7a2a', 0.34, 0.29], ['#f4f0e8', 0.29, 0.24], ['#ff7a2a', 0.24, 0.19], ['#f4f0e8', 0.19, 0.14]].forEach(([t, ra, rb], i) => {
      const a = [0, 1, 2].map(j => b0[j] + d[j] * (0.05 + i * 0.42)), b = [0, 1, 2].map(j => b0[j] + d[j] * (0.47 + i * 0.42) + (j === 1 ? -0.03 * i : 0));
      k.taper('cloth', t, a, b, ra, rb, 'windsock', 8);
    });
    k.solid('windsock pole', wx, wz, 0.2, 0.2, null, wy);
    return [];
  },

  /** The robot works: a big barrel-vaulted hangar with a wide door, and a gantry crane over the apron lifting a robot's
   *  body; a chassis stands on the apron. */
  robotworks(k, W, D, h, R) {
    const x0 = -W / 2 + 0.5, x1 = W / 2 - 0.5, z0 = -D / 2 + 3.4, z1 = D / 2 - 0.4, Hw = 4.4, wl = x1 - x0, dl = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    // the walls (panel on a concrete base) and the vault: a band of arc, metal roof, along z
    k.col('panel', '#d8dcde', wl, 0, Hw, dl, cx, cz, 'wall');
    k.col('concrete', CONC_D, wl + 0.2, 0, 0.8, dl + 0.2, cx, cz, 'base course');
    const n = 10, rise = 3.0, half = wl / 2 + 0.25, outer = [], inner = [];
    for (let i = 0; i <= n; i++) { const t = i / n, u = -half + 2 * half * t, v = Hw + rise * (1 - (2 * t - 1) ** 2); outer.push([u, v + 0.22]); inner.push([u, v]); }
    k.profile('steel', GRAPHITE, [...outer, ...inner.slice().reverse()], dl + 0.5, cx, 0, cz, 'x', 'roof', { top: ['metalroof', ROOF] });
    for (const z of [z0 - 0.02, z1 + 0.02]) k.profile('panel', '#d0d4d6', inner.map(([u, v]) => [u * 0.97, v - 0.02]), 0.2, cx, 0, z, 'x', 'gable');
    for (const z of [z0, z1]) for (const x of [x0, cx, x1]) k.col('steel', GRAPHITE, 0.3, 0, Hw + (x === cx ? rise : 0.3), 0.3, x, z + (z === z0 ? -0.1 : 0.1), 'column', { site: 'frame' });
    // the hangar door, two leaves, a strip over it; windows down the sides
    const dw = 6.4, dh = 4.6;
    k.box('rollerdoor', '#a4abb2', dw, dh, 0.12, cx, dh / 2, z0 - 0.08, 'hangar door');
    k.box('steel', YELLOW, dw + 0.4, 0.28, 0.16, cx, dh + 0.14, z0 - 0.12, 'door header');
    k.box('strip', STRIP, dw, 0.07, 0.06, cx, dh + 0.36, z0 - 0.14, 'light strip');
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box('pane', GLASS, 0.06, 0.9, 1.5, s < 0 ? x0 - 0.05 : x1 + 0.05, 3.2, z0 + dl * (i + 0.5) / 3, 'window glass');
    k.solid('house', cx, cz, wl + 0.5, dl + 0.5, null, Hw + rise + 0.3);
    // the gantry crane: two A-frame legs on rails, a box girder over the apron, the trolley and hook with a robot torso
    const gz = -D / 2 + 1.6, gy = 8.2;
    for (const x of [x0 + 0.3, x1 - 0.3]) {
      k.box('steel', '#6a7078', 0.3, 0.16, 3.0, x, 0.08, gz, 'crane rail');
      for (const s of [-1, 1]) k.beam('steel', YELLOW, [x, 0.3, gz + s * 1.1], [x, gy - 0.4, gz], 0.32, 0.32, 'gantry leg', { site: 'frame' });
      k.box('steel', '#3a3f46', 0.6, 0.5, 2.6, x, 0.4, gz, 'gantry bogie');
      k.solid('gantry leg', x, gz, 0.6, 2.6, null, gy);
    }
    k.box('steel', YELLOW, wl - 0.2, 0.8, 0.9, cx, gy, gz, 'gantry girder', { site: 'frame' });
    k.box('steel', '#3a3f46', 1.2, 0.7, 1.3, cx - 1.0, gy - 0.65, gz, 'trolley');
    k.rod('steel', '#2a2d32', [cx - 1.0, gy - 1.0, gz], [cx - 1.0, 4.6, gz], 0.04, 'hoist cable', 4);
    k.box('steel', '#3a3f46', 0.5, 0.35, 0.5, cx - 1.0, 4.5, gz, 'hook block');
    // the robot body on the hook: a chunky torso with shoulder pods and a visor (being lowered onto its legs)
    k.box('steel', '#c8ccd0', 1.6, 1.3, 1.1, cx - 1.0, 3.6, gz, 'robot torso');
    for (const s of [-1, 1]) k.sphere('steel', '#9aa2aa', 0.42, cx - 1.0 + s * 1.0, 3.9, gz, 'robot shoulder', { n: 8, rings: 4 });
    k.box('glow', '#7ce8ff', 0.9, 0.18, 0.06, cx - 1.0, 3.95, gz - 0.58, 'robot visor');
    for (const s of [-1, 1]) { k.box('steel', '#8a9098', 0.45, 1.6, 0.55, cx - 1.0 + s * 0.45, 0.8, gz, 'robot leg'); k.box('steel', '#5c636c', 0.6, 0.25, 0.8, cx - 1.0 + s * 0.45, 0.12, gz - 0.1, 'robot foot'); }
    k.solid('robot', cx - 1.0, gz, 1.6, 1.1, null, 4.3);
    // parts crates on the apron
    for (const [x, z] of [[cx + 2.6, gz - 0.5], [cx + 3.6, gz + 0.4]]) k.box('rollerdoor', '#4e6a88', 1.0, 0.9, 1.0, x, 0.45, z, 'parts crate');
    k.solid('parts crates', cx + 3.1, gz, 2.1, 2.0, null, 0.9);
    return [];
  },

  /** The Lantern's late upgrade (1 x 1 cell): a tapering steel pylon 14 m tall on a stepped plinth, a glowing light orb in a
   *  ring cage at its head, a cap and a lightning rod. */
  lighttower(k, W, D, h, R) {
    const Hp = 12.5;
    k.col('concrete', CONC_D, 2.6, 0, 0.35, 2.6, 0, 0, 'plinth');
    k.col('concrete', CONC, 2.1, 0.35, 0.7, 2.1, 0, 0, 'plinth');
    lattice4(k, 0, 0, 0.7, 0.85, 0.32, Hp - 0.7, 1.6, GRAPHITE, 'pylon');
    k.col('steel', GRAPHITE, 1.1, Hp, Hp + 0.2, 1.1, 0, 0, 'pylon head');
    k.box('strip', STRIP, 0.08, Hp - 2.0, 0.08, 0, 0.7 + (Hp - 1.3) / 2, 0, 'light strip');
    const oy = Hp + 1.35;
    k.sphere('glow', '#fff0b8', 0.85, 0, oy, 0, 'light orb', { n: 14, rings: 7 });
    for (const a of [0, PI / 2]) k.torus('steel', '#3a4048', 1.05, 0.06, 0, oy, 0, 'orb cage', { n: 18, seg: 4, r: [PI / 2, a, 0] });
    k.torus('glow', '#ffd77a', 1.08, 0.05, 0, oy, 0, 'orb ring', { n: 18, seg: 4 });
    k.cone('steel', GRAPHITE, 0.7, 0.5, 0, oy + 1.3, 0, 'pylon cap', { n: 10 });
    k.rod('steel', GRAPHITE, [0, oy + 1.5, 0], [0, oy + 2.6, 0], 0.03, 'lightning rod', 4);
    k.solid('light tower', 0, 0, 2.6, 2.6, null, oy + 1.6);
    return [];
  },

  /** The atom plant: a cooling tower (a waisted shell, steam rising), the reactor's domed containment, a turbine hall
   *  between them, pipes and cyan light bands. (No real-world symbols.) */
  atomplant(k, W, D, h, R) {
    const tx = -W / 2 + 4.0, tz = D / 2 - 4.0, rb = 3.6, rw = 2.5, rt = 2.85, Ht = 14;
    // the cooling tower: four bands, waisted, white with a grey foot; its legs ring at the base
    const ys = [0.9, 4.5, 9.5, Ht], rs = [rb, (rb + rw) / 2 + 0.25, rw, rt];
    k.cyl('concrete', '#b8b6ae', rb + 0.25, rb + 0.25, 0.9, tx, 0.45, tz, 'tower foot', { n: 20 });
    for (let i = 0; i < 3; i++) k.cyl('concrete', i === 2 ? '#e6e6e2' : '#eeede8', rs[i + 1], rs[i], ys[i + 1] - ys[i], tx, (ys[i] + ys[i + 1]) / 2, tz, 'cooling tower', { n: 20 });
    k.torus('concrete', '#d8d6d0', rt, 0.16, tx, Ht, tz, 'tower lip', { n: 20, seg: 4 });
    k.cyl('concrete', '#6a6c70', rt - 0.15, rt - 0.15, 0.1, tx, Ht - 0.6, tz, 'tower mouth', { n: 20 });
    k.cyl('concrete', '#c9c7c0', rs[1] + 0.06, rs[1] + 0.02, 0.6, tx, 6.2, tz, 'tower band', { n: 20 });
    k.solid('cooling tower', tx, tz, 2 * rb * 0.85, 2 * rb * 0.85, null, Ht);
    // the reactor: a drum and dome, a cyan band, a hatch
    const rx = W / 2 - 3.2, rz = -D / 2 + 3.2, rr = 2.6, rh = 4.2;
    k.cyl('concrete', '#e4e2dc', rr, rr, rh, rx, rh / 2, rz, 'containment', { n: 18 });
    k.sphere('concrete', '#ecebe6', rr, rx, rh, rz, 'containment dome', { half: true, n: 18, rings: 6 });
    k.cyl('concrete', '#b8b6ae', rr + 0.3, rr + 0.3, 0.7, rx, 0.35, rz, 'containment foot', { n: 18 });
    k.cyl('strip', STRIP, rr + 0.03, rr + 0.03, 0.14, rx, rh - 0.3, rz, 'light strip', { n: 18 });
    k.cyl('glow', '#7cf0d8', rr + 0.02, rr + 0.02, 0.1, rx, 2.2, rz, 'reactor glow band', { n: 18 });
    k.box('iron', '#7c828a', 1.3, 2.0, 0.3, rx - 0.6, 1.0, rz - rr + 0.1, 'hatch');
    k.solid('containment', rx, rz, 2 * rr * 0.9, 2 * rr * 0.9, null, rh + rr);
    // the turbine hall: a long low block with a metal roof and windows, joining them
    const hx0 = -W / 2 + 0.6, hx1 = rx - rr - 0.1, hz = -D / 2 + 2.3, hd = 3.4;
    k.col('panel', '#dad8d2', hx1 - hx0, 0, 4.2, hd, (hx0 + hx1) / 2, hz, 'turbine hall');
    k.col('steel', GRAPHITE, hx1 - hx0 + 0.3, 4.2, 4.45, hd + 0.3, (hx0 + hx1) / 2, hz, 'roof', { top: ['metalroof', ROOF] });
    k.box('pane', GLASS, hx1 - hx0 - 1.2, 0.9, 0.06, (hx0 + hx1) / 2, 3.2, hz - hd / 2 - 0.04, 'window glass');
    k.box('rollerdoor', '#b4bac0', 2.4, 2.8, 0.08, hx0 + 1.6, 1.4, hz - hd / 2 - 0.05, 'roller door');
    k.solid('turbine hall', (hx0 + hx1) / 2, hz, hx1 - hx0 + 0.3, hd + 0.3, null, 4.45);
    // pipes: from the hall round to the tower
    for (const [a, b] of [[[hx0 + 3.6, 2.8, hz + hd / 2], [hx0 + 3.6, 2.8, tz - rb - 0.2]], [[hx0 + 4.4, 2.2, hz + hd / 2], [hx0 + 4.4, 2.2, tz - rb - 0.2]]]) {
      k.rod('steel', '#a6aeb6', a, b, 0.22, 'pipe', 8);
      for (const t of [0.3, 0.7]) k.col('steel', GRAPHITE, 0.14, 0, a[1], 0.14, a[0], a[2] + (b[2] - a[2]) * t, 'pipe post');
    }
    k.solid('pipes', hx0 + 4.0, (hz + hd / 2 + tz - rb) / 2, 1.4, Math.max(0.5, tz - rb - hz - hd / 2), null, 3.1);
    return [[tx, Ht + 0.5, tz], [tx + 0.8, Ht + 0.5, tz - 0.6]];
  },

  /** The sun plant: four rows of tilted solar panels on posts, facing the street, and an inverter shed with a fan and a
   *  light strip at the front corner. */
  sunplant(k, W, D, h, R) {
    k.col('cobble-river', '#d8d6d0', W - 0.4, -0.05, 0.03, D - 0.4, 0, 0, 'gravel', { top: ['cobble-river', '#d8d6d0'] });
    const rows = 4, x0 = -W / 2 + 0.7, x1 = W / 2 - 0.7, z0 = -D / 2 + 3.4, z1 = D / 2 - 0.9, pd = 1.7, tilt = 0.5;
    for (let i = 0; i < rows; i++) {
      const z = z0 + (z1 - z0) * (i + 0.5) / rows, len = x1 - x0, y = 1.25;
      k.box('steel', GRAPHITE, len, 0.08, pd, (x0 + x1) / 2, y, z, 'solar panel', { r: [-tilt, 0, 0], top: ['solar', '#ffffff'] });
      k.box('steel', '#c8ced2', len + 0.05, 0.05, 0.06, (x0 + x1) / 2, y - Math.sin(tilt) * pd / 2 + 0.02, z - Math.cos(tilt) * pd / 2, 'panel rail');
      for (let j = 0; j < 4; j++) {
        const x = x0 + 0.6 + (len - 1.2) * j / 3;
        k.col('steel', GRAPHITE, 0.1, 0, y + 0.3, 0.1, x, z + 0.4, 'panel post');
        k.col('steel', GRAPHITE, 0.1, 0, y - 0.3, 0.1, x, z - 0.45, 'panel post');
      }
      k.solid('solar row', (x0 + x1) / 2, z, len, pd * Math.cos(tilt) + 0.1, null, y + Math.sin(tilt) * pd / 2 + 0.05);
    }
    // the inverter shed (front left) and a cable trough to the rows
    const sx = -W / 2 + 2.2, sz = -D / 2 + 1.5;
    k.col('panel', '#e4e2dc', 3.2, 0, 2.8, 2.2, sx, sz, 'inverter shed');
    k.col('steel', GRAPHITE, 3.5, 2.8, 3.0, 2.5, sx, sz, 'roof');
    k.box('rollerdoor', '#c4cad0', 1.4, 2.1, 0.06, sx + 0.5, 1.05, sz - 1.13, 'shed door');
    k.box('strip', STRIP, 2.8, 0.06, 0.05, sx, 2.6, sz - 1.14, 'light strip');
    k.cyl('steel', '#9aa2aa', 0.45, 0.45, 0.1, sx - 1.1, 1.8, sz - 1.12, 'fan', { n: 12, r: [PI / 2, 0, 0] });
    k.solid('inverter shed', sx, sz, 3.5, 2.5, null, 3.0);
    for (let i = 0; i < 3; i++) k.box('steel', '#3a7a8a', 0.8, 1.2, 0.5, W / 2 - 1.3 - i * 1.0, 0.6, -D / 2 + 1.0, 'battery cabinet');
    for (let i = 0; i < 3; i++) k.box('glow', '#7cff9a', 0.1, 0.1, 0.04, W / 2 - 1.3 - i * 1.0, 1.0, -D / 2 + 0.74, 'cabinet light');
    k.solid('battery cabinets', W / 2 - 2.3, -D / 2 + 1.0, 2.9, 0.6, null, 1.2);
    k.box('concrete', CONC_D, 0.4, 0.2, z1 - sz - 1.0, sx + 1.8, 0.1, (sz + 1.0 + z1) / 2, 'cable trough');
    return [];
  },

  /** The star furnace: a fusion dome on a drum ringed by three tilted steel rings on pylons, a gold glowing band round its
   *  waist and a glowing crown on top. */
  starfurnace(k, W, D, h, R) {
    const cz = 0.2, rd = 3.4, Hd = 3.0;
    k.cyl('concrete', CONC_D, 5.5, 5.6, 0.5, 0, 0.25, cz, 'plinth', { n: 24 });
    k.cyl('concrete', '#e2e0da', 4.2, 4.4, 0.4, 0, 0.7, cz, 'plinth', { n: 24 });
    k.cyl('panel', '#e8e8ec', rd, rd + 0.3, Hd - 0.9, 0, 0.9 + (Hd - 0.9) / 2, cz, 'furnace drum', { n: 20 });
    k.sphere('metalroof', '#dfe2ea', rd, 0, Hd, cz, 'furnace dome', { half: true, n: 20, rings: 7 });
    k.cyl('glow', '#ffd27a', rd + 0.05, rd + 0.05, 0.45, 0, Hd - 0.25, cz, 'furnace glow band', { n: 20 });
    k.cyl('glow', '#fff2c8', 0.55, 0.75, 0.6, 0, Hd + rd + 0.15, cz, 'furnace crown', { n: 12 });
    k.torus('steel', GRAPHITE, 0.9, 0.12, 0, Hd + rd - 0.05, cz, 'crown ring', { n: 14, seg: 4 });
    // three tilted rings round the dome, each held by two pylons
    const Rr = 4.9;
    [[0.32, 0], [-0.32, PI / 3], [0.0, 2 * PI / 3]].forEach(([tilt, yaw], i) => {
      k.torus('steel', i === 2 ? '#b8c0ca' : '#9aa4b0', Rr, 0.18, 0, Hd + 0.4 + i * 0.25, cz, 'furnace ring', { n: 28, seg: 5, r: [tilt, yaw, 0] });
      k.torus('glow', '#ffcf6a', Rr - 0.2, 0.07, 0, Hd + 0.4 + i * 0.25, cz, 'ring glow', { n: 28, seg: 3, r: [tilt, yaw, 0] });
    });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.26, x = Math.sin(a) * (Rr + 0.1), z = cz + Math.cos(a) * (Rr + 0.1); k.col('steel', GRAPHITE, 0.32, 0, Hd + 0.6, 0.32, x, z, 'ring pylon', { site: 'frame' }); k.solid('ring pylon', x, z, 0.4, 0.4, null, Hd + 0.6); }
    k.box('door', '#4a5560', 1.3, 2.0, 0.1, 0, 1.9, cz - rd - 0.1, 'door');
    k.box('strip', STRIP, 1.6, 0.06, 0.06, 0, 3.0, cz - rd - 0.16, 'light strip');
    k.solid('furnace', 0, cz, 2 * rd, 2 * rd, null, Hd + rd + 0.5);
    k.solid('plinth', 0, cz, 8.4, 8.4, null, 0.9);
    return [];
  },

  /** The missile silo wonder: a heavy raised concrete pad, a round blast hatch in a hazard ring, a tall service gantry
   *  with arms over the hatch, warning lights on the pad's corners and the gantry. */
  startower(k, W, D, h, R) {
    const { hx, hz, top } = silo(k, W, D, true);
    // the service gantry (left of the hatch): a tall braced tower, two arms over the hatch, red lights
    const gx = -W / 2 + 1.7, gz = hz, Hg = 19;
    lattice4(k, gx, gz, top, 1.0, 0.75, Hg - top, 2.2, '#c8524a', 'gantry');
    for (const y of [Hg * 0.45, Hg * 0.75]) {
      k.box('steel', '#c8524a', 3.4, 0.4, 0.8, gx + 1.9, y, gz, 'gantry arm', { site: 'frame' });
      k.box('steel', '#3a3f46', 0.6, 0.6, 0.9, gx + 3.4, y - 0.4, gz, 'arm clamp', { site: 'frame' });
    }
    k.col('steel', '#3a3f46', 2.4, Hg, Hg + 0.3, 2.4, gx, gz, 'gantry deck', { site: 'frame' });
    k.box('glow', '#ff3b30', 0.36, 0.36, 0.36, gx, Hg + 0.55, gz, 'warning light');
    for (const y of [Hg * 0.45, Hg * 0.75]) k.box('glow', '#ff3b30', 0.24, 0.24, 0.24, gx + 3.55, y + 0.1, gz, 'warning light');
    k.solid('gantry', gx, gz, 2.2, 2.2, null, Hg + 0.3);
    // the rocket rising out of the open shaft: a white body, dark bands, fins, a red nose
    const mb = 5.6;
    k.cyl('steel', '#ecebe8', 1.15, 1.2, mb, hx, top + mb / 2, hz, 'missile', { n: 16 });
    for (const y of [1.2, mb - 0.8]) k.cyl('steel', '#2c2e32', 1.18, 1.18, 0.32, hx, top + y, hz, 'missile band', { n: 16 });
    k.cone('steel', '#c8524a', 1.15, 2.8, hx, top + mb + 1.4, hz, 'missile nose', { n: 16 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; k.box('steel', '#c8524a', 0.12, 1.6, 1.0, hx + Math.sin(a) * 1.5, top + 1.0, hz + Math.cos(a) * 1.5, 'missile fin', { r: [0, r3(a), 0] }); }
    k.solid('missile', hx, hz, 2.4, 2.4, top, top + mb + 2.8);
    return [];
  },

  /** The Rift Engine (upgraded from the silo): the same pad and hatch, a great upright ring frame on two buttress pylons
   *  over it, a dark glowing core in the ring, an inner glowing ring and floating shards. */
  riftengine(k, W, D, h, R) {
    const { hx, hz, top } = silo(k, W, D);
    const cy = top + 5.9, Rr = 4.0;
    k.torus('iron', '#3a3448', Rr, 0.55, hx, cy, hz, 'rift ring', { n: 28, seg: 6, r: [PI / 2, 0, 0] });
    k.torus('glow', '#b48cff', Rr - 0.55, 0.12, hx, cy, hz, 'rift inner glow', { n: 28, seg: 4, r: [PI / 2, 0, 0] });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.box('steel', '#8a7fa4', 0.7, 0.6, 1.3, hx + Math.cos(a) * Rr, cy + Math.sin(a) * Rr, hz, 'ring clamp', { r: [0, 0, r3(a)] }); }
    for (const sx of [-1, 1]) {
      const x = hx + sx * (Rr + 0.1);
      k.profile('iron', '#4a4458', [[-0.9, 0], [0.9, 0], [0.4, cy - 0.6], [-0.4, cy - 0.6]].map(([u, v]) => [u, v - top]), 1.6, x, top, hz, 'z', 'ring pylon', { site: 'frame' });
      k.box('glow', '#b48cff', 0.12, cy - top - 1.6, 0.12, x - sx * 0.55, (cy + top) / 2 - 0.3, hz - 0.82, 'pylon glow');
      k.solid('ring pylon', x, hz, 1.8, 1.8, top, cy - 0.4);
    }
    k.sphere('glow', '#4a1f8a', 1.9, hx, cy, hz, 'rift core', { n: 16, rings: 8 });
    k.sphere('glow', '#e6d4ff', 0.7, hx, cy, hz - 1.4, 'rift spark', { n: 10, rings: 5 });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.4, rr = 2.7; k.box('glow', '#9a6cff', 0.34, 0.7, 0.2, hx + Math.cos(a) * rr, cy + Math.sin(a) * rr, hz, 'rift shard', { r: [0.3, 0.5, r3(a)] }); }
    k.solid('rift ring', hx, hz, 2 * Rr + 1.1, 1.4, cy - Rr - 0.6, cy + Rr + 0.6);
    return [];
  },

  /** A power plant yard (Steam Age on): a fenced concrete pad with two transformers, a lattice pylon carrying the lines
   *  away, cable drums and a switch cabinet — ground ready for a plant. */
  plantyard(k, W, D, h, R) {
    const x0 = -W / 2 + 0.5, x1 = W / 2 - 0.5, z0 = -D / 2 + 0.5, z1 = D / 2 - 0.5;
    for (const [ax, az, bx, bz] of [[x0, z0, x0, z1], [x0, z1, x1, z1], [x1, z1, x1, z0], [x1, z0, x0 + 4.2, z0]]) fence(k, ax, az, bx, bz, 2.0);
    for (const [x, z] of [[x0 + 3.0, z1 - 2.6], [x0 + 6.4, z1 - 2.6]]) {
      k.col('concrete', CONC_D, 2.6, 0, 0.3, 2.0, x, z, 'transformer pad');
      k.col('steel', '#7a8a7a', 1.8, 0.3, 2.3, 1.3, x, z, 'transformer');
      for (const s of [-1, 1]) for (let j = 0; j < 4; j++) k.box('steel', '#6a7a6a', 0.06, 1.6, 1.0, x + s * (0.95 + j * 0.0), 1.2, z, 'transformer fin');
      for (const dx of [-0.5, 0, 0.5]) { k.cyl('steel', '#c8b8a0', 0.08, 0.12, 0.7, x + dx, 2.65, z, 'insulator', { n: 6 }); }
      k.solid('transformer', x, z, 2.6, 2.0, null, 3.0);
    }
    lattice4(k, x1 - 1.6, z1 - 1.6, 0, 1.1, 0.35, 11, 1.8, '#8a9298', 'pylon');
    for (const y of [8.4, 10.2]) k.box('steel', '#8a9298', 4.2, 0.18, 0.2, x1 - 1.6, y, z1 - 1.6, 'pylon arm', { site: 'frame' });
    k.solid('pylon', x1 - 1.6, z1 - 1.6, 2.4, 2.4, null, 11);
    for (const [x, z] of [[x0 + 2.2, z0 + 3.2], [x0 + 3.6, z0 + 2.4]]) { k.cyl('planks', '#d8b890', 0.75, 0.75, 0.8, x, 0.75, z, 'cable drum', { n: 12, r: [PI / 2, 0.4, 0] }); k.solid('cable drum', x, z, 1.6, 1.6, null, 1.5); }
    k.col('steel', '#3a6a7a', 1.4, 0, 1.9, 0.7, x1 - 2.0, z0 + 1.4, 'switch cabinet');
    k.box('glow', '#7cff9a', 0.12, 0.12, 0.04, x1 - 2.3, 1.5, z0 + 1.03, 'cabinet light');
    k.solid('switch cabinet', x1 - 2.0, z0 + 1.4, 1.4, 0.7, null, 1.9);
    return [];
  },
};

/** the silo's pad and hatch (startower, riftengine): a raised chamfered pad, a round hatch in a striped ring, corner lights */
function silo(k, W, D, open = false) {
  const top = 1.1, pw = W - 0.5, hx = 0.8, hz = 0.3;
  k.profile('concrete', '#c8c6be', [[-pw / 2, 0], [pw / 2, 0], [pw / 2 - 0.5, top], [-pw / 2 + 0.5, top]], D - 0.5, 0, 0, 0, 'x', 'silo pad', { top: ['concrete', '#bcbab4'] });
  k.solid('silo pad', 0, 0, pw, D - 0.5, null, top);
  // the hatch: a striped ring, two leaves (one swung up a little), the seam
  const n = 16, rr = 3.5;
  for (let i = 0; i < n; i++) { const a = i / n * TAU; k.box('steel', i % 2 ? YELLOW : BLACK, 1.36, 0.06, 0.6, hx + Math.sin(a) * rr, top + 0.03, hz + Math.cos(a) * rr, 'hatch ring', { r: [0, r3(a), 0] }); }
  k.cyl('concrete', '#a8a6a0', 3.05, 3.15, 0.3, hx, top + 0.15, hz, 'hatch rim', { n: 20 });
  if (open) {
    // the shaft open: dark inside, the two leaves swung up on their hinges
    k.cyl('steel', '#1e2024', 2.6, 2.6, 0.06, hx, top + 0.31, hz, 'silo shaft', { n: 20 });
    for (const sx of [-1, 1]) {
      const phi = 1.15, hx0 = hx + sx * 2.75;
      k.box('steel', '#8a929a', 2.7, 0.32, 5.0, hx0 - sx * Math.cos(phi) * 1.35, top + 0.3 + Math.sin(phi) * 1.35, hz, 'blast hatch', { r: [0, 0, r3(sx * -phi)] });
      for (const dz of [-1.6, 0, 1.6]) k.box('steel', '#5e646c', 2.5, 0.12, 0.3, hx0 - sx * Math.cos(phi) * 1.35 - sx * Math.sin(phi) * 0.2, top + 0.3 + Math.sin(phi) * 1.35 + Math.cos(phi) * 0.2, hz + dz, 'hatch rib', { r: [0, 0, r3(sx * -phi)] });
      k.box('steel', '#3a3f46', 0.6, 0.6, 5.2, hx0, top + 0.4, hz, 'hatch hinge');
    }
  } else {
    k.cyl('steel', '#7c848c', 2.95, 3.0, 0.3, hx, top + 0.3, hz, 'blast hatch', { n: 20 });
    k.box('steel', '#3a3f46', 5.9, 0.08, 0.22, hx, top + 0.46, hz, 'hatch seam');
    for (const sx of [-1, 1]) k.box('steel', '#5e646c', 0.9, 0.5, 1.8, hx + sx * 1.6, top + 0.6, hz, 'hatch hinge');
  }
  // the pad's edge: a step, corner warning lights
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.col('steel', '#3a3f46', 0.3, top, top + 0.7, 0.3, sx * (pw / 2 - 1.0), sz * ((D - 0.5) / 2 - 1.0), 'light post'); k.box('glow', '#ffa030', 0.34, 0.3, 0.34, sx * (pw / 2 - 1.0), top + 0.85, sz * ((D - 0.5) / 2 - 1.0), 'warning light'); }
  k.box('strip', STRIP, pw - 1.4, 0.07, 0.06, 0, top - 0.45, -(D - 0.5) / 2 + 0.26, 'light strip');
  return { hx, hz, top };
}

/** a lightning coil: a tall wound column on a base, a torus at its head and a glowing ball (towers.js shares it) */
export function coil(k, x, y, z, H, r, R, glow = '#b9a6ff', tag = 'coil') {
  k.cyl('concrete', '#c8c6c0', r * 1.6, r * 1.9, 0.5, x, y + 0.25, z, tag + ' base', { n: 10 });
  k.cyl('steel', '#b87a3a', r, r * 1.08, H, x, y + 0.5 + H / 2, z, tag + ' winding', { n: 10 });
  const bands = Math.max(3, Math.round(H / 0.45));
  for (let i = 0; i < bands; i++) k.cyl('steel', '#8a5a2a', r * 1.12, r * 1.12, 0.08, x, y + 0.6 + (H - 0.2) * (i + 0.5) / bands, z, tag + ' band', { n: 10 });
  k.torus('steel', '#c8ccd2', R, R * 0.28, x, y + 0.5 + H + R * 0.2, z, tag + ' torus', { n: 18, seg: 6 });
  k.sphere('glow', glow, R * 0.42, x, y + 0.5 + H + R * 0.62, z, tag + ' ball', { n: 10, rings: 5 });
}

/** a steel mesh fence from a to b (posts, two rails, the mesh) */
function fence(k, ax, az, bx, bz, h) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.5)), yaw = Math.atan2(bx - ax, bz - az);
  for (let i = 0; i <= n; i++) { const t = i / n; k.col('steel', GRAPHITE, 0.08, 0, h, 0.08, ax + (bx - ax) * t, az + (bz - az) * t, 'fence post'); }
  k.box('steel', '#a8b0b8', 0.03, h - 0.2, L, (ax + bx) / 2, h / 2, (az + bz) / 2, 'fence mesh', { r: [0, r3(yaw), 0] });
  k.box('steel', GRAPHITE, 0.06, 0.06, L, (ax + bx) / 2, h, (az + bz) / 2, 'fence rail', { r: [0, r3(yaw), 0] });
  k.solid('fence', (ax + bx) / 2, (az + bz) / 2, 0.1, L, null, h, yaw);
}

/** The late era looks (Crownmarch R9; README "Crownmarch R9"): house-spec fields for plain buildings, the town hall and the two
 *  late house tiers — [name, fields]. The Steam Age is brick (stones.brick) under metal / lead roofs with chimneys; the
 *  Lightning Age is the frontier prefab look (light strips). */
export const ERA_LOOKS = [
  ['Steam Age building', { cells: [3, 2], storeys: 2, style: 'stone', stone: 'brick', roofKind: 'metal', chimney: true }],
  ['Steam Age town hall', { kind: 'townhall', style: 'stone', stone: 'brick', roofKind: 'metal', storeys: 3 }],
  ['Villa (Steam Age house)', { cells: [2, 2], storeys: 4, style: 'stone', stone: 'brick', roofKind: 'leadslate', roofShape: 'mansard', chimney: true }],
  ['Lightning Age building', { cells: [3, 2], storeys: 2, style: 'prefab', roofShape: 'flat' }],
  ['Civic hall (town hall)', { frontier: 'civic-hall' }],
  ['Mansion (block of flats)', { cells: [2, 2], storeys: 5, frontier: 'flats' }],
];

export const LATE_IDS = Object.freeze(Object.keys(B));
/** Is this house a late-age landmark (styles.json landmarks[kind].late)? */
export const isLate = (h, S) => !!(h.kind && S.landmarks?.[h.kind]?.late && B[S.landmarks[h.kind].late]);

/** the drawing (local, y from the floor) + colliders (local) of one late building, cached per house record */
const CACHE = new WeakMap();
function draw(h, S) {
  if (CACHE.has(h)) return CACHE.get(h);
  const id = S.landmarks[h.kind].late, k = lateKit(), R = rngFor(h.seed, 'late:' + id);
  const W = h.w, D = h.d, foot = (h.baseY ?? h.floorY - 0.3) - h.floorY;
  slab(k, W, D, foot, id === 'lighttower' ? 'concrete' : 'concrete');
  const smoke = B[id](k, W, D, h, R) || [];
  const out = { k, smoke, foot };
  CACHE.set(h, out);
  return out;
}

/** Describe a late-age landmark (house frame; y = world height). */
export function describeLate(h, S, ctx = {}) {
  const { k, smoke } = draw(h, S), fy = h.floorY;
  const parts = k.parts.map(o => (o.s === 'tri' ? { ...o, pts: o.pts.map(q => [q[0], r3(q[1] + fy), q[2]]) } : { ...o, p: [o.p[0], r3(o.p[1] + fy), o.p[2]] }));
  return { parts, look: { style: h.style || S.landmarks[h.kind].style || 'stone', late: S.landmarks[h.kind].late, roof: 'metal' }, smoke: smoke.map(([x, y, z]) => [r3(x), r3(y + fy), r3(z)]), w: h.w, d: h.d };
}

/** The colliders of a late-age landmark (world frame): what it draws, solid from the plinth's foot. */
export function lateBoxes(h, S) {
  const { k } = draw(h, S), c = Math.cos(h.facing), s = Math.sin(h.facing), fy = h.floorY, base = h.baseY ?? fy - 0.3;
  return k.solids.map(b => ({ kind: b.kind, id: h.id, at: [r3(h.at[0] + b.x * c + b.z * s), r3(h.at[1] - b.x * s + b.z * c)], w: b.w, d: b.d, yaw: r3(h.facing + b.yaw), y0: r3(b.y0 == null ? base : b.y0 + fy), y1: r3(b.y1 + fy) }));
}

/** Triangles the generated parts make (= js/build.js's shapes; kit pieces are not counted). */
export function partTris(parts) {
  let n = 0;
  for (const p of parts) {
    if (p.s === 'box') n += 12;
    else if (p.s === 'cyl') { const k = p.n || 8; n += 2 * k + (p.rt > 0.001 ? k : 0) + (p.rb > 0.001 ? k : 0); }
    else if (p.s === 'cone') n += 3 * (p.n || 4);
    else if (p.s === 'quad' || p.s === 'tri') n += 2;
    else if (p.s === 'blob') n += 20;
    else if (p.s === 'prism') n += 2 * (p.pts.length - 2) + 2 * p.pts.length;
    else if (p.s === 'sphere') { const nn = p.n || 12, m = p.rings || 6; n += p.half ? nn * (2 * m - 1) : nn * (2 * m - 2); }
    else if (p.s === 'torus') n += 2 * (p.n || 16) * (p.seg || 6);
  }
  return n;
}
