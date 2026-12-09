// Biome Kit — WATER SCENES (2026-12-08): the Water Kit's water dropped into a biome preview. Owner: "The biome kit and
// styles pages don't have the new water scenes. Where are those? I want to review them." Pure (no three.js, no DOM):
// a page or a test plans a scene here, and js/water-draw.js draws it.
//
//   WATER_SCENES                         [{ id, label, about }] — river, pond, lake, sea shore, rain puddles
//   planWaterScene(id, { biome, groundAt, seed, riverStyle })
//     → { id, kind (Water Kit kind), style (its style id: the biome's, Water Kit styleFor), styleLabel, groundAt (the land
//         with the water cut in), avoid(x, z) (keep the biome's trees and rocks off the water and its shore),
//         bodies (Water Kit body options), shore (the bank ribbon: path, closed, water side, the look of bank and bed),
//         bank (planRiverBank arguments: plants, reeds, stones, driftwood along the shore), views: { shore, over }
//         ([camera, look-at] each: standing on the shore / above the water), river (river scenes: the carved river) }
//
// The scenes sit in front of the pages' walk-in view (the camera stands near z = 82 looking toward z = 20; the ranger
// stands at (2, 34)), so every one is in the first picture. Same arguments → the same scene.
import { styleFor, waterStyle } from '../../waterkit/js/styles.js';
import { wobblyRing, polyDistance } from '../../waterkit/js/bodies.js';
import { riverStyle, riverStyleOf, carveRiver } from './rivers.js';

export const WATER_SCENES = Object.freeze([
  { id: 'river', label: 'River', about: 'A river winding across the place: its bank ground, plants and stones, shallows and white water round the rocks, flowing downstream.' },
  { id: 'pond', label: 'Pond', about: 'A small still pond in a hollow: reeds, lily pads and stones round its edge.' },
  { id: 'lake', label: 'Lake', about: 'A broad lake filling a basin, its shore planted the way the biome\'s rivers are; the far side reaches the edge of the place.' },
  { id: 'sea', label: 'Sea shore', about: 'The sea along one side: a sandy beach running down into it, the swell rolling in and breaking white on the shore, driftwood and shells.' },
  { id: 'puddles', label: 'Rain puddles', about: 'A dirt track across the place with dips that hold rainwater, a few centimetres deep. Best in rain: the rings show.' },
]);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const r2 = v => Math.round(v * 100) / 100;

/** The sea shore's look (the beach's own "river style" for the bank ribbon and the bank planner). */
export const SEA_SHORE = {
  id: 'sea_shore', label: 'Sea shore',
  bank: { texture: 'bank_sand', surface: 'sand', color: '#d6c59a', width: 7, wet: 2.2 },
  bed: { texture: 'bank_sand', color: '#c4b288' },
  water: { shallow: '#73ada3', deep: '#1b4a66', murk: 0.32, milk: 0, foam: 0.45, flow: 0, ripple: 0.5, scum: 0 },   // (planRiverBank reports it; the sea itself wears the biome's Water Kit style)
  shallows: { width: 3, depth: 0.5, riffles: 0 },
  decor: [
    { kind: 'driftwood', zone: 'edge', per: 3, size: [2, 4.2] },
    { kind: 'shells', zone: 'bank', per: 22, size: [0.6, 1.2] },
    { kind: 'sand_ripple', zone: 'bank', per: 10, size: [1.2, 2] },
    { kind: 'dry_grass', zone: 'bank', per: 16, size: [0.6, 1], tone: '#c9c08a', cluster: [2, 5], spread: 2 },
    { kind: 'stone', zone: 'shallows', per: 3, size: [0.4, 0.8], cluster: [1, 3], spread: 1.5 },
    { kind: 'pebble', zone: 'edge', per: 14, size: [0.12, 0.25], cluster: [3, 7], spread: 1.2 },
  ],
};
/** A dirt track's look (rain puddles sit in its dips). */
export const DIRT_TRACK = {
  id: 'dirt_track', label: 'Dirt track',
  bank: { texture: 'bank_mud', surface: 'mud', color: '#7d6a4c', width: 1.8, wet: 0.5 },
  bed: { texture: 'bank_gravel', color: '#8a7656' },
  water: { shallow: '#7a6c54', deep: '#4a4030', murk: 0.7, milk: 0, foam: 0, flow: 0, ripple: 0.1, scum: 0 },
  shallows: { width: 0.6, depth: 0.1, riffles: 0 },
  decor: [
    { kind: 'stone', zone: 'bank', per: 10, size: [0.3, 0.6], cluster: [1, 3], spread: 1.5 },
    { kind: 'pebble', zone: 'edge', per: 30, size: [0.12, 0.25], cluster: [3, 8], spread: 1.5 },
  ],
};

