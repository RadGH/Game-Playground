// Girderfall — a building from data. A blueprint is a list of modules (a steel or concrete frame, a walled house,
// a brick stack, loose parts); this turns it into parts (boxes of one material), the joints between parts that
// touch, glass panes and the dressing behind them. Pure: runs in node, in the worker and on the page.
//
//   expandBuilding(def) -> { id, name, role, parts, joints, panes, decor, bounds: { min, max }, height, mass }
//     part  { m, at: [x, y, z] (centre), size: [sx, sy, sz], rot?: [rx, ry, rz], tag, storey }
//     joint { a, b (part index; -1 = the ground), at: [x, y, z], area (m2), axis (0-2: the way the joint faces) }
//     pane  { host, other (part indexes it is glazed to), at, size, axis (the way it faces), storey }
//     decor { host, kind: 'light' | 'desk' | 'shelf', at, size }
const EPS = 0.03;
// pairs that touch but are not joined: floor slabs side by side, beams crossing, a slab's corner on a column (the column runs on
// through), and a skin wall against the frame beside and above it (it stands on the floor below)
const SKIP = new Set(['slab|slab', 'beam|beam', 'column|slab', 'slab|column', 'wall|column', 'column|wall', 'beam|wall', 'wall|beam']);

function rotAabb(size, rot) {
  if (!rot) return size.map(s => s / 2);
  const [rx, ry, rz] = rot, cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  // rotation matrix R = Ry * Rx * Rz (three's 'YXZ' order)
  const m = [cy * cz + sy * sx * sz, sy * sx * cz - cy * sz, sy * cx, cx * sz, cx * cz, -sx, cy * sx * sz - sy * cz, sy * sz + cy * sx * cz, cy * cx];
  const h = size.map(s => s / 2);
  return [0, 1, 2].map(r => Math.abs(m[r * 3]) * h[0] + Math.abs(m[r * 3 + 1]) * h[1] + Math.abs(m[r * 3 + 2]) * h[2]);
}
export const partBox = p => { const h = rotAabb(p.size, p.rot); return { min: p.at.map((c, i) => c - h[i]), max: p.at.map((c, i) => c + h[i]) }; };

