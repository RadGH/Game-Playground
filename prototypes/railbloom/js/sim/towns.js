// The region's towns, once a month: people and jobs, links between towns (roads now; rail, ferry and air add theirs),
// Reach (§3: own people × 0.6 + linked towns' people × link quality), demand for homes / shops / industry, specialties,
// the budget (payday) and research toward the next age.
import { N, PN, PARCEL, parcelOf } from './worldgen.js';
import { BST, DIRS, STRUCT } from './consts.js';
import { earn, spend } from './state.js';
import { event, idx } from './build.js';
import { fireGaps } from './growth.js';

/**
 * R10 — what a town's everyday services cost a month (street lights, bins, police, the town's own staff): nothing for
 * its first `servicesFreePop` people, then so much a head — more in each later age and more a head in a big city.
 * Before R10 a region's running costs were 6 % of its taxes and money only piled up (docs/feel-log.md R10).
 */
export function servicesCost(T, age, pop) {
  const per = T.servicesPerHead ?? 0, free = T.servicesFreePop ?? 0;
  if (!(per > 0) || pop <= free) return 0;
  return Math.round((pop - free) * per * (1 + (T.servicesAgeStep ?? 0) * age) * (1 + (T.servicesSizeStep ?? 0) * Math.min(1, pop / (T.servicesBigTown || 150000))));
}

/** Road links: from each town's roads, how far (in road tiles) to every other town's roads and to the map edge. */
export function roadLinks(S) {
  const towns = S.towns, NN = N * N;
  const owner = new Int16Array(NN).fill(-1);
  for (let i = 0; i < NN; i++) if (S.road[i]) { const x = i % N, z = (i - x) / N, t = S.parcels[parcelOf(x, z)].town; if (t >= 0) owner[i] = t; }
  const out = towns.map(() => ({ to: {}, edge: Infinity }));
  const dist = new Int32Array(NN);
  for (const T of towns) {
    dist.fill(-1);
    const q = [];
    for (let i = 0; i < NN; i++) if (owner[i] === T.id) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % N, z = (i - x) / N, d = dist[i];
      const o = owner[i];
      if (o >= 0 && o !== T.id && !(o in out[T.id].to)) out[T.id].to[o] = d;
      if ((x === 0 || z === 0 || x === N - 1 || z === N - 1) && d < out[T.id].edge) out[T.id].edge = d;
      const L = S.roadDir[i];
      for (let k = 0; k < 8; k++) if (L & (1 << k)) { const j = (z + DIRS[k][1]) * N + x + DIRS[k][0]; if (dist[j] < 0) { dist[j] = d + 1; q.push(j); } }
    }
  }
  return out;
}

function trafficOf(S, T) {
  let s = 0, n = 0;
  for (const pi of T.parcels) { const px = pi % PN, pz = (pi - px) / PN;
    for (let z = pz * PARCEL; z < (pz + 1) * PARCEL; z += 2) for (let x = px * PARCEL; x < (px + 1) * PARCEL; x += 2) { const i = z * N + x; if (S.road[i]) { s += S.maps.traffic[i]; n++; } } }
  return n ? s / n / 255 : 0;
}

