// The mission board's offers, made from the live city (PLAN §7). Pure: it reads a state-shaped object (the page's mirror
// or the sim's S — same fields) and gives the same offers for the same city and month. Rolled once per game month;
// a fire is offered the moment one burns. Every offer says where, what for, the times for each medal and what it pays
// (missionReward — the same numbers the host pays).
//
//   const { month, offers } = makeMissions(M, T, { D })      offers: up to 3, a fire first when there is one
//   offer = { id, kind, vehicle: 'car' | 'heli', title, icon, goal, start: { x, z, yaw }, steps: [...], par: [gold, silver],
//             limit, town, building, x, z, reward: [null, bronze, silver, gold] ({ money, research }) }
//   step  = { type: 'reach' | 'hold' | 'hover' | 'photo' | 'pickup' | 'dropoff' | 'fire', x, z, r, t?, label, need?, wx?, wz? }
import { N, WATER } from '../sim/worldgen.js';
import { STRUCT, DIRS, BST, DAYS_PER_MONTH } from '../sim/consts.js';
import { missionReward } from '../sim/missions.js';
import { fmt } from '../../../../shared/format.js';

export const MISSION_KINDS = {
  inspect: { vehicle: 'car', name: 'Inspect a complaint', icon: 'megaphone' },
  delivery: { vehicle: 'car', name: 'Rush delivery', icon: 'package' },
  mayor: { vehicle: 'car', name: "Mayor's ride", icon: 'landmark' },
  fire: { vehicle: 'heli', name: 'Firefighting', icon: 'flame' },
  traffic: { vehicle: 'heli', name: 'Traffic report', icon: 'traffic-cone' },
  survey: { vehicle: 'heli', name: 'Line survey', icon: 'camera' },
  rescue: { vehicle: 'heli', name: 'Rescue', icon: 'life-buoy' },
};
/** Seconds added to a Mayor's ride for every bump. */
export const BUMP_SECONDS = 3;

const idx = (x, z) => z * N + x;
const hash = (a, b, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const centre = b => [b.x + b.w / 2, b.z + b.d / 2];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Tiles → "320 m" / "1.4 km". */
export function distText(tiles) { const m = tiles * 16; return m < 1000 ? `${fmt(Math.round(m / 10) * 10)} m` : `${fmt(m / 1000, { decimals: 1 })} km`; }
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** Which way from a to b (north = −z, east = +x, as the map is drawn). */
export function compass(a, b) { const ang = Math.atan2(b[0] - a[0], -(b[1] - a[1])); return COMPASS[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8]; }
const KIND_NAME = { res: 'Homes', com: 'Shops', ind: 'A factory' };
const WHO = { res: 'People in the homes', com: 'Shopkeepers', ind: 'Workers at a factory' };
const FIRE_NAME = { res: 'block of homes', com: 'shop', ind: 'factory' };
const waterName = v => (v === WATER.SEA ? 'the sea' : v === WATER.LAKE ? 'the lake' : 'the river');

/** The road tile nearest (x, z) (a free ground road), with a heading along the road: { x, z, yaw } or null. */
export function nearestRoad(M, x, z, maxR = 40) {
  const W = M.world;
  x = Math.floor(x); z = Math.floor(z);
  for (let r = 0; r <= maxR; r++) {
    let best = null, bd = Infinity;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const tx = x + dx, tz = z + dz;
      if (tx < 1 || tz < 1 || tx >= N - 1 || tz >= N - 1) continue;
      const i = idx(tx, tz);
      if (!M.road[i] || M.struct[i] !== STRUCT.GROUND || W.water[i]) continue;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = { tx, tz }; }
    }
    if (best) {
      const dirs = M.roadDir[idx(best.tx, best.tz)];
      let yaw = 0;
      for (let k = 0; k < 8; k++) if (dirs & (1 << k)) { yaw = Math.atan2(DIRS[k][0], DIRS[k][1]); break; }
      return { x: best.tx + 0.5, z: best.tz + 0.5, yaw };
    }
  }
  return null;
}