const MODULES = {
  /** A column-and-beam frame: columns on a grid, beams between them under each floor, a floor slab per bay, a skin. */
  frame(mod, out) {
    const [ox, oz] = mod.at || [0, 0], [nx, nz] = mod.bays, [bx, bz] = mod.bay || [4, 4], n = mod.storeys, H = mod.height || 3.2;
    const cw = mod.columnWidth || 0.4, bd = mod.beamDepth || 0.32, bw = mod.beamWidth || 0.26, sl = mod.slab || 0.2;
    const cm = mod.column || 'steel', bm = mod.beam || cm, fm = mod.floor || 'concrete', skin = mod.skin || null, y0 = mod.base || 0;
    const colAt = new Map();
    for (let k = 0; k < n; k++) {
      const yb = y0 + k * H, top = yb + H;
      const open = (mod.open || []).includes(k);                  // an open storey: no skin (a car park, a lobby)
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        if (mod.skipColumn?.(i, j, k)) continue;
        const idx = out.part({ m: cm, at: [ox + i * bx, yb + (H - sl) / 2, oz + j * bz], size: [cw, H - sl, cw], tag: 'column', storey: k });
        colAt.set(`${i},${j},${k}`, idx);
        const below = colAt.get(`${i},${j},${k - 1}`);
        if (below != null) out.joint({ a: below, b: idx, at: [ox + i * bx, yb - sl / 2, oz + j * bz], area: cw * cw, axis: 1 });      // the column runs on through the floor
      }
      const edgeX = j => j === 0 || j === nz, edgeZ = i => i === 0 || i === nx;
      for (let i = 0; i < nx; i++) for (let j = 0; j <= nz; j++) {
        const b = out.part({ m: bm, at: [ox + i * bx + bx / 2, top - sl - bd / 2, oz + j * bz], size: [bx - cw, bd, bw], tag: 'beam', storey: k });
        if (edgeX(j) && skin && !open) out.skin(mod, skin, { host: b, other: colAt.get(`${i},${j},${k}`), at: [ox + i * bx + bx / 2, yb + (H - sl - bd) / 2, oz + j * bz + (j === 0 ? -1 : 1) * (cw / 2 - 0.06)], size: [bx - cw, H - sl - bd, 0], axis: 2, face: j === 0 ? -1 : 1, storey: k });
      }
      for (let i = 0; i <= nx; i++) for (let j = 0; j < nz; j++) {
        const b = out.part({ m: bm, at: [ox + i * bx, top - sl - bd / 2, oz + j * bz + bz / 2], size: [bw, bd, bz - cw], tag: 'beam', storey: k });
        if (edgeZ(i) && skin && !open) out.skin(mod, skin, { host: b, other: colAt.get(`${i},${j},${k}`), at: [ox + i * bx + (i === 0 ? -1 : 1) * (cw / 2 - 0.06), yb + (H - sl - bd) / 2, oz + j * bz + bz / 2], size: [0, H - sl - bd, bz - cw], axis: 0, face: i === 0 ? -1 : 1, storey: k });
      }
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const s = out.part({ m: fm, at: [ox + i * bx + bx / 2, top - sl / 2, oz + j * bz + bz / 2], size: [bx, sl, bz], tag: 'slab', storey: k, keep: 2 });
        if (mod.dress !== false && k < n - 1) out.dress(s, [ox + i * bx + bx / 2, top, oz + j * bz + bz / 2], [bx, bz], k * 31 + i * 7 + j * 3);
        if (mod.dress !== false) out.decor.push({ host: s, kind: 'light', at: [ox + i * bx + bx / 2, top - sl - 0.03, oz + j * bz + bz / 2], size: [bx * 0.55, 0.05, 0.3] });
      }
    }
  },
  /** A house of wall panels: four walls a storey high in panels, a floor per storey, a pitched or flat roof. */
  house(mod, out) {
    const [ox, oz] = mod.at || [0, 0], [w, d] = mod.size, n = mod.storeys || 1, H = mod.height || 2.8, t = mod.thick || 0.3;
    const wm = mod.wall || 'brick', fm = mod.floor || 'wood', rm = mod.roof || 'wood', y0 = mod.base || 0, pw = mod.panel || 2.2;
    const run = (len) => { const c = Math.max(1, Math.round(len / pw)); return { c, l: len / c }; };
    for (let k = 0; k < n; k++) {
      const yb = y0 + k * H, fl = 0.16;
      const X = run(w - t), Z = run(d - t);
      // pinwheel corners: each wall runs from its own corner to just short of the next
      for (let s = 0; s < 2; s++) for (let i = 0; i < X.c; i++) {
        const z = oz + (s ? d - t / 2 : t / 2), x = ox + (s ? t : 0) + X.l * (i + 0.5);
        const win = mod.windows !== false && X.c >= 2 && i % 2 === (s ? 0 : 1);
        MODULES.wallPanel(out, { m: wm, at: [x, yb, z], len: X.l, h: H - fl, t, axis: 0, win, face: s ? 1 : -1, storey: k });
      }
      for (let s = 0; s < 2; s++) for (let i = 0; i < Z.c; i++) {
        const x = ox + (s ? t / 2 : w - t / 2), z = oz + (s ? t : 0) + Z.l * (i + 0.5);
        const win = mod.windows !== false && Z.c >= 2 && i % 2 === 1;
        MODULES.wallPanel(out, { m: wm, at: [x, yb, z], len: Z.l, h: H - fl, t, axis: 2, win, face: s ? -1 : 1, storey: k });
      }
      // the floor above (or the ceiling under the roof): boards across the short way
      const fc = Math.max(1, Math.round(w / 2.4)), fl2 = w / fc;
      for (let i = 0; i < fc; i++) out.part({ m: fm, at: [ox + fl2 * (i + 0.5), yb + H - fl / 2, oz + d / 2], size: [fl2, fl, d], tag: 'floor', storey: k, keep: 4 });
    }
    const top = y0 + n * H;
    if (mod.pitch !== 0) {
      const rise = mod.pitch || 1.6, half = d / 2 + 0.35, len = Math.hypot(half, rise), ang = Math.atan2(rise, half), th = 0.14;
      const rc = Math.max(1, Math.round(w / 2.6)), rl = (w + 0.5) / rc;
      for (let s = -1; s <= 1; s += 2) for (let i = 0; i < rc; i++) {
        const cz = oz + d / 2 + s * (half / 2 - 0.02), cy = top + rise / 2 + th * 0.6;
        out.part({ m: rm, at: [ox - 0.25 + rl * (i + 0.5), cy, cz], size: [rl, th, len], rot: [s * ang, 0, 0], tag: 'roof', storey: n, keep: 3 });
      }
    }
  },
  wallPanel(out, { m, at, len, h, t, axis, win, face, storey }) {
    const size = axis === 0 ? [len, h, t] : [t, h, len];
    if (!win || len < 1.6) return out.part({ m, at: [at[0], at[1] + h / 2, at[2]], size, tag: 'wall', storey });
    // a panel with a window: a sill block, a lintel block, and a pane between two piers
    const sill = Math.min(0.9, h * 0.32), lint = Math.min(0.6, h * 0.22), ww = Math.min(1.3, len - 0.9), pier = (len - ww) / 2, wh = h - sill - lint;
    const P = (off, y, l, hh) => out.part({ m, at: axis === 0 ? [at[0] + off, at[1] + y, at[2]] : [at[0], at[1] + y, at[2] + off], size: axis === 0 ? [l, hh, t] : [t, hh, l], tag: 'wall', storey });
    const a = P(0, sill / 2, len, sill);
    P(-(ww + pier) / 2, sill + wh / 2, pier, wh); P((ww + pier) / 2, sill + wh / 2, pier, wh);
    const b = P(0, h - lint / 2, len, lint);
    out.panes.push({ host: a, other: b, at: [at[0], at[1] + sill + wh / 2, at[2]], size: axis === 0 ? [ww, wh, 0] : [0, wh, ww], axis: axis === 0 ? 2 : 0, face, storey });
  },
  /** A square brick stack: courses of four blocks laid pinwheel, so every block laps the ones below. */
  stack(mod, out) {
    const [ox, oz] = mod.at || [0, 0], S = mod.side || 2.4, t = mod.thick || 0.55, ch = mod.course || 1.2, n = Math.round(mod.height / ch), m = mod.material || 'brick', taper = mod.taper || 0, y0 = mod.base || 0;
    for (let k = 0; k < n; k++) {
      const s = S - taper * k, L = s - t, o = (s - t) / 2, y = y0 + ch * (k + 0.5), flip = k % 2 ? -1 : 1;
      const row = [[-t / 2 * flip, -o, L, t], [o, -t / 2 * flip, t, L], [t / 2 * flip, o, L, t], [-o, t / 2 * flip, t, L]];
      for (const [x, z, sx, sz] of row) out.part({ m, at: [ox + x, y, oz + z], size: [sx, ch, sz], tag: 'block', storey: k, keep: 3 });
    }
  },
  /** Loose parts, as listed. */
  parts(mod, out) { for (const p of mod.parts) out.part({ tag: 'part', storey: 0, ...p, at: [p.at[0] + (mod.at?.[0] || 0), p.at[1], p.at[2] + (mod.at?.[1] || 0)] }); },
};

