// Rails in the sim, on the Transit Kit: laying track (one profile decides ground / cutting / embankment / bridge /
// tunnel, and its price), stations, lines with trains, and once a month the riders, fares, running costs, the rail links
// between towns (they raise Reach, §3), the walk-to-a-station map (fewer cars, better land) and the riders between
// towns who bring research home (§5). The page calls planRail() for its ghost — the same checks the command makes.
import { layTrack, rasterizeTrack, createTrackGraph, createLine, kindOf } from '../../../../transitkit/js/kit.js';
import { N, WATER, parcelOf } from './worldgen.js';
import { STRUCT, BST } from './consts.js';
import { purseOf, spend, earn } from './state.js';
import { markTile, markPower, event, idx } from './build.js';
import { RELIEF } from '../render/units.js';
import { streetName } from './voice.js';

const YT = RELIEF / 16;                 // metres → draw units (the same heights the page draws)
export const LINE_COLORS = ['#3fe0b0', '#f2b84b', '#e86a8f', '#5fc4e8', '#b58cf0', '#8fd36a', '#ff8a5a', '#60a8f0'];

export function graphOf(S) {
  if (!S._graph || S._graphJson !== S.rail) { S._graph = createTrackGraph(S.rail || null); S._graphJson = S.rail; }
  return S._graph;
}
function saveGraph(S) { S.rail = S._graph.toJSON(); S._graphJson = S.rail; S._railDirty = true; }

export function groundAtDraw(W, x, z) {
  x = Math.max(0, Math.min(N - 1e-6, x)); z = Math.max(0, Math.min(N - 1e-6, z));
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, s = N + 1;
  const a = W.H[zi * s + xi], b = W.H[zi * s + xi + 1], c = W.H[(zi + 1) * s + xi], d = W.H[(zi + 1) * s + xi + 1];
  return ((a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz) * YT;
}
export function waterAtDraw(W, x, z) {
  const tx = Math.floor(x), tz = Math.floor(z);
  if (tx < 0 || tz < 0 || tx >= N || tz >= N) return false;
  const i = tz * N + tx;
  return W.water[i] ? Math.max(0.0005, W.wl[i] * YT) : false;
}
// R7: tunnels are for hills and bridges for water and valleys. The kit's defaults (a tunnel under 4 m of ground, as
// short as one tile) on this map's exaggerated relief put a portal in every river bank and a 'tunnel' at the edge of
// town where a station had to go. Now: a cutting or an embankment up to ~7 m, and no tunnel or dry bridge under 3 tiles.
export const RAIL_PROFILE = { clear: 0.6, minSpan: 3, cover: 0.75 };
// …and trains here climb 1.6 × the kit's grades (regional 3 % → 4.8 %): the map's hills are drawn 1.35 × their height,
// and a line that cannot climb to a town on a rise becomes one long viaduct with nowhere to put a station.
export const RAIL_GRADE = 1.6;
// R9: an open end of a line stays on the ground for a platform's length + this many tiles when it would otherwise dive
export const RUN_OUT = 3;
/** The town whose land is nearest (x, z), within about `reach` tiles (a halt just outside a town is that town's) → id or -1 */
export function townNear(S, x, z, reach = 18) {
  const at = (px, pz) => px < 0 || pz < 0 || px >= N || pz >= N ? -1 : S.parcels[parcelOf(Math.floor(px), Math.floor(pz))]?.town ?? -1;
  let t = at(x, z); if (t >= 0) return t;
  for (let r = 3; r <= reach; r += 3) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; t = at(x + Math.cos(a) * r, z + Math.sin(a) * r); if (t >= 0) return t; }
  return -1;
}
/**
 * R9: is there room for a platform near one end of a planned track? A stretch `length` tiles long within `within`
 * tiles of the end with no tunnel, no bridge and no curve (the rules planStation applies when you tap there).
 * end: 0 = the start, 1 = the far end. → the distance of that stretch from the end, or -1
 */
