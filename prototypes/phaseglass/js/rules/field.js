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
// R2 — pitch: a light may be a little out of tune (`pitch`, whole steps). Each step makes its ripples PITCH_K closer
// together and lets its arrow drift one whole turn every 1 / rules.beat seconds, so two lights of different pitch make
// wide fringes that sweep slowly across the water (beats): the brightness at a spot rises and falls in time.
// `state.t` is the level's clock in seconds. Lights of one pitch hold still against each other, as before.
// R3 — colours: a level may have two families of light ("tone" 0 and 1, `level.tones`). Ripples only add up or cancel
// inside their own colour. A light is of one colour, or of both (tone 2: one light in each family); some change colour
// on a tap (`hues`). A bud wants its own colour, a white bud (tone 2) both at once; a hollow wants every colour still.
// R4 — drift: a light or a target may move by itself (`drift`: round a circle, or to and fro on a line), and a level's
// ripple spacing may breathe (`breath`). A light's listed spot is then the middle of its path — that is what a player
// drags — and where it IS depends on the level's clock (`posAt`). Everything repeats after `periodOf` seconds.
// What the shader draws is this same sum (render/shaders.js), so what players see is what is measured.

export const TAU = Math.PI * 2;
export const FIELD = { w: 9, h: 16, minX: -4, maxX: 4, minY: -6.2, maxY: 6.2 };
export const MAX_EMITTERS = 16;                 // lights + mirror images the shader sums per pixel
export const MAX_TARGETS = 8;
export const DEFAULT_RULES = { bright: 0.72, still: 0.12, hold: 0.6, wavelength: 2, beat: 0.1 };     // beat: turns a second per step of pitch
export const PITCH_K = 0.07;                    // one step of pitch: ripples this much closer together

export const MIRROR_GAP = 0.32;                 // a light stays at least this far in front of a mirror (units)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** What the summed arrows of n sources are measured against: 2n (for two lights: the brightest possible). */
export const norm = n => (n >= 2 ? 2 * n : 1);

/**
 * R4 — drift. How far a piece that moves by itself is from the middle of its path at `t` seconds:
 *   { kind: 'orbit', r, period, dir (1 | -1), phase (turns) }    round a circle, once a period
 *   { kind: 'sway', dx, dy, period, phase }                      to and fro along a line (slow at the ends, like a pendulum)
 */
export function driftAt(dr, t = 0) {
  if (!dr) return [0, 0];
  const a = TAU * ((t / (dr.period || 12)) * (dr.dir || 1) + (dr.phase || 0));
  if (dr.kind === 'sway') { const k = Math.sin(a); return [(dr.dx || 0) * k, (dr.dy || 0) * k]; }
  return [(dr.r || 0) * Math.cos(a), (dr.r || 0) * Math.sin(a)];
}
/** How far from the middle of its path a drifting piece ever gets (0 = it does not drift). */
export const driftReach = dr => (!dr ? 0 : dr.kind === 'sway' ? Math.hypot(dr.dx || 0, dr.dy || 0) : dr.r || 0);
/** Where a piece is at `t` seconds: `def` says how it drifts, `at` holds the middle of its path ({ x, y }). */
export function posAt(def, at, t = 0) {
  if (!def.drift) return [at.x, at.y];
  const [dx, dy] = driftAt(def.drift, t);
  return [at.x + dx, at.y + dy];
}
/** True when something in a level moves by itself: a light, a target, or the ripple spacing. */
export const drifting = level => !!level.breath || level.sources.some(d => d.drift) || (level.targets || []).some(d => d.drift);
/** True when a state changes in time by itself: its lights beat, or something drifts. A player may have to wait. */
export const timed = (level, state) => drifting(level) || beating(level, state);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** After how many seconds a state is back where it began (whole seconds; 0 = it never changes). */
export function periodOf(level, state, rules = DEFAULT_RULES) {
  const list = [];
  for (const d of [...level.sources, ...(level.targets || [])]) if (d.drift) list.push(Math.max(1, Math.round(d.drift.period || 12)));
  if (level.breath) list.push(Math.max(1, Math.round(level.breath.period || 12)));
  if (beating(level, state)) list.push(Math.max(1, Math.round(1 / (rules.beat ?? DEFAULT_RULES.beat))));
  return list.reduce((a, b) => a * b / gcd(a, b), list.length ? 1 : 0);
}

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
export function emitters(level, state, cap = MAX_EMITTERS, t = state.t || 0) {
  const out = [];
  level.sources.forEach((def, i) => {
    const s = state.sources[i], tone = s.tone ?? def.tone ?? 0, [x, y] = posAt(def, s, t);
    // R3 — colours: a light of both colours (tone 2) is one light in each family
    for (const k of tone === 2 ? [0, 1] : [tone]) out.push({ x, y, sign: s.flip ? -1 : 1, tone: k, pitch: s.pitch ?? def.pitch ?? 0, real: true, of: i });
  });
  const mirrors = level.mirrors || [];
  if (!mirrors.length) return out;
  const depth = level.mirrorDepth || (mirrors.length > 1 ? 8 : 1);
  let wave = out.slice();
  for (let d = 0; d < depth && wave.length && out.length < cap; d++) {
    const next = [];
    for (const e of wave) for (const m of mirrors) {
      const [x, y] = reflect(e.x, e.y, m);
      if (out.some(o => o.tone === e.tone && o.pitch === e.pitch && Math.abs(o.x - x) < 2e-3 && Math.abs(o.y - y) < 2e-3)) continue;
      if (out.length >= cap) break;
      const img = { x, y, sign: m.soft ? -e.sign : e.sign, tone: e.tone, pitch: e.pitch, real: false, of: e.of };
      out.push(img); next.push(img);
    }
    wave = next;
  }
  return out;
}

