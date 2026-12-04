// Biome Kit — the PLANNING half: pure (no three.js, no DOM), so a game server, a world generator or a test can run it.
// It turns a biome id into plain data — where every tree, rock and prop stands, how it sits on the ground, and the
// colliders — and the drawing half (build.js) turns that data into meshes. Trees are planted by the Tree Kit's own
// planner (treekit/js/biome.js planBiome); rocks and props come from data/biomes.json.
//
//   biomeList()                       → [{ id, label, kind, family, about }]
//   getBiome(id)                      → the catalogue row (data/biomes.json), with `id`
//   propKinds()                       → [{ id, label, group, solid, fantasy }]
//   planBiome(id, { size, seed, groundAt, avoid, keep, density, center, season })
//       → { id, label, size, center, season, snow, ground, trees, shrubs, deadwood, piles, rocks, props, colliders, counts }
//   pickBiome({ temperature, moisture, elevation, fantasy, magic, aura, coast, river, volcanic }) → id
//   rankBiomes(same)                  → [{ id, score }] best first (score 0 = inside every range)
//   planRegion({ biomeAt, bounds, seed, groundAt, avoid, density, blend }) → one plan for a map of many biomes
//   groundBlend(biomeAt, x, z, blend) → { color: [r, g, b] 0..1, weights: [one per surface] } (soft borders)
//   fromAlias(source, name)           → a biome id for another generator's biome name (World Forge, World Build…)
//   grassOf(id) / grassAt(biomeAt, x, z, blend) → the grass field there: { density, dry, height }
//   rockSetOf(id)                     → the biome's rock family (data/rocks.json): { id, label, stone, moss, snow, shapes, features, tint }
//   rockFor(id, shape, { seed, x, z }) → { kind, stone, moss, snow, tone } — the drop-in: a generic shape name (pebbles,
//                                       stone, boulder, mossy, slab, outcrop, cluster, split) as this biome draws it
//   stoneOf(kind, set) / rockLook(kind, set, biome, hash) → which painted stone a kind wears, and its moss / snow / tone
//
// A placed rock or prop: { kind, x, y, z, rot, size, scale, look, normal: [nx, ny, nz], tone, b (biome id), solid }; a
//   rock also { stone (data/rocks.json stones id), moss 0..1, snow 0..1 } — the painted stone it wears and what lies on its top.
//   y is where its base sits: the lowest ground under its footprint (upright things), or a plane laid on the slope
//   (slope / decal things) — never above the ground anywhere under it (lessons rule 22 / 25: nothing floats).
// A collider: { x, z, r, h, kind, of } — circles at body height, measured from the drawn models (data/props.json looks,
//   data/trunks.json for trees), so what you bump into is what you see.
import { BIOMES, PROPS, ROCKS, TRUNKS, TRUNK_AGES, LOOKS } from './data.js';
import { planBiome as treekitPlan } from '../../treekit/js/biome.js';
import { BIOMES as TK_BIOMES, SPECIES } from '../../treekit/js/species.js';

const TAU = Math.PI * 2;
export const SURFACES = BIOMES.surfaces;
export { LOOKS };