/** A ring's lowest ground (the most a still body can fill before it spills). */
const rimOf = (g, x, z, r) => { let m = Infinity; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; m = Math.min(m, g(x + Math.cos(a) * r, z + Math.sin(a) * r)); } return m; };
/** Distance from (x, z) to a polyline + the nearest point's index and t. */
function nearLine(pts, x, z) {
  let best = { d: Infinity, i: 0, t: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1);
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best.d) best = { d, i, t };
  }
  return best;
}
/** The side (+1 = left of the line's direction, -1 = right) a test point lies on. */
const sideOf = (pts, x, z) => { const n = nearLine(pts, x, z), [ax, az] = pts[n.i], [bx, bz] = pts[n.i + 1]; return Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax)) || 1; };

/** Plan one water scene in a biome. See the header. */
export function planWaterScene(id, { biome = 'temperate_deciduous', groundAt, seed = 1, riverStyle: rs = null } = {}) {
  if (!WATER_SCENES.some(s => s.id === id)) throw new Error(`biomekit: no water scene "${id}" (${WATER_SCENES.map(s => s.id).join(', ')})`);
  const g0 = groundAt;
  const out = { id, label: WATER_SCENES.find(s => s.id === id).label, biome };

  if (id === 'river') {
    // a meandering river across the place, in front of the walk-in view (flows from the higher end)
    const style = rs && rs !== 'auto' ? riverStyle(rs) : riverStyleOf(biome);
    const W = 9, path = []; for (let x = -125; x <= 125; x += 5) path.push([x, 52 + 9 * Math.sin(x * 0.028 + 0.6)]);
    if (g0(...path[0]) < g0(...path.at(-1))) path.reverse();
    const R = carveRiver(g0, path, { width: W, bank: style.bank.width ?? 3, depth: 1.1 });
    const zc = x => 52 + 9 * Math.sin(x * 0.028 + 0.6), g = R.groundAt, bank = (x, z) => g(x, z + 7);
    return Object.assign(out, {
      kind: 'river', style: style.id, styleLabel: style.label, riverStyle: style, groundAt: g,
      avoid: (x, z) => { if (Math.abs(z - 52) > 30) return false; const n = R.near(x, z); return n.d < n.half + 1.2; },
      river: { path, width: W, near: R.near, carve: R },
      views: {
        // above the water a little off its middle, looking down and along it (the old "River" view)
        over: [[-22, bank(-22, zc(-22)) + 3.2, zc(-22) + 2.5], [8, bank(8, zc(8)) - 1.2, zc(8) - 0.5]],
        // on the near bank (the walk-in side), eye height, looking across and a little upstream
        shore: [[12, g(12, zc(12) + W / 2 + 4.5) + 1.7, zc(12) + W / 2 + 4.5], [-6, R.near(-6, zc(-6)).surf + 0.4, zc(-6) - W / 2 - 1]],
      },
    });
  }

  if (id === 'pond' || id === 'lake') {
    const kind = id, C = id === 'pond' ? { x: -6, z: 54, r: 9, depth: 1.5, slope: 0.32 } : { x: 0, z: 70, r: 26, depth: 4.5, slope: 0.22 };
    const look = styleFor(kind, biome), bankStyle = riverStyleOf(biome);
    const level = rimOf(g0, C.x, C.z, C.r * 1.3) - 0.35;
    const poly = wobblyRing({ x: C.x, z: C.z, r: C.r, wobble: id === 'pond' ? 0.16 : 0.12, seed: seed * 3 + (id === 'pond' ? 5 : 3), points: 64 });
    // the basin: under the level inside the shore (deepening toward the middle), a low lip round it, the land beyond
    const groundCut = (x, z) => {
      const g = g0(x, z), sd = polyDistance(poly, x, z);          // > 0 inside
      if (sd >= 0) return Math.min(g, Math.max(level - C.depth, level - 0.05 - sd * C.slope));
      const out = -sd, lip = level + 0.12 + out * 0.08;
      return out < 10 ? lerp(Math.max(Math.min(g, level + 0.15 + out * 0.35), lip), g, smooth(4, 10, out)) : g;
    };
    const bankW = bankStyle.bank.width ?? 3;
    // the bank planner reads the shore as one bank of a "river" running round the water half a width inside it
    const half = Math.min(4, C.r * 0.35), inner = wobblyRing({ x: C.x, z: C.z, r: C.r - half, wobble: id === 'pond' ? 0.16 : 0.12, seed: seed * 3 + (id === 'pond' ? 5 : 3), points: 64 });
    const innerPath = [...inner, inner[0]], outSide = -sideOf(innerPath, C.x, C.z);   // the side away from the middle
    const ang = id === 'pond' ? 0.55 : Math.PI + 0.35, ca = Math.cos(ang), sa = Math.sin(ang);   // (the lake: from the ranger's side)
    const shoreAt = k => [C.x + sa * (C.r + k), C.z + ca * (C.r + k)];                   // a spot on the walk-in side of the shore
    const [sx, sz] = shoreAt(id === 'pond' ? 4 : 5);
    return Object.assign(out, {
      kind, style: look.id, styleLabel: look.label, groundAt: groundCut, level: r2(level), shape: C,
      avoid: (x, z) => polyDistance(poly, x, z) > -(bankW * 0.6 + 1.5),
      bodies: [{ id, kind, style: look.id, level, shape: poly, margin: id === 'pond' ? 2 : 3 }],
      shore: { path: [...poly, poly[0]], closed: true, waterSide: sideOf([...poly, poly[0]], C.x, C.z), inner: C.r, outer: bankW + 1.2, look: bankStyle },
      bank: { style: bankStyle, path: innerPath, width: half * 2, sides: [outSide], waterAt: () => level },
      views: {
        shore: [[sx, groundCut(sx, sz) + 1.7, sz], [C.x - sa * C.r * 0.5, level + 0.3, C.z - ca * C.r * 0.5]],
        over: [[C.x + sa * C.r * 0.75 + ca * C.r * 0.3, level + C.r * 0.42 + 2.5, C.z + ca * C.r * 0.75 - sa * C.r * 0.3], [C.x - sa * C.r * 0.2, level, C.z - ca * C.r * 0.2]],
      },
    });
  }

  if (id === 'sea') {
    // the sea beyond a wavy coast line (z grows seaward), a beach running down into it
    const coast = x => 60 + 6 * Math.sin(x * 0.03 + 0.4) + 3 * Math.sin(x * 0.071 + 1.7), BEACH = 16, BLEND = 14;
    let lo = Infinity; for (let x = -120; x <= 120; x += 4) lo = Math.min(lo, g0(x, coast(x) - BEACH));
    const level = lo - 1.4, look = styleFor('sea', biome);
    const beachTop = level + BEACH * 0.075;
    const groundCut = (x, z) => {
      const g = g0(x, z), d = z - coast(x);                          // > 0 seaward
      if (d >= 0) return Math.min(g, Math.max(level - 9, level - 0.12 - d * 0.085 - Math.max(0, d - 30) * 0.08));
      if (d >= -BEACH) return level - 0.12 + (-d) * 0.075 + 0.04 * Math.sin(x * 0.6) * smooth(0, 4, -d);
      return lerp(beachTop, g, smooth(BEACH, BEACH + BLEND, -d));
    };
    const coastPath = []; for (let x = -130; x <= 130; x += 4) coastPath.push([x, coast(x)]);
    const half = 3, innerPath = coastPath.map(([x, z]) => [x, z + half]);
    const landSide = -sideOf(innerPath, 0, coast(0) + 30);
    return Object.assign(out, {
      kind: 'sea', style: look.id, styleLabel: look.label, groundAt: groundCut, level: r2(level), coast,
      avoid: (x, z) => z > coast(x) - BEACH - 1,
      bodies: [{ id: 'sea', kind: 'sea', style: look.id, level, bounds: [-170, 40, 170, 330], dir: -Math.PI / 2 + 0.2 }],
      shore: { path: coastPath, closed: false, waterSide: sideOf(coastPath, 0, coast(0) + 20), inner: 42, outer: BEACH + 2, look: SEA_SHORE },
      bank: { style: SEA_SHORE, path: innerPath, width: half * 2, sides: [landSide], waterAt: () => level },
      views: {
        shore: [[-6, groundCut(-6, coast(-6) - 11) + 1.7, coast(-6) - 11], [22, level + 0.6, coast(22) + 34]],
        over: [[-34, level + 7.5, coast(-34) + 13], [18, level + 0.4, coast(18) + 2]],
      },
    });
  }

  // puddles: a dirt track across the place in front of the walk-in view, dips along it that hold rainwater
  const look = styleFor('puddle', biome), HALF = 1.7;
  const path = []; for (let x = -90; x <= 90; x += 3) path.push([x, 46 + 3.5 * Math.sin(x * 0.04 + 1.1)]);
  const tz = x => 46 + 3.5 * Math.sin(x * 0.04 + 1.1);
  const DIPS = [[-26, 0.4, 1.1], [-19, -0.5, 0.7], [-12, 0.2, 1.4], [-5, -0.3, 0.8], [1, 0.5, 1.2], [7, -0.2, 0.6], [13, 0.3, 1.0], [20, -0.4, 0.9], [27, 0.1, 1.3]]
    .map(([x, off, r]) => [x, tz(x) + off, r]);
  const groundCut = (x, z) => {
    const g = g0(x, z), n = nearLine(path, x, z);
    if (n.d > HALF + 4.5) return g;
    const [ax, az] = path[n.i], [bx, bz] = path[n.i + 1], cx = ax + (bx - ax) * n.t, cz = az + (bz - az) * n.t;
    let h = lerp(g0(cx, cz) - 0.04, g, smooth(HALF + 0.4, HALF + 4.5, n.d));    // the track is level across (eased out wide: the biome's 1.6-2.4 m ground grid follows it)
    for (const [px, pz, r] of DIPS) { const d = Math.hypot(x - px, z - pz); const R = Math.max(3, r * 2.6); if (d < R) h -= 0.17 * (0.5 + 0.5 * Math.cos(Math.PI * d / R)); }   // broad, soft dips (the ground grid follows them)
    return h;
  };
  return Object.assign(out, {
    kind: 'puddle', style: look.id, styleLabel: look.label, groundAt: groundCut,
    avoid: (x, z) => Math.abs(z - tz(x)) < HALF + 1.4,
    bodies: DIPS.map(([x, z, r], i) => ({ id: 'puddle' + i, kind: 'puddle', style: look.id, x, z, r: r * 1.1, depth: 0.1, seed: seed * 17 + i })),
    shore: { path, closed: false, track: HALF, inner: 0, outer: DIRT_TRACK.bank.width + 0.6, look: DIRT_TRACK },
    bank: { style: DIRT_TRACK, path, width: HALF * 2, sides: [-1, 1], waterAt: null },
    views: {
      shore: [[-36, groundCut(-36, tz(-36)) + 1.5, tz(-36) + 0.6], [4, groundCut(4, tz(4)) + 0.1, tz(4)]],
      over: [[-4, groundCut(-4, tz(-4)) + 6.5, tz(-4) + 7.5], [3, groundCut(3, tz(3)), tz(3) - 1]],
    },
  });
}

/** The Water Kit look (shader style) that suits a Biome Styles look; the ones it cannot match exactly fall back here. */
export const WATER_LOOK_FOR_STYLE = Object.freeze({
  plain: 'realistic', cel: 'cartoon', ink: 'cartoon', watercolour: 'realistic', lowpoly: 'cartoon',
  pixel: 'pixel', ps1: 'realistic', storybook: 'cartoon', moonlit: 'realistic',
});
export { waterStyle };
