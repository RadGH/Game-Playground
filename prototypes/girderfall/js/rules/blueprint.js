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
const SKIP = new Set(['slab|slab', 'beam|beam', 'column|slab', 'slab|column', 'wall|column', 'column|wall', 'beam|wall', 'wall|beam', 'deck|deck', 'brace|brace', 'brace|deck', 'deck|brace', 'post|deck', 'deck|post', 'plate|plate', 'terrace|terrace']);          // (R3: precast terrace units rest on their rakers, not on each other)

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
    // bands: a stone string course round the building at each floor; cornice: a deeper one along the top (decor riding
    // the edge beam of that bay; the end bays run on past the corner column so the band goes round it)
    const band = (host, along, i, count, [x, top, z], face, cornice) => {
      const len = (along === 0 ? bx : bz) + (i === 0 ? cw / 2 + 0.2 : 0) + (i === count - 1 ? cw / 2 + 0.2 : 0), shift = (i === count - 1 ? cw / 2 + 0.2 : 0) / 2 - (i === 0 ? cw / 2 + 0.2 : 0) / 2;
      const h = cornice ? 0.62 : 0.22, d = cornice ? 0.42 : 0.16, out1 = cw / 2 + d / 2 - 0.02, y = cornice ? top + 0.12 : top - sl / 2;
      const at = along === 0 ? [x + shift, y, z + face * out1] : [x + face * out1, y, z + shift];
      out.decor.push({ host, kind: 'shell', at, size: along === 0 ? [len, h, d] : [d, h, len] });
    };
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
        if (edgeX(j) && skin && (mod.bands || (mod.cornice && k === n - 1))) band(b, 0, i, nx, [ox + i * bx + bx / 2, top, oz + j * bz], j === 0 ? -1 : 1, k === n - 1 && mod.cornice);
      }
      for (let i = 0; i <= nx; i++) for (let j = 0; j < nz; j++) {
        const b = out.part({ m: bm, at: [ox + i * bx, top - sl - bd / 2, oz + j * bz + bz / 2], size: [bw, bd, bz - cw], tag: 'beam', storey: k });
        if (edgeZ(i) && skin && !open) out.skin(mod, skin, { host: b, other: colAt.get(`${i},${j},${k}`), at: [ox + i * bx + (i === 0 ? -1 : 1) * (cw / 2 - 0.06), yb + (H - sl - bd) / 2, oz + j * bz + bz / 2], size: [0, H - sl - bd, bz - cw], axis: 0, face: i === 0 ? -1 : 1, storey: k });
        if (edgeZ(i) && skin && (mod.bands || (mod.cornice && k === n - 1))) band(b, 2, j, nz, [ox + i * bx, top, oz + j * bz + bz / 2], i === 0 ? -1 : 1, k === n - 1 && mod.cornice);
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
    out.doorDone = false;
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
        const host = MODULES.wallPanel(out, { m: wm, at: [x, yb, z], len: X.l, h: H - fl, t, axis: 0, win, face: s ? 1 : -1, storey: k });
        // (R5, real sizes: a front door, 0.95 x 2.05 m, in the first solid panel of the ground floor, with a step)
        if (k === 0 && s === 0 && host != null && mod.door !== false && !out.doorDone && X.l >= 1.2 && H >= 2.4) { out.doorDone = true; out.decor.push({ host, kind: 'door', at: [x, yb + 1.05, z - t / 2 - 0.03], size: [0.95, 2.05, 0.06] }, { host, kind: 'trim', at: [x, yb + 2.14, z - t / 2 - 0.05], size: [1.15, 0.12, 0.1] }, { host, kind: 'shell', at: [x, yb + 0.09, z - t / 2 - 0.25], size: [1.4, 0.18, 0.5] }); }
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
      // (gable: how far the roof runs on past the end walls; a terrace's houses have none, so their roofs meet — R5)
      const gb = mod.gable ?? 0.25, rc = Math.max(1, Math.round(w / 2.6)), rl = (w + 2 * gb) / rc;
      for (let s = -1; s <= 1; s += 2) for (let i = 0; i < rc; i++) {
        const cz = oz + d / 2 + s * (half / 2 - 0.02), cy = top + rise / 2 + th * 0.6;
        out.part({ m: rm, at: [ox - gb + rl * (i + 0.5), cy, cz], size: [rl, th, len], rot: [s * ang, 0, 0], tag: 'roof', storey: n, keep: 3 });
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
      const ids = row.map(([x, z, sx, sz]) => out.part({ m, at: [ox + x, y, oz + z], size: [sx, ch, sz], tag: 'block', storey: k, keep: 3 }));
      // a clock tower: a lit dial on each face of this course, a dark bezel, hour marks and two hands (decor on the block)
      if (mod.clock && k === Math.round(n * mod.clock) - 1) {
        const D = Math.min(2.4, s * 0.72), ty = ch * 0.5;
        row.forEach(([x, z], f) => {
          const host = ids[f], axis = f % 2 ? 0 : 2, face = f === 0 || f === 3 ? -1 : 1, off = (axis === 2 ? Math.abs(z) : Math.abs(x)) + t / 2 + 0.04;
          const c = axis === 2 ? [ox, y + ty, oz + face * off] : [ox + face * off, y + ty, oz];
          const P = (u, v, w, hh, kind, dz = 0) => out.decor.push({ host, kind, at: axis === 2 ? [c[0] + u, c[1] + v, c[2] + face * dz] : [c[0] + face * dz, c[1] + v, c[2] + u], size: axis === 2 ? [w, hh, 0.06] : [0.06, hh, w] });
          P(0, 0, D, D, 'light');
          for (const [u, v, w, hh] of [[0, D / 2, D + 0.24, 0.12], [0, -D / 2, D + 0.24, 0.12], [-D / 2, 0, 0.12, D], [D / 2, 0, 0.12, D]]) P(u, v, w, hh, 'trim', 0.03);
          for (const [u, v] of [[0, D * 0.4], [D * 0.4, 0], [0, -D * 0.4], [-D * 0.4, 0]]) P(u, v, 0.1, 0.1, 'trim', 0.04);
          P(0, D * 0.17, 0.08, D * 0.36, 'trim', 0.06); P(face * (axis === 2 ? 1 : -1) * D * 0.12, 0, D * 0.26, 0.09, 'trim', 0.07);
        });
      }
    }
    if (mod.cap) {
      // the cap of a clock tower: a stone cornice, a stepped roof and a spire (real parts: they fall with it)
      const s = S - taper * (n - 1), top = y0 + ch * n, cm = mod.capMaterial || 'concrete';
      out.part({ m: cm, at: [ox, top + 0.2, oz], size: [s + 0.5, 0.4, s + 0.5], tag: 'block', storey: n, keep: 6 });
      [[0.95, 0.7], [0.68, 0.7], [0.42, 0.8]].reduce((yb, [k, hh]) => { out.part({ m: cm, at: [ox, yb + hh / 2, oz], size: [s * k, hh, s * k], tag: 'block', storey: n, keep: 4 }); return yb + hh; }, top + 0.4);
      out.part({ m: 'steel', at: [ox, top + 0.4 + 2.2 + 1.6, oz], size: [0.16, 3.2, 0.16], tag: 'spire', storey: n, keep: 2 });
    }
  },
  /** A high-rise: a floor plate a storey on a few big columns and a concrete core (few, big parts, so fifty storeys stay
   *  light to simulate), glass all round in panes of about three metres with dark trim between them, lit offices.
   *  size [w, d]; bays [nx, nz] (columns on that grid, edge only when `perimeter`); core [w, d] (0 = none); base (m).
   *  detail: how many storeys from the bottom are real parts; above them the tower is rigid segments of `segment`
   *  storeys each (one body, drawn floor by floor like the rest) that burst into their plates and columns when they
   *  are hit hard or blasted: that is how a 48-storey tower stays as cheap to simulate as a 12-storey one. */
  tower(mod, out) {
    const [ox, oz] = mod.at || [0, 0], [w, d] = mod.size, n = mod.storeys, H = mod.height || 3.4, t = mod.plate || 0.3, y0 = mod.base || 0;
    const detail = mod.detail ?? n, seg = mod.segment || 4;
    const [nx, nz] = mod.bays || [1, 1], cw = mod.columnWidth || 0.9, cm = mod.column || 'concrete', pm = mod.floor || 'concrete', skin = mod.skin === undefined ? 'glass' : mod.skin;
    const core = mod.core === undefined ? [w * 0.3, d * 0.3] : mod.core, inset = cw / 2 + 0.05, light = mod.light || 1;
    const px = i => ox + inset + (w - 2 * inset) * i / nx, pz = j => oz + inset + (d - 2 * inset) * j / nz;
    const grid = []; for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (!(mod.perimeter !== false && i > 0 && i < nx && j > 0 && j < nz)) grid.push([px(i), pz(j)]);
    let below = null, segNow = -1, segUnder = null;
    for (let k = 0; k < n; k++) {
      const yb = y0 + k * H, ch = H - t, cols = [], real = k < detail;
      let plate;
      if (real) {
        for (const [x, z] of grid) cols.push(out.part({ m: cm, at: [x, yb + ch / 2, z], size: [cw, ch, cw], tag: 'column', storey: k, keep: 4 }));
        if (core) out.part({ m: mod.coreMaterial || 'concrete', at: [ox + w / 2, yb + ch / 2, oz + d / 2], size: [core[0], ch, core[1]], tag: 'core', storey: k, keep: 4 });
        plate = out.part({ m: pm, at: [ox + w / 2, yb + H - t / 2, oz + d / 2], size: [w, t, d], tag: 'plate', storey: k, keep: 40, light, tie: mod.tie ?? 30 });
      } else {
        if ((k - detail) % seg === 0) {
          const c = Math.min(seg, n - k);
          segUnder = below;                   // (R5: the body under this segment: its glass cracks where the two bend apart)
          segNow = out.part({ m: pm, at: [ox + w / 2, yb + c * H / 2, oz + d / 2], size: [w, c * H, d], tag: 'segment', storey: k, keep: 4, light: (mod.segLight ?? 0.1) * light, tie: mod.tie ?? 30,
            inner: { n: c, H, t, cw, cm, core: core || null, cols: grid.map(([x, z]) => [x - ox - w / 2, z - oz - d / 2]) } });
        }
        plate = segNow; cols.push(segNow);
        // drawn floor by floor: columns, the core and the plate ride the segment
        for (const [x, z] of grid) out.decor.push({ host: plate, kind: 'shell', at: [x, yb + ch / 2, z], size: [cw, ch, cw] });
        if (core) out.decor.push({ host: plate, kind: 'shell', at: [ox + w / 2, yb + ch / 2, oz + d / 2], size: [core[0], ch, core[1]] });
        out.decor.push({ host: plate, kind: 'shell', at: [ox + w / 2, yb + H - t / 2, oz + d / 2], size: [w, t, d] });
      }
      if (skin === 'glass' && !(mod.open || []).includes(k)) {
        // (a pane in a rigid segment rides the segment; its `other` is the body under the segment, so the glass breaks
        // where the tower really bends, not when the whole segment tips — R5, the owner: "most all the glass breaks instantly")
        const other = real ? cols[0] : segUnder ?? segNow, gh = ch - 0.1;
        for (const [axis, len, face, fx] of [[2, w, -1, 0], [2, w, 1, 0], [0, d, -1, 0], [0, d, 1, 0]]) {
          const c = Math.max(1, Math.round(len / (mod.pane || 3.2))), pl = len / c;
          for (let i = 0; i < c; i++) {
            const along = -len / 2 + pl * (i + 0.5), at = axis === 2 ? [ox + w / 2 + along, yb + gh / 2, oz + (face < 0 ? 0.04 : d - 0.04)] : [ox + (face < 0 ? 0.04 : w - 0.04), yb + gh / 2, oz + d / 2 + along];
            out.panes.push({ host: plate, other, at, size: axis === 2 ? [pl - 0.12, gh, 0] : [0, gh, pl - 0.12], axis, face, storey: k, curtain: true });
            if (i > 0) out.decor.push({ host: plate, kind: 'trim', at: axis === 2 ? [at[0] - pl / 2, at[1], at[2]] : [at[0], at[1], at[2] - pl / 2], size: axis === 2 ? [0.12, gh, 0.16] : [0.16, gh, 0.12] });
          }
        }
      }
      // offices: lights under the plate above, desks on the plate below
      if (mod.dress !== false) {
        const lx = Math.max(2, Math.round(w / 5)), lz = Math.max(1, Math.round(d / 7));
        for (let i = 0; i < lx; i++) for (let j = 0; j < lz; j++) out.decor.push({ host: plate, kind: 'light', at: [ox + w * (i + 0.5) / lx, yb + ch - 0.04, oz + d * (j + 0.5) / lz], size: [w / lx * 0.6, 0.05, 0.3] });
        if (below != null && (real || k % 2 === 0)) for (const [qx, qz] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) out.dress(below, [ox + w * qx, yb, oz + d * qz], [w * 0.36, d * 0.36], k * 17 + qx * 9 + qz * 5);
      }
      below = plate;
    }
    // the crown of a high-rise: a parapet, corner fins that rise past the roof, a plant room, and a band of light round
    // the top (decor riding the top floor; nothing that bears load)
    if (mod.crown !== false && n >= 16 && below != null) {
      const top = y0 + n * H, cx = ox + w / 2, cz = oz + d / 2, fin = Math.min(9, 2 + n * 0.14);
      for (const [x, z, sx, sz] of [[cx, oz + 0.15, w, 0.3], [cx, oz + d - 0.15, w, 0.3], [ox + 0.15, cz, 0.3, d], [ox + w - 0.15, cz, 0.3, d]]) {
        out.decor.push({ host: below, kind: 'shell', at: [x, top + 0.7, z], size: [sx, 1.4, sz] });
        out.decor.push({ host: below, kind: 'light', at: [x, top + 1.46, z], size: [sx * 0.98 || 0.2, 0.1, sz * 0.98 || 0.2] });
      }
      for (const [x, z] of [[ox + 0.4, oz + 0.4], [ox + w - 0.4, oz + 0.4], [ox + 0.4, oz + d - 0.4], [ox + w - 0.4, oz + d - 0.4]]) out.decor.push({ host: below, kind: 'shell', at: [x, top + fin / 2, z], size: [0.8, fin, 0.8] });
      out.decor.push({ host: below, kind: 'shell', at: [cx, top + 1.6, cz], size: [w * 0.46, 3.2, d * 0.4] });
      out.decor.push({ host: below, kind: 'trim', at: [cx, top + 3.3, cz], size: [w * 0.5, 0.2, d * 0.44] });
    }
  },
  /** A round shell of blocks (a silo, a tank, a cooling tower): `sides` blocks a course, every other course turned half
   *  a block so they lap. radius, or profile [[share of the height, radius], ...] for a waist. */
  ring(mod, out) {
    const [ox, oz] = mod.at || [0, 0], n = mod.sides || 8, t = mod.thick || 0.5, ch = mod.course || 2, c = Math.max(1, Math.round(mod.height / ch)), m = mod.material || 'concrete', y0 = mod.base || 0;
    const rAt = s => { const p = mod.profile; if (!p) return mod.radius; for (let i = 1; i < p.length; i++) if (s <= p[i][0]) { const a = p[i - 1], b = p[i]; return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0] || 1); } return p[p.length - 1][1]; };
    for (let k = 0; k < c; k++) {
      // (a block is as long as its inner face: neighbours never overlap)
      const r = rAt((k + 0.5) / c), len = 2 * (r - t / 2) * Math.tan(Math.PI / n) - 0.03, turn = (k % 2) * Math.PI / n;
      for (let i = 0; i < n; i++) { const a = turn + i * 2 * Math.PI / n; out.part({ m, at: [ox + Math.cos(a) * r, y0 + ch * (k + 0.5), oz + Math.sin(a) * r], size: [t, ch, len], rot: [0, -a, 0], tag: 'block', storey: k, keep: 6, ...(mod.paint ? { paint: k === c - 1 && mod.paintTop ? mod.paintTop : mod.paint } : {}), ...(mod.light ? { light: mod.light } : {}) }); }
    }
    if (mod.lid) out.part({ m: mod.lid === true ? m : mod.lid, at: [ox, y0 + c * ch + 0.15, oz], size: [rAt(1) * 1.9, 0.3, rAt(1) * 1.9], tag: 'roof', storey: c, keep: 8 });
    if (mod.floor) out.part({ m: mod.floor === true ? m : mod.floor, at: [ox, y0 - 0.2, oz], size: [rAt(0) * 2.1, 0.4, rAt(0) * 2.1], tag: 'deck', storey: 0, keep: 12 });
  },
  /** A steel truss span along x (a bridge, a gantry, a long roof): two trusses with a deck of slabs between their lower
   *  chords. from [x, z], length, width, depth (of the truss), panels, base (height of the lower chord). */
  truss(mod, out) {
    const [ox, oz] = mod.at || [0, 0], L = mod.length, w = mod.width || 6, D = mod.depth || 4, n = mod.panels || Math.max(2, Math.round(L / 5)), y0 = mod.base || 0, s = mod.section || 0.34, pl = L / n;
    for (const z of [oz, oz + w]) {
      for (let i = 0; i < n; i++) {
        out.part({ m: 'steel', at: [ox + pl * (i + 0.5), y0, z], size: [pl - 0.04, s, s], tag: 'beam', storey: 0, keep: 8 });
        if (i > 0 && i < n - 1) out.part({ m: 'steel', at: [ox + pl * (i + 0.5), y0 + D, z], size: [pl - 0.04, s, s], tag: 'beam', storey: 1, keep: 8 });
        const up = i === 0 ? 1 : i === n - 1 ? -1 : (i % 2 ? 1 : -1), dl = Math.hypot(pl, D) - 0.3;
        out.part({ m: 'steel', at: [ox + pl * (i + 0.5), y0 + D / 2, z], size: [dl, s * 0.8, s * 0.8], rot: [0, 0, up * Math.atan2(D, pl)], tag: 'brace', storey: 0, keep: 8 });
      }
      for (let i = 1; i < n; i++) out.part({ m: 'steel', at: [ox + pl * i, y0 + D / 2, z], size: [s * 0.8, D - s, s * 0.8], tag: 'post', storey: 0, keep: 8 });
    }
    for (let i = 0; i <= n; i++) out.part({ m: 'steel', at: [ox + pl * i, y0, oz + w / 2], size: [s, s, w - s], tag: 'cross', storey: 0, keep: 8 });
    if (mod.deck !== false) for (let i = 0; i < n; i++) out.part({ m: mod.deck || 'wood', at: [ox + pl * (i + 0.5), y0 + s / 2 + 0.13, oz + w / 2], size: [pl - 0.03, 0.26, w - s - 0.04], tag: 'deck', storey: 0, keep: 4 });
  },
  /** Loose parts, as listed. */
  // (a part may carry decor riding on it: seats on a terrace unit, lamps on a floodlight head — R3)
  parts(mod, out) {
    const ox = mod.at?.[0] || 0, oz = mod.at?.[1] || 0;
    for (const { decor, ...p } of mod.parts) { const host = out.part({ tag: 'part', storey: 0, ...p, at: [p.at[0] + ox, p.at[1], p.at[2] + oz] }); for (const d of decor || []) out.decor.push({ host, kind: d.kind, at: [d.at[0] + ox, d.at[1], d.at[2] + oz], size: d.size }); }
  },
};

