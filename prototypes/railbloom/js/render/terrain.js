// The ground: 64 chunk meshes (one per land tile) on the corner heights, painted by ONE material whose shader reads
// three small textures laid over the whole region — tLand (colour per tile: grass, forest floor, farmland, rock, sand,
// snow, paved lots; linear so kinds blend), tOver (per tile, sharp: zone tints, data views, ghosts) and tParcel (per land
// tile: owner colour for the border lines, dimming of land you don't own in the Land view). Changing a zone is one
// texel; nothing is rebuilt.
import * as THREE from 'three';
import { N, PN, PARCEL, WATER, LAND } from '../sim/worldgen.js';
import { YS, CHUNK, CN } from './units.js';
import { zoneOf } from '../sim/consts.js';
import { makeCanvas } from './canvas.js';

const LAND_RGB = {
  [LAND.GRASS]: [118, 158, 84], [LAND.FOREST]: [74, 112, 60], [LAND.FARM]: [176, 168, 98], [LAND.ROCK]: [138, 132, 122],
  [LAND.SAND]: [214, 200, 152], [LAND.ORE]: [150, 112, 88],
};
const ZONE_RGB = [null, [112, 214, 120], [110, 150, 236], [236, 196, 84]];
const PAVED = { res: [150, 150, 140], com: [126, 128, 132], ind: [120, 116, 108] };

function detailTexture() {
  const S = 256, c = makeCanvas(S, S), g = c.getContext('2d');
  const img = g.createImageData(S, S);
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const v = new Float32Array(S * S);
  for (let o = 0; o < 4; o++) {           // a few octaves of soft blotches, tiled
    const f = 4 << o, amp = 1 / (1 + o * 0.9), grid = [];
    for (let i = 0; i < f * f; i++) grid.push(rnd());
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const gx = x / S * f, gy = y / S * f, xi = Math.floor(gx), yi = Math.floor(gy), fx = gx - xi, fy = gy - yi;
      const s = (a, b) => grid[((b % f) * f) + (a % f)];
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      v[y * S + x] += amp * ((s(xi, yi) * (1 - sx) + s(xi + 1, yi) * sx) * (1 - sy) + (s(xi, yi + 1) * (1 - sx) + s(xi + 1, yi + 1) * sx) * sy);
    }
  }
  for (let i = 0; i < S * S; i++) { const n = v[i] / 2.2 + (rnd() - 0.5) * 0.18; const b = Math.max(0, Math.min(255, n * 255)); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}

