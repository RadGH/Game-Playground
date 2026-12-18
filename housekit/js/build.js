// House Kit — the three.js "build its pieces" step. Parts from js/describe.js become painted triangles: every part is
// laid on the ONE texture atlas (textures/atlas.webp, Codex-painted, see data/atlas.json) with a small shader that
// repeats each atlas square on its own, so a whole town chunk — walls, roofs, decorations, yard clutter — is one mesh
// and one draw call. Kenney kit pieces (CC0) keep their shapes; each of their triangles takes the look its palette
// square stands for (plaster panel, timber frame, shutters…).
//
//   const kit = await loadHouseKit({ quality })          kit.S (styles)  kit.A (atlas)  kit.material
//   const sink = kit.sink()                              growable triangle list
//   kit.addParts(sink, parts, frame)                     frame = { at:[x,z], facing, y0 } (house) or null (world parts)
//   const geo = sink.geometry()                          one BufferGeometry: position, normal, uv, tile, color, hkCut
//
// CUTAWAY + NIGHT WINDOWS (2026-12-01, for Larkfield's "buildings open by cutaway in place"): a house added with
// frame.cut = { tag, w, d, seed } stamps every vertex with hkCut = (tag, flags, floor y, lights seed); flags: 1 = part of
// the house, 2 = the north (back) wall band, 4 = window glass. The ONE material then, from uniforms only (no rebuild):
//   setCutaway(material, tag)        tag's house: everything above floor + 1.1 m sinks to that line (the back wall to
//                                    floor + 2.6 m), so you see into it from the fixed camera; 0 = none
//   setNight(material, night, hour)  night 0..1 lifts lit windows to the reserved window warm (#ffd890); each house's
//                                    seed gives its own lights-on time (dusk + 0-1.5 h) and bedtime (21:00-00:30)
//   setLit(material, tag)            this house's windows lit whenever it is night (a farmhouse with someone in)
// material.userData.kind = 'building' (the pixel-art pass reads one ink per kind).
//
// BUILDING SITES + LIGHT STRIPS (H9, 2026-12-12, Farhaul): more flags — 8 = a site's stakes, 16 = its scaffold, 32 = a
// prefab's steel frame, 64 = a light strip (glows: a little by day, fully at night, in uHkStrip's colour); 128 (R9, 2026-12-18) = a glowing
// part in its OWN tint (look 'glow': light orbs, warning lamps, energy cores — brighter than a strip by day, fully at night). Up to HK_SITES
// houses at once are building sites, each with its own clip height (js/frontier.js siteState), again uniforms only:
//   setSite(material, tag, state)    state = siteState(house, stage, S) (null / stage 5 = finished: stakes and scaffold go)
// A stake or scaffold vertex of a house that is not a site is never drawn.
//
// Texture coordinates are worked out in metres from the house's own origin, so plaster and stone courses run on
// across neighbouring pieces and start at the floor line.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { markPainted } from '../../shared/texfilter.js';   // O9: Crisp / Smooth texture setting

const ROOT = new URL('../../', import.meta.url);                 // the playground folder
const HERE = new URL('../', import.meta.url);                    // housekit/
const KIT = { town: 'assets/kenney/fantasy-town/', survival: 'assets/kenney/survival/' };
const loader = new GLTFLoader();

// ---------------------------------------------------------------- Kenney pieces: geometry + the palette square per triangle
const pieceCache = new Map();
/** A kit piece as a non-indexed geometry (position, normal) + per triangle its palette square ('col,row') and whether
 *  it stands out of the wall face (shutters, sills: 'trim'). */
export function kitPiece(kit, id) {
  const key = kit + ':' + id;
  if (!pieceCache.has(key)) pieceCache.set(key, loader.loadAsync(new URL(KIT[kit] + id + '.glb', ROOT).href).then(g => {
    g.scene.updateMatrixWorld(true);
    const pos = [], nrm = [], cell = [], trim = [];
    const wall = id.startsWith('wall');
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (!mats[0]?.map) return;                                   // (a fountain's water has no picture: drawn by the kit)
      let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (geo.index) geo = geo.toNonIndexed();
      const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
      for (let i = 0; i < P.count; i += 3) {
        const u = (U.getX(i) + U.getX(i + 1) + U.getX(i + 2)) / 3, v = (U.getY(i) + U.getY(i + 1) + U.getY(i + 2)) / 3;
        const key = Math.floor(u * 16) + ',' + Math.floor(v * 4);
        cell.push(key);
        // shutters and sills: wood (the timber square) standing out of the wall face
        const mn = Math.min(P.getX(i), P.getX(i + 1), P.getX(i + 2));
        trim.push(wall && key === '9,3' && mn < 0.395);
        for (let k = 0; k < 3; k++) { pos.push(P.getX(i + k), P.getY(i + k), P.getZ(i + k)); nrm.push(N.getX(i + k), N.getY(i + k), N.getZ(i + k)); }
      }
    });
    if (!pos.length) return null;
    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), cell, trim, tris: cell.length };
  }).catch(e => { console.warn('housekit piece', key, e); return null; }));
  return pieceCache.get(key);
}

