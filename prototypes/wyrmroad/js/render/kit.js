// Wyrmroad render kit: the painted scenery material family (R6: no more toon), a batch builder that merges hundreds of low-poly pieces into a few
// meshes (one draw call per ~32 m chunk of road), small canvas textures (sky, road surfaces, soft blobs, angle masks)
// and the glyph atlas the damage numbers are drawn from. Everything here is made once and shared — no material is
// created or disposed per hit (lessons rule 29).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Seeded random (mulberry32) so a chapter's street is the same every time it is built. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ------------------------------------------------------------------------------------------------ materials
const matCache = new Map();
// R6 (D5, lead 2026-12-16): the streets drop the toon look for the kits' painted, normally lit look. Every code-built
// piece (the batches, road and ground planes, the spine) is a MeshStandardMaterial wearing a painted grain: the Biome
// Kit's painted limestone picture, read in world space from three sides (triplanar) and normalised by its mean, so a
// piece keeps its own colour and gains painted brush texture (lessons rule 77: no untextured models). One shader
// program for all of them (customProgramCacheKey).
const GRAIN = { tex: { value: null }, mean: { value: 0.6 }, scale: { value: 0.25 }, amt: { value: 0.0 } };
let grainLoading = null;
/** Load the painted grain (once, before the first street). Until it arrives the pieces are plain colour. */
export function loadGrain() {
  if (grainLoading) return grainLoading;
  const base = new URL('../../../../biomekit/textures/', import.meta.url);
  grainLoading = (async () => {
    try {
      const idx = await fetch(new URL('index.json', base)).then(r => r.json());
      const t = await new THREE.TextureLoader().loadAsync(new URL('stone_limestone.webp', base).href);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
      GRAIN.tex.value = t; GRAIN.mean.value = idx.stone_limestone?.mean || 0.6; GRAIN.scale.value = 1 / (idx.stone_limestone?.metres || 4); GRAIN.amt.value = 0.55;
    } catch (e) { console.warn('[wyrmroad] painted grain not loaded', e?.message); }
  })();
  return grainLoading;
}
function grained(m) {
  if (!GRAIN.tex.value) { const d = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); d.needsUpdate = true; GRAIN.tex.value = d; }
  m.onBeforeCompile = sh => {
    sh.uniforms.tWyGrain = GRAIN.tex; sh.uniforms.uWyMean = GRAIN.mean; sh.uniforms.uWyScale = GRAIN.scale; sh.uniforms.uWyAmt = GRAIN.amt;
    sh.vertexShader = 'varying vec3 vWyW; varying vec3 vWyN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { mat4 wyM = modelMatrix;
        #ifdef USE_INSTANCING
          wyM = modelMatrix * instanceMatrix;
        #endif
        vWyW = (wyM * vec4(transformed, 1.0)).xyz; vWyN = normalize(mat3(wyM) * objectNormal); }`);
    sh.fragmentShader = 'varying vec3 vWyW; varying vec3 vWyN; uniform sampler2D tWyGrain; uniform float uWyMean, uWyScale, uWyAmt;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 bw = pow(abs(normalize(vWyN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z + 1e-4);
        vec3 q = vWyW * uWyScale;
        float gl = dot(texture2D(tWyGrain, q.zy).rgb, vec3(0.299, 0.587, 0.114)) * bw.x + dot(texture2D(tWyGrain, q.xz).rgb, vec3(0.299, 0.587, 0.114)) * bw.y + dot(texture2D(tWyGrain, q.xy).rgb, vec3(0.299, 0.587, 0.114)) * bw.z;
        diffuseColor.rgb *= mix(1.0, clamp(gl / uWyMean, 0.45, 1.6), uWyAmt); }`);
  };
  m.customProgramCacheKey = () => 'wy-grain';
  return m;
}
/** A painted scenery material (D5): MeshStandardMaterial + the painted grain. Takes MeshToonMaterial's options (its gradientMap is ignored). */
export function scenery(o = {}) {
  const { gradientMap, ...rest } = o; void gradientMap;
  return grained(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...rest }));
}
/** The old toon ramp (kept for the effects that still use a toon body). */
let gradient = null;
export function toonRamp() {
  if (gradient) return gradient;
  const px = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 235, 235, 235, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(px, 4, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter; gradient.generateMipmaps = false; gradient.needsUpdate = true;
  return gradient;
}
/** The scenery family. `kind`: 'batch' (vertex colours, faceted), 'smooth' (vertex colours, smooth), 'glow' (unlit vertex colours), 'water', 'mist'. */
export function mat(kind = 'batch', o = {}) {
  const key = kind + JSON.stringify(o);
  if (matCache.has(key)) return matCache.get(key);
  let m;
  if (kind === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, toneMapped: false, ...o });   // lit glass keeps its colour
  else if (kind === 'water') m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.86, depthWrite: false, ...o });
  else if (kind === 'mist') m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, fog: true, ...o });
  else m = scenery({ vertexColors: true, ...o });
  matCache.set(key, m);
  return m;
}
/** A painted material with a texture (road surfaces). Cached by texture. */
const texMats = new WeakMap();
export function texMat(map) {
  if (texMats.has(map)) return texMats.get(map);
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0 });
  texMats.set(map, m);
  return m;
}

