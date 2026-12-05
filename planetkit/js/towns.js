// Planet Kit — the towns, from walking distance to orbit (PLAN.md §2.3 "Settlements", §2.4 the Towns row).
// Every town of the planet pass (js/planetpass.js pass.towns) is ONE House Kit settlement preset plan
// (housekit/js/settlement.js planSettlement), and every distance band is drawn from that same plan:
//
//   NEAR  (camera within 2.5 km; 1.8 km on Low) the real House Kit town: every house, road, fence and prop, built in
//         the town's own flat frame (js/frame.js) on the drawn ground. Planned in a worker, put together a few
//         milliseconds a frame starting ~1 km before it is needed, on the kit's one material (warmed by warm()).
//   MID   (to 25 km; 14 km on Low) instanced stand-ins: each house is a box (its footprint and wall height) plus a
//         roof prism (its ridge, eaves and roof height) in its wall and roof colours, at the same spots. They sit just
//         inside the real walls and roofs, so the swap to the real town is a change of detail, not of shape; they fade
//         out (dithered) by the far edge and fade under the real town over half a second.
//   FAR / ORBIT  no geometry by day (the generator already paints the town into the ground colour), and at night warm
//         lights: a few points on each house's walls (more for bigger houses) that follow each house's own lights-on
//         time (the House Kit's window schedule), plus one soft glow per town sized by its population, which is what
//         you see from orbit. All towns' lights are one draw.
//
//   const towns = createTowns({ THREE, scene, gen, quality, finestSpacing });
//   await towns.warm(renderer, camera, scene);     // builds every shader the towns will ever show (lessons rule 29)
//   each frame: towns.update(camPlanetPos, sunDir, nowSeconds);
//   towns.stats  { near, mid, lights, building, planned, ms }      towns.group (everything, a child of scene)
//   towns.nearestTown(cam) → { town, d }      towns.plan(town) → the plan every band is drawn from (see planTown)
//
// The pure half (no three.js — tests and the worker use it): planTown, townLights, townImpostors, chooseFit,
// townSegments, miniFeatures, sunHour, nightAmount.
import { planSettlement } from '../../housekit/js/settlement.js';
import { makeFrame } from './frame.js';

const IS_NODE = typeof process !== 'undefined' && !!process.versions?.node && typeof window === 'undefined' && typeof self === 'undefined';
const IS_WORKER = !IS_NODE && typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;   // eslint-disable-line no-undef
async function loadJSON(rel) {
  const url = new URL(rel, import.meta.url);
  if (IS_NODE) return JSON.parse((await import('node:fs')).readFileSync(url, 'utf8'));
  const r = await fetch(url); if (!r.ok) throw new Error(`planetkit towns: could not load ${url} (${r.status})`);
  return r.json();
}
/** The House Kit's own data: styles (houses, roofs, looks) and the settlement presets. */
export const HK_STYLES = await loadJSON('../../housekit/data/styles.json');
export const HK_PRESETS = await loadJSON('../../housekit/data/settlements.json');

/** Distances per quality (metres from the camera to the town's middle). */
export const TOWN_LOD = {
  low: { near: 1800, ahead: 700, midFar: 14000, midFade: 4000, lightsMax: 2, budgetMs: 1.5 },
  medium: { near: 2500, ahead: 1000, midFar: 25000, midFade: 7000, lightsMax: 4, budgetMs: 2.5 },
  high: { near: 2500, ahead: 1000, midFar: 25000, midFade: 7000, lightsMax: 4, budgetMs: 2.5 },
};
const SWAP_S = 0.5;                       // seconds the stand-ins take to fade under / out from under the real town
const INSET = 0.97;                       // stand-ins sit this much inside the real walls (no flicker while both show)

const r3 = v => Math.round(v * 1000) / 1000;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** A house's lights seed (0..1): the House Kit's lightSeed (housekit.js), copied so this file needs no three.js. */
export function lightSeed(seed, id) {
  let h = 2166136261 ^ (seed >>> 0);
  for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
/** The House Kit's window schedule for one lights seed (build.js HK_VERT_BODY): lights on, bedtime (hours, 17.5–24.5+), dark house. */
export function lightsSchedule(s) {
  const fr = v => v - Math.floor(v);
  return { on: 17.5 + s * 1.5, off: 21 + fr(s * 7.31) * 3.5, dark: fr(s * 13.7) < 0.12 };
}

/** How dark it is at a spot (0 day … 1 night): fades in as the sun sets there (sun height +0.05 → −0.15). */
export const nightAmount = (up, sun) => smooth(0.05, -0.15, dot(up, sun));
/** Local sun time (0–24) at a spot from the sun's direction, the planet turning about +y (js/page.js sunAt). */
export function sunHour(up, sun) {
  let mx = up[0], mz = up[2]; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
  const ex = mz, ez = -mx;                                   // east = Y × m
  const c = sun[0] * mx + sun[2] * mz, s = -(sun[0] * ex + sun[2] * ez);
  const h = 12 + Math.atan2(s, c) * 12 / Math.PI;
  return (h + 24) % 24;
}

// ---------------------------------------------------------------- where a town may not put a house
/**
 * The pass's roads and rivers near a town, in the town's flat frame: [[ax, az, bx, bz, keepOut]] — keepOut is the half
 * width plus a margin (a road: +0.5 m; a river: +2 m of bank). Also the river pieces in planet-centred form for the
 * worker's ground (miniFeatures). F = the town's frame.
 */
export function townSegments(gen, town, F, { reach = 3000 } = {}) {
  const pass = gen.features, R = gen.R, segs = [], rivers = [];
  if (!pass) return { segs, rivers };
  const cosNear = Math.cos(600 / R), cosReach = Math.cos(reach / R);
  const local = (pts, k) => { const q = F.toLocal([pts[k * 3] * R, pts[k * 3 + 1] * R, pts[k * 3 + 2] * R]); return [q[0], q[2]]; };
  const nearDir = (pts, k, c) => pts[k * 3] * town.dir[0] + pts[k * 3 + 1] * town.dir[1] + pts[k * 3 + 2] * town.dir[2] > c;
  // which roads and rivers come near: the town's own roads, and whatever the pass's lookups find on a grid over the
  // town (a few dozen lookups instead of a walk along every river on the planet)
  const roadIds = new Set(pass.roads.filter(r => r.a === town.id || r.b === town.id).map(r => r.id)), riverIds = new Set();
  const span = town.radius * 1.6;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const d = F.dirAt(i * span / 2, j * span / 2);
    const rv = pass.riverNear(d); if (rv) riverIds.add(rv.river);
    const rd = pass.roadNear(d); if (rd) roadIds.add(rd.road);
  }
  for (const r of pass.roads) {
    if (!roadIds.has(r.id)) continue;
    const n = r.pts.length / 3;
    for (let k = 0; k < n - 1; k++) if (nearDir(r.pts, k, cosNear) || nearDir(r.pts, k + 1, cosNear)) segs.push([...local(r.pts, k), ...local(r.pts, k + 1), r.width / 2 + 0.5]);
  }
  for (const r of pass.rivers) {
    if (!riverIds.has(r.id)) continue;
    const n = r.pts.length / 3;
    for (let k = 0; k < n - 1; k++) {
      if (!(nearDir(r.pts, k, Math.min(cosReach, cosNear)) || nearDir(r.pts, k + 1, Math.min(cosReach, cosNear)))) continue;
      if (reach > 0) rivers.push({ river: r.id, k, a: r.pts.slice(k * 3, k * 3 + 3), b: r.pts.slice(k * 3 + 3, k * 3 + 6), w: [r.width[k], r.width[k + 1]], s: [r.surface[k], r.surface[k + 1]], d: [r.depth[k], r.depth[k + 1]] });
      if (nearDir(r.pts, k, cosNear) || nearDir(r.pts, k + 1, cosNear)) segs.push([...local(r.pts, k), ...local(r.pts, k + 1), Math.max(r.width[k], r.width[k + 1]) / 2 + 2]);
    }
  }
  return { segs, rivers };
}