export function townsMonth(S) {
  const T = S._T, D = S._D;
  const towns = S.towns;
  if (!towns.length) return;
  // ---- people and jobs
  for (const t of towns) { t.pop = 0; t.jobsC = 0; t.jobsI = 0; t.jobsCivic = 0; t.homes = 0; t.labs = 0; t.unis = 0; t.upkeep = 0; t.zoneCount = { r: 0, c: 0, i: 0 }; t.buildings = 0; t.unpowered = 0; t.dry = 0; t.comBoost = 0; }
  for (const b of Object.values(S.buildings)) {
    const t = towns[b.town]; if (!t) continue;
    t.buildings++;
    if (!b.pw && b.s === BST.OK) t.unpowered++;
    if (!b.wt && b.s === BST.OK && !b.civic && b.lvl > 1) t.dry++;
    if (b.civic) {
      const d = D.byId[b.kind];
      t.upkeep += d.upkeep || 0;
      if (b.s === BST.OK && b.pw) { t.jobsCivic += b.jobs || 0; if (d.research === 'lab') t.labs++; if (d.research === 'university') t.unis++; if (d.comBoost) t.comBoost += d.comBoost; }
    } else if (b.kind === 'res') { t.pop += b.pop || 0; t.homes++; }
    else if (b.kind === 'com') t.jobsC += b.jobs || 0;
    else t.jobsI += b.jobs || 0;
  }
  for (const t of towns) { t.workers = Math.round(t.pop * 0.5); t.jobs = t.jobsC + t.jobsI + t.jobsCivic; }
  fireGaps(S);                                    // R10: how much of each town no fire station reaches, and what would

  // ---- links: roads (and later rail, ferry, air: S._extraLinks adds { a, b, q, mode })
  const R = S._linksDirty || !S._roadLinks || S.day % 90 === 0 ? (S._roadLinks = roadLinks(S)) : S._roadLinks;
  S._linksDirty = false;
  for (const t of towns) {
    t.links = [];
    const r = R[t.id] || { to: {}, edge: Infinity };
    const jam = trafficOf(S, t);
    for (const [o, d] of Object.entries(r.to)) {
      const q = T.linkRoad * Math.max(0, 1 - d / T.linkFadeTiles) * (1 - Math.min(0.6, jam * 0.9));
      if (q > 0.02) t.links.push({ town: +o, q, mode: 'road', dist: d });
    }
    t.outside = r.edge < Infinity ? T.linkRoad * Math.max(0.3, 1 - r.edge / T.linkFadeTiles) : 0;
  }
  for (const L of S._extraLinks || []) {
    for (const [a, b] of [[L.a, L.b], [L.b, L.a]]) {
      const t = towns[a]; if (!t) continue;
      const cur = t.links.find(l => l.town === b);
      if (cur) { if (L.q > cur.q) { cur.q = L.q; cur.mode = L.mode; } } else t.links.push({ town: b, q: L.q, mode: L.mode });
    }
    if (L.outside) { const t = towns[L.a]; if (t) t.outside = Math.max(t.outside, L.q); }
  }

  // new links are news (Citywire, the council)
  S.linkKeys ||= [];
  const fresh = [], was = towns.map(t => t.reach || 0);
  // (a save from before R7 has links but no list of them: its links are old news — no card, no grant)
  const oldSave = !S.railKeys && S.linkKeys.length > 0;
  S.railKeys ||= [];
  for (const t of towns) for (const l of t.links) {
    if (l.town < t.id) continue;
    const key = `${t.id}-${l.town}`;
    if (!S.linkKeys.includes(key)) { S.linkKeys.push(key); event(S, { kind: 'link', a: t.id, b: l.town, mode: l.mode }); if (l.mode === 'road') fresh.push({ a: t.id, b: l.town, mode: l.mode }); }
    // R7: the first time two towns are joined by something better than a road is its own piece of news
    if (l.mode !== 'road' && !S.railKeys.includes(key)) { S.railKeys.push(key); if (!oldSave) fresh.push({ a: t.id, b: l.town, mode: l.mode }); else S.milestones['First line'] ||= S.day; }
  }

  // ---- Reach, demand, specialties
  for (const t of towns) {
    let linkedPop = 0, linkedWorkers = 0, linkedJobs = 0, linkedC = 0;
    for (const l of t.links) { const o = towns[l.town]; linkedPop += o.pop * l.q; linkedWorkers += o.workers * l.q; linkedJobs += o.jobs * l.q; linkedC += o.jobsC * l.q; }
    t.reachParts = { own: t.pop * T.reachOwnShare, links: linkedPop, outside: t.outside * T.outsidePeople };
    t.reach = Math.round(t.reachParts.own + t.reachParts.links + t.reachParts.outside);
    const Wreg = t.workers + linkedWorkers * 0.6, Jreg = t.jobs + linkedJobs * 0.6;
    const lvAvg = avgLv(S, t);
    const taxR = (t.tax.r - 9) * 0.045, taxC = (t.tax.c - 9) * 0.045, taxI = (t.tax.i - 9) * 0.045;
    const start = t.pop < 400 ? 0.25 : 0;                                       // a new town always wants its first homes
    let r = 0.25 + start + 1.1 * (Jreg - Wreg) / (Wreg + 500) + (lvAvg - 0.3) * 0.6 - taxR;
    const customers = (t.pop + linkedPop * 0.7 + t.outside * 1500) * 0.13 * (1 + t.comBoost);
    let c = 0.05 + 1.2 * (customers - t.jobsC) / (t.jobsC + 150) - taxC;
    if (Jreg > Wreg * 1.25) c -= 0.25;                                          // shops need staff too
    t.goods = Math.round(S._goods?.[t.id] || 0);                                 // R7: loads a month by freight line
    const freight = (t.outside > 0 ? 1 : t.links.length ? 0.75 : 0.4) + (t.goods ? (T.freightDemand ?? 0.2) : 0);
    let i = freight * (0.15 + 1.0 * (Wreg - Jreg) / (Wreg + 500)) - taxI;
    t.spec = specialties(S, t);
    for (const l of t.links) {
      const o = towns[l.town];
      if (comp(t.spec, o.spec, 'suburb', 'industry')) { r += 0.12 * l.q; i += 0.12 * l.q; }
      if (comp(t.spec, o.spec, 'suburb', 'market')) { r += 0.08 * l.q; c += 0.1 * l.q; }
      if (o.spec.includes('resort') || o.spec.includes('farm')) c += 0.06 * l.q;
    }
    if (t.goods) c += (T.freightDemand ?? 0.2) * 0.5;                            // goods in the shops
    if (t.unpowered > 3) { r -= 0.15; c -= 0.15; i -= 0.15; }
    const cl = v => Math.max(-1, Math.min(1, Math.round(v * 100) / 100));
    t.demand = { r: cl(r), c: cl(c), i: cl(i) };
  }

  // R7 — what each new link did (the page shows it as a card): both towns' Reach before and after, what opened, and
  // the region's grant for the first line that joins two towns by more than a road
  for (const f of fresh) {
    const A = towns[f.a], B = towns[f.b];
    const step = (t, w) => { const before = nextReachName(T, w), after = nextReachName(T, t.reach); return before !== after ? before : null; };
    let grant = 0;
    if (f.mode !== 'road' && !S.milestones['First line'] && T.firstLineGrant > 0) { grant = T.firstLineGrant; S.milestones['First line'] = S.day; earn(S, A.owner, grant, 'Regional grant'); }
    event(S, { kind: 'linked', a: f.a, b: f.b, mode: f.mode, reach: [[was[f.a], A.reach], [was[f.b], B.reach]], opened: [step(A, was[f.a]), step(B, was[f.b])], grant });
  }

  // ---- money: taxes in, upkeep out, paid to the town's owner (or the shared purse)
  const roadTiles = {};
  for (let k = 0; k < N * N; k++) if (S.road[k]) { const x = k % N, z = (k - x) / N, o = S.parcels[parcelOf(x, z)].owner; if (o) roadTiles[o] = (roadTiles[o] || 0) + 1; }
  const perPlayer = {};
  for (const t of towns) {
    const inc = Math.round(t.pop * T.taxPerResident * t.tax.r / 10 + t.jobsC * T.taxPerShopJob * t.tax.c / 10 + t.jobsI * T.taxPerFactoryJob * t.tax.i / 10);
    const grant = S.day < t.grantUntil && towns.length > 1 ? T.newTownGrant : 0;
    const services = servicesCost(T, S.age, t.pop);
    t.month = { income: inc, grant, upkeep: t.upkeep, services, net: inc + grant - t.upkeep - services };
    const p = perPlayer[t.owner] ||= { income: 0, upkeep: 0, roads: 0, services: 0 };
    p.income += inc + grant; p.upkeep += t.upkeep; p.services += services;
  }
  for (const [pid, n] of Object.entries(roadTiles)) { (perPlayer[pid] ||= { income: 0, upkeep: 0, roads: 0, services: 0 }).roads = Math.round(n * T.roadUpkeep); }
  for (const [pid, p] of Object.entries(perPlayer)) {
    if (p.income) earn(S, pid, p.income, 'Taxes');
    if (p.upkeep) spend(S, pid, p.upkeep, 'Upkeep');
    if (p.roads) spend(S, pid, p.roads, 'Roads');
    if (p.services) spend(S, pid, p.services, 'City services');
    p.net = p.income - p.upkeep - p.roads - (p.services || 0);
  }
  S.budget = perPlayer;

  // ---- research and ages
  let pts = 0, pairs = 0;
  for (const t of towns) {
    t.research = T.researchBase * (t.pop > 200 ? 1 : 0) + t.labs * T.researchPerLab + t.unis * T.researchPerUniversity;
    pts += t.research;
    for (const l of t.links) if (l.town > t.id) pairs += l.q;
  }
  const linkPts = pairs * T.researchPerTownLink + (S._riders || 0) / T.researchRidersPer;
  S.researchMonth = Math.round(pts + linkPts);
  S.researchParts = { towns: Math.round(pts), links: Math.round(linkPts) };
  S.research += S.researchMonth;
  checkAge(S);

  // ---- history
  const pop = towns.reduce((s, t) => s + t.pop, 0), jobs = towns.reduce((s, t) => s + t.jobs, 0);
  S.history.push({ d: S.day, pop, jobs, research: S.research, towns: towns.length });
  if (S.history.length > 240) S.history.splice(0, S.history.length - 240);
  milestones(S, pop);
}

