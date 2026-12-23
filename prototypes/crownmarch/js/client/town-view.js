// Crownmarch — the empires' towns drawn (R2): every building as the House Kit draws it, in 48 m chunks (one mesh each,
// rebuilt only when something in it is added, removed or grows a tier), building sites in the kit's staged construction
// (stakes → foundation → frame and scaffold → walls → done, moved by numbers alone), roads, walls, gates and watch towers
// laid on the 4 m grid (the kit's grid pieces), gate leaves that swing open and shut, house fires with smoke, comfort
// rings, the settlers' wagon pulled by two settlers, trees that fall when their wood is gone. It keeps the page's mirror
// of the sim's town (the ghost asks the same rules). Pure drawing: the sim decides everything.
//
//   const TV = createTownView({ scene, M, hk, town, data, units, cover, quality })
//   TV.event(ev)              a sim event (b+, b, b-, bp, gate, fire+, fire-, tree)
//   TV.update(dt, camera)     sites' stages, gate leaves, flames, the wagon, falling trees, dirty chunks (a couple a frame)
//   TV.ring(x, z, r, colour)  a comfort reach ring on the ground (one at a time); TV.ring(null) hides it
//   TV.stats()
import * as THREE from 'three';
import { gridGateLeaf } from '../../../../housekit/js/castle.js';
import { HK_SITES } from '../../../../housekit/js/housekit.js';
import { stageOf } from '../sim/town.js';
import { trunkCells, fellTree } from '../sim/works.js';
import { createMachines } from './machines.js';

export const CHUNK = 48;
const SITE_BUDGET = HK_SITES - 2;              // building sites the kit's shader table draws at once (the rest: a scaffold)
const HOUSELIKE = new Set(['hut', 'townhall', 'stonehall', 'woodcutter', 'barracks', 'barracks2', 'archery', 'siege', 'tavern', 'chapel', 'firestation']);

/** A progress share → the kit's stage (1 stakes … 4 walls; 5 done). */
const stageAt = p => (p <= 0 ? 1 : p < 1 / 3 ? 2 : p < 2 / 3 ? 3 : p < 1 ? 4 : 5);