export function stationRoom(samples, kinds, length, end = 0, within = length + 10) {
  const n = samples.length, L = samples[n - 1].s, at = i => end ? n - 1 - i : i, dist = i => end ? L - samples[i].s : samples[i].s;
  const wrap = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  let i0 = 0;
  for (let i = 0; i < n && dist(at(i)) <= within; i++) {
    const p = samples[at(i)], k = kinds[at(i)];
    if (k === 'tunnel' || k === 'bridge') { i0 = i + 1; continue; }
    while (i0 < i && wrap(samples[at(i0)].heading - p.heading) > 0.06) i0++;
    if (Math.abs(dist(at(i)) - dist(at(i0))) >= length) return dist(at(i0));
  }
  return -1;
}
const endGround = (W, p) => waterAtDraw(W, p.x, p.z) ? undefined : groundAtDraw(W, p.x, p.z);
const netWhy = (S, pid, i) => {            // roads and rails may cross land nobody owns (a right of way); not another player's
  const x = i % N, z = (i - x) / N, P = S.parcels[parcelOf(x, z)];
  if (P.owner == null || P.owner === pid || P.access.includes(pid) || P.access.includes('all')) return null;
  return `${S.players[P.owner]?.name || 'Another player'} owns this land`;
};

/** Plan a track for the ghost and the command. → { ok, why?, lay, tiles, kinds, cost, lengths } */
export function planRail(S, pid, { kind = 'regional', from, to, runOut = true }) {
  const TD = S._D.transit?.kinds?.[kind];
  if (!TD) return { ok: false, why: 'Pick a kind of track' };
  if (TD.age > S.age) return { ok: false, why: `${kindOf(kind).name} opens in the ${S._D.ages[TD.age].name}` };
  if (!from || !to || [from.x, from.z, to.x, to.z].some(v => !Number.isFinite(v))) return { ok: false, why: 'Drag to lay track' };
  if (Math.hypot(to.x - from.x, to.z - from.z) < 1.5) return { ok: false, why: 'Drag further' };
  const W = S.world;
  const g = graphOf(S);
  const layWith = (sy, ey, ls = 0, le = 0) => layTrack({ from, to, kind, groundAt: (x, z) => groundAtDraw(W, x, z), waterAt: (x, z) => waterAtDraw(W, x, z), startY: sy, endY: ey, profile: { ...RAIL_PROFILE, maxGrade: kindOf(kind).maxGrade * RAIL_GRADE, levelStart: ls, levelEnd: le } });
  let lay = layWith(from.y, to.y);
  // R7: an open end must not finish under a hill (a line that ran out in a tunnel at the edge of town left no room for
  // a station). When it would, that end is set on the ground and the climb is spread back along the line — a longer
  // ramp, a higher bridge. If the line cannot make that climb, the first plan stands.
  const kd = lay.profile?.kind;
  if (lay.ok && kd?.length) {
    const sy = from.y ?? (kd[0] === 'tunnel' ? endGround(W, from) : undefined), ey = to.y ?? (kd[kd.length - 1] === 'tunnel' ? endGround(W, to) : undefined);
    if (sy !== from.y || ey !== to.y) { const again = layWith(sy, ey); if (again.ok) { lay = again; lay.pinned = [sy, ey]; } }
  }
  // R9: an open end keeps room for a station. A line that began on a bluff over a river went straight into a cutting
  // and a tunnel (or out onto a viaduct) to get down to its bridge, and no platform fitted at that end. When an open
  // end has no such room, that end runs level on the ground for a platform and a little more (RUN_OUT) and the line
  // makes up the height after it — a longer ramp, a higher bridge. If the line cannot be laid that way the earlier
  // plan stands, and `tight` says which ends will not take a station (the ghost warns).
  const K = kindOf(kind), room = (l, end) => stationRoom(l.samples, l.profile.kind, K.stationLength, end) >= 0;
  let tight = [];
  if (lay.ok && lay.profile && kind !== 'metro') {
    const open = [from.y === undefined, to.y === undefined];
    let need = [open[0] && !room(lay, 0), open[1] && !room(lay, 1)];
    if ((need[0] || need[1]) && runOut) {
      const run = K.stationLength + RUN_OUT;
      for (const [a, b] of [[need[0], need[1]], [need[0], false], [false, need[1]]]) {
        if (!a && !b) continue;
        const again = layWith(a ? undefined : from.y ?? (lay.pinned?.[0]), b ? undefined : to.y ?? (lay.pinned?.[1]), a ? run : 0, b ? run : 0);
        if (again.ok && (!a || room(again, 0)) && (!b || room(again, 1))) { again.pinned = lay.pinned; lay = again; need = [need[0] && !a, need[1] && !b]; if (!need[0] && !need[1]) break; }
      }
    }
    tight = [need[0] ? 'start' : null, need[1] ? 'end' : null].filter(Boolean);
  }
  if (!lay.samples?.length) return { ok: false, why: lay.why || 'Too short', lay };
  const ras = rasterizeTrack(lay.samples, 0.55, lay.profile?.kind);
  const tiles = [], kinds = [];
  let why = lay.ok ? null : lay.why;
  ras.tiles.forEach(([tx, tz], k) => {
    if (tx < 0 || tz < 0 || tx >= N || tz >= N) { why ||= 'Off the map'; return; }
    const i = tz * N + tx, kd = ras.kinds[k];
    tiles.push(i); kinds.push(kd);
    if (why) return;
    if (kd === 'tunnel') return;
    const w = netWhy(S, pid, i); if (w) { why = w; return; }
    if (kd !== 'bridge' && S.bld[i] >= 0) { why = 'A building is in the way'; return; }
    if (kd !== 'bridge' && S.road[i] === 3 && S.struct[i] === STRUCT.GROUND) why = 'Cross a highway on a bridge or in a tunnel';
    // (water: the profile already bridges every crossing and lands each bridge on dry banks — Transit Kit)
  });
  const total = Math.round(lay.cost.total * TD.trackX);
  if (!why && purseOf(S, pid) < total) why = `Costs ₡${total.toLocaleString('en-US')}`;
  // where the ends would join existing track
  const s0 = lay.samples[0], s1 = lay.samples[lay.samples.length - 1];
  const joinA = g.joinFor(s0.x, s0.z, s0.heading, { kind }), joinB = g.joinFor(s1.x, s1.z, s1.heading, { kind });
  return { ok: !why, why, lay, tiles, kinds, cost: total, lengths: lay.cost.lengths, joinA, joinB, tight };
}

