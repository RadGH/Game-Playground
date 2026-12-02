// Larkfield — foraging, dug finds and lost things (PLAN §2.11). PURE. Every area has fixed spawn spots (seeded per farm
// from data/forage.json _areas, never in water); each morning tuning forage.perArea.<area> of them fill with the season's
// finds (weather moves the odds), and picked spots stay empty until tomorrow. A glint shows within forage.glintRange
// (8 m in fog; +1 m a Foraging level; Keen eye +30 m). Picking costs no energy and gives Foraging XP 3.
//
//   AREAS                                       meadow · wood · river · isle · upper
//   areaSpots(data, farmSeed, area)             the area's fixed spots [{ id, at: [x, z] }] (same every day)
//   spawnDay(data, { farmSeed, absDay, season, weather, perks, extra }) → { day, spots: [{ id, area, at, item }] }
//   glintRange(data, { weather, level, perks })
//   visible(state, at, range)                   spots a player can see from `at`
//   pick(state, spotId, ctx)                    → { ok, why?, items, xp, lost?, seeds? } (marks the spot picked)
//   dugFind(rng, data)                          a hoe's 1 % (→ an item id | null)
//   lostOwner(data, item)                       whose lost thing it is
import { tune } from './clock.js';
import { createRng, hashSeed } from './rng.js';
import { itemOf } from './items.js';

export const AREAS = Object.freeze(['meadow', 'wood', 'river', 'isle', 'upper']);
const PER_KEY = { meadow: 'forage.perArea.meadow', wood: 'forage.perArea.wood', river: 'forage.perArea.river', isle: 'forage.perArea.isle', upper: 'forage.perArea.upper' };
export const perArea = (data, area) => tune(data, PER_KEY[area], 6);
const rows = data => Object.entries(data?.forage || {}).filter(([k]) => !k.startsWith('_'));

const inWater = (data, x, z) => {
  const b = data.world?.brief; if (!b) return false;
  for (const i of b.islands || []) if (((x - i.at[0]) / (i.radius[0] - 4)) ** 2 + ((z - i.at[1]) / (i.radius[1] - 4)) ** 2 <= 1) return false;   // dry land in a lake
  for (const l of b.lakes || []) if (((x - l.at[0]) / (l.radius[0] + 2)) ** 2 + ((z - l.at[1]) / (l.radius[1] + 2)) ** 2 <= 1) return true;
  for (const r of b.rivers || []) for (let i = 1; i < r.pts.length; i++) {
    const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r.width / 2 + 2) return true;
  }
  return false;
};

const spotCache = new Map();
/** The fixed spots of an area for this farm (seeded; never in water). */
export function areaSpots(data, farmSeed, area) {
  const key = `${farmSeed}:${area}`;
  if (spotCache.has(key) && spotCache.get(key).data === data.forage) return spotCache.get(key).spots;
  const A = data.forage?._areas?.[area] || {}, n = data.forage?._spotsPerArea ?? 28, rng = createRng(hashSeed('forage-spots', farmSeed, area));
  const spots = [];
  const farm = data.world?.map?.farm?.origin || data.world?.brief?.places?.lark_hollow?.at || null;
  for (let guard = 0; spots.length < n && guard < n * 40; guard++) {
    let x, z;
    if (A.farmEdge && farm && spots.length < n / 3) {
      // the farm's edges: a band 6–14 m inside the farm grid's border (hedges, the lane's verges)
      const side = rng.int(0, 3), t = rng.next(), d = 6 + rng.next() * 8;
      [x, z] = side === 0 ? [farm[0] - 130 + 260 * t, farm[1] - 110 + d] : side === 1 ? [farm[0] - 130 + 260 * t, farm[1] + 110 - d] : side === 2 ? [farm[0] - 130 + d, farm[1] - 110 + 220 * t] : [farm[0] + 130 - d, farm[1] - 110 + 220 * t];
    } else if (A.boxes) {
      const b = A.boxes[rng.int(0, A.boxes.length - 1)];
      x = b[0] + (b[2] - b[0]) * rng.next(); z = b[1] + (b[3] - b[1]) * rng.next();
    } else if (A.circle) {
      const [cx, cz, r] = A.circle, a = rng.next() * Math.PI * 2, rr = r * Math.sqrt(rng.next());
      x = cx + Math.cos(a) * rr; z = cz + Math.sin(a) * rr;
    } else if (A.river) {
      const river = (data.world?.brief?.rivers || []).find(r => r.id === A.river); if (!river) break;
      const i = rng.int(1, river.pts.length - 1), [ax, az] = river.pts[i - 1], [bx, bz] = river.pts[i], t = rng.next();
      const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len, off = (A.bank[0] + (A.bank[1] - A.bank[0]) * rng.next()) * (rng.chance(0.5) ? 1 : -1);
      x = ax + (bx - ax) * t + nx * off; z = az + (bz - az) * t + nz * off;
      if (A.zMin != null && z < A.zMin) continue;
    } else break;
    if (inWater(data, x, z)) continue;
    spots.push({ id: `${area}_${spots.length}`, at: [Math.round(x * 10) / 10, Math.round(z * 10) / 10] });
  }
  spotCache.set(key, { data: data.forage, spots });
  return spots;
}

