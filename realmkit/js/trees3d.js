// Realm Kit — the trees, from your feet to the far hills.
//   near (a few hundred metres): the real Tree Kit trees, one instanced draw per kind of tree
//   far (to ~1.5–2 km): pictures of those same trees (baked from them once per kind) on cards that turn to face you,
//                       lit by the same sun and sky and hazed like the ground
//   beyond: the ground paints the forest canopy (js/groundmat.js uCanopyFrom)
// The workers plant every 128 m tile (js/plant.js); a tile always gets the same trees.
//
//   const trees = await createTrees({ THREE, scene, renderer, realm, pool, quality, wind, ground })   wind: Tree Kit createWind();
//                                     ground: js/terrain3d.js (the trees stand on the ground AS DRAWN at their distance)
//
// S2c (owner 2026-12-10): every tree stands on the drawn ground (the far ground is drawn on coarser lattices: each tree
// knows the drawn height at 4 / 8 / 16 / 32 m spacing and slides between them exactly as the ground pieces morph, so
// nothing floats or sinks); the real tree and its picture CROSS-FADE per tree in an overlap band (the same dither on
// both, complementary: never a moment with no tree, never a tile switching at once); the picture is the same tree
// (same species per spot, same tint, lit like the near trees); and seen from above it turns into a TOP picture (baked
// from above), so from high up trees are crowns, not edge-on lines in rings round the camera.
//   trees.update(camera, dt, env)     every frame
//   trees.stats                       { tiles, near, far, kinds }
//   trees.colliders(x, z, r) → [[x, z, radius]]   the trunks near a point (the walker steps round them; stumps too)
//
// V2 felling (2026-12-10): every tile is filtered through Tree Kit's world-edits list (treekit/js/edits.js) — a felled
// tree is skipped by the near trees, the pictures, the colliders and so the shadows; a stump of its species and trunk
// size stands there (and the felled trunk or log lies along its fall), drawn near only. An edit hides that one tree at
// once by its instance index (near: its matrix scaled to 0; far: its card's size 0) without refilling any tile.
//   trees.edits                     the list (save it: edits.toJSON(); load: createTrees({ edits: createTreeEdits(json) }))
//   trees.find(x, z, r) → tree      the nearest standing tree whose trunk is within r of (x, z): { id, species, x, y, z, h, … }
//   trees.chop(id, { power, from }) → { hp, max, felled, fallDir }   (Tree Kit createFelling: chips, shake, the fall)
//   trees.impact(id, { mass, speed, dir }) → { broken, fallDir, energyLeft }   a vehicle's hit (Drive Kit calls it)
//   trees.perchesNear(x, z, r, { per, max }) → [{ x, y, z }]   S7: on top of the leaves (Tree Kit crownPerches)
//   trees.near(x, z, r) → [{ x, z, r, id, soft, h, y }]   standing trunks for Drive Kit (soft: saplings and bushes,
//                                   flattened); S3c wildlife perches birds on their crowns and shelters herds under them
//   trees.fx                        Tree Kit createFallFx (falls, leaves, chips)
//
// Lag report #319 (owner, 2026-12-12: "trees 1594 ms", "tree picture bake … 120-340 ms", "trees 643 ms" on switching
// to walk): nothing heavy happens all at once any more —
//   * a kind's Tree Kit shape is built from a queue, about one a frame (a kind is queued as soon as a tile far away
//     brings it, so it is ready long before it comes near; a kind wanted near now goes to the front). Until it is built
//     that kind is simply not drawn near (its picture still is, further out).
//   * a picture bake compiles its shaders off to the side (KHR_parallel_shader_compile) and draws only when they are
//     ready (and the kind's leaf pictures are painted): up to ~3 ms of bakes a frame, never a shader built mid-frame.
//   * every tile packs its trees once when it arrives (far cards: position, size, tint, drawn ground; near: matrices +
//     tints per kind), so refilling the near trees and the far cards is copying, not maths per tree; refills that only
//     add tiles at the edge wait a few frames and come together.
import { AIR_GLSL } from './groundmat.js';
import { isShrub } from './plant.js';
import { note } from './lagnote.js';

const TILE = 128;
/** Median drawn trunk radius / tree height ~0.5 m up over the Tree Kit species (drivekit/tools/trunk-fit.mjs). */
export const TRUNK_PER_H = 0.034;
/** The drawn ground under a tree at distance d (its offsets at 4 / 8 / 16 / 32 m spacing in aDrawn), slid between levels
 *  exactly as the ground shader slides (uRkLv[i] = spacing index: -1 its own foot / 0..3, morph start, morph end). */
export const DRAWN_GLSL = /* glsl */`
uniform vec4 uRkLv[6]; uniform vec2 uRkFade;
float rkPick(vec4 dh, float k) { return k < -0.5 ? 0.0 : k < 0.5 ? dh.x : k < 1.5 ? dh.y : k < 2.5 ? dh.z : dh.w; }
float rkDrawn(vec4 dh, float d) {
  for (int i = 0; i < 6; i++) {
    vec4 L = uRkLv[i];
    if (d < L.z || i == 5) { float m = clamp((d - L.y) / max(1.0, L.z - L.y), 0.0, 1.0); return mix(rkPick(dh, L.x), rkPick(dh, L.x + 1.0), m); }
  }
  return dh.w;
}`;
/** One screen dither shared by the near trees and the pictures: the near tree draws where it is ≥ the picture's share,
 *  the picture where it is below — complementary, so in the overlap band every pixel shows exactly one of them. */
export const DITHER_GLSL = /* glsl */`
float rkDither() { return fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453); }`;
// (C3) the tree zones: the tint and its share at this tree's own spot (its instance origin), passed to the fragment
const ZONE_PARS = /* glsl */`uniform vec4 uTzA[4]; uniform vec4 uTzB[4]; uniform float uTzN; varying vec4 vRkZone;`;
const ZONE_VERTEX = /* glsl */`
  vRkZone = vec4(0.0);
#ifdef USE_INSTANCING
  {
    vec2 tzO = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uTzN) break;
      float k = (1.0 - smoothstep(uTzA[i].w - uTzA[i].z, uTzA[i].w, length(tzO - uTzA[i].xy))) * uTzB[i].w;
      if (k > vRkZone.w) vRkZone = vec4(uTzB[i].rgb, k);
    }
  }
#endif
`;
const NEAR_PROJECT = /* glsl */`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  vec4 rkO = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float rkD = distance(rkO.xyz, cameraPosition);
  // R6: shrubs (js/plant.js SHRUB_FLAG on aDrawn.w) thin out with distance, each at its own distance between ~0.24 and
  // ~0.68 of the near ring (thick round you, sparse by the time the trees turn to pictures); past it, not drawn at all
  float rkShrub = step(2048.0, aDrawn.w);
  vec4 rkDh = aDrawn; rkDh.w -= 4096.0 * rkShrub;
  mvPosition = instanceMatrix * mvPosition;
  mvPosition.y += rkDrawn(rkDh, rkD);
  vRkNear = smoothstep(uRkFade.x, uRkFade.y, rkD);
  if (rkShrub > 0.5) {
    vec2 rkC = mod(floor(rkO.xz * 0.5), 997.0);
    float rkCut = uRkFade.x * mix(0.35, 1.0, fract(sin(dot(rkC, vec2(12.9898, 78.233))) * 43758.5453));
    vRkNear = max(vRkNear, smoothstep(rkCut - 5.0, rkCut + 5.0, rkD));
  }
#else
  vRkNear = 0.0;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
#ifdef USE_INSTANCING
  if (vRkNear > 0.999) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // wholly faded: off screen, no pixels
#endif`;
const RING = { low: { near: 170, far: 950 }, medium: { near: 250, far: 1500 }, high: { near: 340, far: 2100 } };