// ------------------------------------------------------------------ small pure helpers
export function rngOf(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const rand = (r, a, b) => a + (b - a) * r();
const lerp = (a, b, t) => a + (b - a) * t;
const flat0 = () => 0;
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

export const biomeList = () => Object.entries(BIOMES.biomes).map(([id, b]) => ({ id, label: b.label, kind: b.kind, family: b.family, about: b.about }));
export function getBiome(id) {
  const b = BIOMES.biomes[id];
  if (!b) throw new Error(`biomekit: no biome "${id}" (biomeList() lists them)`);
  return { id, ...b };
}
/** A biome's grass field: { density 0..1, dry 0..1, height m } (data/biomes.json `grass`). */
export const grassOf = id => BIOMES.biomes[id]?.grass || { density: 0, dry: 0, height: 0.4 };
/** The grass at a spot, averaged across a border (`blend` metres) — for a game's own grass shader. */
export function grassAt(biomeAt, x, z, blend = 8) {
  let d = 0, dry = 0, h = 0, n = 0;
  for (const [dx, dz] of [[0, 0], [blend, 0], [-blend, 0], [0, blend], [0, -blend]]) { const g = grassOf(biomeAt(x + dx, z + dz)); d += g.density; dry += g.dry; h += g.height; n++; }
  return { density: d / n, dry: dry / n, height: h / n };
}
export const propKinds = () => Object.entries(PROPS.kinds).map(([id, p]) => ({ id, label: p.label, group: p.group, solid: !!p.solid, fantasy: !!p.fantasy, material: p.material }));
export function fromAlias(source, name) {
  const t = BIOMES.aliases[source];
  if (!t) throw new Error(`biomekit: no alias table "${source}" (${Object.keys(BIOMES.aliases).join(', ')})`);
  return t[name] ?? null;
}

/** A prop's footprint at a size: its measured colliders (look `look`) scaled, and the radius that holds them all. */
export function propFootprint(kind, look, size) {
  const P = PROPS.kinds[kind], L = P.looks?.[look % LOOKS] || P.looks?.[0];
  const scale = size / P.ref * (P.sizeIs === 'scale' ? P.ref : 1);
  const cols = (L?.cols || [[0, 0, 0.5]]).map(([x, z, r]) => [x * P.ref * scale, z * P.ref * scale, r * P.ref * scale]);
  const reach = cols.reduce((m, [x, z, r]) => Math.max(m, Math.hypot(x, z) + r), 0.05);
  return { scale, cols, reach, height: (L?.h ?? 1) * P.ref * scale };
}

/** The trunk radius (where a walker meets it) of a Tree Kit tree h metres tall — measured by tools/measure.mjs. */
export const trunkOf = (id, h) => (TRUNKS[id] ?? 0.035) * h;
/**
 * The radius to BUMP INTO: the drawn trunk of a tree of that age (an ancient trunk is far stouter than a grown one, and
 * flares out at the foot), never less than trunkOf. ages: the tree's age and what it became (an ancient tree gone dead).
 * Owner 2026-11-30: bears walked into the massive trees — their colliders were the grown tree's ratio, half the drawn trunk.
 */
export function trunkHit(id, h, ...ages) {
  const A = TRUNK_AGES[id]; let k = TRUNKS[id] ?? 0.035;
  if (A) for (const s of ages) if (A[s || 'mature'] > k) k = A[s || 'mature'];
  return k * h;
}

// ------------------------------------------------------------------ rocks: painted stones, sets per biome (data/rocks.json)
/** Can this kind wear a painted stone? Rock-material kinds, and the glowing rocks that are not fantasy (lava rock, ore). */
export const stoneable = kind => { const P = PROPS.kinds[kind]; return !!P && (P.material === 'rock' || (P.material === 'glowrock' && !P.fantasy)); };
export const stoneList = () => Object.entries(ROCKS.stones).map(([id, s]) => ({ id, label: s.label, texture: s.texture }));
export const rockSets = () => Object.entries(ROCKS.sets).map(([id, s]) => ({ id, label: s.label, about: s.about, stone: s.stone }));
/** A biome's rock family: its set from data/rocks.json, with the biome's own tint and moss. */
export function rockSetOf(id) {
  const B = BIOMES.biomes[id] || {}, S = ROCKS.sets[B.rockSet] || ROCKS.sets.generic;
  return { id: B.rockSet || 'generic', ...S, moss: B.rockMoss ?? S.moss ?? 0, snow: Math.max(B.ground?.snow ?? 0, S.snow ?? 0), tint: B.rockTint || null };
}
/** Which painted stone a kind wears in a set (null: it keeps its own colours — ice, crystals, coral). */
export const stoneOf = (kind, set) => (stoneable(kind) ? (set.kindStone?.[kind] || set.stone || 'granite') : null);
const mulHex = (a, b) => { const x = hexRgb(a), y = hexRgb(b); return '#' + x.map((v, i) => Math.round(Math.min(1, v * y[i]) * 255).toString(16).padStart(2, '0')).join(''); };
/** The look of one rock of `kind` in a set: stone, moss, snow and a seeded tone (u = 0..1 from its spot). */
export function rockLook(kind, set, u = 0.5, entry = {}) {
  const stone = entry.stone ?? stoneOf(kind, set);
  const S = stone && ROCKS.stones[stone];
  let tone = entry.tone || PROPS.kinds[kind]?.tone || '#ffffff';
  if (S && !entry.tone) { tone = S.tones[Math.floor(u * S.tones.length) % S.tones.length]; if (set.tint) tone = mulHex(tone, set.tint); }
  // a mossy kind is mossy wherever it is; the rest take the set's (or the biome's) moss
  const moss = entry.moss ?? (!S ? 0 : kind === 'mossy_boulder' ? Math.max(0.9, set.moss || 0) : set.moss || 0);
  return { stone: S ? stone : null, moss, snow: set.snow || 0, tone };
}
/** The drop-in: a generic shape (pebbles, stone, boulder, mossy, slab, outcrop, cluster, split) as biome `id` draws it. */
export function rockFor(id, shape, { seed = 0, x = 0, z = 0 } = {}) {
  const set = rockSetOf(id), kind = set.shapes?.[shape] || ROCKS.sets.generic.shapes[shape] || shape;
  if (!PROPS.kinds[kind]) throw new Error(`biomekit: no rock shape "${shape}" (pebbles, stone, boulder, mossy, slab, outcrop, cluster, split)`);
  const u = (hashStr(`${seed}:${Math.round(x * 10)}:${Math.round(z * 10)}`) & 0xffff) / 0x10000;
  return { kind, ...rockLook(kind, set, u) };
}

// ------------------------------------------------------------------ a spatial hash of circles (what is already standing)
function circles(cell = 8) {
  const map = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  return {
    add(x, z, r) { const i = Math.floor(x / cell), j = Math.floor(z / cell), k = key(i, j); (map.get(k) || map.set(k, []).get(k)).push([x, z, r]); },
    hits(x, z, r, gap = 0) {
      const reach = Math.ceil((r + 12) / cell), i0 = Math.floor(x / cell), j0 = Math.floor(z / cell);
      for (let i = i0 - reach; i <= i0 + reach; i++) for (let j = j0 - reach; j <= j0 + reach; j++) {
        const list = map.get(key(i, j)); if (!list) continue;
        for (const [cx, cz, cr] of list) if (Math.hypot(cx - x, cz - z) < cr + r + gap) return true;
      }
      return false;
    },
  };
}

// ------------------------------------------------------------------ sitting on the ground
const RING = Array.from({ length: 12 }, (_, i) => [Math.cos(i / 12 * TAU), Math.sin(i / 12 * TAU)]);
const SETTLE = 0.04;   // metres a thing is settled below the lowest sampled ground (the ground between samples can dip a little)
/** Where a thing of footprint radius R at x, z sits: upright → the lowest ground under it; slope / decal → a plane laid
 *  along the ground, lowered until it is nowhere above it. → { y, normal } */
export function seat(groundAt, x, z, R, align = 'upright') {
  const pts = [[x, z]], n = Math.max(12, Math.min(64, Math.ceil(R * 4)));   // about a sample every 1.5 m round a big thing
  for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); pts.push([x + c * R, z + s * R], [x + c * R * 0.5, z + s * R * 0.5]); if (R > 2) pts.push([x + c * R * 0.75, z + s * R * 0.75]); }
  if (align === 'upright') {
    let y = Infinity; for (const [px, pz] of pts) y = Math.min(y, groundAt(px, pz));
    return { y: y - SETTLE, normal: [0, 1, 0] };
  }
  const g0 = groundAt(x, z), d = Math.max(0.3, R);
  const gx = (groundAt(x + d, z) - groundAt(x - d, z)) / (2 * d), gz = (groundAt(x, z + d) - groundAt(x, z - d)) / (2 * d);
  let off = 0; for (const [px, pz] of pts) off = Math.min(off, groundAt(px, pz) - (g0 + gx * (px - x) + gz * (pz - z)));
  const nl = Math.hypot(gx, 1, gz);
  return { y: g0 + off + (align === 'decal' ? -0.005 : -SETTLE), normal: [-gx / nl, 1 / nl, -gz / nl] };
}

