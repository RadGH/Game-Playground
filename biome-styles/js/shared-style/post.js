// Biome Styles — the after-pass toolkit: render targets sized off the canvas, a full-screen triangle, and the GLSL
// every style's passes share (filmic curve, depth, noise, ink edges).
//
//   const P = new Post(renderer)
//   P.target('scene', { scale, depth: true, samples: 4, nearest: false, w, h })  a cached target (resized on demand)
//   P.pass(fragmentGLSL, uniforms) → ShaderMaterial (with COMMON in front);  P.draw(material, target | null)
//   P.U   the uniforms every pass shares (tColor, tDepth, uRes, uNear, uFar, uOrtho, uTime, uExposure)
//
// The scene is drawn in linear light into a half-float target (three.js only applies its own tone curve when drawing
// to the screen), so the LAST pass of every style does the filmic curve + sRGB itself: grade(c).
import * as THREE from 'three';

export const COMMON = /* glsl */`
  precision highp float;
  uniform sampler2D tColor; uniform sampler2D tDepth;
  uniform vec2 uRes; uniform vec2 uOut;
  uniform float uNear; uniform float uFar; uniform float uOrtho; uniform float uTime; uniform float uExposure;
  varying vec2 vUv;
  vec3 bsRRT(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
  vec3 bsAces(vec3 c) {
    const mat3 IM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
    const mat3 OM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
    c *= uExposure / 0.6; c = IM * c; c = bsRRT(c); c = OM * c; return clamp(c, 0.0, 1.0);
  }
  vec3 bsSrgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  vec3 grade(vec3 lin) { return bsSrgb(bsAces(max(lin, vec3(0.0)))); }
  float lumOf(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  // lessons rule 87: clamp() turns NaN / infinite pixels into numbers on every GPU (isnan() can be compiled away on
  // Windows), and a brightness cap of 6 keeps one blazing glow-mushroom gill from flooding the bloom
  vec3 safe(vec3 c) { c = clamp(c, vec3(0.0), vec3(16.0)); float l = lumOf(c); return l > 6.0 ? c * (6.0 / l) : c; }
  float viewZ(vec2 uv) {
    float d = texture2D(tDepth, uv).r;
    return uOrtho > 0.5 ? uNear + d * (uFar - uNear) : uNear * uFar / (uFar - d * (uFar - uNear));
  }
  bool isSky(vec2 uv) { return texture2D(tDepth, uv).r >= 0.99999; }
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  // Ink edges from depth alone (no extra normal pass): the second difference of 1/z is zero across any flat surface
  // (1/z is linear on screen), large across a silhouette and small across a crease. The line goes on the NEARER side
  // (convex), so it is one line, not two; concave creases get a lighter line. The ink weight is the picture's alpha:
  // what the patched materials wrote (grass 0, leaves a little, rocks and trunks full).
  //   px = line width in pixels of uRes; detail = crease sensitivity (0 = silhouettes only); fade = [start, end] metres
  float inkEdge(vec2 uv, float px, float detail, vec2 fade) {
    vec2 o = px / uRes;
    float zc = viewZ(uv);
    float c = 1.0 / zc, l = 1.0 / viewZ(uv - vec2(o.x, 0.0)), r = 1.0 / viewZ(uv + vec2(o.x, 0.0));
    float d = 1.0 / viewZ(uv - vec2(0.0, o.y)), u = 1.0 / viewZ(uv + vec2(0.0, o.y));
    float lx = (l + r - 2.0 * c) / c, ly = (d + u - 2.0 * c) / c;
    float vex = -min(lx, ly), cav = max(lx, ly);
    float sil = smoothstep(0.04, 0.12, vex);
    float crease = detail > 0.0 ? smoothstep(0.012 / detail, 0.03 / detail, vex) * 0.85 : 0.0;
    float conc = detail > 0.0 ? smoothstep(0.012 / detail, 0.03 / detail, cav) * (1.0 - smoothstep(0.08, 0.2, cav)) * 0.6 : 0.0;
    float e = max(sil, max(crease, conc));
    float w = texture2D(tColor, uv).a;
    return e * w * (1.0 - smoothstep(fade.x, fade.y, zc)) * (isSky(uv) ? 0.0 : 1.0);
  }`;

const VERT = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Post {
  constructor(renderer) {
    this.r = renderer;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g, null); this.quad.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.targets = new Map();
    this.U = {
      tColor: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uOut: { value: new THREE.Vector2(1, 1) },
      uNear: { value: 0.3 }, uFar: { value: 2400 }, uOrtho: { value: 0 }, uTime: { value: 0 }, uExposure: { value: 1.05 },
    };
    this.passes = 0;
  }
  /** The drawing-buffer size (canvas pixels). */
  size() { return this.r.getDrawingBufferSize(new THREE.Vector2()); }
  /**
   * A cached render target. scale = share of the canvas (or w/h exact); depth = a depth picture passes can read;
   * samples = edge smoothing (MSAA); nearest = hard pixels when blown up; float = half-float (linear HDR).
   */
  target(name, { scale = 1, w = 0, h = 0, depth = false, samples = 0, nearest = false, float = true } = {}) {
    const s = this.size(), W = Math.max(1, w || Math.round(s.x * scale)), H = Math.max(1, h || Math.round(s.y * scale));
    const sig = `${depth}|${samples}|${nearest}|${float}`;
    let t = this.targets.get(name);
    if (t && t._bsSig !== sig) { t.dispose(); t = null; }
    if (!t) {
      const f = nearest ? THREE.NearestFilter : THREE.LinearFilter;
      t = new THREE.WebGLRenderTarget(W, H, { type: float ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: f, magFilter: f, samples, depthBuffer: true });
      if (depth) { t.depthTexture = new THREE.DepthTexture(W, H); t.depthTexture.type = THREE.UnsignedIntType; }
      t._bsSig = sig;
      this.targets.set(name, t);
    }
    if (t.width !== W || t.height !== H) t.setSize(W, H);
    return t;
  }
  pass(frag, uniforms = {}, opts = {}) {
    return new THREE.ShaderMaterial({ uniforms: { ...this.U, ...uniforms }, vertexShader: VERT, fragmentShader: COMMON + frag, depthTest: false, depthWrite: false, ...opts });
  }
  draw(material, target) {
    this.quad.material = material;
    this.r.setRenderTarget(target);
    this.r.render(this.quad, this.cam);
    this.passes++;
  }
  /** Read from `src` (a target) as tColor / tDepth, with uRes = its size. */
  from(src) {
    this.U.tColor.value = src.texture; this.U.tDepth.value = src.depthTexture || null; this.U.uRes.value.set(src.width, src.height);
  }
  dispose() { for (const t of this.targets.values()) t.dispose(); this.targets.clear(); }
}
