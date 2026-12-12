// Realm Kit S3c — who lives where in a realm (pure: no three.js; the page, Node tests and a game server get the same
// answers). The Fauna Kit's matrix (faunakit/data/fauna.json: 60+ animals × the Biome Kit's 46 biomes) read at the biome
// under a point, the animals placed by what the ground there is: herds on open grass, forest animals under trees,
// small animals in the ground cover, birds in the sky and the crowns, water birds and fish on lakes and rivers, gulls
// and crabs on the shore. Same realm + seed + place + time of day + weather → the same animals, in any process.
//
//   const fauna = installFauna(realm)                 realm.fauna = fauna; realm.faunaAt = fauna.faunaAt
//   realm.faunaAt(x, z, { hours })                    what lives here: { biome, faunaBiome, water, kinds: [faunaFor rows] }
//   fauna.cellSpawns(i, j, { time, weather })         the animal groups of one 128 m cell (same cell + time + weather →
//                                                     the same list): [{ id, kind, drawn, biome, count, x, y, z, r, hab,
//                                                     move, temper, water, model, seed }]
//   fauna.spawnsNear(x, z, R, opts)                   every cell's groups within R (cells are sampled once and kept)
//   fauna.timeOf(hours) → 'day' | 'dusk' | 'night'    fauna.weatherOf(w) → 'fair' | 'cold' | 'rain' | 'storm' | 'snow'
//   createGroundCache(realm)(x, z)                    realm.groundAt (the drawn 2 m triangles) with its lattice points
//                                                     kept: ~40 µs a call → < 1 µs once the points are known (feet, herds)
//
// The time of day and the weather pick WHO is out (night animals only at night; insects not in rain or cold; fewer birds
// in rain, few in a storm); the place picks WHERE (a group never stands in water — unless it swims or wades — in a town
// or on a road; large animals keep off cliffs unless they climb). Nothing is stored: a cell is worked out from the realm.
import { faunaFor, FAUNA, drawnBy } from '../../faunakit/js/plan.js';
import { latticeHeights } from './nodebuild.js';

export const FAUNA_CELL = 128;                 // m (the trees' tile)
const SAMPLES = 5;                             // 5 × 5 ground samples a cell (every ~26 m)
const GROUND_STEP = 2;                         // the walked ground's lattice (realm.js GROUND_STEP)
/** Realm Kit's own biomes → the matrix row their animals come from (null: nothing lives there). */
export const REALM_FAUNA_BIOME = Object.freeze({ oasis: 'desert_xeric', desert_river: 'riparian', riverbed: 'riparian', salt_flat: 'sand_desert', dry_wash: 'desert_xeric', sea_floor: null });
export const faunaBiomeOf = b => (b in REALM_FAUNA_BIOME ? REALM_FAUNA_BIOME[b] : FAUNA.biomes[b] ? b : null);
const WATERY = new Set(['water', 'under_water', 'water_edge', 'shore']);
/** A kind that lives only by or in water (fish, ducks, frogs, crabs…): placed from the water, never from dry land. */
export const isWaterKind = id => { const h = FAUNA.kinds[id]?.habitat || []; return h.length > 0 && h.every(x => WATERY.has(x)) || h[0] === 'water' || h[0] === 'under_water'; };
/** How many groups per hectare the matrix gives, × this (the matrix is for a small biome plot; a realm needs more to be seen). */
// (R6, owner report realmkit 309: "I haven't seen any birds. Where are the birds?" — bird flocks × 2.2, more of them
// drawn at once, and they stay out while the god view is up to ~600 m over the ground: WILDLIFE_TIERS)
export const DENSITY = Object.freeze({ model: 3, bird: 2.2, critter: 1 });

