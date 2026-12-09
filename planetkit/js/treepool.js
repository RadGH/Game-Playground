// Planet Kit — one shared set of Tree Kit tree draws for the whole near ring (M3.5 "share tree instances across
// patches"). Before, every ~230 m chunk planted its own forest: each species × look × state × part was its own small
// instanced draw (2–9 trees each), and each chunk built its tree shapes again. Here every kind of tree is ONE
// instanced draw for all chunks together, and each shape is built once.
//
//   const pool = createTreePool({ THREE, wind, addFade })
//   await pool.add(chunkKey, trees, F, quality)   trees: the plan's trees + shrubs + deadwood (chunk-local x, y, z)
//                                                  F: the chunk's frame { O, E, U, S } — they arrive fading in (dither)
//   pool.show(chunkKey)                            after warming the returned meshes: they start drawing
//   pool.commit(chunkKey)                          once faded in: they join the shared draws
//   pool.remove(chunkKey)                          the chunk is gone
//   pool.update(cam)                               every frame: places the pool (relative to the camera)
//
// All chunks are drawn in ONE local frame (the anchor: the first chunk's). Two frames 2 km apart on Tellmor differ by
// 0.2° — a tree leans by that much at most, which nobody can see; the anchor moves when the camera is 3 km from it.
import { buildStoryTree, tuftAtlas, treeMaterials, treeTint, lookOf, lookSeed, stateHeight, SPECIES, QUALITY } from '../../treekit/js/kit.js';
import { BIOMES as TK_BIOMES } from '../../treekit/js/species.js';
import { getBiome } from '../../biomekit/js/plan.js';

export const seasonOfBiome = id => { const B = getBiome(id); if (!B) return null; return typeof B.trees === 'object' ? B.trees?.season : (TK_BIOMES.biomes || TK_BIOMES)[B.trees]?.season; };

const SAME_AS_MATURE = new Set(['young', 'ancient', 'giant']);

