// Realm Kit — the trees, from your feet to the far hills.
//   near (a few hundred metres): the real Tree Kit trees, one instanced draw per kind of tree
//   far (to ~1.5–2 km): pictures of those same trees (baked from them once per kind) on cards that turn to face you,
//                       lit by the same sun and sky and hazed like the ground
//   beyond: the ground paints the forest canopy (js/groundmat.js uCanopyFrom)
// The workers plant every 128 m tile (js/plant.js); a tile always gets the same trees.
//
//   const trees = await createTrees({ THREE, scene, renderer, realm, pool, quality, wind })   wind: Tree Kit createWind()
//   trees.update(camera, dt, env)     every frame
//   trees.stats                       { tiles, near, far, kinds }
//   trees.colliders(x, z, r) → [[x, z, radius]]   the trunks near a point (the walker steps round them)
import { AIR_GLSL } from './groundmat.js';
import { isShrub } from './plant.js';

const TILE = 128;
const RING = { low: { near: 170, far: 950 }, medium: { near: 250, far: 1500 }, high: { near: 340, far: 2100 } };

export async function createTrees({ THREE, scene, renderer, realm, pool, quality = 'medium', shadows = false, wind = null }) {
  const R = RING[quality] || RING.medium;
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
        K.meshes = S.parts.map(([g, m, leafy]) => { const im = new THREE.InstancedMesh(g, m, cap); im.frustumCulled = false; im.castShadow = im.receiveShadow = shadows; im.userData.leafy = leafy; im.name = 'tree ' + K.id; group.add(im); return im; });
      }
      for (let i = 0; i < count; i++) {
        const o = list[i * 2], a = list[i * 2 + 1].trees;
        q.setFromAxisAngle(UP, a[o + 4]); sc.setScalar(a[o + 3] / S.unit); ps.set(a[o], a[o + 1] - 0.15, a[o + 2]);
        m4.compose(ps, q, sc);
        const tint = TK.treeTint(a[o], a[o + 2], 1);
        for (const m of K.meshes) { m.setMatrixAt(i, m4); if (m.userData.leafy) m.setColorAt(i, col.setRGB(tint[0], tint[1], tint[2])); }
      }
      for (const m of K.meshes) { m.count = count; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      n += count;
    }
    stats.near = n;
  }

  // ------------------------------------------------------------ the far trees: baked pictures
  const CELL = quality === 'low' ? 128 : 256, COLS = 8, ROWS = 8, MAXK = COLS * ROWS;
  const rt = new THREE.WebGLRenderTarget(CELL * COLS, CELL * ROWS, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  rt.texture.colorSpace = THREE.SRGBColorSpace; rt.texture.anisotropy = 4;
  const bakeScene = new THREE.Scene(); bakeScene.add(new THREE.AmbientLight(0xffffff, Math.PI));
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const kRect = Array.from({ length: MAXK }, () => new THREE.Vector4(0, 0, 0, 0));
  const kSize = Array.from({ length: MAXK }, () => new THREE.Vector2(1, 0));
  let baked = 0;
  const bakeQueue = [];
  function bake(K) {
    if (baked >= MAXK) { K.imp = -2; return; }
    const S = shapeOf(K);
    const box = new THREE.Box3();
    for (const [g] of S.parts) { g.computeBoundingBox(); box.union(g.boundingBox); }
    const pad = S.t.tufts?.attributes?.aSize ? Math.max(...S.t.tufts.attributes.aSize.array) * 0.6 : 0;
    const rx = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) + pad, y1 = box.max.y + pad, y0 = Math.min(0, box.min.y);
    const side = Math.max(y1 - y0, rx * 2) * 1.04, ym = y0 + side / 2;
    const meshes = S.parts.map(([g, m]) => { const me = new THREE.Mesh(g, m); me.frustumCulled = false; bakeScene.add(me); return me; });
    const idx = baked++, cx = idx % COLS, cy = Math.floor(idx / COLS);
    ortho.left = -side / 2; ortho.right = side / 2; ortho.top = side / 2; ortho.bottom = -side / 2; ortho.updateProjectionMatrix();
    ortho.position.set(0, ym, 200); ortho.lookAt(0, ym, 0); ortho.updateMatrixWorld();
    const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
    rt.viewport.set(cx * CELL, cy * CELL, CELL, CELL); rt.scissor.set(cx * CELL, cy * CELL, CELL, CELL); rt.scissorTest = true;
    renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(0.2, 0.26, 0.14), 0); renderer.clear(true, true, false);
    renderer.render(bakeScene, ortho);
    renderer.setRenderTarget(prevT); renderer.setClearColor(prevC, prevA); rt.scissorTest = false;
    for (const me of meshes) bakeScene.remove(me);
    const e = 0.5 / (CELL * COLS);
    kRect[idx].set(cx / COLS + e, cy / ROWS + e, (cx + 1) / COLS - e, (cy + 1) / ROWS - e);
    kSize[idx].set(side / S.unit, (ym - side / 2) / S.unit);       // card size and its bottom, in tree heights
    K.imp = idx;
  }
  const impMat = new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: rt.texture }, uRect: { value: kRect }, uSize: { value: kSize }, uFade: { value: new THREE.Vector2(R.near * 0.85, R.far) },
      uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uSkyCol: { value: new THREE.Color() }, uGroundCol: { value: new THREE.Color() },
      uHazeCol: { value: new THREE.Color() }, uHazeSun: { value: new THREE.Color() }, uHazeDensity: { value: 0 }, uHazeFall: { value: 0 }, uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aPos; attribute vec2 aInfo;