export function cmdRail(S, pid, cmd) {
  const p = planRail(S, pid, cmd);
  if (!p.ok) return { ok: false, why: p.why };
  spend(S, pid, p.cost, `${kindOf(cmd.kind).name} track`);
  const g = graphOf(S);
  const id = g.addTrack({ samples: p.lay.samples, ys: p.lay.profile.y, kinds: p.lay.profile.kind, kind: cmd.kind });
  S.railOwner ||= {}; S.railOwner[id] = pid;
  p.tiles.forEach((i, k) => {
    const kd = p.kinds[k];
    const v = kd === 'tunnel' ? 2 : 1;
    if (S.railT[i] !== 1) S.railT[i] = v;
    if (v === 1) { S.trees[i] = 0; S.zone[i] = 0; }
    markTile(S, i);
  });
  saveGraph(S); markPower(S); S._linksDirty = true;
  event(S, { kind: 'rail', pid, edge: id });
  return { ok: true, cost: p.cost, edge: id, joined: g.lastAdd };
}

/** A station on the track nearest (x, z). */
export function planStation(S, pid, { x, z, depot = false }) {
  const g = graphOf(S);
  const near = g.nearest(x, z, 2);
  if (!near) return { ok: false, why: 'Tap on a track' };
  // R7: a freight depot is a station of the freight kind on regional track (goods trains share the passenger line)
  const ek = g.edge(near.edge)?.kind || 'regional';
  if (depot && ek !== 'regional' && ek !== 'freight') return { ok: false, why: 'A freight depot goes on regional rail' };
  if (!depot && S._D.transit.kinds[ek]?.freight) return { ok: false, why: 'This is freight track: pick Freight depot' };
  const kind = depot ? 'freight' : ek, TD = S._D.transit.kinds[kind], K = kindOf(kind);
  // R7: the platform is tried where you tapped, then slid along the track (up to 10 tiles either way) to the nearest
  // stretch that takes it — straight enough, out of the tunnel, clear of the next station. The ghost shows that spot,
  // and the command builds exactly it (the ghost used to say yes where the command said no).
  let fit = null, firstWhy = null;
  for (let k = 0; k <= 40 && !fit; k++) {
    const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5, r = g.addStation({ edge: near.edge, s: near.s + off, length: K.stationLength, kind, dry: true });
    if (!r.ok) { firstWhy ||= r.why; continue; }
    // (and never on a bridge: a platform over the river with its building hanging in the air)
    let deck = false; if (kind !== 'metro') for (let t = r.s - K.stationLength / 2; t <= r.s + K.stationLength / 2 + 1e-6; t += 0.5) if (g.pointAt(near.edge, t)?.kind === 'bridge') { deck = true; break; }
    if (deck) { firstWhy ||= 'A station needs level ground, not a bridge — carry the track on a few tiles past the bridge'; continue; }
    fit = r;
  }
  if (!fit) return { ok: false, why: firstWhy || 'No room for a platform here' };
  const at = g.pointAt(near.edge, fit.s);
  Object.assign(near, { s: fit.s, x: at.x, z: at.z, y: at.y, heading: at.heading });
  const i = idx(Math.floor(near.x), Math.floor(near.z));
  const w = netWhy(S, pid, i); if (w) return { ok: false, why: w };
  if (purseOf(S, pid) < TD.station) return { ok: false, why: `Costs ₡${TD.station.toLocaleString('en-US')}` };
  return { ok: true, near, kind, depot: !!depot, cost: TD.station, length: K.stationLength };
}
export function cmdStation(S, pid, cmd) {
  const p = planStation(S, pid, cmd);
  if (!p.ok) return p;
  const g = graphOf(S);
  const town = S.parcels[parcelOf(Math.floor(p.near.x), Math.floor(p.near.z))].town;
  const tname = S.towns[town]?.name;
  const count = g.stations().filter(s => s.town === town).length;
  const road = nearestRoadName(S, Math.floor(p.near.x), Math.floor(p.near.z));
  const yards = g.stations().filter(s => s.town === town && s.kind === 'freight').length;
  // (R7) a halt just outside a town's land is still that town's station; and no two stations share a name
  const near2 = tname ? null : S.towns[townNear(S, p.near.x, p.near.z, p.depot ? 48 : 18)] || null;
  const name0 = p.depot ? (tname ? `${tname} ${yards ? ['East', 'West', 'North', 'South'][(yards - 1) % 4] + ' ' : ''}Goods Yard` : near2 ? `${near2.name} Goods Yard` : 'Country Sidings') : tname ? (count === 0 ? `${tname} Central` : road ? `${road.replace(/ (Street|Road|Lane|Avenue|Highway)$/, '')} ${tname.length < 10 ? tname : ''}`.trim() : `${tname} ${['East', 'West', 'North', 'South', 'Park', 'Square'][count % 6]}`) : near2 ? `${near2.name} Halt` : (road ? road.replace(/ (Street|Road|Lane|Avenue|Highway)$/, '') + ' Halt' : 'Country Halt');
  let name = name0; for (let k = 2; g.stations().some(x => x.name === name); k++) name = `${name0} ${k}`;
  const r = g.addStation({ edge: p.near.edge, s: p.near.s, length: p.length, name, kind: p.kind });
  if (!r.ok) return { ok: false, why: r.why };
  spend(S, pid, p.cost, 'Station');
  const st = g.station(r.id); if (st) { st.town = town; st.owner = pid; }
  S.stationMeta ||= {}; S.stationMeta[r.id] = { town, owner: pid };
  // the platforms take the tiles beside the track
  const pt = g.pointAt(p.near.edge, r.s), hx = Math.cos(pt.heading), hz = Math.sin(pt.heading);
  for (let a = -p.length / 2; a <= p.length / 2; a += 0.5) for (const off of [-0.8, 0, 0.8]) {
    const tx = Math.floor(pt.x + hx * a - hz * off), tz = Math.floor(pt.z + hz * a + hx * off);
    if (tx < 0 || tz < 0 || tx >= N || tz >= N) continue;
    const i = tz * N + tx; if (S.railT[i] !== 1 && S.bld[i] < 0) { S.railT[i] = 1; S.zone[i] = 0; S.trees[i] = 0; markTile(S, i); }
  }
  saveGraph(S); S._linksDirty = true;
  event(S, { kind: 'station', pid, station: r.id, name });
  return { ok: true, cost: p.cost, station: r.id, name };
}
function nearestRoadName(S, x, z) {
  for (let r = 0; r <= 5; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue;
    const i = zz * N + xx; if (S.road[i]) return streetName(S, i);
  }
  return null;
}

