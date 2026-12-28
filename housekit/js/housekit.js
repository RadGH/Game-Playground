// House Kit — the public entry point for any game. One call loads the kit (styles, the painted atlas, the Kenney wall
// pieces); build() turns a plain JSON description (a village street, a few houses, props, fences, bridges + a seed)
// into a three.js group, its collision boxes and its numbers. Same description + seed = the same place, every time.
//
//   import { createHouseKit } from '<path>/housekit/js/housekit.js';
//   const hk = await createHouseKit({ quality: 'medium' });            // 'low' (phones: half the decorations, 1024 atlas) | 'medium' | 'high'
//   const town = hk.build({ seed: 7, culture: 'fishing-hamlet', streets: [{ from: [-30, 0], to: [30, 0] }] }, { groundAt });
//   scene.add(town.group);      town.boxes → colliders      town.stats → { houses, parts, triangles, drawCalls }
//
// The pure half (no three.js — for a server, a test or a bot) is js/layout.js describeLayout(): the same houses, parts
// and boxes. README "Use it in another game" has the full list of fields.
import * as THREE from 'three';
import { loadHouseKit, setCutaway, setNight, setLit, setSite } from './build.js';
export { setCutaway, setNight, setLit, setSite, lightsSchedule, windowsLit, HK_SITES } from './build.js';
import { siteState, siteBoxes, STAGES } from './frontier.js';
import { houseBoxes } from './layout.js';
export { siteState, siteBoxes, siteParts, partShown, STAGES, prefabBoxes, prefabTop, describePrefab, FRONTIER_PIECES } from './frontier.js';
import { describeLayout } from './layout.js';
import { propKinds } from './describe.js';
import { describeArena } from './arena.js';
import { describeWalls, describeGridFort, describeGridFortMixed, CASTLE } from './castle.js';
import { describeGridRoads } from './layout.js';
import { planTown } from './town.js';
import { townDecor } from './decor.js';
import { roadIssues } from './roads.js';
import { industryList } from './trades.js';

export { describeArena } from './arena.js';
export { describeCastle, describeWalls, CASTLE, castleStyles, describeGridFort, describeGridFortMixed, gridGateLeaf } from './castle.js';
export { describeGridRoads } from './layout.js';

export { describeLayout } from './layout.js';
export { connectRoads, roadIssues, roadParts, roadKeepOut, endKind } from './roads.js';
export { planTown } from './town.js';
export { townDecor } from './decor.js';
export { roofClashes, houseReach, reachBox } from './envelope.js';
export { planSettlement, checkSettlement, settlementList, isOpen } from './settlement.js';
import { planSettlement } from './settlement.js';

/**
 * @param {object} opts  quality ('low' | 'medium' | 'high'), styles / atlas (your own copies of data/*.json, optional)
 * @returns {Promise<HouseKit>}
 */