const turnOf = r => { const [x, y, z] = r || [0, 0, 0], cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z); return [[cy * cz + sy * sx * sz, sy * sx * cz - cy * sz, sy * cx], [cx * sz, cx * cz, -sx], [cy * sx * sz - sy * cz, sy * sz + cy * sx * cz, cy * cx]]; };   // (Ry Rx Rz, as the blueprint)
const near = (p, M, x) => { const d = x.map((v, i) => v - p.at[i]), q = [0, 1, 2].map(k => { const l = M[0][k] * d[0] + M[1][k] * d[1] + M[2][k] * d[2], h = p.size[k] / 2; return Math.max(-h, Math.min(h, l)); }); return [0, 1, 2].map(i => p.at[i] + M[i][0] * q[0] + M[i][1] * q[1] + M[i][2] * q[2]); };
/** The distance between two turned boxes (0 = they touch): closest points found by going back and forth. */
export function gap(a, b) { const A = turnOf(a.rot), B = turnOf(b.rot); let x = a.at, y = b.at; for (let i = 0; i < 400; i++) { const y2 = near(b, B, x), x2 = near(a, A, y2), m = Math.hypot(...x2.map((v, k) => v - x[k])); x = x2; y = y2; if (m < 1e-6) break; } return Math.hypot(...x.map((v, k) => v - y[k])); }
const slants = p => p.rot && Math.max(...p.size) > 3 && p.rot.some(v => Math.abs(v) > 0.01);