/** A line through stations in order, with trains. */
export function cmdLine(S, pid, { stations, trains = 2, cars = null, name = '' }) {
  const g = graphOf(S);
  if (!Array.isArray(stations) || stations.length < 2) return { ok: false, why: 'Pick two or more stations' };
  const st = stations.map(id => g.station(id));
  if (st.some(s => !s)) return { ok: false, why: 'A station is gone' };
  const kind = st[0].kind, TD = S._D.transit.kinds[kind];
  trains = Math.max(1, Math.min(12, trains | 0));
  const cost = trains * TD.train;
  if (purseOf(S, pid) < cost) return { ok: false, why: `${trains} trains cost ₡${cost.toLocaleString('en-US')}` };
  const id = 'L' + ((S.nextLine = (S.nextLine || 0) + 1));
  const color = LINE_COLORS[(S.nextLine - 1) % LINE_COLORS.length];
  const line = createLine(g, stations, { kind, trains, cars, id, name: name || `${st[0].name} – ${st[st.length - 1].name}`, color });
  if (!line.ok) return { ok: false, why: line.why || 'Those stations are not joined by track' };
  spend(S, pid, cost, 'Trains');
  S.lines.push({ id, kind, stations: stations.slice(), trains: line.trains, cars: line.cars, name: line.name, color, owner: pid, made: S.day, riders: 0, capacity: 0, crowd: 0, income: 0, upkeep: 0, cycle: line.cycle });
  S._linksDirty = true; S._linesDirty = true;
  event(S, { kind: 'line', pid, id, name: line.name });
  const warnings = [...(line.warnings || [])];
  if (TD.freight && new Set(st.map(s => townNear(S, s.x, s.z, 48))).size < 2) warnings.unshift('Both depots serve the same town — goods need a depot in each of two towns');
  return { ok: true, cost, id, warnings };
}
export function cmdLineEdit(S, pid, { id, trains, remove }) {
  const L = S.lines.find(l => l.id === id);
  if (!L) return { ok: false, why: 'No such line' };
  if (L.owner !== pid && !S.options.sharedMoney) return { ok: false, why: 'Only its owner changes a line' };
  if (remove) { S.lines = S.lines.filter(l => l !== L); S._linesDirty = true; S._linksDirty = true; return { ok: true }; }
  const n = Math.max(1, Math.min(12, trains | 0)), TD = S._D.transit.kinds[L.kind];
  if (n > L.trains) { const c = (n - L.trains) * TD.train; if (purseOf(S, pid) < c) return { ok: false, why: `Costs ₡${c.toLocaleString('en-US')}` }; spend(S, pid, c, 'Trains'); }
  L.trains = n; S._linesDirty = true;
  return { ok: true };
}

