// Planet Kit — forests from far away (M3.5, owner: "trees stay visible from altitude"). Beyond the near ring's crowns
// (~1 km) a forest is drawn as clumps of canopy — each a soft lump the size of a group of trees — in three rings that get
// sparser and bigger with distance (80 m, 170 m and 340 m apart), out to ~20 km; past that the ground's own painted
// canopy (the alpha of the ground colour) carries it, so from orbit a forest is a textured green. Every ring fades in
// and out over a band (dithered), the first one where the near crowns fade out — no pops.
//
//   planForestTile(gen, key) → plain data (in a worker): the clumps of one level-9 patch (~1.8 km), three densities
//   const forest = createForest({ THREE, scene, gen, pool, tier, atmo })
//   forest.update(cam, sunDir, day, now)
import { faceDir, nodeRect, nodeSize, nodeKey, parseKey, cubeToFace, sphereToCube, cubePoint } from './sphere.js';
import { canopyOf } from './planetgen.js';
import { ATMO } from './shaders.js';
import { makeNoise3 } from './noise.js';

// (M6) groves and gaps: one noise field over the whole planet (the same for every ring, so the rings agree where they
// hand over) — woods gather into groves (~700 m and ~220 m) with clearings between, and each grove has its own tint
const groveNoise = makeNoise3(4711), tintNoise = makeNoise3(9127);
export function groveAt(x, y, z) {   // planet-centred metres → 0 (clearing) … 1 (deep grove)
  const a = groveNoise(x / 700, y / 700, z / 700), b = groveNoise(x / 220 + 31.7, y / 220, z / 220);
  const v = 0.5 + 0.62 * a + 0.3 * b;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export const TILE_LEVEL = 9;
const SPACINGS = [80, 170, 340];
const hash = (a, b, c) => { let h = Math.imul(a | 0, 0x8da6b343) ^ Math.imul(b | 0, 0xd8163841) ^ Math.imul(c | 0, 0xcb1ab31f); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

export function tileKeyAt(dir) {
  const fu = cubeToFace(sphereToCube(dir)), n = 2 ** TILE_LEVEL;
  return nodeKey(fu.f, TILE_LEVEL, Math.min(n - 1, Math.max(0, Math.floor((fu.u + 1) / 2 * n))), Math.min(n - 1, Math.max(0, Math.floor((fu.v + 1) / 2 * n))));
}
export function tileCentre(key) { const { f, level, i, j } = parseKey(key), { u0, v0, s } = nodeRect(level, i, j); return faceDir(f, u0 + s / 2, v0 + s / 2); }

/** The clumps of one tile: for each ring a Float32Array of [x, y, z (planet-centred, relative to the tile's centre on
 *  the sea-level sphere), radius, height, r, g, b] per clump. */
export function planForestTile(gen, key) {
  const { f, level, i, j } = parseKey(key), { u0, v0, s } = nodeRect(level, i, j);
  const R = gen.R, F = gen.features, c0 = tileCentre(key).map(v => v * R);
  const tileM = nodeSize(R, level), h3 = [0, 0, 0], col = [0, 0, 0, 0], d = [0, 0, 0];
  const rings = SPACINGS.map((sp, ring) => {
    const n = Math.max(1, Math.round(tileM / sp)), out = [];
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const r1 = hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 1), r2 = hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 2), r3 = hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 3);
      faceDir(f, u0 + (a + r1) / n * s, v0 + (b + r2) / n * s, d);       // anywhere in its cell: no grid shows
      gen.heights(d[0], d[1], d[2], sp / 4, h3);
      if (h3[0] < 1.5) continue;
      gen.colorAt(d[0], d[1], d[2], h3[2], col, sp);
      const canopy = col[3];
      const px = d[0] * R, py = d[1] * R, pz = d[2] * R, grove = groveAt(px, py, pz);
      // groves and clearings: the noise decides how many cells keep a clump (full in a grove, few at its edge, none in
      // a clearing); the forest's overall share stays near the ground's canopy share
      const gs = Math.min(1, Math.max(0, (grove - 0.2) / 0.55)), gk = gs * gs * (3 - 2 * gs);
      if (!(r3 < canopy * (0.22 + 1.5 * gk))) continue;
      if (F) { const rv = F.riverNear(d); if (rv && rv.d < rv.width / 2 + sp * 0.4) continue; const tw = F.townNear(d); if (tw && tw.d < tw.town.radius * 1.2 + sp * 0.4) continue; const lk = F.lakeNear?.(d); if (lk && lk.d < sp * 0.4) continue; }
      const r4 = hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 4);
      // a clump of crowns: round, about as tall as it is wide (flat discs read as ripples from above, not as trees)
      // sizes vary a lot (a few big old crowns, many small ones), bigger in the heart of a grove; heights vary too
      const r6 = hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 6);
      const rad = sp * (0.18 + 0.2 * r4 + 0.22 * r4 * r4 * r4 + 0.2 * gk), hgt = rad * (0.95 + 0.85 * r2 * r2 + 0.3 * r6);
      const g = h3[0];
      // a crown green from the ground's own colour (the forest floor of that biome), lifted a little
      // a crown green from the ground's own colour (the forest floor of that biome), each clump a little lighter or darker
      const sh = 0.8 + 0.4 * hash(i * 4099 + a, j * 4253 + b, f * 31 + ring * 7 + 5);
      // each grove its own tint (yellower, bluer, darker), each clump a little off that
      const tn = tintNoise(px / 900, py / 900, pz / 900), tw2 = (r6 - 0.5) * 0.12;
      const cr = col[0] * 0.72 * sh * (1 + 0.22 * tn + tw2), cg = col[1] * 1.08 * sh * (1 + 0.05 * tn), cb = col[2] * 0.58 * sh * (1 - 0.25 * tn - tw2);   // a little brighter than the floor: blobs, not holes
      out.push(d[0] * (R + g) - c0[0], d[1] * (R + g) - c0[1], d[2] * (R + g) - c0[2], rad, hgt, cr, cg, cb);
    }
    return new Float32Array(out);
  });
  return { key, centre: c0, rings };
}