/** The wavelength of each wave family ("tone") in a level. */
export function wavelengths(level, rules = DEFAULT_RULES, t = 0) {
  // R4 — a level whose water breathes: every ripple spacing swells and shrinks by `breath.amp` once a `breath.period`
  const b = level.breath ? 1 + (level.breath.amp || 0) * Math.sin(TAU * t / (level.breath.period || 12)) : 1;
  if (Array.isArray(level.tones) && level.tones.length) return level.tones.map(o => (o.wavelength || rules.wavelength) * b);
  return [(level.wavelength || rules.wavelength) * b];
}

/** Brightness 0..1 of one wave family at a point. `turn` = how far the beat has come round (rules.beat × seconds). */
export function intensityAt(x, y, ems, tone, wavelength, turn = 0) {
  const k = TAU / wavelength, tf = turn - Math.floor(turn);
  let re = 0, im = 0, n = 0;
  for (const e of ems) {
    if (e.tone !== tone) continue;
    const p = e.pitch || 0, ph = k * (1 + PITCH_K * p) * Math.hypot(x - e.x, y - e.y) - TAU * tf * p;
    re += e.sign * Math.cos(ph); im += e.sign * Math.sin(ph); n++;
  }
  return n ? (re * re + im * im) / norm(n) : 0;
}

/**
 * Measure every target. A bud wants light of its colour (≥ rules.bright); a hollow wants still water in every colour
 * (≤ rules.still). → [{ I, ok, want }]
 */
export function evaluate(level, state, rules = DEFAULT_RULES) {
  return measure(level, emitters(level, state), wavelengths(level, rules, state.t || 0), turnOf(state, rules), rules, state.t || 0);
}
/** How far the beat has come round for a state: turns (whole number = back where it began). */
export const turnOf = (state, rules = DEFAULT_RULES) => (rules.beat ?? DEFAULT_RULES.beat) * (state.t || 0);
function measure(level, ems, lam, turn, rules, at = 0) {
  return level.targets.map(t => {
    let I;
    const [x, y] = posAt(t, t, at);                                  // (R4: a target may drift too)
    if (t.want === 'still') { I = 0; for (let k = 0; k < lam.length; k++) I = Math.max(I, intensityAt(x, y, ems, k, lam[k], turn)); }
    else if (t.tone === 2) I = Math.min(intensityAt(x, y, ems, 0, lam[0], turn), intensityAt(x, y, ems, 1, lam[1] ?? lam[0], turn));      // a white bud wants both colours at once
    else I = intensityAt(x, y, ems, t.tone || 0, lam[t.tone || 0] ?? lam[0], turn);
    return { I, want: t.want, ok: t.want === 'still' ? I <= rules.still : I >= rules.bright };
  });
}

/** How far a state is from solved: 0 when every target is content (used by the bot, the hint and the tests). */
export function shortfall(level, state, rules = DEFAULT_RULES) {
  let e = 0;
  for (const r of evaluate(level, state, rules)) e += r.want === 'still' ? Math.max(0, r.I - rules.still) : Math.max(0, rules.bright - r.I);
  return e;
}

/** True when the lights of a state are not all of one pitch: the water beats (its brightness changes in time). */
export function beating(level, state) { return pitchSpread(level, state) > 0; }
/** The widest gap in pitch between the lights of a state, in steps (0 = in tune: the water holds still). */
export function pitchSpread(level, state) {
  // (R3: only lights of one colour beat against each other, so the gap is measured inside each colour)
  let spread = 0;
  for (const k of [0, 1]) {
    const p = [];
    level.sources.forEach((d, i) => { const tone = state.sources[i].tone ?? d.tone ?? 0; if (tone === k || tone === 2) p.push(state.sources[i].pitch ?? d.pitch ?? 0); });
    if (p.length > 1) spread = Math.max(spread, Math.max(...p) - Math.min(...p));
  }
  return spread;
}