/** The name of the next density a Reach of r has not opened yet (null: all open). */
function nextReachName(T, r) { for (const [v, name] of [[T.reachMid, 'Medium density'], [T.reachHigh, 'High density'], [T.reachTowers, 'Towers'], [T.reachArcology, 'Arcology blocks']]) if (r < v) return name; return null; }
const comp = (a, b, x, y) => (a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x));

function avgLv(S, t) {
  let s = 0, n = 0;
  for (const b of Object.values(S.buildings)) if (b.town === t.id && !b.civic) { s += S.maps.lv[idx(b.x, b.z)]; n++; }
  return n ? s / n / 255 : 0.35;
}

/** What a town is known for (shown on its card and used for link bonuses). */
export function specialties(S, t) {
  const out = [];
  const traits = {};
  for (const pi of t.parcels) { const tr = S.world.parcels[pi].trait; traits[tr] = (traits[tr] || 0) + 1; }
  if (t.jobsI > Math.max(200, t.jobsC * 1.2)) out.push('industry');
  if (t.jobsC > Math.max(200, t.pop * 0.35)) out.push('market');
  if (t.pop > 500 && t.pop > (t.jobs) * 1.8) out.push('suburb');
  if (traits.beach && t.pop > 200) out.push('resort');
  if (traits.port && t.jobsI + t.jobsC > 300) out.push('port');
  if (traits.farm && t.pop < 4000) out.push('farm');
  if (t.unis) out.push('campus');
  return out;
}
export const SPEC_NAMES = { industry: 'Industry town', market: 'Market town', suburb: 'Suburb', resort: 'Resort', port: 'Port', farm: 'Farm town', campus: 'Campus' };

export function checkAge(S) {
  const A = S._D.ages, year = S._T.startYear + Math.floor(S.day / 360);
  while (S.age < A.length - 1) {
    const next = A[S.age + 1];
    if (year >= next.year || S.research >= next.research) {
      S.age++;
      event(S, { kind: 'age', age: S.age, by: S.research >= next.research && year < next.year ? 'research' : 'calendar' });
    } else break;
  }
}

export const MILESTONES = [[1000, 'Village'], [5000, 'Town'], [20000, 'City'], [60000, 'Big city'], [150000, 'Metropolis'], [400000, 'Megaregion']];
function milestones(S, pop) {
  for (const [n, name] of MILESTONES) if (pop >= n && !S.milestones[name]) { S.milestones[name] = S.day; event(S, { kind: 'milestone', name, pop: n }); }
  const linked = S.towns.filter(t => t.links.length).length;
  if (linked >= 2 && !S.milestones['First link']) { S.milestones['First link'] = S.day; event(S, { kind: 'milestone', name: 'First link', pop: 0 }); }
}
