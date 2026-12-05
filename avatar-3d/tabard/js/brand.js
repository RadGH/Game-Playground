// Branded areas — paints a banner (js/banner.js) onto the parts of an item that are meant to carry heraldry: a shield's
// face inside its rim, a cape's crest field, a tabard's panels, a crest on some chest armour (data/brand-areas.json).
// Never a reskin: everything outside the field keeps the item's own painting, and inside it the banner takes the
// item's light and texture (folds, dents, brush strokes) from the painting under it, so it reads as painted cloth or
// metal, not a sticker. With no banner the item looks exactly as painted (the old emblem shows).
//
// How: every brandable mesh gets a vertex attribute brandP = (a, b, facing, field) — its rest-pose spot projected onto
// the field's plane (a = across as the viewer sees it, b = up) — so the field follows cloth, swinging flaps and bones.
// The material's map step (onBeforeCompile, one shader for all of them, no rebuild when a banner changes) maps (a, b)
// into the field box (uniform brandBox), looks the banner up in a small canvas atlas (one tile per field), and blends:
//   colour = banner × (blurred painting light / the field's mean light) × (fine painting texture)^detail
// The blurred light comes from a small light map per prop (lightMap): the painting's light blurred ONLY over the
// field's own faces in texture space, so the dark background and other parts next to the field's texture island never
// bleed in (2026-12-03: the shields whose top edge sits on the texture's border showed a dark band across the banner).
// A record with `plain` (an emblem-free copy of the painting, tools/plain_emblem.py) is swapped in while a banner shows,
// so an old painted emblem bigger than the field never ghosts round it (Wayfarer tree, Crimson Herald stag).
import * as THREE from 'three';
import { paintBanner, encodeBanner, normalizeBanner, fieldShape } from './banner.js';
import { markPainted } from '../../../shared/texfilter.js';

const AREAS_URL = new URL('../data/brand-areas.json', import.meta.url);
let AREAS = null;
export function loadBrandAreas() { if (!AREAS) AREAS = fetch(AREAS_URL).then(r => r.json()); return AREAS; }

const DIR = { '+z': [0, 0, 1], '-z': [0, 0, -1] };
const FACING = 0.35;       // a vertex belongs to a field when its normal looks this much toward the field's side
const TILE_W = 256;

// ------------------------------------------------------------------ geometry → fields
function hull(pts) {   // monotone chain, counter-clockwise (b up)
  const p = pts.slice().sort((u, v) => u[0] - v[0] || u[1] - v[1]); if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-9) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 1e-9) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function inset(poly, d) {   // a convex CCW polygon pulled in by d (each edge moved in, neighbours meet)
  const n = poly.length, lines = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 1e-6) continue;
    const nx = -dy / L, ny = dx / L; lines.push({ p: [a[0] + nx * d, a[1] + ny * d], t: [dx / L, dy / L] });
  }
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const A = lines[(i + lines.length - 1) % lines.length], B = lines[i];
    const den = A.t[0] * B.t[1] - A.t[1] * B.t[0];
    if (Math.abs(den) < 1e-3) { out.push(B.p); continue; }
    const s = ((B.p[0] - A.p[0]) * B.t[1] - (B.p[1] - A.p[1]) * B.t[0]) / den;
    out.push([A.p[0] + A.t[0] * s, A.p[1] + A.t[1] * s]);
  }
  return out;
}

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3(), _inv = new THREE.Matrix4(), _rel = new THREE.Matrix4();
/** The meshes of a prop scene, each with its matrix in the scene's own frame and the part (front / back) it belongs to. */
function meshesOf(scene) {
  scene.updateMatrixWorld(true); _inv.copy(scene.matrixWorld).invert();
  const out = [];
  scene.traverse(m => {
    if (!m.isMesh) return;
    let node = null; for (let o = m; o && o !== scene; o = o.parent) if (/^(front|back|rigid)$/.test(o.name)) { node = o.name; break; }
    if (!node && /^(front|back|rigid)$/.test(m.name)) node = m.name;
    out.push({ mesh: m, rel: new THREE.Matrix4().multiplyMatrices(_inv, m.matrixWorld), node });
  });
  return out;
}

/**
 * Work out a prop's fields (once per prop) and give its geometries the brandP attribute. `scene` is the prop file's
 * scene (or a clone sharing its geometries) before it is seated. Returns the layout the material + atlas need.
 */