// ------------------------------------------------------------------ trees (the Tree Kit plants them)
function treesFor(B, { size, seed, season, density }) {
  if (typeof B.trees === 'string') return treekitPlan(B.trees, { size, seed, season, density });
  // a mix of our own, in the Tree Kit's format: lent to its planner for this one call (nothing is left behind in it)
  const key = `__biomekit_${B.id}`;
  TK_BIOMES.biomes[key] = { label: B.label, ...B.trees };
  try { return treekitPlan(key, { size, seed, season, density }); } finally { delete TK_BIOMES.biomes[key]; }
}
const isTree = id => SPECIES[id] && !['bush', 'bamboo', 'fern'].includes(SPECIES[id].form);

/**
 * Plan one biome on a square `size` metres across round `center`. `groundAt(x, z)` gives the ground height (flat when
 * left out); `avoid(x, z)` true = keep this spot clear (a road, a town, a river); `keep(x, z)` false = not this biome's
 * ground (planRegion uses it). Same arguments → the same plan, every time.
 */
export function planBiome(id, { size = 120, seed = 1, groundAt = flat0, avoid = null, keep = null, density = 1, center = [0, 0], season = null, solids = null } = {}) {
  const B = getBiome(id);
  const r = rngOf((seed * 2654435761 ^ hashStr(id)) >>> 0), [cx, cz] = center, half = size / 2, ha = size * size / 10000;
  const free = (x, z) => (!keep || keep(x, z)) && !(avoid && avoid(x, z));
  const freeRing = (x, z, R) => free(x, z) && (!avoid || RING.every(([c, s], i) => i % 2 || !avoid(x + c * R, z + s * R)));
  const taken = solids || circles();
  const colliders = [];
  // trees, bushes, deadwood and leaf piles: the Tree Kit's planting, moved to `center`, kept to this biome's ground
  const T = treesFor(B, { size, seed, season, density });
  const dead = B.treeState || {}, tr = rngOf(seed * 31 + 7);
  const trees = [], shrubs = [], deadwood = [], piles = [];
  for (const t of T.trees) {
    const x = t.x + cx, z = t.z + cz, rt = isTree(t.id) ? trunkOf(t.id, t.h) : 0;
    if (!freeRing(x, z, Math.max(0.6, rt))) continue;
    if (rt > 0 && taken.hits(x, z, rt, 0.4)) continue;
    let state = t.state;
    if (['young', 'mature', 'ancient'].includes(state)) { const u = tr(); if (u < (dead.dead || 0)) state = 'dead'; else if (u < (dead.dead || 0) + (dead.bare || 0)) state = 'bare'; }
    const y = seat(groundAt, x, z, Math.max(0.5, rt)).y;
    trees.push({ ...t, x, z, y, state, b: id });
    if (rt > 0.08) { taken.add(x, z, rt); colliders.push({ x, z, r: trunkHit(t.id, t.h, t.state, state), h: t.h, kind: 'tree', of: t.id }); }   // spacing by rt keeps layouts; the collider is the drawn trunk
  }
  for (const t of T.shrubs) { const x = t.x + cx, z = t.z + cz; if (!free(x, z) || taken.hits(x, z, 0.3)) continue; shrubs.push({ ...t, x, z, y: seat(groundAt, x, z, 0.5).y, b: id }); }
  for (const t of T.deadwood) {
    const x = t.x + cx, z = t.z + cz, lying = t.state === 'fallen' || t.state === 'log', reach = lying ? t.h * 0.4 : trunkOf(t.id, t.h);
    if (!freeRing(x, z, reach) || taken.hits(x, z, lying ? reach * 0.5 : reach, 0.3)) continue;
    deadwood.push({ ...t, x, z, y: seat(groundAt, x, z, Math.max(0.5, lying ? reach * 0.5 : reach)).y, b: id });
    if (!lying) { const rt = trunkOf(t.id, t.h); taken.add(x, z, rt); colliders.push({ x, z, r: trunkHit(t.id, t.h, t.state), h: 1, kind: 'stump', of: t.id }); }
    else taken.add(x, z, reach * 0.5);   // keep rocks off a lying trunk (its own direction is the Tree Kit's; no collider yet — README "Parked")
  }
  for (const p of T.piles) { const x = p.x + cx, z = p.z + cz; if (free(x, z)) piles.push({ ...p, x, z, y: seat(groundAt, x, z, p.r, 'decal').y, b: id }); }
  // rocks and props: groups of a kind round a centre, the first of a group the biggest
  const set = rockSetOf(id);
  const place = (list, out) => {
    for (const e of list) {
      const P = PROPS.kinds[e.kind]; if (!P) continue;
      const n = Math.round(e.per * ha * density); if (n <= 0 && r() > e.per * ha * density) continue;
      const [c0, c1] = e.cluster || [1, 1], spread = e.spread ?? 2;
      let made = 0, guard = 0;
      while (made < Math.max(1, n) && guard++ < n * 3 + 6) {
        // a landmark's groups (great skulls, ruins, graves) stand near the middle, where you will come across them
        const span = e.landmark ? size * 0.32 : size, gx = cx + (r() - 0.5) * span, gz = cz + (r() - 0.5) * span, k = Math.max(1, Math.round(rand(r, c0, c1 + 0.999) - 0.5));
        for (let i = 0; i < k && made < Math.max(1, n); i++) {
          made++;
          const a = r() * TAU, d = i === 0 ? 0 : Math.sqrt(r()) * spread, x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
          if (Math.abs(x - cx) > half || Math.abs(z - cz) > half) continue;
          const sz = lerp(e.size[0], e.size[1], i === 0 ? 0.5 + r() * 0.5 : r() * 0.75), look = Math.floor(r() * LOOKS), rot = r() * TAU;
          const F = propFootprint(e.kind, look, sz);
          if (!freeRing(x, z, F.reach)) continue;
          if (P.solid && taken.hits(x, z, F.reach * 0.85, 0.3)) continue;
          if (!P.solid && taken.hits(x, z, Math.min(F.reach, 0.6) * 0.5)) continue;   // a tuft may stand by a rock, not inside it
          const s = seat(groundAt, x, z, F.reach * 0.9, P.align);
          const item = { kind: e.kind, x, y: s.y, z, rot, size: sz, scale: F.scale, look, normal: s.normal, tone: e.tone || P.tone, b: id, solid: !!P.solid };
          if (P.group === 'rocks' && P.material !== 'prop') Object.assign(item, rockLook(e.kind, set, (rot / TAU * 7.31) % 1, e));
          out.push(item);
          if (P.solid) {
            taken.add(x, z, F.reach * 0.85);
            const c = Math.cos(rot), sn = Math.sin(rot);
            // a model turned by `rot` about y: local (lx, lz) → world (x + lx·cos + lz·sin, z − lx·sin + lz·cos)
            for (const [lx, lz, lr] of F.cols) colliders.push({ x: x + lx * c + lz * sn, z: z - lx * sn + lz * c, r: lr, h: F.height, kind: e.kind, of: e.kind });
          }
        }
      }
    }
  };
  const rocks = [], props = [];
  place(B.rocks || [], rocks);
  place(B.props || [], props);
  const ssn = season || T.season;
  return {
    id, label: B.label, kind: B.kind, size, center, season: ssn,
    snow: B.ground.snow ?? T.snow ?? 0, ground: B.ground, mood: B.mood || 'clear',
    trees, shrubs, deadwood, piles, rocks, props, colliders,
    counts: { trees: trees.length, shrubs: shrubs.length, deadwood: deadwood.length, piles: piles.length, rocks: rocks.length, props: props.length, colliders: colliders.length },
  };
}

