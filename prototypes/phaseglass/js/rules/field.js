// Phaseglass rules: the wave field. Pure (no DOM), so node tests, the level tool and the page share one copy.
//
// The field is a 9 × 16 box of units, origin in the middle, x to the right, y DOWN (as on screen).
// Every light sends out rings of one wavelength. At a point, each light adds an arrow (a "phasor") whose angle is its
// distance in wavelengths; a flipped light's arrow points the other way. The brightness there is the length of the
// summed arrows, squared, over TWICE the number of arrows (`norm`): 0 = still water, 1 = the arrows mostly agree. For two
// lights that is the brightest it can be; a ring of six or twelve mirror images can go past 1 where they all agree
// (R1: measured against the brightest possible, a kaleidoscope was nearly all dark and no bud could open).
// A mirror is the same as a second light at the mirrored spot. Two mirrors make mirror images of mirror images: two
// that meet at 90, 60, 45 or 30 degrees make a closed ring of 4, 6, 8 or 12 lights (the kaleidoscope).
// What the shader draws is this same sum (render/shaders.js), so what players see is what is measured.

export const TAU = Math.PI * 2;
export const FIELD = { w: 9, h: 16, minX: -4, maxX: 4, minY: -6.2, maxY: 6.2 };
export const MAX_EMITTERS = 16;                 // lights + mirror images the shader sums per pixel
export const MAX_TARGETS = 8;
export const DEFAULT_RULES = { bright: 0.72, still: 0.12, hold: 0.6, wavelength: 2 };

export const MIRROR_GAP = 0.32;                 // a light stays at least this far in front of a mirror (units)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** What the summed arrows of n sources are measured against: 2n (for two lights: the brightest possible). */
export const norm = n => (n >= 2 ? 2 * n : 1);

/** Mirror a point in the endless line through (x1, y1)-(x2, y2). */
export function reflect(x, y, m) {
  const dx = m.x2 - m.x1, dy = m.y2 - m.y1, L = dx * dx + dy * dy || 1;
  const t = ((x - m.x1) * dx + (y - m.y1) * dy) / L;
  const px = m.x1 + t * dx, py = m.y1 + t * dy;
  return [2 * px - x, 2 * py - y];
}

/** Which side of a mirror a point is on: > 0 is the lit side (to the left of the line's direction, y down). */
export function mirrorSide(x, y, m) { return (m.x2 - m.x1) * (y - m.y1) - (m.y2 - m.y1) * (x - m.x1); }

/**
 * Every wave source in play: the lights and their mirror images (images of images too, until nothing new appears or
 * the cap is hit). → [{ x, y, sign: 1 | -1, tone, real, of }]   (`of` = index of the light an image belongs to)
 */
export function emitters(level, state, cap = MAX_EMITTERS) {
  const out = [];
  level.sources.forEach((def, i) => {
    const s = state.sources[i];
    out.push({ x: s.x, y: s.y, sign: s.flip ? -1 : 1, tone: def.tone || 0, real: true, of: i });
  });
  const mirrors = level.mirrors || [];
  if (!mirrors.length) return out;
  const depth = level.mirrorDepth || (mirrors.length > 1 ? 8 : 1);
  let wave = out.slice();
  for (let d = 0; d < depth && wave.length && out.length < cap; d++) {
    const next = [];
    for (const e of wave) for (const m of mirrors) {
      const [x, y] = reflect(e.x, e.y, m);
      if (out.some(o => o.tone === e.tone && Math.abs(o.x - x) < 2e-3 && Math.abs(o.y - y) < 2e-3)) continue;
      if (out.length >= cap) break;
      const img = { x, y, sign: m.soft ? -e.sign : e.sign, tone: e.tone, real: false, of: e.of };
      out.push(img); next.push(img);
    }
    wave = next;
  }
  return out;
}

/** The wavelength of each wave family ("tone") in a level. */
export function wavelengths(level, rules = DEFAULT_RULES) {
  if (Array.isArray(level.tones) && level.tones.length) return level.tones.map(t => t.wavelength || rules.wavelength);
  return [level.wavelength || rules.wavelength];
}

/** Brightness 0..1 of one wave family at a point. */
export function intensityAt(x, y, ems, tone, wavelength) {
  const k = TAU / wavelength;
  let re = 0, im = 0, n = 0;
  for (const e of ems) {
    if (e.tone !== tone) continue;
    const ph = k * Math.hypot(x - e.x, y - e.y);
    re += e.sign * Math.cos(ph); im += e.sign * Math.sin(ph); n++;
  }
  return n ? (re * re + im * im) / norm(n) : 0;
}

