// Planet Kit — the world plan (M7, owner 2026-12-08: "a 3d world you can explore with distinct landmark features, not just
// rolling plain or height map … steep hilly terrains, tall plateaus … the planets should feel more diverse and not just
// random noise"; "I still want the world to be generated, but with more distinct features").
//
// Everything here is GENERATED from the seed — nothing hand placed. The seed decides, by rules:
//   plates     8–15 plates, each continental or oceanic, each drifting its own way. Where two meet the drift decides:
//              pushing together → a mountain range along the seam (a real ridgeline, with passes where it dips),
//              ocean under land → a coastal range with a line of volcanoes, ocean against ocean → an island arc,
//              pulling apart on land → a rift valley with steep walls, sliding past → an escarpment (one side higher).
//   provinces  70–110 regions, each one terrain kind chosen by rules from its plate, its place on it, its latitude and
//              the planet's own taste (every seed weighs the kinds differently, so planets differ): plains, hills,
//              highlands, mountains, plateau (mesas with cliff edges), canyonlands, badlands (terraced), volcanic,
//              glacial (U-shaped valleys), fjords (sea inlets between steep walls), lake basin, archipelago, ocean.
//   volcanoes  hotspots (also out at sea: volcanic islands) and arc volcanoes; some with a caldera.
//   landmarks  placed where they make sense (js/landmarks.js, after the shape is known): a lone spire, a sea-stack
//              coast, a great arch where a ridge meets the sea, a crater lake, a waterfall off a plateau, the highest
//              summit, a great canyon … named by Name Forge.
//
// The height function (js/planetgen.js heights) asks `plan.sample(ux, uy, uz)` once per point (no trig: chords only, so
// every machine gets the same numbers) and builds the land from it; every steep edge narrows only as far as the grid
// spacing allows (cliff widths never under ~2 grid steps), so each level of detail is a softened copy of the next.
//
//   const plan = planWorld(body)               pure, ~10 ms; the same plan in node, a worker, a page, a server
//   plan.sample(ux, uy, uz) → the shared scratch object (see S below; read it before the next call)
//   plan.terrainAt(dir) → the terrain kind id at a direction (the plan view, tests)
//   TERRAIN    the kinds: { id, label, color }
import { makeNoise3, makeRng, subSeed } from './noise.js';

export const TERRAIN = [
  { id: 'ocean', label: 'Open ocean', color: '#1d4a73' },
  { id: 'archipelago', label: 'Archipelago', color: '#2f87a6' },
  { id: 'plains', label: 'Plains', color: '#9cbf6a' },
  { id: 'hills', label: 'Hills', color: '#6fa154' },
  { id: 'highlands', label: 'Highlands', color: '#7c8f55' },
  { id: 'mountains', label: 'Mountain range', color: '#8a7b6c' },
  { id: 'plateau', label: 'Plateau and mesas', color: '#c79a5b' },
  { id: 'canyonlands', label: 'Canyonlands', color: '#c4703e' },
  { id: 'badlands', label: 'Badlands', color: '#b9895e' },
  { id: 'volcanic', label: 'Volcanic field', color: '#6b4a4a' },
  { id: 'glacial', label: 'Glacial valleys', color: '#b8d4e0' },
  { id: 'fjords', label: 'Fjord coast', color: '#5e8fa8' },
  { id: 'basin', label: 'Lake basin', color: '#6fb3a0' },
  { id: 'rift', label: 'Rift valley', color: '#a0784e' },
];
export const T = Object.fromEntries(TERRAIN.map((t, i) => [t.id, i]));
const LAND_KINDS = ['plains', 'hills', 'highlands', 'plateau', 'canyonlands', 'badlands', 'basin'];

const smooth01 = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const chord = d => Math.sqrt(Math.max(0, 2 - 2 * d));          // chord between two unit vectors from their dot product

