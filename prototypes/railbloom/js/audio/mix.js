// Railbloom's sound mix — the pure parts (no Web Audio, node-tested in tests/audio.test.mjs).
//
// The camera runs from street level (dist ≈ 6 tiles) to the whole region (≈ 520). Close up you hear the street you are
// looking at: its traffic (from the traffic map under the camera), people and birds by day, insects at night, the sea
// or a river if there is water in view, the rumble of a train passing within a few tiles. Pulling back, all of that
// fades and the wind over the region takes over. One-shot effects are full close up and quieter far out, and a sound
// with a place on the map (a fire, a horn) is quieter and panned the further it is from the middle of the view.
// (The same idea as citykit/js/world/mix.js, with Railbloom's camera in tiles instead of Arcline's zoom.)
//
//   effectsZoom(dist) · bedMix({ dist, night, area, people, train }) · sampleArea(world, traffic, x, z, r)
//   peopleNear(towns, x, z, r) · trainNear(d, dist) · posGain(dx, dz, dist) · panOf(dx, dz, east, dist)
//   levelsFrom(settings) · createThrottle(limits) · pickHorn(heads, cam, now, memory, rand) · SOUNDS (event → recipe)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ln = Math.log;

/** Camera distances (tiles) the mix bends at. */
export const DIST = { min: 6, max: 520, fxNear: 40, fxFar: 380, fxFloor: 0.25, townNear: 50, townFar: 240, waterNear: 40, waterFar: 320, windNear: 70, windFar: 380, windFloor: 0.12 };

/** Effects volume for the camera distance: 1 close up, easing to a quarter at the widest. Never louder pulling back. */
export function effectsZoom(dist) { return 1 - (1 - DIST.fxFloor) * smooth(ln(DIST.fxNear), ln(DIST.fxFar), ln(Math.max(1, dist))); }
/** How much of the street-level beds (traffic, people, birds, insects) the camera height lets through. */
export function townZoom(dist) { return 1 - smooth(ln(DIST.townNear), ln(DIST.townFar), ln(Math.max(1, dist))); }
/** Water carries a little further than the street. */
export function waterZoom(dist) { return 1 - smooth(ln(DIST.waterNear), ln(DIST.waterFar), ln(Math.max(1, dist))); }
/** The wind over the region: a breath close up, all of it from high above. */
export function windZoom(dist) { return DIST.windFloor + (1 - DIST.windFloor) * smooth(ln(DIST.windNear), ln(DIST.windFar), ln(Math.max(1, dist))); }
/** How far around the camera target the beds listen (tiles). */
export function listenRadius(dist) { return clamp(dist * 0.35, 4, 60); }

/** What lies around (x, z) within r tiles, from a 7 × 7 grid of samples: fractions 0..1 of land, forest, road, sea,
 *  lake / river, and the mean traffic (the traffic map's 128 = a road at capacity → 1). */
export function sampleArea(world, traffic, x, z, r, n = 7) {
  const out = { land: 0, forest: 0, roads: 0, traffic: 0, sea: 0, river: 0 };
  const N = world?.N || Math.round(Math.sqrt(world?.water?.length || 0));
  if (!N) return out;
  let k = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const tx = Math.floor(x + (i / (n - 1) - 0.5) * 2 * r), tz = Math.floor(z + (j / (n - 1) - 0.5) * 2 * r);
    k++;
    if (tx < 0 || tz < 0 || tx >= N || tz >= N) continue;
    const t = tz * N + tx, w = world.water?.[t] || 0;
    if (w === 1) out.sea++; else if (w) out.river++;
    else { out.land++; if (world.land?.[t] === 1) out.forest++; }
    const tr = traffic?.[t] || 0;
    if (tr) { out.roads++; out.traffic += Math.min(2, tr / 128); }
  }
  for (const key in out) out[key] /= k;
  return out;
}