/** Clearing a rectangle takes away the track running through it (and its stations; lines that lose one go too). */
export function railClear(S, pid, rect) {
  const g = graphOf(S);
  const [x0, z0, x1, z1] = [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]) + 1, Math.max(rect[1], rect[3]) + 1];
  const gone = [];
  for (const e of g.edges()) {
    if (S.railOwner?.[e.id] && S.railOwner[e.id] !== pid && !S.options.sharedMoney) continue;
    if (e.pts.some(p => p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1)) gone.push(e);
  }
  if (!gone.length) return 0;
  for (const e of gone) {
    const ras = rasterizeTrack(e.pts, 0.55);
    g.removeEdge(e.id);
    for (const [tx, tz] of ras.tiles) { if (tx < 0 || tz < 0 || tx >= N || tz >= N) continue; const i = tz * N + tx; S.railT[i] = 0; markTile(S, i); }
  }
  // re-mark what is still there (crossings and shared tiles), drop lines that lost a station
  for (const e of g.edges()) { const ras = rasterizeTrack(e.pts, 0.55, e.kinds); ras.tiles.forEach(([tx, tz], k) => { if (tx < 0 || tz < 0 || tx >= N || tz >= N) return; const i = tz * N + tx; const v = ras.kinds[k] === 'tunnel' ? 2 : 1; if (S.railT[i] !== 1) { S.railT[i] = v; markTile(S, i); } }); }
  const have = new Set(g.stations().map(s => s.id));
  S.lines = S.lines.filter(l => l.stations.every(id => have.has(id)));
  saveGraph(S); markPower(S); S._linksDirty = true; S._linesDirty = true;
  return gone.length;
}