uniform vec4 uRect[${MAXK}]; uniform vec2 uSize[${MAXK}]; uniform vec3 uCamPos; uniform vec2 uFade;
varying vec2 vUv; varying vec3 vWorld; varying float vFade;
void main() {
  int k = int(aInfo.y + 0.5);
  vec2 sz = uSize[k];
  float W = aPos.w * sz.x;
  vec3 toCam = uCamPos - aPos.xyz; toCam.y = 0.0;
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), normalize(toCam + vec3(1e-4, 0.0, 0.0))));
  vec3 p = aPos.xyz + right * position.x * W + vec3(0.0, position.y * W + aPos.w * sz.y, 0.0);
  vec4 r = uRect[k];
  vUv = vec2(mix(r.x, r.z, position.x + 0.5), mix(r.y, r.w, position.y));
  vWorld = p;
  float d = length(aPos.xyz - uCamPos);
  vFade = smoothstep(uFade.x, uFade.x * 1.12, d) * (1.0 - smoothstep(uFade.y * 0.88, uFade.y, d));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uAtlas;
${AIR_GLSL}
varying vec2 vUv; varying vec3 vWorld; varying float vFade;
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(uAtlas, vUv);
  // dithered fade in and out (no sorting): a tree appears as its real self leaves
  float n = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
  if (t.a < 0.42 || n > vFade) discard;
  vec3 alb = t.rgb / max(t.a, 0.01);
  float up = clamp((vUv.y - 0.0), 0.0, 1.0);
  vec3 col = alb * (uSunCol * (0.32 + 0.3 * max(uSunDir.y, 0.0)) + mix(uGroundCol, uSkyCol, 0.75));
  col = applyAir(col, vWorld);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
  let farMesh = null, farCap = 0;
  function fillFar(farKeys) {
    let total = 0;
    for (const key of farKeys) { const T = tiles.get(key); if (T && T !== 'pending') total += T.trees.length / 6; }
    if (!farMesh || farCap < total) {
      if (farMesh) { farMesh.removeFromParent(); farMesh.geometry.dispose(); }
      farCap = Math.ceil(total * 1.3) + 256;
      const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.getAttribute('position'));
      g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(farCap * 4), 4));
      g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(farCap * 2), 2));
      farMesh = new THREE.Mesh(g, impMat); farMesh.frustumCulled = false; farMesh.name = 'far trees'; group.add(farMesh);
    }
    const P = farMesh.geometry.getAttribute('aPos'), I = farMesh.geometry.getAttribute('aInfo');
    let n = 0;
    for (const key of farKeys) {
      const T = tiles.get(key); if (!T || T === 'pending') continue;
      const a = T.trees;
      for (let o = 0; o < a.length; o += 6) {
        const K = kinds[T.kinds[a[o + 5]]];
        if (K.shrub ??= isShrub(K.id)) continue;                 // shrubs: near only (too small for the far cards)
        if (K.imp === undefined) { K.imp = -1; bakeQueue.push(K); }
        if (K.imp < 0) continue;
        const S = shapeOf(K);
        P.array.set([a[o], a[o + 1] - 0.2, a[o + 2], a[o + 3] / S.unit * S.unit], n * 4);
        I.array[n * 2] = a[o + 4]; I.array[n * 2 + 1] = K.imp;
        n++;
      }
    }
    farMesh.geometry.instanceCount = n; P.needsUpdate = true; I.needsUpdate = true;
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
      const isNear = above < 900 && d < (nearSet.has(key) ? R.near + 60 : R.near);
      (isNear ? nearKeys : farKeys).push(key);
      if (!tiles.has(key)) want.push([d, i, j, key]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j, key] of want) {
      if (inflight >= 3) break;
      inflight++; tiles.set(key, 'pending');
      pool.call({ op: 'trees', tx: i * TILE, tz: j * TILE, size: TILE }).then(m => {
        inflight--;
        tiles.set(key, { trees: m.trees, kinds: m.kinds.map(globalKind) }); dirty = true;
      }).catch(e => { inflight--; tiles.delete(key); console.warn(e); });
    }
    // forget far-away tiles
    if (tiles.size > 3000) for (const key of [...tiles.keys()]) { const [i, j] = key.split(':').map(Number); if (Math.hypot((i + 0.5) * TILE - cx, (j + 0.5) * TILE - cz) > farR * 1.4 + 500) tiles.delete(key); }
    const nk = nearKeys.join(',');
    if (nk !== lastNear || dirty) { nearSet.clear(); for (const k of nearKeys) nearSet.add(k); fillNear(nearKeys); lastNear = nk; }
    const fk = farKeys.length + ':' + Math.round(cx / 64) + ':' + Math.round(cz / 64);
    if (fk !== lastFarKey || dirty) { fillFar(farKeys); lastFarKey = fk; }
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