// ------------------------------------------------------------------------------------------------ batch builder
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
const geoCache = new Map();
/** Shared low-poly primitive geometries (never disposed: they are reused by every chapter). */
export function prim(name, ...a) {
  const key = name + a.join(',');
  let g = geoCache.get(key);
  if (g) return g;
  switch (name) {
    case 'box': g = new THREE.BoxGeometry(1, 1, 1); break;
    case 'cyl': g = new THREE.CylinderGeometry(1, 1, 1, a[0] || 8, 1); break;
    case 'cone': g = new THREE.ConeGeometry(1, 1, a[0] || 8, 1); break;
    case 'sphere': g = new THREE.SphereGeometry(1, a[0] || 8, a[1] || 6); break;
    case 'ico': g = new THREE.IcosahedronGeometry(1, a[0] || 0); break;
    case 'dodeca': g = new THREE.DodecahedronGeometry(1, 0); break;
    case 'prism': {   // a roof: triangular prism, ridge along x (length sx), eaves along z (width sz), base at y = 0, apex at y = sy
      const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.lineTo(-0.5, 0);
      g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); g.rotateY(Math.PI / 2); break;
    }
    case 'torus': g = new THREE.TorusGeometry(1, a[0] || 0.1, 6, a[1] || 16); break;
    case 'plane': g = new THREE.PlaneGeometry(1, 1, a[0] || 1, a[1] || 1); break;
    case 'arch': {   // an arch opening frame (1 wide, 1 tall, 0.2 deep): a block with a round-topped hole
      const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0.5, 1); s.lineTo(-0.5, 1); s.lineTo(-0.5, 0);
      const h = new THREE.Path(); h.moveTo(-0.34, 0); h.lineTo(0.34, 0); h.lineTo(0.34, 0.62); h.absarc(0, 0.62, 0.34, 0, Math.PI, false); h.lineTo(-0.34, 0);
      s.holes.push(h); g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -0.1); break;
    }
    case 'horn': {   // a curved horn spire: a cone bent along a quarter arc (base at y=0, height 1)
      const pts = []; const n = 7;
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector2(Math.max(0.001, 0.5 * (1 - t) ** 1.2), t)); }
      g = new THREE.LatheGeometry(pts, 7);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + (y * y) * 0.45); }
      g.computeVertexNormals(); break;
    }
    default: throw new Error('no prim ' + name);
  }
  geoCache.set(key, g);
  return g;
}

/**
 * Collects pieces and merges them into one vertex-coloured mesh per chunk of road (so the camera culls far chunks).
 *   const b = new Batch(32); b.add(prim('box'), { x, y, z, sx, sy, sz, ry }, '#a07050'); scene.add(b.build(mat()));
 */