// ------------------------------------------------------------------ choosing a biome from a map's climate
const outside = (v, [a, b]) => (v < a ? a - v : v > b ? v - b : 0);
const centreDist = (v, [a, b]) => Math.abs(v - (a + b) / 2) / Math.max(0.05, b - a);
/** Every pickable biome scored for a spot (0 = inside every range; lower is better), best first. */
export function rankBiomes({ temperature = 0.5, moisture = 0.5, elevation = 0.2, fantasy = 0, magic = 0, aura = 0, coast = false, river = false, volcanic = false } = {}) {
  const out = [];
  for (const [id, b] of Object.entries(BIOMES.biomes)) {
    if (b.pick === false) continue;
    if (b.kind === 'fantasy' && !(fantasy > 0)) continue;
    if (b.needs === 'coast' && !coast) continue;
    if (b.needs === 'river' && !river) continue;
    if (b.needs === 'volcanic' && !volcanic) continue;
    const c = b.climate;
    let miss = outside(temperature, c.temperature) + outside(moisture, c.moisture) + outside(elevation, c.elevation);
    if (b.magic) miss += outside(magic, b.magic) * 2;
    if (b.aura) miss += outside(aura, b.aura);
    let score = miss * 10 + (centreDist(temperature, c.temperature) + centreDist(moisture, c.moisture) + centreDist(elevation, c.elevation)) * 0.05;
    if (b.needs && miss === 0) score -= 1;                         // a coast / river / volcano spot wants its own biome
    if (b.kind === 'fantasy' && miss === 0) score -= 0.5 + fantasy; // magic or aura in range: the fantasy biome wins
    out.push({ id, score: Math.round(score * 1000) / 1000 });
  }
  return out.sort((a, b) => a.score - b.score);
}
export const pickBiome = (spot = {}) => rankBiomes(spot)[0]?.id ?? 'meadow';

