// Larkfield — the renderer's pure maths (no three.js, no DOM): node-tested in tests/client/smooth.test.mjs and
// tests/client/pixel.test.mjs. Everything the steady-pixel camera and the pixel pass decide is decided here, so what the
// tests prove is what the screen does (PLAN §5.3).
//
//   basis(pitchDeg)                         → { VIEW, R, U }   the fixed camera: looking north, pitched down; R = east,
//                                                              U = screen up (up the hill and north: W moves up the screen)
//   pixelLayout({ cssW, cssH, dpr, cellsShort }) → { pix, lowW, lowH, devW, devH, cssW, cssH }   every cell the same size
//   cellMetres(zoomShort, layout, pitchDeg) → metres per low-picture cell so the short side shows `zoomShort` ground metres
//   ease(k, dt)                             → 1 − exp(−k·dt)   (a frame-rate-free follow, lessons rule 51c)
//   createFollow(o)                         the camera target: drawn position + eased look-ahead, damped
//   snapSlide(target, b, cell)              → { er, eu, sr, su, sub: [er − sr, eu − su], pos }   whole-cell camera + leftover
//   slideUv(u, low, sub)                    the screen pass's sample position in the (low + 2) picture (Splat Town's blit)
//   screenOfWorld(p, cam, layout)           a world point → CSS pixels on the canvas, through the same slide (overlays)
//   worldRayOfScreen(x, y, cam, layout)     CSS pixels → a world ray { o, d } (picking: the inverse of the above)
//   ditherIndex(texel, sr, su)              the world-tied Bayer cell for a low-picture texel (never swims)
//   mixHex(a, b, t) / nightPalette(day, night, t)   the palette slide from day colours to their night twins
export const DEG = Math.PI / 180;

// ------------------------------------------------------------------ vectors (plain arrays)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/**
 * The fixed camera (it never turns). VIEW points from what the camera looks at back towards the camera: up and south.
 * R = east (screen right), U = cross(VIEW, R) = screen up, which on flat ground points north (−z).
 */
export function basis(pitchDeg = 50) {
  const p = pitchDeg * DEG;
  const VIEW = [0, Math.sin(p), Math.cos(p)], R = [1, 0, 0];
  return { VIEW, R, U: norm(cross(VIEW, R)), pitch: pitchDeg };
}

/**
 * The low picture for a screen. pix = device pixels per cell, the same for every cell: max(2, round(short / cellsShort)).
 * The canvas is exactly lowW·pix device pixels wide (it may hang up to pix − 1 device pixels past the edge).
 */
export function pixelLayout({ cssW, cssH, dpr = 1, cellsShort = 216 }) {
  const devW = Math.max(1, Math.round(cssW * dpr)), devH = Math.max(1, Math.round(cssH * dpr));
  const pix = Math.max(2, Math.round(Math.min(devW, devH) / cellsShort));
  const lowW = Math.max(1, Math.ceil(devW / pix)), lowH = Math.max(1, Math.ceil(devH / pix));
  return { pix, lowW, lowH, devW: lowW * pix, devH: lowH * pix, cssW: lowW * pix / dpr, cssH: lowH * pix / dpr, dpr, screenW: cssW, screenH: cssH };
}

/**
 * Metres per cell so the screen's SHORT side shows `zoomShort` metres of ground. Across the screen (R) a cell is ground
 * metres; up the screen (U) the ground is tilted away by the pitch, so a cell covers cell / sin(pitch) metres of ground.
 */
export function cellMetres(zoomShort, { lowW, lowH }, pitchDeg = 50) {
  if (lowW <= lowH) return zoomShort / lowW;                     // portrait: the short side runs east–west
  return zoomShort * Math.sin(pitchDeg * DEG) / lowH;            // landscape: the short side runs up the screen
}

export const ease = (k, dt) => 1 - Math.exp(-k * Math.max(0, dt));

/** Zoom steps by id from the tuning numbers (short side of the screen in ground metres). */
export const ZOOMS = ['near', 'normal', 'far'];
export function zoomMetres(tune, id) {
  const T = k => (typeof tune === 'function' ? tune(k) : tune?.[k]);
  return { near: T('cam.zoomNear') ?? 14, normal: T('cam.zoomNormal') ?? 18, far: T('cam.zoomFar') ?? 26, drive: T('cam.zoomDrive') ?? 32 }[id] ?? 18;
}

/**
 * The camera target: the drawn position plus a look-ahead in the direction of travel, both eased with
 * 1 − exp(−k·dt) (never a fixed lerp per frame). Zoom changes ease over ~0.35 s.
 *   const f = createFollow({ lookAhead: 2.5, k: 4 });
 *   f.step(dt, drawnPos, velocity, { lookAhead }) → target [x, y, z]
 */