export class Batch {
  constructor(chunk = 32) { this.chunk = chunk; this.parts = new Map(); this.count = 0; }
  add(geo, t = {}, color = '#888888', { jitter = 0, rand = null } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv'); if (g.attributes.uv1) g.deleteAttribute('uv1');
    tmpE.set(t.rx || 0, t.ry || 0, t.rz || 0);
    tmpQ.setFromEuler(tmpE);
    tmpS.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
    tmpP.set(t.x || 0, t.y || 0, t.z || 0);
    tmpM.compose(tmpP, tmpQ, tmpS);
    if (t.m) tmpM.premultiply(t.m);
    g.applyMatrix4(tmpM);
    // the drawn box of this piece, after its transform: buildings record what was really drawn (themes.js, rule 22)
    g.computeBoundingBox(); this.last = g.boundingBox.clone();
    if (!Number.isFinite(this.last.min.x + this.last.max.y)) console.warn('batch: NaN piece', JSON.stringify(t), new Error().stack.split('\n')[2]);
    const c = new THREE.Color(color);
    if (jitter && rand) c.offsetHSL(0, 0, (rand() - 0.5) * jitter);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const key = Math.floor((t.x || 0) / this.chunk);
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g); this.count++;
    return this;
  }
  /** One mesh per chunk, in a group. */
  build(material, { shadows = false, receive = true, name = 'batch', flat = true } = {}) {
    const group = new THREE.Group(); group.name = name;
    for (const geos of this.parts.values()) {
      const g = mergeGeometries(geos, false);
      for (const x of geos) x.dispose();
      if (!g) continue;
      if (flat) g.computeVertexNormals();     // non-indexed → one normal per face: the faceted low-poly look
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material); m.castShadow = shadows; m.receiveShadow = receive; m.matrixAutoUpdate = false; m.updateMatrix();
      group.add(m);
    }
    this.parts.clear();
    return group;
  }
}