const RANGES = { low: [[700, 950, 1800, 2300], [1800, 2300, 4500, 5500]], medium: [[800, 1000, 2800, 3300], [2800, 3300, 7500, 8500], [7500, 8500, 17000, 20000]], high: [[850, 1050, 2800, 3300], [2800, 3300, 7500, 8500], [7500, 8500, 18000, 21000]] };

/** A dome: a ring of n at the foot (sunk a little), one at 60 % height, a top point; normals of the ball it is cut from. */
function dome(THREE, n) {
  const pos = [], idx = [];
  for (const [y, r] of [[-0.35, 0.94], [0.5, 0.87]]) for (let k = 0; k < n; k++) { const a = (k + (y > 0 ? 0.5 : 0)) / n * Math.PI * 2; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); }
  pos.push(0, 1, 0);
  for (let k = 0; k < n; k++) { const a = k, b = (k + 1) % n, c = n + k, d = n + (k + 1) % n; idx.push(a, c, b, b, c, d, c, 2 * n, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.slice(), 3)); g.setIndex(idx);
  return g;
}
/** The same shape with shared corners (an index), without the addon (this file also loads in Node for the tests). */
function indexed(THREE, g) {
  const p = g.attributes.position, map = new Map(), pos = [], idx = [];
  for (let k = 0; k < p.count; k++) {
    const key = [p.getX(k), p.getY(k), p.getZ(k)].map(v => Math.round(v * 1e4)).join();
    if (!map.has(key)) { map.set(key, pos.length / 3); pos.push(p.getX(k), p.getY(k), p.getZ(k)); }
    idx.push(map.get(key));
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(pos.slice(), 3)); out.setIndex(idx);
  return out;
}