/**
 * How far a state is from solved when the water beats: the beat comes round every 1 / rules.beat seconds, and the state
 * counts as solved when every target is content for `span` seconds in a row somewhere in it (a player only has to
 * wait). → { err (0 = it will solve itself), at (seconds into the beat where the best stretch starts) }.
 * In still water this is `shortfall`. The bot, the level tool and the tests use it; play itself just runs the clock.
 */
export function shortfallOver(level, state, rules = DEFAULT_RULES, { span = null, samples = 32 } = {}) {
  const moves = drifting(level);
  if (!moves && !beating(level, state)) return { err: shortfall(level, { ...state, t: 0 }, rules), at: 0 };
  // (R4: where something drifts, the lights are found again for every moment looked at, and the moments are at most 0.3 s apart)
  const beat = rules.beat ?? DEFAULT_RULES.beat, T = moves ? periodOf(level, state, rules) : 1 / beat;
  if (moves) samples = Math.max(samples, Math.ceil(T / 0.3));
  const ems0 = moves ? null : emitters(level, state), lam0 = moves ? null : wavelengths(level, rules);
  const need = span ?? rules.hold + 0.4, w = Math.max(1, Math.ceil(need / (T / samples)));
  const e = new Array(samples);
  for (let j = 0; j < samples; j++) {
    let s = 0;
    const tj = j / samples * T, row = moves ? measure(level, emitters(level, state, MAX_EMITTERS, tj), wavelengths(level, rules, tj), beat * tj, rules, tj) : measure(level, ems0, lam0, j / samples, rules);
    for (const r of row) s += r.want === 'still' ? Math.max(0, r.I - rules.still) : Math.max(0, rules.bright - r.I);
    e[j] = s;
  }
  let best = Infinity, at = 0;
  for (let j = 0; j < samples; j++) {
    let worst = 0;
    for (let i = 0; i <= w && worst < best; i++) worst = Math.max(worst, e[(j + i) % samples]);
    if (worst < best) { best = worst; at = j / samples * T; }
  }
  return { err: best, at };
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
    const pad = driftReach(def.drift);                               // (R4: a light that drifts keeps its whole path in the field and in front of the glass)
    const box = () => { x = clamp(x, FIELD.minX + pad, FIELD.maxX - pad); y = clamp(y, FIELD.minY + pad, FIELD.maxY - pad); };
    box();
    if (mirrors && mirrors.length) {
      const N = mirrors.map(m => { const L = Math.hypot(m.x2 - m.x1, m.y2 - m.y1) || 1, nx = -(m.y2 - m.y1) / L, ny = (m.x2 - m.x1) / L; return { nx, ny, c: nx * m.x1 + ny * m.y1 + MIRROR_GAP + pad }; });   // in front: nx·x + ny·y ≥ c
      const short = () => N.filter(n => n.nx * x + n.ny * y < n.c - 1e-9);
      for (let pass = 0; pass < 3; pass++) {                           // out of each mirror in turn
        const bad = short(); if (!bad.length) break;
        for (const n of bad) { const d = n.c - (n.nx * x + n.ny * y); if (d > 0) { x += n.nx * d; y += n.ny * d; } }
      }
      if (short().length && N.length === 2) {                           // still behind one: it is in the corner where the two meet
        const [p, q] = N, det = p.nx * q.ny - p.ny * q.nx;
        if (Math.abs(det) > 1e-6) { x = (p.c * q.ny - p.ny * q.c) / det; y = (p.nx * q.c - p.c * q.nx) / det; }
      }
      box();
    }
    return [x, y];
  }
  return [def.x, def.y];                                             // fixed
}

export const canMove = def => def.move === 'free' || def.move === 'rail' || def.move === 'ring';
export const canFlip = def => !!def.flips;
/** A light that can be tuned: a tap steps it through `tunes` (a list of pitches, its starting one among them). */
export const canTune = def => Array.isArray(def.tunes) && def.tunes.length > 1;
/** A light whose colour a tap changes: it steps through `hues` (0 = the first colour, 1 = the second, 2 = both). */
export const canHue = def => Array.isArray(def.hues) && def.hues.length > 1;
/** A light a tap changes in some way (it turns, tunes or changes colour: one of the three). */
export const canTap = def => canFlip(def) || canTune(def) || canHue(def);
/** How many colours of light a level has (1, or 2 from chapter 4). */
export const families = level => (Array.isArray(level.tones) && level.tones.length > 1 ? 2 : 1);