// ------------------------------------------------------------------------------------------------ canvas textures
export function canvasTex(w, h, draw, { repeat = null, srgb = true, nearest = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  if (nearest) t.magFilter = THREE.NearestFilter;
  t.anisotropy = 4;
  return t;
}
/**
 * The sky card behind a street (R6.3): the theme's gradient (stops: [[0..1, '#hex'], ...], top first) painted over with
 * soft cloud banks lit from below by the horizon colour, long brush streaks, a sun / moon glow low over the horizon and,
 * on a night sky, stars; a haze settles over the horizon. Same stops → the same picture (seeded by the colours).
 */
export function skyTex(stops) {
  const W = 1024, H = 512;
  let seed = 7; for (const [, c] of stops) for (const ch of c) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
  const r = rng(seed), top = new THREE.Color(stops[0][1]), bot = new THREE.Color(stops.at(-1)[1]);
  const lum = c => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b, night = lum(top) < 0.1 && lum(bot) < 0.4;
  const css = (c, a) => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
  const at = k => { // the gradient's colour at height k (0 top … 1 horizon)
    let i = 0; while (i < stops.length - 2 && stops[i + 1][0] < k) i++;
    const [k0, c0] = stops[i], [k1, c1] = stops[Math.min(stops.length - 1, i + 1)];
    return new THREE.Color(c0).lerp(new THREE.Color(c1), k1 > k0 ? Math.max(0, Math.min(1, (k - k0) / (k1 - k0))) : 0);
  };
  const t = canvasTex(W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, H);
    for (const [k, c] of stops) gr.addColorStop(k, c);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (night) for (let i = 0; i < 320; i++) { const y = Math.pow(r(), 1.6) * H * 0.72; g.fillStyle = `rgba(255,250,235,${(0.25 + r() * 0.65) * (1 - y / (H * 0.75))})`; const s = r() < 0.08 ? 2.2 : 1.2; g.fillRect(r() * W, y, s, s); }
    // the sun or moon: a soft glow low over the horizon
    const sx = W * (0.22 + r() * 0.56), sy = H * (night ? 0.3 : 0.74), glow = night ? new THREE.Color('#e8eeff') : bot.clone().lerp(new THREE.Color('#fff6dc'), 0.55);
    const sg = g.createRadialGradient(sx, sy, 0, sx, sy, H * 0.55);
    sg.addColorStop(0, css(glow, night ? 0.35 : 0.55)); sg.addColorStop(0.18, css(glow, night ? 0.12 : 0.25)); sg.addColorStop(1, css(glow, 0));
    g.fillStyle = sg; g.fillRect(0, 0, W, H);
    if (night) { g.fillStyle = css(new THREE.Color('#f2f4ff'), 0.9); g.beginPath(); g.arc(sx, sy, 13, 0, Math.PI * 2); g.fill(); }
    // cloud banks: overlapping soft brush dabs, shaded underneath, lit on top by the sky low down
    for (const [band, n, size] of [[0.28, 7, 1.25], [0.5, 10, 1], [0.68, 14, 0.75]]) {
      for (let i = 0; i < n; i++) {
        const cx = r() * W, cy = H * (band + (r() - 0.5) * 0.12), w = (90 + r() * 170) * size, h = (16 + r() * 18) * size;
        const here = at(cy / H), shade = here.clone().lerp(top, 0.35).multiplyScalar(0.9), lit = here.clone().lerp(bot, 0.6).lerp(new THREE.Color(night ? '#8a96b8' : '#ffffff'), night ? 0.15 : 0.35);
        for (let k = 0; k < 9; k++) {
          const dx = (r() - 0.5) * w, dy = (r() - 0.5) * h * 0.6, rw = w * (0.18 + r() * 0.25), rh = h * (0.5 + r() * 0.5);
          g.fillStyle = css(shade, 0.22); g.beginPath(); g.ellipse(cx + dx, cy + dy + rh * 0.25, rw, rh * 0.8, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = css(lit, 0.2); g.beginPath(); g.ellipse(cx + dx - rw * 0.1, cy + dy - rh * 0.2, rw * 0.8, rh * 0.6, 0, 0, Math.PI * 2); g.fill();
        }
        for (let k = 0; k < 3; k++) { g.fillStyle = css(lit, 0.08); g.beginPath(); g.ellipse(cx + (r() - 0.5) * w * 1.6, cy + (r() - 0.5) * h, w * (0.8 + r()), 2 + r() * 3, 0, 0, Math.PI * 2); g.fill(); }   // long brush streaks
      }
    }
    // haze over the horizon
    const hz = g.createLinearGradient(0, H * 0.62, 0, H);
    hz.addColorStop(0, css(bot, 0)); hz.addColorStop(1, css(bot, 0.55));
    g.fillStyle = hz; g.fillRect(0, H * 0.62, W, H * 0.38);
  });
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
let blob = null;
/** Soft round dark blob (shadows under characters). */
export function blobTex() {
  if (blob) return blob;
  blob = canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
  return blob;
}
let glowT = null;
/** Soft round white glow (sprites for sparks, fireflies, lantern halos). */
export function glowTex() {
  if (glowT) return glowT;
  glowT = canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
  return glowT;
}
let angleT = null;
/** Alpha = 1 − angle/2π around the centre: with alphaTest = 1 − k a ring shows the first k of its turn (fill meters). */
export function angleMaskTex() {
  if (angleT) return angleT;
  angleT = canvasTex(128, 128, (g) => {
    const img = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      // start at 12 o'clock and run clockwise when seen from above (ring lies in the x-z plane, uv v = -z)
      let a = Math.atan2(x - 63.5, 63.5 - y); if (a < 0) a += Math.PI * 2;
      const i = (y * 128 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(255 * (1 - a / (Math.PI * 2)));
    }
    g.putImageData(img, 0, 0);
  }, { srgb: false });
  return angleT;
}

// ------------------------------------------------------------------------------------------------ glyph atlas
// White glyphs with a dark rim; tinted per sprite through SpriteMaterial.color. Digits and words used over the fight.
/** Every word label the fx draw (fx.js / fx-acts.js text(…, { word: true })): a word not listed here can't be drawn. */
export const WORDS = ['Blocked', 'Perfect!', 'Level up!', 'Armour', 'Counter ready', 'Revived', 'Broken!', 'Steady', 'Counter!', 'Calmed', 'Enraged!'];
let atlas = null;
export function glyphAtlas() {
  if (atlas) return atlas;
  const W = 512, H = 1024, cw = 40, ch = 60, rects = {};     // 1024 tall: room for every word (2 rows of digits + 54 px a word)
  const tex = canvasTex(W, H, (g) => {
    g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round';
    const glyphs = '0123456789,+!−xpgold·';
    g.font = '900 50px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
    [...glyphs].forEach((c, i) => {
      const x = (i % 12) * cw, y = Math.floor(i / 12) * ch;
      g.lineWidth = 9; g.strokeStyle = 'rgba(20,12,8,0.95)'; g.strokeText(c, x + cw / 2, y + ch / 2 + 2);
      g.fillStyle = '#ffffff'; g.fillText(c, x + cw / 2, y + ch / 2 + 2);
      rects[c] = { x, y, w: cw, h: ch, adv: c === ',' || c === '·' ? 0.45 : c === '!' || c === 'l' ? 0.5 : 0.78 };
    });
    g.font = '900 40px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
    WORDS.forEach((w, i) => {
      const y = 2 * ch + 8 + i * 54, tw = Math.min(W - 10, g.measureText(w).width + 18);
      g.lineWidth = 8; g.strokeStyle = 'rgba(20,12,8,0.95)'; g.strokeText(w, tw / 2 + 4, y + 26);
      g.fillStyle = '#ffffff'; g.fillText(w, tw / 2 + 4, y + 26);
      rects[w] = { x: 0, y, w: tw + 8, h: 52, adv: 1 };
    });
  }, { srgb: true });
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  atlas = { tex, rects, W, H };
  return atlas;
}

/** Colour helpers. */
export const hex = c => new THREE.Color(c);
export function mixHex(a, b, k) { return '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString(); }
export const clamp01 = v => Math.max(0, Math.min(1, v));
export const lerp = (a, b, k) => a + (b - a) * k;

/** Merge a little group of single-colour meshes (a crate, a pie, a ground weapon) into ONE vertex-coloured mesh. */
export function mergeGroup(group, { material = null, shadows = true } = {}) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const b = new Batch(1e9);
  const m4 = new THREE.Matrix4();
  group.traverse(o => {
    if (!o.isMesh) return;
    m4.multiplyMatrices(inv, o.matrixWorld);
    b.add(o.geometry, { m: m4 }, '#' + (o.material.color ? o.material.color.getHexString() : 'ffffff'));
    o.geometry.dispose(); o.material.dispose?.();
  });
  const out = b.build(material || mat('smooth'), { shadows, receive: true, flat: false, name: 'merged' });
  const mesh = out.children[0];
  mesh.matrixAutoUpdate = true;
  return mesh;
}

/**
 * R6.5: many sprites in ONE draw. Returns stand-in sprites (`make()`: position, scale, rotation, visible,
 * material.color / opacity / map.offset / map.repeat — what fx.js sets on a THREE.Sprite) and an InstancedMesh that
 * draws every visible one as a camera-facing quad after `flush()` (once a frame). A live fight's damage-number glyphs
 * and sparks were ~130 draw calls, one per sprite; now two.
 *   const b = spriteBatch({ map, additive, depthTest, renderOrder, capacity }); root.add(b.mesh); const o = b.make(); … b.flush();
 */
/**
 * R10.3: the same idea for unlit mesh pieces (a flame tongue of Ossmara's fire through the road): proxies with position,
 * rotation, scale and material { color, opacity } drawn as ONE instanced mesh (the Siege's fire passes put up to 60
 * separate flame draws on a phone frame). flush() once a frame; warm(on) for the shader warm-up.
 */
export function meshBatch({ geometry, additive = true, capacity = 128, name = 'pieces', renderOrder = 0, side = THREE.FrontSide }) {
  const geo = geometry.clone();
  const aCol = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4); aCol.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aCol', aCol);
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), fog: true,
    transparent: true, depthWrite: false, side, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute vec4 aCol; varying vec4 vCol;
      #include <fog_pars_vertex>
      void main() { vCol = aCol; vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec4 vCol;
      #include <fog_pars_fragment>
      void main() { gl_FragColor = vCol;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, m, capacity);
  mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.name = name; mesh.count = 0; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const items = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  return {
    mesh, items,
    make() {
      const o = { isFake: true, visible: false, position: new THREE.Vector3(), scale: new THREE.Vector3(1, 1, 1), rotation: new THREE.Euler(), renderOrder,
        material: { color: new THREE.Color(1, 1, 1), opacity: 1 } };
      items.push(o); return o;
    },
    flush() {
      let k = 0;
      for (const o of items) {
        if (!o.visible || o.material.opacity <= 0.003) continue;
        if (k >= capacity) break;
        mesh.setMatrixAt(k, M.compose(o.position, Q.setFromEuler(o.rotation), o.scale));
        const c = o.material.color; aCol.setXYZW(k, c.r, c.g, c.b, o.material.opacity);
        k++;
      }
      mesh.count = k; mesh.visible = k > 0;
      if (k) mesh.instanceMatrix.needsUpdate = aCol.needsUpdate = true;
    },
    warm(on) { mesh.count = on ? 1 : 0; mesh.visible = on; },
    dispose() { geo.dispose(); m.dispose(); },
  };
}

