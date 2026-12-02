// Tree Kit — the ONE weather's numbers (2026-11-30, owner: "for the tree kit storm now button I'd like to see a better
// quality reflection system for better rain effects and better weather, which would be great to get into the existing
// tools. can we also add water drops to the ground. windy mist, anything else we can use to make rain look better").
//
// This file is the pure part (no three.js, no page): what each kind of weather means, how wet things get and how fast
// they dry, where puddles lie, the quality tiers, and the lightning's flash. js/weather-fx.js draws it all (rain, splashes,
// spray, mist, wet ground, puddles with reflections, drips under trees, wet bark and leaves) and reads only these numbers
// plus the ONE wind (js/wind.js). Both the Tree Kit page and Oathwild (render/weather.js) use it — one copy, like the wind.
//
//   weatherNumbers(kind, { rain })   'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow' | 'windy' | 'heatwave' | 'drought' → { rain, snow, gloom, mist,
//                                    haze, cloud, lightning } (each 0..1); `rain` (0..1) overrides how hard it rains
//   easeWetness(wet, rain, dt)       one step of the wetness: soaks in over ~half a minute of rain, dries over ~3 minutes
//   puddleMask(x, z, wet, flat, low) 0..1 how much puddle covers a world spot (PUDDLE_GLSL is the same sum for shaders)
//   WEATHER_QUALITY / qualityTier(q) the tiers: Low (phones) no reflections — wet ground darkens and gets glossy;
//                                    Medium a sky reflection in the puddles; High a real mirror of the scene in them
//   rainVelocity / snowDrift / debrisVelocity(wind)   metres a second (Farhold's sums; the wind's dirX/dirZ/strength/gust)
//   flashAt(t) / bumpAt(t)           the lightning: the sky's double flicker and the light on the land a moment later
//   createLightning({ seed })        strikes now and then while `lightning` > 0 → { flash, bump, struck } each frame

export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** What each kind of weather does when nothing gives numbers of its own (the wind's side is js/wind.js WEATHER_WIND). */
export const WEATHER_KINDS = Object.freeze({
  clear: { rain: 0, snow: 0, gloom: 0, mist: 0, cloud: 0.1, lightning: 0 },
  cloudy: { rain: 0, snow: 0, gloom: 0.25, mist: 0.05, cloud: 0.75, lightning: 0 },
  fog: { rain: 0, snow: 0, gloom: 0.2, mist: 1, cloud: 0.6, lightning: 0 },
  rain: { rain: 0.6, snow: 0, gloom: 0.5, mist: 0.35, cloud: 0.95, lightning: 0 },
  storm: { rain: 1, snow: 0, gloom: 0.85, mist: 0.7, cloud: 1, lightning: 1 },
  snow: { rain: 0, snow: 0.8, gloom: 0.3, mist: 0.3, cloud: 0.9, lightning: 0 },
  // 2026-12-01 (Biome Kit weather, biomekit/js/weather.js): the farming kinds
  windy: { rain: 0, snow: 0, gloom: 0.1, mist: 0, cloud: 0.45, lightning: 0, dust: 0.35 },
  heatwave: { rain: 0, snow: 0, gloom: 0, mist: 0, cloud: 0, lightning: 0, dust: 0.15 },
  drought: { rain: 0, snow: 0, gloom: 0, mist: 0, cloud: 0.05, lightning: 0, dust: 0.6 },
});

/**
 * The numbers for a kind of weather. `rain` (0..1) sets how hard it rains whatever the kind (the page's slider); the
 * gloom, mist and haze follow it, so a downpour under a "rain" sky looks as heavy as it falls.
 */
export function weatherNumbers(kind = 'clear', { rain = null } = {}) {
  const k = WEATHER_KINDS[kind] || WEATHER_KINDS.clear;
  const n = { ...k };
  if (rain != null && Number.isFinite(+rain)) {
    n.rain = clamp01(+rain);
    if (n.rain > 0) {
      n.gloom = Math.max(k.gloom, 0.2 + n.rain * 0.6);
      n.mist = Math.max(k.mist, n.rain * 0.65);
      n.cloud = Math.max(k.cloud, 0.8);
    }
  }
  n.haze = clamp01(Math.max(n.mist * 0.8, n.rain * 0.55));   // the far land fades into grey rain
  return n;
}

/** How fast things soak and dry (seconds for a full soak in a downpour / to dry from soaked). */
export const WETNESS = Object.freeze({ soak: 30, dry: 180 });
/** The wetness rain this hard settles at: a drizzle never soaks the ground like a storm does. */
export const wetTarget = rain => (rain > 0.03 ? 0.45 + 0.55 * clamp01(rain) : 0);
/**
 * One step of the wetness (0 dry … 1 soaked). It rises toward what this rain soaks to — faster the harder it rains —
 * and falls slowly once the rain eases (puddles, dark ground and shiny leaves linger after a shower).
 */
export function easeWetness(wet, rain, dt, { soak = WETNESS.soak, dry = WETNESS.dry } = {}) {
  const w = clamp01(wet), r = clamp01(rain), d = Math.max(0, dt), target = wetTarget(r);
  if (w < target) return Math.min(target, w + d * (0.3 + r) / soak);
  return Math.max(target, w - d / dry);
}

// ---------------------------------------------------------------- puddles
// Value noise from a hash, two octaves: the same sum in JS and GLSL (sin-hash; GLSL floats round a little differently,
// so the two agree in shape, not to the last digit).
const fract = v => v - Math.floor(v);
const hash2 = (x, z) => fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453);
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
/** The puddle field 0..1 at a world spot: big shallow pools (7 m) broken up by smaller ones (2.3 m). */
export const puddleField = (x, z) => vnoise(x / 7, z / 7) * 0.68 + vnoise(x / 2.3 + 17.3, z / 2.3 - 4.1) * 0.32;
/**
 * How much puddle covers a world spot, 0..1. Nothing until the ground is wet; then the lowest parts of the field fill
 * first and spread as the wetness rises. `flat` 0..1: puddles only lie on level ground (a slope sheds its water);
 * `low` 0..1: a dip (lower than the ground round it) fills sooner.
 */