/** Road distances from a road tile along the road links: { d: Float32Array (Infinity = no road way), from: Int32Array }. */
export function roadField(M, sx, sz) {
  const d = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1);
  const s = idx(Math.floor(sx), Math.floor(sz));
  if (!M.road[s]) return { d, from };
  d[s] = 0;
  let q = [s];
  while (q.length) {
    const nq = [];
    for (const i of q) {
      const x = i % N, z = (i - x) / N, dirs = M.roadDir[i];
      for (let k = 0; k < 8; k++) {
        if (!(dirs & (1 << k))) continue;
        const nx = x + DIRS[k][0], nz = z + DIRS[k][1];
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        const j = idx(nx, nz);
        if (!M.road[j]) continue;
        const nd = d[i] + (k & 1 ? 1.414 : 1);
        if (nd < d[j] - 1e-6) { d[j] = nd; from[j] = i; nq.push(j); }
      }
    }
    q = nq;
  }
  return { d, from };
}
function roadPath(field, x, z) {
  const out = []; let i = idx(Math.floor(x), Math.floor(z));
  if (!isFinite(field.d[i])) return null;
  while (i >= 0) { const tx = i % N; out.push([tx + 0.5, (i - tx) / N + 0.5]); i = field.from[i]; }
  return out.reverse();
}

function times(T, vehicle, tiles, holds = 0) {
  const sp = vehicle === 'car' ? (T.driveCarSpeed || 1.9) * 0.72 : (T.driveHeliSpeed || 3.6) * 0.62;
  const est = tiles / sp + holds + 3;
  return { par: [Math.round(est * 1.3 + 3), Math.round(est * 1.8 + 6)], limit: Math.round(est * 2.8 + 20) };
}
const helipads = (M, D) => Object.values(M.buildings).filter(b => b.civic && b.s === BST.OK && (D?.byId?.[b.kind]?.helipad ?? (b.kind === 'fire' || b.kind === 'hospital')));
const nearestOf = (list, p) => { let best = null, bd = Infinity; for (const b of list) { const d = dist(centre(b), p); if (d < bd) { bd = d; best = b; } } return best; };
/** Where a helicopter takes off for a job at p: the nearest helipad (fire station, hospital), else the town hall. */
function heliStart(M, D, p, town) {
  const pad = nearestOf(helipads(M, D), p);
  if (pad) return { x: pad.x + pad.w / 2, z: pad.z + pad.d / 2, yaw: Math.atan2(p[0] - (pad.x + pad.w / 2), p[1] - (pad.z + pad.d / 2)), from: D?.byId?.[pad.kind]?.name || 'the helipad' };
  const t = town || M.towns[0];
  const h = t ? t.hall : [N / 2, N / 2];
  return { x: h[0], z: h[1], yaw: Math.atan2(p[0] - h[0], p[1] - h[1]), from: 'the Town Hall' };
}
function nearestWater(M, p, maxR = 90) {
  const W = M.world, x0 = Math.floor(p[0]), z0 = Math.floor(p[1]);
  for (let r = 1; r <= maxR; r++) {
    let best = null, bd = Infinity;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = x0 + dx, z = z0 + dz;
      if (x < 1 || z < 1 || x >= N - 1 || z >= N - 1) continue;
      const i = idx(x, z);
      if (!W.water[i] || M.road[i]) continue;
      // open water: its neighbours are water too (room to hover over it)
      if (!W.water[i - 1] || !W.water[i + 1] || !W.water[i - N] || !W.water[i + N]) continue;
      const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = [x + 0.5, z + 0.5, W.water[i]]; }
    }
    if (best) return best;
  }
  return null;
}
const townOf = (M, b) => M.towns[b?.town] || null;
const civicName = (D, b) => D?.byId?.[b.kind]?.name || 'building';