/**
 * Goods between two towns in a month: each town's industry sells to the other's shops (the smaller side of each trade
 * counts), × freightShare, × freightMatch when an industry, farm or port town trades with a market town.
 * → { loads, match, perJob (loads per matched job), ab, ba (matched jobs each way) }
 */
export function goodsLoads(T, tA, tB) {
  const makes = t => ['industry', 'farm', 'port'].some(k => (t.spec || []).includes(k)), sells = t => (t.spec || []).includes('market');
  const match = makes(tA) && sells(tB) || makes(tB) && sells(tA);
  const perJob = (T.freightShare ?? 0.3) * (match ? (T.freightMatch ?? 1.5) : 1);
  const ab = Math.min(tA.jobsI || 0, tB.jobsC || 0), ba = Math.min(tB.jobsI || 0, tA.jobsC || 0);
  return { loads: (ab + ba) * perJob, match, perJob, ab, ba };
}
/**
 * R9 — what a goods line between two towns would do in a month, BEFORE it is built (the depot ghost, the new-line bar
 * and a line's first month read it): the same sums railMonth makes. S may be the sim's state or the page's mirror.
 * → { ok, a, b, loads, income, upkeep, net, trains, pays (matched jobs at which one train pays its way),
 *     hold: { town, what: 'industry' | 'shops', jobs } (the side that holds the bigger trade back) } or { ok: false, why }
 */
export function goodsForecast(S, a, b, trains = 1) {
  const tA = S.towns[a], tB = S.towns[b];
  if (!tA || !tB) return { ok: false, why: 'Goods need a depot in each of two towns' };
  if (a === b) return { ok: false, why: `Both depots would serve ${tA.name} — goods need a depot in each of two towns` };
  const TD = S._D.transit.kinds.freight, g = goodsLoads(S._T, tA, tB);
  const loads = Math.round(g.loads), income = Math.round(loads * TD.fare), upkeep = trains * TD.trainUpkeep;
  const [from, to] = g.ab >= g.ba ? [tA, tB] : [tB, tA];
  const hold = (from.jobsI || 0) <= (to.jobsC || 0) ? { town: from.id, what: 'industry', jobs: from.jobsI || 0 } : { town: to.id, what: 'shops', jobs: to.jobsC || 0 };
  return { ok: true, a, b, from: from.id, to: to.id, loads, income, upkeep, net: income - upkeep, trains, match: g.match, pays: Math.ceil(upkeep / (TD.fare * g.perJob) / 10) * 10, hold };
}
/** The town a new depot at (x, z) would trade with: one that has a depot already (not its own), else the best trade among the others. → id or -1 */
export function goodsPartner(S, town, pid = null) {
  const g = graphOf(S);
  const yards = [...new Set(g.stations().filter(s => s.kind === 'freight').map(s => townNear(S, s.x, s.z, 48)).filter(t => t >= 0 && t !== town))];
  const pool = yards.length ? yards : S.towns.filter(t => t && t.id !== town && (pid == null || t.owner === pid)).map(t => t.id);
  let best = -1, bl = -1;
  for (const id of pool) { const f = goodsForecast(S, town, id); if (f.ok && f.loads > bl) { bl = f.loads; best = id; } }
  return best;
}