/**
 * The generator's features for ONE town (what a worker needs to work out exactly the page's ground there without
 * running the whole planet pass): the town itself and the river pieces within ~3 km. Same answers as the pass's
 * riverNear / townNear anywhere the town's ground is read (tests: "the worker's ground is the page's ground").
 */
export function miniFeatures(R, town, rivers) {
  const segNear = (s, q) => {
    const ax = s.a[0] * R, ay = s.a[1] * R, az = s.a[2] * R;
    const bx = s.b[0] * R - ax, by = s.b[1] * R - ay, bz = s.b[2] * R - az;
    const qx = q[0] * R - ax, qy = q[1] * R - ay, qz = q[2] * R - az;
    const L2 = bx * bx + by * by + bz * bz || 1;
    const t = Math.max(0, Math.min(1, (qx * bx + qy * by + qz * bz) / L2));
    const dx = qx - bx * t, dy = qy - by * t, dz = qz - bz * t;
    return [Math.sqrt(dx * dx + dy * dy + dz * dz), t, [ax + bx * t, ay + by * t, az + bz * t]];
  };
  return {
    rivers: [], roads: [], towns: [town],
    riverNear(q) {
      let best = null;
      for (const s of rivers) {
        const [dd, t, p] = segNear(s, q);
        if (!best || dd < best.d) best = { d: dd, width: s.w[0] + (s.w[1] - s.w[0]) * t, surface: s.s[0] + (s.s[1] - s.s[0]) * t, depth: s.d[0] + (s.d[1] - s.d[0]) * t, t: p, river: s.river, k: s.k + t };
      }
      return best && best.d < 2400 ? best : null;
    },
    roadNear: () => null,
    townNear: q => ({ town, d: Math.acos(Math.min(1, dot(q, town.dir))) * R }),
  };
}

// ---------------------------------------------------------------- fitting a preset onto the ground
/** Distance from a segment to a house footprint (its rectangle), metres; 0 when they cross. */
function segRectDist(H, ax, az, bx, bz) {
  const c = Math.cos(H.facing), s = Math.sin(H.facing);
  const L = (x, z) => { const dx = x - H.at[0], dz = z - H.at[1]; return [dx * c - dz * s, dx * s + dz * c]; };   // world → house (toWorld inverse)
  const [x0, z0] = L(ax, az), [x1, z1] = L(bx, bz), hw = H.w / 2, hd = H.d / 2;
  // does the segment cross the box? (clip it)
  let t0 = 0, t1 = 1; const dx = x1 - x0, dz = z1 - z0;
  const clip = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } return true; };
  if (clip(-dx, x0 + hw) && clip(dx, hw - x0) && clip(-dz, z0 + hd) && clip(dz, hd - z0) && t0 <= t1) return 0;
  const boxD = (x, z) => Math.hypot(Math.max(0, Math.abs(x) - hw), Math.max(0, Math.abs(z) - hd));
  const segD = (x, z) => { const L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / L2)); return Math.hypot(x - x0 - dx * t, z - z0 - dz * t); };
  return Math.min(boxD(x0, z0), boxD(x1, z1), segD(-hw, -hd), segD(hw, -hd), segD(hw, hd), segD(-hw, hd));
}
/** A house record moved by the town's turn + shift (plan → town frame; the House Kit's own turn convention). */
function placeHouse(H, xf) {
  const c = Math.cos(xf.yaw), s = Math.sin(xf.yaw);
  return { ...H, at: [H.at[0] * c + H.at[1] * s + xf.off[0], -H.at[0] * s + H.at[1] * c + xf.off[1]], facing: H.facing + xf.yaw };
}
const YAWS = 72, OFFSETS = [[0, 0], [0, 8], [0, -8], [8, 0], [-8, 0], [0, 16], [0, -16], [16, 0], [-16, 0]];
/**
 * Turn (and if needed shift) a plan so no house stands on a pass road or river. The pass's roads run to the town's
 * middle; most presets find a turn that lays them along their own streets. A house that no turn can clear is left out
 * (`dropped`: its lot stays an open yard). → { yaw, off: [x, z], dropped: [house ids] }
 */
export function chooseFit(houses, segs, maxR) {
  if (!segs.length) return { yaw: 0, off: [0, 0], dropped: [] };
  let best = null;
  for (const off of OFFSETS) for (let a = 0; a < YAWS; a++) {
    const xf = { yaw: a * 2 * Math.PI / YAWS, off };
    const hit = [];
    let outside = false;
    for (const H0 of houses) {
      const H = placeHouse(H0, xf);
      if (Math.hypot(H.at[0], H.at[1]) + Math.hypot(H.w, H.d) / 2 > maxR) { outside = true; break; }
      for (const s of segs) if (segRectDist(H, s[0], s[1], s[2], s[3]) < s[4]) { hit.push(H0.id); break; }
    }
    if (outside) continue;
    if (!best || hit.length < best.dropped.length) best = { yaw: xf.yaw, off, dropped: hit };
    if (!hit.length) return best;
  }
  return best || { yaw: 0, off: [0, 0], dropped: [] };
}