export function expandBuilding(def) {
  const parts = [], joints = [], panes = [], decor = [];
  const out = {
    decor, panes,
    part(p) { parts.push({ rot: null, keep: 6, ...p }); return parts.length - 1; },
    joint(j) { joints.push({ ...j, fixed: true }); },
    /** The skin of one bay: glass rides its beam; a solid skin is a wall panel of its own. */
    skin(mod, skin, s) {
      if (s.other == null) return;
      if (skin === 'glass') return panes.push({ host: s.host, other: s.other, at: s.at, size: s.size, axis: s.axis, face: s.face, storey: s.storey });
      const t = 0.22, size = s.axis === 2 ? [s.size[0], s.size[1], t] : [t, s.size[1], s.size[2]];
      // a solid skin stands on the edge of the floor, just inside the grid line (glass hangs outside it)
      const at = [...s.at]; at[s.axis] += -s.face * ((mod.columnWidth || 0.4) / 2 - 0.06) - s.face * t / 2;
      // every other bay of a solid skin gets a window
      const win = ((s.storey + Math.round(at[0] + at[2])) % 2 === 0) && mod.windows !== false;
      if (win) { MODULES.wallPanel(out, { m: skin, at: [at[0], at[1] - s.size[1] / 2, at[2]], len: s.axis === 2 ? s.size[0] : s.size[2], h: s.size[1], t, axis: s.axis === 2 ? 0 : 2, win: true, face: s.face, storey: s.storey }); return; }
      out.part({ m: skin, at, size, tag: 'wall', storey: s.storey, keep: 3 });
    },
    /** Desks and shelves on a floor (seen through the glass). */
    dress(host, at, [bx, bz], seed) {
      const r = n => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
      const n = 1 + Math.floor(r(1) * 2.4);
      for (let i = 0; i < n; i++) {
        const shelf = r(10 + i) < 0.35;
        decor.push({ host, kind: shelf ? 'shelf' : 'desk', at: [at[0] + (r(20 + i) - 0.5) * (bx - 1.8), at[1] + (shelf ? 0.9 : 0.38), at[2] + (r(30 + i) - 0.5) * (bz - 1.8)], size: shelf ? [0.4, 1.8, 1.2] : [1.4, 0.76, 0.7] });
      }
    },
  };
  for (const mod of def.modules) {
    const make = MODULES[mod.kind];
    if (!make || mod.kind === 'wallPanel') throw new Error(`Unknown module "${mod.kind}" in building "${def.id}"`);
    make(mod, out);
  }
  if (!parts.length) throw new Error(`Building "${def.id}" has no parts`);
  // ---- joints where parts touch (the strongest few per part), and to the ground
  const boxes = parts.map(partBox), found = [];
  for (let a = 0; a < parts.length; a++) for (let b = a + 1; b < parts.length; b++) {
    const A = boxes[a], B = boxes[b], ov = [0, 0, 0]; let ok = true;
    for (let d = 0; d < 3 && ok; d++) { ov[d] = Math.min(A.max[d], B.max[d]) - Math.max(A.min[d], B.min[d]); if (ov[d] < -EPS) ok = false; }
    if (!ok || SKIP.has(`${parts[a].tag}|${parts[b].tag}`)) continue;
    const axis = ov[0] <= ov[1] && ov[0] <= ov[2] ? 0 : ov[1] <= ov[2] ? 1 : 2;
    const o = ov.map(v => Math.max(v, 0)), area = o[(axis + 1) % 3] * o[(axis + 2) % 3];
    if (area < 0.012 || ov[axis] > 0.45) continue;                 // an edge or a corner only / boxes that sit inside each other
    found.push({ a, b, area: Math.max(area, 0.09), axis, at: [0, 1, 2].map(d => (Math.max(A.min[d], B.min[d]) + Math.min(A.max[d], B.max[d])) / 2) });
  }
  found.sort((p, q) => q.area - p.area);
  const count = parts.map(() => 0);
  for (const j of joints) { count[j.a]++; count[j.b]++; }
  for (const j of found) {
    const A = parts[j.a], B = parts[j.b];
    // a slab hangs on two of its beams (more would only cost the solver); a wall standing on it is its own matter
    const slabBeam = (A.tag === 'slab' && B.tag === 'beam') || (A.tag === 'beam' && B.tag === 'slab'), slab = A.tag === 'slab' ? j.a : B.tag === 'slab' ? j.b : -1;
    if (slabBeam) { if (count[slab] >= parts[slab].keep) continue; count[slab]++; joints.push(j); continue; }
    if (slab >= 0) { const other = slab === j.a ? j.b : j.a; if (count[other] >= parts[other].keep) continue; count[other]++; joints.push(j); continue; }
    if (count[j.a] >= A.keep && count[j.b] >= B.keep) continue;
    joints.push(j); count[j.a]++; count[j.b]++;
  }
  parts.forEach((p, i) => { const bx = boxes[i]; if (bx.min[1] < 0.03) joints.push({ a: i, b: -1, at: [p.at[0], 0, p.at[2]], area: Math.max(0.02, (bx.max[0] - bx.min[0]) * (bx.max[2] - bx.min[2])), axis: 1, ground: true }); });
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const b of boxes) for (let d = 0; d < 3; d++) { min[d] = Math.min(min[d], b.min[d]); max[d] = Math.max(max[d], b.max[d]); }
  return { id: def.id, name: def.name || def.id, role: def.role || 'target', parts, joints, panes, decor, bounds: { min, max }, height: max[1] };
}

