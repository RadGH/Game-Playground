// Vehicle Kit — the painted atlas (PURE: no three.js, runs in Node and the browser). One 512 × 512 picture, 8 × 8 cells
// of 64 px, painted in code so nothing is ever untextured (lessons rule 77). A Codex paint-over replaces the picture cell
// for cell later (README "Codex paint-over list"): same grid, same cell ids, any size that is a multiple of 8.
//
//   paintAtlas(size = 512) → { size, data: Uint8Array RGBA (row 0 = v 0, the bottom), cells: CELLS }
//   cellUV(cell, u, v)     → [u, v] inside that cell (u, v in 0..1; a small pad keeps mip-maps from bleeding)
//   CELLS                  cell name → index
//
// Body paint cells are painted near-white with their wear: the vehicle's paint colour is a vertex tint (a swatch swap is a
// colour change, never a new picture). Everything else (chrome, glass, tyres, wood, canvas, lamps…) carries its own colour.
export const GRID = 8;
export const CELLS = Object.freeze({
  paint: 0, paint_worn: 1, chrome: 2, glass: 3, tread: 4, sidewall: 5, rim: 6, wood: 7,
  canvas: 8, rust: 9, mud: 10, headlamp: 11, taillamp: 12, grille: 13, seat: 14, dash: 15,
  steel: 16, lug: 17, plate: 18, galv: 19, slats: 20, wicker: 21, spokes: 22, rubber: 23,
  amber: 24, blade: 25, tines: 26, radiator: 27, engine: 28, panel: 29, hopper: 30, bars: 31,
  spoke_rim: 32, check: 33, tarp: 34, reverse: 35,
});