// ---------------------------------------------------------------- the plan every band is drawn from
const FALLBACK_LOOK = { plaster: [0.83, 0.77, 0.66], stone: [0.62, 0.6, 0.56], timber: [0.45, 0.33, 0.22], planks: [0.5, 0.38, 0.26], brick: [0.6, 0.33, 0.25], clay: [0.68, 0.36, 0.24], slate: [0.32, 0.35, 0.4], shingles: [0.45, 0.35, 0.27], thatch: [0.7, 0.6, 0.38], paint: [0.6, 0.6, 0.6] };
const lookTex = (S, id) => S.looks?.[id]?.tex || id;
/**
 * What one house looks like from afar, from its House Kit record + parts: footprint, base and wall top, the roof
 * (ridge direction from the kit's own ridge part, its height, eave and gable overhangs) and the looks / tints of its
 * walls and roof.
 */
const WALL_TAGS = new Set(['wall', 'front wall', 'corner beam', 'gable', 'gable beam', 'floor beam', 'window glass', 'lintel', 'base course', 'jetty side', 'door frame', 'plinth']);
const ROOF_TAGS = new Set(['roof', 'ridge', 'hip', 'dormer roof', 'bargeboard', 'mansard kerb', 'dormer']);
/** About how much surface a simple part shows (m²): a weight for mixing its look into the house's colour. */
function partArea(p, roof) {
  if (p.s === 'box') return roof ? (p.w || 0) * (p.d || 0) : Math.max((p.w || 0) * (p.h || 0), (p.d || 0) * (p.h || 0));
  if (p.s === 'quad') return (p.w || 0) * (p.h || 0);
  if (p.s === 'tri' && p.pts) { const [a, b, c] = p.pts; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; }
  if (p.s === 'cyl') return Math.PI * ((p.rt || 0) + (p.rb || 0)) * (p.h || 0);
  if (p.s === 'prism') return (p.h || 1) * 3;
  return 1;
}
/**
 * The looks a house's walls (or roof) are painted with and how much of each: [{ piece, cells, n } | { look, tint, a }].
 * A Kenney wall piece is listed with its cell → look table; the page weighs it by the piece's own painted areas.
 */
function lookMix(parts, tags, roof) {
  const m = new Map();
  for (const p of parts) {
    if (!tags.has(p.tag)) continue;
    if (p.s === 'kit') { const key = 'k' + p.kit + ':' + p.id + JSON.stringify(p.cells || {}); const e = m.get(key) || { piece: p.kit + ':' + p.id, cells: p.cells || {}, n: 0 }; e.n++; m.set(key, e); }
    else if (p.m) { const key = 'l' + p.m + (p.t || ''); const e = m.get(key) || { look: p.m, tint: p.t || '#ffffff', a: 0 }; e.a = r3(e.a + partArea(p, roof)); m.set(key, e); }
  }
  return [...m.values()];
}
function houseShape(h, S, seedPlan) {
  const H = h.house, look = h.look || {};
  const wallTop = H.floorY + H.storeys * S.cell;
  const roofK = S.roofs[look.roof] || S.roofs.shingles || {};
  const ridge = h.parts.filter(p => p.tag === 'ridge');
  let rise, alongX;
  if (ridge.length) {
    const top = Math.max(...ridge.map(p => p.p[1]));
    rise = Math.max(0.3, top - wallTop);
    const rp = ridge.find(p => p.p[1] === top);
    alongX = rp.s === 'cyl' ? Math.abs((rp.r || [0, 0, 0])[2]) > 0.7 : rp.s === 'box' ? (rp.w || 0) >= (rp.d || 0) : H.w >= H.d;
  } else {
    const roof = h.parts.filter(p => p.tag === 'roof');
    const top = roof.length ? Math.max(...roof.map(p => p.p[1])) : wallTop + 0.4;
    rise = Math.max(0.3, (top - wallTop) * 1.6);
    alongX = H.w >= H.d;
  }
  const st = S.styles[look.style] || {};
  return {
    id: H.id, at: H.at, facing: H.facing, w: H.w, d: H.d, storeys: H.storeys, kind: H.kind || null,
    floorY: H.floorY, baseY: H.baseY, wallTop: r3(wallTop), rise: r3(rise), alongX,
    eave: roofK.eave ?? 0.45, gable: roofK.gableOver ?? 0.35,
    wallLook: lookTex(S, st.wall || 'plaster'), wallTint: st.groundTint || look.plaster || '#ffffff',
    roofLook: lookTex(S, roofK.look || 'shingles'), roofTint: roofK.tint || '#ffffff',
    lights: lightSeed(seedPlan, H.id),
    wallMix: lookMix(h.parts, WALL_TAGS, false), roofMix: lookMix(h.parts, ROOF_TAGS, true),
  };
}

/** The plan seed of a pass town (small, so the House Kit's seed arithmetic stays exact). */
export const planSeed = town => (town.seed % 99991) + 1;

/**
 * Plan a pass town: the House Kit preset at the town's seed, fitted (turned / shifted) clear of the pass roads and
 * rivers, every house in the town's flat frame. groundAt (town-frame) = the drawn ground: floors and bases sit on it;
 * without it the plan is flat (x / z are the same either way — tested). Returns the plan + the kit layout (for NEAR).
 *   plan = { id, preset, seed, yaw, off, dropped, houses: [houseShape…], radius, grounded }
 */
export function planTown(town, { segs = [], groundAt = null, quality = 'medium', fit = null, S = HK_STYLES, PRESETS = HK_PRESETS } = {}) {
  const seed = planSeed(town);
  const flat = fit ? null : planSettlement(town.preset, S, PRESETS, { seed, quality });
  const xf = fit || chooseFit(flat.layout.houses.map(h => h.house), segs, town.radius * 1.15);
  let P = flat;
  if (groundAt) {
    const c = Math.cos(xf.yaw), s = Math.sin(xf.yaw);
    const g = (x, z) => groundAt(x * c + z * s + xf.off[0], -x * s + z * c + xf.off[1]);
    P = planSettlement(town.preset, S, PRESETS, { seed, quality, groundAt: g });
  } else if (!P) P = planSettlement(town.preset, S, PRESETS, { seed, quality });
  const drop = new Set(xf.dropped);
  const houses = P.layout.houses.filter(h => !drop.has(h.house.id)).map(h => { const sh = houseShape(h, S, seed); const p = placeHouse(sh, xf); return { ...sh, at: p.at.map(r3), facing: r3(p.facing) }; });
  const plan = { id: town.id, preset: town.preset, seed, yaw: xf.yaw, off: xf.off, dropped: xf.dropped, radius: town.radius, pop: town.pop, grounded: !!groundAt, houses };
  return { plan, P };
}

