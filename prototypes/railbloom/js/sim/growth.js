// Zoned land comes alive: buildings rise on zoned tiles beside a road (a few a day, by demand), grow into bigger and
// taller ones as the town's Reach allows (§3), empty out without power, rebuild themselves in a new age's look, and
// sometimes burn. The progress bar the page shows for "how close to the next size" is levelFor() — the same rule.
import { N, parcelOf, tileCorners } from './worldgen.js';
import { STRUCT, ZONE, ZONE_KEYS, zoneOf, denOf, BST, DAYS_PER_MONTH } from './consts.js';
import { addBuilding, removeBuilding, markBuilding, markTile, event, idx } from './build.js';
import { hash01 } from './rng.js';
import { fireRadius } from './maps.js';

const STOREYS = {
  res: [null, [1, 2], [3, 6], [7, 16], [18, 40], [45, 80]],
  com: [null, [1, 2], [3, 8], [8, 20], [22, 55], [60, 100]],
  ind: [null, [1, 1], [2, 3], [3, 4]],
};
const SIZES = [null, [[1, 1]], [[2, 2], [2, 1], [1, 2], [1, 1]], [[3, 3], [2, 2], [3, 2], [2, 3]], [[3, 3], [2, 2]], [[4, 4], [3, 3]]];
export const LEVEL_NAMES = [null, 'Low', 'Medium', 'High', 'Towers', 'Arcology'];

/** The biggest level a zone tile may grow to in a town now: wanted density × Reach × water (× age for arcologies). */
export function levelFor(S, town, type, den, watered) {
  const T = S._T, r = town.reach;
  let byReach = 1;
  if (r >= T.reachMid) byReach = 2;
  if (r >= T.reachHigh) byReach = 3;
  if (r >= T.reachTowers) byReach = 4;
  if (r >= T.reachArcology && S.age >= 3) byReach = 5;
  let lvl = Math.min(byReach, den === 1 ? 1 : den === 2 ? 2 : 5);
  if (!watered) lvl = Math.min(lvl, 1);
  if (type === ZONE.IND) lvl = Math.min(lvl, 3);
  return lvl;
}
/** The next Reach threshold above the town's (for the HUD: "Towers at 30,000"). */
export function nextReach(S, town) {
  const T = S._T, r = town.reach;
  for (const [v, name] of [[T.reachMid, 'Medium density'], [T.reachHigh, 'High density'], [T.reachTowers, 'Towers'], [T.reachArcology, 'Arcology blocks']]) if (r < v) return { at: v, name };
  return null;
}

export function capacityOf(S, b) {
  const T = S._T, area = b.w * b.d;
  if (b.kind === 'res') return Math.round(b.st * area * T.peoplePerHomeFloorTile * (b.lvl === 1 ? 0.8 : 1));
  if (b.kind === 'com') return Math.round(b.st * area * T.jobsPerShopFloorTile);
  if (b.kind === 'ind') return Math.round(area * T.jobsPerFactoryTile * b.lvl);
  const D = S._D.byId[b.kind];
  return D?.jobs || 0;
}

const roadNext = (S, x, z) => { for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue; const j = idx(xx, zz); if (S.road[j] && S.road[j] < 3 && S.struct[j] === STRUCT.GROUND) return [dx, dz]; } return null; };

/** Can a w × d lot at (x, z) of zone `type` be used: every tile zoned that type, free (or holding a smaller building
 *  of the same zone that `absorb` allows), flat enough, the lot touching a ground road. → { faces } or null */