/** How busy with people the place under the camera is: towns' population, falling off with distance from each hall. */
export function peopleNear(towns, x, z, r) {
  let p = 0;
  for (const t of towns || []) {
    if (!t?.hall || !(t.pop > 0)) continue;
    const d = Math.hypot(t.hall[0] - x, t.hall[1] - z), reach = r + 10 + Math.sqrt(t.pop) * 0.12;
    p += clamp(t.pop / 4000, 0, 1) * (1 - smooth(reach * 0.4, reach, d));
  }
  return clamp(p, 0, 1);
}

/** A train `d` tiles from the camera target: 1 on top of it, gone past a few tiles (a little further zoomed out). */
export function trainNear(d, dist) { return 1 - smooth(1.5, 3 + dist * 0.06, d); }

/** Each bed layer's level 0..1 from the view. */
export function bedMix({ dist = 100, night = 0, area = {}, people = 0, train = 0 } = {}) {
  const near = townZoom(dist), wz = waterZoom(dist), n = clamp(night, 0, 1), p = clamp(people, 0, 1);
  const a = { land: 0, forest: 0, roads: 0, traffic: 0, sea: 0, river: 0, ...area };
  return {
    traffic: near * clamp(a.roads * 0.9 + a.traffic * 2.2, 0, 1) * (1 - 0.45 * n),
    people: near * p * (1 - 0.75 * n),
    birds: near * (1 - n) * clamp(0.3 * a.land + 0.7 * a.forest, 0, 1) * (1 - 0.5 * p),
    insects: near * n * clamp(0.5 * a.land + 0.5 * a.forest, 0, 1) * (1 - 0.5 * p),
    sea: wz * clamp(a.sea * 1.8, 0, 1),
    river: wz * clamp(a.river * 2.5, 0, 1),
    wind: windZoom(dist) * (1 - 0.3 * near * p),
    rumble: clamp(train, 0, 1) * (0.35 + 0.65 * effectsZoom(dist)),
  };
}

/** A sound `dx, dz` tiles from the camera target: full in the middle of the view, fading well beyond its edge. */
export function posGain(dx, dz, dist) { const h = Math.hypot(dx, dz) / (dist * 0.45 + 6); return 1 / (1 + h * h); }
/** Stereo pan -0.85..0.85 from where it sits across the screen (`east` = the screen's right on the ground). */
export function panOf(dx, dz, east, dist) { return clamp((dx * east[0] + dz * east[1]) / (dist * 0.5 + 4), -1, 1) * 0.85; }

/** Settings → levels. Takes the game's settings keys (volume, musicVol, sfxVol, ambVol, muted) or the plain names
 *  (master, music, effects, ambience, muted). A missing slider gets its default; a slider at 0 stays at 0. */
export const DEFAULTS = { volume: 0.8, musicVol: 0.5, sfxVol: 1, ambVol: 0.7, muted: false };
export function levelsFrom(s = {}) {
  const v = (keys, d) => { for (const k of keys) { const x = s[k]; if (x !== null && x !== undefined && x !== '' && Number.isFinite(+x)) return clamp(+x, 0, 1); } return d; };
  const muted = !!s.muted;
  return { master: muted ? 0 : v(['volume', 'master'], DEFAULTS.volume), music: v(['musicVol', 'music'], DEFAULTS.musicVol), effects: v(['sfxVol', 'effects'], DEFAULTS.sfxVol), ambience: v(['ambVol', 'ambience'], DEFAULTS.ambVol), muted };
}

/** Repeat limits: at most `n` plays of one kind in `win` seconds (dragging a zone across 40 tiles is not 40 brushes). */
export const LIMITS = { build: [3, 0.3], zone: [2, 0.25], clear: [3, 0.35], buy: [1, 0.5], bad: [1, 0.7], station: [1, 2], horn: [1, 7], fire: [1, 5], siren: [1, 12], burnt: [1, 1.5], age: [1, 12], milestone: [1, 5], town: [1, 3], line: [1, 3], link: [1, 5] };
export function createThrottle(limits = LIMITS) {
  const seen = new Map();
  return (kind, now) => {
    const [n, win] = limits[kind] || [3, 0.1];
    const times = (seen.get(kind) || []).filter(t => now - t < win);
    if (times.length >= n) { seen.set(kind, times); return false; }
    times.push(now); seen.set(kind, times); return true;
  };
}