export function createTerrain({ scene, mirror, quality = 'medium' }) {
  const W = mirror.world;
  const landData = new Uint8Array(N * N * 4), overData = new Uint8Array(N * N * 4), parcelData = new Uint8Array(PN * PN * 4);
  const tLand = new THREE.DataTexture(landData, N, N, THREE.RGBAFormat); tLand.magFilter = THREE.LinearFilter; tLand.minFilter = THREE.LinearFilter; tLand.colorSpace = THREE.SRGBColorSpace; tLand.flipY = false;
  const tOver = new THREE.DataTexture(overData, N, N, THREE.RGBAFormat); tOver.magFilter = THREE.NearestFilter; tOver.minFilter = THREE.NearestFilter; tOver.colorSpace = THREE.SRGBColorSpace;
  const tParcel = new THREE.DataTexture(parcelData, PN, PN, THREE.RGBAFormat); tParcel.magFilter = THREE.NearestFilter; tParcel.minFilter = THREE.NearestFilter; tParcel.colorSpace = THREE.SRGBColorSpace;
  const U = { tLand: { value: tLand }, tOver: { value: tOver }, tParcel: { value: tParcel }, tDetail: { value: detailTexture() }, uGrid: { value: 0 }, uLandMode: { value: 0 }, uN: { value: N } };

  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform sampler2D tLand, tOver, tParcel, tDetail; uniform float uGrid, uLandMode, uN;`)
      .replace('#include <map_fragment>', `
      vec2 uvT = vW.xz / uN;
      vec4 L = texture2D(tLand, uvT);
      vec3 col = L.rgb;
      float dn = texture2D(tDetail, vW.xz * 0.21).r, dn2 = texture2D(tDetail, vW.xz * 1.7).r;
      col *= 0.78 + 0.3 * dn + 0.14 * (dn2 - 0.5);
      float rows = sin((vW.x * 0.62 + vW.z * 0.78) * 10.0);
      col *= 1.0 - L.a * 0.09 * smoothstep(-0.2, 0.2, rows);
      vec4 O = texture2D(tOver, uvT);
      col = mix(col, O.rgb, O.a);
      vec2 fq = abs(fract(vW.xz) - 0.5);
      float gl = smoothstep(0.455, 0.5, max(fq.x, fq.y));
      col = mix(col, col * 0.62, gl * uGrid);
      vec2 pf = fract(vW.xz / ${PARCEL.toFixed(1)}); vec2 pd = min(pf, 1.0 - pf) * ${PARCEL.toFixed(1)};
      float edge = 1.0 - smoothstep(0.06, 0.22, min(pd.x, pd.y));
      vec4 P = texture2D(tParcel, vW.xz / uN);
      col = mix(col, P.rgb, edge * mix(0.55 * step(0.01, P.a) * P.a, 0.3 + 0.6 * P.a, uLandMode));
      col *= mix(1.0, 0.84, uLandMode * (1.0 - step(0.5, P.a)));
      diffuseColor.rgb = col;`);
  };
  mat.customProgramCacheKey = () => 'railbloom-terrain';

  const group = new THREE.Group(); group.name = 'terrain';
  scene.add(group);
  const chunks = [];
  const H = W.H, S1 = N + 1;
  const hRaw = (x, z) => H[Math.max(0, Math.min(N, z)) * S1 + Math.max(0, Math.min(N, x))] * YS;
  let shaper = null;                          // rails press cuttings and embankments into the ground (Transit Kit shapeGround)
  const hAt = (x, z) => { const h = hRaw(x, z); return shaper ? shaper(x, z, h) : h; };
  const shaped = new Set();

  function buildChunk(c) {
    const cx = c % CN, cz = (c - cx) / CN, x0 = cx * CHUNK, z0 = cz * CHUNK, n = CHUNK + 1;
    const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i, z = z0 + j, k = (j * n + i) * 3;
      pos[k] = x; pos[k + 1] = hAt(x, z); pos[k + 2] = z;
      const dx = hAt(x + 1, z) - hAt(x - 1, z), dz = hAt(x, z + 1) - hAt(x, z - 1);
      const l = Math.hypot(dx, 2, dz); nor[k] = -dx / l; nor[k + 1] = 2 / l; nor[k + 2] = -dz / l;
    }
    const idx = [];
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) {
      const a = j * n + i, b = a + 1, d = a + n, e = d + 1;
      // split along the flatter diagonal
      if (Math.abs(pos[a * 3 + 1] - pos[e * 3 + 1]) < Math.abs(pos[b * 3 + 1] - pos[d * 3 + 1])) idx.push(a, d, e, a, e, b); else idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.userData.chunk = c;
    return m;
  }
  for (let c = 0; c < CN * CN; c++) { const m = buildChunk(c); chunks.push(m); group.add(m); }
  function rebuild(c) { const old = chunks[c]; const m = buildChunk(c); group.remove(old); old.geometry.dispose(); chunks[c] = m; group.add(m); }

  // the map's edge: a skirt of earth down out of sight, so the region reads as a slab on the sea
  {
    const pos = [], idx = [];
    const edge = [];
    for (let k = 0; k <= N; k++) edge.push([k, 0]); for (let k = 1; k <= N; k++) edge.push([N, k]); for (let k = N - 1; k >= 0; k--) edge.push([k, N]); for (let k = N - 1; k > 0; k--) edge.push([0, k]); edge.push([0, 0]);
    for (const [x, z] of edge) { pos.push(x, hAt(x, z), z, x, -60 * YS, z); }
    for (let k = 0; k < edge.length - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const skirt = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#4d4033', roughness: 1, side: THREE.DoubleSide }));
    group.add(skirt);
  }

  // ---- colours per tile
  function landColour(i) {
    const x = i % N, z = (i - x) / N, wv = W.water[i];
    const h = (H[z * S1 + x] + H[z * S1 + x + 1] + H[(z + 1) * S1 + x] + H[(z + 1) * S1 + x + 1]) / 4;
    const slope = Math.max(H[z * S1 + x], H[z * S1 + x + 1], H[(z + 1) * S1 + x], H[(z + 1) * S1 + x + 1]) - Math.min(H[z * S1 + x], H[z * S1 + x + 1], H[(z + 1) * S1 + x], H[(z + 1) * S1 + x + 1]);
    let c, farm = 0;
    if (wv) { const depth = Math.max(0, W.wl[i] - h); const t = Math.min(1, depth / 14); c = [196 - 120 * t, 182 - 100 * t, 140 - 60 * t]; }
    else {
      c = LAND_RGB[W.land[i]].slice();
      if (W.land[i] === LAND.FARM) farm = 255;
      // grey and pale with height, snow on the high peaks, rock on steep faces
      const hi = Math.max(0, Math.min(1, (h - 70) / 160));
      c = c.map((v, k) => v + ([150, 146, 138][k] - v) * hi * 0.7);
      if (slope > 10) { const s = Math.min(1, (slope - 10) / 14); c = c.map((v, k) => v + ([128, 122, 114][k] - v) * s); }
      if (h > 235) { const s = Math.min(1, (h - 235) / 30); c = c.map(v => v + (240 - v) * s); }
      const b = mirror.bld[i];
      if (b >= 0) { const B = mirror.buildings[b]; if (B) { const p = B.civic ? (B.kind === 'park' || B.kind === 'plaza' ? null : PAVED.com) : B.kind === 'res' && B.lvl === 1 ? null : PAVED[B.kind]; if (p) { c = p; farm = 0; } else farm = 0; } }
      if (mirror.road[i] && mirror.struct[i] === 0) farm = 0;
    }
    const k = i * 4; landData[k] = c[0]; landData[k + 1] = c[1]; landData[k + 2] = c[2]; landData[k + 3] = farm;
  }
  for (let i = 0; i < N * N; i++) landColour(i);
  tLand.needsUpdate = true;

  // ---- overlay: zone tints (empty zoned land shows its colour; built lots only faintly), or a data view
  let view = null, viewData = null, viewRamp = null;
  /** Is a street (not a highway, not a bridge or tunnel) within two tiles, straight across? */
  const nearStreet = (i) => { const x = i % N, z = (i - x) / N; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let s = 1; s <= 2; s++) { const xx = x + dx * s, zz = z + dz * s; if (xx < 0 || zz < 0 || xx >= N || zz >= N) break; const j = zz * N + xx, r = mirror.road[j]; if (r && r < 3 && mirror.struct[j] === 0) return true; } return false; };
  function overColour(i) {
    const k = i * 4;
    if (view && viewData) {
      const v = viewData[i];
      if (W.water[i] || (view.onlyRoads && !mirror.road[i]) || (view.skipZero && !v)) { overData[k + 3] = 0; return; }
      const c = viewRamp(v / 255);
      overData[k] = c[0]; overData[k + 1] = c[1]; overData[k + 2] = c[2]; overData[k + 3] = view.alpha ?? 165;
      return;
    }
    const z = zoneOf(mirror.zone[i]);
    if (!z || mirror.road[i]) { overData[k + 3] = 0; return; }
    const c = ZONE_RGB[z], built = mirror.bld[i] >= 0;
    // R7: zoned land too far behind a street to be built on shows pale — the bright strip is where homes will rise
    overData[k] = c[0]; overData[k + 1] = c[1]; overData[k + 2] = c[2]; overData[k + 3] = built ? 30 : nearStreet(i) ? 96 : 34;
  }
  for (let i = 0; i < N * N; i++) overColour(i);
  tOver.needsUpdate = true;

  function paintParcels(pid) {
    for (let p = 0; p < PN * PN; p++) {
      const P = mirror.parcels[p], k = p * 4;
      const col = P?.owner ? new THREE.Color(mirror.players[P.owner]?.color || '#ffffff') : null;
      const mine = P?.owner === pid || P?.access?.includes(pid) || P?.access?.includes('all');
      if (col) { parcelData[k] = col.r * 255; parcelData[k + 1] = col.g * 255; parcelData[k + 2] = col.b * 255; parcelData[k + 3] = mine ? 255 : 150; }
      else { parcelData[k] = 255; parcelData[k + 1] = 255; parcelData[k + 2] = 255; parcelData[k + 3] = 0; }
    }
    tParcel.needsUpdate = true;
  }

  return {
    group, chunks, uniforms: U,
    /** Tiles changed: repaint their texels (cheap). */
    tilesChanged(list) {
      for (const i of list) {
        landColour(i); overColour(i);
        // a street that came or went changes how the zoned land two tiles either side of it is shown
        const x = i % N, z = (i - x) / N;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let s = 1; s <= 2; s++) { const xx = x + dx * s, zz = z + dz * s; if (xx >= 0 && zz >= 0 && xx < N && zz < N && mirror.zone[zz * N + xx]) overColour(zz * N + xx); }
      }
      tLand.needsUpdate = true; tOver.needsUpdate = true;
    },
    repaintAll() { for (let i = 0; i < N * N; i++) { landColour(i); overColour(i); } tLand.needsUpdate = true; tOver.needsUpdate = true; },
    paintParcels,
    /** Rails changed: rebuild the chunks the track bed touches (and those it used to). */
    setShaper(fn, shape) {
      shaper = fn;
      const now = new Set();
      if (shape) for (let c = 0; c < CN * CN; c++) { const cx = c % CN, cz = (c - cx) / CN; if (shape.touches(cx * CHUNK - 1, cz * CHUNK - 1, (cx + 1) * CHUNK + 1, (cz + 1) * CHUNK + 1)) now.add(c); }
      for (const c of new Set([...now, ...shaped])) rebuild(c);
      shaped.clear(); for (const c of now) shaped.add(c);
    },
    /** A data view on the ground (null = zones). ramp(t 0..1) → [r,g,b]. */
    setView(v, data, ramp) { view = v; viewData = data; viewRamp = ramp; for (let i = 0; i < N * N; i++) overColour(i); tOver.needsUpdate = true; },
    setGrid(v) { U.uGrid.value = v; },
    setLandMode(v) { U.uLandMode.value = v ? 1 : 0; },
    material: mat,
  };
}