// ---------------------------------------------------------------- the seven kinds
function inspect(M, T, D) {
  let best = null, bl = Infinity;
  for (const b of Object.values(M.buildings)) {
    if (b.civic || b.s === BST.BUILDING) continue;
    const i = idx(b.x, b.z), u = M.util[i];
    const problem = !(u & 1) ? 'power' : !(u & 2) ? 'water' : null;
    if (!problem) continue;
    const lv = M.maps?.lv?.[i] ?? 0;
    if (lv < bl || (lv === bl && b.id < best.b.id)) { bl = lv; best = { b, problem }; }
  }
  if (!best) return null;
  const { b, problem } = best, t = townOf(M, b) || M.towns[0];
  if (!t) return null;
  const target = nearestRoad(M, ...centre(b), 6) || { x: centre(b)[0], z: centre(b)[1] };
  const start = nearestRoad(M, t.hall[0], t.hall[1]) || { x: t.hall[0], z: t.hall[1] + 1.6, yaw: 0 };
  const f = roadField(M, start.x, start.z), path = roadPath(f, target.x, target.z);
  const len = path ? f.d[idx(Math.floor(target.x), Math.floor(target.z))] : dist([start.x, start.z], [target.x, target.z]) * 1.4;
  const tm = times(T, 'car', len, 3);
  const what = KIND_NAME[b.kind] || 'Buildings';
  return {
    kind: 'inspect', building: b.id, town: t.id, x: target.x, z: target.z, start, ...tm,
    goal: `${WHO[b.kind] || 'People'} ${distText(dist(t.hall, centre(b)))} ${compass(t.hall, centre(b))} of ${t.name}'s Town Hall have no ${problem}. Drive there and take a look.`,
    steps: [{ type: 'hold', x: target.x, z: target.z, r: 1.3, t: 3, label: `${what} with no ${problem}` }],
  };
}

function delivery(M, T, D, seed) {
  const inds = Object.values(M.buildings).filter(b => b.kind === 'ind' && b.s === BST.OK);
  const coms = Object.values(M.buildings).filter(b => b.kind === 'com' && b.s === BST.OK);
  if (!inds.length || !coms.length) return null;
  const from = inds[Math.floor(hash(seed, 11) * inds.length)];
  const start = nearestRoad(M, ...centre(from), 6);
  if (!start) return null;
  const f = roadField(M, start.x, start.z);
  let best = null, bl = 0;
  for (const c of coms) {
    const r = nearestRoad(M, ...centre(c), 4); if (!r) continue;
    const L = f.d[idx(Math.floor(r.x), Math.floor(r.z))];
    if (!isFinite(L) || L > 110) continue;
    if (L > bl) { bl = L; best = { c, r }; }
  }
  if (!best || bl < 12) return null;
  const path = roadPath(f, best.r.x, best.r.z);
  const steps = [];
  const cps = bl > 45 ? 3 : 2;
  for (let k = 1; k <= cps; k++) { const p = path[Math.floor(path.length * k / (cps + 1))]; steps.push({ type: 'reach', x: p[0], z: p[1], r: 1.1, label: `Checkpoint ${k}` }); }
  steps.push({ type: 'hold', x: best.r.x, z: best.r.z, r: 1.2, t: 1, label: 'The shop' });
  const t = townOf(M, from) || M.towns[0], t2 = townOf(M, best.c) || t;
  return {
    kind: 'delivery', building: best.c.id, town: t2?.id ?? -1, x: best.r.x, z: best.r.z, start, ...times(T, 'car', bl, 1),
    goal: `Rush parts from a factory in ${t?.name || 'town'} to a shop ${distText(bl)} away${t2 && t2 !== t ? ` in ${t2.name}` : ''}, through ${cps} checkpoints.`,
    steps,
  };
}

