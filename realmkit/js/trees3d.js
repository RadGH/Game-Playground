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
//   trees.colliders(x, z, r) → [[x, z, radius]]   the trunks near a point (the walker steps round them)
import { AIR_GLSL } from './groundmat.js';
import { isShrub } from './plant.js';
import { note } from './lagnote.js';

const TILE = 128;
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
const NEAR_PROJECT = /* glsl */`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  vec4 rkO = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float rkD = distance(rkO.xyz, cameraPosition);
  mvPosition = instanceMatrix * mvPosition;
  mvPosition.y += rkDrawn(aDrawn, rkD);
  vRkNear = smoothstep(uRkFade.x, uRkFade.y, rkD);
#else
  vRkNear = 0.0;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`;
const RING = { low: { near: 170, far: 950 }, medium: { near: 250, far: 1500 }, high: { near: 340, far: 2100 } };

export async function createTrees({ THREE, scene, renderer, realm, pool, quality = 'medium', shadows = false, wind = null, ground = null }) {
  const R = RING[quality] || RING.medium;
  // the near trees fade out and the pictures fade in over the same band (F0 → F1)
  const F0 = R.near * 0.68, F1 = R.near * 0.95, NEAR_TILE = R.near + TILE * 0.75;
  const shared = { uRkLv: { value: Array.from({ length: 6 }, () => new THREE.Vector4(-1, 1e9, 2e9, 0)) }, uRkFade: { value: new THREE.Vector2(F0, F1) } };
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
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + DRAWN_GLSL + '\nvarying float vRkNear;\n#ifdef USE_INSTANCING\nattribute vec4 aDrawn;\n#endif')
        .replace('#include <project_vertex>', NEAR_PROJECT);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRkNear;\n' + DITHER_GLSL)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (rkDither() < vRkNear) discard;');
    };
    const k0 = mat.customProgramCacheKey?.bind(mat);
    mat.customProgramCacheKey = () => (k0 ? k0() : '') + '|rk-drawn';
    mat.needsUpdate = true;
  }
  const TK = await import('../../treekit/js/kit.js');
  const mats = await TK.treeMaterials({ cheap: quality === 'low', wind });       // the ONE wind (shared with the ground cover)
  const lod = quality === 'high' ? 0 : quality === 'medium' ? 1 : 2;
  const group = new THREE.Group(); group.name = 'trees'; scene.add(group);
  const tiles = new Map();                        // 'tx:tz' → { trees: Float32Array, kinds: [global kind index] } | 'pending'
  const kinds = [], kindIx = new Map();           // global kind list: { key, id, state, season, shape?, meshes?, imp? }
  const stats = { tiles: 0, near: 0, far: 0, kinds: 0 };
  const globalKind = key => { let k = kindIx.get(key); if (k === undefined) { const [id, state, season] = key.split('|'); k = kinds.length; kindIx.set(key, k); kinds.push({ key, id, state, season }); } return k; };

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
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  function fillNear(nearKeys) {
    const per = new Map();
    for (const key of nearKeys) {
      const T = tiles.get(key); if (!T || T === 'pending') continue;
      const a = T.trees;
      for (let o = 0; o < a.length; o += 6) { const k = T.kinds[a[o + 5]]; (per.get(k) || per.set(k, []).get(k)).push(o, T); }
    }
    let n = 0;
    for (const [k, K] of kinds.entries()) {
      const list = per.get(k) || [];
      const count = list.length / 2;
      if (!count) { if (K.meshes) for (const m of K.meshes) m.count = 0; continue; }
      const S = shapeOf(K);
      if (!K.meshes || K.meshes[0].instanceMatrix.count < count) {
        if (K.meshes) for (const m of K.meshes) { m.removeFromParent(); m.dispose(); }
        const cap = Math.ceil(count * 1.4) + 16;
        K.drawn = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
        K.meshes = S.parts.map(([g, m, leafy]) => { g.setAttribute('aDrawn', K.drawn); const im = new THREE.InstancedMesh(g, m, cap); im.frustumCulled = false; im.castShadow = im.receiveShadow = shadows; im.userData.leafy = leafy; im.name = 'tree ' + K.id; group.add(im); return im; });
      }
      for (let i = 0; i < count; i++) {
        const o = list[i * 2], T = list[i * 2 + 1], a = T.trees;
        if (T.drawn) K.drawn.array.set(T.drawn.subarray(o / 6 * 4, o / 6 * 4 + 4), i * 4); else K.drawn.array.fill(0, i * 4, i * 4 + 4);
        q.setFromAxisAngle(UP, a[o + 4]); sc.setScalar(a[o + 3] / S.unit); ps.set(a[o], a[o + 1] - 0.15, a[o + 2]);
        m4.compose(ps, q, sc);
        const tint = TK.treeTint(a[o], a[o + 2], 1);
        for (const m of K.meshes) { m.setMatrixAt(i, m4); if (m.userData.leafy) m.setColorAt(i, col.setRGB(tint[0], tint[1], tint[2])); }
      }
      for (const m of K.meshes) { m.count = count; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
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
  function bake(K) {
    note('tree picture bake ' + K.id);
    if (baked >= MAXK) { K.imp = -2; return; }
    const S = shapeOf(K);
    const box = new THREE.Box3();
    for (const [g] of S.parts) { g.computeBoundingBox(); box.union(g.boundingBox); }
    const pad = S.t.tufts?.attributes?.aSize ? Math.max(...S.t.tufts.attributes.aSize.array) * 0.6 : 0;
    const rx = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) + pad, y1 = box.max.y + pad, y0 = Math.min(0, box.min.y);
    const side = Math.max(y1 - y0, rx * 2) * 1.04, ym = y0 + side / 2;
    const meshes = S.parts.map(([g, m]) => { const me = new THREE.Mesh(g, m); me.frustumCulled = false; bakeScene.add(me); return me; });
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
    K.imp = idx;
  }
  const impUniforms = {
    uAtlas: { value: rt.texture }, uRect: { value: kRect }, uSize: { value: kSize }, uFar: { value: new THREE.Vector2(R.far * 0.88, R.far) },
    uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uSkyCol: { value: new THREE.Color() }, uGroundCol: { value: new THREE.Color() },
    uHazeCol: { value: new THREE.Color() }, uHazeSun: { value: new THREE.Color() }, uHazeDensity: { value: 0 }, uHazeFall: { value: 0 }, uCamPos: { value: new THREE.Vector3() },
    ...shared,
  };
  const impVS = top => /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${DRAWN_GLSL}
attribute vec4 aPos; attribute vec4 aInfo; attribute vec4 aDrawn;
uniform vec4 uRect[${MAXK}]; uniform vec4 uSize[${MAXK}]; uniform vec3 uCamPos; uniform vec2 uFar;
varying vec2 vUv; varying vec3 vWorld; varying vec2 vWin; varying vec3 vTint;
void main() {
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
varying vec2 vUv; varying vec3 vWorld; varying vec2 vWin; varying vec3 vTint;
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(uAtlas, vUv);
  // dithered in and out (no sorting), on the same dither as the near trees: each pixel is the tree or its picture
  float n = rkDither();
  if (t.a < 0.42 || n < vWin.x || n >= vWin.y) discard;
  // lit like the near trees (Tree Kit materials: sun × its share on a leafy crown + the sky light, over π), tinted the
  // same per tree (Tree Kit treeTint)
  vec3 alb = t.rgb * vTint;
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
  let farMesh = null, topMesh = null, farCap = 0;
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
    const skip = F0 - 160;            // well inside the near ring: never a picture there
    let n = 0;
    for (const key of keys) {
      const T = tiles.get(key); if (!T || T === 'pending') continue;
      const a = T.trees;
      for (let o = 0; o < a.length; o += 6) {
        if (Math.hypot(a[o] - cx, a[o + 2] - cz) < skip) continue;
        const K = kinds[T.kinds[a[o + 5]]];
        if (K.shrub ??= isShrub(K.id)) continue;                 // shrubs: near only (too small for the far cards)
        if (K.imp === undefined) { K.imp = -1; bakeQueue.push(K); }
        if (K.imp < 0) continue;
        P.array.set([a[o], a[o + 1] - 0.2, a[o + 2], a[o + 3]], n * 4);
        const tint = TK.treeTint(a[o], a[o + 2], 1);         // [r, g, b] = (1+lit)(1+warm), (1+lit), (1+lit)(1−1.2 warm)
        const lit = tint[1] - 1, warm = tint[0] / tint[1] - 1;
        I.array[n * 4] = a[o + 4]; I.array[n * 4 + 1] = K.imp; I.array[n * 4 + 2] = lit; I.array[n * 4 + 3] = warm;
        if (T.drawn) D.array.set(T.drawn.subarray(o / 6 * 4, o / 6 * 4 + 4), n * 4); else D.array.fill(0, n * 4, n * 4 + 4);
        n++;
      }
    }
    g.instanceCount = n; topMesh.geometry.instanceCount = n; P.needsUpdate = true; I.needsUpdate = true; D.needsUpdate = true;
    stats.far = n;
  }

  // ------------------------------------------------------------ which tiles, every few frames
  let inflight = 0, frame = 0, lastNear = '', lastFarKey = '', dirty = false;
  const nearSet = new Set();
  function update(camera, dt, env) {
    frame++;
    const u = impMat.uniforms;
    if (env) { for (const k of ['uSunDir', 'uSunCol', 'uSkyCol', 'uGroundCol', 'uHazeCol', 'uHazeSun']) u[k].value.copy(env[k]); u.uHazeDensity.value = env.uHazeDensity; u.uHazeFall.value = env.uHazeFall; }
    u.uCamPos.value.copy(camera.position);
    setLevels();
    // a few kinds baked per frame
    for (let k = 0; k < 2 && bakeQueue.length; k++) { bake(bakeQueue.shift()); dirty = true; }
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
      inflight++; tiles.set(key, 'pending');
      pool.call({ op: 'trees', tx: i * TILE, tz: j * TILE, size: TILE }).then(m => {
        inflight--;
        tiles.set(key, { trees: m.trees, kinds: m.kinds.map(globalKind), drawn: m.drawn }); dirty = true;
      }).catch(e => { inflight--; tiles.delete(key); console.warn(e); });
    }
    // forget far-away tiles
    if (tiles.size > 3000) for (const key of [...tiles.keys()]) { const [i, j] = key.split(':').map(Number); if (Math.hypot((i + 0.5) * TILE - cx, (j + 0.5) * TILE - cz) > farR * 1.4 + 500) tiles.delete(key); }
    const nk = nearKeys.join(',');
    if (nk !== lastNear || dirty) { nearSet.clear(); for (const k of nearKeys) nearSet.add(k); fillNear(nearKeys); lastNear = nk; }
    const fk = farKeys.length + ':' + Math.round(cx / 64) + ':' + Math.round(cz / 64);
    if (fk !== lastFarKey || dirty) { fillFar(farKeys, cx, cz); lastFarKey = fk; }
    // high up there are no near trees: the pictures take every tree
    if (above >= 900) shared.uRkFade.value.set(-2, -1); else shared.uRkFade.value.set(F0, F1);
    dirty = false;
    stats.tiles = tiles.size; stats.kinds = kinds.length;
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
        out.push([a[o], a[o + 2], Math.max(0.25, a[o + 3] * 0.022)]);
      }
    }
    return out;
  }
  return { group, update, stats, colliders, get settled() { return inflight === 0; } };
}