function randomDir(rng) {
  // uniform on the sphere without trig: rejection from the cube
  for (;;) { const x = rng() * 2 - 1, y = rng() * 2 - 1, z = rng() * 2 - 1, l = x * x + y * y + z * z; if (l > 0.01 && l <= 1) { const s = 1 / Math.sqrt(l); return [x * s, y * s, z * s]; } }
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function tangent(rng, p) {
  const r = randomDir(rng), k = dot(r, p), t = [r[0] - p[0] * k, r[1] - p[1] * k, r[2] - p[2] * k], l = Math.hypot(...t) || 1;
  return t.map(v => v / l);
}

/** A grid over the six cube faces (dominant-axis projection): each cell keeps the items that can be within `reach`
 *  (chord) of the nearest one anywhere in the cell — the lookup is exact, never a seam. */
function makeFaceGrid(points, G, reach) {
  const cells = new Array(6 * G * G);
  const cellOf = (x, y, z) => {
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    let f, a, b, m;
    if (ax >= ay && ax >= az) { f = x > 0 ? 0 : 1; m = ax; a = y; b = z; } else if (ay >= az) { f = y > 0 ? 2 : 3; m = ay; a = x; b = z; } else { f = z > 0 ? 4 : 5; m = az; a = x; b = y; }
    const i = Math.min(G - 1, Math.max(0, Math.floor((a / m + 1) / 2 * G) || 0)), j = Math.min(G - 1, Math.max(0, Math.floor((b / m + 1) / 2 * G) || 0));
    return ((f || 0) * G + j) * G + i;
  };
  const dirOf = (f, a, b) => { const v = f < 2 ? [f === 0 ? 1 : -1, a, b] : f < 4 ? [a, f === 2 ? 1 : -1, b] : [a, b, f === 4 ? 1 : -1]; const l = Math.hypot(...v); return v.map(x => x / l); };
  for (let f = 0; f < 6; f++) for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const a0 = -1 + 2 * i / G, b0 = -1 + 2 * j / G, a1 = a0 + 2 / G, b1 = b0 + 2 / G;
    const c = dirOf(f, (a0 + a1) / 2, (b0 + b1) / 2);
    let rad = 0; for (const [a, b] of [[a0, b0], [a1, b0], [a0, b1], [a1, b1]]) rad = Math.max(rad, chord(dot(c, dirOf(f, a, b))));
    let best = Infinity; for (const p of points) best = Math.min(best, chord(dot(c, p.c)));
    const lim = best + 2 * rad + reach, list = [];
    for (let k = 0; k < points.length; k++) if (chord(dot(c, points[k].c)) <= lim) list.push(k);
    cells[(f * G + j) * G + i] = Int16Array.from(list);
  }
  return { cellOf, cells };
}