export function createFollow({ lookAhead = 2.5, k = 4, speedRef = 4.5 } = {}) {
  const ahead = [0, 0], tgt = [0, 0, 0];
  let first = true;
  return {
    get target() { return tgt; },
    get ahead() { return ahead; },
    reset(p) { tgt[0] = p[0]; tgt[1] = p[1]; tgt[2] = p[2]; ahead[0] = ahead[1] = 0; first = false; },
    step(dt, p, v = [0, 0, 0], o = {}) {
      const la = o.lookAhead ?? lookAhead, kk = o.k ?? k;
      const sp = Math.hypot(v[0], v[2]);
      const want = sp > 0.05 ? [v[0] / sp * la * Math.min(1, sp / (o.speedRef ?? speedRef)), v[2] / sp * la * Math.min(1, sp / (o.speedRef ?? speedRef))] : [0, 0];
      const e = ease(kk * 0.5, dt);                              // the look-ahead swings slower than the follow
      ahead[0] += (want[0] - ahead[0]) * e; ahead[1] += (want[1] - ahead[1]) * e;
      const want3 = [p[0] + ahead[0], p[1], p[2] + ahead[1]];
      if (first) { tgt[0] = want3[0]; tgt[1] = want3[1]; tgt[2] = want3[2]; first = false; return tgt; }
      const f = ease(kk, dt);
      for (let i = 0; i < 3; i++) tgt[i] += (want3[i] - tgt[i]) * f;
      return tgt;
    },
  };
}

/** An eased zoom: set(metres) eases there over ~0.35 s (k = 9 reaches 96 % in 0.35 s). */
export function createZoom(metres = 18, k = 9) {
  let cur = metres, want = metres;
  return {
    get value() { return cur; }, get want() { return want; },
    set(m, now = false) { want = m; if (now) cur = m; },
    step(dt) { cur += (want - cur) * ease(k, dt); if (Math.abs(want - cur) < 1e-4) cur = want; return cur; },
  };
}

/**
 * Snap and slide (Splat Town's fix, lessons "camera jitter"): the camera for the low picture stands on whole cells along
 * R and U; the screen pass slides that picture by the leftover fraction `sub`. pos = where the ortho camera looks at.
 */
export function snapSlide(target, b, cell) {
  const er = dot(target, b.R) / cell, eu = dot(target, b.U) / cell, ev = dot(target, b.VIEW);
  const sr = Math.round(er), su = Math.round(eu);
  const pos = [0, 1, 2].map(i => b.R[i] * sr * cell + b.U[i] * su * cell + b.VIEW[i] * ev);
  return { er, eu, sr, su, sub: [er - sr, eu - su], pos, cell };
}

/** The screen pass: a screen position u (0..1) samples the (low + 2)-texel picture here (0..1). */
export const slideUv = (u, low, sub) => (1 + u * low + sub) / (low + 2);

/**
 * A world point → CSS pixels on the canvas (top-left origin), through the snapped camera and the slide.
 * cam = a snapSlide() result + its basis; layout = pixelLayout(). Overlays use this so they sit on the drawn pixels.
 */
export function screenOfWorld(p, cam, b, layout) {
  const { lowW, lowH, pix, dpr } = layout;
  const r = dot(p, b.R) / cam.cell - cam.er, u = dot(p, b.U) / cam.cell - cam.eu;   // cells from the screen's centre
  const xCells = lowW / 2 + r, yCells = lowH / 2 - u;
  return [xCells * pix / dpr, yCells * pix / dpr];
}

/** CSS pixels → a world ray (origin on the camera plane, direction = −VIEW). The inverse of screenOfWorld. */
export function worldRayOfScreen(x, y, cam, b, layout) {
  const { lowW, lowH, pix, dpr } = layout;
  const r = x * dpr / pix - lowW / 2, u = lowH / 2 - y * dpr / pix;
  const er = cam.er + r, eu = cam.eu + u, ev = dot(cam.pos, b.VIEW);
  const o = [0, 1, 2].map(i => b.R[i] * er * cam.cell + b.U[i] * eu * cam.cell + b.VIEW[i] * (ev + 200));
  return { o, d: [-b.VIEW[0], -b.VIEW[1], -b.VIEW[2]] };
}
/** Where a ray meets the flat plane y = h (picking on the ground). */
export function rayPlaneY(ray, h = 0) {
  const t = (h - ray.o[1]) / ray.d[1];
  return [ray.o[0] + ray.d[0] * t, h, ray.o[2] + ray.d[2] * t];
}

/**
 * The world-tied dither: a texel of the (low + 2) picture shows world cell (sr + tx, su + ty) (up to a constant), so the
 * Bayer pattern is indexed by that — when the camera steps one cell the pattern steps with the world, never on the screen.
 */
export const ditherIndex = (tx, ty, sr, su) => [((tx + sr) % 4 + 4) % 4, ((ty + su) % 4 + 4) % 4];

// ------------------------------------------------------------------ the night palette
export const hexRgb = h => { const v = parseInt(h.replace('#', ''), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
export const rgbHex = c => '#' + c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
export const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mixHex = (a, b, t) => rgbHex(mixRgb(hexRgb(a), hexRgb(b), t));
/** The palette for a night amount t (0 = day … 1 = full night): each entry slides to its own twin (same length). */
export function nightPalette(day, night, t) {
  return day.map((h, i) => mixRgb(hexRgb(h), hexRgb(night[i] ?? h), Math.min(1, Math.max(0, t))));
}

/** The JS twin of the shader's brightness guard (lessons rule 87): NaN / infinity → numbers, capped at 6 by luminance. */
export function safeColour(c) {
  const v = c.map(x => (Number.isFinite(x) ? Math.min(16, Math.max(0, x)) : (x > 0 ? 16 : 0)));
  const l = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  return l > 6 ? v.map(x => x * 6 / l) : v;
}