/** What could grow in an area today, with weights (weather, Mushroom sense). */
export function pool(data, area, season, weather, perks = []) {
  const out = [];
  for (const [id, r] of rows(data)) {
    if (!r.areas.includes(area) || !r.seasons.includes(season)) continue;
    let w = (r.weight ?? 1) * (r.weather?.[weather] ?? 1);
    if (perks.includes('mushroom_sense') && r.tags.includes('mushroom') && (weather === 'rain' || weather === 'fog')) w *= 2;
    out.push([id, w]);
  }
  return out;
}

/** The morning's finds: forage.perArea.<area> spots per area (+1 with Keen eye, + `extra`), each with a seasonal find. */
export function spawnDay(data, { farmSeed, absDay, season, weather, perks = [], extra = 0 }) {
  const rng = createRng(hashSeed('forage-day', farmSeed, absDay));
  const spots = [];
  for (const area of AREAS) {
    const p = pool(data, area, season, weather, perks);
    if (!p.length) continue;
    const n = Math.max(0, perArea(data, area) + (perks.includes('keen_eye') ? 1 : 0) + extra);
    const all = rng.shuffle(areaSpots(data, farmSeed, area).slice()).slice(0, n);
    const total = p.reduce((a, [, w]) => a + w, 0);
    for (const s of all) {
      let t = rng.next() * total, item = p[0][0];
      for (const [id, w] of p) { t -= w; if (t <= 0) { item = id; break; } }
      spots.push({ id: s.id, area, at: s.at, item });
    }
  }
  return { day: absDay, spots, picked: [] };
}

export function glintRange(data, { weather = null, level = 1, perks = [] } = {}) {
  const base = weather === 'fog' ? 8 : tune(data, 'forage.glintRange', 16);
  return base + (level - 1) + (perks.includes('keen_eye') ? 30 : 0);
}
export const visible = (state, at, range) => (state?.spots || []).filter(s => !state.picked.includes(s.id) && Math.hypot(s.at[0] - at[0], s.at[1] - at[1]) <= range);

/**
 * Pick a find. ctx = { data, rng, level (Foraging), perks, season, from: [x, z] (must be within 2.5 m) }.
 * Quality: Fair, with a better tier more often as Foraging grows (Botanist: Fine or better). Gatherer: 20 % double.
 * Wild seeds: 15 % also 5 seeds of a crop in season. Lost things: 0.5 % (a townsperson's; starts a small request).
 */
export function pick(state, spotId, { data, rng, level = 1, perks = [], season = 'spring', from = null, lostHad = [] }) {
  const s = state?.spots?.find(x => x.id === spotId);
  if (!s || state.picked.includes(spotId)) return { ok: false, why: 'Nothing here' };
  if (from && Math.hypot(s.at[0] - from[0], s.at[1] - from[1]) > 2.5) return { ok: false, why: 'Too far away' };
  let q = 0; const roll = rng.next() + level * 0.04;
  if (roll > 1.15) q = 2; else if (roll > 0.8) q = 1;
  if (perks.includes('botanist')) q = Math.max(2, q);
  const items = [{ item: s.item, q, n: perks.includes('gatherer') && rng.chance(0.2) ? 2 : 1 }];
  let seeds = null, lost = null;
  if (perks.includes('wild_seeds') && rng.chance(0.15)) {
    const crops = Object.entries(data.crops || {}).filter(([k, c]) => !k.startsWith('_') && c.seasons?.includes(season) && !c.cover && itemOf(data, c.seed?.id));
    if (crops.length) { const c = crops[Math.floor(rng.next() * crops.length)][1]; seeds = { item: c.seed.id, q: 0, n: 5 }; items.push(seeds); }
  }
  if (rng.chance(0.005)) {
    const left = (data.forage?._lost || []).filter(l => !lostHad.includes(l.item) && itemOf(data, l.item));
    if (left.length) { lost = left[Math.floor(rng.next() * left.length)]; items.push({ item: lost.item, q: 0, n: 1 }); }
  }
  state.picked.push(spotId);
  return { ok: true, items, xp: 3, lost, seeds, spot: s };
}

/** The hoe turns something up on 1 % of the tiles it tills. */
export function dugFind(rng, data, chance = 0.01) {
  if (!rng.chance(chance)) return null;
  const f = (data.forage?._finds || []).filter(id => itemOf(data, id));
  return f.length ? f[Math.floor(rng.next() * f.length)] : null;
}
export const lostOwner = (data, item) => itemOf(data, item)?.owner || (data.forage?._lost || []).find(l => l.item === item)?.owner || null;
