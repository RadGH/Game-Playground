// Realm Kit — the ground detail drawn near the camera (S2b): the Biome Kit's ground cover (painted grass and flowers,
// three layers round the camera, leaning in the ONE wind with the trees) and its rocks, stones, pebbles and small props,
// instanced, fading out with distance. The workers make one 64 m tile at a time (js/detail.js); nothing heavy here.
//
//   const detail = await createDetail({ THREE, scene, renderer, realm, pool, quality, wind, look, shadows })
//   detail.update(camera, player?)   every frame (after the controls): cover follows the camera, tiles asked for
//   detail.colliders(x, z, r)        the solid rocks near a point → [[x, z, radius]] (the walker steps round them)
//   detail.stats                     { tiles, items, drawn, meshes, cover: { slots, draws }, worstMs, counts }
//   detail.settled                   nothing near the camera waiting
//   detail.refresh([x0, z0, x1, z1]) H4: the ground changed there (a player edit): those tiles laid again
//
// The cover reads the ground from a height + mask window (heights of the DRAWN ground's own lattice, so plants stand on
// exactly the triangles you see) that follows the camera tile by tile: a texture used round-robin (a tile lands in slot
// (i mod N, j mod N)), so moving one tile copies one tile in, never rebuilds the window. The ground shader paints the
// same mask in the plants' colours underneath (js/groundmat.js), so where the last plant is gone the ground still reads
// as grass. Rocks: one instanced draw per kind × look × stone; each shrinks into the ground over the outer 30 % of its
// reach (small things 50–90 m, stones 90–150 m, boulders 170–240 m — never past where the ground starts to slide to a
// coarser piece). Low (phones): the Biome Kit's lighter cover layers and half the small things (js/detail.js).
import { note } from './lagnote.js';
import { DETAIL_TILE, ITEM, PROP_KINDS, STONES, COVER_MIXES, COVER_TONE } from './detail.js';

const Q = {
  low: { N: 6, step: 4, small: 50, mid: 90, big: 170, lod: 2 },
  medium: { N: 7, step: 2, small: 70, mid: 120, big: 195, lod: 1 },
  high: { N: 8, step: 2, small: 90, mid: 150, big: 240, lod: 0 },
};
const COVER_UP = 320, PROPS_UP = 420;     // above this height over the ground, nothing small is drawn