export function planWorld(body) {
  const seed = body.seed >>> 0, R = body.radius;
  const rng = makeRng(subSeed(seed, 'worldplan'));
  // ---- the planet's own taste: how much land, how rough, which kinds it favours (so two seeds differ at a glance)
  const taste = {
    land: 0.3 + rng() * 0.25,                         // continental share of the plates
    relief: 0.75 + rng() * 0.5,                       // range heights
    weights: Object.fromEntries(LAND_KINDS.map(k => [k, 0.15 + rng() ** 1.6 * 1.6])),
    volcanism: rng(),
    ice: 0.7 + rng() * 0.14,                          // |y| (sine of latitude) where glacial / fjord kinds start
  };
  // ---- plates
  const NP = 8 + Math.floor(rng() * 8), plates = [];
  while (plates.length < NP) {
    const c = randomDir(rng);
    if (plates.some(p => dot(p.c, c) > 0.75)) continue;
    plates.push({ c, cont: false, m: tangent(rng, c).map(v => v * (0.4 + 0.6 * rng())), id: plates.length });
  }
  // continental plates: a share of them, chosen so continents cluster (neighbours of a continental plate more likely)
  const order = plates.map(p => p.id);
  for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }   // (no random sort comparator: engines sort differently)
  let contN = Math.max(2, Math.round(NP * taste.land));
  for (const id of order) { if (contN <= 0) break; plates[id].cont = true; contN--; }
  // ---- boundaries between neighbouring plates: what the drift makes there (per pair, from the seed)
  const pair = new Map();
  function boundary(i, j) {
    const k = i < j ? i * 64 + j : j * 64 + i;
    let b = pair.get(k);
    if (b) return b;
    const A = plates[i], B = plates[j];
    const n = [B.c[0] - A.c[0], B.c[1] - A.c[1], B.c[2] - A.c[2]], nl = Math.hypot(...n) || 1;
    const rel = [A.m[0] - B.m[0], A.m[1] - B.m[1], A.m[2] - B.m[2]];
    const conv = dot(rel, n) / nl;                           // > 0: pushing together
    const h = makeRng(subSeed(seed, 'pair' + k));
    const both = A.cont && B.cont, none = !A.cont && !B.cont;
    let kind = 'none';
    if (conv > 0.35) kind = both ? 'range' : none ? 'arc' : 'coastal';
    else if (conv < -0.45) kind = both ? 'rift' : 'ridge';
    else if (Math.abs(conv) < 0.2 && both) kind = 'scarp';
    b = { kind, conv, width: 35000 + h() * 55000, amp: Math.min(1, Math.abs(conv)) * (0.7 + 0.5 * h()), high: h() < 0.5 ? i : j, scarp: 250 + h() * 550, rift: 600 + h() * 900 };
    pair.set(k, b);
    return b;
  }
  // ---- provinces
  const NV = 70 + Math.floor(rng() * 40), prov = [];
  for (let k = 0; k < NV; k++) prov.push({ c: randomDir(rng), id: k });
  const nPlateWarp = makeNoise3(subSeed(seed, 'platewarp'));
  // plate lookup (also used while choosing the provinces' kinds). Every seam effect is a sum / max over ALL plates near
  // enough, each term symmetric across its own seam, so the field is continuous everywhere (also at triple junctions)
  const S = { plate: 0, plate2: 0, bd: 0, bkind: 'none', bound: null, cont: 0, belt: 0, spine: 0, rift: 0, scarp: 0, arc: 0, prov: [0, 0, 0, 0, 0, 0, 0, 0], pw: [0, 0, 0, 0, 0, 0, 0, 0], pn: 0 };
  const CONT_B = 260000, SEAM_MAX = 130000;
  const ch = new Float64Array(64);
  function platesAt(x, y, z) {
    // warp the seams a little, so ranges wind instead of running on great circles
    const wx = nPlateWarp(x * 6, y * 6, z * 6) * 0.05 + nPlateWarp(x * 19, y * 19, z * 19) * 0.015;
    const wy = nPlateWarp(y * 6 + 7.1, z * 6, x * 6) * 0.05 + nPlateWarp(y * 19 + 3.3, z * 19, x * 19) * 0.015;
    const wz = nPlateWarp(z * 6 + 2.7, x * 6, y * 6 + 5.5) * 0.05 + nPlateWarp(z * 19 + 1.9, x * 19, y * 19) * 0.015;
    const px = x + wx, py = y + wy, pz = z + wz, pl = Math.sqrt(px * px + py * py + pz * pz);
    const ux = px / pl, uy = py / pl, uz = pz / pl;
    let i1 = 0, c1 = Infinity, i2 = 1, c2 = Infinity;
    for (let k = 0; k < plates.length; k++) { const c = chord(ux * plates[k].c[0] + uy * plates[k].c[1] + uz * plates[k].c[2]); ch[k] = c; if (c < c1) { c2 = c1; i2 = i1; c1 = c; i1 = k; } else if (c < c2) { c2 = c; i2 = k; } }
    S.plate = i1; S.plate2 = i2;
    S.bd = (c2 - c1) * 0.5 * R;
    S.bound = boundary(i1, i2); S.bkind = S.bound.kind;
    S.scarpGap = 1e9;
    let cw = 0, ct = 0, belt = 0, spine = 0, rift = 0, scarp = 0, arc = 0;
    for (let k = 0; k < plates.length; k++) {
      const gap = (ch[k] - c1) * 0.5 * R;                       // metres from the seam with plate k (0 for the own plate)
      if (gap < CONT_B) { const w = (1 - gap / CONT_B) ** 2; cw += w * (plates[k].cont ? 1 : -1); ct += w; }
      if (k === i1 || gap >= SEAM_MAX) continue;
      const b = boundary(i1, k);
      if (b.kind === 'none' || b.kind === 'ridge') continue;
      const u = gap / b.width; if (u >= 1) continue;
      const prof = 1 - u * u * (3 - 2 * u);                    // 1 on the seam, 0 at its width
      if (b.kind === 'range') { belt = Math.max(belt, prof * b.amp); spine = Math.max(spine, prof * prof * b.amp); }
      else if (b.kind === 'coastal') { const land = plates[i1].cont ? 1 : plates[k].cont ? 0.15 : 0; belt = Math.max(belt, prof * b.amp * 0.8 * land); spine = Math.max(spine, prof * prof * b.amp * 0.6 * land); }
      else if (b.kind === 'arc') arc = Math.max(arc, prof * b.amp);
      else if (b.kind === 'rift') { const fl = 5000 + b.width * 0.12; rift = Math.max(rift, b.rift * (gap < fl ? 1 : 1 - smooth01((gap - fl) / 9000))); }
      else if (b.kind === 'scarp') { const f = 1 - smooth01(gap / 110000), a = (b.high === i1 ? 1 : -1) * b.scarp * 0.5 * f; if (Math.abs(a) > Math.abs(scarp)) { scarp = a; S.scarpGap = gap; } }   // the step itself (its face) is shaped by the height function with the grid spacing
    }
    S.cont = ct ? cw / ct : 0; S.belt = belt; S.spine = spine; S.rift = rift; S.scarp = scarp; S.arc = arc;
    return S;
  }
  // ---- each province's kind, by rules at its middle
  const contAt = (c) => platesAt(c[0], c[1], c[2]);
  for (const p of prov) {
    const s = contAt(p.c), lat = Math.abs(p.c[1]), h = makeRng(subSeed(seed, 'prov' + p.id));
    const b = s.bound, onLand = s.cont > 0, nearSeam = s.bd < b.width * 1.3;
    let kind;
    if (!onLand) {
      kind = (b.kind === 'arc' && nearSeam) || h() < 0.08 + 0.1 * taste.volcanism ? 'archipelago' : 'ocean';
    } else if (lat > taste.ice + 0.1) kind = h() < 0.5 ? 'fjords' : 'glacial';
    else if (nearSeam && b.kind === 'range') kind = lat > taste.ice ? 'glacial' : 'mountains';
    else if (nearSeam && b.kind === 'coastal') kind = h() < 0.35 + 0.4 * taste.volcanism ? 'volcanic' : 'mountains';
    else if (nearSeam && b.kind === 'rift') kind = 'rift';
    else if (lat > taste.ice && h() < 0.6) kind = h() < 0.5 ? 'fjords' : 'glacial';
    else {
      // the planet's taste, nudged by climate: dry warm belts favour badlands / canyons, wet ones basins and hills
      const dry = lat > 0.18 && lat < 0.45;
      const w = { ...taste.weights };
      if (dry) { w.badlands *= 2.2; w.canyonlands *= 2; w.plateau *= 1.4; w.basin *= 0.4; } else { w.basin *= 1.5; w.hills *= 1.3; w.badlands *= 0.5; }
      if (h() < taste.volcanism * 0.12) kind = 'volcanic';
      else { const tot = Object.values(w).reduce((a, v) => a + v, 0); let r = h() * tot; kind = 'plains'; for (const [k2, v] of Object.entries(w)) { r -= v; if (r <= 0) { kind = k2; break; } } }
    }
    p.kind = kind; p.k = T[kind];
    // its own numbers
    p.mesaH = 450 + h() * 1100;                     // plateau / canyonland height over the plains
    p.mesaT = -0.15 + h() * 0.35;                   // how much of it stands high (mesa threshold)
    p.mesaL = 14000 + h() * 22000;                  // mesa size (noise wavelength)
    p.terr = 22 + h() * 30;                         // terrace step (badlands / canyon walls)
    p.hill = 0.6 + h() * 1.4;
  }
  const BLEND = 30000;                              // provinces blend over ~30 km
  const pgrid = makeFaceGrid(prov, 20, (BLEND / R) * 1.2);
  // (M7b) region borders wind like real ones (ridges, river lines), not the straight edges of a plain Voronoi: the point is
  // warped by two octaves of noise (~250 km and ~70 km, up to ~45 km off) before the nearest middles are found
  const nProvWarp = makeNoise3(subSeed(seed, 'provwarp'));
  function provincesAt(x0, y0, z0) {
    const wx = nProvWarp(x0 * 2.4, y0 * 2.4, z0 * 2.4) * 0.055 + nProvWarp(x0 * 8.6 + 3.1, y0 * 8.6, z0 * 8.6) * 0.02;
    const wy = nProvWarp(y0 * 2.4 + 5.3, z0 * 2.4, x0 * 2.4) * 0.055 + nProvWarp(y0 * 8.6, z0 * 8.6 + 1.7, x0 * 8.6) * 0.02;
    const wz = nProvWarp(z0 * 2.4, x0 * 2.4 + 9.1, y0 * 2.4) * 0.055 + nProvWarp(z0 * 8.6, x0 * 8.6, y0 * 8.6 + 6.2) * 0.02;
    const wl = Math.sqrt((x0 + wx) ** 2 + (y0 + wy) ** 2 + (z0 + wz) ** 2), x = (x0 + wx) / wl, y = (y0 + wy) / wl, z = (z0 + wz) / wl;
    const list = pgrid.cells[pgrid.cellOf(x, y, z)];
    let best = Infinity;
    const ds = S._d || (S._d = new Float64Array(256));
    for (let k = 0; k < list.length; k++) { const p = prov[list[k]]; const c = chord(x * p.c[0] + y * p.c[1] + z * p.c[2]); ds[k] = c; if (c < best) best = c; }
    // weights: every province within BLEND of the nearest one, (1 - gap / BLEND)² (continuous: a province's weight
    // reaches 0 exactly where it leaves the candidate set)
    let n = 0, tot = 0;
    for (let k = 0; k < list.length && n < 8; k++) {
      const g = (ds[k] - best) * 0.5 * R;
      if (g >= BLEND) continue;
      const w = (1 - g / BLEND) ** 2;
      S.prov[n] = list[k]; S.pw[n] = w; tot += w; n++;
    }
    for (let k = 0; k < n; k++) S.pw[k] /= tot;
    S.pn = n;
    return S;
  }
  // ---- volcanoes: hotspots anywhere + arc volcanoes in volcanic provinces
  const volcanoes = [];
  const vr = makeRng(subSeed(seed, 'volcanoes'));
  const nHot = 2 + Math.floor(vr() * (3 + 6 * taste.volcanism));
  for (let k = 0; k < nHot; k++) volcanoes.push({ c: randomDir(vr), r: 14000 + vr() * 20000, h: 1600 + vr() * 2800, cal: vr() < 0.45 ? 1800 + vr() * 2600 : 0, calD: 250 + vr() * 450, hot: true });
  for (const p of prov) if (p.kind === 'volcanic') {
    const n = 1 + Math.floor(vr() * 3);
    for (let k = 0; k < n; k++) { const t = tangent(vr, p.c), a = 0.01 + vr() * 0.05; const c = [p.c[0] + t[0] * a, p.c[1] + t[1] * a, p.c[2] + t[2] * a], l = Math.hypot(...c); volcanoes.push({ c: c.map(v => v / l), r: 9000 + vr() * 15000, h: 1200 + vr() * 2400, cal: vr() < 0.35 ? 1200 + vr() * 1800 : 0, calD: 200 + vr() * 350 }); }
  }
  for (const v of volcanoes) v.cosR = 1 - 0.5 * (v.r / R) ** 2;
  // ---- spikes (spires, sea stacks, arch feet): filled in by js/landmarks.js once the shape is known
  const spikes = [];

  function sample(x, y, z) { platesAt(x, y, z); provincesAt(x, y, z); return S; }
  function terrainAt(d) { provincesAt(d[0], d[1], d[2]); let b = 0; for (let k = 1; k < S.pn; k++) if (S.pw[k] > S.pw[b]) b = k; return prov[S.prov[b]].kind; }
  function plateAt(d) { platesAt(d[0], d[1], d[2]); return { plate: S.plate, cont: plates[S.plate].cont, seam: S.bkind, bd: S.bd }; }
  return { seed, R, taste, plates, provinces: prov, volcanoes, spikes, sample, terrainAt, plateAt, S, boundaryOf: boundary };
}