// ---------------------------------------------------------------- generated shapes: triangle lists in the part's frame
// each returns { pos: [...], nrm?: [...], uv?: [...], face?: [...] } — face = per triangle 'top' | 'bottom' | 'side'
function boxTris(w, h, d) {
  const x = w / 2, y = h / 2, z = d / 2, pos = [], face = [];
  const quad = (a, b, c, d_, f) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d_); face.push(f, f); };
  quad([-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z], 'top');
  quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], 'bottom');
  quad([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], 'endz');
  quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], 'endz');
  quad([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], 'endx');
  quad([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], 'endx');
  return { pos, face };
}
function cylTris(rt, rb, h, n, capTop = true, capBottom = true) {
  const pos = [], face = [], y0 = -h / 2, y1 = h / 2;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
    const b0 = [Math.sin(a0) * rb, y0, Math.cos(a0) * rb], b1 = [Math.sin(a1) * rb, y0, Math.cos(a1) * rb];
    const t0 = [Math.sin(a0) * rt, y1, Math.cos(a0) * rt], t1 = [Math.sin(a1) * rt, y1, Math.cos(a1) * rt];
    pos.push(...b0, ...b1, ...t1, ...b0, ...t1, ...t0); face.push('side', 'side');
    if (capTop && rt > 0.001) { pos.push(0, y1, 0, ...t0, ...t1); face.push('top'); }
    if (capBottom && rb > 0.001) { pos.push(0, y0, 0, ...b1, ...b0); face.push('bottom'); }
  }
  return { pos, face };
}
function coneTris(rb, h, n) { return cylTris(0.0001, rb, h, n, false, true); }
function quadTris(w, h, fit) {
  const x = w / 2, y = h / 2, pos = [-x, -y, 0, x, -y, 0, x, y, 0, -x, -y, 0, x, y, 0, -x, y, 0];
  const e = 0.999, uv = fit ? [0, e, e, e, e, 0, 0, e, e, 0, 0, 0] : null;      // image rows run down: v 0 = top
  return { pos, uv, face: ['side', 'side'] };
}
let blobBase = null;
function blobTris(r) {
  if (!blobBase) { const g = new THREE.IcosahedronGeometry(1, 0); blobBase = Array.from(g.attributes.position.array); g.dispose(); }
  const pos = blobBase.map((v, i) => v * r * (i % 3 === 1 ? 0.8 : 1));
  return { pos, face: new Array(pos.length / 9).fill('side') };
}
/** A sphere (R9, 2026-12-18): n segments round, m rings from pole to pole; half = only the upper half (a dome on its rim). */
function sphereTris(r, n = 12, m = 6, half = false) {
  const pos = [], face = [], P = (i, j) => { const th = (half ? 0.5 : 1) * Math.PI * j / m, ph = i / n * Math.PI * 2; return [Math.sin(th) * Math.sin(ph) * r, Math.cos(th) * r, Math.sin(th) * Math.cos(ph) * r]; };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    if (j > 0) { pos.push(...a, ...d, ...b); face.push('side'); }
    if (j < m - 1 || half) { pos.push(...b, ...d, ...c); face.push('side'); }
  }
  return { pos, face };
}
/** A torus (R9): ring radius R, tube radius r, n segments round the ring, m round the tube; the ring lies flat (in x-z). */
function torusTris(R, r, n = 16, m = 6) {
  const pos = [], face = [], P = (i, j) => { const a = i / n * Math.PI * 2, b = j / m * Math.PI * 2, q = R + Math.cos(b) * r; return [Math.sin(a) * q, Math.sin(b) * r, Math.cos(a) * q]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); pos.push(...a, ...b, ...c, ...a, ...c, ...d); face.push('side', 'side'); }
  return { pos, face };
}
function triTris(pts) { const [a, b, c] = pts; return { pos: [...a, ...b, ...c, ...a, ...c, ...b], face: ['side', 'side'], abs: true }; }
/** A prism: a flat outline (any simple polygon, [[x, z], …]) stood up `h` tall (y −h/2..h/2). Roof slabs that are not
 *  rectangles (hip ends, trapezoids), bridge bodies with arches cut out, parapets and rails that follow a curved deck. */