export async function createDetail({ THREE, scene, renderer, realm, pool, quality = 'medium', wind = null, look = null, shadows = false }) {
  const T = Q[quality] || Q.medium;
  const BK = await import('../../biomekit/js/kit.js');
  const { createGroundCover, kitMaterials, stoneMaterial, loadKitTextures, propGeometry, GC, coverColor } = BK;
  const { PROPS } = await import('../../biomekit/js/data.js');
  loadKitTextures();
  const group = new THREE.Group(); group.name = 'ground detail'; scene.add(group);
  const cells = DETAIL_TILE / T.step, N = T.N, TS = N * cells;
  const stats = { tiles: 0, items: 0, drawn: 0, meshes: 0, cover: null, worstMs: 0, tileMs: 0, counts: { rocks: 0, props: 0, fit: 0 }, pending: 0 };

  // ------------------------------------------------------------ the cover's window (round-robin textures)
  const hData = new Float32Array(TS * TS), mData = new Uint8Array(TS * TS * 4);
  const tH = new THREE.DataTexture(hData, TS, TS, THREE.RedFormat, THREE.FloatType);
  tH.minFilter = tH.magFilter = THREE.NearestFilter; tH.wrapS = tH.wrapT = THREE.RepeatWrapping; tH.needsUpdate = true;
  const tM = new THREE.DataTexture(mData, TS, TS, THREE.RGBAFormat, THREE.UnsignedByteType);
  tM.minFilter = tM.magFilter = THREE.LinearFilter; tM.wrapS = tM.wrapT = THREE.RepeatWrapping; tM.generateMipmaps = false; tM.needsUpdate = true;
  const uWin = new THREE.Vector4(0, 0, -1, -1), uGrid = new THREE.Vector2(T.step, TS);
  const site = {
    key: 'realm-' + T.step,
    uniforms: { tRkH: { value: tH }, tRkM: { value: tM }, uRkWin: { value: uWin }, uRkGrid: { value: uGrid },
      // (Far Wilds C2) the ground zones (js/groundmat.js setZones): the same uniforms, so the plants thin out where the land is recoloured
      uZA: look?.uniforms?.uZA || { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uZB: look?.uniforms?.uZB || { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uZD: look?.uniforms?.uZD || { value: [0, 1, 2, 3].map(() => new THREE.Vector4(1, 0, 40, 0)) }, uZN: look?.uniforms?.uZN || { value: 0 } },
    glsl: /* glsl */`
      uniform sampler2D tRkH, tRkM; uniform vec4 uRkWin; uniform vec2 uRkGrid;
      uniform vec4 uZA[4]; uniform vec4 uZB[4]; uniform vec4 uZD[4]; uniform float uZN;
      // the drawn ground: the lattice heights split along the same diagonal as the ground pieces
      float gcHeight(vec2 xz) {
        vec2 g = xz / uRkGrid.x, c = floor(g), f = g - c;
        ivec2 a = ivec2(mod(c, uRkGrid.y)), b = ivec2(mod(c + 1.0, uRkGrid.y));
        float h00 = texelFetch(tRkH, a, 0).r, h11 = texelFetch(tRkH, b, 0).r;
        bool lo = f.x >= f.y;
        float hc = texelFetch(tRkH, lo ? ivec2(b.x, a.y) : ivec2(a.x, b.y), 0).r;      // (i+1, j) below the diagonal, (i, j+1) above
        return lo ? h00 + (hc - h00) * f.x + (h11 - hc) * f.y : h00 + (h11 - hc) * f.x + (hc - h00) * f.y;
      }
      float gcSite(vec2 xz, float rnd, out float dens, out float dry) {
        float inside = step(uRkWin.x, xz.x) * step(xz.x, uRkWin.z) * step(uRkWin.y, xz.y) * step(xz.y, uRkWin.w);
        vec2 g = xz / uRkGrid.x;
        vec4 m = textureLod(tRkM, (g + 0.5) / uRkGrid.y, 0.0);
        dens = m.r * inside; dry = m.g;
        // C2: inside a ground zone (a corruption front, the black ash) the plants die back to a few
        for (int i = 0; i < 4; i++) { if (float(i) >= uZN) break; float zd = length(xz - uZA[i].xy); float zk = (uZA[i].z > 0.0 ? smoothstep(uZA[i].z - uZD[i].x, uZA[i].z, zd) : 1.0) * (1.0 - smoothstep(uZA[i].w - uZD[i].x, uZA[i].w, zd)); dens *= 1.0 - 0.85 * zk * uZB[i].a; }
        // the plant mix: the nearest lattice point, jittered ~1.5 m so biome borders interleave
        vec2 jg = g + (vec2(rnd, fract(rnd * 7.13)) - 0.5) * (3.0 / uRkGrid.x);
        return floor(texelFetch(tRkM, ivec2(mod(floor(jg + 0.5), uRkGrid.y)), 0).b * 255.0 + 0.5);
      }`,
  };
  // (Far Wilds C2: a mix may carry a tone in data/biomes.json coverTone — the gloom mix grey-violet)
  const rows = COVER_MIXES.map(m => ({ mix: GC.mixes[m], tone: COVER_TONE[m] || [1, 1, 1], dens: 1 }));
  const cover = createGroundCover({ quality, wind, rows, site, name: 'realm ground cover', shadows });
  group.add(cover.group);
  stats.cover = cover.stats;
  const nearR = cover.layers[0].radius, reach = Math.max(...cover.layers.map(L => L.radius));
  if (look?.uniforms?.uGcMask) {
    const U = look.uniforms;
    U.uGcMask.value = tM; U.uGcGrid.value.copy(uGrid); U.uGcWin.value = uWin;
    U.uGcInfo.value.set(1, reach, nearR, 0.6);
    COVER_MIXES.forEach((m, i) => { const c = coverColor(GC.mixes[m]), t = COVER_TONE[m] || [1, 1, 1]; U.uGcCol.value[i].setRGB(c[0] * t[0], c[1] * t[1], c[2] * t[2]); });
  }
  const owner = new Array(N * N).fill(null);         // slot → tile key it holds ('' = held but not arrived)
  const filled = new Array(N * N).fill(false);
  let winI = 1e9, winJ = 1e9;
  function copyIn(slot, Tl) {
    const si = (slot % N) * cells, sj = Math.floor(slot / N) * cells;
    for (let j = 0; j < cells; j++) {
      hData.set(Tl.h.subarray(j * cells, (j + 1) * cells), (sj + j) * TS + si);
      mData.set(Tl.mask.subarray(j * cells * 4, (j + 1) * cells * 4), ((sj + j) * TS + si) * 4);
    }
    tH.needsUpdate = true; tM.needsUpdate = true;
  }
  function clearSlot(slot) {
    const si = (slot % N) * cells, sj = Math.floor(slot / N) * cells;
    for (let j = 0; j < cells; j++) mData.fill(0, ((sj + j) * TS + si) * 4, ((sj + j) * TS + si + cells) * 4);
    tM.needsUpdate = true;
  }
  const mod = (a, n) => ((a % n) + n) % n;
  function setWindow(ci, cj) {
    const i0 = ci - Math.floor(N / 2), j0 = cj - Math.floor(N / 2);
    if (i0 === winI && j0 === winJ) return;
    winI = i0; winJ = j0;
    for (let j = j0; j < j0 + N; j++) for (let i = i0; i < i0 + N; i++) {
      const slot = mod(j, N) * N + mod(i, N), key = i + ':' + j;
      if (owner[slot] === key) continue;
      owner[slot] = key;
      const Tl = tiles.get(key);
      if (Tl && Tl !== 'pending') { copyIn(slot, Tl); filled[slot] = true; } else { clearSlot(slot); filled[slot] = false; }
    }
    uWin.set(i0 * DETAIL_TILE, j0 * DETAIL_TILE, (i0 + N) * DETAIL_TILE - T.step, (j0 + N) * DETAIL_TILE - T.step);
  }

  // ------------------------------------------------------------ rocks and props: instanced, shrinking with distance
  const FADE_GLSL = /* glsl */`
    #ifdef USE_INSTANCING
    { vec3 rkP = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
      transformed *= 1.0 - smoothstep(aRkFade * 0.7, aRkFade, distance(rkP, cameraPosition)); }
    #endif`;
  const wrapped = new Map();
  /** The kit material with the distance shrink added (same uniforms, its own program). */
  function wrap(base) {
    if (wrapped.has(base)) return wrapped.get(base);
    const m = new THREE.MeshStandardMaterial({ vertexColors: base.vertexColors, roughness: base.roughness, metalness: base.metalness, color: base.color.clone() });
    m.name = base.name + ' (realm)'; m.userData.bk = base.userData.bk;
    m.onBeforeCompile = (sh, r) => {
      base.onBeforeCompile(sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRkFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + FADE_GLSL);
    };
    m.customProgramCacheKey = () => base.customProgramCacheKey() + '|realm-fade';
    wrapped.set(base, m);
    return m;
  }
  const mats = kitMaterials({ wind });
  const matOf = (P, stone) => wrap(stone >= 0 ? stoneMaterial(STONES[stone], { glow: P.material === 'glowrock', wind }) : mats[P.material]);
  const radiusOf = P => (P.solid ? T.big : P.group === 'rocks' && (P.ref || 1) >= 0.5 ? T.mid : T.small);
  const KR = PROP_KINDS.map(k => radiusOf(PROPS.kinds[k]));
  const meshes = new Map();       // 'kind|look|stone' → { mesh, cap }
  const geoMade = new Set();
  let budget = 0;
  function meshFor(kind, lk, stone, need) {
    const key = kind + '|' + lk + '|' + stone;
    let M = meshes.get(key);
    if (M && M.cap >= need) return M;
    // a shape not built yet is made on this thread: a few milliseconds of them a frame, the rest on the next frames
    const gk = kind + '|' + lk;
    if (!geoMade.has(gk)) { if (budget <= 0) return null; const t0 = performance.now(); propGeometry(PROP_KINDS[kind], { look: lk, lod: T.lod }); geoMade.add(gk); budget -= performance.now() - t0 + 0.5; }
    const P = PROPS.kinds[PROP_KINDS[kind]], cap = Math.max(16, Math.ceil(need * 1.5));
    const src = propGeometry(PROP_KINDS[kind], { look: lk, lod: T.lod }).geometry, geo = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(src.attributes)) geo.setAttribute(n, a);
    geo.setIndex(src.index);
    geo.setAttribute('aSM', new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2));
    geo.setAttribute('aRkFade', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1));
    const mesh = new THREE.InstancedMesh(geo, matOf(P, stone), cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    mesh.frustumCulled = false; mesh.count = 0; mesh.name = 'detail ' + key;
    mesh.castShadow = shadows && !!P.solid; mesh.receiveShadow = shadows;
    if (M) { M.mesh.removeFromParent(); M.mesh.geometry.dispose(); M.mesh.dispose(); }
    group.add(mesh);
    M = { mesh, cap, P }; meshes.set(key, M);
    return M;
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3(), nv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let coverHeight = 1;
  const byKey = new Map(), fwd = new THREE.Vector3(), focus = new THREE.Vector3();
  /** #319: one tile's rocks and props packed once by mesh key — matrix, colour, size / moss, reach — so a rebuild (every
   *  12 m walked, and as tiles arrive: 9-21 ms each in lag report #319) copies instead of composing every item again. */
  function packTile(Tl) {
    const a = Tl.items, by = new Map();
    for (let o = 0; o < a.length; o += ITEM) { const key2 = a[o + 8] + '|' + a[o + 9] + '|' + a[o + 10]; (by.get(key2) || by.set(key2, []).get(key2)).push(o); }
    const packs = [];
    for (const [key2, list] of by) {
      const k = a[list[0] + 8], P = PROPS.kinds[PROP_KINDS[k]], n = list.length;
      const XZ = new Float32Array(n * 2), M = new Float32Array(n * 16), C = new Float32Array(n * 3), SM = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const o = list[i];
        qy.setFromAxisAngle(UP, a[o + 3]);
        if (P.align !== 'upright') { nv.set(a[o + 5], a[o + 6], a[o + 7]); q.setFromUnitVectors(UP, nv).multiply(qy); } else q.copy(qy);
        m4.compose(pv.set(a[o], a[o + 1], a[o + 2]), q, sv.setScalar(a[o + 4])).toArray(M, i * 16);
        col.setRGB(a[o + 13], a[o + 14], a[o + 15], THREE.SRGBColorSpace); C[i * 3] = col.r; C[i * 3 + 1] = col.g; C[i * 3 + 2] = col.b;
        SM[i * 2] = a[o + 12]; SM[i * 2 + 1] = a[o + 11]; XZ[i * 2] = a[o]; XZ[i * 2 + 1] = a[o + 2];
      }
      packs.push({ key2, k, n, XZ, M, C, SM });
    }
    Tl.packs = packs;
    return packs;
  }
  function rebuild(cx, cz) {
    const t0 = performance.now();
    budget = 4; let deferred = false;               // (#319: 8 → 4 ms of new prop shapes a rebuild)
    for (const L of byKey.values()) L.length = 0;
    const reachT = T.big + DETAIL_TILE;
    for (const [key, Tl] of tiles) {
      if (Tl === 'pending' || !Tl.items.length) continue;
      if (Math.hypot(Tl.x + DETAIL_TILE / 2 - cx, Tl.z + DETAIL_TILE / 2 - cz) > reachT) continue;
      for (const p of Tl.packs || packTile(Tl)) { let L = byKey.get(p.key2); if (!L) byKey.set(p.key2, L = []); L.push(p); }
    }
    let n = 0;
    for (const M of meshes.values()) M.mesh.count = 0;
    for (const [key2, L] of byKey) {
      if (!L.length) continue;
      const k = L[0].k, R = KR[k] + 20, R2 = R * R;
      // who is in reach (the count first: the mesh is made big enough)
      let cnt = 0;
      for (const p of L) { p.sel ||= new Uint8Array(p.n); for (let i = 0; i < p.n; i++) { const dx = p.XZ[i * 2] - cx, dz = p.XZ[i * 2 + 1] - cz; p.sel[i] = dx * dx + dz * dz <= R2 ? 1 : 0; cnt += p.sel[i]; } }
      if (!cnt) continue;
      const [, lk, st] = key2.split('|').map(Number), M = meshFor(k, lk, st, cnt);
      if (!M) { deferred = true; continue; }
      const mesh = M.mesh;
      const sm = mesh.geometry.getAttribute('aSM'), fd = mesh.geometry.getAttribute('aRkFade');
      const MA = mesh.instanceMatrix.array, CA = mesh.instanceColor.array, SA = sm.array, FA = fd.array;
      let i = 0;
      for (const p of L) for (let j = 0; j < p.n; j++) {
        if (!p.sel[j]) continue;
        for (let e = 0, s0 = j * 16, d0 = i * 16; e < 16; e++) MA[d0 + e] = p.M[s0 + e];
        CA[i * 3] = p.C[j * 3]; CA[i * 3 + 1] = p.C[j * 3 + 1]; CA[i * 3 + 2] = p.C[j * 3 + 2];
        SA[i * 2] = p.SM[j * 2]; SA[i * 2 + 1] = p.SM[j * 2 + 1]; FA[i] = KR[k];
        i++;
      }
      mesh.count = cnt; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; sm.needsUpdate = true; fd.needsUpdate = true;
      n += cnt;
    }
    if (deferred) dirty = true;
    stats.drawn = n; stats.meshes = [...meshes.values()].filter(M => M.mesh.count).length;
    const ms = performance.now() - t0; if (ms > 4) note('detail rebuild ' + Math.round(ms) + ' ms'); stats.rebuildMs = ms; stats.worstMs = Math.max(stats.worstMs, ms);
  }

  // ------------------------------------------------------------ tiles from the workers
  const tiles = new Map();
  let inflight = 0, dirty = false, frame = 0, lastX = 1e9, lastZ = 1e9, wasOn = false;
  // H4 (the player edits layer): refresh(rect) lays the tiles there again (the old one stays until the new arrives); a
  // tile in flight when the ground changed is asked again
  const staleD = new Set(), redoing = new Set();
  function ask(i, j, key, replace = false) {
    inflight++;
    if (!replace) tiles.set(key, 'pending'); else redoing.add(key);
    pool.call({ op: 'detail', tx: i * DETAIL_TILE, tz: j * DETAIL_TILE, step: T.step, low: quality === 'low', lod: T.lod }).then(m => {
      inflight--; redoing.delete(key);
      if (staleD.delete(key)) { const cur = tiles.get(key); ask(i, j, key, !!cur && cur !== 'pending'); return; }
      if (replace && !tiles.has(key)) return;
      const Tl = { x: i * DETAIL_TILE, z: j * DETAIL_TILE, h: m.h, mask: m.mask, items: m.items, cols: m.cols };
      tiles.set(key, Tl); dirty = true;
      stats.tileMs = stats.tileMs ? stats.tileMs * 0.9 + m.ms * 0.1 : m.ms;
      if (!replace) for (const c in m.counts) stats.counts[c] += m.counts[c];
      const slot = mod(j, N) * N + mod(i, N);
      if (owner[slot] === key && (replace || !filled[slot])) { copyIn(slot, Tl); filled[slot] = true; }
    }).catch(e => { inflight--; redoing.delete(key); staleD.delete(key); if (!replace) tiles.delete(key); console.warn('realmkit detail', e?.message || e); });
  }
  /** The detail quality the workers lay tiles at (the same rocks: a clearing lists them at this quality). */
  const opts = { step: T.step, low: quality === 'low', lod: T.lod };
  function refresh(r) {
    let n = 0;
    const i0 = Math.floor((r[0] - 8) / DETAIL_TILE), i1 = Math.floor((r[2] + 8) / DETAIL_TILE), j0 = Math.floor((r[1] - 8) / DETAIL_TILE), j1 = Math.floor((r[3] + 8) / DETAIL_TILE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = i + ':' + j, Tl = tiles.get(key); if (!Tl) continue;
      n++;
      if (Tl === 'pending' || redoing.has(key)) staleD.add(key); else ask(i, j, key, true);
    }
    return n;
  }
  function update(camera, player = null) {
    frame++;
    const c = camera.position, above = c.y - Math.max(realm.planH(c.x, c.z), 0);
    const coverOn = above < COVER_UP, propsOn = above < PROPS_UP;
    cover.group.visible = coverOn;
    // (Far Wilds C4: a kind built once somewhere far away stays as an empty mesh; hidden, it costs nothing a frame — an
    // empty instanced mesh was still walked, sorted and bound every frame and in the shadow pass, more the farther you went)
    for (const M of meshes.values()) M.mesh.visible = propsOn && M.mesh.count > 0;
    if (look?.uniforms?.uGcInfo) look.uniforms.uGcInfo.value.x = coverOn ? 1 : 0;
    if (!propsOn) { wasOn = false; return; }
    // the cover's middle: under the camera on foot; flying, the ground ahead that you look at (its dense layers there)
    camera.getWorldDirection(fwd); const fl = Math.hypot(fwd.x, fwd.z) || 1;
    const ahead = Math.min(reach * 0.55, Math.max(0, above - 4) * 1.6);
    focus.set(c.x + fwd.x / fl * ahead, c.y, c.z + fwd.z / fl * ahead);
    const ci = Math.floor(focus.x / DETAIL_TILE), cj = Math.floor(focus.z / DETAIL_TILE);
    setWindow(ci, cj);
    if (look?.uniforms?.uGcFocus) look.uniforms.uGcFocus.value.set(focus.x, focus.z);
    if (coverOn) cover.update(focus, camera, player);
    // seen from a low flight the plants grow a little (up to 1.6×), so they still read as plants, not stipple
    cover.uniforms.uGcScale.value = coverHeight * (1 + Math.min(0.6, Math.max(0, above - 5) / 50));
    // ask for tiles: the cover's window first, then out to the boulders' reach, nearest first
    if (frame % 3 === 0 && inflight < 2) {
      const want = [], rr = Math.ceil((T.big + 32) / DETAIL_TILE), half = Math.floor(N / 2);
      for (let j = cj - Math.max(rr, half); j <= cj + Math.max(rr, half); j++) for (let i = ci - Math.max(rr, half); i <= ci + Math.max(rr, half); i++) {
        const key = i + ':' + j; if (tiles.has(key)) continue;
        const inWin = i >= winI && i < winI + N && j >= winJ && j < winJ + N;
        const d = Math.hypot((i + 0.5) * DETAIL_TILE - c.x, (j + 0.5) * DETAIL_TILE - c.z);
        if (!inWin && d > T.big + 48) continue;
        want.push([d - (inWin ? 1000 : 0), i, j, key]);
      }
      want.sort((a, b) => a[0] - b[0]);
      for (const [, i, j, key] of want) { if (inflight >= 2) break; ask(i, j, key); }
      // forget tiles far behind
      if (tiles.size > 400) for (const [key, Tl] of tiles) if (Tl !== 'pending' && Math.hypot(Tl.x - c.x, Tl.z - c.z) > T.big * 2 + 400) tiles.delete(key);
    }
    if (dirty || !wasOn || Math.hypot(c.x - lastX, c.z - lastZ) > 12) { if (frame % 2 === 0 || !wasOn) { dirty = false; rebuild(c.x, c.z); lastX = c.x; lastZ = c.z; wasOn = true; } }
    stats.tiles = tiles.size; stats.pending = inflight;
    stats.items = 0; for (const Tl of tiles.values()) if (Tl !== 'pending') stats.items += Tl.items.length / ITEM;
  }
  /** The solid rocks near a point that are DRAWN now → [[x, z, r, top]] (R5: no posts while the rocks are hidden). */
  function colliders(x, z, r = 2) {
    if (!wasOn) return [];
    const out = [], i0 = Math.floor((x - r - 4) / DETAIL_TILE), i1 = Math.floor((x + r + 4) / DETAIL_TILE), j0 = Math.floor((z - r - 4) / DETAIL_TILE), j1 = Math.floor((z + r + 4) / DETAIL_TILE);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const Tl = tiles.get(i + ':' + j); if (!Tl || Tl === 'pending') continue;
      const a = Tl.cols;
      for (let o = 0; o < a.length; o += 4) if (Math.hypot(a[o] - x, a[o + 1] - z) < r + a[o + 2]) out.push([a[o], a[o + 1], a[o + 2], a[o + 3]]);
    }
    return out;
  }
  /** Build every shader this layer will use now (behind the loading screen), not when the first rock shows up. */
  async function warm(camera) {
    const g = new THREE.Group(), dummy = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    dummy.setAttribute('aSM', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
    dummy.setAttribute('aRkFade', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    dummy.setAttribute('aWind', new THREE.BufferAttribute(new Float32Array(dummy.attributes.position.count * 2), 2));
    const list = [...Object.values(mats).map(wrap), ...STONES.map(s => wrap(stoneMaterial(s, { wind })))];
    for (const m of list) { const im = new THREE.InstancedMesh(dummy, m, 1); im.setColorAt(0, col.set(1, 1, 1)); im.frustumCulled = false; g.add(im); }
    scene.add(g);
    try { await renderer.compileAsync(scene, camera); } catch (e) { console.warn('realmkit detail warm', e?.message || e); }
    scene.remove(g); dummy.dispose();
    try { await cover.warm(renderer, camera, scene); } catch { /* the cover builds on first sight instead */ }
  }
  return { group, update, colliders, warm, /** a game's own grass height, the same everywhere (1 = as made) */ setCoverHeight(k) { coverHeight = k; }, stats, cover, get settled() { return inflight === 0; },
    /** H4: the ground changed in [x0, z0, x1, z1] (a player edit): those tiles laid again; opts = the workers' quality. */
    refresh, opts, get refreshing() { return redoing.size + staleD.size; } };
}