export function createTreePool({ THREE, wind = null, addFade = null }) {
  const group = new THREE.Group(); group.name = 'near trees'; group.matrixAutoUpdate = false;
  const shapes = new Map();            // 'lod|id|look|state|season' → built tree (geometries shared by every draw of it)
  const kinds = new Map();             // shape key → { parts: [[geo, mat]], meshes: [InstancedMesh] (the shared draw) }
  const chunks = new Map();            // chunk key → { items: Map(shape key → [{ m: Matrix4, tint }]), incoming: [meshes], F }
  let anchor = null, anchorAt = null;
  const stats = { kinds: 0, trees: 0, draws: 0 };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();

  async function shapeOf(key, id, look, lod, state, season, cheap) {
    if (!kinds.has(key)) {
      const mats = await treeMaterials({ cheap, wind });
      if (kinds.has(key)) return kinds.get(key);
      const t = buildStoryTree(id, { seed: lookSeed(look), lod, tufts: tuftAtlas(), state, season });
      shapes.set(key, t);
      const parts = [[t.bark, mats.barkFor(t.barkPicture), false], [t.foliage, mats.foliageFor(t), true], [t.tufts, mats.tuft.color, true]].filter(x => x[0]);
      kinds.set(key, { t, parts, meshes: [] });
    }
    return kinds.get(key);
  }
  // a chunk's frame expressed in the anchor's: chunk-local point → anchor-local point
  function chunkToAnchor(F) {
    const A = anchor, d = [F.O[0] - A.O[0], F.O[1] - A.O[1], F.O[2] - A.O[2]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return new THREE.Matrix4().set(
      dot(A.E, F.E), dot(A.E, F.U), dot(A.E, F.S), dot(A.E, d),
      dot(A.U, F.E), dot(A.U, F.U), dot(A.U, F.S), dot(A.U, d),
      dot(A.S, F.E), dot(A.S, F.U), dot(A.S, F.S), dot(A.S, d),
      0, 0, 0, 1);
  }
  function instMesh(kind, part, n) {
    const [geo, mat, leafy] = kind.parts[part];
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.name = 'tree ' + kind.t.id; m.userData.leafy = leafy; m.frustumCulled = false;
    return m;
  }
  function fill(meshes, kind, lists) {
    let n = 0;
    for (const list of lists) for (const it of list) {
      for (let k = 0; k < meshes.length; k++) { meshes[k].setMatrixAt(n, it.m); if (meshes[k].userData.leafy) meshes[k].setColorAt(n, col.setRGB(it.tint[0], it.tint[1], it.tint[2])); }
      n++;
    }
    for (const m of meshes) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    return n;
  }
  /** The shared draw of one kind of tree: every committed chunk's trees of it. */
  function rebuildKind(key) {
    const kind = kinds.get(key); if (!kind) return;
    const lists = []; let total = 0;
    for (const c of chunks.values()) if (c.committed) { const l = c.items.get(key); if (l) { lists.push(l); total += l.length; } }
    if (!total) { for (const m of kind.meshes) { m.removeFromParent(); m.dispose(); } kind.meshes = []; return; }
    if (!kind.meshes.length || kind.meshes[0].instanceMatrix.count < total) {
      for (const m of kind.meshes) { m.removeFromParent(); m.dispose(); }
      const cap = Math.ceil(total * 1.5) + 8;
      kind.meshes = kind.parts.map((_, k) => instMesh(kind, k, cap));
      for (const m of kind.meshes) { if (addFade) addFade(m, () => 1); group.add(m); }
    }
    fill(kind.meshes, kind, lists);
  }
  // (M6: the chunks are placed in the new anchor's frame FIRST, then the shared draws filled — it was the other way round,
  // so after the anchor moved the trees kept their old places until their kind was next rebuilt)
  function rebuildAll() { for (const c of chunks.values()) placeChunk(c); for (const key of kinds.keys()) rebuildKind(key); }
  // a chunk's trees (anchor-local matrices); incoming chunks get their own fading draws
  function placeChunk(c) {
    const T = chunkToAnchor(c.F);
    for (const list of c.items.values()) for (const it of list) it.m.multiplyMatrices(T, it.local);
    if (!c.committed) for (const { meshes, key } of c.incoming) fill(meshes, kinds.get(key), [c.items.get(key)]);
  }

  async function add(ckey, trees, F, quality = 'medium', fadeOf = () => 1, defaultSeason = 'summer') {
    const Q = QUALITY[quality] || QUALITY.medium;
    if (!anchor) { anchor = F; anchorAt = F.O.slice(); }
    const items = new Map();
    for (const t of trees) {
      // fewer kinds = fewer draws: below High one look per species, and young / ancient / giant trees use the mature shape
      // at their own height (the planted height still differs); saplings, dead and bare trees keep their own shapes
      const state0 = t.state || 'mature', state = quality !== 'high' && SAME_AS_MATURE.has(state0) ? 'mature' : state0;
      const season = t.season || seasonOfBiome(t.b) || defaultSeason;
      const look = quality === 'high' ? lookOf(t.x, t.z, Q.looks) : 0, key = `${Q.lod}|${t.id}|${look}|${state}|${season}`;
      const kind = await shapeOf(key, t.id, look, Q.lod, state, season, Q.cheap);
      const h = t.h || (SPECIES[t.id]?.size?.height ?? 10) * stateHeight(state0);
      q.setFromAxisAngle(UP, t.rot || 0); s.setScalar(h / (kind.t.scaleHeight || kind.t.height)); p.set(t.x, (t.y || 0) - 0.15, t.z);
      const local = new THREE.Matrix4().compose(p, q, s);
      (items.get(key) || items.set(key, []).get(key)).push({ local, m: new THREE.Matrix4(), tint: treeTint(t.x, t.z, 1) });
    }
    const old = chunks.get(ckey); if (old) remove(ckey);
    const c = { items, F, committed: false, incoming: [] };
    for (const key of items.keys()) {
      const kind = kinds.get(key), meshes = kind.parts.map((_, k) => instMesh(kind, k, items.get(key).length));
      for (const m of meshes) if (addFade) addFade(m, fadeOf);
      c.incoming.push({ key, meshes });
    }
    chunks.set(ckey, c);
    placeChunk(c);
    count();
    return c.incoming.flatMap(x => x.meshes);          // the caller warms their shaders, then show(ckey)
  }
  function show(ckey) { const c = chunks.get(ckey); if (c) for (const { meshes } of c.incoming) for (const m of meshes) group.add(m); count(); }
  function commit(ckey) {
    const c = chunks.get(ckey); if (!c || c.committed) return;
    c.committed = true;
    for (const { meshes } of c.incoming) for (const m of meshes) { m.removeFromParent(); m.dispose(); }
    c.incoming = [];
    for (const key of c.items.keys()) rebuildKind(key);
    count();
  }
  /** (M7) A committed chunk leaves the shared draws and gets its own fading draws again (it fades OUT over its
   *  impostors instead of vanishing at once); remove(ckey) once faded. */
  function uncommit(ckey, fadeOf) {
    const c = chunks.get(ckey); if (!c || !c.committed) return;
    c.committed = false;
    for (const key of c.items.keys()) {
      const kind = kinds.get(key), meshes = kind.parts.map((_, k) => instMesh(kind, k, c.items.get(key).length));
      for (const m of meshes) { if (addFade) addFade(m, fadeOf); group.add(m); }
      c.incoming.push({ key, meshes });
      fill(meshes, kind, [c.items.get(key)]);
    }
    for (const key of c.items.keys()) rebuildKind(key);
    count();
  }
  function remove(ckey) {
    const c = chunks.get(ckey); if (!c) return;
    chunks.delete(ckey);
    for (const { meshes } of c.incoming) for (const m of meshes) { m.removeFromParent(); m.dispose(); }
    if (c.committed) for (const key of c.items.keys()) rebuildKind(key);
    count();
  }
  /** (probe) where the first tree of a chunk stands now (planet-centred metres), as drawn: its anchor-local matrix taken
   *  through the anchor frame. A tree must never move. */
  function firstWorld(ckey) {
    const c = chunks.get(ckey); if (!c || !anchor) return null;
    for (const l of c.items.values()) {
      if (!l.length) continue;
      const e = l[0].m.elements, x = e[12], y = e[13], z = e[14], A = anchor;
      return [A.O[0] + A.E[0] * x + A.U[0] * y + A.S[0] * z, A.O[1] + A.E[1] * x + A.U[1] * y + A.S[1] * z, A.O[2] + A.E[2] * x + A.U[2] * y + A.S[2] * z];
    }
    return null;
  }
  function count() {
    stats.kinds = kinds.size; stats.trees = 0; for (const c of chunks.values()) for (const l of c.items.values()) stats.trees += l.length;
    stats.draws = group.children.length;
  }
  function update(cam) {
    if (!anchor) return;
    // move the anchor along when the camera is far from it (rare: every 3 km)
    if (Math.hypot(cam[0] - anchorAt[0], cam[1] - anchorAt[1], cam[2] - anchorAt[2]) > 3000 && chunks.size) {
      let best = null; for (const c of chunks.values()) { const d = Math.hypot(c.F.O[0] - cam[0], c.F.O[1] - cam[1], c.F.O[2] - cam[2]); if (!best || d < best.d) best = { d, F: c.F }; }
      anchor = best.F; anchorAt = best.F.O.slice(); rebuildAll();
    }
    const A = anchor;
    group.matrix.fromArray(A.matrixElements ? A.matrixElements(cam) : [A.E[0], A.E[1], A.E[2], 0, A.U[0], A.U[1], A.U[2], 0, A.S[0], A.S[1], A.S[2], 0, A.O[0] - cam[0], A.O[1] - cam[1], A.O[2] - cam[2], 1]);
    group.matrixWorldNeedsUpdate = true;
  }
  return { group, add, show, commit, uncommit, remove, update, stats, firstWorld };
}