// ---------------------------------------------------------------- what the far bands draw, from the plan
/** How many lights a house shows at night: 1 + one per ~35 m² of floor, up to lightsMax (4; 2 on Low). */
export const lightsPerHouse = (H, lightsMax = 4) => Math.max(1, Math.min(lightsMax, 1 + Math.floor(H.w * H.d / 35)));
/**
 * The night lights of a plan, in the town's frame: points just outside the house walls (front first, then back and
 * sides), one storey after another. → { pos: Float32Array xyz, house: Int32Array (index in plan.houses), sched:
 * Float32Array (on, off) per light } — a dark house (the kit's ~12 %) gets on = off (only the dim street glow).
 */
export function townLights(plan, { lightsMax = 4 } = {}) {
  const pos = [], house = [], sched = [];
  plan.houses.forEach((H, i) => {
    const n = lightsPerHouse(H, lightsMax), L = lightsSchedule(H.lights);
    const c = Math.cos(H.facing), s = Math.sin(H.facing);
    for (let k = 0; k < n; k++) {
      const side = k % 4, along = ((k * 0.618 + H.lights) % 1 - 0.5) * 0.7;
      const [lx, lz] = side === 0 ? [along * H.w, -H.d / 2 - 0.15] : side === 1 ? [along * H.w, H.d / 2 + 0.15] : side === 2 ? [-H.w / 2 - 0.15, along * H.d] : [H.w / 2 + 0.15, along * H.d];
      const y = H.floorY + 1.5 + 3 * (Math.floor(k / 2) % Math.max(1, H.storeys));
      pos.push(H.at[0] + lx * c + lz * s, y, H.at[1] - lx * s + lz * c);
      house.push(i); sched.push(L.on, L.dark ? L.on : L.off);
    }
  });
  return { pos: new Float32Array(pos), house: new Int32Array(house), sched: new Float32Array(sched) };
}
/**
 * The mid-distance stand-ins of a plan, in the town's frame: one wall box and one roof prism per house.
 *   walls: [{ at, yaw, w, d, y0, y1 }]   roofs: [{ at, yaw (ridge along local x), len, span, y0, rise }]
 */
export function townImpostors(plan) {
  const walls = [], roofs = [];
  for (const H of plan.houses) {
    walls.push({ at: H.at, yaw: H.facing, w: H.w, d: H.d, y0: H.baseY, y1: H.wallTop });
    const len = (H.alongX ? H.w : H.d) + 2 * H.gable, span = (H.alongX ? H.d : H.w) + 2 * H.eave;
    roofs.push({ at: H.at, yaw: H.facing + (H.alongX ? 0 : Math.PI / 2), len, span, y0: H.wallTop - H.eave * H.rise / Math.max(0.5, (H.alongX ? H.d : H.w) / 2), rise: H.rise + H.eave * H.rise / Math.max(0.5, (H.alongX ? H.d : H.w) / 2) });
  }
  return { walls, roofs };
}

// ---------------------------------------------------------------- the worker (planning off the main thread)
if (IS_WORKER) {
  const { BODIES } = await import('./data.js');
  const { makePlanetGen } = await import('./planetgen.js');
  const gen = makePlanetGen(BODIES.planet);
  const fits = new Map(), layouts = new Map();
  const queue = [];
  let busy = false;
  const next = () => {
    if (busy || !queue.length) return;
    queue.sort((a, b) => a.pri - b.pri);
    const job = queue.shift(); busy = true;
    setTimeout(() => { try { run(job); } catch (err) { self.postMessage({ type: 'error', id: job.town?.id, error: String(err?.stack || err) }); } busy = false; next(); }, 0);
  };
  function grounded(job) {
    let L = layouts.get(job.town.id);
    if (L) return L;
    gen.setFeatures(miniFeatures(gen.R, job.town, job.rivers || []));
    const F = makeFrame(gen, job.town.dir, { spacing: job.spacing });
    const t0 = performance.now();
    const { plan, P } = planTown(job.town, { groundAt: F.groundAt, quality: job.quality, fit: job.fit || fits.get(job.town.id) });
    L = { plan, P, ms: performance.now() - t0 };
    layouts.set(job.town.id, L);
    if (layouts.size > 3) layouts.delete(layouts.keys().next().value);
    return L;
  }
  function run(job) {
    if (job.type === 'plan') {
      const t0 = performance.now();
      const { plan } = planTown(job.town, { segs: job.segs, quality: job.quality });
      fits.set(job.town.id, { yaw: plan.yaw, off: plan.off, dropped: plan.dropped });
      self.postMessage({ type: 'plan', id: job.town.id, plan, ms: performance.now() - t0 });
    } else if (job.type === 'ground') {
      const L = grounded(job);
      self.postMessage({ type: 'ground', id: job.town.id, plan: L.plan, ms: L.ms });
    } else if (job.type === 'build') {
      const { plan, P } = grounded(job);
      const drop = new Set(plan.dropped);
      // the kit layout in small pieces (a structured copy of each is well under a millisecond to receive)
      let batch = [], parts = 0;
      const flush = () => { if (batch.length) self.postMessage({ type: 'parts', id: job.town.id, items: batch }); batch = []; parts = 0; };
      P.layout.houses.forEach((h, i) => {
        if (drop.has(h.house.id)) return;
        const H = h.house;
        batch.push({ house: { at: H.at, facing: H.facing, floorY: H.floorY, w: H.w, d: H.d, tag: i + 1, seed: lightSeed(plan.seed, H.id) }, parts: h.parts });
        parts += h.parts.length; if (parts > 300) flush();
      });
      for (let k = 0; k < P.layout.world.length; k += 400) { flush(); batch.push({ world: P.layout.world.slice(k, k + 400) }); flush(); }
      flush();
      self.postMessage({ type: 'built', id: job.town.id, plan, boxes: P.layout.boxes.length });
    }
  }
  self.onmessage = e => { const m = e.data; if (m.type === 'cancel') { for (let i = queue.length - 1; i >= 0; i--) if (queue[i].town.id === m.id && queue[i].type === m.what) queue.splice(i, 1); return; } queue.push(m); next(); };
  self.postMessage({ type: 'ready' });
}