function prismTris(pts, h) {
  const pos = [], face = [], y0 = -h / 2, y1 = h / 2;
  const tri = (a, b, c, want, f) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * want[0] + ny * want[1] + nz * want[2] < 0) pos.push(...a, ...c, ...b); else pos.push(...a, ...b, ...c);
    face.push(f);
  };
  const contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, [])) {
    const a = pts[i], b = pts[j], c = pts[k];
    tri([a[0], y1, a[1]], [b[0], y1, b[1]], [c[0], y1, c[1]], [0, 1, 0], 'top');
    tri([a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y0, c[1]], [0, -1, 0], 'bottom');
  }
  const ccw = !THREE.ShapeUtils.isClockWise(contour);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1];
    if (Math.hypot(dx, dz) < 1e-6) continue;
    const out = ccw ? [dz, 0, -dx] : [-dz, 0, dx];
    tri([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], out, 'endx');
    tri([a[0], y0, a[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], out, 'endx');
  }
  return { pos, face };
}

// ---------------------------------------------------------------- the triangle sink (growable typed arrays)
export class Sink {
  constructor() { this.n = 0; this.cap = 0; this.grow(4096); }
  grow(min) {
    const cap = Math.max(min, this.cap * 2), v = cap * 3;
    const cp = (old, size) => { const a = new (old?.constructor || Float32Array)(v * size); if (old) a.set(old.subarray(0, this.n * 3 * size)); return a; };
    this.pos = cp(this.pos, 3); this.nrm = cp(this.nrm, 3); this.uv = cp(this.uv, 2);
    const t = new Uint16Array(v * 4); if (this.tile) t.set(this.tile.subarray(0, this.n * 12)); this.tile = t;
    const c = new Uint8Array(v * 4); if (this.col) c.set(this.col.subarray(0, this.n * 12)); this.col = c;
    const k = new Float32Array(v * 4); if (this.cut) k.set(this.cut.subarray(0, this.n * 12)); this.cut = k;
    this.cap = cap;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), v = this.n * 3;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, v * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, v * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, v * 2), 2));
    g.setAttribute('tile', new THREE.BufferAttribute(this.tile.slice(0, v * 4), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, v * 4), 4, true));
    g.setAttribute('hkCut', new THREE.BufferAttribute(this.cut.slice(0, v * 4), 4));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  get triangles() { return this.n; }
}

// ---------------------------------------------------------------- the kit
const _m = new THREE.Matrix4(), _f = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/** A short version of the atlas layout (its size + every square's place): the picture is asked for as
 *  textures/atlas.webp?v=<this>, so a rebuilt atlas is never drawn with an older cached picture (Oathwild #226). */