export function createForest({ THREE, scene, gen, pool, tier = 'medium', atmo }) {
  const ranges = RANGES[tier] || RANGES.medium;
  const reach = ranges[ranges.length - 1][3];
  const R = gen.R;
  const tiles = new Map();             // key → data | 'pending'
  // one lump: a soft dome (round normals), its foot at y = 0, top at y = 1
  // indexed (12 corners shared, not 60): tens of thousands of clumps, so every vertex counts
  const geo0 = dome(THREE, 9);         // a low dome (27 triangles; tens of thousands of them), round normals: no facets show
  { const p = geo0.attributes.position, n = geo0.attributes.normal; for (let k = 0; k < p.count; k++) { const v = new THREE.Vector3(p.getX(k), p.getY(k), p.getZ(k)).normalize(); n.setXYZ(k, v.x, v.y, v.z); p.setY(k, p.getY(k) * 0.5 + 0.5); } }
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = geo0.index; geo.setAttribute('position', geo0.attributes.position); geo.setAttribute('normal', geo0.attributes.normal);
  const MAX = tier === 'low' ? 9000 : tier === 'high' ? 36000 : 24000;
  const aOff = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), aSize = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), aCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  geo.setAttribute('aOff', aOff); geo.setAttribute('aSize', aSize); geo.setAttribute('aCol', aCol);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    defines: { ATMO_STEPS: 1, ATMO_STEP_LEN: '20000.0' },
    uniforms: { ...atmo, uAnchor: { value: new THREE.Vector3() }, uSunLight: { value: 4.4 }, uAmbL: { value: 1.0 }, uRanges: { value: ranges.map(r => new THREE.Vector4(...r)).concat(Array(3 - ranges.length).fill(new THREE.Vector4(0, 0, 0, 0))) } },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ${ATMO}
      attribute vec3 aOff, aSize, aCol;
      uniform vec3 uAnchor;
      uniform vec4 uRanges[3];
      varying vec3 vCol, vN, vIns, vTrans; varying float vFade, vY;
      void main() {
        vY = position.y;
        vec3 up = normalize(uAnchor + aOff);
        vec3 E = normalize(cross(vec3(0.0, 1.0, 0.0), up)); vec3 N = cross(up, E);
        // (M6) three crown shapes from the clump's own numbers (no new data: its size is already random): a round
        // dome, a tall pointed one (a stand of conifers) and a broad lumpy one, each turned and lobed its own way
        float sd = fract(aSize.x * 5.173 + aSize.y * 2.297);
        float kind = sd < 0.18 ? 1.0 : (sd < 0.55 ? 2.0 : 0.0), ph = sd * 37.0;
        vec3 q = position;
        float ang = atan(q.z, q.x) + ph;
        float lobe = 1.0 + (0.07 + 0.05 * float(kind == 2.0)) * sin(ang * 3.0) + 0.04 * sin(ang * 5.0 + ph * 1.7);
        float top = smoothstep(0.55, 1.0, q.y);
        q.xz *= mix(lobe, 1.0, top * 0.6);
        if (kind == 1.0) q.xz *= 1.0 - 0.45 * smoothstep(0.2, 1.0, q.y);          // pointed: narrower towards the top
        if (kind == 2.0) { q.xz *= 1.12; q.y *= 0.85; }                           // broad and low
        q.xz += vec2(cos(ph), sin(ph)) * 0.1 * top;                              // the top leans a little
        vec3 lp = vec3(q.x * aSize.x, q.y * aSize.y * (kind == 1.0 ? 1.2 : 1.0), q.z * aSize.x);
        vec3 w = (modelMatrix * vec4(aOff, 1.0)).xyz + E * lp.x + up * (lp.y - 0.3 * aSize.y) + N * lp.z;
        vN = normalize(E * normal.x + up * normal.y + N * normal.z);
        vCol = aCol;
        float d = length(w);
        vec4 rg = uRanges[int(aSize.z + 0.5)];
        vFade = smoothstep(rg.x, rg.y, d) * (1.0 - smoothstep(rg.z, rg.w, d));
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        #include <logdepthbuf_vertex>
        vec3 dir = w / max(d, 1e-3); float g; vec2 sp = atmoSpan(dir, g); float t1 = min(sp.y, d);
        if (t1 > sp.x) { atmoMarch(dir, sp.x, t1, vIns, vTrans); vIns = duskGrade(vIns, dir); } else { vIns = vec3(0.0); vTrans = vec3(1.0); }
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uSun; uniform float uSunLight, uAmbL;
      varying vec3 vCol, vN, vIns, vTrans; varying float vFade, vY;
      void main() {
        #include <logdepthbuf_fragment>
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        if (n > vFade) discard;
        vec3 N = normalize(vN);
        float l = max(dot(N, uSun) * 0.55 + 0.45, 0.0);
        // dark low down (the shade between crowns), lit on top
        vec3 col = pow(vCol, vec3(2.2)) * (uSunLight * l * 0.8 + uAmbL) * (0.6 + 0.4 * smoothstep(0.3, 1.0, vY));
        col = col * vTrans + vIns;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.name = 'far forest';
  scene.add(mesh);
  let anchor = null, lastCam = null, dirty = false, frameNo = 0;
  const stats = { tiles: 0, clumps: 0, pending: 0 };

  // the tiles within reach, walked on the camera tile's face grid (cheap); tiles past the face's edge are found by
  // stepping off the cube face and asking which face that lands on
  const tileM = nodeSize(R, TILE_LEVEL), NT = 2 ** TILE_LEVEL, cp = [0, 0, 0], cd = [0, 0, 0];
  let wantCache = null, wantAt = null;
  function wanted(cam) {
    if (wantCache && Math.hypot(cam[0] - wantAt[0], cam[1] - wantAt[1], cam[2] - wantAt[2]) < 400) return wantCache;
    const r = Math.hypot(...cam), alt = r - R;
    const flat = Math.sqrt(Math.max(0, reach * reach - alt * alt)) + tileM;
    const here = parseKey(tileKeyAt(cam.map(v => v / r)));
    const n = Math.ceil(flat / tileM) + 1, out = new Map();
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      if ((di * di + dj * dj) * tileM * tileM > (flat + tileM) * (flat + tileM)) continue;
      const i = here.i + di, j = here.j + dj;
      let key;
      if (i >= 0 && j >= 0 && i < NT && j < NT) key = nodeKey(here.f, TILE_LEVEL, i, j);
      else {
        cubePoint(here.f, -1 + (i + 0.5) * 2 / NT, -1 + (j + 0.5) * 2 / NT, cp);
        const l = Math.hypot(...cp); cd[0] = cp[0] / l; cd[1] = cp[1] / l; cd[2] = cp[2] / l;
        key = tileKeyAt(cd);
      }
      if (out.has(key)) continue;
      const c = tileCentre(key), dist = Math.hypot(c[0] * R - cam[0], c[1] * R - cam[1], c[2] * R - cam[2]);
      if (dist < reach + tileM) out.set(key, dist);
    }
    wantCache = out; wantAt = cam.slice();
    return out;
  }
  function rebuild(cam, want) {
    anchor = cam.slice();
    let n = 0;
    const tile = nodeSize(R, TILE_LEVEL);
    for (const [key, dist] of [...want.entries()].sort((x, y) => x[1] - y[1])) {
      const t = tiles.get(key); if (!t || t === 'pending') continue;
      for (let ring = 0; ring < ranges.length; ring++) {
        const [, , , out1] = ranges[ring], in0 = ranges[ring][0];
        if (dist - tile > out1 || dist + tile < in0) continue;
        const A = t.rings[ring];
        for (let k = 0; k < A.length && n < MAX; k += 8) {
          aOff.setXYZ(n, t.centre[0] + A[k] - anchor[0], t.centre[1] + A[k + 1] - anchor[1], t.centre[2] + A[k + 2] - anchor[2]);
          aSize.setXYZ(n, A[k + 3], A[k + 4], ring);
          aCol.setXYZ(n, A[k + 5], A[k + 6], A[k + 7]);
          n++;
        }
      }
    }
    geo.instanceCount = n;
    for (const a of [aOff, aSize, aCol]) { a.needsUpdate = true; a.updateRanges = []; }
    stats.clumps = n; dirty = false;
  }

  function update(cam, sunDir, day = 1, now = 0) {
    frameNo++;
    const alt = Math.hypot(...cam) - R;
    mesh.visible = alt < reach && !api.hidden;
    if (!mesh.visible) return;
    if (anchor) { mesh.position.set(anchor[0] - cam[0], anchor[1] - cam[1], anchor[2] - cam[2]); mat.uniforms.uAnchor.value.set(anchor[0], anchor[1], anchor[2]); }
    mat.uniforms.uSunLight.value = 4.4 * day; mat.uniforms.uAmbL.value = 0.9 * day + 0.1;
    const moved = !lastCam || Math.hypot(cam[0] - lastCam[0], cam[1] - lastCam[1], cam[2] - lastCam[2]) > 250;
    if (!moved && frameNo % 30 !== 0 && !dirty) return;
    if (moved) lastCam = cam.slice();
    const want = wanted(cam);
    for (const [key] of [...want.entries()].sort((x, y) => x[1] - y[1])) {
      if (tiles.has(key)) continue;
      if (pool.free() < 2) break;
      const job = pool.request({ type: 'forest', key }); if (!job) break;
      tiles.set(key, 'pending');
      job.then(t => { tiles.set(key, t); dirty = true; }, () => tiles.delete(key));
    }
    if (tiles.size > 900) for (const k of tiles.keys()) { if (!want.has(k) && tiles.get(k) !== 'pending') tiles.delete(k); if (tiles.size < 700) break; }
    stats.tiles = [...tiles.values()].filter(t => t !== 'pending').length; stats.pending = tiles.size - stats.tiles;
    if (dirty || moved && (!anchor || Math.hypot(cam[0] - anchor[0], cam[1] - anchor[1], cam[2] - anchor[2]) > 600)) rebuild(cam, want);
  }
  const settled = () => ![...tiles.values()].includes('pending');
  // a one-clump copy for warming the shader before the first view (an empty instanced draw compiles nothing)
  function warmMesh() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal);
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array([0, -1e5, 0]), 3)); g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 0]), 3)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array([0.2, 0.4, 0.2]), 3));
    g.instanceCount = 1; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
  }
  const api = { update, stats, mesh, settled, warmMesh, material: mat, hidden: false };
  return api;
}