function lotOk(S, x, z, w, d, type, absorb) {
  const T = S._T, W = S.world;
  if (x < 0 || z < 0 || x + w > N || z + d > N) return null;
  let lo = Infinity, hi = -Infinity, face = null;
  for (let zz = z; zz < z + d; zz++) for (let xx = x; xx < x + w; xx++) {
    const i = idx(xx, zz);
    if (zoneOf(S.zone[i]) !== type || W.water[i]) return null;
    if (S.bld[i] >= 0 && !(absorb && absorb(S.buildings[S.bld[i]]))) return null;
    for (const h of tileCorners(W, xx, zz)) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (!face && (xx === x || zz === z || xx === x + w - 1 || zz === z + d - 1)) { const r = roadNext(S, xx, zz); if (r && !(xx + r[0] >= x && xx + r[0] < x + w && zz + r[1] >= z && zz + r[1] < z + d)) face = r; }
  }
  if (!face || hi - lo > T.buildSlope * Math.max(1, Math.min(w, d) * 0.8)) return null;
  // the model's front faces the road: rot 0 = front toward +z, 1 = −x… (City Kit convention: turned by rot × 90°)
  const rot = face[1] === 1 ? 0 : face[0] === -1 ? 1 : face[1] === -1 ? 2 : 3;
  return { rot };
}

function storeysFor(S, kind, lvl, town, seed, lv) {
  const [a, b] = STOREYS[kind][lvl];
  const t = Math.min(1, (lv / 255) * 0.7 + hash01(seed, 7, 0, 3) * 0.5);
  return Math.round(a + (b - a) * t);
}

function tryGrow(S, i, rng) {
  const T = S._T, x = i % N, z = (i - x) / N;
  const zv = S.zone[i], type = zoneOf(zv), den = denOf(zv) || 1;
  const town = S.towns[S.parcels[parcelOf(x, z)].town];
  if (!town || !type) return;
  const key = ZONE_KEYS[type], dem = town.demand[key[0]];
  const util = S.util[i], powered = util & 1, watered = (util & 2) > 0;
  const cur = S.bld[i] >= 0 ? S.buildings[S.bld[i]] : null;
  if (cur && (cur.civic || cur.s === BST.BUILDING || cur.s === BST.FIRE)) return;
  if (!powered) return;
  if (dem <= 0.02) return;
  const lv = S.maps.lv[i];
  const want = levelFor(S, town, type, den, watered);
  if (!cur) {
    if (rng() > T.growthChance * dem * (0.55 + lv / 400)) return;
    // try the biggest lot that fits around this tile, then smaller
    for (let lvl = want; lvl >= 1; lvl--) {
      for (const [w, d] of SIZES[lvl]) {
        for (let oz = 0; oz < d; oz++) for (let ox = 0; ox < w; ox++) {
          const lx = x - ox, lz = z - oz, ok = lotOk(S, lx, lz, w, d, type, null);
          if (!ok) continue;
          const seed = (hash01(lx, lz, S.seed, S.day) * 1e9) >>> 0;
          const b = addBuilding(S, { kind: key, x: lx, z: lz, w, d, rot: ok.rot, lvl, town: town.id, seed, built: S.day + 8 + Math.floor(rng() * 10) });
          b.st = storeysFor(S, key, lvl, town, seed, lv);
          b.cap = capacityOf(S, b);
          return;
        }
      }
    }
    return;
  }
  // a building that may grow: a bigger lot around it, taking in smaller neighbours of the same zone
  if (cur.lvl >= want) return;
  if (rng() > T.upgradeChance * dem * (0.5 + lv / 300)) return;
  const lvl = cur.lvl + 1;
  for (const [w, d] of SIZES[lvl]) {
    if (w < cur.w || d < cur.d) continue;
    for (let oz = 0; oz <= d - cur.d; oz++) for (let ox = 0; ox <= w - cur.w; ox++) {
      const lx = cur.x - ox, lz = cur.z - oz;
      const ok = lotOk(S, lx, lz, w, d, type, b => !b.civic && b.kind === key && b.lvl < lvl && b.s !== BST.FIRE);
      if (!ok) continue;
      const gone = new Set();
      for (let zz = lz; zz < lz + d; zz++) for (let xx = lx; xx < lx + w; xx++) { const j = idx(xx, zz); if (S.bld[j] >= 0) gone.add(S.bld[j]); }
      let pop = 0;
      for (const id of gone) { pop += S.buildings[id].pop; removeBuilding(S, id); }
      const seed = (hash01(lx, lz, S.seed, S.day + 1) * 1e9) >>> 0;
      const b = addBuilding(S, { kind: key, x: lx, z: lz, w, d, rot: ok.rot, lvl, town: town.id, seed, built: S.day + 14 + Math.floor(rng() * 12) });
      b.st = storeysFor(S, key, lvl, town, seed, lv);
      b.cap = capacityOf(S, b);
      b.pop = Math.min(b.cap, pop);           // people move into the new block
      return;
    }
  }
}