export function atlasVersion(A) {
  const s = `${A.width}x${A.height}:` + Object.entries(A.tiles || {}).map(([k, t]) => k + (t.rect || []).join(',')).join(';');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

// one kit per quality for every caller that takes the stock styles + atlas (Oathwild's towns and its arena share one
// painted atlas on the graphics card instead of loading it twice)
const KITS = new Map();
export function loadHouseKit(opts = {}) {
  if (opts.styles || opts.atlas) return loadHouseKitFresh(opts);
  const q = opts.quality || 'medium';
  if (!KITS.has(q)) KITS.set(q, loadHouseKitFresh(opts).catch(e => { KITS.delete(q); throw e; }));
  return KITS.get(q);
}
async function loadHouseKitFresh({ quality = 'medium', styles = null, atlas = null } = {}) {
  const [S, A] = await Promise.all([
    styles || fetch(new URL('data/styles.json', HERE)).then(r => r.json()),
    // (revalidated every load: the atlas map and its picture must be the same version — Oathwild #226, a phone kept an
    // older picture and drew a whole stone house with the ivy square)
    atlas || fetch(new URL('data/atlas.json', HERE), { cache: 'no-cache' }).then(r => r.json()),
  ]);
  const small = quality === 'low' && A.small;
  const file = small ? A.small : A.file;
  const tex = await new THREE.TextureLoader().loadAsync(new URL('textures/' + file + '?v=' + atlasVersion(A), HERE).href);
  tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  markPainted(tex);
  const size = small ? A.size / 2 : A.size;
  const material = atlasMaterial(tex, size, A);
  // every piece the styles may ask for, loaded once
  const want = new Set();
  for (const f of Object.values(S.families)) if (f.ground) for (const id of [...f.ground, ...f.upper, f.door, f.plain, f.small]) { want.add('town:' + id); if (S.lowSwap[id]) want.add('town:' + S.lowSwap[id]); }
  for (const id of ['overhang', 'banner-red', 'banner-green', 'wall-door', 'pillar-wood', 'pillar-stone']) want.add('town:' + id);   // (pillars: bridge newels)
  for (const [k, v] of Object.entries(S.props)) if (!k.startsWith('_')) want.add(v[0] + ':' + v[1]);
  want.add('survival:barrel');
  const P = {};
  await Promise.all([...want].map(async k => { const [kit, id] = k.split(':'); P[k] = await kitPiece(kit, id); }));
  const looks = {};
  for (const [id, L] of Object.entries(S.looks)) {
    const t = A.tiles[L.tex];
    if (!t) { console.warn('housekit: no atlas square for', id); continue; }
    looks[id] = { rect: t.rect, metres: t.metres, mode: L.mode || (t.tile === 'band' ? 'band' : t.tile === 'cells' ? 'fit' : 'wrap'), maxBand: L.maxBand || 0.6, cells: t.cells, sub: t.sub };
  }
  const stats = { parts: 0, missing: new Set() };
  const kit = { S, A, material, texture: tex, looks, pieces: P, stats, quality, sink: () => new Sink() };
  kit.addParts = (sink, parts, frame = null) => addParts(kit, sink, parts, frame);
  return kit;
}

/** The one material: Lambert, the atlas, vertex tints, and each atlas square repeating on its own. `size` = the loaded
 *  picture's width in px (or [width, height]); the atlas may be taller than wide (A.width x A.height: 2048 x 3072 since
 *  the stone styles, 2026-11-30), so the mip level is worked out per axis. */
export function atlasMaterial(tex, size, A) {
  const px = Array.isArray(size) ? size : [size, size * (A.height || A.size || size) / (A.width || A.size || size)];
  const mat = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true });
  mat.name = 'housekit atlas';
  const U = { uHkCut: { value: 0 }, uHkCutY: { value: 1.1 }, uHkCutBack: { value: 2.6 }, uHkNight: { value: 0 }, uHkHour: { value: 12 }, uHkLit: { value: 0 }, uHkWindow: { value: new THREE.Color('#ffd890') },
    uHkSites: { value: Array.from({ length: HK_SITES }, () => new THREE.Vector4()) }, uHkStrip: { value: new THREE.Color('#86eaea') } };
  mat.userData.hk = U; mat.userData.kind = 'building';
  const maxLod = Math.log2(A.gutter || 32) - 0.5;
  mat.onBeforeCompile = sh => {
    sh.uniforms.atlasSize = { value: new THREE.Vector2(px[0], px[1]) };
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 tile;\nvarying vec4 vTile;\nvarying vec2 vTUv;\n' + HK_VERT_HEAD)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTile = tile; vTUv = uv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + HK_VERT_BODY);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vTile;\nvarying vec2 vTUv;\nuniform vec2 atlasSize;\nvarying float vHkWin;\nvarying float vHkCutOff;\nvarying float vHkStrip;\nvarying float vHkGlow;\nuniform float uHkNight;\nuniform vec3 uHkWindow;\nuniform vec3 uHkStrip;')
      .replace('#include <clipping_planes_fragment>', 'if (vHkCutOff > 0.999) discard;\n#include <clipping_planes_fragment>')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uHkWindow * vHkWin * uHkNight + uHkStrip * vHkStrip * (0.3 + 0.9 * uHkNight) + diffuseColor.rgb * vHkGlow * (0.7 + 1.3 * uHkNight);')
      .replace('#include <map_fragment>', `
        vec2 hkCell = fract(vTUv);
        vec2 hkUv = vTile.xy + hkCell * vTile.zw;
        vec2 hkGx = dFdx(vTUv) * vTile.zw * atlasSize, hkGy = dFdy(vTUv) * vTile.zw * atlasSize;
        float hkLod = clamp(0.5 * log2(max(max(dot(hkGx, hkGx), dot(hkGy, hkGy)), 1e-8)), 0.0, ${maxLod.toFixed(2)});
        vec4 sampledDiffuseColor = textureLod(map, hkUv, hkLod);
        diffuseColor *= sampledDiffuseColor;`);
  };
  mat.customProgramCacheKey = () => 'housekit-atlas-v6';
  return mat;
}