/**
 * Measure every target. A bud wants light of its colour (≥ rules.bright); a hollow wants still water in every colour
 * (≤ rules.still). → [{ I, ok, want }]
 */
export function evaluate(level, state, rules = DEFAULT_RULES) {
  const ems = emitters(level, state), lam = wavelengths(level, rules);
  return level.targets.map(t => {
    let I;
    if (t.want === 'still') { I = 0; for (let k = 0; k < lam.length; k++) I = Math.max(I, intensityAt(t.x, t.y, ems, k, lam[k])); }
    else I = intensityAt(t.x, t.y, ems, t.tone || 0, lam[t.tone || 0]);
    return { I, want: t.want, ok: t.want === 'still' ? I <= rules.still : I >= rules.bright };
  });
}

/** How far a state is from solved: 0 when every target is content (used by the bot, the hint and the tests). */
export function shortfall(level, state, rules = DEFAULT_RULES) {
  let e = 0;
  for (const r of evaluate(level, state, rules)) e += r.want === 'still' ? Math.max(0, r.I - rules.still) : Math.max(0, rules.bright - r.I);
  return e;
}

/**
 * A target fills while it is content and drains when it is not; the level is solved once all are full, so sweeping a
 * fringe across a bud never counts. → true when solved. `charges` is changed in place.
 */
export function stepCharges(charges, results, dt, rules = DEFAULT_RULES) {
  let all = results.length > 0;
  for (let i = 0; i < results.length; i++) {
    const c = charges[i] || 0;
    charges[i] = results[i].ok ? Math.min(1, c + dt / rules.hold) : Math.max(0, c - dt / (rules.hold * 0.5));
    if (charges[i] < 1) all = false;
  }
  return all;
}

/** How far a point is in front of a mirror, in units (< 0 = behind it). */
export function mirrorDist(x, y, m) { return mirrorSide(x, y, m) / (Math.hypot(m.x2 - m.x1, m.y2 - m.y1) || 1); }

/**
 * Where a light may be: free lights stay in the field and in front of every mirror (`mirrors`: the level's), rail
 * lights on their rail, ring lights on their circle.
 */
export function clampSource(def, x, y, mirrors = null) {
  if (def.move === 'rail' && def.rail) {
    const [x1, y1, x2, y2] = def.rail, dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1;
    const t = clamp(((x - x1) * dx + (y - y1) * dy) / L, 0, 1);
    return [x1 + t * dx, y1 + t * dy];
  }
  if (def.move === 'ring' && def.ring) {
    const [cx, cy, r] = def.ring, a = Math.atan2(y - cy, x - cx);
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  }
  if (def.move === 'free') {
    x = clamp(x, FIELD.minX, FIELD.maxX); y = clamp(y, FIELD.minY, FIELD.maxY);
    if (mirrors && mirrors.length) {
      const N = mirrors.map(m => { const L = Math.hypot(m.x2 - m.x1, m.y2 - m.y1) || 1, nx = -(m.y2 - m.y1) / L, ny = (m.x2 - m.x1) / L; return { nx, ny, c: nx * m.x1 + ny * m.y1 + MIRROR_GAP }; });   // in front: nx·x + ny·y ≥ c
      const short = () => N.filter(n => n.nx * x + n.ny * y < n.c - 1e-9);
      for (let pass = 0; pass < 3; pass++) {                           // out of each mirror in turn
        const bad = short(); if (!bad.length) break;
        for (const n of bad) { const d = n.c - (n.nx * x + n.ny * y); if (d > 0) { x += n.nx * d; y += n.ny * d; } }
      }
      if (short().length && N.length === 2) {                           // still behind one: it is in the corner where the two meet
        const [p, q] = N, det = p.nx * q.ny - p.ny * q.nx;
        if (Math.abs(det) > 1e-6) { x = (p.c * q.ny - p.ny * q.c) / det; y = (p.nx * q.c - p.c * q.nx) / det; }
      }
      x = clamp(x, FIELD.minX, FIELD.maxX); y = clamp(y, FIELD.minY, FIELD.maxY);
    }
    return [x, y];
  }
  return [def.x, def.y];                                             // fixed
}

export const canMove = def => def.move === 'free' || def.move === 'rail' || def.move === 'ring';
export const canFlip = def => !!def.flips;