// ---------------------------------------------------------------- drawing (the page: three.js comes in as a parameter)
const LIGHT_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aLight;            // house light: on, off (hours), 0, town radius   ·   town glow: size (m), 0, 1, town radius
uniform vec3 uSun;
uniform float uPx;                // pixels per radian-ish: drawing-buffer height / 2 / tan(fov / 2)
uniform float uNear0, uNear1;     // house lights fade out between these camera distances (the real windows take over)
varying float vA;
varying float vSoft;
void main() {
  vec3 up = normalize(position);
  float night = smoothstep(0.05, -0.15, dot(up, uSun));
  // local sun time (js/towns.js sunHour): the planet turns about +y
  vec2 m = normalize(up.xz + vec2(1e-9, 0.0));
  vec2 e = vec2(m.y, -m.x);
  float hr = 12.0 + atan(-dot(uSun.xz, e), dot(uSun.xz, m)) * 3.8197186;
  hr = mod(hr + 24.0, 24.0); if (hr < 6.0) hr += 24.0;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float dist = length(mv.xyz);
  // a little towards the camera, so the far ground's coarse patches never swallow a light (does not move it on screen)
  float push = clamp(dist * 0.003, 0.5, 3000.0);
  mv.xyz *= max(0.0, dist - push) / max(dist, 1e-3);
  gl_Position = projectionMatrix * mv;
  float townPx = aLight.w * uPx / dist;
  float size;
  if (aLight.z < 0.5) {
    float lit = (hr >= aLight.x && hr < aLight.y) ? 1.0 : 0.3;     // after bedtime: a dim lamp-and-street glow
    vA = night * lit * smoothstep(uNear0, uNear1, dist) * smoothstep(2.0, 8.0, townPx);
    size = clamp(1.6 * uPx / dist, 1.6, 5.0);
    vSoft = 0.0;
  } else {
    vA = night * (1.0 - smoothstep(10.0, 30.0, townPx));
    size = max(aLight.x * uPx / dist * 2.0, 1.5 + 3.5 * aLight.y);
    vSoft = 1.0;
  }
  if (vA < 0.003) size = 0.0;
  gl_PointSize = size;
  #include <logdepthbuf_vertex>
}`;
const LIGHT_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
varying float vA;
varying float vSoft;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float a = vSoft > 0.5 ? exp(-r2 * 3.0) * 0.85 : exp(-r2 * 2.2);
  gl_FragColor = vec4(uColor * a * vA, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * @param {object} o  THREE, scene, gen (the planet generator, gen.features = the planet pass), quality ('low' |
 *                    'medium' | 'high'), finestSpacing (metres between drawn ground points near the camera)
 */
export function createTowns({ THREE, scene, gen, quality = 'medium', finestSpacing = 0.5, worker = true }) {
  const Q = TOWN_LOD[quality] || TOWN_LOD.medium;
  const R = gen.R;
  const group = new THREE.Group(); group.name = 'towns';
  scene.add(group);
  const stats = { near: 0, mid: 0, lights: 0, building: null, planned: 0, ms: 0, buildMs: 0 };
  const debug = { force: null };                           // 'near' | 'mid' | null — the look harness pins a band
  const T = new Map();                                      // town id → state
  let pass = null;

  // ---------------- the House Kit (loaded once; the near towns and warm() need it)
  let hk = null;
  const hkReady = import('../../housekit/js/housekit.js').then(m => m.createHouseKit({ quality: quality === 'low' ? 'low' : 'medium' })).then(k => { hk = k; lookColours(k); return k; });

  // ---------------- colours: each atlas square's average × the kit's tint (linear), for the stand-ins
  const lookAvg = new Map();
  function lookColours(k) {
    try {
      const img = k.kit.texture.image, A = k.kit.A;
      const W = 512, H = Math.round(512 * (A.height || A.size) / (A.width || A.size));   // fine enough that the browser's (sRGB) shrinking does not darken contrasty squares
      const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
      const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, W, H);
      const px = cx.getImageData(0, 0, W, H).data;
      const LIN = new Float32Array(256).map((_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });   // sRGB → linear
      for (const [id, t] of Object.entries(A.tiles)) {
        const [u, v, w, h] = t.rect; let r = 0, g = 0, b = 0, n = 0;
        for (let y = Math.floor(v * H); y < Math.ceil((v + h) * H); y++) for (let x = Math.floor(u * W); x < Math.ceil((u + w) * W); x++) {
          const i = (y * W + x) * 4; r += LIN[px[i]]; g += LIN[px[i + 1]]; b += LIN[px[i + 2]]; n++;
        }
        if (n) lookAvg.set(id, [r / n, g / n, b / n]);
      }
    } catch (err) { console.warn('planetkit towns: atlas colours not read, using plain ones —', err?.message || err); }
  }
  const tintC = new THREE.Color();
  // a Kenney piece's painted area per cell (and per trim triangle), from its own triangles: worked out once per piece
  const pieceAreas = new Map();
  function areasOf(key) {
    if (pieceAreas.has(key)) return pieceAreas.get(key);
    const src = hk?.kit.pieces[key]; if (!src) return null;
    const P = src.pos, out = [];
    for (let i = 0; i < P.length / 9; i++) {
      const o = i * 9, ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2];
      out.push([src.trim?.[i] ? 'trim' : src.cell[i], Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2]);
    }
    const sum = new Map(); for (const [c, a] of out) sum.set(c, (sum.get(c) || 0) + a);
    pieceAreas.set(key, sum); return sum;
  }
  const _mc = new THREE.Color();
  /** The colour a house's walls / roof average to, from its look mix (falls back to one look × tint). */
  function mixColour(mix, look, tint, out) {
    if (!mix?.length || !hk) return colourOf(look, tint, out);
    let r = 0, g = 0, b = 0, W = 0;
    const add = (lk, tn, a) => { if (!(a > 0)) return; colourOf(lookTex(hk.kit.S, lk), tn, _mc); r += _mc.r * a; g += _mc.g * a; b += _mc.b * a; W += a; };
    for (const e of mix) {
      if (e.piece) {
        const A = areasOf(e.piece); if (!A) continue;
        for (const [cell, a] of A) { const L = (cell === 'trim' && e.cells.trim) || e.cells[cell] || e.cells['*'] || ['stone', '#ffffff']; add(L[0], L[1], a * e.n); }
      } else add(e.look, e.tint, e.a);
    }
    return W > 0 ? out.setRGB(r / W, g / W, b / W) : colourOf(look, tint, out);
  }
  function colourOf(look, tint, out) {
    const base = lookAvg.get(look) || FALLBACK_LOOK[look] || [0.6, 0.55, 0.5];
    tintC.set(tint || '#ffffff');
    return out.setRGB(base[0] * tintC.r, base[1] * tintC.g, base[2] * tintC.b);
  }

  // ---------------- the worker
  let W = null;
  const pending = new Map();                                // `${type}:${id}` → true
  function post(msg) { pending.set(msg.type + ':' + msg.town.id, true); W.postMessage(msg); }
  if (worker && typeof Worker !== 'undefined') {
    W = new Worker(new URL('./towns.js', import.meta.url), { type: 'module' });
    W.onmessage = e => onWorker(e.data);
    W.onerror = e => console.warn('planetkit towns: worker failed —', e.message || e);
  }
  const fitOf = p => ({ yaw: p.yaw, off: p.off, dropped: p.dropped });
  const plainTown = t => ({ id: t.id, dir: t.dir, preset: t.preset, seed: t.seed, radius: t.radius, base: t.base, pop: t.pop, river: t.river, coast: t.coast });

  function start() {
    pass = gen.features;
    if (!pass) return false;
    for (const town of pass.towns) {
      const F = makeFrame(gen, town.dir, { spacing: finestSpacing });
      const centre = F.toWorld(0, 0, 0);
      T.set(town.id, { town, F, centre, up: F.U, plan: null, ground: null, mid: null, near: null, build: null, nearAmt: 0, lightsDirty: false });
    }
    // plan every town in the worker, nearest the first camera position first (see update)
    return true;
  }
  let planOrder = null, planNext = 0;
  /** Hand the towns to the worker, nearest the camera first, a dozen a frame (each needs its roads and rivers found). */
  function queuePlans(cam) {
    planOrder ||= [...T.values()].sort((a, b) => dist2(a.centre, cam) - dist2(b.centre, cam));
    const t0 = performance.now();
    while (planNext < planOrder.length && performance.now() - t0 < 1) {
      const s = planOrder[planNext], i = planNext++;
      const { segs } = townSegments(gen, s.town, s.F, { reach: 0 });
      if (W) post({ type: 'plan', pri: 1000 + i, town: plainTown(s.town), segs, quality });
      else { s.plan = planTown(s.town, { segs, quality }).plan; s.lightsDirty = true; lightsDirty = true; }
      if (!W) break;                                        // (no worker: plan one town a frame on the page)
    }
  }
  const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  function onWorker(m) {
    if (m.type === 'ready') return;
    if (m.type === 'error') { console.warn('planetkit towns: planning failed for town', m.id, m.error); return; }
    const s = T.get(m.id); if (!s) return;
    if (m.type === 'plan') { pending.delete('plan:' + m.id); if (!s.plan) { s.plan = m.plan; s.lightsDirty = true; lightsDirty = true; } stats.planned++; }
    else if (m.type === 'ground') { pending.delete('ground:' + m.id); s.ground = m.plan; s.plan = m.plan; s.lightsDirty = true; lightsDirty = true; if (s.mid) { disposeMid(s); } }
    else if (m.type === 'parts') { if (s.build) s.build.queue.push(...m.items); }
    else if (m.type === 'built') { pending.delete('build:' + m.id); if (s.build) { s.build.done = true; if (!s.ground) { s.ground = m.plan; s.plan = m.plan; s.lightsDirty = true; lightsDirty = true; } } }
  }

  // ---------------- night lights: every town, one Points draw
  const lightU = { uSun: { value: new THREE.Vector3(1, 0, 0) }, uPx: { value: 600 }, uNear0: { value: 350 }, uNear1: { value: 900 }, uColor: { value: new THREE.Color(1.0, 0.62, 0.3).multiplyScalar(5) } };
  const lightMat = new THREE.ShaderMaterial({ name: 'town lights', uniforms: lightU, vertexShader: LIGHT_VS, fragmentShader: LIGHT_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const lights = new THREE.Points(new THREE.BufferGeometry(), lightMat);
  lights.name = 'town lights'; lights.frustumCulled = false; lights.matrixAutoUpdate = false; lights.renderOrder = 8;
  const _sz = new THREE.Vector2();
  lights.onBeforeRender = (renderer, sc, camera) => { renderer.getDrawingBufferSize(_sz); lightU.uPx.value = _sz.y / 2 / Math.tan((camera.fov || 55) * Math.PI / 360); };
  group.add(lights);
  let lightsDirty = false, lightsAt = -1;
  // each town's points are worked out once per plan (planet-centred, in doubles until the final Float32Array) and
  // kept; a rebuild only joins them, so plans arriving from the worker cost next to nothing on the page
  function townPoints(s) {
    const L = townLights(s.plan, { lightsMax: Q.lightsMax }), n = L.house.length;
    const pos = new Float64Array((n + 1) * 3), att = new Float32Array((n + 1) * 4);
    for (let i = 0; i < n; i++) {
      const P = s.F.toWorld(L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]);
      pos.set(P, i * 3); att.set([L.sched[i * 2], L.sched[i * 2 + 1], 0, s.town.radius], i * 4);
    }
    pos.set(s.F.toWorld(0, 4, 0), n * 3); att.set([s.town.radius * 0.55, Math.sqrt(s.town.pop / 900), 1, s.town.radius], n * 4);   // the town's glow
    return { pos, att, n: n + 1 };
  }
  function rebuildLights() {
    let n = 0;
    for (const s of T.values()) { if (!s.plan) continue; if (s.lightsDirty || !s.points) { s.points = townPoints(s); s.lightsDirty = false; } n += s.points.n; }
    const pos = new Float32Array(n * 3), att = new Float32Array(n * 4);
    let k = 0;
    for (const s of T.values()) { if (!s.points) continue; pos.set(s.points.pos, k * 3); att.set(s.points.att, k * 4); k += s.points.n; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aLight', new THREE.BufferAttribute(att, 4));
    lights.geometry.dispose(); lights.geometry = g;
    stats.lights = n; lightsDirty = false;
  }

  // ---------------- mid stand-ins: two instanced meshes per town (walls, roofs), one material per town (its fade)
  const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const unitRoof = (() => {                                     // a prism: ridge along x, 1 long, 1 across, 1 high
    const g = new THREE.BufferGeometry();
    const v = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 1, 0], [-0.5, 1, 0], [-0.5, 0, 0.5], [0.5, 0, 0.5]];
    const tri = [[0, 3, 2], [0, 2, 1], [4, 5, 2], [4, 2, 3], [0, 4, 3], [1, 2, 5], [0, 1, 5], [0, 5, 4]];
    const p = [];
    for (const t of tri) for (const i of t) p.push(...v[i]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    return g;
  })();
  // one material per town (its own fade); the same shader text and cache key, so all of them share ONE program
  const DITHER = 'if (uFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard;';
  function midMaterial() {
    const m = new THREE.MeshLambertMaterial({ name: 'town stand-ins' });
    const u = { value: 1 }; m.userData.uFade = u;
    m.onBeforeCompile = sh => {
      sh.uniforms.uFade = u;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uFade;')
        .replace('#include <clipping_planes_fragment>', DITHER + '\n#include <clipping_planes_fragment>');
    };
    m.customProgramCacheKey = () => 'planetkit-town-standin-v1';
    return m;
  }
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), UPV = new THREE.Vector3(0, 1, 0);
  function makeMid(s) {
    const imp = townImpostors(s.plan), mat = midMaterial();
    const g = new THREE.Group(); g.name = 'town stand-ins ' + s.town.id; g.matrixAutoUpdate = false;
    const walls = new THREE.InstancedMesh(unitBox, mat, imp.walls.length), roofs = new THREE.InstancedMesh(unitRoof, mat, imp.roofs.length);
    imp.walls.forEach((b, i) => {
      _m4.compose(_p.set(b.at[0], b.y0, b.at[1]), _q.setFromAxisAngle(UPV, b.yaw), _s.set(b.w * INSET, Math.max(0.1, b.y1 - b.y0 - 0.12), b.d * INSET));
      walls.setMatrixAt(i, _m4); const H = s.plan.houses[i]; walls.setColorAt(i, mixColour(H.wallMix, H.wallLook, H.wallTint, _c));
    });
    imp.roofs.forEach((b, i) => {
      _m4.compose(_p.set(b.at[0], b.y0 - 0.12, b.at[1]), _q.setFromAxisAngle(UPV, b.yaw), _s.set(b.len * INSET, b.rise * INSET, b.span * INSET));
      roofs.setMatrixAt(i, _m4); const H = s.plan.houses[i]; roofs.setColorAt(i, mixColour(H.roofMix, H.roofLook, H.roofTint, _c));
    });
    for (const m of [walls, roofs]) { m.computeBoundingSphere(); g.add(m); }
    group.add(g);
    s.mid = { group: g, mat, walls, roofs, fade: 0 };
  }
  function disposeMid(s) { if (!s.mid) return; group.remove(s.mid.group); s.mid.walls.dispose(); s.mid.roofs.dispose(); s.mid.mat.dispose(); s.mid = null; }

  // ---------------- near: the real House Kit town, put together a few ms a frame from the worker's pieces
  let building = null;                                      // the one town being put together
  function startBuild(s) {
    const job = { s, queue: [], done: false, sinks: new Map(), meshes: [], finishing: null, t0: performance.now(), ms: 0, max: 0, slices: 0, over4: 0 };
    s.build = job; building = job; stats.building = s.town.id;
    const { rivers } = townSegments(gen, s.town, s.F);
    if (W) post({ type: 'build', pri: 0, town: plainTown(s.town), fit: fitOf(s.plan), rivers, spacing: finestSpacing, quality });
  }
  const CHUNK = 32;                                         // metres per near-town mesh (smaller pieces: none takes long to finish)
  const PART_STEP = 24;                                     // a house's parts are added this many at a time
  // a chunk's geometry, one attribute per step (the kit's Sink.geometry, spread so no single step is long)
  const GEO_STEPS = [['position', 'pos', 3, false], ['normal', 'nrm', 3, false], ['uv', 'uv', 2, false], ['tile', 'tile', 4, true], ['color', 'col', 4, true], ['hkCut', 'cut', 4, false]];
  function stepBuild(budget) {
    const job = building; if (!job || !hk) return;
    const t0 = performance.now(), left = () => performance.now() - t0 < budget;
    const sinkAt = (x, z) => { const k = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`; let sk = job.sinks.get(k); if (!sk) { sk = hk.kit.sink(); job.sinks.set(k, sk); } return sk; };
    while (job.queue.length && left()) {
      const it = job.queue[0];
      it.k ??= 0;
      if (it.house) {
        const H = it.house, frame = { at: H.at, facing: H.facing, y0: H.floorY, cut: { tag: H.tag, w: H.w, d: H.d, seed: H.seed } }, sk = sinkAt(H.at[0], H.at[1]);
        while (it.k < it.parts.length && left()) { hk.kit.addParts(sk, it.parts.slice(it.k, it.k + PART_STEP), frame); it.k += PART_STEP; }
        if (it.k >= it.parts.length) job.queue.shift();
      } else {                                              // world parts one by one (roads, fences, props), so a slice can stop anywhere
        while (it.k < it.world.length && left()) { const p = it.world[it.k++]; hk.kit.addParts(sinkAt(p.p?.[0] ?? 0, p.p?.[2] ?? 0), [p]); }
        if (it.k >= it.world.length) job.queue.shift();
      }
    }
    if (job.done && !job.queue.length) {
      job.finishing ||= [...job.sinks.values()].filter(sk => sk.n).map(sk => ({ sk, g: new THREE.BufferGeometry(), step: 0 }));
      while (job.finishing.length && left()) {
        const f = job.finishing[0], v = f.sk.n * 3;
        if (f.step < GEO_STEPS.length) { const [name, key, size, norm] = GEO_STEPS[f.step++]; f.g.setAttribute(name, new THREE.BufferAttribute(f.sk[key].slice(0, v * size), size, norm)); continue; }
        f.g.computeBoundingSphere(); f.g.computeBoundingBox();
        const mesh = new THREE.Mesh(f.g, hk.material); mesh.name = 'town ' + job.s.town.id;
        job.meshes.push(mesh); job.finishing.shift();
      }
      if (!job.finishing.length) finishBuild(job);
    }
    const used = performance.now() - t0; job.ms += used; job.max = Math.max(job.max, used); job.slices++; if (used > 4) job.over4++;
  }
  function finishBuild(job) {
    const s = job.s, P = s.plan;
    const g = new THREE.Group(); g.name = 'town ' + s.town.id; g.matrixAutoUpdate = false;
    const inner = new THREE.Group(); inner.position.set(P.off[0], 0, P.off[1]); inner.rotation.y = P.yaw; inner.updateMatrix();
    for (const m of job.meshes) inner.add(m);
    g.add(inner); g.visible = false; group.add(g);
    s.near = { group: g, inner, meshes: job.meshes, ms: job.ms, maxSlice: job.max, slices: job.slices, over4: job.over4, wall: performance.now() - job.t0 };
    s.build = null; building = null; stats.building = null; stats.buildMs = Math.round(job.ms);
  }
  function disposeNear(s) {
    if (s.build) { if (W) W.postMessage({ type: 'cancel', id: s.town.id, what: 'build' }); pending.delete('build:' + s.town.id); if (building === s.build) { building = null; stats.building = null; } s.build = null; }
    if (!s.near) return;
    group.remove(s.near.group); for (const m of s.near.meshes) m.geometry.dispose(); s.near = null; s.nearAmt = 0;
  }

  // ---------------- per frame
  const frameM = (obj, s, cam) => { obj.matrix.fromArray(s.F.matrixElements(cam)); obj.matrixWorldNeedsUpdate = true; };
  let lastNow = null;
  function update(cam, sunDir, now = performance.now() / 1000) {
    const t0 = performance.now();
    if (!pass && !start()) return;
    if (!planOrder || planNext < planOrder.length) queuePlans(cam);
    const dt = lastNow == null ? 0 : Math.min(0.25, Math.max(0, now - lastNow)); lastNow = now;
    const sun = [sunDir.x, sunDir.y, sunDir.z];
    lightU.uSun.value.copy(sunDir);
    lights.matrix.makeTranslation(-cam[0], -cam[1], -cam[2]); lights.matrixWorldNeedsUpdate = true;
    if (lightsDirty && (now - lightsAt > 0.5 || lightsAt < 0)) { rebuildLights(); lightsAt = now; }
    let near = 0, mid = 0;
    for (const s of T.values()) {
      const d = Math.sqrt(dist2(s.centre, cam));
      if (!s.plan) continue;
      // ground: work out the plan on the drawn ground before the stand-ins show (and before the near town)
      if (d < Q.midFar + 5000 && !s.ground && !pending.has('ground:' + s.town.id) && !pending.has('build:' + s.town.id)) {
        const { rivers } = townSegments(gen, s.town, s.F);
        if (W) post({ type: 'ground', pri: 10 + d / 1000, town: plainTown(s.town), fit: fitOf(s.plan), rivers, spacing: finestSpacing, quality });
        else { s.ground = planTown(s.town, { groundAt: s.F.groundAt, quality, fit: { yaw: s.plan.yaw, off: s.plan.off, dropped: s.plan.dropped } }).plan; s.plan = s.ground; lightsDirty = true; }
      }
      // near
      const wantNear = debug.force === 'near' || (debug.force !== 'mid' && d < (s.near?.group.visible ? Q.near * 1.15 : Q.near));
      if (debug.force !== 'mid' && (d < Q.near + Q.ahead || debug.force === 'near') && !s.near && !s.build && !building && hk) startBuild(s);
      if (s.near) {
        if (wantNear) { s.near.group.visible = true; s.nearAmt = Math.min(1, s.nearAmt + dt / SWAP_S); if (debug.force) s.nearAmt = 1; }
        else { s.nearAmt = Math.max(0, s.nearAmt - dt / SWAP_S); if (debug.force) s.nearAmt = 0; if (s.nearAmt <= 0) s.near.group.visible = false; }
        if (s.near.group.visible) { frameM(s.near.group, s, cam); near++; hk.night(nightAmount(s.up, sun), sunHour(s.up, sun)); }
        if (d > Q.near + Q.ahead + 1500 && !debug.force) disposeNear(s);
      }
      // mid
      const inMid = debug.force === 'mid' || (debug.force !== 'near' && d < Q.midFar);
      if (inMid && s.ground) {
        if (!s.mid) makeMid(s);
        const distFade = debug.force ? 1 : 1 - smooth(Q.midFar - Q.midFade, Q.midFar, d);
        const f = Math.min(distFade, 1 - (s.near ? s.nearAmt : 0));
        s.mid.mat.userData.uFade.value = f;
        s.mid.group.visible = f > 0.002;
        if (s.mid.group.visible) { frameM(s.mid.group, s, cam); mid++; }
      } else if (s.mid && (d > Q.midFar + 3000 || debug.force === 'near')) disposeMid(s);
      else if (s.mid) s.mid.group.visible = false;
    }
    if (building) stepBuild(Q.budgetMs);
    stats.near = near; stats.mid = mid;
    stats.ms = Math.round((performance.now() - t0) * 100) / 100;
  }

  // ---------------- warm: every material the towns will show, compiled before anything is on screen
  async function warm(renderer, camera, sc = scene) {
    const k = await hkReady;
    const { warmShaders } = await import('../../shared/shader-warm.js');
    const tmp = new THREE.Group();
    const house = k.house({ at: [0, 0], cells: [2, 2], storeys: 1 }, { shadows: false });
    tmp.add(house.group);
    const mm = midMaterial();
    for (const geo of [unitBox, unitRoof]) { const im = new THREE.InstancedMesh(geo, mm, 1); im.setColorAt(0, new THREE.Color(1, 1, 1)); tmp.add(im); }   // with instance colours, as drawn
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute([0, R, 0], 3)); pg.setAttribute('aLight', new THREE.Float32BufferAttribute([18, 22, 0, 100], 4));
    const pts = new THREE.Points(pg, lightMat); pts.frustumCulled = false; tmp.add(pts);
    tmp.traverse(o => { o.frustumCulled = false; });
    tmp.position.set(0, 0, -50);
    sc.add(tmp); tmp.updateMatrixWorld(true);
    const res = await warmShaders(renderer, tmp, { camera, scene: sc, into: ['screen'], shadows: false });
    sc.remove(tmp); house.dispose(); pg.dispose(); mm.dispose();
    return res;
  }

  function nearestTown(cam) {
    if (!pass && !start()) return null;
    let best = null;
    for (const s of T.values()) { const d = Math.sqrt(dist2(s.centre, cam)); if (!best || d < best.d) best = { town: s.town, d }; }
    return best;
  }
  /** The plan every band of this town is drawn from (the grounded one once it is worked out; else worked out now). */
  function plan(town) {
    if (!pass && !start()) return null;
    const s = T.get(town.id ?? town); if (!s) return null;
    if (s.plan) return s.plan;
    const { segs } = townSegments(gen, s.town, s.F, { reach: 0 });
    s.plan = planTown(s.town, { segs, quality }).plan; lightsDirty = true;
    return s.plan;
  }
  function dispose() {
    for (const s of T.values()) { disposeNear(s); disposeMid(s); }
    lights.geometry.dispose(); lightMat.dispose(); unitBox.dispose(); unitRoof.dispose(); W?.terminate(); scene.remove(group);
  }

  debug.lookAvg = lookAvg;
  return { update, warm, stats, group, nearestTown, plan, debug, dispose, ready: hkReady, state: T, lod: Q };
}