export function spriteBatch({ map, additive = false, depthTest = true, renderOrder = 0, capacity = 256, name = 'sprites' }) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const aCol = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4), aUv = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  aCol.setUsage(THREE.DynamicDrawUsage); aUv.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aCol', aCol); geo.setAttribute('aUv', aUv);
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: map } }]), fog: !!additive,
    transparent: true, depthWrite: false, depthTest, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute vec4 aCol; attribute vec4 aUv; varying vec2 vUv; varying vec4 vCol;
      #include <fog_pars_vertex>
      void main() { vUv = aUv.xy + uv * aUv.zw; vCol = aCol;
        vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
        mvPosition.xy += position.xy * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
      #include <fog_pars_fragment>
      void main() { vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * vCol.rgb, t.a * vCol.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, m, capacity);
  mesh.frustumCulled = false; mesh.renderOrder = renderOrder; mesh.name = name; mesh.count = 0; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const items = [], M = new THREE.Matrix4();
  return {
    mesh, items,
    make() {
      const o = { isFake: true, visible: false, position: new THREE.Vector3(), scale: new THREE.Vector3(1, 1, 1), rotation: new THREE.Euler(), renderOrder,
        material: { color: new THREE.Color(1, 1, 1), opacity: 1, map: { offset: new THREE.Vector2(0, 0), repeat: new THREE.Vector2(1, 1) } } };
      items.push(o); return o;
    },
    flush() {
      let k = 0;
      for (const o of items) {
        if (!o.visible || o.material.opacity <= 0.003) continue;
        if (k >= capacity) break;
        M.makeScale(o.scale.x, o.scale.y, 1).setPosition(o.position); mesh.setMatrixAt(k, M);
        const c = o.material.color, u = o.material.map; aCol.setXYZW(k, c.r, c.g, c.b, o.material.opacity); aUv.setXYZW(k, u.offset.x, u.offset.y, u.repeat.x, u.repeat.y);
        k++;
      }
      mesh.count = k; mesh.visible = k > 0; mesh.instanceMatrix.needsUpdate = aCol.needsUpdate = aUv.needsUpdate = true;
    },
    warm(on) { mesh.count = on ? 1 : 0; mesh.visible = on; },
    dispose() { geo.dispose(); m.dispose(); },
  };
}