/** The rigged model that draws a large animal (fauna.json set: fal.ai first, plain, not a monster; a tint as the stand-in; CC0 last). */
export function modelFor(kind) {
  const s = FAUNA.kinds[kind]?.set; if (!s) return null;
  const m = s.fal.find(x => x.role !== 'monster' && x.dress !== 'saddled' && !x.tint) || s.fal.find(x => x.tint) || s.cc0[0] || s.fal[0];
  return m?.model || null;
}
export const MODEL_TINT = Object.freeze({ shadow_hound: '#3a3350' });     // (no black: a deep violet-grey)

/** Time of day → the matrix's activity ('day' | 'dusk' | 'night'). */
export function timeOf(hours) { const h = ((hours % 24) + 24) % 24; return h < 5 || h >= 20.5 ? 'night' : h < 7 || h >= 18.5 ? 'dusk' : 'day'; }
/** A weather sample (realm.weatherAt or a picked kind) → a bucket the animals answer to. */
export function weatherOf(w) {
  if (!w) return 'fair';
  if (w.kind === 'storm' || (w.precip ?? 0) > 0.65) return 'storm';
  if ((w.snow ?? 0) > 0.25 || w.kind === 'snow') return 'snow';
  if ((w.rain ?? 0) > 0.2 || w.kind === 'rain') return 'rain';
  if ((w.tempC ?? 15) < 4) return 'cold';
  return 'fair';
}
/** The share of a kind that is out in this weather (large animals stay out and shelter under trees instead: the 3D side). */
export function weatherShare(id, wx = 'fair') {
  if (wx === 'fair') return 1;
  const K = FAUNA.kinds[id]; if (!K) return 0;
  const d = drawnBy(id), wet = (K.habitat || []).some(h => h === 'water' || h === 'water_edge');
  if (d === 'bird') return wet ? { cold: 0.9, rain: 0.8, storm: 0.3, snow: 0.4 }[wx] : { cold: 0.8, rain: 0.4, storm: 0.1, snow: 0.3 }[wx];
  if (K.class === 'insect' || id === 'glow_moth' || id === 'sky_ray') return { cold: 0.1, rain: 0.05, storm: 0, snow: 0 }[wx];
  if (id === 'frog' || id === 'spore_toad') return { cold: 0.3, rain: 1, storm: 0.6, snow: 0 }[wx];
  if (id === 'fish') return 1;
  if (K.class === 'cold' || id === 'ember_salamander' || id === 'crystal_beetle') return { cold: 0.2, rain: 0.3, storm: 0.1, snow: 0 }[wx];
  if (d === 'critter') return { cold: 0.8, rain: 0.6, storm: 0.3, snow: 0.5 }[wx];
  return 1;
}

// ---------------------------------------------------------------- small seeded helpers
function mix32(a) { a = Math.imul(a ^ (a >>> 16), 0x7feb352d); a = Math.imul(a ^ (a >>> 15), 0x846ca68b); return (a ^ (a >>> 16)) >>> 0; }
function hashOf(...parts) { let h = 0x811c9dc5; for (const p of parts) { if (typeof p === 'string') for (let i = 0; i < p.length; i++) h = Math.imul(h ^ p.charCodeAt(i), 16777619); else h = Math.imul(h ^ (p | 0), 16777619); h = mix32(h); } return h >>> 0; }
function rngOf(seed) {
  let a = seed || 0x9e3779b9;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  return r;
}
const r2 = v => Math.round(v * 100) / 100;

/** realm.groundAt with its 2 m lattice points kept (the same numbers: latticeHeights of one point is the block's point). */
export function createGroundCache(realm, { max = 120000 } = {}) {
  const pts = new Map(), one = new Float64Array(1), s = GROUND_STEP;
  const P = (i, j) => {
    const k = i * 131072 + j; let v = pts.get(k);
    if (v === undefined) { if (pts.size > max) pts.clear(); latticeHeights(realm, i * s, j * s, s, 1, 1, one); v = one[0]; pts.set(k, v); }
    return v;
  };
  const at = (x, z) => {
    const i = Math.floor(x / s), j = Math.floor(z / s), u = x / s - i, v = z / s - j;
    const h00 = P(i, j), h10 = P(i + 1, j), h01 = P(i, j + 1), h11 = P(i + 1, j + 1);
    return u >= v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h11 - h01) * u + (h01 - h00) * v;
  };
  at.size = () => pts.size;
  return at;
}