/** One day of growth: construction finishing, new and growing buildings, fires. */
export function growDay(S, rng) {
  const T = S._T;
  if (S._zonesDirty || !S._zoned) { S._zoned = []; for (let i = 0; i < S.zone.length; i++) if (S.zone[i]) S._zoned.push(i); S._zonesDirty = false; }
  for (const b of Object.values(S.buildings)) {
    if (b.s === BST.BUILDING && S.day >= b.built) { b.s = BST.OK; markBuilding(S, b.id); }
    if (b.s === BST.FIRE) burnDay(S, b);
  }
  const Z = S._zoned;
  if (Z.length) {
    const tries = Math.ceil(Z.length * T.growthTriesPerDay / 1000) + 3;
    for (let k = 0; k < tries; k++) tryGrow(S, Z[Math.floor(rng() * Z.length)], rng);
  }
  // fires: rare, likelier where no fire station covers
  const people = S.towns.reduce((s, t) => s + t.pop, 0);
  if (people > 300 && rng() < T.firesPerYear * people / 10000 / 360) {
    // (R7: never the power plant or the water works — one unlucky fire in a town with no fire station yet took the only
    // plant, and with it every building: the final playtest's first town went from 7,800 people to none)
    const list = Object.values(S.buildings).filter(b => b.s === BST.OK && b.kind !== 'townhall' && !(S._D.byId[b.kind]?.power > 0) && !(S._D.byId[b.kind]?.water > 0));
    if (list.length) {
      const b = list[Math.floor(rng() * list.length)];
      const cover = S.maps.fire[idx(b.x, b.z)];
      if (rng() > cover / 300) startFire(S, b);
    }
  }
}

export function startFire(S, b) {
  b.s = BST.FIRE; b.fire = S.day; markBuilding(S, b.id);
  // (R9) cover: the fire cover where it burns (0–255). Over FIRE_SAVED a station puts it out (burnDay) — the page only
  // raises the alarm for a fire nobody will reach
  event(S, { kind: 'fire', b: b.id, x: b.x + b.w / 2, z: b.z + b.d / 2, town: b.town, cover: S.maps.fire[idx(b.x, b.z)] || 0 });
}
export function putOut(S, b, how = 'crew') {
  if (b.s !== BST.FIRE) return;
  b.s = BST.OK; b.fire = 0; markBuilding(S, b.id);
  event(S, { kind: 'fireOut', b: b.id, how, town: b.town });
}
/** Fire cover above which a station reaches a fire before the building is lost (burnDay). */
export const FIRE_SAVED = 40;
/**
 * R10 — per town, once a month: how many of its buildings stand where no station would reach a fire in time, and how
 * many more stations would close the gap (a greedy pick: the spot that reaches the most unreached buildings, again
 * and again, until 5 % or fewer are left) — with a plain Fire Station and with each bigger kind open in this age.
 * t.fire = { all, open, add: [{ id, n, cost }], at: [x, z] | null }     (at = where the first new station does most)
 */