// cutaway + window lights (vertex shader; hkCut = tag, flags, floor y, seed — see the top of this file)
export const HK_SITES = 24;
export const HK_VERT_HEAD = `attribute vec4 hkCut;
uniform float uHkCut; uniform float uHkCutY; uniform float uHkCutBack; uniform float uHkHour; uniform float uHkLit;
uniform vec4 uHkSites[${HK_SITES}];
varying float vHkWin; varying float vHkCutOff; varying float vHkStrip; varying float vHkGlow;`;
export const HK_VERT_BODY = `{
  float hkF = hkCut.y;
  bool hkHouse = mod(hkF, 2.0) > 0.5, hkBack = mod(floor(hkF / 2.0), 2.0) > 0.5, hkGlass = mod(floor(hkF / 4.0), 2.0) > 0.5;
  bool hkStake = mod(floor(hkF / 8.0), 2.0) > 0.5, hkScaf = mod(floor(hkF / 16.0), 2.0) > 0.5, hkFrame = mod(floor(hkF / 32.0), 2.0) > 0.5;
  vHkStrip = mod(floor(hkF / 64.0), 2.0) > 0.5 ? 1.0 : 0.0;
  vHkGlow = mod(floor(hkF / 128.0), 2.0) > 0.5 ? 1.0 : 0.0;   // R9: a glowing part (look 'glow') lights in its own tint
  // the open house: everything above the cut line comes down to it; a face ALL of whose corners were above (the roof,
  // wall tops, the ceiling) is dropped in the fragment shader (vHkCutOff = 1 at all three) instead of lying there as a lid
  vHkCutOff = (hkStake || hkScaf) ? 1.0 : 0.0;
  // building sites (H9): stakes / scaffold by the stage, the rest clipped at the stage's height (a prefab's frame whole from the frame stage)
  if (hkHouse) for (int i = 0; i < ${HK_SITES}; i++) {
    vec4 hs = uHkSites[i];
    if (hs.x > 0.5 && abs(hkCut.x - hs.x) < 0.5) {
      bool sStake = mod(hs.z, 2.0) > 0.5, sScaf = mod(floor(hs.z / 2.0), 2.0) > 0.5, sFrame = mod(floor(hs.z / 4.0), 2.0) > 0.5;
      if (hkStake) vHkCutOff = sStake ? 0.0 : 1.0;
      else if (hkScaf) vHkCutOff = sScaf ? 0.0 : 1.0;
      else if (hs.y < 900.0 && !(hkFrame && sFrame)) { float hsTop = hkCut.z + hs.y; vHkCutOff = transformed.y > hsTop + 0.01 ? 1.0 : 0.0; transformed.y = min(transformed.y, hsTop); }
    }
  }
  if (hkHouse && uHkCut > 0.5 && abs(hkCut.x - uHkCut) < 0.5) { float hkTop = hkCut.z + (hkBack ? uHkCutBack : uHkCutY); vHkCutOff = transformed.y > hkTop + 0.01 ? 1.0 : 0.0; transformed.y = min(transformed.y, hkTop); }
  float hkOn = 17.5 + hkCut.w * 1.5, hkOff = 21.0 + fract(hkCut.w * 7.31) * 3.5;
  float hkH = uHkHour < 6.0 ? uHkHour + 24.0 : uHkHour;
  float hkLit = (hkH >= hkOn && hkH < hkOff && fract(hkCut.w * 13.7) >= 0.12) ? 1.0 : 0.0;
  if (uHkLit > 0.5 && abs(hkCut.x - uHkLit) < 0.5) hkLit = 1.0;
  vHkWin = hkGlass ? hkLit : 0.0;
}`;

/** Cutaway: open the house with this tag (0 = none). Uniforms only: no shader is rebuilt. */
export function setCutaway(material, tag = 0, { cutY = 1.1, backY = 2.6 } = {}) { const U = material.userData.hk; U.uHkCut.value = tag || 0; U.uHkCutY.value = cutY; U.uHkCutBack.value = backY; }
/** Night windows: night 0..1 (0 = day), hour 0..24 (the game clock). */
export function setNight(material, night = 0, hour = 12) { const U = material.userData.hk; U.uHkNight.value = Math.max(0, Math.min(1, night)); U.uHkHour.value = hour; }
/** A building site (H9): tag's house drawn at a stage — state = js/frontier.js siteState(house, stage, S); null or a finished
 *  state (clip null, no stakes, no scaffold) clears it. Uniforms only. Up to HK_SITES sites at once. */