export function puddleMask(x, z, wet, flat = 1, low = 0) {
  const fill = smooth(0.3, 1, wet);
  if (fill <= 0 || flat <= 0) return 0;
  const edge = 1.02 - fill * 0.4;
  const n = puddleField(x, z) + low * 0.3;
  return smooth(edge, edge + 0.1, n) * clamp01(flat);
}
export const PUDDLE_GLSL = /* glsl */`
float tkH2(vec2 p) { return fract(sin(p.x * 127.1 + p.y * 311.7) * 43758.5453); }
float tkVN(vec2 p) {
  vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f);
  float a = tkH2(i), b = tkH2(i + vec2(1.0, 0.0)), c = tkH2(i + vec2(0.0, 1.0)), d = tkH2(i + vec2(1.0, 1.0));
  return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y;
}
float tkPuddleField(vec2 xz) { return tkVN(xz / 7.0) * 0.68 + tkVN(xz / 2.3 + vec2(17.3, -4.1)) * 0.32; }
float tkPuddleMask(vec2 xz, float wet, float flt, float low) {
  float fill = smoothstep(0.3, 1.0, wet);
  float edge = 1.02 - fill * 0.4;
  return fill <= 0.0 ? 0.0 : smoothstep(edge, edge + 0.1, tkPuddleField(xz) + low * 0.3) * clamp(flt, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------- quality
/**
 * The tiers (made once at start; setQuality can only switch between what was made). reflect: 'none' (wet ground darkens
 * and shines in the sun, puddles are dark glossy patches), 'sky' (puddles mirror the sky and clouds, rippled), 'mirror'
 * (puddles mirror the scene itself — trees, people — through a second, half-size picture of the view, rippled and a
 * little blurred, the sky where the mirror shows nothing). Low is for phones.
 */
export const WEATHER_QUALITY = Object.freeze({
  low: { rainDrops: 2600, farDrops: 0, splashes: 0, crowns: 0, sheets: false, curtains: false, mist: false, spray: 0, drips: 60, snowFlakes: 900, debris: 0, ground: 32, reflect: 'none', ripples: false, mirrorScale: 0 },
  medium: { rainDrops: 4200, farDrops: 2400, splashes: 220, crowns: 160, sheets: true, curtains: true, mist: true, spray: 90, drips: 160, snowFlakes: 2200, debris: 160, ground: 48, reflect: 'sky', ripples: true, mirrorScale: 0 },
  high: { rainDrops: 7000, farDrops: 4200, splashes: 360, crowns: 260, sheets: true, curtains: true, mist: true, spray: 160, drips: 320, snowFlakes: 3600, debris: 320, ground: 64, reflect: 'mirror', ripples: true, mirrorScale: 0.5 },
});
export const QUALITY_NAMES = Object.freeze(['low', 'medium', 'high']);
/** 'low' | 'medium' | 'high', or a Tree Kit detail level (0 High, 1 Medium, 2 Low) → that tier's name. */
export function qualityTier(q) {
  if (q === 0 || q === '0') return 'high';
  if (q === 1 || q === '1') return 'medium';
  if (q === 2 || q === '2') return 'low';
  return QUALITY_NAMES.includes(q) ? q : 'medium';
}
export const REFLECT_MODE = Object.freeze({ none: 0, sky: 1, mirror: 2 });

// ---------------------------------------------------------------- what the wind does to falling things (Farhold's sums)
/** Rain: metres a second. It leans downwind by as much as a third of its fall in a gale. */
export function rainVelocity(wind, fall = 30) {
  const push = (wind?.strength || 0) * (6 + (wind?.gust ?? 0.5) * 6);
  return { x: (wind?.dirX || 0) * push, y: -fall, z: (wind?.dirZ || 0) * push };
}
/** Snow: sideways metres a second. Flakes are light, so the wind moves them much more than rain. */
export function snowDrift(wind) {
  const push = 0.35 + (wind?.strength || 0) * (3.5 + (wind?.gust ?? 0.5) * 3);
  return { x: (wind?.dirX || 0) * push, z: (wind?.dirZ || 0) * push };
}
/** Blown leaves, dust, spindrift and rain spray: metres a second along the ground. */
export function debrisVelocity(wind) {
  const push = 1.5 + (wind?.strength || 0) * (8 + (wind?.gust ?? 0.5) * 6);
  return { x: (wind?.dirX || 0) * push, z: (wind?.dirZ || 0) * push };
}

// ---------------------------------------------------------------- lightning
/** The sky's flash t seconds after a strike: a bright flicker, a dip, a second return stroke, gone in under half a second. */
export function flashAt(t) {
  if (!(t >= 0) || t > 0.6) return 0;
  const a = Math.exp(-t * 18), b = 0.75 * Math.exp(-Math.pow((t - 0.14) * 22, 2)), c = 0.35 * Math.exp(-Math.pow((t - 0.3) * 18, 2));
  return clamp01(a + b + c);
}
/** The light on the land: it lags the bolt a moment (the eye sees the bolt first) and dies away slower. */
export function bumpAt(t) {
  if (!(t >= 0.05) || t > 1.6) return 0;
  const rise = smooth(0.05, 0.12, t);
  return clamp01(rise * Math.exp(-(t - 0.12) * 3.2) * (0.85 + 0.15 * Math.cos((t - 0.12) * 40)));
}
/**
 * Strikes now and then while it storms. update(dt, lightning 0..1) → { flash, bump, struck } (struck: true on the frame
 * of a new strike). strike() forces one now (the page's tests, a button). Gaps 4-14 s in a full storm, longer in less.
 */
export function createLightning({ seed = 1 } = {}) {
  let s = (seed >>> 0) || 1;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  let since = 99, next = 2 + rnd() * 4;
  const out = { flash: 0, bump: 0, struck: false, strikes: 0 };
  return {
    out,
    strike() { since = 0; out.strikes++; out.struck = true; return out; },
    update(dt, lightning = 0) {
      out.struck = false;
      since += Math.max(0, dt);
      if (lightning > 0.02) {
        next -= dt * lightning;
        if (next <= 0) { since = 0; out.strikes++; out.struck = true; next = 4 + rnd() * 10; }
      }
      out.flash = flashAt(since); out.bump = bumpAt(since);
      return out;
    },
  };
}