/** A small integer hash → 0..1 (same numbers everywhere). */
export function hash(x, y, s = 1) {
  let h = (x * 374761393 + y * 668265263 + s * 974634917) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth value noise in 0..1 at (x, y) with cell size `f` px. */
function vnoise(x, y, f, s) {
  const gx = Math.floor(x / f), gy = Math.floor(y / f), tx = x / f - gx, ty = y / f - gy;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const a = hash(gx, gy, s), b = hash(gx + 1, gy, s), c = hash(gx, gy + 1, s), d = hash(gx + 1, gy + 1, s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (A, B, t) => [mix(A[0], B[0], t), mix(A[1], B[1], t), mix(A[2], B[2], t)];

// Each painter: (u, v, px, py, C) → [r, g, b, a?]  u, v in 0..1 across the cell (v = 0 at the bottom); px, py in cell pixels.
const PAINT = {
  // glossy body paint, near white (tinted per vehicle): a soft top light, faint orange-peel, a few tiny chips
  paint: (u, v, px, py) => {
    const n = vnoise(px, py, 6, 3) * 0.05 + hash(px, py, 4) * 0.03;
    const chip = hash(px >> 1, py >> 1, 5) > 0.993 ? 0.82 : 1;
    const k = (0.9 + 0.07 * v + n) * chip;
    return [244 * k, 242 * k, 236 * k];
  },
  // the same paint, worn: rust freckles and a mud splash along the bottom quarter, faded on top
  paint_worn: (u, v, px, py) => {
    // the picture is stretched over long panels in any direction, so wear is small and even: faded patches, tiny rust
    // specks, fine scratches (mud comes from the vertex tint, which knows which way is down)
    const base = PAINT.paint(u, v, px, py), fade = vnoise(px, py, 9, 12);
    let c = mix3(base, [226, 222, 210], 0.35 * fade);
    if (hash(px, py, 11) > 0.985) c = mix3(c, [150, 86, 46], 0.7);
    if (Math.abs(((px * 0.7 + py * 0.3) % 23) - 11) < 0.4 && hash(px >> 3, py >> 3, 13) > 0.6) c = mix3(c, [255, 255, 250], 0.5);
    return c;
  },
  // chrome: horizon bands (sky above, dark ground line, warm floor) with a bright streak
  chrome: (u, v, px, py) => {
    const sky = [210, 222, 232], line = [70, 72, 80], floor = [170, 150, 120];
    let c = v > 0.55 ? mix3(line, sky, Math.min(1, (v - 0.55) / 0.3)) : mix3(floor, line, Math.min(1, (0.55 - v) / 0.12) > 0.5 ? 0.4 : 0.9);
    if (Math.abs(u - v * 0.4 - 0.25) < 0.05) c = mix3(c, [255, 255, 255], 0.7);
    const n = hash(px, py, 6) * 10;
    return c.map(x => clamp(x + n - 5));
  },
  // glass: cool dark blue-grey, lighter at the top, two diagonal reflection streaks
  glass: (u, v, px, py) => {
    let c = mix3([46, 62, 76], [120, 146, 164], v);
    const d = u + v * 0.6;
    if ((d > 0.42 && d < 0.5) || (d > 0.56 && d < 0.6)) c = mix3(c, [220, 232, 240], 0.55);
    return c.map(x => clamp(x + hash(px, py, 7) * 6 - 3));
  },
  // tyre tread (wraps the tyre: u round, v across): dark rubber, block tread with grooves
  tread: (u, v, px, py) => {
    const groove = Math.abs(v - 0.5) < 0.04 || ((px + (v > 0.5 ? 4 : 0)) % 8) < 2;
    const k = groove ? 18 : 40 + hash(px, py, 8) * 10;
    return [k, k, k + 2];
  },
  // tyre sidewall (a disc): rubber with a ring and a raised rim line
  sidewall: (u, v, px, py) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    const k = (Math.abs(r - 0.78) < 0.03 ? 62 : Math.abs(r - 0.92) < 0.02 ? 56 : 34) + hash(px, py, 9) * 8;
    return [k, k, k + 2];
  },
  // rim (a disc): painted steel wheel with a chrome hub cap and five nuts
  rim: (u, v, px, py) => {
    const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) * 2, a = Math.atan2(y, x);
    if (r < 0.32) { const k = 0.8 + 0.2 * (1 - r / 0.32) - (x + y) * 0.3; return [230 * k, 232 * k, 236 * k]; }
    const nut = [0, 1, 2, 3, 4].some(i => { const b = i * Math.PI * 0.4; return Math.hypot(x - Math.cos(b) * 0.22, y - Math.sin(b) * 0.22) < 0.035; });
    if (nut) return [90, 90, 96];
    const hole = r > 0.55 && r < 0.72 && Math.abs(((a / (Math.PI * 2) * 8) % 1 + 1) % 1 - 0.5) < 0.12;
    if (hole) return [40, 40, 44];
    const k = r > 0.95 ? 0.7 : 0.92 - 0.12 * r;
    return [238 * k, 234 * k, 226 * k];             // painted rim: tinted by the vehicle's second colour where asked
  },
  // wood planks running along u: four boards, grain, dark gaps, a nail at each end
  wood: (u, v, px, py, C) => {
    const board = Math.floor(v * 4), bv = (v * 4) % 1;
    if (bv < 0.06) return [60, 42, 28];
    const g = vnoise(px * 0.3, py * 3, 3, 20 + board) * 0.25 + Math.sin(px * 0.4 + board * 3 + vnoise(px, py, 8, 21) * 4) * 0.06;
    const k = 0.78 + g + hash(board, 0, 22) * 0.12;
    const nail = (px % (C - 6) < 3 && px > 1) && Math.abs(bv - 0.5) < 0.12;
    return nail ? [70, 66, 62] : [168 * k, 124 * k, 82 * k];
  },
  // canvas: woven beige-khaki with a seam
  canvas: (u, v, px, py) => {
    const weave = ((px + py) % 2) * 6 + ((px % 4 < 2) !== (py % 4 < 2) ? 4 : 0);
    const k = 0.9 + vnoise(px, py, 10, 25) * 0.12;
    const seam = Math.abs(u - 0.5) < 0.02 ? 0.82 : 1;
    return [(176 + weave) * k * seam, (162 + weave) * k * seam, (120 + weave) * k * seam];
  },
  rust: (u, v, px, py) => { const n = vnoise(px, py, 5, 30), m = hash(px, py, 31); return [120 + 60 * n + m * 14, 64 + 30 * n, 30 + 14 * m]; },
  mud: (u, v, px, py) => { const n = vnoise(px, py, 4, 32), s = vnoise(px, py, 11, 33); return [96 + 40 * n * s, 74 + 30 * n, 50 + 16 * s]; },
  // a round headlamp (disc): chrome ring, cut glass lens with a warm centre
  headlamp: (u, v, px, py) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    if (r > 0.86) return [200, 204, 210];
    const ribs = Math.abs(Math.sin((u - 0.5) * 40)) < 0.25 ? 0.92 : 1;
    const k = (1 - r * 0.35) * ribs;
    return [255 * k, 246 * k, 214 * k];
  },
  taillamp: (u, v, px, py) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    if (r > 0.86) return [200, 204, 210];
    const k = 1 - r * 0.4;
    return [200 * k + 30, 30 * k, 26 * k];
  },
  reverse: (u, v, px, py) => { const r = Math.hypot(u - 0.5, v - 0.5) * 2; return r > 0.86 ? [200, 204, 210] : [236 - r * 40, 236 - r * 40, 230 - r * 40]; },
  amber: (u, v, px, py) => { const r = Math.hypot(u - 0.5, v - 0.5) * 2; return r > 0.86 ? [200, 204, 210] : [250 - r * 40, 160 - r * 40, 40]; },
  // a chrome grille: vertical bars in a frame
  grille: (u, v, px, py) => {
    if (u < 0.06 || u > 0.94 || v < 0.1 || v > 0.9) return [214, 218, 224];
    const bar = (px % 6) < 3;
    return bar ? [190 - (1 - v) * 40, 194 - (1 - v) * 40, 200 - (1 - v) * 40] : [26, 26, 30];
  },
  // vinyl bench seat: tuck-and-roll ribs, warm oxblood (tinted lighter by the builder for cream seats)
  seat: (u, v, px, py) => { const rib = Math.abs(Math.sin(u * Math.PI * 7)); const k = 0.72 + 0.28 * rib + hash(px, py, 34) * 0.04; return [150 * k, 62 * k, 50 * k]; },
  dash: (u, v, px, py) => { const k = 0.9 + hash(px, py, 35) * 0.1; const dial = [[0.3, 0.6], [0.55, 0.6]].some(([x, y]) => Math.hypot(u - x, v - y) < 0.1); return dial ? [214, 206, 180] : [48 * k, 42 * k, 38 * k]; },
  // dark chassis steel: blotchy, a little rust
  steel: (u, v, px, py) => { const n = vnoise(px, py, 6, 36), r = vnoise(px, py, 3, 37) > 0.8 ? 1 : 0; return [56 + 20 * n + r * 40, 56 + 18 * n + r * 10, 60 + 14 * n]; },
  // tractor tyre tread: big chevron lugs
  lug: (u, v, px, py) => { const s = ((px + Math.abs(v - 0.5) * 40) % 14); const lugOn = s < 7 && Math.abs(v - 0.5) > 0.05; const k = lugOn ? 46 + hash(px, py, 38) * 10 : 20; return [k, k, k + 2]; },
  // a licence plate with no letters (no text in models): cream, dark border, embossed dashes
  plate: (u, v, px, py) => { if (u < 0.06 || u > 0.94 || v < 0.15 || v > 0.85) return [40, 44, 50]; const dash = v > 0.38 && v < 0.62 && (px % 8) < 5 && u > 0.12 && u < 0.88; return dash ? [52, 56, 62] : [232, 222, 188]; },
  // galvanised steel (tanks, hoppers): spangle pattern
  galv: (u, v, px, py) => { const s = vnoise(px, py, 5, 39); const k = 172 + 50 * s + hash(px, py, 40) * 8; return [k, k + 4, k + 8]; },
  // livestock trailer slats: horizontal boards with gaps (alpha in the gaps)
  slats: (u, v, px, py, C) => { const b = (v * 5) % 1; if (b < 0.22) return [0, 0, 0, 0]; const k = 0.8 + vnoise(px * 0.3, py * 3, 3, 41) * 0.25; return [156 * k, 116 * k, 78 * k]; },
  // a woven wicker basket
  wicker: (u, v, px, py) => { const a = ((px >> 2) + (py >> 2)) % 2; const k = 0.75 + 0.25 * Math.abs(Math.sin((a ? px : py) * 0.9)); return [196 * k, 160 * k, 104 * k]; },
  // bicycle wheel (a disc): thin tyre, rim, spokes; the rest see-through
  spokes: (u, v, px, py) => {
    const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) * 2, a = Math.atan2(y, x);
    if (r > 1) return [0, 0, 0, 0];
    if (r > 0.88) return [34, 34, 36];
    if (r > 0.8) return [210, 212, 216];
    if (r < 0.1) return [200, 202, 206];
    const spoke = Math.abs(((a / (Math.PI * 2) * 18) % 1 + 1) % 1 - 0.5) > 0.42;
    return spoke ? [196, 198, 204] : [0, 0, 0, 0];
  },
  rubber: (u, v, px, py) => { const k = 30 + hash(px, py, 42) * 10 + vnoise(px, py, 8, 43) * 8; return [k, k, k + 2]; },
  // plough blade / tiller housing steel: worn bright edge along the bottom
  blade: (u, v, px, py) => { const n = vnoise(px, py, 5, 44); if (v < 0.12) return [196 + n * 30, 198 + n * 30, 200 + n * 30]; return [150 + 30 * n, 140 + 26 * n, 120 + 20 * n]; },
  // tiller tines / harvester reel bars: curved bright blades on dark
  tines: (u, v, px, py) => { const t = Math.abs(((u * 6 + v * 0.8) % 1) - 0.5) < 0.12; return t ? [200, 200, 196] : [52, 50, 48]; },
  // tractor radiator: honeycomb on dark
  radiator: (u, v, px, py) => { const hx = px % 6, hy = (py + ((px / 6) & 1) * 3) % 6; return (hx < 1 || hy < 1) ? [60, 58, 56] : [24, 24, 26]; },
  // engine block: painted (tinted) castings with bolts and dark shadows
  engine: (u, v, px, py) => { const n = vnoise(px, py, 4, 45); const bolt = (px % 16 < 3) && (py % 16 < 3); return bolt ? [120, 120, 124] : [180 + n * 50, 178 + n * 50, 172 + n * 50]; },
  // body paint with a panel seam and a chrome door handle (doors)
  panel: (u, v, px, py) => {
    const c = PAINT.paint(u, v, px, py);
    if (Math.abs(u - 0.06) < 0.015 || Math.abs(u - 0.94) < 0.015) return c.map(x => x * 0.62);
    if (u > 0.68 && u < 0.86 && Math.abs(v - 0.7) < 0.03) return [214, 218, 224];
    return c;
  },
  // seed / grain hopper: painted box with a darker band of seed visible through a window
  hopper: (u, v, px, py) => { const c = PAINT.paint(u, v, px, py); if (v > 0.55 && v < 0.75 && u > 0.2 && u < 0.8) return [118 + hash(px, py, 46) * 40, 96 + hash(px, py, 47) * 30, 60]; return c; },
  // roll bars / tubes: brushed dark steel with a highlight
  bars: (u, v, px, py) => { const k = 0.7 + 0.3 * Math.abs(Math.sin(v * Math.PI)); return [90 * k + 20, 92 * k + 20, 96 * k + 20]; },
  // a spoked rim for the tractor's big wheels (a disc): painted rim, eight spokes, hub
  spoke_rim: (u, v, px, py) => {
    const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) * 2, a = Math.atan2(y, x);
    if (r > 0.92) return [210, 206, 196];
    if (r < 0.18) return [180, 176, 168];
    const sp = Math.abs(((a / (Math.PI * 2) * 8) % 1 + 1) % 1 - 0.5) > 0.4 || r > 0.78;
    return sp ? [236 - r * 30, 230 - r * 30, 220 - r * 30] : [36, 34, 32];
  },
  // check cloth (seat covers, the bicycle saddle bag): a bold plaid in two tones
  check: (u, v, px, py) => { const a = ((px >> 3) & 1), b = ((py >> 3) & 1); const k = a && b ? 0.55 : a || b ? 0.78 : 1; return [210 * k, 70 * k + 20, 60 * k + 20]; },
  // tarpaulin (box truck roll-up door, covers): heavy cloth with horizontal ribs
  tarp: (u, v, px, py) => { const rib = (py % 8) < 1 ? 0.75 : 1; const k = (0.88 + vnoise(px, py, 9, 48) * 0.14) * rib; return [222 * k, 218 * k, 206 * k]; },
};