export function setSite(material, tag, state) {
  const arr = material.userData.hk.uHkSites.value;
  let i = arr.findIndex(v => v.x === tag);
  if (!state || (state.clip == null && !state.stakes && !state.scaffold)) { if (i >= 0) arr[i].set(0, 0, 0, 0); return; }
  if (i < 0) i = arr.findIndex(v => v.x === 0);
  if (i < 0) throw new Error('housekit: more than ' + HK_SITES + ' building sites at once');
  arr[i].set(tag, state.clip == null ? 1000 : state.clip, (state.stakes ? 1 : 0) + (state.scaffold ? 2 : 0) + (state.frame ? 4 : 0), 0);
}
/** Keep this house's windows lit at night (someone is in); 0 = none. */
export function setLit(material, tag = 0) { material.userData.hk.uHkLit.value = tag || 0; }
/** The lights-on times a house seed (0..1) gives — the same numbers the shader uses: { on, off, dark } (hours; off may pass 24). */
export function lightsSchedule(seed) { const f = x => x - Math.floor(x); return { on: 17.5 + seed * 1.5, off: 21 + f(seed * 7.31) * 3.5, dark: f(seed * 13.7) < 0.12 }; }
/** Are this seed's windows lit at hour h (0..24)? (= the shader) */
export function windowsLit(seed, h) { const L = lightsSchedule(seed), H = h < 6 ? h + 24 : h; return !L.dark && H >= L.on && H < L.off; }