export async function createTrees({ THREE, scene, renderer, realm, pool, quality = 'medium', shadows = false, shrubShadows = true, wind = null, ground = null, edits = null, lie = 'felled' }) {
  // (Far Wilds C3: shrubShadows false — heather, gorse, juniper… cast no sun shadow: a thousand knee-high bushes a kind in the
  // shadow pass cost a phone more than they show; Low shadows)
  const R = RING[quality] || RING.medium;
  // the near trees fade out and the pictures fade in over the same band (F0 → F1)
  const F0 = R.near * 0.68, F1 = R.near * 0.95, NEAR_TILE = R.near + TILE * 0.75;
  const shared = { uRkLv: { value: Array.from({ length: 6 }, () => new THREE.Vector4(-1, 1e9, 2e9, 0)) }, uRkFade: { value: new THREE.Vector2(F0, F1) },
    // (Far Wilds C3, 2026-12-28: "trees inside a corruption front stay green") tree zones (trees.setZones): up to 4 discs
    // where the near trees take a tint — A = (x, z, edge m, radius), B = (colour, share)
    uTzA: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uTzB: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uTzN: { value: 0 } };
  function setLevels() {
    if (!ground?.levels) return;
    const L = ground.levels(), v = shared.uRkLv.value;
    for (let i = 0; i < 6; i++) { const l = L[Math.min(i, L.length - 1)]; const k = l.s <= 2.5 ? -1 : Math.min(3, Math.round(Math.log2(l.s / 4))); v[i].set(k, l.start, i < L.length ? l.end : 1e9, 0); }
  }
  setLevels();
  // near trees: the Tree Kit materials get the drawn-ground slide and the fade (instanced draws only: the bake is not)
  const patched = new WeakSet();
  function patchNear(mat) {
    if (!mat || patched.has(mat)) return; patched.add(mat);
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(mat, sh, r);
      Object.assign(sh.uniforms, shared);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + DRAWN_GLSL + '\nvarying float vRkNear;\n' + ZONE_PARS + '\n#ifdef USE_INSTANCING\nattribute vec4 aDrawn;\n#endif')
        .replace('#include <project_vertex>', NEAR_PROJECT + ZONE_VERTEX);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRkNear;\nvarying vec4 vRkZone;\n' + DITHER_GLSL)
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vRkZone.rgb * 1.8, vRkZone.w);')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (rkDither() < vRkNear) discard;');
    };
    const k0 = mat.customProgramCacheKey?.bind(mat);
    mat.customProgramCacheKey = () => (k0 ? k0() : '') + '|rk-drawn';
    mat.needsUpdate = true;
  }
  const TK = await import('../../treekit/js/kit.js');
  TK.configureTufts({ worker: true });            // #319: a new leaf kind is painted in a worker (it was a 50-160 ms stop)
  const mats = await TK.treeMaterials({ cheap: quality === 'low', wind });       // the ONE wind (shared with the ground cover)
  const lod = quality === 'high' ? 0 : quality === 'medium' ? 1 : 2;
  const group = new THREE.Group(); group.name = 'trees'; scene.add(group);
  const tiles = new Map();                        // 'tx:tz' → { trees: Float32Array, kinds: [global kind index] } | 'pending'
  const kinds = [], kindIx = new Map();           // global kind list: { key, id, state, season, shape?, meshes?, imp? }
  const stats = { tiles: 0, near: 0, far: 0, kinds: 0, felled: 0, stumps: 0, replanted: 0 };
  edits ||= TK.createTreeEdits();
  const globalKind = key => { let k = kindIx.get(key); if (k === undefined) { const [id, state, season] = key.split('|'); k = kinds.length; kindIx.set(key, k); const K = { key, id, state, season }; kinds.push(K); wantShape(K); } return k; };
  // #319: shapes built from a queue (see the top); `soon` puts a kind wanted near right now at the front
  const shapeQueue = [];
  function wantShape(K, soon = false) {
    if (K.shape) return;
    if (!K.queued) { K.queued = true; if (soon) shapeQueue.unshift(K); else shapeQueue.push(K); }
    else if (soon && shapeQueue[0] !== K) { const i = shapeQueue.indexOf(K); if (i > 0) { shapeQueue.splice(i, 1); shapeQueue.unshift(K); } }
  }
  /** Build queued shapes for up to `ms` this frame (at least one when `one`). → true when one was built. */
  function buildShapes(ms, one = true) {
    const t0 = performance.now(); let n = 0;
    while (shapeQueue.length && (one && n === 0 || performance.now() - t0 < ms)) {
      const K = shapeQueue.shift(); if (K.shape) continue;
      const t1 = performance.now(); shapeOf(K); n++;
      const d = performance.now() - t1; if (d > 12) note('tree shape ' + K.id + ' ' + Math.round(d) + ' ms');
    }
    return n > 0;
  }

  // ------------------------------------------------------------ the real trees (near)
  function shapeOf(K) {
    if (!K.shape) {
      const t = TK.buildStoryTree(K.id, { seed: TK.lookSeed(0), lod, tufts: TK.tuftAtlas(), state: K.state, season: K.season });
      const parts = [[t.bark, mats.barkFor(t.barkPicture), false], [t.foliage, mats.foliageFor(t), true], [t.tufts, mats.tuft.color, true]].filter(x => x[0]);
      for (const p of parts) patchNear(p[1]);
      K.shape = { t, parts, unit: t.scaleHeight || t.height || 10 };
    }
    return K.shape;
  }
  /** R6 (owner: "vehicles get stuck inside trees"): a trunk's radius AS DRAWN, ~0.4 m up (Tree Kit trunkRadiusAt at
   *  this tree's scale) — the old h × 0.022 guess was 1.5–7× too thin (oak at 20 m: 0.44 m post, 0.77 m drawn; baobab
   *  3.2 m), so vehicles and the walker went half into the bark. Kinds not built yet use the median ratio (0.034). */
  function trunkOf(K, h) {
    const S = K.shape;
    if (!S?.t?.plan) return Math.max(0.25, h * TRUNK_PER_H);
    const s = h / S.unit;
    return Math.max(0.2, TK.trunkRadiusAt(S.t.plan, 0.4 / s) * s);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  /** One tile's near trees of one kind packed once (matrices, leaf tints, drawn ground; felled trees left out). */
  function packNear(T, k) {
    T.nearPack ||= new Map();
    let p = T.nearPack.get(k);
    if (p) return p;
    const K = kinds[k], S = K.shape, a = T.trees, idx = [];
    for (let o = 0, i = 0; o < a.length; o += 6, i++) if (!T.cut[i] && T.kinds[a[o + 5]] === k) idx.push(i);
    const n = idx.length, M = new Float32Array(n * 16), C = new Float32Array(n * 3), D = new Float32Array(n * 4);
    for (let j = 0; j < n; j++) {
      const o = idx[j] * 6;
      q.setFromAxisAngle(UP, a[o + 4]); sc.setScalar(a[o + 3] / S.unit); ps.set(a[o], a[o + 1] - 0.15, a[o + 2]);
      m4.compose(ps, q, sc).toArray(M, j * 16);
      const tint = TK.treeTint(a[o], a[o + 2], 1); C[j * 3] = tint[0]; C[j * 3 + 1] = tint[1]; C[j * 3 + 2] = tint[2];
      if (T.drawn) D.set(T.drawn.subarray(idx[j] * 4, idx[j] * 4 + 4), j * 4);
    }
    p = { idx: Int32Array.from(idx), M, C, D };
    T.nearPack.set(k, p);
    return p;
  }
  // (Far Wilds C4: a kind with nobody near is hidden, not only emptied: an empty instanced mesh was still walked, sorted
  // and bound each frame and in the shadow pass — one more for every kind met on a long journey)
  function fillNear(nearKeys) {
    const per = new Map();                         // global kind → [tile]
    for (const key of nearKeys) {
      const T = tiles.get(key); if (!T || T === 'pending') continue;
      T.nearIx.fill(-1);
      for (const k of T.kindSet) (per.get(k) || per.set(k, []).get(k)).push(T);
    }
    let n = 0;
    for (const [k, K] of kinds.entries()) {
      const list = per.get(k);
      if (!list || !K.shape) { if (list) wantShape(K, true); if (K.meshes) for (const m of K.meshes) { m.count = 0; m.visible = false; } continue; }
      const packs = list.map(T => packNear(T, k));
      const count = packs.reduce((t, p) => t + p.idx.length, 0);
      if (!count) { if (K.meshes) for (const m of K.meshes) { m.count = 0; m.visible = false; } continue; }
      const S = K.shape;
      if (!K.meshes || K.meshes[0].instanceMatrix.count < count) {
        if (K.meshes) for (const m of K.meshes) { m.removeFromParent(); m.dispose(); }
        const cap = Math.ceil(count * 1.4) + 16;
        K.drawn = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
        K.meshes = S.parts.map(([g, m, leafy]) => { g.setAttribute('aDrawn', K.drawn); const im = new THREE.InstancedMesh(g, m, cap); im.frustumCulled = false; im.castShadow = im.receiveShadow = shadows; if (!shrubShadows && (/bush|fern/.test(K.id) || (K.shrub ??= isShrub(K.id)))) im.castShadow = false; im.userData.leafy = leafy; im.name = 'tree ' + K.id; if (leafy) im.setColorAt(0, col.setRGB(1, 1, 1)); group.add(im); return im; });
      }
      let i = 0;
      for (let t = 0; t < list.length; t++) {
        const T = list[t], p = packs[t], c = p.idx.length;
        for (const m of K.meshes) { m.instanceMatrix.array.set(p.M, i * 16); if (m.userData.leafy) m.instanceColor.array.set(p.C, i * 3); }
        K.drawn.array.set(p.D, i * 4);
        for (let j = 0; j < c; j++) T.nearIx[p.idx[j]] = i + j;
        i += c;
      }
      for (const m of K.meshes) { m.count = count; m.visible = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      K.drawn.needsUpdate = true;
      n += count;
    }
    stats.near = n;
  }

  // ------------------------------------------------------------ the far trees: baked pictures
  // each kind is baked twice into two atlases with the same layout: from the side (a card turning to face you) and from
  // straight above (a flat card at crown height, turned with the tree); the two cross-fade by how steeply you look down
  const CELL = quality === 'low' ? 128 : 256, COLS = 8, ROWS = 8, MAXK = COLS * ROWS;
  const mkRT = () => { const t = new THREE.WebGLRenderTarget(CELL * COLS, CELL * ROWS, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); t.texture.colorSpace = THREE.SRGBColorSpace; t.texture.anisotropy = 4; return t; };
  const rt = mkRT(), rtTop = mkRT();
  const bakeScene = new THREE.Scene(); bakeScene.add(new THREE.AmbientLight(0xffffff, Math.PI));
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  // #319 ("shader held tree cypress_italian / fern_clump", a 0.6 s render on switching to walk): every material a near
  // tree or a picture bake can use — the four barks, leaf cards, frond cards, tufts — stands in the tree group as an
  // invisible one-instance stand-in from the start, so the loading screen's warm-up (js/warm.js) builds their screen and
  // shadow shaders; dropWarm() removes them once that is done. The bake's own forms (plain meshes into the picture
  // atlas) are built here, off to the side.
  const warmParts = [...TK.BARK_PICTURES.map(p => [mats.barkFor(p), false]), [mats.leaf, true], [mats.card, true], [mats.tuft.color, true]];
  const warmBox = new THREE.BoxGeometry(0.01, 0.01, 0.01); warmBox.setAttribute('aDrawn', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
  const warmGroup = new THREE.Group(); warmGroup.name = 'trees (shader warm-up)';
  for (const [m, leafy] of warmParts) {
    patchNear(m);
    const im = new THREE.InstancedMesh(warmBox, m, 1); im.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); im.frustumCulled = false;
    im.castShadow = im.receiveShadow = shadows; if (leafy) im.setColorAt(0, new THREE.Color(1, 1, 1));
    warmGroup.add(im);
  }
  group.add(warmGroup);
  try {
    const warmBake = warmParts.map(([m]) => { const me = new THREE.Mesh(warmBox, m); me.frustumCulled = false; bakeScene.add(me); return me; });
    const prevT = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.compile(bakeScene, ortho); renderer.setRenderTarget(prevT);
    for (const me of warmBake) bakeScene.remove(me);
  } catch (e) { console.warn('realmkit trees bake warm-up', e?.message || e); }
  const kRect = Array.from({ length: MAXK }, () => new THREE.Vector4(0, 0, 0, 0));
  const kSize = Array.from({ length: MAXK }, () => new THREE.Vector4(1, 0, 1, 0.8));      // side size, side bottom, top size, top height (tree heights)
  let baked = 0;
  const bakeQueue = [];
  function shoot(target, cx, cy) {
    const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
    target.viewport.set(cx * CELL, cy * CELL, CELL, CELL); target.scissor.set(cx * CELL, cy * CELL, CELL, CELL); target.scissorTest = true;
    // cleared to the mean leaf green with no alpha: the edges' mip levels bleed into green, not black
    renderer.setRenderTarget(target); renderer.setClearColor(new THREE.Color(0.2, 0.26, 0.14), 0); renderer.clear(true, true, false);
    renderer.render(bakeScene, ortho);
    renderer.setRenderTarget(prevT); renderer.setClearColor(prevC, prevA); target.scissorTest = false;
  }
  // #319: a bake compiles its shaders off to the side first (into the atlas's own target: the program three asks for
  // there), then draws when they are ready — one kind at a time, its shape built from the queue first
  let baking = null;
  function startBake(K) {
    if (baked >= MAXK) { K.imp = -2; return true; }
    if (!K.shape) { wantShape(K, true); return false; }
    if (TK.tuftAtlas().pending) return false;       // its leaves are still being painted (a worker): bake after
    const S = K.shape;
    const meshes = S.parts.map(([g, m]) => { const me = new THREE.Mesh(g, m); me.frustumCulled = false; bakeScene.add(me); return me; });
    const prev = renderer.getRenderTarget();
    let progs = [];
    try {
      renderer.setRenderTarget(rt);
      const mats = renderer.compile(bakeScene, ortho);
      progs = [...mats].map(m => renderer.properties.get(m)?.currentProgram).filter(Boolean);
    } catch { progs = []; } finally { renderer.setRenderTarget(prev); }
    baking = { K, meshes, progs, t0: performance.now() };
    return true;
  }
  function bakeReady() {
    if (!baking) return false;
    if (performance.now() - baking.t0 > 8000) return true;          // a driver that never says "ready": draw anyway
    try { return baking.progs.every(p => !p.isReady || p.isReady()); } catch { return true; }
  }
  function bake(K) {
    note('tree picture bake ' + K.id);
    const S = shapeOf(K);
    const box = new THREE.Box3();
    for (const [g] of S.parts) { g.computeBoundingBox(); box.union(g.boundingBox); }
    const pad = S.t.tufts?.attributes?.aSize ? Math.max(...S.t.tufts.attributes.aSize.array) * 0.6 : 0;
    const rx = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) + pad, y1 = box.max.y + pad, y0 = Math.min(0, box.min.y);
    const side = Math.max(y1 - y0, rx * 2) * 1.04, ym = y0 + side / 2;
    const meshes = baking?.K === K ? baking.meshes : S.parts.map(([g, m]) => { const me = new THREE.Mesh(g, m); me.frustumCulled = false; bakeScene.add(me); return me; });
    baking = null;
    const idx = baked++, cx = idx % COLS, cy = Math.floor(idx / COLS);
    ortho.left = -side / 2; ortho.right = side / 2; ortho.top = side / 2; ortho.bottom = -side / 2; ortho.near = 0.1; ortho.far = 400; ortho.up.set(0, 1, 0); ortho.updateProjectionMatrix();
    ortho.position.set(0, ym, 200); ortho.lookAt(0, ym, 0); ortho.updateMatrixWorld();
    shoot(rt, cx, cy);
    // from straight above: screen right = +x, screen up = −z
    const top = rx * 2 * 1.04;
    ortho.left = -top / 2; ortho.right = top / 2; ortho.top = top / 2; ortho.bottom = -top / 2; ortho.far = y1 - y0 + 400; ortho.updateProjectionMatrix();
    ortho.up.set(0, 0, -1); ortho.position.set(0, y1 + 200, 0); ortho.lookAt(0, 0, 0); ortho.updateMatrixWorld();
    shoot(rtTop, cx, cy);
    ortho.up.set(0, 1, 0);
    for (const me of meshes) bakeScene.remove(me);
    const e = 0.5 / (CELL * COLS);
    kRect[idx].set(cx / COLS + e, cy / ROWS + e, (cx + 1) / COLS - e, (cy + 1) / ROWS - e);
    // the crown's middle height for the top card: between the widest part and the top
    kSize[idx].set(side / S.unit, (ym - side / 2) / S.unit, top / S.unit, Math.max(0.3, (y1 * 0.78 + y0 * 0.22)) / S.unit);
    K.imp = idx; bakeVer++;
  }
  const impUniforms = {
    uAtlas: { value: rt.texture }, uRect: { value: kRect }, uSize: { value: kSize }, uFar: { value: new THREE.Vector2(R.far * 0.88, R.far) },
    uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uSkyCol: { value: new THREE.Color() }, uGroundCol: { value: new THREE.Color() },
    uHazeCol: { value: new THREE.Color() }, uHazeSun: { value: new THREE.Color() }, uHazeDensity: { value: 0 }, uHazeFall: { value: 0 }, uCamPos: { value: new THREE.Vector3() }, uFog: { value: new THREE.Vector4() },
    uTreeSnow: wind?.uniforms?.uTreeSnow || { value: new THREE.Vector4() },
    ...shared,
  };
  const impVS = top => /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${DRAWN_GLSL}
attribute vec4 aPos; attribute vec4 aInfo; attribute vec4 aDrawn;
uniform vec4 uRect[${MAXK}]; uniform vec4 uSize[${MAXK}]; uniform vec3 uCamPos; uniform vec2 uFar;
varying vec2 vUv; varying vec3 vWorld; varying vec2 vWin; varying vec3 vTint; varying float vSnowH;
void main() {
  vSnowH = ${top ? '1.0' : 'position.y'};
  int k = int(aInfo.y + 0.5);
  vec4 sz = uSize[k];
  float d = length(aPos.xyz - uCamPos);
  vec3 base = aPos.xyz; base.y += rkDrawn(aDrawn, d);
  // how much of this tree is its picture (the near tree has the rest: js/trees3d.js NEAR_PROJECT), and how much of the
  // picture is seen from above: steeper than ~25° the top picture takes over, fully past ~50°
  float fin = smoothstep(uRkFade.x, uRkFade.y, d) * (1.0 - smoothstep(uFar.x, uFar.y, d));
  float el = (uCamPos.y - (base.y + aPos.w * sz.w)) / max(1.0, length(aPos.xz - uCamPos.xz));
  float wTop = smoothstep(0.45, 1.2, el);
  vec4 r = uRect[k];
  vec3 p;
  ${top ? `vWin = vec2(fin * (1.0 - wTop), fin);
  float W = aPos.w * sz.z, c = cos(aInfo.x), s = sin(aInfo.x);
  vec2 o = position.xz * W;
  p = base + vec3(o.x * c + o.y * s, aPos.w * sz.w, -o.x * s + o.y * c);
  vUv = vec2(mix(r.x, r.z, position.x + 0.5), mix(r.y, r.w, 0.5 - position.z));` : `vWin = vec2(0.0, fin * (1.0 - wTop));
  float W = aPos.w * sz.x;
  vec3 toCam = uCamPos - base; toCam.y = 0.0;
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), normalize(toCam + vec3(1e-4, 0.0, 0.0))));
  p = base + right * position.x * W + vec3(0.0, position.y * W + aPos.w * sz.y, 0.0);
  vUv = vec2(mix(r.x, r.z, position.x + 0.5), mix(r.y, r.w, position.y));`}
  vTint = vec3((1.0 + aInfo.z) * (1.0 + aInfo.w), 1.0 + aInfo.z, (1.0 + aInfo.z) * (1.0 - aInfo.w * 1.2));
  vWorld = p;
  gl_Position = vWin.y - vWin.x < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
  #include <logdepthbuf_vertex>
}`;
  const impFS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uAtlas;
${AIR_GLSL}
${DITHER_GLSL}
varying vec2 vUv; varying vec3 vWorld; varying vec2 vWin; varying vec3 vTint; varying float vSnowH;
uniform vec4 uTreeSnow;
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(uAtlas, vUv);
  // dithered in and out (no sorting), on the same dither as the near trees: each pixel is the tree or its picture
  float n = rkDither();
  if (t.a < 0.42 || n < vWin.x || n >= vWin.y) discard;
  // lit like the near trees (Tree Kit materials: sun × its share on a leafy crown + the sky light, over π), tinted the
  // same per tree (Tree Kit treeTint)
  vec3 alb = t.rgb * vTint;
  // snow on the crown, as much as the near tree shows from here (Tree Kit wind.js SNOW_FRAGMENT; uTreeSnow.w 0: none)
  alb = mix(alb, vec3(0.86, 0.9, 0.97) * (0.72 + dot(alb, vec3(0.3, 0.59, 0.11)) * 0.9), uTreeSnow.w * smoothstep(0.04, 0.5, uTreeSnow.x) * (0.5 + 0.35 * smoothstep(0.1, 0.9, vSnowH)));
  vec3 col = alb * (uSunCol * (0.3 + 0.25 * max(uSunDir.y, 0.0)) + mix(uGroundCol, uSkyCol, 0.7)) / 3.14159;
  col = applyAir(col, vWorld);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
  const impMat = new THREE.ShaderMaterial({ uniforms: impUniforms, vertexShader: impVS(false), fragmentShader: impFS });
  const topMat = new THREE.ShaderMaterial({ uniforms: { ...impUniforms, uAtlas: { value: rtTop.texture } }, vertexShader: impVS(true), fragmentShader: impFS });
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
  const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
  let farMesh = null, topMesh = null, farCap = 0, bakeVer = 0;
  /** One tile's far cards packed once (felled trees and shrubs left out): position + size, turn + tint, drawn ground. */
  function packFar(T) {
    const a = T.trees, n = a.length / 6;
    const P = new Float32Array(n * 4), I = new Float32Array(n * 4), D = new Float32Array(n * 4), src = new Int32Array(n), gk = new Int32Array(n);
    let m = 0;
    for (let o = 0, i = 0; o < a.length; o += 6, i++) {
      if (T.cut[i]) continue;
      const k = T.kinds[a[o + 5]], K = kinds[k];
      if (K.shrub ??= isShrub(K.id)) continue;                 // shrubs: near only (too small for the far cards)
      P[m * 4] = a[o]; P[m * 4 + 1] = a[o + 1] - 0.2; P[m * 4 + 2] = a[o + 2]; P[m * 4 + 3] = a[o + 3];
      const tint = TK.treeTint(a[o], a[o + 2], 1);         // [r, g, b] = (1+lit)(1+warm), (1+lit), (1+lit)(1−1.2 warm)
      I[m * 4] = a[o + 4]; I[m * 4 + 1] = -1; I[m * 4 + 2] = tint[1] - 1; I[m * 4 + 3] = tint[0] / tint[1] - 1;
      if (T.drawn) D.set(T.drawn.subarray(i * 4, i * 4 + 4), m * 4);
      src[m] = i; gk[m] = k; m++;
    }
    T.far = { n: m, P, I, D, src, gk, ver: -1, all: false };
    return T.far;
  }
  /** Its cards' picture numbers (K.imp) brought up to date after bakes; kinds not baked yet are queued for one. */
  function farImps(F) {
    if (F.ver === bakeVer) return;
    let all = true;
    for (let j = 0; j < F.n; j++) {
      const K = kinds[F.gk[j]];
      if (K.imp === undefined) { K.imp = -1; bakeQueue.push(K); }
      F.I[j * 4 + 1] = K.imp; if (K.imp < 0) all = false;
    }
    F.ver = bakeVer; F.all = all;
  }
  function fillFar(keys, cx, cz) {
    let total = 0;
    for (const key of keys) { const T = tiles.get(key); if (T && T !== 'pending') total += T.trees.length / 6; }
    if (!farMesh || farCap < total) {
      if (farMesh) { farMesh.removeFromParent(); farMesh.geometry.dispose(); topMesh.removeFromParent(); topMesh.geometry.dispose(); }
      farCap = Math.ceil(total * 1.3) + 256;
      const aPos = new THREE.InstancedBufferAttribute(new Float32Array(farCap * 4), 4), aInfo = new THREE.InstancedBufferAttribute(new Float32Array(farCap * 4), 4), aDrawn = new THREE.InstancedBufferAttribute(new Float32Array(farCap * 4), 4);
      const mk = (geo, mat, name) => {
        const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.getAttribute('position'));
        g.setAttribute('aPos', aPos); g.setAttribute('aInfo', aInfo); g.setAttribute('aDrawn', aDrawn);
        const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.name = name; group.add(m); return m;
      };
      farMesh = mk(quad, impMat, 'far trees'); topMesh = mk(flat, topMat, 'far trees from above');
    }
    const g = farMesh.geometry, P = g.getAttribute('aPos'), I = g.getAttribute('aInfo'), D = g.getAttribute('aDrawn');
    const PA = P.array, IA = I.array, DA = D.array;
    const skip = F0 - 160;            // well inside the near ring: never a picture there
    const clear = skip + TILE * 0.71;  // a tile whose middle is this far is wholly outside it
    let n = 0;
    for (const key of keys) {
      const T = tiles.get(key); if (!T || T === 'pending') continue;
      const F = T.far || packFar(T);
      farImps(F);
      T.farIx.fill(-1);
      if (!F.n) continue;
      const [ti, tj] = T.ij;
      const whole = F.all && Math.hypot((ti + 0.5) * TILE - cx, (tj + 0.5) * TILE - cz) > clear;
      if (whole) {
        // the whole tile at once
        PA.set(F.P.subarray(0, F.n * 4), n * 4); IA.set(F.I.subarray(0, F.n * 4), n * 4); DA.set(F.D.subarray(0, F.n * 4), n * 4);
        for (let j = 0; j < F.n; j++) T.farIx[F.src[j]] = n + j;
        n += F.n;
        continue;
      }
      for (let j = 0; j < F.n; j++) {
        if (F.I[j * 4 + 1] < 0) continue;
        if (Math.hypot(F.P[j * 4] - cx, F.P[j * 4 + 2] - cz) < skip) continue;
        const s4 = j * 4, d4 = n * 4;
        PA[d4] = F.P[s4]; PA[d4 + 1] = F.P[s4 + 1]; PA[d4 + 2] = F.P[s4 + 2]; PA[d4 + 3] = F.P[s4 + 3];
        IA[d4] = F.I[s4]; IA[d4 + 1] = F.I[s4 + 1]; IA[d4 + 2] = F.I[s4 + 2]; IA[d4 + 3] = F.I[s4 + 3];
        DA[d4] = F.D[s4]; DA[d4 + 1] = F.D[s4 + 1]; DA[d4 + 2] = F.D[s4 + 2]; DA[d4 + 3] = F.D[s4 + 3];
        T.farIx[F.src[j]] = n;
        n++;
      }
    }
    g.instanceCount = n; topMesh.geometry.instanceCount = n;
    // only the cards in use go up to the graphics card
    for (const A of [P, I, D]) { A.clearUpdateRanges(); A.addUpdateRange(0, n * 4); A.needsUpdate = true; }
    stats.far = n;
  }

  // ------------------------------------------------------------ which tiles, every few frames
  let inflight = 0, frame = 0, lastNear = '', lastFarKey = '', dirty = false, nearDirty = false, farDirty = false, lastFill = -1e9;
  const nearSet = new Set();
  function update(camera, dt, env) {
    frame++;
    const u = impMat.uniforms;
    if (env) { for (const k of ['uSunDir', 'uSunCol', 'uSkyCol', 'uGroundCol', 'uHazeCol', 'uHazeSun']) u[k].value.copy(env[k]); u.uHazeDensity.value = env.uHazeDensity; u.uHazeFall.value = env.uHazeFall; if (env.uFog) u.uFog.value.copy(env.uFog); }
    u.uCamPos.value.copy(camera.position);
    setLevels();
    // #319: one picture bake at a time, drawn once its shaders are ready; shapes from the queue, ~one a frame
    // (the bake programs are shared between kinds, so after the first one most are ready at once: up to ~3 ms of
    // bakes a frame)
    for (const tb = performance.now(); performance.now() - tb < 3;) {
      if (baking && bakeReady()) { bake(baking.K); farDirty = true; continue; }
      if (!baking && bakeQueue.length && startBake(bakeQueue[0])) { bakeQueue.shift(); continue; }
      break;
    }
    if (buildShapes(3)) nearDirty = true;
    fx.update(dt);
    if (extrasDirty || Math.hypot(camera.position.x - extrasAt[0], camera.position.z - extrasAt[1]) > 40) fillExtras(camera.position.x, camera.position.z);
    if (frame % 6) return;
    const cx = camera.position.x, cz = camera.position.z;
    const above = camera.position.y - Math.max(0, realm.planH(cx, cz));
    const farR = above > 3000 ? 0 : R.far;
    const want = [];
    const t0x = Math.floor((cx - farR) / TILE), t1x = Math.floor((cx + farR) / TILE), t0z = Math.floor((cz - farR) / TILE), t1z = Math.floor((cz + farR) / TILE);
    const nearKeys = [], farKeys = [];
    for (let j = t0z; j <= t1z; j++) for (let i = t0x; i <= t1x; i++) {
      const x = (i + 0.5) * TILE, z = (j + 0.5) * TILE, d = Math.hypot(x - cx, z - cz);
      if (d > farR + TILE * 0.7 || x < -TILE || z < -TILE || x > realm.size + TILE || z > realm.size + TILE) continue;
      const key = i + ':' + j;
      // hysteresis: a near tile stays near a little longer than it took to become near
      // (a tile is near while any tree in it can be inside the fade band; the pictures cover every tile)
      const isNear = above < 900 && d < (nearSet.has(key) ? NEAR_TILE + 60 : NEAR_TILE);
      if (isNear) nearKeys.push(key);
      farKeys.push(key);
      if (!tiles.has(key)) want.push([d, i, j, key]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j, key] of want) {
      if (inflight >= 3) break;
      askTile(i, j, key, false);
    }
    // forget far-away tiles
    if (tiles.size > 3000) for (const key of [...tiles.keys()]) { const [i, j] = key.split(':').map(Number); if (Math.hypot((i + 0.5) * TILE - cx, (j + 0.5) * TILE - cz) > farR * 1.4 + 500) tiles.delete(key); }
    // (a tile arriving or a kind built refills at most every 24 frames — they come in bursts; moving refills at once)
    if (dirty) { nearDirty = farDirty = true; dirty = false; }
    const late = frame - lastFill >= 24;
    const nk = nearKeys.join(',');
    if (nk !== lastNear || (nearDirty && late)) { nearSet.clear(); for (const k of nearKeys) nearSet.add(k); fillNear(nearKeys); lastNear = nk; nearDirty = false; lastFill = frame; }
    const fk = farKeys.length + ':' + Math.round(cx / 64) + ':' + Math.round(cz / 64);
    if (fk !== lastFarKey || (farDirty && late)) { fillFar(farKeys, cx, cz); lastFarKey = fk; farDirty = false; lastFill = frame; }
    // high up there are no near trees: the pictures take every tree
    if (above >= 900) shared.uRkFade.value.set(-2, -1); else shared.uRkFade.value.set(F0, F1);
    stats.tiles = tiles.size; stats.kinds = kinds.length; stats.shapesQueued = shapeQueue.length;
  }
  // H4 (the player edits layer): refresh(rect) plants the tiles there again (the old tile stays drawn until the new one
  // arrives); a tile in flight when the ground changed is asked again
  const staleT = new Set(), redoing = new Set();
  function askTile(i, j, key, replace) {
    inflight++;
    if (!replace) tiles.set(key, 'pending'); else redoing.add(key);
    pool.call({ op: 'trees', tx: i * TILE, tz: j * TILE, size: TILE }).then(m => {
      inflight--; redoing.delete(key);
      if (staleT.delete(key)) { const cur = tiles.get(key); askTile(i, j, key, !!cur && cur !== 'pending'); return; }
      if (replace && !tiles.has(key)) return;                     // forgotten meanwhile
      const T = { key, ij: [i, j], trees: m.trees, kinds: m.kinds.map(globalKind), drawn: m.drawn };
      T.kindSet = [...new Set(T.kinds)];
      const n = m.trees.length / 6;
      T.nearIx = new Int32Array(n).fill(-1); T.farIx = new Int32Array(n).fill(-1);
      T.cut = cutOf(T);
      tiles.set(key, T); dirty = true;
      if (replace) { stats.replanted++; extrasDirty = true; }
      if (T.cut.some(v => v)) extrasDirty = true;
    }).catch(e => { inflight--; redoing.delete(key); staleT.delete(key); if (!replace) tiles.delete(key); console.warn(e); });
  }
  function refresh(r) {
    let n = 0;
    const i0 = Math.floor((r[0] - 64) / TILE), i1 = Math.floor((r[2] + 64) / TILE), j0 = Math.floor((r[1] - 64) / TILE), j1 = Math.floor((r[3] + 64) / TILE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = i + ':' + j, T = tiles.get(key); if (!T) continue;
      n++;
      if (T === 'pending' || redoing.has(key)) staleT.add(key); else askTile(i, j, key, true);
    }
    return n;
  }
  function colliders(x, z, r = 3) {
    const out = [];
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const T = tiles.get((i + di) + ':' + (j + dj)); if (!T || T === 'pending') continue;
      const a = T.trees;
      for (let o = 0; o < a.length; o += 6) {
        const d = Math.hypot(a[o] - x, a[o + 2] - z); if (d > r + 2) continue;
        const K = kinds[T.kinds[a[o + 5]]];
        if (/bush|fern|sapling/.test(K.id + K.state) || (K.shrub ??= isShrub(K.id))) continue;
        // a felled tree: its stump (the walker steps round it; a broken one is a little wider with its splinters)
        if (T.cut[o / 6]) { const rec = edits.match(a[o], a[o + 2], K.id); if (rec && rec.state !== 'gone') out.push([a[o], a[o + 2], trunkOf(K, a[o + 3])]); continue; }
        out.push([a[o], a[o + 2], trunkOf(K, a[o + 3])]);
      }
    }
    return out;
  }
  // ------------------------------------------------------------ V2 felling: the world-edits list on every tile
  /** Which trees of a tile have an edit (1 = felled / cleared): skipped by the near trees, pictures and colliders. */
  function cutOf(T) {
    const a = T.trees;
    const cut = edits.cutPacked(a, i => kinds[T.kinds[a[i * 6 + 5]]].id);
    for (let i = 0; i < cut.length; i++) if (cut[i]) remember(T, i * 6);
    return cut;
  }
  // what the stump / lying trunk of a felled tree needs from its living tree: species shape scale, season, drawn ground
  const info = new Map();                         // edit id → { T, o, K, unit, y, drawn, season }
  function remember(T, o) {
    const a = T.trees, K = kinds[T.kinds[a[o + 5]]];
    const rec = edits.match(a[o], a[o + 2], K.id); if (!rec) return null;
    const I = { T, o, K, y: a[o + 1], turn: a[o + 4], season: K.season, drawn: T.drawn ? T.drawn.slice(o / 6 * 4, o / 6 * 4 + 4) : null };
    info.set(rec.id, I);
    return I;
  }
  /** The standing tree with this id (null when there is none or it was felled). */
  function locate(id) {
    const p = TK.parseTreeId(id); if (!p) return null;
    const T = tiles.get(Math.floor(p.x / TILE) + ':' + Math.floor(p.z / TILE));
    if (!T || T === 'pending') return null;
    const a = T.trees;
    for (let o = 0; o < a.length; o += 6) {
      if (Math.abs(a[o] - p.x) > 0.06 || Math.abs(a[o + 2] - p.z) > 0.06) continue;
      const K = kinds[T.kinds[a[o + 5]]];
      if (K.id !== p.species) continue;
      return { id, species: K.id, x: a[o], y: a[o + 1], z: a[o + 2], h: a[o + 3], turn: a[o + 4], state: K.state === 'sapling' ? 'sapling' : 'mature', T, o, K, cut: !!T.cut[o / 6] };
    }
    return null;
  }
  const shrubby = K => /bush|fern/.test(K.id) || (K.shrub ??= isShrub(K.id));
  /** The nearest standing tree whose trunk is within r of (x, z) (bushes left out unless withShrubs). */
  function find(x, z, r = 2, { withShrubs = false } = {}) {
    let best = null, bd = Infinity;
    const i0 = Math.floor((x - r - 3) / TILE), i1 = Math.floor((x + r + 3) / TILE), j0 = Math.floor((z - r - 3) / TILE), j1 = Math.floor((z + r + 3) / TILE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const T = tiles.get(i + ':' + j); if (!T || T === 'pending') continue;
      const a = T.trees;
      for (let o = 0; o < a.length; o += 6) {
        if (T.cut[o / 6]) continue;
        const K = kinds[T.kinds[a[o + 5]]];
        if (!withShrubs && shrubby(K)) continue;
        const tr = trunkOf(K, a[o + 3]), d = Math.hypot(a[o] - x, a[o + 2] - z) - tr;
        if (d < r && d < bd) { bd = d; best = [T, o, K]; }
      }
    }
    if (!best) return null;
    const [T, o, K] = best, a = T.trees;
    return { id: TK.treeId(a[o], a[o + 2], K.id), species: K.id, x: a[o], y: a[o + 1], z: a[o + 2], h: a[o + 3], turn: a[o + 4], state: K.state === 'sapling' ? 'sapling' : 'mature', trunk: trunkOf(K, a[o + 3]), dist: bd, label: TK.SPECIES[K.id]?.label || K.id };
  }
  /** Standing trunks for Drive Kit: solid ones become posts; saplings and bushes are soft (a vehicle flattens them). */
  /** S7: where birds perch in the trees near (x, z) — on top of the leaves (Tree Kit crownPerches, measured from each
   *  kind as drawn), turned and scaled with each tree. Up to `per` a tree, `max` in all; trees over 5 m only. */
  function perchesNear(x, z, r, { per = 2, max = 40 } = {}) {
    const out = [];
    const i0 = Math.floor((x - r) / TILE), i1 = Math.floor((x + r) / TILE), j0 = Math.floor((z - r) / TILE), j1 = Math.floor((z + r) / TILE);
    for (let j = j0; j <= j1 && out.length < max; j++) for (let i = i0; i <= i1 && out.length < max; i++) {
      const T = tiles.get(i + ':' + j); if (!T || T === 'pending') continue;
      const a = T.trees;
      for (let o = 0; o < a.length && out.length < max; o += 6) {
        if (T.cut[o / 6] || a[o + 3] < 5 || Math.hypot(a[o] - x, a[o + 2] - z) > r) continue;
        const K = kinds[T.kinds[a[o + 5]]];
        if (shrubby(K)) continue;
        const S = shapeOf(K);
        K.perches ??= TK.crownPerches(S.t, { count: 6 });
        const k = a[o + 3] / S.unit, c = Math.cos(a[o + 4]), s = Math.sin(a[o + 4]);
        for (let n = 0; n < Math.min(per, K.perches.length); n++) {
          const [px, py, pz] = K.perches[(n + o) % K.perches.length];
          // (three's rotation about +y: x' = x cos + z sin, z' = -x sin + z cos)
          out.push({ x: a[o] + (px * c + pz * s) * k, y: a[o + 1] - 0.15 + py * k, z: a[o + 2] + (-px * s + pz * c) * k });
        }
      }
    }
    return out;
  }
  function near(x, z, r) {
    const out = [];
    const i0 = Math.floor((x - r) / TILE), i1 = Math.floor((x + r) / TILE), j0 = Math.floor((z - r) / TILE), j1 = Math.floor((z + r) / TILE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const T = tiles.get(i + ':' + j); if (!T || T === 'pending') continue;
      const a = T.trees;
      for (let o = 0; o < a.length; o += 6) {
        if (T.cut[o / 6] || Math.hypot(a[o] - x, a[o + 2] - z) > r) continue;
        const K = kinds[T.kinds[a[o + 5]]];
        const soft = shrubby(K) || K.state === 'sapling' || a[o + 3] < 5;
        out.push({ x: a[o], z: a[o + 2], r: soft ? Math.max(0.15, a[o + 3] * 0.03) : trunkOf(K, a[o + 3]), id: TK.treeId(a[o], a[o + 2], K.id), soft, h: a[o + 3], y: a[o + 1] });
      }
    }
    return out;
  }

  // instant hide by instance index (no tile refill): near matrix scaled to 0, far card size 0
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  function hideNow(T, o) {
    const i = o / 6, K = kinds[T.kinds[T.trees[o + 5]]];
    T.cut[i] = 1; T.nearPack = null; T.far = null;          // (packed again without it at the next refill)
    if (T.nearIx[i] >= 0 && K.meshes) for (const m of K.meshes) { m.setMatrixAt(T.nearIx[i], zero); m.instanceMatrix.needsUpdate = true; }
    if (T.farIx[i] >= 0 && farMesh) { const P = farMesh.geometry.getAttribute('aPos'); P.array[T.farIx[i] * 4 + 3] = 0; P.needsUpdate = true; }
  }
  /** A small tilt of one standing tree's near instance (the shake at an axe hit): angle about the axis across `dir`. */
  const tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tAxis = new THREE.Vector3();
  function tilt(T, o, angle, dir) {
    const i = o / 6, K = kinds[T.kinds[T.trees[o + 5]]];
    if (T.cut[i] || T.nearIx[i] < 0 || !K.meshes) return;
    const a = T.trees, S = shapeOf(K);
    tq.setFromAxisAngle(UP, a[o + 4]);
    tq2.setFromAxisAngle(tAxis.set(Math.cos(dir), 0, -Math.sin(dir)), angle);
    sc.setScalar(a[o + 3] / S.unit); ps.set(a[o], a[o + 1] - 0.15, a[o + 2]);
    m4.compose(ps, tq2.multiply(tq), sc);
    for (const m of K.meshes) { m.setMatrixAt(T.nearIx[i], m4); m.instanceMatrix.needsUpdate = true; }
  }

  const groundAt = (x, z) => realm.groundAt(x, z);
  const fx = TK.createFallFx({ THREE, scene: group, groundAt, quality, shadows });
  const felling = TK.createFelling({
    edits, lie, find: id => { const t = locate(id); return t && !t.cut ? t : null; },
    onHit({ tree, from, creak }) {
      const t = locate(tree.id); if (!t) return;
      const dx = from ? from[0] - t.x : 0, dz = from ? from[1] - t.z : 1, l = Math.hypot(dx, dz) || 1;
      const tr = trunkOf(t.K, t.h);
      fx.chips({ at: [t.x + dx / l * tr, t.y + 0.9, t.z + dz / l * tr], toward: [dx, dz], n: creak ? 14 : 9 });
      // the tree shudders away from the blow (a creak near the end leans it a little more)
      const away = Math.atan2(-dx, -dz);
      fx.shake(ang => tilt(t.T, t.o, ang + (creak ? 0.012 : 0), away), { amp: Math.min(0.05, 0.6 / Math.max(4, t.h)), time: creak ? 0.8 : 0.45 });
    },
    onFell({ id, tree, rec, cause, fallDir, push }) {
      const t = locate(id) || tree;
      const K = t.K, S = shapeOf(K), a = t.T.trees, scale = t.h / S.unit;
      info.set(id, { T: t.T, o: t.o, K, y: t.y, turn: t.turn, season: K.season, drawn: t.T.drawn ? t.T.drawn.slice(t.o / 6 * 4, t.o / 6 * 4 + 4) : null });
      hideNow(t.T, t.o);
      const tint = TK.treeTint(a[t.o], a[t.o + 2], 1);
      const cut = S.t.cut ? (rec.state === 'stump_broken' ? S.t.cut.broken : S.t.cut.cut) : null;
      if (rec.lie !== 'none') shapeOfExtra(K.id, rec.lie, K.season);           // built now, while it falls
      if (rec.state !== 'gone') shapeOfExtra(K.id, rec.state, K.season);
      fx.fall({ id, parts: S.parts, scale, x: t.x, y: t.y - 0.15, z: t.z, turn: t.turn, tint, cut, wood: S.t.cut?.wood, h: t.h, fallDir, push, lie: rec.lie,
        leaves: TK.leafColours(K.id, K.season), onSettle: () => { extrasDirty = true; }, onDone: () => { extrasDirty = true; } });
      extrasDirty = true;
      stats.felled++;
      note('tree felled ' + K.id + ' (' + cause + ')');
    },
  });
  edits.on(ev => {
    if (ev.type === 'set') {
      // that one tree, hidden at once wherever it is drawn (a fell from felling.* already did this)
      for (const key of ev.tiles(TILE)) {
        const T = tiles.get(key); if (!T || T === 'pending') continue;
        const a = T.trees;
        for (let o = 0; o < a.length; o += 6) if (!T.cut[o / 6] && Math.abs(a[o] - ev.rec.x) < 0.5 && Math.abs(a[o + 2] - ev.rec.z) < 0.5 && kinds[T.kinds[a[o + 5]]].id === ev.rec.sp) { remember(T, o); hideNow(T, o); }
      }
    } else {
      // a whole list loaded or a record removed: every tile's filter again, one refill
      for (const T of tiles.values()) if (T !== 'pending') { T.cut = cutOf(T); T.nearPack = null; T.far = null; }
      dirty = true;
    }
    extrasDirty = true;
  });

  // ------------------------------------------------------------ stumps and lying trunks (near only), one draw per kind
  const xKinds = new Map();                       // 'species|state|season' → { shape, meshes, drawn }
  let extrasDirty = true, extrasAt = [1e9, 1e9];
  function shapeOfExtra(id, state, season) {
    const key = id + '|' + state + '|' + season;
    let X = xKinds.get(key);
    if (!X) {
      const t = TK.buildStoryTree(id, { seed: TK.lookSeed(0), lod, tufts: TK.tuftAtlas(), state, season });
      const parts = [[t.bark, mats.barkFor(t.barkPicture)]];
      for (const p of parts) patchNear(p[1]);
      X = { key, t, parts, meshes: null, cap: 0, drawn: null };
      xKinds.set(key, X);
    }
    return X;
  }
  const xq = new THREE.Quaternion(), xq2 = new THREE.Quaternion(), xAxis = new THREE.Vector3();
  function fillExtras(cx, cz) {
    extrasDirty = false; extrasAt = [cx, cz];
    const per = new Map();
    let stumps = 0;
    for (const rec of edits.near(cx, cz, R.near + 60)) {
      const I = info.get(rec.id); if (!I) continue;                 // its tile is not here yet
      for (const pc of TK.piecesOf(rec)) {
        if (pc.lying && fx.falling.has(rec.id)) continue;            // still falling: the falling tree is drawn
        const X = shapeOfExtra(rec.sp, pc.state, I.season);
        (per.get(X) || per.set(X, []).get(X)).push([pc, I, rec]);
        if (!pc.lying) stumps++;
      }
    }
    for (const X of xKinds.values()) {
      const list = per.get(X) || [];
      if (!list.length) { if (X.meshes) for (const m of X.meshes) { m.count = 0; m.visible = false; } continue; }
      if (!X.meshes || X.cap < list.length) {
        if (X.meshes) for (const m of X.meshes) { m.removeFromParent(); m.dispose(); }
        X.cap = list.length + 16;
        X.drawn = new THREE.InstancedBufferAttribute(new Float32Array(X.cap * 4), 4);
        X.meshes = X.parts.map(([g, m]) => { g.setAttribute('aDrawn', X.drawn); const im = new THREE.InstancedMesh(g, m, X.cap); im.frustumCulled = false; im.castShadow = im.receiveShadow = shadows; im.name = 'felled ' + X.key; group.add(im); return im; });
      }
      list.forEach(([pc, I, rec], i) => {
        // the living tree's own scale: the stump matches its trunk (a sapling's trunk is thinner than its grown plan's)
        const S = shapeOf(I.K), k0 = rec.h / S.unit, k = pc.lying ? k0 : k0 * Math.min(1, S.t.trunkRadius / X.t.trunkRadius);
        if (pc.lying) {
          // along the fall from the cut, tipped to the slope between its foot and its far end
          const len = rec.h * 0.8, dx = Math.sin(rec.fall), dz = Math.cos(rec.fall);
          const y0 = realm.groundAt(rec.x + dx * 1.5, rec.z + dz * 1.5), y1 = realm.groundAt(rec.x + dx * len, rec.z + dz * len);
          const pitch = Math.atan2(y1 - y0, len - 1.5);
          xq.setFromAxisAngle(UP, pc.rot);
          // pitch about the axis across the fall: positive lifts the far end
          xq2.setFromAxisAngle(xAxis.set(-dz, 0, dx), pitch);
          const off = S.t.trunkRadius * k * 1.15 + 0.2;             // beside the stump, not through it
          ps.set(rec.x + dx * off, Math.min(y0, realm.groundAt(rec.x, rec.z)) - 0.1, rec.z + dz * off);
          m4.compose(ps, xq2.multiply(xq), sc.setScalar(k));
          X.drawn.array.fill(0, i * 4, i * 4 + 4);
        } else {
          xq.setFromAxisAngle(UP, I.turn);
          ps.set(rec.x, I.y - 0.15, rec.z);
          m4.compose(ps, xq, sc.setScalar(k));
          if (I.drawn) X.drawn.array.set(I.drawn, i * 4); else X.drawn.array.fill(0, i * 4, i * 4 + 4);
        }
        for (const m of X.meshes) m.setMatrixAt(i, m4);
      });
      for (const m of X.meshes) { m.count = list.length; m.visible = true; m.instanceMatrix.needsUpdate = true; }
      X.drawn.needsUpdate = true;
    }
    stats.stumps = stumps;
  }
  return {
    group, update, stats, colliders, edits, fx, felling, find, near, perchesNear,
    /** (C3) Tree zones: up to 4 discs where the near trees take a tint — [{ x, z, r (radius), edge (m of fade at the rim),
     *  colour '#rrggbb', share 0..1 }] (a corruption front's blighted trees). Uniforms only: nothing recompiles. */
    setZones(list = []) {
      const n = Math.min(4, list.length), A = shared.uTzA.value, B = shared.uTzB.value, c = new THREE.Color();
      shared.uTzN.value = n;
      for (let i = 0; i < n; i++) { const z = list[i]; A[i].set(z.x, z.z, z.edge ?? 25, z.r); c.set(z.colour || '#808080'); B[i].set(c.r, c.g, c.b, z.share ?? 1); }
    }, get settled() { return inflight === 0 && !bakeQueue.length && !baking; },
    /** #319: the shader warm-up's stand-ins out (after the loading screen's warm-up). */
    dropWarm() { warmGroup.removeFromParent(); },
    /** H4: the ground changed in [x0, z0, x1, z1] (a player edit): the tiles there planted again. */
    refresh, get refreshing() { return redoing.size + staleT.size; },
    chop: (id, o) => felling.chop(id, o), impact: (id, o) => felling.impact(id, o),
    /** Tests (H4): every tree DRAWN now inside [x0, z0, x1, z1], read back from the instance buffers themselves — the near
     *  trees (each kind's instances, scale > 0) and the far cards (size > 0): [{ tier, id, x, y, z, h }]. */
    drawnIn(x0, z0, x1, z1) {
      const out = [], e = new THREE.Vector3();
      for (const K of kinds) {
        const m = K.meshes?.[0]; if (!m) continue;
        for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, m4); e.setFromMatrixPosition(m4); const s2 = sc.setFromMatrixScale(m4).x; if (s2 > 0 && e.x >= x0 && e.x <= x1 && e.z >= z0 && e.z <= z1) out.push({ tier: 'near', id: K.id, shrub: K.shrub ??= isShrub(K.id), x: e.x, y: e.y, z: e.z, h: s2 }); }
      }
      if (farMesh) { const A = farMesh.geometry.getAttribute('aPos').array, n = farMesh.geometry.instanceCount; for (let i = 0; i < n; i++) { const x = A[i * 4], z = A[i * 4 + 2]; if (A[i * 4 + 3] > 0 && x >= x0 && x <= x1 && z >= z0 && z <= z1) out.push({ tier: 'far', x, y: A[i * 4 + 1], z, h: A[i * 4 + 3] }); } }
      return out;
    },
    /** Tests: how one tree is drawn now — cut, its near instance's scale (0 = hidden), its far card's size (0 = hidden). */
    drawnAt(id) {
      const p = TK.parseTreeId(id), T = p && tiles.get(Math.floor(p.x / TILE) + ':' + Math.floor(p.z / TILE));
      if (!T || T === 'pending') return null;
      const a = T.trees;
      for (let o = 0; o < a.length; o += 6) {
        const K = kinds[T.kinds[a[o + 5]]];
        if (K.id !== p.species || Math.abs(a[o] - p.x) > 0.06 || Math.abs(a[o + 2] - p.z) > 0.06) continue;
        const i = o / 6, out = { cut: !!T.cut[i], nearIx: T.nearIx[i], farIx: T.farIx[i], nearScale: null, farSize: null, stump: !!edits.get(id) && info.has(id) };
        if (T.nearIx[i] >= 0 && K.meshes) { K.meshes[0].getMatrixAt(T.nearIx[i], m4); out.nearScale = +sc.setFromMatrixScale(m4).x.toFixed(3); }
        if (T.farIx[i] >= 0 && farMesh) out.farSize = farMesh.geometry.getAttribute('aPos').array[T.farIx[i] * 4 + 3];
        return out;
      }
      return null;
    },
  };
}
