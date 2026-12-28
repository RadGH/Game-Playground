// Realm Kit — the water (W2, 2026-12-10). ONE water surface from the water-level field, drawn three ways that meet by
// construction (docs/realmkit-research.md §4):
//
//   • STILL WATER (the sea, lakes, oasis pools) is drawn by the ground pieces themselves (js/terrain3d.js): every piece
//     with water on it draws its own triangles a second time at the water's level (js/nodebuild.js `water`), sliding
//     with the ground's LOD, and drops every pixel where the water is under the ground. The shore is where the flat
//     water meets the drawn ground inside each triangle — the ground's own contour at every distance: no window, no
//     square tiles, no wall of water, no lid over a canyon, no dry bed while it loads (it arrives WITH the ground).
//   • RIVERS are ribbons along their path (built once for the whole realm at load: ~100 k points), at the river's own
//     surface — the same numbers the walker and the vehicles feel (realm.waterAt). Where a river reaches still water
//     its last stretch sinks under that surface, so a mouth or an inflow can never show a gap or a seam; a river is cut
//     at its waterfalls (the fall draws the drop).
//   • WATERFALLS (from W1b's records: drop h, width w, flow q): a falling sheet that arcs out from the lip by its flow,
//     clear of the cliff, as wide as the river; a churning pool of foam and spray at its foot and mist rising, both
//     sized by flow × drop; white water on the river above and below. Same colours, sky and sun as all the water.
//
// The look is the Water Kit's surface (waterkit/js/surface-glsl.js): ripples in two sizes with no visible tiling, rivers'
// ripples sliding with their flow, depth colour, shore foam, surf on the sea, swell near you (Medium / High), the REAL
// sky reflected (js/groundmat.js SKY_GLSL — the dome's own colours), and far away the ripples become the roughness of
// the sun's glitter instead of shrunken normals. Low (phones): one read per ripple size, no swell.
//
//   const water = createWater({ THREE, scene, realm, quality, look })   look = the ground's look (shares its sky / sun / air)
//   createGround({ …, water })        the ground pieces draw the still water with water.material
//   water.update(camera, t)           every frame (a few uniforms; nothing is ever rebuilt)
//   water.stats()                     { ribbons, ribbonVerts, falls, buildMs }
import { BRAID_WATER } from './surface.js';
import { AIR_GLSL, SKY_GLSL, SUN_SHADOW_PARS, SUN_SHADOW_FNS } from './groundmat.js';
import { STILL_STYLES } from './waterlook.js';
import { waterStyle } from '../../waterkit/js/styles.js';
import { WATER_SURFACE_GLSL, rippleNormals, rippleVariance } from '../../waterkit/js/surface-glsl.js';
import { note } from './lagnote.js';
import { fallV0 } from './water.js';

/** A big river's look (S2): its style made broad — calmer, the colours of the matching still water beside it. */
const BIG_LOOKS = new Map();
const BIG_STILL = { glacial: 'glacial_lake', tropical: 'tropical_lagoon', swamp: 'lowland_lake' };   // the rest: clear_lake
export function bigRiverLook(id) {
  if (!BIG_LOOKS.has(id)) {
    const s = waterStyle(id), L = waterStyle(BIG_STILL[id] || 'clear_lake');
    BIG_LOOKS.set(id, { ...s, id: id + ':big', shallow: L.shallow, deep: L.deep, murk: L.murk, clarity: L.clarity, foam: Math.min(0.08, s.foam * 0.25), flow: Math.min(0.6, (s.flow ?? 0.6) * 0.5) });
  }
  return BIG_LOOKS.get(id);
}

const SWELL_GLSL = /* glsl */`
// the sea's swell (Medium / High, near): three long waves, height and its slope (h, dh/dx, dh/dz)
vec3 rkSwell(vec2 p, float t) {
  vec3 r = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float L = i == 0 ? 34.0 : (i == 1 ? 21.0 : 13.0), A = i == 0 ? 0.32 : (i == 1 ? 0.17 : 0.08);
    float a = 0.7 + (i == 0 ? 0.0 : (i == 1 ? 0.55 : -0.8));
    vec2 d = vec2(cos(a), sin(a));
    float k = 6.2831853 / L, w = sqrt(9.81 * k);
    float ph = k * dot(d, p) - w * t + float(i) * 1.9;
    r += vec3(A * sin(ph), A * k * cos(ph) * d);
  }
  return r;
}`;

const STILL_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aMorph; attribute vec2 aWater; attribute vec4 aWLook;
uniform vec3 uCamPos; uniform vec2 uMorphR[16]; uniform float uWsTime;
varying vec3 vRel; varying vec3 vWorld; varying float vDepth; varying float vSwell; varying float vNear;
// S7: the style's colours blend smoothly from vertex to vertex (a flat per-triangle style drew the line between a harbour's
// lake colours and the sea as a staircase of big triangles)
uniform vec3 uWsShallow[${STILL_STYLES.length}]; uniform vec3 uWsDeep[${STILL_STYLES.length}]; uniform vec4 uWsInfo[${STILL_STYLES.length}];
varying vec3 vSh; varying vec3 vDp; varying vec4 vIn;
${SWELL_GLSL}
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  float d = distance(wp, uCamPos);
  vec2 mr = uMorphR[int(aMorph.y + 0.5)];
  float k = clamp((d - mr.x) / (mr.y - mr.x), 0.0, 1.0);
  float g = wp.y + aMorph.x * k;                       // the ground as it is drawn here (the same slide)
  if (aWater.x < -9000.0) { vDepth = -1000.0; wp.y = g; }
  else { float w = mix(aWater.x, aWater.y, k); vDepth = w - g; wp.y = w; }
  int si = int(aWLook.x + 0.5); vSh = uWsShallow[si]; vDp = uWsDeep[si]; vIn = uWsInfo[si]; vSwell = aWLook.y / 255.0;
  if (aWLook.z > 0.5) {
    // the sea: cold northern (index 1) … temperate (0) … tropical lagoon (2) blended by its warmth (js/surface.js seaStyle
    // keeps the same lines, so the swell and the style index still agree in the middle of each band)
    float t = (aWLook.z - 1.0) / 254.0, wc = 1.0 - smoothstep(0.2, 0.4, t), ww = smoothstep(0.7, 0.9, t), wt = 1.0 - wc - ww;
    vSh = uWsShallow[0] * wt + uWsShallow[1] * wc + uWsShallow[2] * ww; vDp = uWsDeep[0] * wt + uWsDeep[1] * wc + uWsDeep[2] * ww; vIn = uWsInfo[0] * wt + uWsInfo[1] * wc + uWsInfo[2] * ww;
  }
  vNear = 1.0 - smoothstep(500.0, 1400.0, d);