/** Once a month: riders, fares, upkeep, rail links between towns, the walk-to-a-station map, research riders. */
export function railMonth(S) {
  const g = graphOf(S), T = S._T, D = S._D;
  const M = S.maps;
  M.transit.fill(0);
  const blds = Object.values(S.buildings).filter(b => !b.civic && b.s === BST.OK);
  const stations = g.stations();
  // catchment of every station: people and jobs within walking distance; the walk map
  const catchOf = {};
  for (const st of stations) {
    const TD = D.transit.kinds[st.kind] || {}, W = TD.walk || 6;
    let pop = 0, jobs = 0;
    const byTown = {};
    for (const b of blds) { const d = Math.hypot(b.x + b.w / 2 - st.x, b.z + b.d / 2 - st.z); if (d <= W) { pop += b.pop || 0; jobs += b.jobs || 0; byTown[b.town] = (byTown[b.town] || 0) + (b.pop || 0) + (b.jobs || 0); } }
    // the town a station serves: the one whose people and jobs are in walking reach (a halt just outside a town's land
    // still serves it), else the town of the land it stands on
    const best = Object.entries(byTown).sort((x, y) => y[1] - x[1])[0];
    let town = best ? +best[0] : S.parcels[parcelOf(Math.floor(st.x), Math.floor(st.z))]?.town ?? -1;
    if (town < 0 || st.kind === 'freight') town = townNear(S, st.x, st.z, st.kind === 'freight' ? 48 : 18);      // a goods yard serves the town whose land is nearest, even from out of town
    catchOf[st.id] = { pop, jobs, town };
    if (S.stationMeta?.[st.id]) S.stationMeta[st.id].serves = town;
    for (let z = Math.max(0, Math.floor(st.z - W)); z < Math.min(N, Math.ceil(st.z + W)); z++) for (let x = Math.max(0, Math.floor(st.x - W)); x < Math.min(N, Math.ceil(st.x + W)); x++) {
      const d = Math.hypot(x + 0.5 - st.x, z + 0.5 - st.z) / W; if (d >= 1) continue;
      const v = Math.round(255 * (1 - d * d * 0.8)); const i = z * N + x; if (v > M.transit[i]) M.transit[i] = v;
    }
  }
  const links = [], goods = {};
  let riders = 0;
  const pay = {};
  for (const L of S.lines) {
    const TD = D.transit.kinds[L.kind], K = kindOf(L.kind);
    const cs = L.stations.map(id => catchOf[id]).filter(Boolean);
    if (TD.freight) {
      // R7 — goods: a freight line sells one town's industry to the other town's shops (both ways). No riders, no
      // link quality, no research: money, and more demand for industry and shops in the towns it serves.
      const ts = [...new Set(cs.map(c => c.town).filter(t => t >= 0))];
      let want = 0;
      const share = {};
      for (let a = 0; a < ts.length; a++) for (let b = a + 1; b < ts.length; b++) {
        const tA = S.towns[ts[a]], tB = S.towns[ts[b]]; if (!tA || !tB) continue;
        const loads = goodsLoads(T, tA, tB).loads;
        want += loads; share[tA.id] = (share[tA.id] || 0) + loads; share[tB.id] = (share[tB.id] || 0) + loads;
      }
      const cycleMin = Math.max(4, (L.cycle || 600) / 60);
      const capacity = Math.round(L.trains * (L.cars || K.cars) * K.capacity * (18 * 60 / cycleMin) * 30 * 0.25);
      const r = Math.round(Math.min(want, capacity));
      L.riders = r; L.capacity = capacity; L.crowd = capacity ? want / capacity : 0; L.goods = true;
      L.income = Math.round(r * TD.fare); L.upkeep = L.trains * TD.trainUpkeep;
      const p = pay[L.owner] ||= { income: 0, upkeep: 0 };
      p.income += L.income; p.upkeep += L.upkeep;
      const k = want ? r / want : 0;
      for (const [t, v] of Object.entries(share)) goods[t] = (goods[t] || 0) + v * k;
      continue;
    }
    let intra = 0, inter = 0;
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
      const A = cs[a], B = cs[b];
      const flow = Math.sqrt(A.pop * B.jobs) + Math.sqrt(B.pop * A.jobs);
      if (A.town === B.town || A.town < 0 || B.town < 0) intra += flow * 0.9;
      else {
        const tA = S.towns[A.town], tB = S.towns[B.town];
        inter += flow * 0.9 + Math.min(tA?.pop || 0, tB?.pop || 0) * 0.35;
      }
    }
    const want = Math.round((intra + inter) * 0.6);
    const cycleMin = Math.max(4, (L.cycle || 600) / 60);
    const capacity = Math.round(L.trains * (L.cars || K.cars) * K.capacity * (18 * 60 / cycleMin) * 30 * 0.25);
    const r = Math.min(want, capacity);
    L.riders = r; L.capacity = capacity; L.crowd = capacity ? want / capacity : 0;
    L.income = Math.round(r * TD.fare); L.upkeep = L.trains * TD.trainUpkeep;
    const p = pay[L.owner] ||= { income: 0, upkeep: 0 };
    p.income += L.income; p.upkeep += L.upkeep;
    const interShare = want ? inter * 0.6 / want : 0;
    L.inter = Math.round(interShare * 100) / 100;      // R8: the share of its riders who travel between towns (the age plan reads it)
    riders += r * interShare;
    // links: every pair of towns this line serves
    const towns = [...new Set(cs.map(c => c.town).filter(t => t >= 0))];
    const crowdK = L.crowd > 1 ? Math.max(0.5, 1 / L.crowd) : 1;
    // link quality: the tuning's base for the kind (regional / fast / loop) × the kind's own share (a tram joins towns less
    // than a train), cut when the line is over-full
    const fast = L.kind === 'highspeed' || L.kind === 'maglev', loop = L.kind === 'hyperloop';
    const base = loop ? T.linkLoop : fast ? T.linkFast : T.linkRail * (TD.link || 1);
    const q = Math.min(1, base * crowdK);
    for (let a = 0; a < towns.length; a++) for (let b = a + 1; b < towns.length; b++) links.push({ a: towns[a], b: towns[b], q, mode: loop ? 'loop' : fast ? 'fast' : 'rail' });
  }
  links.push(...portLinks(S));
  for (const [pid, p] of Object.entries(pay)) { if (p.income) earn(S, pid, p.income, 'Fares'); if (p.upkeep) spend(S, pid, p.upkeep, 'Trains running'); }
  S.railPay = pay;
  S._extraLinks = links;
  S._riders = Math.round(riders);
  S._goods = goods;                        // town id → loads of goods a month by freight line (townsMonth reads it)
  S._linesDirty = true;
}