// ------------------------------------------------------------------ a region of many biomes (the world generator's door)
/** The biome that owns (x, z) with soft, dithered borders: the map is read `blend` metres off in a fixed random
 *  direction per spot, so neighbours interleave along a border instead of meeting on a straight line. */
export function ditherBiome(biomeAt, x, z, blend = 10) {
  if (!(blend > 0)) return biomeAt(x, z);
  const h = hashStr(`${Math.round(x * 4)},${Math.round(z * 4)}`), a = (h & 1023) / 1024 * TAU, d = ((h >>> 10) & 1023) / 1024 * blend;
  return biomeAt(x + Math.cos(a) * d, z + Math.sin(a) * d);
}

/** The ground's colour and surface weights at a spot: the biomes within `blend` metres, averaged (a soft border). */
export function groundBlend(biomeAt, x, z, blend = 10) {
  const col = [0, 0, 0], w = new Array(SURFACES.length).fill(0);
  const S = [[0, 0], ...RING.map(([c, s]) => [c * blend, s * blend]), ...RING.map(([c, s]) => [c * blend * 0.5, s * blend * 0.5])];
  let n = 0;
  for (const [dx, dz] of S) {
    const id = biomeAt(x + dx, z + dz), B = id && BIOMES.biomes[id]; if (!B) continue;
    const g = B.ground, c = hexRgb(g.color), k = dx === 0 && dz === 0 ? 2 : 1;
    col[0] += c[0] * k; col[1] += c[1] * k; col[2] += c[2] * k;
    const m = g.mix ?? 0.2;
    w[SURFACES.indexOf(g.surface)] += (1 - m) * k; if (g.second) w[SURFACES.indexOf(g.second)] += m * k;
    n += k;
  }
  if (!n) return { color: [0.45, 0.55, 0.3], weights: w.map((_, i) => (i === 0 ? 1 : 0)) };
  return { color: col.map(v => v / n), weights: w.map(v => v / n) };
}