const layouts = new Map();
export function prepareProp(key, scene, rec) {
  if (layouts.has(key)) return layouts.get(key);
  const parts = meshesOf(scene);
  const fields = rec.fields.map((F, fi) => {
    const dir = DIR[F.face] || DIR['+z'], sgn = dir[2] < 0 ? -1 : 1;
    const pts = [];
    for (const { mesh, rel, node } of parts) {
      if (F.node ? node !== F.node : node === 'rigid') continue;
      const pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal; _m3.getNormalMatrix(rel);
      for (let i = 0; i < pos.count; i++) {
        _n.fromBufferAttribute(nor, i).applyMatrix3(_m3).normalize();
        if (_n.x * dir[0] + _n.y * dir[1] + _n.z * dir[2] < FACING) continue;
        _v.fromBufferAttribute(pos, i).applyMatrix4(rel); pts.push([sgn * _v.x, _v.y]);
      }
    }
    let box, polyN = null, shape = F.shape || 'poly';
    if (F.hull && pts.length > 2) {
      const P = inset(hull(pts), F.inset || 0);
      const a0 = Math.min(...P.map(p => p[0])), a1 = Math.max(...P.map(p => p[0])), b0 = Math.min(...P.map(p => p[1])), b1 = Math.max(...P.map(p => p[1]));
      box = [a0, b1, a1 - a0, b1 - b0];
      polyN = P.map(([a, b]) => [(a - a0) / box[2], (b1 - b) / box[3]]); shape = 'poly';
    } else if (F.box && pts.length) {
      const d = F.inset || 0;
      const a0 = Math.min(...pts.map(p => p[0])) + d, a1 = Math.max(...pts.map(p => p[0])) - d, b0 = Math.min(...pts.map(p => p[1])) + d, b1 = Math.max(...pts.map(p => p[1])) - d;
      box = [a0, b1, a1 - a0, b1 - b0];
    } else {
      const k = F.fill ?? 1, [cx, cy] = F.centre || [0, 0], [w, h] = (F.size || [0.3, 0.3]).map(s => s * k);
      box = [sgn * cx - w / 2, cy + h / 2, w, h];
    }
    return { face: F.face, sgn, dir, node: F.node || null, box, shape, poly: polyN, hole: F.hole || 0, detail: F.detail ?? 0.3, blur: F.blur ?? 5 };
  });
  // brandP per vertex: the first field whose side it faces (and whose part it is on)
  const done = new Set();
  for (const { mesh, rel, node } of parts) {
    const g = mesh.geometry; if (done.has(g)) continue; done.add(g);
    const pos = g.attributes.position, nor = g.attributes.normal, arr = new Float32Array(pos.count * 4); _m3.getNormalMatrix(rel);
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(rel); _n.fromBufferAttribute(nor, i).applyMatrix3(_m3).normalize();
      let fi = -1;
      fields.forEach((F, j) => { if (fi < 0 && (F.node ? node === F.node : node !== 'rigid') && _n.x * F.dir[0] + _n.y * F.dir[1] + _n.z * F.dir[2] >= FACING) fi = j; });
      const F = fields[Math.max(0, fi)];
      arr.set([F.sgn * _v.x, _v.y, fi >= 0 ? 1 : 0, Math.max(0, fi)], i * 4);
    }
    g.setAttribute('brandP', new THREE.BufferAttribute(arr, 4));
  }
  const L = { key, fields, parts: parts.map(p => p.mesh.geometry) };
  atlasLayout(L); layouts.set(key, L); return L;
}