/** Every part reaches the ground through joints (nothing floats in a blueprint). Returns the indexes that do not. */
export function floating(b) {
  const adj = b.parts.map(() => []), seen = new Set(), queue = [];
  for (const j of b.joints) { if (j.b < 0) { if (!seen.has(j.a)) { seen.add(j.a); queue.push(j.a); } } else { adj[j.a].push(j.b); adj[j.b].push(j.a); } }
  while (queue.length) for (const n of adj[queue.pop()]) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  return b.parts.map((_, i) => i).filter(i => !seen.has(i));
}

/** Mass (kg) of a part of this material. */
export const partMass = (p, materials) => p.size[0] * p.size[1] * p.size[2] * materials[p.m].density;

/** What a joint between two materials holds: the weaker of the two, scaled by its area. */
export function jointStrength(ma, mb, area, materials, scale = 1) {
  const A = materials[ma].joint, B = mb ? materials[mb].joint : A, w = Math.sqrt(area);
  const steel = ma === 'steel' && (!mb || mb === 'steel');
  const twist = Math.min(A.twist, B.twist) * area * w * scale;
  return { pull: Math.min(A.pull, B.pull) * area * scale, slide: Math.min(A.slide, B.slide) * area * scale, twist, yield: steel ? twist * materials.steel.yield : 0, snap: steel ? materials.steel.snap : 0 };
}

/** How loaded a joint is: 0 = idle, 1 = at its limit. Pushing together never breaks a joint. */
export function jointLoad(str, { pull = 0, slide = 0, twist = 0 }) {
  return Math.max(0, pull) / str.pull + slide / str.slide + twist / str.twist;
}
/** What a loaded joint does: 'hold', 'bend' (steel past its yield: it gives and stays bent) or 'break'. */
export function jointFate(str, load, forces, bent = 0) {
  if (load >= 1 || (str.snap && bent >= str.snap)) return 'break';
  if (str.yield && forces.twist >= str.yield) return 'bend';
  return 'hold';
}
