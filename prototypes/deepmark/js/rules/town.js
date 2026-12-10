// Deepmark — the starting town, Millbridge (round D2, owner 2026-12-06: "I would like to start outdoors in a town before
// diving into the dungeon"). Pure: no DOM, no three.js. The ONE reader of data/town.json. Turns the town's data + a
// world seed into everything the browser draws and the walk grid needs, the same every visit for the same seed:
//   * a House Kit description (the kit's street planner lays the houses along the streets from the seed; the inn, the
//     smithy, the chapel and the water mill; the market square with its well and stalls; the stone bridge; the cellar
//     door and the waystone — both House Kit pieces) and its pure layout (describeLayout: every house and collider)
//   * the stream (a wiggling line, its bed carved into the ground, its water surface for the Water Kit)
//   * the wood round the town from the Biome Kit (planBiome: trees, shrubs, rocks, flowers, their colliders), kept off
//     the streets, the houses, the stream, the square and the named people's spots
//   * the named people (reeve, smith, healer), where you arrive (new hero / after dying / back from a cellar), the cellar
//
//   const P = planTown(TOWN, worldSeed, STYLES)     TOWN = data/town.json, STYLES = housekit/data/styles.json
//   P.desc  P.layout  P.groundAt(x, z)  P.stream  P.biome  P.people  P.arrive  P.cellar  P.waystone  P.bounds
//   P.stash (round D3: the strongbox on the inn's side of the street)  P.road (the way out to the Mill Fields)
//   Round D9: any town of town.json by id (Stonecross, act 2): no cellar is fine (P.cellar null); P.west = a road back west
import { describeLayout } from '../../../../housekit/js/layout.js';
import { planBiome } from '../../../../biomekit/js/plan.js';

const r2 = v => Math.round(v * 100) / 100;
const segDist = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2)); return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); };
export const lineDist = (pts, x, z) => { let d = Infinity; for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(x, z, pts[i - 1], pts[i])); return d; };
/** Inside an oriented layout box ({ at, w, d, yaw }) grown by `g` metres. */
export function inBox(b, x, z, g = 0) {
  const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), dx = x - b.at[0], dz = z - b.at[1];
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) <= b.w / 2 + g && Math.abs(lz) <= b.d / 2 + g;
}

/** The stream's centre line: north to south, a gentle wiggle from the seed. */
export function streamLine(S, seed) {
  const pts = [], ph = (seed % 97) * 0.37;
  for (let z = S.z0; z <= S.z1 + 1e-6; z += S.every / 2) {
    // straight where the bridge crosses (z near 0), wiggling away from it
    const k = Math.min(1, Math.abs(z) / 16);
    pts.push([r2(S.x + Math.sin(z / S.every + ph) * S.wiggle * k), r2(z)]);
  }
  return pts;
}