/** Paint the atlas. Same bytes every time. */
export function paintAtlas(size = 512) {
  const data = new Uint8Array(size * size * 4), C = size / GRID;
  const byIndex = Object.entries(CELLS);
  for (const [name, cell] of byIndex) {
    const fn = PAINT[name], cx = cell % GRID, cy = Math.floor(cell / GRID);
    for (let py = 0; py < C; py++) for (let px = 0; px < C; px++) {
      const c = fn((px + 0.5) / C, (py + 0.5) / C, px, py, C);
      const o = ((cy * C + py) * size + cx * C + px) * 4;
      data[o] = clamp(Math.round(c[0])); data[o + 1] = clamp(Math.round(c[1])); data[o + 2] = clamp(Math.round(c[2])); data[o + 3] = c.length > 3 ? c[3] : 255;
    }
  }
  // unused cells: a soft grey (never sampled)
  for (let cell = byIndex.length; cell < GRID * GRID; cell++) {
    const cx = cell % GRID, cy = Math.floor(cell / GRID);
    for (let py = 0; py < C; py++) for (let px = 0; px < C; px++) { const o = ((cy * C + py) * size + cx * C + px) * 4; data[o] = data[o + 1] = data[o + 2] = 180; data[o + 3] = 255; }
  }
  return { size, data, cells: CELLS };
}

const PAD = 1.5 / 64;
/** A point inside a cell: u, v in 0..1 → atlas uv (0..1). */
export function cellUV(cell, u, v) {
  const cx = cell % GRID, cy = Math.floor(cell / GRID);
  const cu = Math.min(1, Math.max(0, u)), cv = Math.min(1, Math.max(0, v));
  return [(cx + PAD + cu * (1 - 2 * PAD)) / GRID, (cy + PAD + cv * (1 - 2 * PAD)) / GRID];
}
/** Which cell an atlas uv falls in (tests: every face samples inside one cell). */
export function cellOf(u, v) { return Math.min(GRID - 1, Math.floor(v * GRID)) * GRID + Math.min(GRID - 1, Math.floor(u * GRID)); }
/** Cells that carry see-through pixels (the material alpha-tests them). */
export const ALPHA_CELLS = Object.freeze([CELLS.slats, CELLS.spokes]);