/**
 * The realm's animals. opts: seed (realm.seed), density ({ model, bird, critter } × the matrix), maxCells (kept samples)
 */
export function createRealmFauna(realm, { seed = realm.seed ?? 1, density = DENSITY, maxCells = 600 } = {}) {
  const C = FAUNA_CELL, S = realm.size, cells = new Map(), sOut = realm.newSurfaceOut();
  const stats = { sampled: 0, sampleMs: 0 };
  /** One ground sample: height, steepness, biome, water, trees, roads and towns. */
  function sample(x, z) {
    const h = realm.heightAt(x, z), hx = realm.heightAt(x + 2, z), hz = realm.heightAt(x, z + 2);
    const sl = Math.hypot(hx - h, hz - h) / 2, steep = 1 - 1 / Math.sqrt(1 + sl * sl);
    realm.surfaceAt(x, z, h, steep, sOut);
    const wet = sOut.water > h + 0.05;
    return { x, z, h, steep, wet, wy: wet ? sOut.water : null, depth: wet ? sOut.water - h : 0, sea: wet && sOut.still > -1 && sOut.still <= 0.05 && sOut.water <= 0.05,
      biome: sOut.biome, fb: faunaBiomeOf(sOut.biome), trees: sOut.trees, town: sOut.town, road: sOut.road, trail: sOut.trail };
  }
  /** A cell's 5 × 5 samples (kept). */
  function cell(i, j) {
    const key = i * 65536 + j;
    let c = cells.get(key);
    if (c) { cells.delete(key); cells.set(key, c); return c; }      // (most recently used last)
    const t0 = performance.now();
    const rnd = rngOf(hashOf(seed, i, j, 'cell')), list = [], step = C / SAMPLES;
    for (let b = 0; b < SAMPLES; b++) for (let a = 0; a < SAMPLES; a++) {
      const x = i * C + (a + 0.2 + 0.6 * rnd()) * step, z = j * C + (b + 0.2 + 0.6 * rnd()) * step;
      const s = x < 0 || z < 0 || x > S || z > S ? null : sample(x, z);
      if (s) { s.a = a; s.b = b; }
      list.push(s);
    }
    c = { i, j, samples: list, spawns: new Map() };
    cells.set(key, c);
    if (cells.size > maxCells) cells.delete(cells.keys().next().value);
    stats.sampled++; stats.sampleMs += performance.now() - t0;
    return c;
  }
  const at = (c, a, b) => (a < 0 || b < 0 || a >= SAMPLES || b >= SAMPLES ? null : c.samples[b * SAMPLES + a]);
  const wetNb = (c, s) => { for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const n = at(c, s.a + da, s.b + db); if (n?.wet) return n; } return null; };
  const dryLand = s => s && !s.wet && s.fb && s.town < 0.2;

  /** How far round (x, z) the water reaches (m, rings of 8 checks), up to max: a swimmer's area. */
  function waterRoom(x, z, wy, max = 26) {
    let room = 0;
    for (const r of [3, 6, 10, 15, 21, 28]) {
      if (r > max) break;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + r * 0.37, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, h = realm.heightAt(px, pz);
        realm.surfaceAt(px, pz, h, 0, sOut);
        if (!(sOut.water > h + 0.15) || Math.abs(sOut.water - wy) > 1.5) return room;
      }
      room = r;
    }
    return room;
  }
  /** Where in the cell a kind lives, by its habitats (in a seeded order), from the samples. */
  function pickSpot(c, K, id, rnd, waterRow) {
    const hab = K.habitat.slice();
    for (let k = hab.length - 1; k > 0; k--) { const q = Math.floor(rnd() * (k + 1)); [hab[k], hab[q]] = [hab[q], hab[k]]; }
    const S0 = c.samples, pick = list => (list.length ? list[Math.floor(rnd() * list.length)] : null);
    for (const h of hab) {
      let s = null, nb = null;
      if (h === 'under_water') s = pick(S0.filter(q => q?.wet && q.depth > 0.8 && (waterRow === 'beach') === q.sea));
      else if (h === 'water') s = pick(S0.filter(q => q?.wet && q.depth > 0.3 && (waterRow === 'beach') === q.sea));
      else if (h === 'water_edge' || h === 'shore') {
        const land = S0.filter(q => dryLand(q) && (nb = wetNb(c, q)) && (h === 'shore' ? nb.sea : (waterRow === 'beach') === nb.sea));
        s = pick(land); if (s) nb = wetNb(c, s);
      } else if (waterRow) continue;                 // the water row places only water kinds
      else if (h === 'trees' || h === 'canopy') s = pick(S0.filter(q => dryLand(q) && q.trees >= 25));
      else if (h === 'open' || h === 'flowers') s = pick(S0.filter(q => dryLand(q) && q.trees < 30 && q.steep < 0.3));
      else if (h === 'rocks' || h === 'caves' || h === 'ruins') s = pick(S0.filter(q => dryLand(q) && q.steep > 0.18));
      else if (h === 'sky' || h === 'ground' || h === 'burrow') s = pick(S0.filter(dryLand));
      else continue;                                // farm, roofs, lights: not in the wild
      if (s) return { hab: h, s, nb };
    }
    return null;
  }
  /** The exact spot is fine for this kind: dry, not in a town, large animals off roads and cliffs. */
  function spotOk(x, z, d, hab, K) {
    if (x < 2 || z < 2 || x > S - 2 || z > S - 2) return null;
    const s = sample(x, z);
    if (s.wet || s.town > 0.08 || !s.fb) return null;
    if (d === 'model') { if (s.road < 8 || s.trail < 2.5) return null; if (s.steep > (hab === 'rocks' ? 0.7 : 0.38)) return null; }
    else if (s.road < 1.5) return null;
    return s;
  }

  /** A cell's animal groups for a time of day and weather (kept per (time, weather)). */
  function cellSpawns(i, j, { time = 'day', weather = 'fair' } = {}) {
    const c = cell(i, j), key = time + ':' + weather;
    if (c.spawns.has(key)) return c.spawns.get(key);
    const out = [];
    const S0 = c.samples, n = S0.filter(Boolean).length || 1;
    // the land rows: each biome's share of the cell's dry ground
    const rows = new Map();
    for (const s of S0) if (dryLand(s)) rows.set(s.fb, (rows.get(s.fb) || 0) + 1 / n);
    // the water rows: the main land biome's row if it lists water animals; else fresh water → riparian, the sea → beach
    const fresh = S0.filter(s => s?.wet && !s.sea).length / n, salt = S0.filter(s => s?.sea).length / n;
    const main = [...rows.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    const wRow = sea => { if (main && Object.keys(FAUNA.biomes[main] || {}).some(id => isWaterKind(id))) return main; return sea ? 'beach' : 'riparian'; };
    const jobs = [];
    for (const [fb, share] of rows) jobs.push({ fb, share, water: null });
    if (fresh > 0) jobs.push({ fb: wRow(false), share: fresh + 0.15, water: 'fresh' });
    if (salt > 0) jobs.push({ fb: wRow(true), share: salt + 0.15, water: 'beach' });
    const ha = C * C / 10000;
    for (const job of jobs) {
      for (const f of faunaFor(job.fb, { time })) {
        const id = f.id, K = FAUNA.kinds[id], d = drawnBy(id);
        if (job.water ? !isWaterKind(id) && !(d === 'bird' && K.habitat.some(h => WATERY.has(h))) : isWaterKind(id)) continue;
        const model = d === 'model' ? modelFor(id) : null;
        if (d === 'model' && !model) continue;                    // no good model yet (seal, monkey): not drawn
        const rnd = rngOf(hashOf(seed, i, j, id, job.fb, time));
        const expected = K.perHa * f.mult * ha * job.share * (density[d] ?? 1);
        let groups = Math.floor(expected); if (rnd() < expected - groups) groups++;
        for (let g = 0; g < groups; g++) {
          const keep = rngOf(hashOf(seed, i, j, id, g, 'wx'))();      // the weather thins the same groups, never reshuffles
          const spot = pickSpot(c, K, id, rnd, job.water === 'beach' ? 'beach' : job.water ? 'fresh' : null);
          const count = rnd.int(f.group[0], f.group[1]);
          if (!spot || keep >= weatherShare(id, weather)) continue;
          let x = spot.s.x, z = spot.s.z, y = spot.s.h, water = null, r;
          if (spot.hab === 'water' || spot.hab === 'under_water') {
            water = spot.s.wy; y = water;
            const room = waterRoom(x, z, water, d === 'bird' ? 26 : 15);
            if (room < (d === 'bird' ? 6 : 3)) continue;              // too narrow to swim in (a stream between banks)
            r = room * 0.8;
          } else if (spot.hab === 'water_edge' || spot.hab === 'shore') {
            // on the bank, just short of the water
            const nb = spot.nb; let ok = null;
            for (const t of [0.55, 0.4, 0.25, 0.1]) { const px = x + (nb.x - x) * t, pz = z + (nb.z - z) * t, s = spotOk(px, pz, d, spot.hab, K); if (s) { ok = s; break; } }
            if (!ok) continue;
            x = ok.x; z = ok.z; y = ok.h; water = nb.wy;
            r = Math.min(12, Math.hypot(nb.x - x, nb.z - z) + 3);
          } else {
            let ok = null;
            for (let t = 0; t < 4 && !ok; t++) ok = spotOk(x + (rnd() - 0.5) * C / SAMPLES, z + (rnd() - 0.5) * C / SAMPLES, d, spot.hab, K);
            if (!ok) continue;
            x = ok.x; z = ok.z; y = ok.h;
          }
          const size = K.size || 1;
          r ??= d === 'bird' ? (K.habitat.includes('sky') || f.move === 'soar' || f.move === 'circle' || f.move === 'v-formation' ? 70 : 24)
            : d === 'model' ? Math.max(8, Math.sqrt(count) * size * 3.2) : Math.max(2.5, Math.min(14, Math.sqrt(count) * (size < 0.3 ? 2.2 : size * 3.5)));
          out.push({ id: `${i}:${j}:${id}:${job.fb}:${g}`, kind: id, label: f.label, drawn: d, cls: K.class, biome: job.fb, count, x: r2(x), y: r2(y), z: r2(z), r: r2(r),
            hab: spot.hab, move: f.move, temper: f.temper, active: f.active, water: water !== null ? r2(water) : null, model, seed: hashOf(seed, i, j, id, g) });
        }
      }
    }
    c.spawns.set(key, out);
    return out;
  }
  /** Every group in the cells within R of (x, z): opts { time, weather, hours } (hours → time). */
  function spawnsNear(x, z, R, opts = {}) {
    const time = opts.time || (opts.hours != null ? timeOf(opts.hours) : 'day'), weather = opts.weather || 'fair';
    const out = [];
    for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) {
      const cx = Math.max(i * C, Math.min(x, (i + 1) * C)), cz = Math.max(j * C, Math.min(z, (j + 1) * C));
      if (Math.hypot(cx - x, cz - z) > R) continue;
      for (const s of cellSpawns(i, j, { time, weather })) out.push(s);
    }
    return out;
  }
  /** What lives at a point: its biome, the matrix row its animals come from, and who (by the time of day). */
  function faunaAt(x, z, { hours = null, time = null } = {}) {
    const s = sample(x, z), t = time || (hours != null ? timeOf(hours) : 'any');
    if (s.wet) {
      const fb = s.sea ? 'beach' : 'riparian';
      return { biome: s.biome, faunaBiome: fb, water: true, kinds: faunaFor(fb, { time: t }).filter(f => isWaterKind(f.id) || f.drawn === 'bird' && FAUNA.kinds[f.id].habitat.some(h => WATERY.has(h))) };
    }
    return { biome: s.biome, faunaBiome: s.fb, water: false, town: s.town > 0.2, kinds: s.fb ? faunaFor(s.fb, { time: t }).filter(f => !isWaterKind(f.id)) : [] };
  }
  /** Is (x, z) somewhere a land animal can't stand (water, a cliff, a town)? For the crowd's `blocked`. */
  function blockedAt(x, z, steepMax = 0.5) {
    const h = realm.heightAt(x, z), hx = realm.heightAt(x + 1.5, z), hz = realm.heightAt(x, z + 1.5);
    const sl = Math.hypot(hx - h, hz - h) / 1.5;
    if (1 - 1 / Math.sqrt(1 + sl * sl) > steepMax) return true;
    realm.surfaceAt(x, z, h, 0, sOut);
    return sOut.water > h + 0.1 || sOut.town > 0.25;
  }
  return { CELL: C, cell, cellSpawns, spawnsNear, faunaAt, blockedAt, timeOf, weatherOf, weatherShare, modelFor, stats, sample };
}

