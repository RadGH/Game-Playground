// Fauna Kit — the pure half (no three.js, no DOM): the matrix (data/fauna.json), what lives in a biome, and planFauna,
// which turns a Biome Kit plan (planBiome or planRegion) into a spawn list. Runs in a browser, in node, on a server.
// Same plan + same seed → the same spawn list.
import { makeRng, hashStr, clamp } from './rng.js';
import { habitatFits } from './shore.js';

async function load(file) {
  if (typeof process !== 'undefined' && process.versions?.node && typeof window === 'undefined') {
    const fs = await import('node:fs');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const r = await fetch(file);
  if (!r.ok) throw new Error(`faunakit: could not load ${file} (${r.status})`);
  return r.json();
}
export const FAUNA = await load(new URL('../data/fauna.json', import.meta.url));

/** Which drawing a kind uses: 'bird' (js/birds.js), 'critter' (js/critters.js) or 'model' (a GLB: fal / Quaternius / not made yet). */
export const BIRD_KINDS = Object.freeze(['songbird', 'crow', 'gull', 'hawk', 'owl', 'duck', 'goose', 'heron', 'parrot', 'hen', 'chick', 'duckling', 'bat', 'spirit_bird']);
export const CRITTER_KINDS = Object.freeze(['rabbit', 'hare', 'moon_hare', 'squirrel', 'rat', 'frog', 'spore_toad', 'fish', 'butterfly', 'moth', 'glow_moth', 'firefly', 'dragonfly', 'midges', 'snake', 'lizard', 'ember_salamander', 'crab', 'beetle', 'crystal_beetle', 'scorpion', 'sky_ray', 'bee']);
export function drawnBy(id) { return BIRD_KINDS.includes(id) ? 'bird' : CRITTER_KINDS.includes(id) ? 'critter' : 'model'; }

export const STATUS_LABEL = Object.freeze({ ready: 'Ready', 'free-model': 'Free model (blocky)', 'needs-paid': 'Needs a paid model' });
export const LEVELS = FAUNA.levels;

/** Every animal: [{ id, label, class, status, source, fantasy, drawn }] */
export function faunaList() {
  return Object.entries(FAUNA.kinds).map(([id, k]) => ({ id, label: k.label, class: k.class, status: k.status, source: k.source.kind, fantasy: !!k.fantasy, drawn: drawnBy(id), size: k.size }));
}
/** The full row of a kind, with its id. */
export function faunaKind(id) { const k = FAUNA.kinds[id]; return k ? { id, ...k } : null; }
export function faunaBiomes() { return Object.keys(FAUNA.biomes); }

const ACTIVE = { day: ['day', 'both', 'dusk'], night: ['night', 'both', 'dusk'], dusk: ['day', 'night', 'both', 'dusk'] };
/** How much of an animal is about at a time of day (dusk animals show half at full day / night; night ones are not out by day). */
export function activeShare(active, time = 'day') {
  if (!time || time === 'any') return 1;
  if (!ACTIVE[time].includes(active)) return 0;
  if (active === 'dusk' && time !== 'dusk') return 0.5;
  if (time === 'dusk' && active !== 'dusk' && active !== 'both') return 0.6;
  return 1;
}

/** What lives in a biome, most common first: [{ id, label, level, levelLabel, mult, group, active, temper, habitat, move, status, drawn }]. */
export function faunaFor(biomeId, { time = 'any' } = {}) {
  const row = FAUNA.biomes[biomeId];
  if (!row) return [];
  const out = [];
  for (const [id, v] of Object.entries(row)) {
    const k = FAUNA.kinds[id]; if (!k) continue;
    const o = typeof v === 'string' ? { c: v } : v;
    const active = o.active || k.active, share = activeShare(active, time);
    if (!share) continue;
    out.push({ id, label: k.label, level: o.c, levelLabel: LEVELS[o.c].label, mult: LEVELS[o.c].mult * share, group: o.group || k.group, active, temper: k.temper, habitat: k.habitat, move: k.move, status: k.status, drawn: drawnBy(id), class: k.class, fantasy: !!k.fantasy });
  }
  return out.sort((a, b) => b.mult - a.mult || a.id.localeCompare(b.id));
}

/** Bird perches on tree crowns: Tree Kit items ({ x, y, z, h }) → [{ x, y, z, tree }] — the outer top of each crown. */
export function perchesFromTrees(trees, { max = 200, seed = 1 } = {}) {
  const out = [], rng = makeRng(seed + 77);
  for (let i = 0; i < trees.length && out.length < max; i++) {
    const t = trees[i]; if (!t || !(t.h > 2)) continue;
    const a = rng() * Math.PI * 2, r = Math.min(t.h * 0.16, 4.5) * (0.5 + rng() * 0.5);
    out.push({ x: t.x + Math.cos(a) * r, y: (t.y || 0) + t.h * (0.8 + rng() * 0.12), z: t.z + Math.sin(a) * r, tree: t.id });
  }
  return out;
}

// Which Biome Kit props say "water is here" / "flowers are here" / "the shore is here".
const WATER_PROPS = /reed|cattail|puddle|pool|lily|river_stone/;
const FLOWER_PROPS = /flower|wildflower|glow_plant|glowcap/;
const SHORE_PROPS = /shore|shell|coral|driftwood/;
const WATER_BIOMES = new Set(['swamp_wetland', 'mangrove_coast', 'riparian', 'fen', 'beach', 'tide_shore', 'haunted_marsh', 'temperate_rainforest', 'tropical_rainforest', 'sea_cliffs']);

/**
 * A Biome Kit plan → a spawn list of animal groups.
 *   plan     planBiome(...) output ({ id, size, center, trees, rocks, props }) or planRegion(...) ({ bounds, biomes:[{ id, share }], … })
 *   opts     seed, time ('day' | 'night' | 'dusk' | 'any'), density (1 = the matrix's numbers), groundAt(x, z), avoid(x, z) → true to keep clear,
 *            water: [{ x, z, r, y }] extra pools / rivers the game knows about, roofs: [{ x, y, z }] extra perches (valley-draw.js perchesFromRoofs: House Kit ridges), fences: [{ x, y, z }] (valley.js perchesFromFences), classes: ['bird', …] to keep,
 *            maxGroups (default 120),
 *            waterGrid: faunakit/js/shore.js waterGrid(...) of the place's water (F2): every group's spot must fit its habitat there —
 *            water animals in water deep enough, shore / edge animals near it, land animals on dry ground; its shore and water spots
 *            (and rocks within a few metres of the water) are where shore and water animals look first
 * → { spawns: [{ id, kind, label, drawn, class, biome, count, x, y, z, radius, habitat, move, active, temper, status, seed, perches?, water? }], counts }
 */
export function planFauna(plan, opts = {}) {
  const { seed = 1, time = 'day', density = 1, groundAt = null, avoid = null, water = [], roofs = [], fences = [], classes = null, maxGroups = 120, waterGrid: WG = null } = opts;
  let x0, z0, x1, z1;
  if (plan.bounds) [x0, z0, x1, z1] = plan.bounds;
  else { const s = plan.size || 100, c = plan.center || [0, 0]; x0 = c[0] - s / 2; z0 = c[1] - s / 2; x1 = c[0] + s / 2; z1 = c[1] + s / 2; }
  const areaHa = ((x1 - x0) * (z1 - z0)) / 10000;
  const biomes = plan.biomes?.length ? plan.biomes : [{ id: plan.id, share: 1 }];
  const items = k => (plan[k] || []);
  const allPerches = perchesFromTrees(items('trees'), { seed, max: 400 }).concat(roofs.map(r => ({ ...r, roof: true })), fences.map(r => ({ ...r, fence: true })));
  const spawns = [];
  const inside = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const yAt = (x, z, fallback = 0) => (groundAt ? groundAt(x, z) : fallback);

  for (const b of biomes) {
    const rng = makeRng((seed * 7919 + hashStr(b.id)) >>> 0);
    const mine = it => !it.b || it.b === b.id || !plan.biomes;
    const trees = items('trees').filter(mine), rocks = items('rocks').filter(mine), props = items('props').filter(mine);
    const waterSpots = props.filter(p => WATER_PROPS.test(p.kind)).map(p => ({ x: p.x, z: p.z, y: p.y, r: 3 }))
      .concat(water, WG ? WG.waterSpots : []);
    const flowerSpots = props.filter(p => FLOWER_PROPS.test(p.kind));
    const shoreSpots = props.filter(p => SHORE_PROPS.test(p.kind)).concat(WG ? WG.shoreSpots.concat(rocks.filter(r => WG.at(r.x, r.z).dist <= 5)) : []);
    const anyItem = trees.length + rocks.length + props.length ? [...trees, ...rocks, ...props] : null;
    const wet = WATER_BIOMES.has(b.id) && !WG;   // (with the place's water known, "anywhere" is never the answer for a water animal)
    for (const f of faunaFor(b.id, { time })) {
      const k = FAUNA.kinds[f.id];
      if (classes && !classes.includes(f.drawn) && !classes.includes(f.class)) continue;
      const expected = k.perHa * f.mult * areaHa * (b.share ?? 1) * density;
      let n = Math.floor(expected); if (rng() < expected - n) n++;
      for (let g = 0; g < n; g++) {
        // where in the biome: by habitat, from what the plan put there
        const hab = pickHabitat(k.habitat, { trees, rocks, waterSpots, flowerSpots, shoreSpots, wet }, rng);
        if (!hab) break;                                    // e.g. fish with no water in this square
        let at = null;
        for (let tries = 0; tries < (WG ? 16 : 8) && !at; tries++) {
          let x, z, y = null;
          const src = hab.list?.length ? hab.list[Math.floor(rng() * hab.list.length)] : null;
          if (src) { const a = rng() * Math.PI * 2, r = (hab.near ?? 4) * rng(); x = src.x + Math.cos(a) * r; z = src.z + Math.sin(a) * r; if (src.y != null && hab.id === 'under_water') y = src.y; }
          else if (plan.biomes && anyItem) { const s = anyItem[Math.floor(rng() * anyItem.length)]; x = s.x + (rng() - 0.5) * 10; z = s.z + (rng() - 0.5) * 10; }
          else { x = x0 + (x1 - x0) * (0.06 + 0.88 * rng()); z = z0 + (z1 - z0) * (0.06 + 0.88 * rng()); }
          if (!inside(x, z)) continue;
          if (avoid && avoid(x, z) && hab.id !== 'sky' && !(WG && hab.id === 'shore')) continue;
          if (WG && !habitatFits(hab.id, WG.at(x, z))) continue;   // a seal never in cliff-top grass, a deer never in the sea
          at = { x, z, y: y ?? yAt(x, z, src?.y ?? 0) };
        }
        if (!at) continue;
        const count = rng.int(f.group[0], f.group[1]);
        const radius = clamp(Math.sqrt(count) * (k.size < 0.3 ? 2.2 : k.size * 3.5) + (f.move === 'soar' || f.move === 'circle' ? 30 : 0), 2, 70);
        const s = {
          id: `${b.id}:${f.id}:${g}`, kind: f.id, label: f.label, drawn: f.drawn, class: f.class, biome: b.id, count,
          x: round(at.x), y: round(at.y), z: round(at.z), radius: round(radius), habitat: hab.id, move: f.move, active: f.active,
          temper: f.temper, status: f.status, seed: (rng() * 1e9) >>> 0,
        };
        if (f.drawn === 'bird' && (k.habitat.includes('trees') || k.habitat.includes('canopy') || k.habitat.includes('roofs') || k.habitat.includes('rocks'))) {
          s.perches = nearest(allPerches, at.x, at.z, 10).map(p => ({ x: round(p.x), y: round(p.y), z: round(p.z) }));
        }
        if (hab.id === 'water' || hab.id === 'under_water' || hab.id === 'water_edge') s.water = true;
        spawns.push(s);
        if (spawns.length >= maxGroups) break;
      }
      if (spawns.length >= maxGroups) break;
    }
  }
  const counts = { groups: spawns.length, animals: spawns.reduce((a, s) => a + s.count, 0), byDrawn: {} };
  for (const s of spawns) counts.byDrawn[s.drawn] = (counts.byDrawn[s.drawn] || 0) + s.count;
  return { spawns, counts, time };
}

function pickHabitat(habitats, spots, rng) {
  // try the kind's habitats in a random order; water animals need water
  const order = habitats.slice();
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const h of order) {
    if (h === 'under_water' || h === 'water') { if (spots.waterSpots.length) return { id: h, list: spots.waterSpots, near: 2.5 }; if (spots.wet && h === 'water') return { id: h, list: null }; continue; }
    if (h === 'water_edge') { if (spots.waterSpots.length) return { id: h, list: spots.waterSpots, near: 5 }; if (spots.wet) return { id: h, list: null }; continue; }
    if (h === 'trees' || h === 'canopy') { if (spots.trees.length) return { id: h, list: spots.trees, near: 6 }; continue; }
    if (h === 'rocks' || h === 'ruins' || h === 'caves') { if (spots.rocks.length) return { id: h, list: spots.rocks, near: 3 }; continue; }
    if (h === 'flowers') { if (spots.flowerSpots.length) return { id: h, list: spots.flowerSpots, near: 3 }; continue; }
    if (h === 'shore') { if (spots.shoreSpots.length) return { id: h, list: spots.shoreSpots, near: 6 }; if (spots.wet) return { id: h, list: null }; continue; }
    return { id: h, list: null };                          // open, ground, sky, farm, burrow, roofs, lights: anywhere
  }
  return null;
}
function nearest(list, x, z, n) {
  return list.map(p => ({ p, d: (p.x - x) ** 2 + (p.z - z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, n).map(o => o.p);
}
const round = v => Math.round(v * 100) / 100;