/** The body's crest attribute: front-facing torso points (the torso_upper texture box), a = x, b = y in the rest pose. */
const bodyDone = new WeakSet();
export function prepareBody(geo, regions) {
  if (bodyDone.has(geo)) return; bodyDone.add(geo);
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, S = regions.size;
  const [rx, ry, rw, rh] = regions.regions.torso_upper.rect, arr = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i) * S, v = uv.getY(i) * S, inTorso = u >= rx && u < rx + rw && v >= ry && v < ry + rh;
    arr.set([pos.getX(i), pos.getY(i), inTorso && nor.getZ(i) > FACING ? 1 : 0, 0], i * 4);
  }
  geo.setAttribute('brandP', new THREE.BufferAttribute(arr, 4));
}
/** A crest field for the body (data/brand-areas.json chest.<item>.<body>). */
export function crestLayout(item, body, rec) {
  const key = `crest:${item}:${body}`; if (layouts.has(key)) return layouts.get(key);
  const r = rec[body] || rec.male, [cx, cy] = r.centre, [w, h] = r.size;
  const L = { key, fields: [{ face: '+z', sgn: 1, box: [cx - w / 2, cy + h / 2, w, h], shape: rec.shape || 'heater', poly: null, hole: 0, detail: rec.detail ?? 0.3, blur: rec.blur ?? 5 }] };
  atlasLayout(L); layouts.set(key, L); return L;
}

// ------------------------------------------------------------------ the banner atlas: one tile per field, stacked
function atlasLayout(L) {
  let y = 0;
  for (const F of L.fields) {
    const h = Math.round(Math.min(512, Math.max(96, TILE_W * F.box[3] / F.box[2])));
    F.tile = [0, y, TILE_W, h]; y += h + 4;
  }
  L.atlasH = y;
  for (const F of L.fields) F.tileUv = [0, F.tile[1] / L.atlasH, 1, F.tile[3] / L.atlasH];
}
const atlases = new Map(), ATLAS_MAX = 96;
/** The banner painted into a layout's tiles (cached per layout + banner). */
export function bannerAtlas(L, banner) {
  const code = encodeBanner(banner), key = `${L.key}|${code}`;
  if (atlases.has(key)) { const t = atlases.get(key); atlases.delete(key); atlases.set(key, t); return t; }
  const cv = document.createElement('canvas'); cv.width = TILE_W; cv.height = L.atlasH;
  const g = cv.getContext('2d');
  for (const F of L.fields) {
    const [x, y, w, h] = F.tile;
    // the banner's own shape on cloth (capes, tabards, crests); a shield's field keeps its outline (F5 2026-12-03)
    paintBanner(g, banner, { x, y, w, h, shape: fieldShape(banner, F.shape, !!F.poly), poly: F.poly });
    if (F.hole) {   // leave the boss as painted: a round hole in the middle of the field
      const rx = F.hole / F.box[2] * w, ry = F.hole / F.box[3] * h;
      g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.restore();
      g.save(); g.strokeStyle = 'rgba(16,12,8,0.7)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, rx, ry, 0, 0, Math.PI * 2); g.stroke(); g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; markPainted(tex);
  atlases.set(key, tex);
  if (atlases.size > ATLAS_MAX) { const [k, t] = atlases.entries().next().value; atlases.delete(k); t.dispose(); }
  return tex;
}

// ------------------------------------------------------------------ the field's mean light, from the item's painting
const toLin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const small = typeof document !== 'undefined' ? document.createElement('canvas') : null;
/** Mean linear light of `image` over the field points (uv of the vertices inside each field), per field. */
export function fieldLight(image, L, geos) {
  const N = 32; small.width = small.height = N;
  const g = small.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, N, N);
  try { g.drawImage(image, 0, 0, N, N); } catch { return L.fields.map(() => 0.5); }
  const px = g.getImageData(0, 0, N, N).data;
  const sum = L.fields.map(() => [0, 0]);
  for (const geo of geos) {
    const bp = geo.attributes.brandP, uv = geo.attributes.uv; if (!bp || !uv) continue;
    for (let i = 0; i < bp.count; i++) {
      if (bp.getZ(i) < 0.5) continue;
      const fi = Math.round(bp.getW(i)), F = L.fields[fi]; if (!F) continue;
      const u = (bp.getX(i) - F.box[0]) / F.box[2], v = (F.box[1] - bp.getY(i)) / F.box[3];
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const x = Math.min(N - 1, Math.max(0, Math.floor(uv.getX(i) * N))), y = Math.min(N - 1, Math.max(0, Math.floor(uv.getY(i) * N))), k = (y * N + x) * 4;
      if (px[k + 3] < 128) continue;
      sum[fi][0] += 0.2126 * toLin(px[k]) + 0.7152 * toLin(px[k + 1]) + 0.0722 * toLin(px[k + 2]); sum[fi][1]++;
    }
  }
  return sum.map(([s, n]) => (n ? Math.max(0.02, s / n) : 0.5));
}

// ------------------------------------------------------------------ the light map: the painting's light, blurred inside the field
const LIGHT_N = 128;
const lightMaps = new Map();
/** A LIGHT_N² texture: sqrt(linear luminance) of `image`, blurred by a normalised blur over the field faces' texture
 *  area only (so it never mixes in the background or other parts), spread a little past that area. Cached per key. */
export function lightMap(key, image, L, geos) {
  if (lightMaps.has(key)) return lightMaps.get(key);
  const N = LIGHT_N, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d', { willReadFrequently: true });
  try { g.drawImage(image, 0, 0, N, N); } catch { return null; }
  const px = g.getImageData(0, 0, N, N).data;
  // the field faces' texture area (every triangle whose corners are all in a field)
  g.clearRect(0, 0, N, N); g.fillStyle = '#fff';
  for (const geo of geos) {
    const bp = geo.attributes.brandP, uv = geo.attributes.uv; if (!bp || !uv) continue;
    const idx = geo.index ? geo.index.array : null, n = idx ? idx.length : bp.count;
    for (let t = 0; t < n; t += 3) {
      const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2;
      if (bp.getZ(a) < 0.5 || bp.getZ(b) < 0.5 || bp.getZ(c) < 0.5) continue;
      g.beginPath(); g.moveTo(uv.getX(a) * N, uv.getY(a) * N); g.lineTo(uv.getX(b) * N, uv.getY(b) * N); g.lineTo(uv.getX(c) * N, uv.getY(c) * N); g.closePath(); g.fill();
    }
  }
  const mk = g.getImageData(0, 0, N, N).data;
  const lum = new Float32Array(N * N), w = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    const k = i * 4; w[i] = mk[k + 3] > 127 ? 1 : 0;
    lum[i] = w[i] * (0.2126 * toLin(px[k]) + 0.7152 * toLin(px[k + 1]) + 0.0722 * toLin(px[k + 2]));
  }
  // the same blur strength as the old mip lookup: a 2^blur-texel-wide picture ≈ a gaussian of N / 2^blur / 2
  const sig = Math.max(1, N / 2 ** (L.fields[0]?.blur ?? 5) / 2);
  const blur = a => gauss2(a, N, sig), bl = blur(lum), bw = blur(w);
  const out = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const v = bw[i] > 1e-3 ? bl[i] / bw[i] : 0.5;
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v)))); out[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(out, N, N); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  lightMaps.set(key, tex); return tex;
}
function gauss2(a, N, sig) {   // separable gaussian, edges clamped
  const r = Math.ceil(sig * 2.5), k = []; let s = 0;
  for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sig * sig)); k.push(v); s += v; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  const t = new Float32Array(N * N), o = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (let i = -r; i <= r; i++) v += k[i + r] * a[y * N + Math.min(N - 1, Math.max(0, x + i))]; t[y * N + x] = v; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (let i = -r; i <= r; i++) v += k[i + r] * t[Math.min(N - 1, Math.max(0, y + i)) * N + x]; o[y * N + x] = v; }
  return o;
}