/** How many groups are drawn near the camera, per quality tier (phones use Low): reach R (m), large animals (bodies, in
 *  at most `herds` herds of up to `perHerd`), bird flocks (each up to `birds`), small-animal groups; none above `up` m; large animals cast a sun shadow within `shadowR` m (each is its skinned body drawn again: ~0.13 ms an animal). */
export const WILDLIFE_TIERS = Object.freeze({
  low: { R: 150, large: 6, herds: 2, flocks: 4, critters: 4, birds: 14, up: 400, perHerd: 4, shadowR: 0 },
  medium: { R: 210, large: 12, herds: 4, flocks: 8, critters: 7, birds: 28, up: 600, perHerd: 5, shadowR: 20 },
  high: { R: 260, large: 18, herds: 5, flocks: 10, critters: 10, birds: 40, up: 800, perHerd: 6, shadowR: 40 },
});

/**
 * Which groups are drawn: nearest first, one group of every kind before any kind gets a second (so a meadow shows rabbits
 * AND butterflies AND larks, not ten rabbit warrens), within the tier's budget. all = spawnsNear(...) → the chosen spawns.
 */
export function chooseWildlife(all, c, T) {
  const seen = new Map(), out = [];
  const scored = all.map(s => ({ s, d: Math.hypot(s.x - c.x, s.z - c.z) })).filter(o => o.d < T.R).sort((a, b) => a.d - b.d || (a.s.id < b.s.id ? -1 : 1));
  const n = { herd: 0, large: 0, flock: 0, critter: 0 }, picked = new Set();
  for (const pass of [0, 1]) for (const o of scored) {
    const s = o.s; if (picked.has(s) || (pass === 0 && seen.has(s.kind)) || (seen.get(s.kind) || 0) >= 2) continue;   // (at most two groups of a kind)
    if (s.drawn === 'model') { const m = Math.min(s.count, T.perHerd); if (n.herd >= T.herds || n.large + m > T.large) continue; n.herd++; n.large += m; }
    else if (s.drawn === 'bird') { if (n.flock >= T.flocks) continue; n.flock++; }
    else { if (n.critter >= T.critters) continue; n.critter++; }
    seen.set(s.kind, (seen.get(s.kind) || 0) + 1); picked.add(s); out.push(s);
  }
  return out;
}

/** Make the realm's animals and hang them on the realm: realm.fauna, realm.faunaAt(x, z, { hours }). */
export function installFauna(realm, opts) {
  const f = createRealmFauna(realm, opts);
  realm.fauna = f; realm.faunaAt = f.faunaAt;
  return f;
}