/** A horn now and then: from a running (not dwelling, not in a tunnel) train near the camera target. Each train waits
 *  HORN.perTrain seconds between horns, the whole region HORN.gap; a near train is likelier than a far one.
 *  heads: [{ line, train, x, z, v (km/h), hidden, kind }]. Returns the head that sounds, or null. */
export const HORN = { gap: 9, perTrain: 30, chance: 0.06, minKmh: 25 };
export function pickHorn(heads, cam, now, mem, rand = Math.random) {
  if (now - (mem.last ?? -1e9) < HORN.gap) return null;
  mem.trains ||= {};
  const hear = cam.dist * 0.6 + 8;
  let best = null, bestK = 0;
  for (const h of heads) {
    if (h.hidden || !(h.v >= HORN.minKmh) || h.kind === 'hyperloop') continue;
    const d = Math.hypot(h.x - cam.tx, h.z - cam.tz);
    if (d > hear) continue;
    if (now - (mem.trains[h.line + ':' + h.train] ?? -1e9) < HORN.perTrain) continue;
    const k = 1 - d / hear;
    if (k > bestK) { bestK = k; best = h; }
  }
  if (!best || rand() > HORN.chance * (0.4 + bestK)) return null;
  mem.last = now; mem.trains[best.line + ':' + best.train] = now;
  return best;
}

/** What each game moment plays. `ids` are Sound Lab ids tried in order (the first one the catalog has wins); `synth`
 *  is this game's own stand-in when none is there (js/audio/voices.js). The first id of a synth row is the id the
 *  Sound Lab should grow (a real recording) — once it exists the game plays it with no code change.
 *  gain, pitch [lo, hi], lp (low-pass Hz: further away / muffled), global (ignores zoom and place), duck [depth, s]. */
export const SOUNDS = {
  build: { ids: ['build.place'], gain: 0.5, pitch: [0.84, 0.94], lp: 2400 },                  // hammer on nails, softened: a construction knock
  zone: { ids: ['zone.brush'], synth: 'brush', gain: 0.55 },                                   // a light paint stroke
  clear: { ids: ['stone.crumble'], gain: 0.6, pitch: [0.8, 0.9], lp: 1300 },                   // a muffled collapse
  burnt: { ids: ['stone.crumble'], gain: 0.5, pitch: [0.75, 0.85], lp: 1000 },                 // a burnt-out building falls in
  buy: { ids: ['deed.stamp'], synth: 'stamp', gain: 0.8, global: true },                       // a stamp on the deed
  bad: { ids: ['ui.error'], gain: 0.4, global: true },                                         // a gentle refusal
  station: { ids: ['hvf.bell'], gain: 0.45, lp: 4200 },                                        // the platform bell
  line: { ids: ['train.horn'], synth: 'horn', gain: 0.7 },                                     // the first train leaves
  horn: { ids: ['train.horn'], synth: 'horn', gain: 0.8 },                                     // a train passing near the camera
  fire: { ids: ['fire.whoosh'], gain: 0.7, then: 'siren' },                                    // flames take hold, a siren answers
  siren: { ids: ['siren'], synth: 'siren', gain: 0.75, delay: 1.2, duck: [0.65, 4] },
  town: { ids: ['quest.complete'], gain: 0.35, lp: 2600 },                                     // a church bell for a new town
  milestone: { ids: ['crowd.cheer'], gain: 0.32, lp: 1100, global: true, duck: [0.55, 3] },    // a crowd's cheer far off
  link: { ids: ['quest.complete'], gain: 0.45, lp: 3000, global: true, duck: [0.6, 3] },       // first link: bells
  age: { ids: ['crowd.cheer'], gain: 0.25, lp: 900, global: true, delay: 2.2, swell: true },   // the music swells; a crowd far below
};