export function createTownView({ scene, M, hk, town, data, units, cover = null, quality = 'medium', forest = null }) {
  const K = data.kinds, TIERS = data.houses.tiers;
  const root = new THREE.Group(); root.name = 'towns'; scene.add(root);
  const chunks = new Map();          // key → { res, group, gates: [{ id, leaves }], sites: Map(houseId → buildingId) }
  const dirty = new Set();
  let dirtyAt = 0, sitesUsed = 0;
  const g = M.grid, cell = g.cell;
  const keyOf = b => `${Math.floor((b.x - M.minX) / CHUNK)},${Math.floor((b.z - M.minZ) / CHUNK)}`;
  const chunkOf = new Map();         // building id → chunk key
  const stats = { chunks: 0, rebuilds: 0, rebuildMs: 0, sites: 0, fires: 0 };

  // ---------------------------------------------------------------- what a building looks like (House Kit descriptions)
  /** Which way a building's door looks: toward the side with the most road beside it (else toward the town hall / south). */
  function facingOf(b) {
    const sides = [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]];   // north, south, west, east → the kit's facing
    let best = null, bn = 0;
    for (const [di, dj, f] of sides) {
      let n = 0;
      if (di) { const i = di < 0 ? b.i0 - 1 : b.i0 + b.w; for (let j = b.j0; j < b.j0 + b.d; j++) { const c = g.idx(i, j); if (c >= 0 && town.road[c]) n++; } }
      else { const j = dj < 0 ? b.j0 - 1 : b.j0 + b.d; for (let i = b.i0; i < b.i0 + b.w; i++) { const c = g.idx(i, j); if (c >= 0 && town.road[c]) n++; } }
      if (n > bn) { bn = n; best = f; }
    }
    return best ?? Math.PI;
  }
  const seedOf = b => (b.id * 2654435761) >>> 0;
  // ---------------------------------------------------------------- R5: era looks — each empire's buildings in the look of the band its age is in
  const ERA = data.eras || { bands: [{ from: 1 }], walls: { 1: 'palisade' }, towers: {} };
  const seatAge = new Map();                       // seat → its empire's age (the 'era' events; your own from the town numbers)
  const bandOf = seat => { const a = seatAge.get(seat) || 1; let k = 0; ERA.bands.forEach((bd, i) => { if (a >= bd.from) k = i; }); return k; };
  const eraOf = b => ERA.bands[bandOf(b.seat)] || ERA.bands[0];
  /** A plain building in its era: the band's walls and roof (a landmark keeps its own walls; from the third band its roof too follows). */
  const era = (b, spec, landmark = false) => { const E = eraOf(b); if (!landmark) Object.assign(spec, { style: E.style, ...(E.roofKind ? { roofKind: E.roofKind } : {}), ...(E.stone ? { stone: E.stone } : {}), ...(E.chimney ? { chimney: true } : {}), ...(E.roofShape && (spec.cells?.[0] >= 3 || E.style === 'prefab') ? { roofShape: E.roofShape } : {}) }); else if (bandOf(b.seat) >= 2 && E.roofKind) spec.roofKind = E.roofKind; return spec; };
  /** R9: a town hall in the late bands — brick and metal from the Steam Age, the frontier civic hall from the Lightning Age. */
  const hallLate = (b, spec) => { const E = eraOf(b); return E.hall ? { at: spec.at, facing: spec.facing, seed: spec.seed, ...E.hall } : spec; };
  const fortStyle = b => { const k = K[b.kind]; if (k.campTower) return k.campTower <= 3 ? 'palisade' : k.campTower <= 6 ? 'town' : 'castle'; return k.tower ? (ERA.towers[b.kind] || 'palisade') : ERA.walls[k.tier || 1] || 'palisade'; };
  /** A house spec for a building kind (the hut tiers, landmarks, plain houses). */
  function houseSpec(kind, b, tier = 0) {
    const at = [b.x, b.z], facing = facingOf(b), seed = seedOf(b) % 9973;
    switch (kind) {
      // R3 (the lead's R2 look: "every house looks the same"): each house its own roof colour and plaster from its seed
      // R12 (the lead: "every house the same look"): each tier also picks its walls, roof covering and roof shape from the
      // house's own seed among what fits its era (the House Kit's styles, roof kinds and roof shapes); a hut stands at the
      // front of its 8 m lot with a yard behind it (sideProps), so a street of huts reads full, not sparse
      case 'hut': {
        const s = { at, facing, seed, roof: seed % 4, plaster: Math.floor(seed / 7) % 4, ...TIERS[tier].look, ...houseVary(tier, seed) };
        if (tier === 0) s.at = [b.x - Math.sin(facing) * 1.8, b.z - Math.cos(facing) * 1.8];
        return s;
      }
      case 'townhall': return { at, facing, seed, kind: 'townhall', style: 'timber', roofKind: 'shingles' };
      case 'stonehall': return hallLate(b, { at, facing, seed, kind: 'townhall' });
      // R5: the Steel Town Hall — a third storey and lead roofs
      case 'steelhall': return hallLate(b, { at, facing, seed, kind: 'townhall', storeys: 3, roofKind: 'leadslate', style: 'stone' });
      case 'woodcutter': return { at, facing, seed, kind: 'shed' };
      case 'barracks': return era(b, { at, facing, seed, cells: [3, 2], storeys: 2, style: 'stonetimber', roofKind: 'clay' });
      // R3: the barracks' upgrades — stone and slate for the Improved Barracks, timber for the range, a big-doored workshop
      // (R5: from the Guild Age their roofs follow the era, the Improved Barracks with a cross gable)
      case 'barracks2': return { at, facing, seed, cells: [3, 2], storeys: 2, style: 'stone', roofKind: bandOf(b.seat) >= 2 ? eraOf(b).roofKind : 'slate', ...(bandOf(b.seat) >= 2 ? { roofShape: 'cross' } : {}) };
      case 'archery': return era(b, { at, facing, seed, cells: [3, 2], storeys: 1, style: 'timber', roofKind: 'shingles' });
      case 'siege': return { at, facing, seed, type: 'workshop', cells: [3, 2], storeys: 1, style: 'stonetimber', roofKind: bandOf(b.seat) >= 2 ? eraOf(b).roofKind : 'slate' };
      case 'tavern': return era(b, { at, facing, seed, kind: 'inn' }, true);
      case 'chapel': return era(b, { at, facing, seed, kind: 'chapel' }, true);
      case 'firestation': return era(b, { at, facing, seed, type: 'workshop', cells: [3, 2], storeys: 1, style: 'timber', roofKind: 'shingles' });
      // R5: the age 5-12 buildings and the foundation buildings R2 left (House Kit landmarks), each in its era
      case 'stables': return era(b, { at, facing, seed, kind: 'stable', cells: [3, 3] }, true);
      case 'cloister': return era(b, { at, facing, seed, kind: 'cloister' }, true);
      case 'training': return era(b, { at, facing, seed, kind: 'drillyard', cells: [3, 2] }, true);
      case 'lab': return era(b, { at, facing, seed, kind: 'lab' }, true);
      case 'theatre': return era(b, { at, facing, seed, kind: 'theatre' }, true);
      case 'hospital': return era(b, { at, facing, seed, kind: 'hospital' }, true);
      case 'markethall': return era(b, { at, facing, seed, kind: 'markethall' }, true);
      case 'bathhouse': return era(b, { at, facing, seed, kind: 'bathhouse' }, true);
      case 'smallplant': case 'coalplant':
        return { at, facing, seed, kind: 'powerhouse' };
      // R9: the late buildings — the House Kit's late landmarks (housekit/js/late.js), each on its 12 m lot
      case 'powerplant': return { at, facing, seed, kind: 'plantyard' };
      case 'nuclearplant': return { at, facing, seed, kind: 'atomplant' };
      case 'solarplant': return { at, facing, seed, kind: 'sunplant' };
      case 'fusionplant': return { at, facing, seed, kind: 'starfurnace' };
      case 'factory': case 'advlab': case 'sparkworks': case 'bombworks': case 'startower': case 'riftengine': return { at, facing, seed, kind };
      case 'airfield': return { at, facing, seed, kind: 'helipad' };
      case 'robotics': return { at, facing, seed, kind: 'robotworks' };
      case 'lighttower': return { at, facing, seed, kind: 'lighttower' };
    }
    return null;
  }
  /** Props beside a building (on its lot, in front of nothing). */
  /** R12: a house tier's variety (picked from the house's seed: walls, roof covering, roof shape that fit its era). */
  const VARY = [
    { roofKind: ['thatch', 'thatch', 'sod'] },
    { style: ['timber', 'wood', 'stonetimber'], roofKind: ['thatch', 'shingles', 'thatch'], roofShape: ['classic', 'classic', 'saltbox'] },
    { style: ['timber', 'stonetimber', 'plaster', 'timber'], roofKind: ['shingles', 'slate', 'clay'], roofShape: ['classic', 'cross', 'saltbox', 'classic', 'shallow'] },
    { style: ['stonetimber', 'stone', 'plaster'], roofKind: ['slate', 'slate', 'clay'], roofShape: ['classic', 'cross', 'mansard', 'classic'] },
    { style: ['plaster', 'stone', 'plaster'], roofShape: ['classic', 'mansard', 'flat'] },
    { roofShape: ['mansard', 'mansard', 'turret'] },
    {},
  ];
  function houseVary(tier, seed) {
    const V = VARY[tier] || {}, out = {}; let k = 1;
    for (const [field, list] of Object.entries(V)) { out[field] = list[Math.floor(seed / k) % list.length]; k *= 5; }
    return out;
  }
  function sideProps(kind, b, out) {
    const f = facingOf(b), c = Math.cos(f), s = Math.sin(f);
    // a local spot (x along the front, z toward the back) → world
    const at = (lx, lz) => [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
    // R12: a hut's yard behind it on its lot (a garden, a hen coop, a woodpile, a washing line — two of them by its seed)
    if (kind === 'hut' && b.house && !b.house.rebuild && (b.house.tier || 0) === 0 && !b.site) {
      const sd = seedOf(b) % 9973, Y = ['garden', 'coop', 'woodpile', 'washing'], a = Y[sd % 4], z = Y[(sd >> 2) % 4];
      out.push({ kind: a, at: at(-1.9, 2.4), facing: f });
      if (z !== a) out.push({ kind: z, at: at(2, 2.5), facing: f });
    }
    if (kind === 'woodcutter') { out.push({ kind: 'log-stack', at: at(-2.6, 2.2), facing: f }, { kind: 'chop-block', at: at(2.6, -2.6), facing: f }); }
    if (kind === 'firestation') { out.push({ kind: 'well', at: at(-3.8, -4), facing: f }, { kind: 'bucket', at: at(-2.6, -4.6), facing: f }); }
    if (kind === 'barracks' || kind === 'barracks2') out.push({ kind: 'tool-rack', at: at(4.6, -4.4), facing: f });
    if (kind === 'archery') out.push({ kind: 'hay-bales', at: at(4.4, -4.6), facing: f }, { kind: 'tool-rack', at: at(-4.6, -4.4), facing: f });
    if (kind === 'siege') out.push({ kind: 'shot-pile', at: at(4.4, -4.4), facing: f }, { kind: 'timber-pile', at: at(-4.4, -4.6), facing: f });
    if (kind === 'tavern') out.push({ kind: 'bench', at: at(4, -5), facing: f });
    if (kind === 'stables') out.push({ kind: 'hay-bales', at: at(-4.6, -4.4), facing: f });
    if (kind === 'training') out.push({ kind: 'tool-rack', at: at(4.6, -4.4), facing: f }, { kind: 'hay-bales', at: at(-4.4, -4.6), facing: f });
    if (kind === 'lab') out.push({ kind: 'crate', at: at(4.6, -3.2), facing: f });
    if (kind === 'hospital') out.push({ kind: 'bench', at: at(-4, -4.4), facing: f });
    if (kind === 'coalplant') out.push({ kind: 'log-pile', at: at(4.6, -4.2), facing: f }, { kind: 'stone-pile', at: at(-4.6, -4.4), facing: f });
    if (kind === 'smallplant') out.push({ kind: 'timber-pile', at: at(4.4, -4.4), facing: f });
  }
  /** R6: the hero's camp buildings drawn from the House Kit's camp and trade pieces. */
  function campPieces(b, D) {
    const f = facingOf(b), c = Math.cos(f), s = Math.sin(f), cx = b.x, cz = b.z;
    const at = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
    const P = (kind, lx, lz, o = {}) => D.props.push({ kind, at: at(lx, lz), facing: f + (o.turn || 0), ...o });
    switch (b.kind) {
      case 'camp_hideout': D.pads.push({ at: [cx, cz], size: [7, 7], surface: 'earth' }); P('tent', 0, 0.6); P('log-pile', -2.6, -2.4, { turn: 0.5 }); P('hay-bales', 2.6, -2.6); break;
      case 'camp_fire': P('cookfire', 0, 0); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; D.props.push({ kind: 'stone-pile', at: [cx + Math.cos(a) * 1.4, cz + Math.sin(a) * 1.4], facing: a }); } break;
      case 'camp_forge': D.pads.push({ at: [cx, cz], size: [7, 7], surface: 'flagstone' }); P('forge-hearth', 0, 0.8); P('quench-trough', 2.4, -1.8); P('coal-heap', -2.4, -1.8); break;
      case 'camp_library': D.pads.push({ at: [cx, cz], size: [7, 7], surface: 'flagstone' }); P('tent', 0, 0.8, { look: 'pavilion' }); P('pot-shelf', -2.6, -2.4); P('notice-board', 2.6, -2.6); break;
      case 'camp_crate': P('crate', 0, 0); P('barrel-stack', 1.2, 0.6, { turn: 0.7 }); break;
      case 'camp_spiketrap': P('stake-barrier', 0, 0, { w: 3 }); break;
      case 'camp_landmine': P('shot-pile', 0, 0); break;
      // the temple: an open round shrine (the kit's bandstand) on flagstones, its fire in front, lamps either side
      case 'camp_temple': D.pads.push({ at: [cx, cz], size: [7.5, 7.5], surface: 'flagstone' }); P('bandstand', 0, 0.6); P('cookfire', 0, -2.8); P('lamp-post', -3, -2.6); P('lamp-post', 3, -2.6); break;
    }
  }
  /** Everything a building adds to its chunk's description. sites: the kit's staged construction (by house id). */
  function describe(b, D) {
    const k = b.kind, cx = b.x, cz = b.z, size = [b.w * cell - 1, b.d * cell - 1];
    const done = !b.site;
    // what is going up (a site, an upgrade, a house growing a tier) and how far along it is
    let goingUp = null, p = 0;
    if (b.site) { goingUp = k; p = b.need > 0 ? b.progress / b.need : 0; }
    else if (b.upgrading) { goingUp = b.upgrading.to; p = b.upgrading.progress / b.upgrading.need; }
    else if (b.house?.rebuild) { goingUp = 'hut'; p = b.house.rebuild.progress / b.house.rebuild.need; }
    const tier = b.house ? (b.house.rebuild ? b.house.rebuild.to : b.house.tier) : 0;
    // ---- grid pieces
    if (k === 'road') { if (done) D.grid.roads.push([b.i0, b.j0]); else D.pads.push({ at: [cx, cz], size: [cell - 0.2, cell - 0.2], surface: 'dirt' }); return; }
    // (R5: walls, gates and towers in their tier's style — palisade, stone town wall, castle — the House Kit's mixed grid)
    const K0 = K[k];
    if (K0.wall) { if (done) D.grid.walls.push([b.i0, b.j0, fortStyle(b)]); else D.props.push({ kind: 'log-bundle', at: [cx, cz], facing: 0 }); return; }
    if (K0.gate) { if (done) D.grid.gates.push({ i: b.i0, j: b.j0, axis: b.gate?.axis || 'z', id: b.id, style: fortStyle(b) }); else D.props.push({ kind: 'log-bundle', at: [cx, cz], facing: Math.PI / 2 }); return; }
    // (R9: a late tower carries its weapon top — the House Kit's tower tops: [i, j, style, top, yaw])
    if (K0.tower) { if (done) D.grid.towers.push(K0.top ? [b.i0, b.j0, fortStyle(b), K0.top, (b.id * 0.7) % 6.283] : [b.i0, b.j0, fortStyle(b)]); else D.props.push({ kind: 'scaffold', at: [cx, cz], facing: 0, w: 3.4, d: 3.4, h: 5 * Math.max(0.2, p) }); return; }
    // R6: the Builder's camp — House Kit camp and trade pieces (a tent hideout, a stone-ringed campfire, an open forge, a
    // pavilion library with its shelves, a crate, the traps, a small chapel for the temple)
    if (K0.camp) { campPieces(b, D); return; }
    // R5: the Lantern (from the Fort Age): a cast-iron lamp post on a ring of stones in place of the fire
    if (k === 'lantern' && !b.upgrading) { D.props.push({ kind: 'lamp-post', at: [cx, cz], facing: 0 }); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; D.props.push({ kind: 'stone-pile', at: [cx + Math.cos(a) * 1.5, cz + Math.sin(a) * 1.5], facing: a }); } return; }
    if (k === 'campfire' || k === 'firepit') {
      if (goingUp && !done) { D.props.push({ kind: 'log-pile', at: [cx, cz], facing: 0 }); return; }
      D.props.push({ kind: 'cookfire', at: [cx, cz], facing: 0 });
      if (k === 'firepit' || b.upgrading) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; D.props.push({ kind: 'stone-pile', at: [cx + Math.cos(a) * 1.6, cz + Math.sin(a) * 1.6], facing: a }); }
      return;
    }
    if (k === 'farm') {
      if (done) D.farms.push({ at: [cx, cz], size, yaw: 0, fence: 'wood', store: { kind: 'haystore' } });
      else { D.pads.push({ at: [cx, cz], size, surface: 'peat' }); D.props.push({ kind: 'hay-bales', at: [cx - 3, cz], facing: 0 }, { kind: 'timber-pile', at: [cx + 3, cz + 2], facing: 1 }); }
      return;
    }
    if (k === 'foundation' && !b.upgrading) {
      D.pads.push({ at: [cx, cz], size, surface: done ? 'flagstone' : 'earth' });
      D.props.push({ kind: done ? 'stone-pile' : 'timber-pile', at: [cx - 3, cz - 3], facing: 0.4 });
      if (done) D.props.push({ kind: 'timber-pile', at: [cx + 3, cz + 2.5], facing: 1.7 });
      return;
    }
    if (k === 'market' || b.upgrading?.to === 'market') {
      if (b.upgrading || !done) { D.pads.push({ at: [cx, cz], size, surface: 'flagstone' }); D.props.push({ kind: 'timber-pile', at: [cx, cz], facing: 0 }); }
      else D.markets.push({ at: [cx, cz], size, yaw: facingOf(b), surface: 'cobbles', centre: 'well', shops: [], stalls: 3, seed: seedOf(b) % 97 });
      return;
    }
    // ---- houses and landmarks: drawn by the kit, a site while going up
    const kind = goingUp || k;
    const spec = houseSpec(kind === 'hut' && b.house ? 'hut' : kind, b, tier);
    if (!spec) return;
    spec.id = 'b' + b.id;
    if (b.kind === 'foundation' || b.upgrading?.from === 'foundation') D.pads.push({ at: [cx, cz], size, surface: 'flagstone' });
    if (goingUp) {
      if (sitesUsed < SITE_BUDGET) { spec.site = true; sitesUsed++; D.sites.set(spec.id, { b: b.id, stage: stageAt(p) }); }
      else { D.props.push({ kind: 'scaffold', at: [cx, cz], facing: spec.facing, w: Math.min(size[0], 8), d: Math.min(size[1], 8), h: 6 * Math.max(0.2, p) }); return; }
    }
    D.houses.push(spec);
    sideProps(kind, b, D.props);
  }

  // ---------------------------------------------------------------- chunks
  const leafGeo = new Map();          // style|w|h → geometry
  function leafGeometry(style, w, h) {
    const key = `${style}|${w}|${h}`;
    if (!leafGeo.has(key)) { const sink = hk.kit.sink(); hk.kit.addParts(sink, gridGateLeaf(style, w, h)); leafGeo.set(key, sink.geometry()); }
    return leafGeo.get(key);
  }
  function rebuild(key) {
    const t0 = performance.now();
    const old = chunks.get(key);
    if (old) { old.res.dispose(); old.group.removeFromParent(); for (const gt of old.gates) for (const l of gt.leaves) l.mesh.removeFromParent(); sitesUsed -= old.siteCount; }
    const list = [...town.buildings.values()].filter(b => keyOf(b) === key);
    if (!list.length) { chunks.delete(key); return; }
    const [ci, cj] = key.split(',').map(Number);
    const D = { houses: [], farms: [], markets: [], props: [], pads: [], grid: { cell, origin: [M.minX, M.minZ], style: 'palisade', walls: [], gates: [], towers: [], roads: [], surface: 'earth', seed: ci * 131 + cj }, sites: new Map() };
    const before = sitesUsed;
    for (const b of list) { describe(b, D); chunkOf.set(b.id, key); }
    const desc = { seed: ci * 7919 + cj * 104729, culture: 'timber-village', houses: D.houses, farms: D.farms, markets: D.markets, props: D.props, pads: D.pads, grid: D.grid };
    let res;
    try { res = hk.build(desc, { groundAt: M.heightAt, chunk: 0, shadows: quality === 'high' }); }
    catch (e) { console.warn('crownmarch: a town chunk would not build', e); sitesUsed = before; return; }
    for (const [hid, s] of D.sites) res.setStage(hid, s.stage);
    root.add(res.group);
    // gate leaves: their own small meshes, swung by the gate's state
    const gates = (res.grid?.gates || []).map(gt => {
      const rec = D.grid.gates.find(q => q.i === gt.i && q.j === gt.j);
      const b = rec && town.buildings.get(rec.id);
      const leaves = gt.leaves.map(L => {
        const mesh = new THREE.Mesh(leafGeometry(gt.style, L.w, L.h), hk.material);
        const share = b?.gate?.open ? 1 : 0;
        mesh.position.set(L.hinge[0], L.y, L.hinge[1]); mesh.rotation.y = L.closed + (L.open - L.closed) * share; mesh.name = 'gate leaf';
        root.add(mesh);
        return { closedYaw: L.closed, openYaw: L.open, mesh, share };
      });
      return { id: rec?.id, leaves };
    });
    chunks.set(key, { res, group: res.group, gates, sites: D.sites, siteCount: sitesUsed - before });
    stats.rebuilds++; stats.rebuildMs = Math.round((performance.now() - t0) * 10) / 10;
  }
  const touch = b => { const k = keyOf(b); dirty.add(k); const was = chunkOf.get(b.id); if (was && was !== k) dirty.add(was); dirtyAt = performance.now(); };
  /** No grass and flowers through what is built (a road, a lot). */
  // (R12: the Builder's camp pieces stand on pads wider than their one-cell footprint — a 7–7.5 m pad, a ring of stones —
  // so the grass is cleared round the cell's middle to the pad's edge)
  function clearGround(b) {
    if (!cover?.clear) return;
    let x0 = M.minX + b.i0 * cell - 0.5, z0 = M.minZ + b.j0 * cell - 0.5, x1 = M.minX + (b.i0 + b.w) * cell + 0.5, z1 = M.minZ + (b.j0 + b.d) * cell + 0.5;
    if (K[b.kind]?.camp) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = Math.max((x1 - x0) / 2, 4.3); x0 = cx - r; x1 = cx + r; z0 = cz - r; z1 = cz + r; }
    cover.clear(x0, z0, x1, z1);
  }

  // ---------------------------------------------------------------- sim events
  const fires = new Map();
  function event(ev) {
    switch (ev.t) {
      case 'b+': { const b = town.adopt(ev.b); clearGround(b); touch(b); break; }
      case 'b': {
        const was = town.buildings.get(ev.b.id);
        const before = was ? JSON.stringify([was.kind, was.site, was.house?.tier, !!was.house?.rebuild, !!was.upgrading, was.gate?.axis]) : null;
        const b = town.adopt(ev.b);
        if (!was) clearGround(b);              // (R12: a building first seen in a picture of the town — a join, a load)
        const after = JSON.stringify([b.kind, b.site, b.house?.tier, !!b.house?.rebuild, !!b.upgrading, b.gate?.axis]);
        if (before !== after) touch(b);
        else stage(b);
        break;
      }
      case 'b-': { const b = town.buildings.get(ev.id); if (b) { town.remove(b); touch(b); chunkOf.delete(ev.id); } break; }
      case 'bp': for (const [id, prog, life, up, people, re, tr, tq] of ev.rows) {
        const b = town.buildings.get(id); if (!b) continue;
        b.progress = prog; b.life = life;
        if (b.upgrading && up >= 0) b.upgrading.progress = up;
        if (b.house) { if (people >= 0) b.house.people = people; if (b.house.rebuild && re >= 0) b.house.rebuild.progress = re; }
        if (b.train?.length && tr >= 0) b.train[0].progress = tr;
        b.trainCount = tq;
        stage(b);
      } break;
      case 'gate': { const b = town.buildings.get(ev.id); if (b?.gate) { b.gate.open = ev.open; b.gate.locked = ev.locked; } break; }
      case 'fire+': fires.set(ev.id, { at: ev.at, t: 0, b: ev.b }); break;
      case 'fire-': fires.delete(ev.id); break;
      case 'tree': fall(ev.id); break;
      // R5: an empire's age (its own with every town update; others' with the 'era' event): a new band redraws its town
      case 'era': setAge(ev.seat, ev.age); break;
      case 'emp': if (ev.e?.age && ev.seat != null) setAge(ev.seat, ev.e.age); break;
    }
  }
  function setAge(seat, age) {
    const before = bandOf(seat); seatAge.set(seat, age);
    if (bandOf(seat) !== before) for (const b of town.buildings.values()) if (b.seat === seat) touch(b);
  }
  /** Move a site to the stage its progress says (no rebuild). */
  function stage(b) {
    const key = chunkOf.get(b.id), ch = key && chunks.get(key); if (!ch) return;
    const s = ch.sites.get('b' + b.id); if (!s) return;
    const p = b.site ? b.progress / b.need : b.upgrading ? b.upgrading.progress / b.upgrading.need : b.house?.rebuild ? b.house.rebuild.progress / b.house.rebuild.need : 1;
    const st = stageAt(p);
    if (st !== s.stage) { s.stage = st; try { ch.res.setStage('b' + b.id, st); } catch { /* rebuilt meanwhile */ } }
  }

  // ---------------------------------------------------------------- trees that fall (Tree Kit instances: tip over, then go)
  let treeIdx = null;
  const trunkAt = trunkCells(g, M), felled = new Uint8Array(M.trees.length), falling = [];
  function indexTrees() {
    treeIdx = new Map();
    if (!forest) return;
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3();
    forest.group.traverse(o => {
      if (!o.isInstancedMesh) return;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); const k = `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`; if (!treeIdx.has(k)) treeIdx.set(k, []); treeIdx.get(k).push([o, i, m4.clone()]); }
    });
  }
  function fall(i) {
    if (felled[i]) return;
    fellTree(g, M, trunkAt, felled, i);                // the page's grid agrees with the sim's (the ghost's reasons)
    if (!treeIdx) indexTrees();
    const t = M.trees[i], k = `${Math.round(t.x * 10)},${Math.round(t.z * 10)}`;
    const inst = treeIdx.get(k); if (!inst) return;
    falling.push({ inst, t: 0, dir: ((i * 2654435761) >>> 0) / 4294967296 * Math.PI * 2 });
  }
  const _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _ax = new THREE.Vector3(), _m = new THREE.Matrix4(), _rot = new THREE.Quaternion();
  function stepFalling(dt) {
    for (let k = falling.length - 1; k >= 0; k--) {
      const f = falling[k]; f.t += dt;
      const ang = Math.min(Math.PI / 2 * 0.95, 0.15 * f.t * f.t * 9), gone = f.t > 2.6;
      _ax.set(Math.cos(f.dir), 0, Math.sin(f.dir));
      for (const [mesh, i, base] of f.inst) {
        base.decompose(_p, _q, _s);
        if (gone) _s.setScalar(0); else _q.premultiply(_rot.setFromAxisAngle(_ax, ang));
        mesh.setMatrixAt(i, _m.compose(_p, _q, _s)); mesh.instanceMatrix.needsUpdate = true;
      }
      if (gone) falling.splice(k, 1);
    }
  }

  // ---------------------------------------------------------------- flames and smoke (one instanced draw each, no lights: rule 29)
  const flameTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 40, 2, 32, 36, 30); gr.addColorStop(0, 'rgba(255,240,180,1)'); gr.addColorStop(0.35, 'rgba(255,160,50,0.95)'); gr.addColorStop(0.7, 'rgba(220,60,20,0.5)'); gr.addColorStop(1, 'rgba(120,20,0,0)');
    x.fillStyle = gr; x.beginPath(); x.ellipse(32, 36, 22, 28, 0, 0, Math.PI * 2); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const smokeTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(70,64,60,0.7)'); gr.addColorStop(1, 'rgba(70,64,60,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const quad = new THREE.PlaneGeometry(1, 1);
  const flames = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 400);
  const smoke = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ map: smokeTex, transparent: true, depthWrite: false }), 400);
  for (const m of [flames, smoke]) { m.count = 0; m.frustumCulled = false; m.renderOrder = 5; root.add(m); }
  flames.name = 'house fire'; smoke.name = 'house fire smoke';
  function drawFires(dt, camera) {
    let nf = 0, ns = 0;
    _q.copy(camera.quaternion);
    for (const f of fires.values()) {
      f.t += dt;
      const y0 = M.heightAt(f.at[0], f.at[1]);
      for (let i = 0; i < 9 && nf < 400; i++) {
        const ph = f.t * 3.1 + i * 1.7, h = 2.5 + 2.2 * (0.5 + 0.5 * Math.sin(ph * 1.3));
        _p.set(f.at[0] + Math.sin(i * 2.4) * 2.4, y0 + 2 + (i % 3) * 1.4 + Math.sin(ph) * 0.3, f.at[1] + Math.cos(i * 2.4) * 2.4);
        _s.set(h * 0.7, h, 1);
        flames.setMatrixAt(nf++, _m.compose(_p, _q, _s));
      }
      for (let i = 0; i < 8 && ns < 400; i++) {
        const life = (f.t * 0.35 + i / 8) % 1;
        _p.set(f.at[0] + Math.sin(i * 1.9) * 1.5 + life * 3, y0 + 5 + life * 16, f.at[1] + Math.cos(i * 1.9) * 1.5);
        _s.setScalar(3 + life * 9);
        smoke.setMatrixAt(ns++, _m.compose(_p, _q, _s));
      }
    }
    flames.count = nf; smoke.count = ns; flames.instanceMatrix.needsUpdate = true; smoke.instanceMatrix.needsUpdate = true;
    stats.fires = fires.size;
  }

  // ---------------------------------------------------------------- comfort ring (the reach of a comfort building)
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd35a', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  const ringFill = new THREE.MeshBasicMaterial({ color: '#ffd35a', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  let ringMesh = null, ringKey = '';
  function ring(x, z, r, colour = '#ffd35a') {
    const key = x == null ? '' : `${Math.round(x)},${Math.round(z)},${r},${colour}`;
    if (key === ringKey) return;
    ringKey = key;
    if (ringMesh) { ringMesh.removeFromParent(); for (const c of ringMesh.children) c.geometry.dispose(); ringMesh = null; }
    if (x == null) return;
    ringMat.color.set(colour); ringFill.color.set(colour);
    // a band that follows the ground (rule 22: never a flat disc cutting into a slope), and a faint fill inside
    const n = 96, band = [], fill = [];
    for (let k = 0; k <= n; k++) {
      const a = k / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (const rr of [r - 0.5, r + 0.5]) { const px = x + c * rr, pz = z + s * rr; band.push(px, M.walkY(px, pz) + 0.25, pz); }
    }
    const idx = []; for (let k = 0; k < n; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(band, 3)); bg.setIndex(idx);
    const rings2 = Math.ceil(r / 6);
    for (let q = 0; q <= rings2; q++) for (let k = 0; k <= n; k++) { const rr = r * q / rings2, a = k / n * Math.PI * 2, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr; fill.push(px, M.walkY(px, pz) + 0.2, pz); }
    const fi = []; for (let q = 0; q < rings2; q++) for (let k = 0; k < n; k++) { const a = q * (n + 1) + k, b = a + n + 1; fi.push(a, b, a + 1, a + 1, b, b + 1); }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fill, 3)); fg.setIndex(fi);
    ringMesh = new THREE.Group(); ringMesh.name = 'comfort ring';
    const m1 = new THREE.Mesh(bg, ringMat), m2 = new THREE.Mesh(fg, ringFill);
    m1.renderOrder = m2.renderOrder = 4; m1.frustumCulled = m2.frustumCulled = false;
    ringMesh.add(m2, m1); root.add(ringMesh);
  }

  // ---------------------------------------------------------------- the settlers' wagon (a kit piece) and its ox team (R3: the Fauna Kit
  // ox, two in the yoke, a Tabard driver walking beside them); siege engines (R3: the catapult = the kit's trebuchet,
  // built small, two crew pushing). Units drawn as House Kit pieces instead of by the army.
  const protos = new Map();          // piece kind → its built group (cloned per unit)
  const wagons = new Map();          // unit id → { group, team: [Tabard extras], oxen: [Fauna Kit animals] }
  let oxKit = null, oxLoad = null;
  const proto = (kind, look, colour = null) => { const key = kind + '|' + (look || '') + '|' + (colour || ''); if (!protos.has(key)) protos.set(key, hk.build({ props: [{ kind, at: [0, 0], facing: 0, ...(look ? { look } : {}), ...(colour ? { colour } : {}) }] }, { shadows: quality === 'high' }).group); return protos.get(key); };
  // R7: the foes' standing things — a rebel camp and its towers and barracks (House Kit tents and lookout towers, in the
  // Rebels' dark canvas), the Black Obelisk (the Biome Kit's obsidian shard, made tall, a violet rune ring at its foot)
  let biome = null, biomeLoad = null;      // (null: not asked yet or loading; false: no Biome Kit)
  const glowMat = new THREE.MeshBasicMaterial({ color: '#b46bff', transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  let haloPic = null;
  /** A soft round violet glow (made once, on a canvas) for the obelisk's halos. */
  const haloTex = () => haloPic ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(235,205,255,1)'); g.addColorStop(0.3, 'rgba(170,90,255,0.6)'); g.addColorStop(1, 'rgba(90,20,200,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  // (a hidden halo, so the loading card's shader warm-up builds the sprite shader before the first obelisk rises)
  { const w = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: '#c48bff', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); w.visible = false; w.name = 'obelisk halo (warm-up)'; root.add(w); }
  const runeMat = new THREE.MeshBasicMaterial({ color: '#7a2cff', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });      // (the ring on the ground: violet, not added to the bright grass)
  function structure(r, K) {
    if (K.biome && !biome) { biomeLoad ||= import('../../../../biomekit/js/kit.js').then(m => (biome = m)).catch(() => (biome = false)); if (biome === null) return null; }
    const group = new THREE.Group(); group.name = r.kind; root.add(group);
    // (R12: no grass through a rebel camp's tent and barriers, a tower's foot or the obelisk's rune ring)
    { const cr = r.kind === 'rebel_camp' ? 8 : K.biome ? 4.6 : 3.2; if (Number.isFinite(r.x)) cover?.clear?.(r.x - cr, r.z - cr, r.x + cr, r.z + cr); }
    if (K.biome) {
      // a standing stone made tall and black (the waystones' stone, darkened), lit from inside in violet: the stone itself
      // glows dark violet (pulsing), soft violet halos stand round it up its height, a thin beam of light rises from its
      // tip and a rune ring burns at its foot (R12: the glow inside the stone could not be seen — a plain dark stone)
      const p = biome ? biome.buildProps([{ kind: K.biome, x: 0, y: -0.4, z: 0, rot: 0.4, scale: K.pieceScale || 1, look: 1, b: 'meadow' }], { quality }) : null;
      const stone = [];
      if (p) { p.group.traverse(o => { if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.color?.multiplyScalar(0.16); if (o.material.emissive) { o.material.emissive.set('#3a0f86'); o.material.emissiveIntensity = 0.3; stone.push(o.material); } } }); group.add(p.group); }
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.3, 48).rotateX(-Math.PI / 2), runeMat.clone()); ring.position.y = 0.14; ring.renderOrder = 4; group.add(ring); group.userData.ring = ring;
      const halos = [[1.4, 5.5], [3.6, 5], [5.8, 4]].map(([y, s]) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: '#c48bff', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); h.position.y = y; h.scale.set(s, s * 1.3, 1); h.renderOrder = 5; group.add(h); return h; });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.32, 9, 8, 1, true), glowMat.clone()); beam.material.color.set('#8a4dff'); beam.position.y = 7.5 + 4.5; beam.material.opacity = 0.15; group.add(beam);
      group.userData.core = { halos, beam, stone };
    } else {
      const g = proto(K.piece, K.pieceLook || null).clone(); g.scale.setScalar(K.pieceScale || 1); group.add(g);
      // the camp itself: a cook fire and two stake barriers beside its tent (House Kit camp and siege pieces)
      if (r.kind === 'rebel_camp') for (const [kind, x, z, yaw] of [['cookfire', 6, 4, 0], ['stake-barrier', -6, 5, 0.6], ['stake-barrier', 5, -6, 2.2]]) { const q = proto(kind, null).clone(); q.position.set(x, 0, z); q.rotation.y = yaw; group.add(q); }
    }
    return { group, piece: 'structure', team: [], phase: 0, oxen: null, t: 0 };
  }
  /** R5: a Vehicle Kit machine for a unit (the airship, the repair wagon): its model, its height above the ground, what moves. */
  let vk = null, vkLoad = null;
  function vehicle(r, K) {
    if (!vk) { vkLoad ||= import('../../../../vehiclekit/js/kit.js').then(m => (vk = m)).catch(e => { console.warn('crownmarch: no Vehicle Kit', e); vk = false; }); if (vk === null || vk === undefined) return null; }
    let group = null;
    try { if (vk && vk.CATALOG?.[K.vehicle]) group = vk.buildModel(K.vehicle, { paint: K.paint || undefined }); } catch (e) { console.warn('crownmarch: vehicle', K.vehicle, e); }
    // (no model for it yet: the settlers' wagon stands in, raised if it flies)
    if (!group) group = proto('wagon', 'empty').clone();
    group.name = r.kind; root.add(group);
    if (K.drawScale) group.scale.setScalar(K.drawScale);
    let rollAcc = 0, lx = r.x, lz = r.z;
    const anim = (dt, rr) => { const d = Math.hypot(rr.x - lx, rr.z - lz); lx = rr.x; lz = rr.z; rollAcc += d; if (vk?.animateModel) try { vk.animateModel(group, { roll: d, spin: dt * 6 }); } catch { /* a model without movers */ } };
    const w = { group, piece: 'vehicle', team: [], phase: 0, oxen: null, fly: K.fly || 0, anim };
    if (K.oxen) oxen(w);
    return w;
  }
  function oxen(w) {
    if (w.oxen || w.oxWait) return;
    w.oxWait = true;
    oxLoad ||= import('../../../../faunakit/js/models.js').then(m => (oxKit = m)).catch(e => { console.warn('crownmarch: no ox team (Fauna Kit)', e); return null; });
    oxLoad.then(async m => {
      if (!m) return;
      try {
        const pair = await Promise.all([0, 1].map(() => m.loadAnimal('fa_ox', { groundAt: M.walkY, quality: quality === 'low' ? 'low' : 'medium' })));
        for (const o of pair) { o.group.traverse(q => { if (q.isMesh) { q.castShadow = quality === 'high'; q.receiveShadow = false; } }); root.add(o.group); }
        w.oxen = pair;
        // the two settlers no longer pull: one walks as the driver
        if (w.team?.length > 1) units.dropExtra(w.team.pop());
      } catch (e) { console.warn('crownmarch: the ox team could not be built (two settlers pull instead)', e); }
    });
  }
  // R9: machines (tanks, guns, walkers, aircraft, the airship) drawn instanced (js/client/machines.js); a towed gun's crew
  // walks beside it here (two of its seat's people, as the catapults' crews)
  const machines = createMachines({ scene, M, quality, rows: units.rows || {} });
  const crews = new Map();
  function crewUpdate(r, K) {
    let c = crews.get(r.id);
    if (r.gone || (r.dead && c && (c.deadT = (c.deadT || 0) + 1 / 60) > 4)) { if (c) { for (const s of c.team) units.dropExtra(s); crews.delete(r.id); } return; }
    if (!c) crews.set(r.id, c = { team: Array.from({ length: K.crew }, () => units.extra('folk', r.seat)) });
    const fx = Math.sin(r.yaw), fz = -Math.cos(r.yaw), sx = -fz, sz = fx;
    c.team.forEach((s, k) => { if (!s) return; const off = k ? 0.9 : -0.9; s.x = s.px = r.x - fx * 2.6 + sx * off; s.z = s.pz = r.z - fz * 2.6 + sz * off; s.yaw = Math.PI - r.yaw; const act = r.dead ? 5 : r.moving ? 1 : r.fight ? 3 : 0; if (s.act !== act) { s.act = act; s.actT = units.battle.time; } });
  }
  function wagonsUpdate(dt, camera) {
    machines.update(dt, units.list, camera);
    for (const r of units.list) {
      if (r && r.draw === 'vehicle' && machines.handles(units.rows?.[r.kind])) { const K = units.rows[r.kind]; if (K.crew) crewUpdate(r, K); continue; }
      if (!r || (r.draw !== 'wagon' && r.draw !== 'piece' && r.draw !== 'vehicle' && r.draw !== 'structure')) continue;
      let w = wagons.get(r.id);
      if (r.gone || (r.dead && (r.draw !== 'wagon' || r.kind === 'cargo_wagon') && w && (w.deadT = (w.deadT || 0) + dt) > 6)) { if (w) { w.group.removeFromParent(); for (const s of w.team) units.dropExtra(s); for (const o of w.oxen || []) o.group.removeFromParent(); wagons.delete(r.id); } continue; }
      if (r.gone) continue;
      if (!w) {
        const K = units.rows?.[r.kind] || {};
        if (r.draw === 'vehicle') { w = vehicle(r, K); if (!w) continue; }
        else if (r.draw === 'structure') { w = structure(r, K); if (!w) continue; }
        else {
          const piece = r.draw === 'wagon' ? 'wagon' : K.piece === 'catapult' ? 'trebuchet' : K.piece;
          const group = proto(piece, r.draw === 'piece' ? 'cocked' : null).clone(); group.name = r.kind; root.add(group);
          // (R5: the Heavy and the Steel War Catapult: bigger trebuchets)
          if (r.draw === 'piece') group.scale.setScalar(K.pieceScale || 0.36);
          w = { group, piece, team: [units.extra('folk', r.seat), units.extra('folk', r.seat)], phase: 0, oxen: null };
          if (r.draw === 'wagon') oxen(w);
        }
        wagons.set(r.id, w);
      }
      const y = M.walkY(r.x, r.z);
      w.group.position.set(r.x, y, r.z);
      if (r.draw === 'structure') {
        // broken: it sinks into the ground over 2 s; the obelisk's runes pulse
        w.t += dt; w.group.position.y = y - (r.dead ? Math.min(1, (w.deadT || 0) / 2) * 7 : 0); w.group.rotation.y = 0.5 + (r.id % 7) * 0.9;
        const u = w.group.userData; if (u.ring) { const k = 0.5 + 0.5 * Math.sin(w.t * 2.2); u.ring.material.opacity = 0.45 + 0.45 * k; u.ring.scale.setScalar(1 + 0.06 * k);
          const c = u.core; for (const h of c.halos) h.material.opacity = (0.22 + 0.22 * k) * (r.dead ? 0.3 : 1); c.beam.material.opacity = (0.08 + 0.12 * k) * (r.dead ? 0 : 1); for (const m of c.stone) m.emissiveIntensity = r.dead ? 0.05 : 0.12 + 0.3 * k; }
        continue;
      }
      // R5: a machine from the Vehicle Kit (the airship flies at its height, its rotors / wheels turning; the repair wagon)
      if (r.draw === 'vehicle') {
        w.group.visible = !r.dead; w.group.position.y = y + (w.fly || 0) * (r.dead ? Math.max(0, 1 - (w.deadT || 0) / 2) : 1); w.group.rotation.y = Math.PI - r.yaw; w.anim?.(dt, r);
        // the repair wagon's team: the settlers' wagon's two oxen in the yoke, ahead of its draw pole
        if (w.oxen) { const fx = Math.sin(r.yaw), fz = -Math.cos(r.yaw), sx = -fz, sz = fx; w.oxen.forEach((o, k) => { const off = k ? 0.75 : -0.75, ox = r.x + fx * 4.4 + sx * off, oz = r.z + fz * 4.4 + sz * off; o.group.position.set(ox, M.walkY(ox, oz), oz); o.group.rotation.y = Math.PI - r.yaw; o.group.visible = !r.dead; o.update(dt, { speed: r.moving ? 8.7 : 0 }); }); }
        continue;
      }
      const fx = Math.sin(r.yaw), fz = -Math.cos(r.yaw), sx = -fz, sz = fx;
      if (r.draw === 'wagon') {
        w.group.rotation.y = -r.yaw;
        if (w.oxen) {
          // the yoke: two oxen side by side ahead of the shaft, walking the wagon's pace
          w.oxen.forEach((o, k) => {
            const off = k ? 0.75 : -0.75, ox = r.x + fx * 4.4 + sx * off, oz = r.z + fz * 4.4 + sz * off;
            o.group.position.set(ox, M.walkY(ox, oz), oz); o.group.rotation.y = Math.PI - r.yaw;
            o.update(dt, { speed: r.moving ? 8.7 : 0 });
          });
          const s = w.team[0];
          if (s) { s.x = s.px = r.x + fx * 4.2 + sx * 1.9; s.z = s.pz = r.z + fz * 4.2 + sz * 1.9; s.yaw = Math.PI - r.yaw; const act = r.moving ? 2 : 0; if (s.act !== act) { s.act = act; s.actT = units.battle.time; } }
        } else {
          // (while the oxen load, or without the Fauna Kit) two settlers pull at the shaft's bar
          w.team.forEach((s, k) => {
            const off = k ? 0.5 : -0.5;
            s.x = s.px = r.x + fx * 3.3 + sx * off; s.z = s.pz = r.z + fz * 3.3 + sz * off;
            s.yaw = Math.PI - r.yaw;
            const act = r.moving ? 2 : 0;
            if (s.act !== act) { s.act = act; s.actT = units.battle.time; }
          });
        }
      } else {
        // a siege engine: thrown toward +x in the kit's frame → its unit's facing; two crew at the back, pushing or loading
        w.group.rotation.y = Math.PI / 2 - r.yaw;
        w.group.visible = !r.dead;
        w.team.forEach((s, k) => {
          const off = k ? 0.9 : -0.9;
          s.x = s.px = r.x - fx * 2.2 + sx * off; s.z = s.pz = r.z - fz * 2.2 + sz * off;
          s.yaw = Math.PI - r.yaw;
          const act = r.dead ? 5 : r.moving ? 1 : r.fight ? 3 : 0;
          if (s.act !== act) { s.act = act; s.actT = units.battle.time; }
        });
      }
    }
  }

  function update(dt, camera) {
    // a couple of chunks a frame, a moment after the last change (a dragged wall rebuilds once, not per piece)
    if (dirty.size && performance.now() - dirtyAt > 120) {
      let n = 0;
      for (const k of dirty) { dirty.delete(k); rebuild(k); if (++n >= 2) break; }
    }
    // gate leaves swing toward their gate's state
    for (const ch of chunks.values()) for (const gt of ch.gates) {
      const b = gt.id && town.buildings.get(gt.id), want = b?.gate?.open ? 1 : 0;
      for (const L of gt.leaves) {
        if (L.share === want) continue;
        L.share = want > L.share ? Math.min(want, L.share + dt * 1.6) : Math.max(want, L.share - dt * 1.6);
        const e = L.share * L.share * (3 - 2 * L.share);
        L.mesh.rotation.y = L.closedYaw + (L.openYaw - L.closedYaw) * e;
      }
    }
    stepFalling(dt);
    drawFires(dt, camera);
    wagonsUpdate(dt, camera);
    stats.chunks = chunks.size; stats.sites = sitesUsed;
  }

  /** One building alone as a House Kit description (the ghost, the build menu's pictures): the same looks as the town. */
  function descFor(b) {
    const D = { houses: [], farms: [], markets: [], props: [], pads: [], grid: { cell, origin: [M.minX, M.minZ], style: 'palisade', walls: [], gates: [], towers: [], roads: [], surface: 'earth' }, sites: new Map() };
    const keep = sitesUsed; sitesUsed = SITE_BUDGET;           // (never a site: drawn finished)
    describe({ ...b, site: false, upgrading: null, house: b.house || (K[b.kind]?.house ? { tier: 0 } : null) }, D);
    sitesUsed = keep;
    return { seed: 3, culture: 'timber-village', houses: D.houses, farms: D.farms, markets: D.markets, props: D.props, pads: D.pads, grid: D.grid };
  }

  return {
    root, event, update, ring, chunks, town, descFor,
    /** Rebuild everything (a quality change, a test). */
    redraw() { for (const k of [...chunks.keys()]) dirty.add(k); for (const b of town.buildings.values()) dirty.add(keyOf(b)); },
    stats: () => ({ ...stats, dirty: dirty.size, falling: falling.length, machines: machines.stats() }),
    machines,
    /** where the newest fire burns ([x, z]) or null */
    fireAt: () => { let f = null; for (const v of fires.values()) f = v.at; return f; },
  };
}