/** Where a part stands on the ground: under its middle, or for a long slanted one at its low end (under the middle, a cut near
 *  the foot left the top half anchored to the ground through the air: the floating headframe, R10). */
function footOf(p) {
  if (!slants(p)) return [p.at[0], 0, p.at[2]];
  const M = turnOf(p.rot), d = p.size.indexOf(Math.max(...p.size)); if (Math.abs(M[1][d]) < 0.3) return [p.at[0], 0, p.at[2]];     // (lying down, only turned)
  const k = (M[1][d] > 0 ? -1 : 1) * p.size[d] / 2; return [p.at[0] + M[0][d] * k, 0, p.at[2] + M[2][d] * k];
}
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
    // (a long slanted part's bounding box reaches far past it: a back leg was tied to every storey of its tower through the air,
    // and held it up with its feet cut off. No joint across a real gap; 1.1 m lets a chimney breast reach its roof. R10)
    if ((slants(parts[a]) || slants(parts[b])) && gap(parts[a], parts[b]) > 1.1) continue;
    // (a turned part's bounding box is bigger than the part: its joints are no bigger than its own cross-section)
    const turned = p => { if (!p.rot) return Infinity; const s = [...p.size].sort((x, y) => x - y); return s[0] * s[1] * (p.tag === 'block' ? 0.6 : 1); };
    const tie = Math.min(parts[a].tie || Infinity, parts[b].tie || Infinity, turned(parts[a]), turned(parts[b]));          // (big plates and segments hold by their columns, not by their whole face)
    found.push({ a, b, area: Math.min(Math.max(area, 0.09), tie), axis, at: [0, 1, 2].map(d => (Math.max(A.min[d], B.min[d]) + Math.min(A.max[d], B.max[d])) / 2) });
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
  parts.forEach((p, i) => { const bx = boxes[i]; if (bx.min[1] < 0.03) joints.push({ a: i, b: -1, at: footOf(p), area: Math.max(0.02, (bx.max[0] - bx.min[0]) * (bx.max[2] - bx.min[2])), axis: 1, ground: true }); });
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

/** Mass (kg) of a part of this material (`light`: a share of it, for big hollow plates). */
export const partMass = (p, materials) => p.size[0] * p.size[1] * p.size[2] * materials[p.m].density * (p.light || 1);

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