/** Ferry and air links: towns with a working pier on the same water, or an airport / air-taxi port each. */
function portLinks(S) {
  const T = S._T, D = S._D, W = S.world, out = [];
  if (!S._waterComp) {                      // which body of water each water tile belongs to (once)
    const comp = new Int32Array(N * N).fill(-1); let n = 0;
    for (let s0 = 0; s0 < N * N; s0++) { if (!W.water[s0] || comp[s0] >= 0) continue; const q = [s0]; comp[s0] = n;
      while (q.length) { const i = q.pop(), x = i % N, z = (i - x) / N; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue; const j = zz * N + xx; if (W.water[j] && comp[j] < 0) { comp[j] = n; q.push(j); } } }
      n++; }
    S._waterComp = comp;
  }
  const piers = [], ports = [];
  for (const b of Object.values(S.buildings)) {
    if (!b.civic || b.s !== BST.OK || !b.pw || b.town < 0) continue;
    const link = D.byId[b.kind]?.link;
    if (link === 'ferry') { const bodies = new Set(); for (let z = b.z - 1; z <= b.z + b.d; z++) for (let x = b.x - 1; x <= b.x + b.w; x++) { if (x < 0 || z < 0 || x >= N || z >= N) continue; const c = S._waterComp[z * N + x]; if (c >= 0) bodies.add(c); } piers.push({ town: b.town, bodies }); }
    if (link === 'air') ports.push(b.town);
  }
  for (let a = 0; a < piers.length; a++) for (let b = a + 1; b < piers.length; b++) { const A = piers[a], B = piers[b]; if (A.town !== B.town && [...A.bodies].some(c => B.bodies.has(c))) out.push({ a: A.town, b: B.town, q: T.linkFerry, mode: 'ferry' }); }
  const towns = [...new Set(ports)];
  for (let a = 0; a < towns.length; a++) for (let b = a + 1; b < towns.length; b++) out.push({ a: towns[a], b: towns[b], q: T.linkAir, mode: 'air' });
  return out;
}