function mayor(M, T, D, seed) {
  const towns = M.towns.filter(t => t && t.hall);
  if (!towns.length) return null;
  const t = towns[Math.floor(hash(seed, 21) * towns.length)];
  const start = nearestRoad(M, t.hall[0], t.hall[1]);
  if (!start) return null;
  const f = roadField(M, start.x, start.z);
  let best = null, bs = 0;
  for (const b of Object.values(M.buildings)) {
    if (b.s !== BST.OK || b.kind === 'townhall') continue;
    const r = nearestRoad(M, ...centre(b), 4); if (!r) continue;
    const L = f.d[idx(Math.floor(r.x), Math.floor(r.z))];
    if (!isFinite(L) || L < 10 || L > 120) continue;
    const score = L * (b.civic ? 2 : 1) + (b.civic && b.built > (M.day || 0) - 120 ? 80 : 0);   // a new civic building: a ribbon to cut
    if (score > bs) { bs = score; best = { b, r, L }; }
  }
  if (!best) return null;
  const { b, r, L } = best, where = b.civic ? `the new ${civicName(D, b)}` : `a ${b.kind === 'res' ? 'new block of homes' : b.kind === 'com' ? 'new shopping street' : 'new works'}`;
  const tm = times(T, 'car', L, 2);
  return {
    kind: 'mayor', building: b.id, town: t.id, x: r.x, z: r.z, start, ...tm,
    goal: `Drive the mayor from ${t.name}'s Town Hall to ${where} for a ribbon cutting. Smooth driving scores — every bump costs ${BUMP_SECONDS} s.`,
    steps: [{ type: 'hold', x: r.x, z: r.z, r: 1.2, t: 2, label: 'Ribbon cutting' }],
  };
}

function fire(M, T, D) {
  const burning = Object.values(M.buildings).filter(b => b.s === BST.FIRE).sort((a, b) => b.w * b.d * (b.st || 1) - a.w * a.d * (a.st || 1));
  for (const b of burning) {
    const p = centre(b), w = nearestWater(M, p);
    if (!w) continue;
    const t = townOf(M, b) || M.towns[0], start = heliStart(M, D, p, t);
    const need = (b.w * b.d >= 4 ? 2 : 1) + ((b.st || 1) > 10 ? 1 : 0);
    const run = dist([start.x, start.z], [w[0], w[1]]) + dist([w[0], w[1]], p) * (need * 2 - 1);
    return {
      kind: 'fire', building: b.id, town: t?.id ?? -1, x: p[0], z: p[1], start, ...times(T, 'heli', run, need * 3),
      goal: `A ${b.civic ? civicName(D, b) : FIRE_NAME[b.kind] || 'building'} in ${t?.name || 'town'} is burning. Scoop water from ${waterName(w[2])} and drop it on the fire${need > 1 ? ` (${need} drops)` : ''}.`,
      steps: [{ type: 'fire', x: p[0], z: p[1], r: Math.max(0.9, Math.max(b.w, b.d) * 0.6), need, wx: w[0], wz: w[1], label: 'The fire', building: b.id }],
    };
  }
  return null;
}

function traffic(M, T, D) {
  const tr = M.maps?.traffic;
  if (!tr) return null;
  const list = [];
  for (let i = 0; i < tr.length; i++) if (tr[i] > 70 && M.road[i]) list.push(i);
  list.sort((a, b) => tr[b] - tr[a] || a - b);
  const picks = [];
  for (const i of list) { const p = [i % N + 0.5, Math.floor(i / N) + 0.5]; if (picks.every(q => dist(q, p) >= 8)) picks.push(p); if (picks.length === 3) break; }
  if (!picks.length) return null;
  const parcelTown = M.parcels?.[Math.floor(picks[0][1] / 32) * 8 + Math.floor(picks[0][0] / 32)]?.town;
  const t = M.towns[parcelTown] || M.towns[0], start = heliStart(M, D, picks[0], t);
  // nearest first
  const order = [], left = picks.slice(); let at = [start.x, start.z];
  while (left.length) { left.sort((a, b) => dist(a, at) - dist(b, at)); const p = left.shift(); order.push(p); at = p; }
  let run = 0; at = [start.x, start.z]; for (const p of order) { run += dist(at, p); at = p; }
  return {
    kind: 'traffic', town: t?.id ?? -1, x: order[0][0], z: order[0][1], start, ...times(T, 'heli', run, order.length * 4),
    goal: `Hover over the ${order.length === 1 ? 'worst jam' : `${order.length} worst jams`} in ${t?.name || 'the region'} for 4 s ${order.length === 1 ? '' : 'each '}so the radio can report them.`,
    steps: order.map((p, k) => ({ type: 'hover', x: p[0], z: p[1], r: 1.6, t: 4, label: `Jam ${k + 1}` })),
  };
}

