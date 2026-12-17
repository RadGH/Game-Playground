// R6 (2026-12-16): the streets on the kits. A theme (themes.js / themes-acts.js) queues kit pieces while it runs —
// trees (Tree Kit), rocks and plants (Biome Kit), houses, fences, lamps and yard pieces (House Kit), water (Water Kit)
// — and this file builds them after it, together with the theme's back-strip planting, verge and wildlife from
// js/render/street-kits.js:
//
//   const q = kitQueue();                       // ctx.kit: { trees, props, houses, hkProps, fences, water, bridges, walls, castles, groundAt }
//   const k = await buildKitStreet(C, themeId); // → { group, live, update(dt, t, camera), dispose(), stats }
//
// Built for a phone (R6.5): every kit draws instanced or merged (one draw per tree species / prop kind / 48 m House Kit
// chunk / water style), ONE shared Tree Kit wind for every street, and the whole static part is frozen — its matrices
// are computed once and the scene's per-frame matrix pass skips it (`matrixWorldAutoUpdate = false`). Only the wildlife
// and the water live outside the frozen group. The theme's own code pieces stay for what is special to the place (the
// bell tower, the quay, the wyrm's spine), on the painted scenery material (kit.js scenery()).
import * as THREE from 'three';
import { STREET_KITS, VERGE_KINDS } from './street-kits.js';
import { rng } from './kit.js';

const ROAD_CLEAR = 3.7;           // nothing planted within this of the road's middle line (the road is ±2.9, curbs to ±3.1)
/**
 * R6b.4: nothing in front of the road may cover a fighter. The flattest view is the desktop camera (eye 4.6 m up, 15 m
 * out: js/render/view.js); the line from it to the feet of a fighter on the road's front edge (z 2.9) rises 0.38 m a
 * metre toward the camera. A piece standing at z in front stays under that line, + 0.25 m (a tuft may hide a boot,
 * never a leg); the phone camera looks down steeper, so it has more room. Behind the road (z ≤ 2.9): no limit.
 */
export const frontRoom = z => (z <= 2.9 ? Infinity : 0.25 + (z - 2.9) * 0.38);
let KITS = null;
/** The kits' doors, loaded once (dynamic, so a page that never draws a street never fetches them). */
export function loadKits() {
  KITS ||= Promise.all([
    import('../../../../biomekit/js/kit.js'), import('../../../../treekit/js/kit.js'), import('../../../../housekit/js/housekit.js'),
    import('../../../../faunakit/js/kit.js'), import('../../../../waterkit/js/kit.js'),
  ]).then(([bk, tk, hk, fk, wk]) => ({ bk, tk, hk, fk, wk }));
  return KITS;
}
const houseKits = new Map();
function houseKitFor(q, hk) { if (!houseKits.has(q)) houseKits.set(q, hk.createHouseKit({ quality: q })); return houseKits.get(q); }
let WIND = null;
/** The ONE wind every street's trees, grass and reeds lean in (Tree Kit). */
export function streetWind(tk) { return (WIND ||= tk.createWind({ strength: 0.3, gust: 0.4 })); }

// R8: an underground street's fungus and crystals glow in the dark — the Dungeon Kit's own glow paint (dungeonkit/js/
// glowpaint.js: its cavern palettes, glowing gills and crystal cores, a slow pulse), swapped onto the street's copy of
// the Biome Kit meshes (the kit's geometry and materials stay as they are for everyone else). Two materials, one shader.
let GLOW = null;
const CAVE_BAKE = [0.1, 0.16, 0.15];   // the cave's faint fill light, baked into every piece (a dungeon bakes its torches)
async function glowStreet(group, parts, updates) {
  GLOW ||= Promise.all([import('../../../../dungeonkit/js/glowpaint.js'), import('../../../../dungeonkit/js/art.js').then(m => m.loadDungeonArt())]);
  const [gp, art] = await GLOW;
  const mats = gp.glowMaterials(art, { value: 1 });
  parts.push({ dispose() { mats.fungus.dispose(); mats.crystal.dispose(); } });
  updates.push((dt, t) => gp.tickGlow(t));
  return gp.paintGlow(group, { materials: mats, bakeAt: () => CAVE_BAKE }).count;
}