const plains = new Map();
/** The emblem-free copy of a prop's painting (brand-areas.json `plain`, a file next to the prop models). */
function plainTexture(file) {
  if (!plains.has(file)) plains.set(file, new THREE.TextureLoader().loadAsync(new URL('../models/props/' + file, import.meta.url).href).then(t => {
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return markPainted(t);
  }).catch(() => null));
  return plains.get(file);
}

/**
 * One brandable prop material: patches it (brandMaterial) and returns { set(banner, on) }. While a banner shows, a
 * record's `plain` painting replaces the map (no old emblem round the field); the light comes from the light map of
 * whichever painting is showing.
 */
export function brandItem(mat, L, rec) {
  const U = brandMaterial(mat), map = mat.map; let plain = null, want = null;
  const light = new Map();
  const lightOf = (tag, tex) => {
    if (!light.has(tag)) light.set(tag, { ref: fieldLight(tex.image, L, L.parts), tex: lightMap(L.key + '|' + tag, tex.image, L, L.parts) });
    return light.get(tag);
  };
  const st = {
    U, L,
    set(banner, on = true) {
      want = [banner, on];
      const showing = on && normalizeBanner(banner), usePlain = !!(showing && plain);
      if (mat.map !== (usePlain ? plain : map)) { mat.map = usePlain ? plain : map; }
      const lt = lightOf(usePlain ? 'plain' : 'map', mat.map);
      applyBanner(U, L, banner, { on, light: lt.ref, lightTex: lt.tex });
    },
  };
  if (rec?.plain) plainTexture(rec.plain).then(t => { plain = t; if (want) st.set(...want); });
  return st;
}

