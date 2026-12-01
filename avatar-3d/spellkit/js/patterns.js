// Spell Kit pure logic (no three.js, so Node tests and tools use it too): seeded randomness, emitter patterns, the
// area-spell timeline, a missile's own bend, and a rough particle count per layer list (the budget tests).
// Angles are yaw in radians, atan2(x, z): 0 = +z, PI/2 = +x (the kit's convention: shapePoints, swing).

/** A small seeded random source (mulberry32): same seed, same numbers. Returns () => [0, 1). */
export function seeded(seed = 1) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, rng) => (Array.isArray(r) ? r[0] + rng() * (r[1] - r[0]) : (r ?? 0));

export const EMIT_PATTERNS = ['radial', 'spiral', 'fan', 'random', 'targets', 'down'];

/**
 * The directions one pulse of an emitter shoots its children (yaw angles).
 * pattern: radial (evenly all round, the whole ring turned by `spin` each pulse), spiral (`count` arms turning `spin`
 * radians per pulse — a frost orb's rotating spray), fan (`count` across `fan` radians round `base`), random (any way),
 * targets / down (one per child, base angle — the caller aims them). pulse = the pulse's number (0, 1, 2…).
 */
export function emitAngles(pattern, { count = 6, pulse = 0, spin = 0.5, fan = 1.2, base = 0, rng = Math.random } = {}) {
  const n = Math.max(1, Math.round(count)), out = [];
  if (pattern === 'radial') { const off = base + pulse * spin; for (let i = 0; i < n; i++) out.push(wrap(off + (i / n) * Math.PI * 2)); }
  else if (pattern === 'spiral') { const off = base + pulse * spin; for (let i = 0; i < n; i++) out.push(wrap(off + (i / n) * Math.PI * 2)); }
  else if (pattern === 'fan') { for (let i = 0; i < n; i++) out.push(wrap(base + (n === 1 ? 0 : (i / (n - 1) - 0.5) * fan))); }
  else if (pattern === 'random') { for (let i = 0; i < n; i++) out.push(wrap(rng() * Math.PI * 2)); }
  else for (let i = 0; i < n; i++) out.push(wrap(base));
  return out;
}
/** an angle into -PI..PI */
export function wrap(a) { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; }

/**
 * How many pulses an emitter fires in `seconds` (one at t = 0, then one every `every`) — and the pulse times.
 * every is slowed by `pressure` (0.2..1, the kit's budget slow-down: 0.5 = half as often).
 */
export function pulseTimes(seconds, every, pressure = 1) {
  const step = Math.max(0.03, every / Math.max(0.2, Math.min(1, pressure))), out = [];
  for (let t = 0; t <= seconds + 1e-9; t += step) out.push(+t.toFixed(4));
  return out;
}

/**
 * Where an area spell is at time t (seconds since it was placed). storm: { warn, strike, seconds, fadeOut }.
 * warn: the telegraph circle filling (0..warn) → strike (the slam / first burst at t = warn) → storm (the lasting part,
 * warn .. warn + seconds) → end (fading, fadeOut s) → done. k = 0..1 through the current stage.
 */
export function areaStage(storm, t) {
  const warn = storm.warn?.seconds ?? storm.warn ?? 0, sec = storm.seconds ?? 5, fout = storm.fadeOut ?? 0.8;
  if (t < warn) return { stage: 'warn', k: warn > 0 ? t / warn : 1 };
  const s = t - warn;
  if (s < sec) return { stage: 'storm', k: s / sec, strike: s < (storm.strikeTime ?? 0.4) };
  if (s < sec + fout) return { stage: 'end', k: (s - sec) / fout };
  return { stage: 'done', k: 1 };
}

/**
 * The falling pieces of an area spell: when (seconds into the storm part) and where (offset in the circle, metres) each
 * drop lands. drop: { every, from (s into the storm), to, lead (fall seconds) }. Even spread over the disc (a
 * jittered golden-angle spiral) so a storm never clumps on one side. Same seed → same drops.
 */
export function dropPlan(drop, seconds, radius, seed = 1) {
  const rng = seeded(seed), every = Math.max(0.02, drop.every ?? 0.1);
  const t0 = drop.from ?? 0, t1 = Math.min(seconds, drop.to ?? seconds), out = [];
  let i = 0;
  for (let t = t0; t < t1; t += every * (0.7 + rng() * 0.6), i++) {
    const r = radius * (drop.inner ?? 0.92) * Math.sqrt((i * 0.618034 + rng() * 0.5) % 1), a = i * 2.39996 + rng() * 0.6;
    out.push({ t: +t.toFixed(4), x: Math.sin(a) * r, z: Math.cos(a) * r });
  }
  return out;
}

/**
 * A missile's own curve in a volley (missile i of n): which side it bends to and how far (share of the flight
 * distance), how high it lofts, and its speed factor. bend: { side: [lo, hi], up: [lo, hi], speed: [lo, hi] }.
 * Sides alternate (left, right, left…) so a volley fans out and converges on the target.
 */
export function missileBend(i, bend = {}, seed = 1) {
  const rng = seeded(seed * 7919 + i * 104729 + 13);
  const sideSign = i % 2 === 0 ? -1 : 1;
  return { side: sideSign * pick(bend.side ?? [0.12, 0.35], rng), up: pick(bend.up ?? [0, 0.2], rng), speed: pick(bend.speed ?? [0.92, 1.1], rng) };
}

/**
 * A point on a bent flight from a to b at k (0..1): the straight line, lifted by `arc` (share of the distance, the old
 * lob), pushed sideways by bend.side and up by bend.up — both on a sine hump, so every path starts at the hand and
 * ends exactly on the target. Returns [x, y, z].
 */
export function bentPoint(a, b, k, { arc = 0, side = 0, up = 0 } = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const dist = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz) || 1;
  const hump = 4 * k * (1 - k), s = Math.sin(Math.PI * k);
  const sx = dz / flat, sz = -dx / flat;               // horizontal side (right of travel)
  return [a[0] + dx * k + sx * side * dist * s, a[1] + dy * k + arc * dist * hump + up * dist * s, a[2] + dz * k + sz * side * dist * s];
}

/**
 * Rough peak particles a layer list makes at once: per emitter min(max, burst + rate x longest life); flipbooks count
 * their `count`. A guide for the budget tests, not a promise (the kit's global cap is the real limit).
 */
export function particleEstimate(layers = []) {
  let n = 0;
  for (const L of layers || []) {
    const type = L.type || 'emitter';
    if (type === 'flipbook') { n += L.count ?? 1; continue; }
    if (type !== 'emitter') continue;
    const life = Array.isArray(L.life) ? L.life[1] : (L.life ?? 0.9);
    const live = (L.burst || 0) + (L.rate || 0) * Math.min(life, L.duration ?? Infinity);
    n += Math.min(L.max ?? 160, Math.ceil(live)) * (L.at === 'hands' ? 2 : 1);
  }
  return n;
}