#ifndef WS_LOW
  if (vDepth > 0.0 && vSwell > 0.05 && vNear > 0.0) wp.y += rkSwell(wp.xz, uWsTime).x * vSwell * vNear * smoothstep(0.0, 4.0, vDepth);
#endif
  vRel = wp - uCamPos; vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  #include <logdepthbuf_vertex>
}`;

const RIBBON_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aRib;          // depth (m), flow x, flow z (m/s), white water 0..1
attribute vec3 aShallow; attribute vec3 aDeep; attribute vec4 aInfo;
uniform vec3 uCamPos;
varying vec3 vRel; varying vec3 vWorld; varying float vDepth; varying vec2 vFlow; varying float vWhite;
varying vec3 vShallow; varying vec3 vDeep; varying vec4 vInfo;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vDepth = aRib.x; vFlow = aRib.yz; vWhite = aRib.w; vShallow = aShallow; vDeep = aDeep; vInfo = aInfo;
  vRel = wp - uCamPos; vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  #include <logdepthbuf_vertex>
}`;

const FS = /* glsl */`
#ifdef SUN_SHADOWS
precision highp sampler2DShadow;
#endif
#include <common>
#include <logdepthbuf_pars_fragment>
${SUN_SHADOW_PARS}
${AIR_GLSL}
${SKY_GLSL}
${SUN_SHADOW_FNS}
uniform sampler2D tWsN; uniform float uWsTime; uniform float uWsVar; uniform float uWsBody;
vec3 wsSky(vec3 d) { return skyAt(d); }
${WATER_SURFACE_GLSL}
varying vec3 vRel; varying vec3 vWorld; varying float vDepth;
#ifdef RIBBON
varying vec2 vFlow; varying float vWhite; varying vec3 vShallow; varying vec3 vDeep; varying vec4 vInfo;
#else
${SWELL_GLSL}
varying float vSwell; varying float vNear; varying vec3 vSh; varying vec3 vDp; varying vec4 vIn;
#endif
void main() {
  #include <logdepthbuf_fragment>
#ifndef RIBBON
  // R7 (owner report 307, "water spikes clipping through the cliff" at a fall's top): a ground triangle spanning a
  // waterfall's lip carries the water above at one corner and the pool's at another, so its still-water copy was a
  // steep sheet down the cliff, cut into spikes where it passed under the rock. Still water is flat (the swell tilts it
  // a few degrees at most): where this surface slopes, it is not water.
  vec3 sfx = dFdx(vRel), sfy = dFdy(vRel), sfn = cross(sfx, sfy); float sfl = length(sfn);
  if (sfl > 1e-12 && abs(sfn.y) < 0.9 * sfl) discard;
#endif
  if (vDepth < 0.0) discard;                 // the ground is above the water here: the shore runs through this triangle
  WsIn I;
  I.rel = vRel; I.uv = vWorld.xz; I.depth = vDepth;
  I.sunDir = uSunDir; I.sunCol = uSunCol; I.skyCol = uSkyCol;
  I.shade = sunShadow(vWorld, vec3(0.0, 1.0, 0.0));     // S7: trees, cliffs and the traveller shade the water too (js/shadows.js maps)
#ifdef RIBBON
  I.flow = vFlow; I.swell = 0.0; I.shallow = vShallow * uWsBody; I.deep = vDeep * uWsBody; I.info = vInfo; I.white = vWhite;
#else
  I.flow = vec2(0.0); I.swell = vSwell; I.shallow = vSh * uWsBody; I.deep = vDp * uWsBody; I.info = vIn; I.white = 0.0;
#endif
  WsOut o = wsSurface(I);
  gl_FragColor = vec4(applyAir(o.col, vWorld), o.alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- waterfalls
const FALL_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aFall;        // across 0..1, metres fallen, share of the drop 0..1, strength (flow) 0..1
uniform vec3 uCamPos;
varying vec4 vFall; varying vec3 vRel; varying vec3 vWorld; varying vec3 vN;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vFall = aFall; vRel = wp - uCamPos; vWorld = wp; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  #include <logdepthbuf_vertex>
}`;
const FALL_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR_GLSL}
${SKY_GLSL}
uniform float uWsTime;
varying vec4 vFall; varying vec3 vRel; varying vec3 vWorld; varying vec3 vN;
float fh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
void main() {
  #include <logdepthbuf_fragment>
  float x = vFall.x, m = vFall.y, t = vFall.z, q = vFall.w;
  // streaks falling faster as they drop (v ≈ √(2 g s)), and slower breakup; thin flows split into strands
  float spd = 4.0 + 2.2 * sqrt(max(m, 0.0));
  float s1 = fn(vec2(x * 46.0, m * 0.18 - uWsTime * spd * 0.18));
  float s2 = fn(vec2(x * 13.0 + 3.1, m * 0.05 - uWsTime * spd * 0.05));
  float s3 = fn(vec2(x * 110.0, m * 0.5 - uWsTime * spd * 0.5));
  float strands = smoothstep(0.35 - 0.35 * q, 0.75 - 0.3 * q, fn(vec2(x * (6.0 + 10.0 * (1.0 - q)), m * 0.01 + 1.7)) * 0.7 + s2 * 0.3);
  float edge = smoothstep(0.0, 0.16, x) * smoothstep(1.0, 0.84, x);      // (C1: softer sides — no pale slivers hanging off the column)
  float body = clamp(s1 * 0.55 + s2 * 0.3 + s3 * 0.25, 0.0, 1.0);
  // the sheet thins and whitens as it falls (it breaks up into spray). C1 (owner: "a pale glassy panel" over the top
  // ~20%, wider than the white column): the lip is the river's own water curling over — a deep green-teal (a colour,
  // never black), nearly opaque, its streaks stretched, the same strands as below; white builds within the first
  // metres of the drop (by metres fallen, not by share of the drop: a 300 m fall was pale glass for 60 m)
  float lip = 1.0 - smoothstep(0.6, 6.0, m);
  float a = mix((0.55 + 0.45 * body) * (1.0 - smoothstep(0.82, 1.0, t) * 0.5), 0.9 + 0.1 * body, lip) * edge * mix(1.0, strands, 0.85);
  vec3 V = normalize(-vRel), n = normalize(vN); if (dot(n, V) < 0.0) n = -n;
  float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 5.0);
  vec3 lit = uSkyCol * 0.85 + uSunCol * (0.35 + 0.6 * max(dot(n, uSunDir), 0.0));
  float white = max(smoothstep(0.25, 0.75, body), 0.4) * smoothstep(0.6, 6.0, m);
  vec3 curl = mix(vec3(0.12, 0.31, 0.31), vec3(0.30, 0.50, 0.48), s1 * 0.6 + s3 * 0.4);       // streaked green-teal over the edge
  vec3 water = mix(curl, vec3(0.95, 0.97, 0.98), white) * lit;
  vec3 col = mix(water, skyAt(reflect(-V, n)), F * mix(0.5, 0.18, lip));
  gl_FragColor = vec4(applyAir(col, vWorld), clamp(a, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// the churn at the foot (a disc of foam) and the mist (soft cards turned to the camera): one shader, two kinds
const SPRAY_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSpray;       // kind (0 pool, 1 mist), seed, radius m, strength 0..1
uniform vec3 uCamPos; uniform float uWsTime;
varying vec2 vUv; varying vec4 vSpray; varying vec3 vRel; varying vec3 vWorld;
void main() {
  vSpray = aSpray; vUv = uv * 2.0 - 1.0;
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 wp;
  if (aSpray.x < 0.5) wp = c + vec3(position.x, 0.0, position.y) * aSpray.z;         // the pool: flat on the water
  else {
    // mist: each card drifts up and out from the foot and fades, then starts again
    float ph = fract(uWsTime * (0.05 + 0.04 * fract(aSpray.y * 7.3)) + aSpray.y);
    float r = aSpray.z * (0.6 + 0.9 * ph);
    vec3 off = vec3(cos(aSpray.y * 40.0), 0.0, sin(aSpray.y * 40.0)) * aSpray.z * 0.6 * ph + vec3(0.0, aSpray.z * (0.15 + 1.1 * ph), 0.0);
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    wp = c + off + (right * position.x + up * position.y) * r;
    vSpray.w *= sin(ph * 3.14159);
  }
  vRel = wp - uCamPos; vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  #include <logdepthbuf_vertex>
}`;
const SPRAY_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR_GLSL}
uniform float uWsTime;
varying vec2 vUv; varying vec4 vSpray; varying vec3 vRel; varying vec3 vWorld;
float sh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + vec2(1, 1)), f.x), f.y); }
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vUv);
  if (r > 1.0) discard;
  vec3 lit = uSkyCol * 0.9 + uSunCol * (0.45 + 0.5 * max(uSunDir.y, 0.0));
  float a;
  if (vSpray.x < 0.5) {
    // foam boiling out from the foot: rings moving out, broken by noise, thinning toward the rim
    vec2 p = vUv * vSpray.z;
    float n = sn(p * 0.35 + vec2(0.0, uWsTime * 0.4) + vSpray.y * 9.0) * 0.6 + sn(p * 1.1 - uWsTime * 0.7) * 0.4;
    float rings = 0.5 + 0.5 * sin(r * 9.0 - uWsTime * 3.0 + n * 3.0);
    a = smoothstep(0.32, 0.7, n * 0.7 + rings * 0.35 + (1.0 - r) * 0.45) * (1.0 - smoothstep(0.55, 1.0, r)) * vSpray.w;
  } else {
    float n = sn(vUv * 2.2 + vSpray.y * 13.0 + vec2(0.0, -uWsTime * 0.3));
    a = (1.0 - smoothstep(0.1, 1.0, r)) * (0.45 + 0.55 * n) * 0.42 * vSpray.w;
  }
  gl_FragColor = vec4(applyAir(vec3(0.93, 0.95, 0.97) * lit, vWorld), clamp(a, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const lin = (THREE, hex) => new THREE.Color(hex);          // three.js keeps colours linear (the shader's colorspace step outputs sRGB)

/**
 * The river ribbons as plain arrays (no three.js; tests run it): each wet river's path smoothed (Catmull-Rom), a row
 * every few metres (by width), five points across to a metre past the water's edge, at the river's surface. A river is
 * cut where it falls over a waterfall (the fall draws the drop); its last stretch sinks under the still water it
 * reaches; its ends run on under that water. Returns { pieces: [{ position, rib, shallow, deep, info, index, rows, river }] }.
 */
export function buildRibbons(realm, { lookOf, stillAt, stillLook = null, rowsPerPiece = 220, groundAt = (x, z) => realm.heightAt(x, z, 4) } = {}) {
  const pieces = [], falls = realm.water.falls || [];
  const ACROSS = [-1.15, -1, -0.8, -0.5, 0, 0.5, 0.8, 1, 1.15];      // (the bank's last metres need their own columns: a wide river's edge is shallow, not cut off)
  for (const rv of realm.water.rivers) {
    if (!rv.wet || rv.pts.length < 2) continue;
    const L = lookOf(rv);
    const P = rv.pts;
    // rows along the path
    const rows = [];
    const at = (i) => P[Math.max(0, Math.min(P.length - 1, i))];
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], p0 = at(i - 1), p3 = at(i + 2);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const drop = a.y - b.y;
      // a waterfall step: cut (the sheet draws it)
      if (drop > 4 && drop > len * 0.5) {
        // R7 (owner reports 306 / 308: "bottom of waterfall has dry spot behind it", "segments of the waterfall do not
        // connect"): the river above runs on to the LIP (as long as the ground under it is still its bed), so it meets
        // the sheet there; the river below starts back at the CLIFF'S FOOT (as far back as the ground stays under its
        // surface, then a metre into the rock), so the water reaches the cliff with no dry bed behind the fall, and its
        // first row is the fall's own foot point (rows of a segment start after its first point).
        const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
        let e = 0; for (let s = 0.5; s < len * 0.7; s += 0.5) { if (groundAt(a.x + ux * s, a.z + uz * s) < a.y - a.d - 0.4) break; e = s; }
        if (e >= 0.5 && i > 0) rows.push({ x: a.x + ux * e, z: a.z + uz * e, y: a.y, w: a.w, d: a.d, v: a.v });
        rows.push(null);
        let k = 0; for (let s = 0.5; s < len * 0.95; s += 0.5) { if (groundAt(b.x - ux * s, b.z - uz * s) > b.y + 0.1) break; k = s; }
        const back = Math.min(len * 0.95, k + 1.5);
        rows.push({ x: b.x - ux * back, z: b.z - uz * back, y: b.y, w: b.w, d: b.d, v: b.v });
        rows.push({ x: b.x, z: b.z, y: b.y, w: b.w, d: b.d, v: b.v });
        continue;
      }
      const step = Math.max(3, Math.min(25, Math.max(a.w, b.w) * 0.6));
      const n = Math.max(1, Math.ceil(len / step));
      for (let s = i === 0 ? 0 : 1; s <= n; s++) {
        const t = s / n, t2 = t * t, t3 = t2 * t;
        const cr = (q0, q1, q2, q3) => 0.5 * (2 * q1 + (-q0 + q2) * t + (2 * q0 - 5 * q1 + 4 * q2 - q3) * t2 + (-q0 + 3 * q1 - 3 * q2 + q3) * t3);
        rows.push({ x: cr(p0.x, a.x, b.x, p3.x), z: cr(p0.z, a.z, b.z, p3.z), y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, d: a.d + (b.d - a.d) * t, v: a.v });
      }
    }
    // split at the cuts, then each run into pieces of rowsPerPiece rows sharing their joint row
    const runs = []; let cur = [];
    for (const r of rows) { if (r) cur.push(r); else { if (cur.length > 1) runs.push(cur); cur = []; } }
    if (cur.length > 1) runs.push(cur);
    for (let ri = 0; ri < runs.length; ri++) {
      const R = runs[ri];
      // tangents, slope (white water), sinking under still water, the ends carried on under it
      for (let k = 0; k < R.length; k++) {
        const a = R[Math.max(0, k - 1)], b = R[Math.min(R.length - 1, k + 1)];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
        R[k].tx = dx / l; R[k].tz = dz / l; R[k].slope = Math.max(0, (a.y - b.y) / l);
      }
      // R7 (report 306): a run that STARTS at a fall's foot (the river below a fall is often its own run) reaches back to
      // the cliff — as far as the ground stays under its surface, then a metre on into the rock — and one that ENDS at a
      // fall's top runs on to the lip (while the ground is still its bed): no dry strip behind the falling water, no
      // bed showing between the river and the sheet
      { const F0 = R[0], FL = R[R.length - 1];
        if (falls.some(f => Math.hypot(F0.x - f.x, F0.z - f.z) < 80 && Math.abs(F0.y - f.bottom) < 3)) {
          let k = 0; for (let s = 0.5; s <= 45; s += 0.5) { if (groundAt(F0.x - F0.tx * s, F0.z - F0.tz * s) > F0.y + 0.1) break; k = s; }
          if (k > 0) { const e = k + 1; R.unshift({ ...F0, x: F0.x - F0.tx * e, z: F0.z - F0.tz * e }); }
        }
        if (falls.some(f => Math.hypot(FL.x - f.x, FL.z - f.z) < 80 && Math.abs(FL.y - f.top) < 3)) {
          let k = 0; for (let s = 0.5; s <= 30; s += 0.5) { if (groundAt(FL.x + FL.tx * s, FL.z + FL.tz * s) < FL.y - FL.d - 0.4) break; k = s; }
          if (k > 0) R.push({ ...FL, x: FL.x + FL.tx * k, z: FL.z + FL.tz * k });
        }
      }
      for (const r of R) {
        const s = stillAt(r.x, r.z);
        r.sunk = s > -9999 && r.y < s + 0.3 ? s : null;
        // R5: a sea river at sea level is a harbour basin — the sea draws it (js/surface.js), the ribbon goes under
        if (r.sunk === null && rv.end === 'sea' && r.y < 0.01) r.sunk = 0;
      }
      // (as far as the still water goes, up to half the river's width + 12 m)
      const ext = (r, sgn) => {
        const full = Math.min(r.w * 0.5, 60) + 12;
        let d = full * 0.25; for (const f of [1, 0.6, 0.35]) if (stillAt(r.x + r.tx * full * f * sgn, r.z + r.tz * full * f * sgn) > -9999) { d = full * f; break; }
        return { ...r, x: r.x + r.tx * d * sgn, z: r.z + r.tz * d * sgn, sunk: (s => (s > -9999 ? s : r.sunk))(stillAt(r.x + r.tx * d * sgn, r.z + r.tz * d * sgn)) };
      };
      const first = R[0], last = R[R.length - 1];
      if (first.sunk !== null || stillAt(first.x - first.tx * 20, first.z - first.tz * 20) > -9999) { const e = ext(first, -1); e.sunk ??= first.y; R.unshift(e); }
      if (last.sunk !== null || rv.end === 'sea' || rv.end === 'lake' || stillAt(last.x + last.tx * 20, last.z + last.tz * 20) > -9999) { const e = ext(last, 1); e.sunk ??= last.y; R.push(e); }
      // a tributary runs on a little way into the river it joins, just under its surface (the parent draws on top: no
      // gap, no flicker where two surfaces meet)
      else if (rv.end === 'join' && ri === runs.length - 1) { last.y -= 0.1; const e = ext(last, 1); e.y = last.y - 0.25; e.join = true; R.push(e); }
      // the colours: a river reaching still water takes on that water's colours over its last stretch (no seam where a
      // light river meets a deep blue sea)
      for (const r of R) r.mix = 0;
      if (stillLook) for (const [end, dir] of [[R.length - 1, -1], [0, 1]]) {
        const e = R[end]; if (e.sunk === null) continue;
        const SL = stillLook(e.x, e.z); if (!SL) continue;
        const span = Math.max(150, e.w * 2.5);
        let dist = 0;
        for (let k = end; k >= 0 && k < R.length; k += dir) {
          if (k !== end) dist += Math.hypot(R[k].x - R[k - dir].x, R[k].z - R[k - dir].z);
          if (dist > span) break;
          const m = 1 - dist / span; if (m > R[k].mix) { R[k].mix = m; R[k].mixLook = SL; }
        }
      }
      // white water by the falls: just below a fall's foot the river churns
      for (const r of R) {
        let white = Math.max(0, Math.min(1, (r.slope - 0.03) / 0.09));
        for (const f of falls) { const d = Math.hypot(r.x - f.x, r.z - f.z); if (d < 60 + f.w * 2 && Math.abs(r.y - f.bottom) < 6) white = Math.max(white, 0.9 * (1 - d / (60 + f.w * 2))); }
        r.white = white;
      }
      for (let o = 0; o < R.length - 1; o += rowsPerPiece) {
        const part = R.slice(o, Math.min(R.length, o + rowsPerPiece + 1));
        if (part.length < 2) continue;
        const nv = part.length * ACROSS.length;
        const position = new Float32Array(nv * 3), rib = new Float32Array(nv * 4), shallow = new Float32Array(nv * 3), deep = new Float32Array(nv * 3), info = new Float32Array(nv * 4);
        part.forEach((r, k) => {
          const half = (r.v === 1 ? r.w * 0.5 * BRAID_WATER : r.w * 0.5) + 1;       // where the walker stops wading (surface.js)
          // under still water: 0.4 m down — R5: a river already at that level (a harbour basin at sea level) only just
          // under it (no dip showing where the sea's edge crosses the channel)
          const y = r.sunk !== null ? Math.min(r.y, r.sunk) - (r.y - r.sunk < 0.05 ? 0.03 : 0.4) : r.y;
          const spd = (L.flow ?? 0.6) * (1 + Math.min(3, r.slope * 25)) * (1 - 0.85 * r.mix);       // (R5: calming as it turns sea)
          ACROSS.forEach((f, c) => {
            const v = k * ACROSS.length + c, px = -r.tz, pz = r.tx;
            position[v * 3] = r.x + px * f * half; position[v * 3 + 1] = y; position[v * 3 + 2] = r.z + pz * f * half;
            const af = Math.abs(f);
            rib[v * 4] = af <= 1 ? Math.max(0.05, r.d) * (1 - (r.w > 30 ? af ** 4 : af * af)) + 0.02 : -(af - 1) * half;   // depth across the channel
            // under still water the ribbon is not drawn (the lake / sea draws it) — only its first sunk row, so the
            // join is overlapped, never a gap
            if (r.sunk !== null && (k === 0 || part[k - 1].sunk !== null) && (k === part.length - 1 || part[k + 1].sunk !== null)) rib[v * 4] = -1;
            rib[v * 4 + 1] = r.tx * spd * (1 - 0.5 * af * af); rib[v * 4 + 2] = r.tz * spd * (1 - 0.5 * af * af);
            rib[v * 4 + 3] = r.white;
            const m = r.mix, S2 = r.mixLook;
            for (let q = 0; q < 3; q++) { shallow[v * 3 + q] = m ? L.lin.shallow[q] * (1 - m) + S2.shallow[q] * m : L.lin.shallow[q]; deep[v * 3 + q] = m ? L.lin.deep[q] * (1 - m) + S2.deep[q] * m : L.lin.deep[q]; }
            const inf = [Math.max(0.2, L.clarity ?? 1.5), L.murk ?? 0.3, L.foam ?? 0.3, L.shoreFoam ?? 0.3];
            for (let q = 0; q < 4; q++) info[v * 4 + q] = m ? inf[q] * (1 - m) + S2.info[q] * m : inf[q];
            if (r.sunk !== null) info[v * 4 + 3] = 0;
          });
        });
        const idx = [];
        for (let k = 0; k < part.length - 1; k++) for (let c = 0; c < ACROSS.length - 1; c++) {
          const a = k * ACROSS.length + c, b = a + 1, d = a + ACROSS.length, e = d + 1;
          idx.push(a, b, d, b, e, d);           // facing up
        }
        pieces.push({ river: rv.id, rows: part, position, rib, shallow, deep, info, index: new Uint32Array(idx) });
      }
    }
  }
  return { pieces };
}

/** A fall's river path: the river point at its head (its surface at the fall's top), then on down until the bottom. */
function fallPath(realm, f) {
  let best = null;
  for (const rv of realm.water.rivers) {
    if (!rv.wet) continue;
    for (let i = 0; i < rv.pts.length; i++) { const p = rv.pts[i], d = Math.hypot(p.x - f.x, p.z - f.z) + Math.abs(p.y - f.top) * 4; if (d < 400 && (!best || d < best.d)) best = { d, rv, i }; }
  }
  if (!best) return [{ x: f.x - f.dir[0] * 2, z: f.z - f.dir[1] * 2, y: f.top, s: 0 }, { x: f.x + f.dir[0] * 2, z: f.z + f.dir[1] * 2, y: f.bottom, s: 4 }];
  // the whole reach (a river is cut into runs of one style each; the cascade may run on into the next)
  const reach = realm.water.rivers.filter(r => r.reach === best.rv.reach && r.i0 >= best.rv.i0).sort((x, y) => x.i0 - y.i0).flatMap(r => r.pts);
  const P = reach.length ? reach : best.rv.pts, i0 = P.indexOf(best.rv.pts[best.i]), out = [{ x: P[i0].x, z: P[i0].z, y: f.top, s: 0, d: P[i0].d ?? 1 }];
  let bot = null;
  for (let k = i0 + 1; k < P.length; k++) {
    const A = out.at(-1), p = P[k];
    out.push({ x: p.x, z: p.z, y: Math.max(f.bottom, Math.min(A.y, p.y)), s: A.s + Math.hypot(p.x - A.x, p.z - A.z) });
    if (p.y <= f.bottom + 0.3 && (bot ??= out.at(-1).s) && out.at(-1).s > bot + 200) break;     // (on 200 m past the foot: a sheet thrown out follows the river below)
  }
  if (out.length < 2) out.push({ x: out[0].x + f.dir[0] * 4, z: out[0].z + f.dir[1] * 4, y: f.bottom, s: 4 });
  return out;
}

/** The waterfalls' parts as plain arrays (no three.js; tests run it): for every recorded fall a sheet from the lip that
 *  arcs out by its flow and keeps clear of the cliff, as wide as the river; the pool and the mist by flow × drop. */
export function buildFalls(realm, { groundAt = (x, z) => realm.heightAt(x, z, 4) } = {}) {
  const out = [];
  for (const f of realm.water.falls || []) {
    const h = Math.max(1, f.h ?? f.top - f.bottom), w = Math.max(3, f.w), q = Math.max(0.1, f.q ?? 1);
    const [dx, dz] = f.dir;
    const strength = Math.min(1, Math.sqrt(q) / 6 + w / 60);
    const v0 = fallV0(w, q);          // how fast the water leaves the lip (m/s; the plunge pool is carved where it lands)
    // the cascade's own path (a fall is the head of a chain of steps over up to ~300 m): from the head point down the
    // river until it reaches the bottom level; past its ends straight on
    const path = fallPath(realm, f);
    const L = path.at(-1).s;
    const pointAt = d => {
      if (d <= 0) return { x: path[0].x + dx * d, z: path[0].z + dz * d, tx: dx, tz: dz };
      for (let k = 1; k < path.length; k++) if (path[k].s >= d) { const A = path[k - 1], B = path[k], l = B.s - A.s || 1, t = (d - A.s) / l; return { x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t, tx: (B.x - A.x) / l, tz: (B.z - A.z) / l }; }
      const E = path.at(-1), P2 = path.at(-2) || { x: E.x - dx, z: E.z - dz, s: E.s - 1 }, l = Math.hypot(E.x - P2.x, E.z - P2.z) || 1, tx = (E.x - P2.x) / l, tz = (E.z - P2.z) / l;
      return { x: E.x + tx * (d - L), z: E.z + tz * (d - L), tx, tz };
    };
    // R7 (owner reports 307 / 308): the sheet leaves the river at its LIP — the last spot along the path where the ground
    // is still the river's bed (the ribbon above runs on to the same spot, js buildRibbons) — and falls from there on its
    // throw (v0 · t), clear of the cliff below the lip. It used to slide down the river's path over the whole cut
    // segment (a slanted chute: the "horizontal waterfall") and to be pushed off the lip until the ground was 1.5 m under
    // it (a gap of dry bed between the river and the sheet).
    const bed = f.top - (path[0].d ?? 1) - 0.4;
    let lipD = 0; for (let s = 0.5; s <= 40; s += 0.5) { const P = pointAt(s); if (groundAt(P.x, P.z) < bed) break; lipD = s; }
    const ROWS = Math.max(8, Math.min(48, Math.round(h / 5))), COLS = Math.max(3, Math.min(16, Math.round(w / 3)));
    const pos = [], fall = [], nrm = [], idx = [];
    let push = 0;
    const rows = [];
    for (let r = 0; r <= ROWS; r++) {
      const t = r / ROWS, m = h * t, y = f.top - m;
      let d = (r === 0 ? Math.max(0, lipD - 0.5) : lipD + v0 * Math.sqrt(2 * m / 9.81)) + push, P = pointAt(d);
      // clear of the cliff by 1.5 m at every row below the lip (and never back toward it)
      for (let k = 0; r > 0 && k < 200 && groundAt(P.x, P.z) > y - 1.5; k++) { d += 1.5; push += 1.5; P = pointAt(d); }
      rows.push({ y, d, t, m, P });
    }
    rows.forEach((r, ri) => {
      const ww = w * (1 + 0.35 * r.t) * 0.5, { x, z, tx, tz } = r.P, px = -tz, pz = tx;
      const prev = rows[Math.max(0, ri - 1)], next = rows[Math.min(rows.length - 1, ri + 1)];
      const ty = next.y - prev.y, to = next.d - prev.d, tl = Math.hypot(ty, to) || 1;
      // the sheet's normal: out from the cliff, tilted by its path
      const nx = tx * (-ty / tl), ny = to / tl, nz = tz * (-ty / tl);
      for (let c = 0; c <= COLS; c++) {
        const s = c / COLS - 0.5, bow = Math.cos(s * Math.PI) * Math.min(2, w * 0.04) * r.t;      // a slight bow out in the middle
        pos.push(x + tx * bow + px * s * 2 * ww, r.y, z + tz * bow + pz * s * 2 * ww);
        nrm.push(nx, ny, nz);
        fall.push(c / COLS, r.m, r.t, strength);
      }
      if (ri) for (let c = 0; c < COLS; c++) { const a = (ri - 1) * (COLS + 1) + c, b = a + 1, d = a + COLS + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
    });
    const foot = rows[rows.length - 1], fx = foot.P.x, fz = foot.P.z;
    // (C1: the foam stays on the carved plunge pool's water, a little past its edge at most)
    const pool = Math.max(6, Math.min(90, w * 0.9 + Math.sqrt(h * q) * 1.6, f.pool ? f.pool.r * 1.25 : 90));
    const mist = Math.max(2, Math.min(24, Math.round(Math.sqrt(h * q) / 2.5)));
    out.push({ fall: f, h, w, q, strength, sheet: { position: new Float32Array(pos), normal: new Float32Array(nrm), fall: new Float32Array(fall), index: new Uint32Array(idx) },
      foot: [fx, f.bottom, fz], pool, mist, mistSize: Math.max(5, Math.min(70, pool * 0.75 + h * 0.08)) });
  }
  return out;
}

export function createWater({ THREE, scene, realm, quality = 'medium', look }) {
  const t0 = performance.now();
  const low = quality === 'low';
  const group = new THREE.Group(); group.name = 'water'; scene.add(group);
  const U = look.uniforms;
  const shared = {
    tWsN: { value: rippleNormals() }, uWsTime: { value: 0 }, uWsVar: { value: rippleVariance() },
    uCamPos: U.uCamPos, uMorphR: U.uMorphR,
    uSunDir: U.uSunDir, uSunCol: U.uSunCol, uSkyCol: U.uSkyCol, uGroundCol: U.uGroundCol, uHazeCol: U.uHazeCol, uHazeSun: U.uHazeSun,
    uHazeDensity: U.uHazeDensity, uHazeFall: U.uHazeFall, uZenith: U.uZenith, uHorizon: U.uHorizon,
    // W5: the sky's dusk, cover, night and flash, the moon, the valley fog; the rain (rings on the water)
    uSkyFx: U.uSkyFx, uMoonDir: U.uMoonDir, uMoonCol: U.uMoonCol, uSunClear: U.uSunClear, uFog: U.uFog, uWsRain: { value: 0 },
    // (Far Wilds C4) how bright the water's own body is (its shallow / deep colours), 1 = the style's: a game with a strong
    // sun (lit body = colour × (sky + sun)) washed its lakes out to a flat pale turquoise; it can bring the body down and
    // keep the sky in it, the sun's glitter and the foam as they are
    uWsBody: { value: 1 },
    uWsShore: { value: new THREE.Vector4(0, 0.3, 0, 0) },        // C5 (Far Wilds): setShore — all 0 = the style's own look
    // S7: the sun's shadow maps (js/shadows.js fills them when shadows are on: Medium / High)
    uShadowNear: U.uShadowNear, uShadowFar: U.uShadowFar, uShadowMatN: U.uShadowMatN, uShadowMatF: U.uShadowMatF, uShadowInfo: U.uShadowInfo,
  };
  const defines = { ...(low ? { WS_LOW: 1, WS_RAIN: 1 } : { WS_RAIN: 1 }), WS_SHORE: 1, ...(look.shadows ? { SUN_SHADOWS: 1 } : {}) };
  // still water: a style table (js/waterlook.js order)
  const styles = STILL_STYLES.map(id => waterStyle(id));
  const material = new THREE.ShaderMaterial({
    name: 'realm still water', vertexShader: STILL_VS, fragmentShader: FS, defines: { ...defines },
    uniforms: { ...shared,
      uWsShallow: { value: styles.map(s => lin(THREE, s.shallow)) }, uWsDeep: { value: styles.map(s => lin(THREE, s.deep)) },
      uWsInfo: { value: styles.map(s => new THREE.Vector4(Math.max(0.3, s.clarity), s.murk, s.foam, s.shoreFoam)) } },
    transparent: true, depthWrite: true,
  });
  // rivers
  const rmat = new THREE.ShaderMaterial({ name: 'realm river', vertexShader: RIBBON_VS, fragmentShader: FS, defines: { ...defines, RIBBON: 1 }, uniforms: { ...shared }, transparent: true, depthWrite: true });
  const looks = new Map();
  const lookOf = rv => {
    const big = rv.pts.some(p => p.w >= 30) && rv.valley !== 'braided';
    const key = rv.style + (big ? ':big' : '');
    if (!looks.has(key)) { const L = big ? bigRiverLook(rv.style) : waterStyle(rv.style); const c1 = lin(THREE, L.shallow), c2 = lin(THREE, L.deep); looks.set(key, { ...L, lin: { shallow: [c1.r, c1.g, c1.b], deep: [c2.r, c2.g, c2.b] } }); }
    return looks.get(key);
  };
  const so = realm.newSurfaceOut();
  const W = realm.world;
  const stillAt = (x, z) => {
    // quick out: no sea / lake cell within two cells
    const i = Math.floor(x / W.cell), j = Math.floor(z / W.cell);
    if (i >= 0 && j >= 0 && i < W.N && j < W.N) {
      let any = false;
      for (let b = -2; b <= 2 && !any; b++) for (let a = -2; a <= 2; a++) { const ii = Math.min(W.N - 1, Math.max(0, i + a)), jj = Math.min(W.N - 1, Math.max(0, j + b)), k = jj * W.N + ii; if (W.sea[k] || W.lake[k] >= 0) { any = true; break; } }
      if (!any && !realm.water.oases.length) return -1e4;
    }
    const h = realm.heightAt(x, z, 4); realm.surfaceAt(x, z, h, 0, so); return so.still > h ? so.still : -1e4;      // only where it really covers the ground
  };
  const stillLooks = styles.map(st => { const a = lin(THREE, st.shallow), b = lin(THREE, st.deep); return { shallow: [a.r, a.g, a.b], deep: [b.r, b.g, b.b], info: [Math.max(0.3, st.clarity), st.murk, st.foam, st.shoreFoam] }; });
  const stillLook = (x, z) => (stillAt(x, z) > -9999 ? stillLooks[so.stillStyle] : null);
  const { pieces } = buildRibbons(realm, { lookOf, stillAt, stillLook });
  let ribbonVerts = 0;
  // #319: the river pieces (~1000 on a 64 km realm, 140-180 in view on foot — each its own draw) merged by 2 km cell:
  // one mesh per cell (same material, world-space points, so the pieces simply follow one another in one buffer)
  const CELL = 2048, cells = new Map();
  for (const P of pieces) {
    const n = P.position.length / 3, st = Math.max(1, n >> 3);
    let x = 0, z = 0, c = 0;
    for (let i = 0; i < n; i += st, c++) { x += P.position[i * 3]; z += P.position[i * 3 + 2]; }
    const k = Math.floor(x / c / CELL) + ':' + Math.floor(z / c / CELL);
    (cells.get(k) || cells.set(k, []).get(k)).push(P);
  }
  for (const [key, list] of cells) {
    const nv = list.reduce((t, P) => t + P.position.length / 3, 0), ni = list.reduce((t, P) => t + P.index.length, 0);
    const pos = new Float32Array(nv * 3), rib = new Float32Array(nv * 4), sh = new Float32Array(nv * 3), dp = new Float32Array(nv * 3), inf = new Float32Array(nv * 4);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, o = 0;
    for (const P of list) {
      const c = P.position.length / 3;
      pos.set(P.position, v * 3); rib.set(P.rib, v * 4); sh.set(P.shallow, v * 3); dp.set(P.deep, v * 3); inf.set(P.info, v * 4);
      for (let i = 0; i < P.index.length; i++) idx[o + i] = P.index[i] + v;
      v += c; o += P.index.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRib', new THREE.BufferAttribute(rib, 4));
    g.setAttribute('aShallow', new THREE.BufferAttribute(sh, 3)); g.setAttribute('aDeep', new THREE.BufferAttribute(dp, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(inf, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingBox(); g.boundingBox.min.y -= 2; g.boundingBox.max.y += 2; g.computeBoundingSphere();
    const m = new THREE.Mesh(g, rmat); m.name = 'river ' + key; m.renderOrder = 3; group.add(m);      // R5: after the still water (2), so a river's stretch sunk under the sea fails the depth test instead of showing through it
    m.userData.pieces = list.length;
    ribbonVerts += nv;
  }
  // waterfalls
  const fallMat = new THREE.ShaderMaterial({ name: 'realm waterfall', vertexShader: FALL_VS, fragmentShader: FALL_FS, uniforms: { ...shared }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const sprayMat = new THREE.ShaderMaterial({ name: 'realm spray', vertexShader: SPRAY_VS, fragmentShader: SPRAY_FS, uniforms: { ...shared }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const fl = buildFalls(realm);
  const quad = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
  for (const F of fl) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(F.sheet.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(F.sheet.normal, 3));
    g.setAttribute('aFall', new THREE.BufferAttribute(F.sheet.fall, 4)); g.setIndex(new THREE.BufferAttribute(F.sheet.index, 1));
    g.computeBoundingSphere();
    const sheet = new THREE.Mesh(g, fallMat); sheet.name = 'waterfall'; sheet.renderOrder = 4; group.add(sheet);
    // the pool + mist cards: one geometry per fall (pool first, mist after), centred on the foot
    const n = 1 + (low ? Math.ceil(F.mist / 2) : F.mist), P = [], UV = [], S = [], I = [];
    for (let c = 0; c < n; c++) {
      const kind = c === 0 ? 0 : 1, seed = ((c * 0.6180339) % 1 + (F.foot[0] * 0.001) % 1) % 1;
      for (const [x, y, u, v] of quad) { P.push(x, y, 0); UV.push(u, v); S.push(kind, seed, kind ? F.mistSize : F.pool, kind ? Math.min(1, 0.35 + F.strength) : 0.75 + 0.25 * F.strength); }
      const b = c * 4; I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    sg.setAttribute('aSpray', new THREE.Float32BufferAttribute(S, 4)); sg.setIndex(I);
    sg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), F.pool + F.mistSize * 3);
    const spray = new THREE.Mesh(sg, sprayMat); spray.name = 'waterfall spray'; spray.renderOrder = 5;
    spray.position.set(F.foot[0], F.foot[1] + 0.25, F.foot[2]); group.add(spray);
  }
  // a stand-in carrying the still water's shader from the start (built behind the loading screen even when no water
  // is in view: js/warm.js) — it draws nothing (no water level anywhere)
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -500, 0, 1, -500, 0, 0, -500, 1], 3));
    g.setAttribute('aMorph', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
    g.setAttribute('aWater', new THREE.Float32BufferAttribute([-1e4, -1e4, -1e4, -1e4, -1e4, -1e4], 2));
    g.setAttribute('aWLook', new THREE.Float32BufferAttribute(new Array(12).fill(0), 4));
    const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.name = 'still water (warm)'; group.add(m);
  }
  const buildMs = Math.round(performance.now() - t0);
  note('water built ' + buildMs + ' ms (' + pieces.length + ' river pieces, ' + fl.length + ' falls)');
  return {
    material, riverMaterial: rmat, group, falls: fl,
    // (kept for the tools that read the old near-water window: nothing builds in steps any more)
    radius: 0, building: false, lastBuild: { steps: 0, worst: 0, total: buildMs, frames: 0 },
    update(camera, t) { shared.uWsTime.value = t; },
    /** W5: how hard it rains here (0..1): rings on the water near the camera. */
    setRain(v) { shared.uWsRain.value = v; },
    /** (Far Wilds C4) the water body's brightness (0.3..1.5, 1 = the style's colours); the sky, glitter and foam stay. */
    /** (Far Wilds C5) the shore: { line 0..1 (a steady foam line at the waterline), width m, floor 0..1 (the shallows'
     *  least opacity: less of a light bed showing through), depth 0..1 (the deep colour sooner) } — all 0 = as before */
    setShore({ line = 0, width = 0.3, floor = 0, depth = 0 } = {}) { shared.uWsShore.value.set(Math.max(0, Math.min(1, line)), Math.max(0.02, width), Math.max(0, Math.min(0.95, floor)), Math.max(0, Math.min(2, depth))); },
    setBody(k) { shared.uWsBody.value = Math.max(0.3, Math.min(1.5, Number(k) || 1)); },
    stats() { return { ribbons: pieces.length, ribbonVerts, falls: fl.length, buildMs, build: this.lastBuild }; },
  };
}