// ------------------------------------------------------------------ the material
const EMPTY = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); EMPTY.needsUpdate = true;
/** Patch a MeshLambertMaterial (with a map) so it can show a banner. Returns its brand state; set it with applyBanner. */
export function brandMaterial(mat) {
  const U = {
    brandMap: { value: EMPTY }, brandOn: { value: 0 }, brandLight: { value: EMPTY }, brandLightOn: { value: 0 },
    brandBox: { value: [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(0, 0, 1, 1)] },
    brandTile: { value: [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(0, 0, 1, 1)] },
    brandRef: { value: [0.5, 0.5] }, brandBlur: { value: [5, 5] }, brandDetail: { value: [0.3, 0.3] },
  };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 brandP;\nvarying vec4 vBrandP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrandP = brandP;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D brandMap; uniform float brandOn; uniform sampler2D brandLight; uniform float brandLightOn; uniform vec4 brandBox[2]; uniform vec4 brandTile[2];
uniform float brandRef[2]; uniform float brandBlur[2]; uniform float brandDetail[2];
varying vec4 vBrandP;`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  if ( brandOn > 0.5 ) {
    bool f1 = vBrandP.w > 0.5;
    vec4 bx = f1 ? brandBox[1] : brandBox[0];
    vec2 fuv = vec2( ( vBrandP.x - bx.x ) / bx.z, ( bx.y - vBrandP.y ) / bx.w );
    float inside = step( 0.0, fuv.x ) * step( fuv.x, 1.0 ) * step( 0.0, fuv.y ) * step( fuv.y, 1.0 ) * step( 0.5, vBrandP.z ) * ( gl_FrontFacing ? 1.0 : 0.0 );
    vec4 tl = f1 ? brandTile[1] : brandTile[0];
    vec4 bc = texture2D( brandMap, tl.xy + clamp( fuv, 0.0, 1.0 ) * tl.zw );
    float lod = max( 0.0, log2( float( textureSize( map, 0 ).x ) ) - ( f1 ? brandBlur[1] : brandBlur[0] ) );
    const vec3 LW = vec3( 0.2126, 0.7152, 0.0722 );
    float lm = texture2D( brandLight, vMapUv ).r;
    float lb = brandLightOn > 0.5 ? lm * lm : dot( textureLod( map, vMapUv, lod ).rgb, LW ), ls = dot( sampledDiffuseColor.rgb, LW );
    float light = clamp( lb / max( f1 ? brandRef[1] : brandRef[0], 0.01 ), 0.45, 1.45 );
    float grain = mix( 1.0, clamp( ls / max( lb, 0.004 ), 0.6, 1.5 ), f1 ? brandDetail[1] : brandDetail[0] );
    sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, bc.rgb * light * grain, bc.a * inside );
  }
  diffuseColor *= sampledDiffuseColor;
#endif`);
  };
  mat.customProgramCacheKey = () => 'tabard-brand-2';
  mat.userData.brand = U;
  return U;
}

/**
 * Show `banner` (or nothing: null / on false) on a brand material with layout L. `light` = fieldLight() per field.
 */
export function applyBanner(U, L, banner, { on = true, light = null, lightTex = null } = {}) {
  const b = on ? normalizeBanner(banner) : null;
  U.brandLight.value = lightTex || EMPTY; U.brandLightOn.value = lightTex ? 1 : 0;
  if (!b || !L) { U.brandOn.value = 0; U.brandMap.value = EMPTY; return; }
  U.brandMap.value = bannerAtlas(L, b);
  L.fields.slice(0, 2).forEach((F, i) => {
    U.brandBox.value[i].set(...F.box); U.brandTile.value[i].set(...F.tileUv);
    U.brandRef.value[i] = light?.[i] ?? 0.5; U.brandBlur.value[i] = F.blur; U.brandDetail.value[i] = F.detail;
  });
  U.brandOn.value = 1;
}