function survey(M, T, D, seed) {
  const W = M.world, towns = M.towns.filter(t => t && t.hall);
  if (!towns.length) return null;
  let a, b, aName, bName, town;
  if (towns.length >= 2) {
    const i = Math.floor(hash(seed, 31) * towns.length); let j = Math.floor(hash(seed, 32) * (towns.length - 1)); if (j >= i) j++;
    a = towns[i].hall; b = towns[j].hall; bName = towns[j].name;
    aName = towns[i].name; town = towns[i].id;
  } else {
    const e = (W.edgeLinks || []).find(l => l.kind === 'rail') || (W.edgeLinks || [])[0];
    if (!e) return null;
    a = towns[0].hall; b = [Math.min(N - 3, Math.max(2, e.x)), Math.min(N - 3, Math.max(2, e.z))]; bName = 'the edge of the region';
    aName = towns[0].name; town = towns[0].id;
  }
  let L = dist(a, b);
  if (L < 16) return null;
  let part = '';
  if (L > 100) { b = [a[0] + (b[0] - a[0]) * 100 / L, a[1] + (b[1] - a[1]) * 100 / L]; L = 100; part = `the first ${distText(L)} of `; }
  const n = Math.max(2, Math.ceil(L)), hA = W.H[Math.floor(a[1]) * (N + 1) + Math.floor(a[0])], hB = W.H[Math.floor(b[1]) * (N + 1) + Math.floor(b[0])];
  const sites = [];
  let wet = 0, ridge = { k: -1, ex: 0 };
  for (let k = 1; k < n; k++) {
    const u = k / n, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, i = idx(Math.floor(x), Math.floor(z));
    if (W.water[i]) wet++;
    else if (wet) { if (wet >= 2) sites.push({ u: (k - wet / 2) / n, what: 'bridge site' }); wet = 0; }
    const ex = W.H[Math.floor(z) * (N + 1) + Math.floor(x)] - (hA + (hB - hA) * u);
    if (ex > 20 && ex > ridge.ex) ridge = { k, ex };
    else if (ridge.k >= 0 && ex < 4) { sites.push({ u: ridge.k / n, what: 'tunnel site' }); ridge = { k: -1, ex: 0 }; }
  }
  if (ridge.k >= 0) sites.push({ u: ridge.k / n, what: 'tunnel site' });
  const photos = sites.sort((p, q) => p.u - q.u).filter((s, k, arr) => !k || (s.u - arr[k - 1].u) * L > 6).slice(0, 4);
  const marks = [];
  const nWay = Math.max(2, Math.min(5, Math.round(L / 22)));
  for (let k = 1; k <= nWay; k++) { const u = k / nWay; if (!photos.some(p => Math.abs(p.u - u) * L < 6)) marks.push({ u, photo: false }); }
  for (const p of photos) marks.push({ u: p.u, photo: true, what: p.what });
  marks.sort((p, q) => p.u - q.u);
  const steps = marks.map((m, k) => {
    const x = a[0] + (b[0] - a[0]) * m.u, z = a[1] + (b[1] - a[1]) * m.u;
    return m.photo ? { type: 'photo', x, z, r: 1.6, t: 1.5, label: `Photograph the ${m.what}` } : { type: 'reach', x, z, r: 1.8, label: `Waypoint ${k + 1}` };
  });
  const start = heliStart(M, D, a, M.towns[town]);
  const nPhotos = photos.length;
  return {
    kind: 'survey', town, x: b[0], z: b[1], start, ...times(T, 'heli', L + dist([start.x, start.z], a), nPhotos * 1.5),
    goal: `Fly ${part}the planned rail line from ${aName} ${part ? 'toward' : 'to'} ${bName}${part ? '' : ` (${distText(L)})`}${nPhotos ? ` and photograph its ${nPhotos === 1 ? photos[0].what : `${nPhotos} bridge and tunnel sites`}` : ''}. Engineers turn the pictures into research.`,
    steps,
  };
}