export async function createHouseKit({ quality = 'medium', styles = null, atlas = null } = {}) {
  const kit = await loadHouseKit({ quality, styles, atlas });
  const S = kit.S;
  let PRESETS = null;                                            // data/settlements.json, fetched on the first settlement()
  let nextTag = 0;                                               // cut tags are unique across every build() of this kit (one material, one cutaway uniform)

  /**
   * Build a description. opts: groundAt(x, z) → height (default flat 0), chunk = metres per mesh (0 = one mesh; a big
   * town in 48 m chunks lets the camera skip what it cannot see), shadows (default true).
   */
  function build(desc = {}, { groundAt = null, chunk = 0, shadows = true, decor = false } = {}) {
    const L = describeLayout(desc, S, { groundAt, quality: desc.quality || quality });
    // walls: [...] round the whole place, castles: [...] lone keeps (js/castle.js, README 'Walls, keeps and castles')
    const W = desc.walls?.length || desc.castles?.length ? describeWalls(desc, L, S, { groundAt, quality: desc.quality || quality }) : [];
    for (const w of W) { L.houses.push(...w.houses); L.world.push(...w.parts); L.boxes.push(...w.boxes); }
    // grid: walls, gates, towers and roads laid cell by cell (builders and strategy games — README "Walls and roads on a grid")
    let GF = null;
    if (desc.grid) {
      const G = desc.grid;
      if (G.walls?.length || G.gates?.length || G.towers?.length) { GF = describeGridFortMixed(G, CASTLE, S, { groundAt }); L.world.push(...GF.parts); L.boxes.push(...GF.boxes); }
      if (G.roads?.length) L.world.push(...describeGridRoads({ cells: G.roads, cell: G.cell, origin: G.origin, surface: G.surface }, groundAt));
    }
    const group = new THREE.Group(); group.name = 'housekit';
    const sinks = new Map();
    const sinkAt = (x, z) => {
      const k = chunk > 0 ? `${Math.floor(x / chunk)},${Math.floor(z / chunk)}` : 'all';
      if (!sinks.has(k)) sinks.set(k, kit.sink());
      return sinks.get(k);
    };
    let parts = 0;
    // every building gets a cut tag (1, 2, …: the cutaway opens one by its tag) and a lights seed (0..1, from the
    // description's seed and the house id: its own lights-on schedule at night)
    const tagOf = new Map(), base = desc.tagBase ?? nextTag;
    nextTag = Math.max(nextTag, base + L.houses.length);
    L.houses.forEach((h, i) => {
      const tag = base + i + 1, seed = lightSeed(desc.seed ?? 1, h.house.id ?? i);
      tagOf.set(h, { tag, seed });
      kit.addParts(sinkAt(h.house.at[0], h.house.at[1]), h.parts, { at: h.house.at, facing: h.house.facing, y0: h.house.floorY, cut: { tag, w: h.house.w, d: h.house.d, seed } });
      parts += h.parts.length;
    });
    for (const p of L.world) { kit.addParts(sinkAt(p.p?.[0] ?? 0, p.p?.[2] ?? 0), [p]); parts++; }
    let triangles = 0;
    for (const [k, sink] of sinks) {
      if (!sink.n) continue;
      const mesh = new THREE.Mesh(sink.geometry(), kit.material);
      mesh.name = 'housekit ' + k; mesh.castShadow = mesh.receiveShadow = shadows;
      group.add(mesh); triangles += sink.n;
    }
    const smoke = L.houses.flatMap(h => h.smoke);
    // building sites (H9): each starts at stage 0 (nothing drawn); setStage(id, n) draws it at stage n (0 lot … 5 done)
    const siteHouses = new Map(L.houses.filter(h => h.house.site).map(h => [h.house.id, { house: h.house, tag: tagOf.get(h).tag }]));
    for (const { house, tag } of siteHouses.values()) setSite(kit.material, tag, siteState(house, 0, S));
    /** draw building site `id` at stage n (0..5); → the colliders of what that stage draws */
    const setStage = (id, n) => { const e = siteHouses.get(id); if (!e) throw new Error('housekit: no building site ' + id); const st = siteState(e.house, n, S); setSite(kit.material, e.tag, st.stage >= 5 ? null : st); e.stage = st.stage; return siteBoxes(e.house, st.stage, S, houseBoxes); };
    // the road network (js/roads.js) and, when asked, the places left for trees, bushes and rocks (js/decor.js)
    const roads = { streets: L.roads.streets.map(st => ({ id: st.id, tier: st.tier, width: st.width, pts: st.pts, ...(st.connector ? { connector: true } : {}), ...(st.runOn ? { runOn: st.runOn } : {}), ...(st.deadEnd ? { deadEnd: st.deadEnd } : {}) })), joins: L.roads.joins, bounds: L.roads.bounds, issues: roadIssues(L) };
    const slots = decor ? townDecor(L, S, { seed: desc.seed ?? 1, walls: W, bounds: L.roads.bounds }) : null;
    return {
      group, boxes: L.boxes, bridges: L.bridges, smoke, markets: L.markets, roads, ...(slots ? { decor: slots } : {}), workyards: L.workyards || [],
      walls: W.map(w => ({ style: w.style, stone: w.stone, gates: w.gates, walkTop: w.walkTop, towers: w.towers, stairs: w.stairs, footprint: w.footprint, keep: w.keep, rings: w.rings, stats: w.stats })),
      grid: GF ? { gates: GF.gates, runs: GF.runs, posts: GF.posts, towers: GF.towers } : null,
      houses: L.houses.map(h => ({ id: h.house.id, at: h.house.at, facing: h.house.facing, cells: h.house.cells, storeys: h.house.storeys, style: h.look.style, roof: h.look.roof, door: h.house.door.at, shop: h.look.trade, kind: h.house.kind || null,
        // cutaway + doors (2026-12-01): the tag setCutaway / setLit take, the footprint, floor height, the door and the way it looks
        cutTag: tagOf.get(h).tag, lights: tagOf.get(h).seed, w: h.house.w, d: h.house.d, floorY: h.house.floorY, doorFacing: h.house.facing })),
      sites: [...siteHouses.entries()].map(([id, e]) => ({ id, tag: e.tag, stage: () => e.stage ?? 0 })), setStage,
      /** open the building with this cut tag (0 = none) / night windows (night 0..1, hour) / keep one house lit */
      cutaway: (tag, o) => setCutaway(kit.material, tag, o), night: (n, hour) => setNight(kit.material, n, hour), lit: tag => setLit(kit.material, tag),
      stats: { houses: L.houses.length, parts, triangles, drawCalls: group.children.length, boxes: L.boxes.length },
      dispose() { for (const m of group.children) m.geometry.dispose(); group.clear(); for (const e of siteHouses.values()) setSite(kit.material, e.tag, null); },
    };
  }

  return {
    kit, styles: S, material: kit.material, quality,
    /** building sites (H9): the shader table, a stage's state and colliders (js/frontier.js; a game that draws its own chunks — Realm Kit — uses these) */
    setSite, siteState, siteBoxes, houseBoxes,
    cutaway: (tag, o) => setCutaway(kit.material, tag, o), night: (n, hour) => setNight(kit.material, n, hour), lit: tag => setLit(kit.material, tag),
    build,
    /** one house: { at, facing, cells, storeys, style, culture, seed, … } (see layout.js houseRecord) */
    house: (spec, opts) => build({ houses: [spec] }, opts),
    /** one street: { from, to, width, sides, culture, seed, yards, props, lamps } */
    street: (spec, opts) => build({ seed: spec.seed, culture: spec.culture, streets: [spec] }, opts),
    /** a whole town (js/town.js planTown): { size (x the Market demo's area), density, seed, culture, centre, yaw, market, walls } → build() + { town: { bounds, core, info } } */
    town(spec = {}, opts = {}) { const T = planTown(spec, S); const res = build({ ...T.desc, quality: spec.quality, ...(spec.walls ? { walls: spec.walls } : {}) }, opts); return { ...res, town: { bounds: T.bounds, core: T.core, info: T.info, desc: T.desc } }; },
    /** one bridge: { a, b, y, kind: 'wood' | 'stone', width, arch, base, spans, rails } */
    bridge: (spec, opts) => build({ bridges: [spec] }, opts),
    /** one market square: { at, size, yaw, surface, centre, shops, culture, seed } (see layout.js planMarket) */
    market: (spec, opts) => build({ seed: spec.seed, culture: spec.culture, markets: [spec] }, opts),
    /** one workyard (js/trades.js, styles.json industry): { kind, at, facing, seed, culture } — a trade's or farm's building + yard pieces */
    workyard: (spec, opts) => build({ seed: spec.seed, culture: spec.culture, workyards: [spec] }, opts),
    /** walls / a keep (js/castle.js, data/castle.json): { style, seed, keep, wall, enclose, roads } — wall: true = a town wall round enclose, else a lone keep + bailey */
    castle: (spec, opts) => build({ seed: spec.seed, [spec.wall ? 'walls' : 'castles']: [spec] }, opts),
    /** a settlement preset (js/settlement.js, data/settlements.json): id ('farming-village' | 'farmstead' | 'market-town' |
     *  'frontier-outpost' | your own preset object), { seed, groundAt, chunk, shadows } → build() + { settlement: { lots,
     *  anchors, patrols, vehicles } } — culture: a styles.json culture in place of the preset's (C5, 2026-12-28); the typed, named spots a game schedules its people on. Async (loads the presets once). */
    async settlement(id, { seed = 1, presets = null, tier = null, sites = false, culture = null, ...opts } = {}) {
      PRESETS = presets || PRESETS || await fetch(new URL('../data/settlements.json', import.meta.url)).then(r => r.json());
      const P = planSettlement(id, S, PRESETS, { seed, groundAt: opts.groundAt || null, quality, tier, sites, culture });
      const res = build(opts.tagBase != null ? { ...P.desc, tagBase: opts.tagBase } : P.desc, opts);
      return { ...res, settlement: { id: P.id, label: P.label, bounds: P.bounds, lots: P.lots, anchors: P.anchors, patrols: P.patrols, vehicles: P.vehicles, desc: P.desc, tier: P.tier, tiers: P.tiers, sites: P.sites } };
    },
    /** a round fighting arena (js/arena.js, data/arena.json): { at, facing, y, radius, height } → { group, boxes, gate, radius, stats } */
    arena(spec = {}, { shadows = true } = {}) {
      const A = describeArena(spec);
      const sink = kit.sink();
      kit.addParts(sink, A.parts, A.frame);
      const mesh = new THREE.Mesh(sink.geometry(), kit.material);
      mesh.name = 'housekit arena'; mesh.castShadow = mesh.receiveShadow = shadows;
      const group = new THREE.Group(); group.name = 'housekit arena'; group.add(mesh);
      return { group, boxes: A.boxes, gate: A.gate, radius: A.radius, stats: { parts: A.parts.length, triangles: sink.n, drawCalls: 1, boxes: A.boxes.length }, dispose() { mesh.geometry.dispose(); group.clear(); } };
    },
    /** the names a description may use */
    names: () => ({
      cultures: Object.keys(S.cultures).filter(k => !k.startsWith('_')),
      styles: Object.keys(S.styles),
      roofs: Object.keys(S.roofs).filter(k => !k.startsWith('_')),
      roofShapes: Object.keys(S.roofShapes || {}).filter(k => !k.startsWith('_')),
      workyards: industryList(S),                                  // trades & farm plots: { id, label, group, trade, size, building, props }
      landmarks: Object.keys(S.landmarks).filter(k => !k.startsWith('_')),
      props: propKinds(S),
      trades: Object.keys(S.trades).filter(k => !k.startsWith('_')),
      fences: Object.keys(S.fences).filter(k => !k.startsWith('_')),
      roadTiers: Object.keys(S.roads.tiers),
      marketCentres: Object.keys(S.market.centres), marketSurfaces: Object.keys(S.market.surfaces), marketGoods: Object.keys(S.market.goods),
    }),
  };
}

/** A house's lights seed (0..1) from the description seed and its id — the same on every machine. */
export function lightSeed(seed, id) {
  let h = 2166136261 ^ (seed >>> 0);
  for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