// R6b: the street's own painted pieces — Ossmara's dorsal plates and the bells (models/street-pieces.glb, built in
// Blender by tools/blender/wr_pieces.py on the Dungeon Kit's atlas) and the Dungeon Kit's own pieces (chains…), drawn
// with the kit's piece material: loaded once with the kits, before a theme runs (themes use them as they build).
let PIECES = null;
export function loadStreetPieces() {
  PIECES ||= import('../../../../dungeonkit/js/art.js').then(async m => {
    const [art, mine] = await Promise.all([m.loadDungeonArt(), m.loadPieceFile(new URL('../../models/street-pieces.glb', import.meta.url).href)]);
    const unit = new Map();
    return {
      material: art.pieceMaterial({ value: 0 }),          // lit by the street's own sun, sky and lamps (no baked fire)
      has: id => mine.has(id) || art.pieces.has(id),
      geo: id => mine.get(id) || art.pieces.get(id),
      /** the piece fitted into the unit box the old code shapes filled (x and z −1..1, y −0.5..0.5), so a theme can swap
       *  a cone for it and keep its own placing numbers */
      unit(id) {
        if (!unit.has(id)) { const g = (mine.get(id) || art.pieces.get(id)).clone(); g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); g.scale(2 / z.x, 1 / z.y, 2 / z.z); unit.set(id, g); }
        return unit.get(id);
      },
    };
  });
  return PIECES;
}
/** An InstancedMesh of a painted piece (count copies), no baked fire light (`iBake` zero). */
export function pieceMesh(P, id, count, { unit = false } = {}) {
  const g = (unit ? P.unit(id) : P.geo(id)).clone();
  g.setAttribute('iBake', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
  const m = new THREE.InstancedMesh(g, P.material, count); m.name = 'piece ' + id;
  return m;
}

/** The queue a theme fills (themes.js ctxFor). */
export function kitQueue() { return { trees: [], props: [], houses: [], hkProps: [], fences: [], water: [], bridges: [], walls: [], castles: [], groundAt: null, pieces: [] }; }
/** The spec of a theme (street-kits.js), {} when it has none. */
export const kitSpec = id => STREET_KITS[id] || {};

/** A tree id from the theme's list (seeded). */
export function pickTree(C, kind = 'broad') {
  const S = C.kitSpec || {}, list = kind === 'conifer' ? [S.conifer || 'pine'] : (S.broad || ['oak']);
  return list[Math.floor(C.rand() * list.length) % list.length];
}

/**
 * Build the queued kit pieces + the theme's bands, verge and fauna. `C` is the theme context (themes.js ctxFor):
 * C.kit (the queue), C.buildings (code buildings: kept clear), C.gap (a river crossing: kept clear), C.x0 / C.x1, C.low.
 */
export async function buildKitStreet(C, themeId) {
  const { bk, tk, hk, fk, wk } = await loadKits();
  const S = kitSpec(themeId), q = C.low ? 'low' : 'medium', rand = rng(4100 + (C.seed || 1));
  const frozen = new THREE.Group(); frozen.name = 'kit street';
  const live = new THREE.Group(); live.name = 'kit street live';
  const parts = [], updates = [], stats = { trees: 0, props: 0, houses: 0, flocks: 0, water: 0 };
  const wind = streetWind(tk);
  try { wind.setFromWeather?.({ kind: S.wind || 'breezy' }); } catch { /* an unknown weather keeps the wind as it is */ }

  // 1 · houses, fences, lamps and yard pieces (House Kit) — first, so the planting keeps off them
  let hkBoxes = [];
  const Q = C.kit;
  if (Q.houses.length || Q.hkProps.length || Q.fences.length || Q.bridges.length || Q.walls.length || Q.castles.length) {
    const H = await houseKitFor(q, hk);
    // R7: House Kit footbridges / stepping stones (Fenmere); R6b: town walls + gatehouse (the Siege) and a lone castle on
    // its hill (the Kingsway) from the kit's castle builder (housekit/js/castle.js), on the theme's own ground (groundAt)
    const res = H.build({ seed: C.seed || 1, culture: S.culture || 'timber-village', houses: Q.houses, props: Q.hkProps, fences: Q.fences, bridges: Q.bridges, walls: Q.walls, castles: Q.castles },
      { chunk: 48, shadows: !C.low, ...(Q.groundAt ? { groundAt: Q.groundAt } : {}) });
    res.night(S.night || 0, 21);          // the one atlas material: every build sets its own street's night
    frozen.add(res.group); parts.push(res); hkBoxes = res.boxes || []; stats.houses = res.stats?.houses || 0;
  }
  // what the planting keeps off: the road (and the front verge's own band), code buildings, kit boxes, the river gap
  const rects = [];
  for (const b of C.buildings) rects.push([b.wall.x0 - 1.2, b.wall.x1 + 1.2, b.wall.z0 - 1.2, b.wall.z1 + 1.2]);
  for (const b of C.keepOut || []) rects.push(b);
  for (const b of hkBoxes) { const r = Math.max(b.w || 1, b.d || 1) / 2 + 1; rects.push([b.at[0] - r, b.at[0] + r, b.at[1] - r, b.at[1] + r]); }
  const blocked = (x, z) => Math.abs(z) < ROAD_CLEAR || (C.gap && x > C.gap[0] - 2.5 && x < C.gap[1] + 2.5) || rects.some(r => x > r[0] && x < r[1] && z > r[2] && z < r[3]);

  // 2 · bands + verge (Biome Kit plans: Tree Kit trees, shrubs, deadwood; Biome Kit rocks and props)
  let trees = Q.trees.filter(t => !blocked(t.x, t.z) || t.keep);
  const props = [];
  const planStrip = (id, z0, z1, density, keep, seed) => {
    const size = Math.max(6, z1 - z0), out = [];
    for (let cx = C.x0 - 10 + size / 2; cx < C.x1 + 20; cx += size) {
      try { out.push(bk.planBiome(id, { size, seed: seed + Math.round(cx), center: [cx, (z0 + z1) / 2], density, avoid: (x, z) => z < z0 || z > z1 || blocked(x, z) || !keep(x, z) })); } catch (e) { console.warn('[wyrmroad] biome', id, e?.message); return out; }
    }
    return out;
  };
  (S.bands || []).forEach((b, i) => {
    for (const P of planStrip(b.biome, b.z[0], b.z[1], b.density ?? 0.6, () => true, 300 + i * 97)) {
      if (b.trees !== false) trees.push(...P.trees, ...(C.low ? [] : P.shrubs), ...P.deadwood);
      props.push(...[...P.rocks, ...P.props].filter(p => !b.drop?.includes(p.kind)));   // a band may leave kinds out (R9.13: the Spine's far needles)
    }
  });
  // the verge: low plants and stones only, each under the fighters' line (frontRoom)
  const front = [];         // what stands in front of the road, with its drawn height (tests/render-geometry.mjs checks it)
  const fits = p => { try { const h = bk.propFootprint(p.kind, p.look ?? 0, p.size ?? 0.5).height; if (h > frontRoom(p.z)) return false; front.push({ kind: p.kind, z: p.z, h }); return true; } catch { return false; } };
  if (S.verge) for (const P of planStrip(S.verge, ROAD_CLEAR + 0.05, 7.2, 1.2, () => true, 911)) props.push(...[...P.rocks, ...P.props].filter(p => VERGE_KINDS.has(p.kind) && (p.size ?? 0.5) <= 0.9 && fits(p)));
  // the theme's own rocks and plants: a look and the measured scale for each (Biome Kit propFootprint); one in front of
  // the road is shrunk to fit under the fighters' line (R6b.4)
  for (const it of Q.props) {
    const look = it.look ?? Math.floor(rand() * 3);
    let size = it.size, F = bk.propFootprint(it.kind, look, size);
    const room = frontRoom(it.z - (F.reach || 0));
    if (F.height > room) { size *= room / F.height; F = bk.propFootprint(it.kind, look, size); }
    if (it.z > 2.9) front.push({ kind: it.kind, z: it.z - (F.reach || 0), h: F.height });
    props.push({ kind: it.kind, x: it.x, y: (it.y ?? 0) - 0.04, z: it.z, rot: it.rot ?? rand() * Math.PI * 2, size, scale: F.scale, look, tone: it.tone, b: it.b || null, solid: true });
  }
  // the theme's trees and plants in front of the road (ferns, shrubs): no taller than the fighters' line; a fallen log lies low
  trees = trees.filter(t => {
    if (t.state === 'log' || t.z <= 2.9) return true;
    const room = frontRoom(t.z - 0.6);
    if (room < 0.3) return false;
    if ((t.h ?? 1) > room) t.h = room;
    front.push({ kind: t.id, z: t.z - 0.6, h: t.h ?? 1 });
    return true;
  });
  if (S.season) for (const t of trees) t.season ||= S.season;
  // Low (phones): the street's five commonest kinds of tree only (each kind is a few draws) + the theme's own
  if (C.low) {
    const n = new Map(); for (const t of trees) n.set(t.id + '|' + (t.state || ''), (n.get(t.id + '|' + (t.state || '')) || 0) + 1);
    const keep = new Set([...n].sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0]));
    trees = trees.filter(t => t.keep || keep.has(t.id + '|' + (t.state || '')));
  }
  if (trees.length) { const f = await tk.makeForest(trees, { quality: q, wind, shadows: !C.low, vary: 0.35, looks: C.low ? 1 : 2 }); frozen.add(f.group); parts.push(f); stats.trees = trees.length; }
  if (props.length) {
    // Low (R10.3): one shape per prop kind (the kit draws one instanced mesh per kind × shape — Thornwood's verge was 16
    // draws for grass, pebbles and brambles, now 7); each piece keeps its own size, turn and colour
    const p = bk.buildProps(C.low ? props.map(it => ({ ...it, look: 0 })) : props, { quality: q, wind }); frozen.add(p.group); parts.push(p); stats.props = props.length;
    if (S.glowCave) try { stats.glowing = await glowStreet(p.group, parts, updates); } catch (e) { console.warn('[wyrmroad] glow paint', e?.message || e); }
  }

  // 3 · water (Water Kit): the theme says where (themes.js waterBody / waterSheet)
  if (Q.water.length) {
    const lowest = Math.min(...Q.water.map(w => w.level));
    const world = wk.createWaterWorld({ groundAt: (x, z) => { for (const w of Q.water) if (w.bedAt) { const y = w.bedAt(x, z); if (y != null) return y; } return lowest - 3.5; } });
    for (const w of Q.water) {
      const style = w.style || wk.styleFor(w.styleKind || w.kind, w.biome || (S.bands?.[0]?.biome) || 'meadow')?.id;
      if (w.kind === 'river') world.add({ kind: 'river', style, path: w.path, width: w.width, surface: () => w.level });
      else if (w.kind === 'lake') world.add({ kind: 'lake', style, level: w.level, shape: w.shape });
      else world.add({ kind: 'sea', style, level: w.level, bounds: w.bounds, dir: w.dir ?? Math.PI / 2 });
    }
    const view = wk.createWaterView(world, { quality: C.low ? 'low' : 'medium' });
    live.add(view.group); parts.push(view); stats.water = Q.water.length;
    const fog = new THREE.Color(C.env?.fog?.[0] || '#a0b0c0');
    updates.push(dt => view.update(dt, { sky: fog }));
  }

  // 3b · R6b: the street's still painted pieces (plates, bells, Dungeon Kit chains) — one instanced draw per kind
  //   Q.pieces: { id, at: [x, y, z], scale (number | [x, y, z]), ry, rx, rz, tint ('#rrggbb' or 0..1.2: multiplies the painting) }
  if (Q.pieces.length && C.pieces) {
    const byId = new Map();
    for (const it of Q.pieces) if (C.pieces.has(it.id)) (byId.get(it.id) || byId.set(it.id, []).get(it.id)).push(it);
    const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
    for (const [id, list] of byId) {
      const mesh = pieceMesh(C.pieces, id, list.length);
      const tint = new THREE.Color();
      list.forEach((it, i) => {
        const sc = it.scale ?? 1; M.compose(P.set(...it.at), Qt.setFromEuler(E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ')), Array.isArray(sc) ? S.set(...sc) : S.setScalar(sc)); mesh.setMatrixAt(i, M);
        if (list.some(o => o.tint != null)) mesh.setColorAt(i, typeof it.tint === 'string' ? tint.set(it.tint) : tint.setScalar(it.tint ?? 1));   // a bell's bronze, a darker casting…
      });
      mesh.castShadow = !C.low; mesh.receiveShadow = true; mesh.computeBoundingSphere();
      frozen.add(mesh); parts.push({ dispose: () => mesh.geometry.dispose() });
      stats.pieces = (stats.pieces || 0) + list.length;
    }
  }

  // 4 · wildlife (Fauna Kit): one group per ~70 m of street, behind the road (birds above it). R10.3: only the groups
  // near the camera are drawn — the kit never culls them, so every group along the street sent its five instance buffers
  // to the graphics card each frame (Thornwood: 7 groups, ~35 uploads a frame on a phone)
  const nearOnly = [];
  for (const [i, f] of (S.fauna || []).entries()) {
    for (let x = C.x0 + 20 + i * 11; x < C.x1; x += 70) {
      const area = { x, z: f.z ?? -12, r: f.r ?? 10 };
      try {
        const g = f.bird ? fk.makeFlock({ kind: f.bird, count: f.count || 6, area, quality: q, seed: 7 + i * 13 + Math.round(x), wind, ...(f.y ? { minY: f.y } : {}) })
          : fk.makeCritter(f.critter, { count: f.count || 6, area, quality: q, seed: 9 + i * 13 + Math.round(x), groundAt: () => 0 });
        live.add(g.group); parts.push(g); stats.flocks++; nearOnly.push([g.group, area]);
      } catch (e) { console.warn('[wyrmroad] fauna', f.bird || f.critter, e?.message); }
    }
  }
  if (stats.flocks) updates.push((dt, t, camera) => {
    fk.update(dt, camera);
    if (camera) for (const [g, a] of nearOnly) g.visible = Math.abs(a.x - camera.position.x) < 34 + a.r;
  });

  // the static part is frozen: matrices once, then skipped by the scene's per-frame pass (R6.5)
  frozen.updateMatrixWorld(true);
  frozen.traverse(o => { o.matrixAutoUpdate = false; });
  frozen.matrixWorldAutoUpdate = false;
  return {
    frozen, live, stats, front,
    /** the House Kit colliders = what it drew ({ kind, at, w, d, yaw, y0, y1 }): tests/render-geometry.mjs checks them */
    boxes: hkBoxes.map(b => ({ kind: b.kind, at: b.at, w: b.w, d: b.d, yaw: b.yaw || 0, y0: b.y0 ?? 0, y1: b.y1 ?? 3 })),
    update(dt, t, camera) { wind.update(dt); for (const f of updates) f(dt, t, camera); },
    dispose() { for (const p of parts) { try { p.dispose?.(); } catch { /* already gone */ } } frozen.clear(); live.clear(); },
  };
}