/**
 * Plan a whole region from a biome map. biomeAt(x, z) → biome id (or null for water / nothing); bounds = [x0, z0, x1,
 * z1] in metres; avoid(x, z) → true where nothing may stand (roads, towns, rivers — a world generator passes its own).
 * Each biome present is planted over the whole region and keeps only its own (dithered) ground, so densities stay true
 * and borders mix. One shared collision map stops a rock from one biome landing in a tree from the next.
 */
export function planRegion({ biomeAt, bounds, seed = 1, groundAt = flat0, avoid = null, density = 1, blend = 10, scan = 8, season = null } = {}) {
  if (typeof biomeAt !== 'function') throw new Error('biomekit: planRegion needs biomeAt(x, z)');
  const [x0, z0, x1, z1] = bounds, w = x1 - x0, d = z1 - z0, size = Math.max(w, d), center = [(x0 + x1) / 2, (z0 + z1) / 2];
  const present = new Map();
  for (let x = x0 + scan / 2; x < x1; x += scan) for (let z = z0 + scan / 2; z < z1; z += scan) { const id = biomeAt(x, z); if (id && BIOMES.biomes[id]) present.set(id, (present.get(id) || 0) + 1); }
  const ids = [...present.keys()].sort((a, b) => present.get(b) - present.get(a));   // the biggest biome claims its spots first
  const solids = circles();
  const inBounds = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const out = { bounds, biomes: ids.map(id => ({ id, label: BIOMES.biomes[id].label, share: present.get(id) / [...present.values()].reduce((a, b) => a + b, 0) })), trees: [], shrubs: [], deadwood: [], piles: [], rocks: [], props: [], colliders: [] };
  for (const id of ids) {
    const p = planBiome(id, { size, seed: seed + hashStr(id) % 997, groundAt, avoid, density, center, season, solids, keep: (x, z) => inBounds(x, z) && ditherBiome(biomeAt, x, z, blend) === id });
    for (const k of ['trees', 'shrubs', 'deadwood', 'piles', 'rocks', 'props', 'colliders']) out[k].push(...p[k]);
  }
  out.counts = Object.fromEntries(['trees', 'shrubs', 'deadwood', 'piles', 'rocks', 'props', 'colliders'].map(k => [k, out[k].length]));
  return out;
}