function rescue(M, T, D, seed) {
  const W = M.world, towns = M.towns.filter(t => t && t.hall);
  if (!towns.length) return null;
  const t = towns[Math.floor(hash(seed, 41) * towns.length)];
  let best = null, bh = -Infinity;
  for (let z = 2; z < N - 2; z += 2) for (let x = 2; x < N - 2; x += 2) {
    const d = dist([x, z], t.hall); if (d < 18 || d > 64) continue;
    const i = idx(x, z); if (W.water[i] || M.road[i] || M.bld[i] >= 0) continue;
    const h = W.H[z * (N + 1) + x] + hash(seed, x, z) * 12;
    if (h > bh) { bh = h; best = [x + 0.5, z + 0.5]; }
  }
  if (!best) return null;
  const care = Object.values(M.buildings).filter(b => b.s === BST.OK && (b.kind === 'hospital' || b.kind === 'clinic'));
  const halls = Object.values(M.buildings).filter(b => b.kind === 'townhall');
  const dest = nearestOf(care, best) || nearestOf(halls, best);
  if (!dest) return null;
  const dp = centre(dest), start = heliStart(M, D, best, t);
  const run = dist([start.x, start.z], best) + dist(best, dp);
  return {
    kind: 'rescue', building: dest.id, town: dest.town ?? t.id, x: dp[0], z: dp[1], start, ...times(T, 'heli', run, 4),
    goal: `A hiker is stuck on high ground ${distText(dist(t.hall, best))} ${compass(t.hall, best)} of ${t.name}. Hover low to lift them, then fly them to the ${civicName(D, dest)}.`,
    steps: [{ type: 'pickup', x: best[0], z: best[1], r: 0.9, t: 2, label: 'The hiker' }, { type: 'dropoff', x: dp[0], z: dp[1], r: Math.max(1, Math.max(dest.w, dest.d) * 0.7), t: 1.5, label: `The ${civicName(D, dest)}` }],
  };
}

const MAKERS = { inspect, delivery, mayor, traffic, survey, rescue };

/** The board for this game month: a fire first when one burns, then the month's roll of the other kinds (up to 3). */
export function makeMissions(M, T, { D = null, month = Math.floor((M.day || 0) / DAYS_PER_MONTH), max = 3 } = {}) {
  const seed = ((M.seed || 1) * 31 + month * 7919) >>> 0;
  const offers = [];
  const add = (kind, m) => {
    if (!m) return;
    const K = MISSION_KINDS[kind];
    offers.push({ ...m, id: `m${month}-${kind}`, kind, vehicle: K.vehicle, title: K.name, icon: K.icon, reward: [null, 1, 2, 3].map(md => md && missionReward(T, kind, md)) });
  };
  if (M.towns?.length) add('fire', fire(M, T, D));
  const kinds = Object.keys(MAKERS).map(k => [k, hash(seed, k.length * 13 + k.charCodeAt(0), k.charCodeAt(1))]).sort((a, b) => a[1] - b[1]).map(([k]) => k);
  for (const k of kinds) {
    if (offers.length >= max) break;
    if (!M.towns?.length) break;
    add(k, MAKERS[k](M, T, D, seed));
  }
  return { month, offers };
}