export function planTown(TOWN, seed, STYLES, { id = 'millbridge' } = {}) {
  const T = TOWN[id];
  seed = (seed >>> 0) || 1;
  const stream = { ...T.stream, pts: streamLine(T.stream, seed) };
  const half = stream.width / 2;
  // the ground: flat town, the stream's bed carved below (banks slope over 2.5 m past the water's edge)
  const groundAt = (x, z) => {
    if (Math.abs(x - stream.x) > half + stream.wiggle + 4) return 0;
    const d = lineDist(stream.pts, x, z);
    if (d >= half + 2.5) return 0;
    if (d <= half - 1) return -stream.depth;
    const t = (half + 2.5 - d) / 3.5;                     // 0 at the top of the bank, 1 at the bed
    return -stream.depth * (t * t * (3 - 2 * t));
  };
  const L0 = T.landmarks;
  // the hero's stash (round D3): a strongbox at the high street's edge by the inn (data stash)
  const stash = T.stash ? { ...T.stash, at: [...T.stash.at], facing: T.stash.facing || 0 } : null;
  const desc = {
    seed, culture: T.culture,
    streets: T.streets.map((s, i) => ({ from: s.from, to: s.to, width: s.width, sides: s.sides, seed: seed + 11 * (i + 1) })),
    markets: [{ ...T.market, stalls: T.market.stalls, shops: [], seed: seed + 3 }],
    houses: L0.map(h => ({ id: h.id, kind: h.kind, at: h.at, facing: h.facing, ...(h.cells ? { cells: h.cells } : {}), ...(h.storeys ? { storeys: h.storeys } : {}), ...(h.door != null ? { door: h.door } : {}), ...(h.wheelSide ? { wheelSide: h.wheelSide } : {}), seed: seed + 101 })),
    drives: (T.drives || []).map(d => ({ pts: d.pts, width: d.width, surface: d.surface })),
    bridges: [{ ...T.bridge, base: -stream.depth }],
    props: [
      ...T.props.map(p => ({ ...p })),
      ...(T.cellar ? [{ kind: 'cellar-door', at: T.cellar.at, facing: T.cellar.facing }] : []),   // (round D9: Stonecross has no cellar)
      { kind: 'waystone', at: T.waystone.at, facing: 0 },
      ...(stash ? [{ kind: 'strongbox', at: stash.at, facing: stash.facing }] : []),
    ],
  };
  const layout = describeLayout(desc, STYLES);
  const deck = layout.bridges[0];
  const roads = (layout.roads?.streets || []).map(s => ({ pts: (s.pts || [s.from, s.to]).map(p => (Array.isArray(p) ? p : [p.x, p.z])), w: s.width || 5 }));
  for (const s of T.streets) roads.push({ pts: [s.from, s.to], w: s.width });
  for (const d of T.drives || []) roads.push({ pts: d.pts, w: d.width });
  const keep = T.keepClear;
  const C = T.trees;
  const sq = T.market;
  const onSquare = (x, z, g) => Math.abs(x - sq.at[0]) <= sq.size[0] / 2 + g && Math.abs(z - sq.at[1]) <= sq.size[1] / 2 + g;
  /** Where nothing grows: houses (and their eaves), streets, the stream and its banks, the square, people's spots. */
  const avoid = (x, z) => {
    if (lineDist(stream.pts, x, z) < half + C.clearStream) return true;
    if (onSquare(x, z, 2)) return true;
    for (const r of roads) if (lineDist(r.pts, x, z) < r.w / 2 + C.clearRoad) return true;
    for (const k of keep) if (Math.hypot(x - k.at[0], z - k.at[1]) < k.r + 1.5) return true;
    for (const b of layout.boxes) if (inBox(b, x, z, /^house/.test(b.kind) ? C.clearHouse : 1.2)) return true;
    return false;
  };
  const [bx0, bz0, bx1, bz1] = T.bounds;
  const size = Math.max(bx1 - bx0, bz1 - bz0);
  const biome = planBiome(T.biome, { size, seed: seed * 7 + 5, center: [(bx0 + bx1) / 2, (bz0 + bz1) / 2], groundAt, avoid, density: C.density });
  /** Under the water (the Water Kit shows water wherever the bed is below its surface) or wading-deep at its edge. */
  const wet = (x, z) => groundAt(x, z) < stream.surface + 0.2;
  /** Where no grass or flowers grow: the streets, the square, the stream, under the houses and the cellar's stones. */
  const bare = (x, z) => {
    if (wet(x, z)) return true;
    if (onSquare(x, z, 0.6)) return true;
    for (const r of roads) if (lineDist(r.pts, x, z) < r.w / 2 + 0.2) return true;
    for (const b of layout.boxes) if (/^(house|cellar|waystone|well|bridge)/.test(b.kind || '') && inBox(b, x, z, 0.3)) return true;
    return false;
  };
  // the big trees stand out of the walked town (crowns 10-15× a person: lessons, the see-through circle opens them)
  const people = T.people.map(p => ({ ...p, x: p.at[0], z: p.at[1] }));
  return {
    id, name: T.name, seed, desc, layout, groundAt, stream, deck, biome, people, roads, bare, wet,
    bounds: T.bounds, walkBounds: T.walkBounds, arrive: T.arrive, cellar: T.cellar ? { ...T.cellar } : null, waystone: { ...T.waystone },
    landmarks: L0, townsfolk: T.townsfolk, avoid, stash, road: T.road ? { ...T.road } : null, west: T.west ? { ...T.west } : null,
  };
}

/** A JSON-safe fingerprint of a plan (tests: same seed → same town, another seed → another). */
export function townPrint(P) {
  return JSON.stringify({
    houses: P.layout.houses.map(h => [h.house.kind || 'house', h.house.at, r2(h.house.facing), h.house.cells, h.house.storeys, h.look?.style ?? null]),
    stream: P.stream.pts,
    trees: P.biome.trees.map(t => [t.id, r2(t.x), r2(t.z), r2(t.h)]),
    rocks: P.biome.rocks.length, props: P.biome.props.length,
  });
}