export function fireGaps(S) {
  const D = S._D, kinds = D.buildings.list.filter(d => d.cover?.fire && (d.age || 0) <= S.age && !(d.maxAge != null && S.age > d.maxAge));
  const per = S.towns.map(() => ({ all: 0, pts: [] }));
  for (const b of Object.values(S.buildings)) {
    const p = per[b.town]; if (!p || b.s === BST.ABANDONED) continue;
    p.all++;
    if (!(S.maps.fire[idx(b.x, b.z)] > FIRE_SAVED)) p.pts.push(b.x + b.w / 2, b.z + b.d / 2);
  }
  for (const t of S.towns) {
    const { all, pts } = per[t.id], n = pts.length / 2, out = { all, open: n, add: [], at: null };
    t.fire = out;
    if (!n || n <= all * 0.05) continue;
    for (const d of kinds) {
      if (d.reach && t.reach < d.reach) continue;
      const r2 = fireRadius(S, d) ** 2, left = new Uint8Array(n).fill(1), step = Math.max(1, Math.floor(n / 90));
      let open = n, count = 0, first = null;
      while (open > all * 0.05 && count < 12) {
        let best = -1, bestN = 0;
        for (let c = 0; c < n; c += step) {
          let k = 0; const cx = pts[c * 2], cz = pts[c * 2 + 1];
          for (let j = 0; j < n; j++) if (left[j] && (pts[j * 2] - cx) ** 2 + (pts[j * 2 + 1] - cz) ** 2 < r2) k++;
          if (k > bestN) { bestN = k; best = c; }
        }
        if (best < 0 || bestN < 2) break;
        const cx = pts[best * 2], cz = pts[best * 2 + 1];
        for (let j = 0; j < n; j++) if (left[j] && (pts[j * 2] - cx) ** 2 + (pts[j * 2 + 1] - cz) ** 2 < r2) { left[j] = 0; open--; }
        if (!first) first = [Math.round(cx), Math.round(cz)];
        count++;
      }
      if (count) { out.add.push({ id: d.id, n: count, cost: count * d.cost }); if (!out.at || d.id === 'fire') out.at = first; }
    }
  }
}
/** R9: buildings a town lost to fire in the last 12 months (its card, June on the council and the guide line read it). */
export const burntLastYear = (S, t) => (t?.burnt || []).filter(d => d > S.day - 360).length;
function burnDay(S, b) {
  const cover = S.maps.fire[idx(b.x, b.z)];
  const age = S.day - b.fire;
  if (cover > 120 && age >= 4) return putOut(S, b, 'station');
  if (cover > FIRE_SAVED && age >= 14) return putOut(S, b, 'station');
  if (age >= 40) {
    const t = S.towns[b.town]; if (t) t.burnt = [...(t.burnt || []).filter(d => d > S.day - 360), S.day];
    event(S, { kind: 'burnt', b: b.id, x: b.x + b.w / 2, z: b.z + b.d / 2, town: b.town }); removeBuilding(S, b.id);
  }
}

/** Once a month: people move in / out, jobs fill, buildings without power empty, old-age buildings rebuild. */
export function growMonth(S, rng) {
  const T = S._T;
  for (const b of Object.values(S.buildings)) {
    if (b.civic) { b.jobs = b.s === BST.OK && b.pw ? capacityOf(S, b) : 0; continue; }
    const town = S.towns[b.town];
    if (!town) continue;
    const dem = town.demand[b.kind[0]];
    if (b.s === BST.ABANDONED) { if (++b.bad > T.abandonMonths + 6) removeBuilding(S, b.id); continue; }
    if (b.s !== BST.OK) continue;
    if (!b.pw || dem < -0.55) {
      if (++b.bad >= T.abandonMonths) { b.s = BST.ABANDONED; b.pop = 0; b.jobs = 0; markBuilding(S, b.id); event(S, { kind: 'abandoned', b: b.id, town: b.town, why: b.pw ? 'demand' : 'power' }); }
      else { b.pop = Math.floor((b.pop || 0) * 0.85); b.jobs = Math.floor((b.jobs || 0) * 0.85); }
      continue;
    }
    b.bad = 0;
    const cap = b.cap || capacityOf(S, b);
    const v = b.kind === 'res' ? 'pop' : 'jobs';
    const gap = cap - (b[v] || 0);
    if (gap > 0 && dem > -0.1) b[v] = Math.min(cap, (b[v] || 0) + Math.ceil(gap * (0.4 + Math.max(0, dem) * 0.4)));
    else if (dem < -0.3) b[v] = Math.floor(b[v] * 0.93);
    // a building from an older age rebuilds in the new look, now and then
    if (b.age < S.age && rng() < T.rebuildAgeChance * (1 + S.maps.lv[idx(b.x, b.z)] / 255)) {
      b.age = S.age; b.s = BST.BUILDING; b.built = S.day + 10 + Math.floor(rng() * 10); markBuilding(S, b.id);
    }
  }
}