// ---------------------------------------------------------------- parts → painted triangles
export function addParts(kit, sink, parts, frame) {
  // the frame: house → world (turn by facing about its centre); uv origin = the house's floor line
  if (frame) _f.compose(_v.set(frame.at[0], 0, frame.at[1]), _q.setFromAxisAngle(UP, frame.facing || 0), _s.set(1, 1, 1));
  else _f.identity();
  const origin = frame ? [frame.at[0], frame.y0 ?? 0, frame.at[1]] : [0, 0, 0];
  for (const part of parts) {
    kit.stats.parts++;
    let tris, perTri = null;
    if (part.s === 'kit') {
      const src = kit.pieces[part.kit + ':' + part.id];
      if (!src) { kit.stats.missing.add(part.kit + ':' + part.id); continue; }
      tris = { pos: src.pos, nrm: src.nrm };
      perTri = i => { const c = part.cells || {}; const L = (src.trim[i] && c.trim) || c[src.cell[i]] || c['*'] || ['stone', '#ffffff']; return L; };
    } else if (part.s === 'box') tris = boxTris(part.w, part.h, part.d);
    else if (part.s === 'cyl') tris = cylTris(part.rt, part.rb, part.h, part.n || 8);
    else if (part.s === 'cone') tris = coneTris(part.rb, part.h, part.n || 4);
    else if (part.s === 'quad') tris = quadTris(part.w, part.h, !!part.fit);
    else if (part.s === 'blob') tris = blobTris(part.rad);
    else if (part.s === 'tri') tris = triTris(part.pts);
    else if (part.s === 'sphere') tris = sphereTris(part.rad, part.n || 12, part.rings || 6, !!part.half);
    else if (part.s === 'torus') tris = torusTris(part.R, part.rad, part.n || 16, part.seg || 6);
    else if (part.s === 'prism') tris = prismTris(part.pts, part.h);
    else continue;
    // part → house frame → world
    if (tris.abs) _m.copy(_f);
    else {
      const sc = part.sc || [1, 1, 1], r = part.r || [0, 0, 0];
      _e.set(r[0], r[1], r[2], 'YXZ');
      _m.compose(_p.set(part.p[0], part.p[1], part.p[2]), _q.setFromEuler(_e), _s.set(sc[0], sc[1], sc[2]));
      _m.premultiply(_f);
    }
    _nm.getNormalMatrix(_m);
    emit(kit, sink, tris, _m, _nm, part, perTri, origin, frame);
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _cc = new THREE.Vector3(), _t = new THREE.Vector3(), _bt = new THREE.Vector3(), _fn = new THREE.Vector3();
const tintCache = new Map();
function tintRGB(hex) {
  let c = tintCache.get(hex);
  if (!c) { _c.set(hex || '#ffffff'); c = [Math.round(Math.min(1, _c.r) * 255), Math.round(Math.min(1, _c.g) * 255), Math.round(Math.min(1, _c.b) * 255)]; tintCache.set(hex, c); }
  return c;
}

const SITE_FLAG = { stake: 8, scaffold: 16, frame: 32 };
function emit(kit, sink, tris, M, NM, part, perTri, origin, frame) {
  const P = tris.pos, N = tris.nrm, nt = P.length / 9;
  if (sink.n + nt > sink.cap) sink.grow(sink.n + nt);
  const base = frame?.y0 ?? null;
  for (let i = 0; i < nt; i++) {
    // look + tint for this triangle
    let lookId = part.m, tint = part.t;
    if (perTri) { const L = perTri(i); lookId = L[0]; tint = L[1]; }
    else if (tris.face) {
      const f = tris.face[i];
      if (part.under && f === 'bottom') lookId = part.under;
      else if (part.edge && (f === 'endx' || f === 'endz')) { lookId = part.edge[0]; tint = part.edge[1]; }
    }
    const o = (sink.n + i) * 9;
    for (let k = 0; k < 3; k++) {
      _v.set(P[i * 9 + k * 3], P[i * 9 + k * 3 + 1], P[i * 9 + k * 3 + 2]).applyMatrix4(M);
      sink.pos[o + k * 3] = _v.x; sink.pos[o + k * 3 + 1] = _v.y; sink.pos[o + k * 3 + 2] = _v.z;
    }
    // face normal (world) — for lighting where the source has none, and for laying the texture on
    _a.fromArray(sink.pos, o); _b.fromArray(sink.pos, o + 3); _cc.fromArray(sink.pos, o + 6);
    _fn.subVectors(_cc, _b).cross(_t.subVectors(_a, _b)).normalize();
    for (let k = 0; k < 3; k++) {
      if (N) _n.set(N[i * 9 + k * 3], N[i * 9 + k * 3 + 1], N[i * 9 + k * 3 + 2]).applyMatrix3(NM).normalize();
      else _n.copy(_fn);
      sink.nrm[o + k * 3] = _n.x; sink.nrm[o + k * 3 + 1] = _n.y; sink.nrm[o + k * 3 + 2] = _n.z;
    }
    // texture axes: t horizontal along the face, b up the face (down the slope of a roof); tops use world x / z
    const ny = _fn.y;
    // by the world facing: `top` paints what faces up (a bridge deck on its side-stood body), `down` what faces down
    if (part.top && ny > 0.6 && !perTri) { lookId = part.top[0]; tint = part.top[1]; }
    else if (part.down && ny < -0.6 && !perTri) lookId = part.down;
    // flat faces: courses / boards run along the part's own x (a house turned 30° keeps its planks square to it)
    if (Math.abs(ny) > 0.92) {
      _t.set(M.elements[0], 0, M.elements[2]); if (_t.lengthSq() < 1e-8) _t.set(1, 0, 0); _t.normalize();
      _bt.crossVectors(UP, _t).multiplyScalar(ny > 0 ? 1 : -1);
    }
    else { _t.crossVectors(UP, _fn).normalize(); _bt.crossVectors(_fn, _t).normalize(); }
    const look = kit.looks[lookId] || kit.looks.stone;
    const [tr, tg, tb] = tintRGB(tint);
    const uvo = (sink.n + i) * 6;
    let rect = look.rect;
    if (look.mode === 'fit' && part.fit && tris.uv) {
      const [cx, cy, cols, rows] = part.fit, [x0, y0, w, h] = look.rect;
      rect = [x0 + w * cx / cols, y0 + h * cy / rows, w / cols, h / rows];
      for (let k = 0; k < 3; k++) { sink.uv[uvo + k * 2] = tris.uv[(i * 3 + k) * 2]; sink.uv[uvo + k * 2 + 1] = tris.uv[(i * 3 + k) * 2 + 1]; }
    } else {
      const m = look.metres;
      let ta = 0, tb = 0, tmin = Infinity, tmax = -Infinity, bmin = Infinity, bmax = -Infinity;
      const us = [0, 0, 0], vs = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const x = sink.pos[o + k * 3] - origin[0], y = sink.pos[o + k * 3 + 1] - origin[1], z = sink.pos[o + k * 3 + 2] - origin[2];
        ta = x * _t.x + y * _t.y + z * _t.z; tb = x * _bt.x + y * _bt.y + z * _bt.z;
        us[k] = ta; vs[k] = tb; tmin = Math.min(tmin, ta); tmax = Math.max(tmax, ta); bmin = Math.min(bmin, tb); bmax = Math.max(bmax, tb);
      }
      const et = tmax - tmin, eb = bmax - bmin;
      if (look.mode === 'band' && Math.min(et, eb) <= look.maxBand && Math.min(et, eb) > 0.005) {
        // one beam across the face: along = the long way, across spans the band's painted borders
        const alongT = et >= eb;
        for (let k = 0; k < 3; k++) {
          const along = alongT ? us[k] : vs[k], acr = alongT ? (bmax - vs[k]) / eb : (us[k] - tmin) / et;
          sink.uv[uvo + k * 2] = along / m; sink.uv[uvo + k * 2 + 1] = Math.min(0.999, Math.max(0, acr));
        }
      } else {
        for (let k = 0; k < 3; k++) { sink.uv[uvo + k * 2] = us[k] / m; sink.uv[uvo + k * 2 + 1] = -vs[k] / m; }
      }
      // keep the numbers small (precision) without moving the picture: shift by whole repeats
      if (look.mode !== 'band' || Math.min(et, eb) > look.maxBand) {
        const su = Math.floor(sink.uv[uvo]), sv = Math.floor(sink.uv[uvo + 1]);
        for (let k = 0; k < 3; k++) { sink.uv[uvo + k * 2] -= su; sink.uv[uvo + k * 2 + 1] -= sv; }
      } else { const su = Math.floor(sink.uv[uvo]); for (let k = 0; k < 3; k++) sink.uv[uvo + k * 2] -= su; }
    }
    const to = (sink.n + i) * 12;
    if (frame?.cut) {
      const C = frame.cut, f = frame.facing || 0, hz = Math.abs(C.w / 2 * Math.sin(f)) + Math.abs(C.d / 2 * Math.cos(f));
      const cz = (sink.pos[o + 2] + sink.pos[o + 5] + sink.pos[o + 8]) / 3 - frame.at[1];
      const flags = 1 + (Math.abs(_fn.y) < 0.5 && cz < -hz + 0.9 ? 2 : 0) + (lookId === 'glass' || lookId === 'pane' ? 4 : 0) + (SITE_FLAG[part.site] || 0) + (lookId === 'strip' ? 64 : 0) + (lookId === 'glow' ? 128 : 0);
      for (let k = 0; k < 3; k++) sink.cut.set([C.tag, flags, frame.y0 ?? 0, C.seed ?? 0], to + k * 4);
    } else if (lookId === 'strip' || lookId === 'glow') for (let k = 0; k < 3; k++) sink.cut.set([0, lookId === 'glow' ? 128 : 64, 0, 0], to + k * 4);
    for (let k = 0; k < 3; k++) {
      sink.tile[to + k * 4] = Math.round(rect[0] * 65535); sink.tile[to + k * 4 + 1] = Math.round(rect[1] * 65535);
      sink.tile[to + k * 4 + 2] = Math.round(rect[2] * 65535); sink.tile[to + k * 4 + 3] = Math.round(rect[3] * 65535);
      // painted ground shadow: the lowest metre and a half of a house is a touch darker
      let sh = 1;
      if (base != null) sh = Math.max(0.78, Math.min(1, 0.78 + 0.22 * (sink.pos[o + k * 3 + 1] - base) / 1.6));
      sink.col[to + k * 4] = tr * sh; sink.col[to + k * 4 + 1] = tg * sh; sink.col[to + k * 4 + 2] = tb * sh; sink.col[to + k * 4 + 3] = 255;
    }
  }
  sink.n += nt;
}

/** Bare triangles of generated parts (no textures, kit wall pieces left out): a flat [x,y,z, …] list in the parts' own
 *  frame, three vertices a triangle. For tests (tests/roofs.test.mjs welds them and casts rays through them). */
export function partTriangles(parts) {
  const out = [], M = new THREE.Matrix4(), E = new THREE.Euler(), Qn = new THREE.Quaternion(), Sc = new THREE.Vector3(), Pp = new THREE.Vector3(), V = new THREE.Vector3();
  for (const part of parts) {
    const tris = part.s === 'box' ? boxTris(part.w, part.h, part.d) : part.s === 'cyl' ? cylTris(part.rt, part.rb, part.h, part.n || 8) : part.s === 'cone' ? coneTris(part.rb, part.h, part.n || 4)
      : part.s === 'quad' ? quadTris(part.w, part.h, false) : part.s === 'blob' ? blobTris(part.rad) : part.s === 'tri' ? triTris(part.pts) : part.s === 'sphere' ? sphereTris(part.rad, part.n || 12, part.rings || 6, !!part.half) : part.s === 'torus' ? torusTris(part.R, part.rad, part.n || 16, part.seg || 6) : part.s === 'prism' ? prismTris(part.pts, part.h) : null;
    if (!tris) continue;
    if (tris.abs) M.identity();
    else { const sc = part.sc || [1, 1, 1], r = part.r || [0, 0, 0]; E.set(r[0], r[1], r[2], 'YXZ'); M.compose(Pp.set(...part.p), Qn.setFromEuler(E), Sc.set(sc[0], sc[1], sc[2])); }
    const tri = [];
    for (let i = 0; i < tris.pos.length; i += 3) { V.set(tris.pos[i], tris.pos[i + 1], tris.pos[i + 2]).applyMatrix4(M); tri.push(V.x, V.y, V.z); }
    out.push({ part, pos: tri });
  }
  return out;
}

/** Build one described house into its own mesh (the review page; the game merges whole chunks instead). */
export function houseMesh(kit, desc, house) {
  const sink = kit.sink();
  kit.addParts(sink, desc.parts, { at: house.at, facing: house.facing, y0: house.baseY ?? house.floorY });
  const mesh = new THREE.Mesh(sink.geometry(), kit.material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
