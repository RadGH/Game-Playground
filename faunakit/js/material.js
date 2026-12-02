// Fauna Kit — the one material every animal is drawn with (three.js): a MeshStandardMaterial whose vertex stage moves the
// wings, head, tail, legs, ears and body (see geo.js PART) and whose colour is the animal's three colour slots blended
// by the paint weights × the baked painted light × the painted picture. With `instanced` the slots and motion come per
// copy (hundreds of birds = one draw); without, from uniforms (one animal, e.g. a skinned camel).
import * as THREE from 'three';
import { paintTexture } from './paint.js';

const HEAD = /* glsl */`
// (attributes are packed: WebGL allows 16 per vertex) aMisc = (glow, painted light, fixed colour as r·65536 + g·256 + b);
// iCol = the three colour slots packed the same way (sRGB bytes)
attribute vec4 aPaint; attribute vec4 aAnim; attribute vec3 aPivot; attribute vec3 aFold; attribute vec3 aMisc;
vec3 fkUnpack(float v) { v = floor(v + 0.25); float r = floor(v / 65536.0); float g = floor((v - r * 65536.0) / 256.0); float b = v - r * 65536.0 - g * 256.0; return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
#ifdef FK_INST
attribute vec3 iCol; attribute vec4 iAnim; attribute vec4 iAnim2; attribute vec4 iAnim3;
#define FK_A iAnim
#define FK_B iAnim2
#define FK_C iAnim3
#define FK_CA fkUnpack(iCol.x)
#define FK_CB fkUnpack(iCol.y)
#define FK_CC fkUnpack(iCol.z)
#else
uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uColC; uniform vec4 uAnim; uniform vec4 uAnim2; uniform vec4 uAnim3;
#define FK_A uAnim
#define FK_B uAnim2
#define FK_C uAnim3
#define FK_CA uColA
#define FK_CB uColB
#define FK_CC uColC
#endif
uniform vec3 uWing; uniform vec4 uWing2; uniform vec3 uWiggle; uniform vec3 uLeg;
varying vec3 vFkCol; varying vec3 vFkGlow;
vec3 fkRot(vec3 v, vec3 axis, float a) { float c = cos(a), s = sin(a); return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c); }
void fkDeform(inout vec3 p, inout vec3 n) {
  float part = aAnim.x, s = aAnim.y, side = aAnim.z, k = aAnim.w;
  vec4 A = FK_A; vec4 B = FK_B; vec4 C = FK_C;   // C (birds): flex clock, turn (bank, rad), tail fan, —
  if (part < 0.5) {
    if (uWiggle.x > 0.0) {
      float env = smoothstep(0.0, 0.45, s) * (0.35 + 0.65 * s);
      float w = sin(A.x - s * uWiggle.y * 6.2832) * uWiggle.x * A.y * env;
      if (uWiggle.z < 0.5) p.x += w; else p.y += w;
      float d = cos(A.x - s * uWiggle.y * 6.2832) * uWiggle.x * A.y * env * uWiggle.y * 6.2832;
      if (uWiggle.z < 0.5) n = normalize(n - vec3(0.0, 0.0, 1.0) * d * n.x);
    }
  } else if (part < 1.5 && uWing2.w > 0.5) {     // bird wing (uWing2 = arm share, glide tip curl, finger spread, on)
    float open = 1.0 - A.z, flapK = smoothstep(0.08, 0.3, A.y);
    float ph = A.x - s * uWing.x;                // the tip lags the arm
    float phw = ph + 0.3 * sin(ph);              // a longer, stronger downstroke and a quicker upstroke
    float arm = uWing2.x;
    if (s > arm + 0.001) {                       // the hand: folds back at the wrist on the upstroke, curls and spreads in a glide
      float hs = clamp((s - arm) / (1.0 - arm), 0.0, 1.0);
      vec3 wrist = vec3(aPivot.x + (p.x - aPivot.x) * arm / s, aPivot.y, aPivot.z);
      float rise = max(0.0, cos(phw)) * flapK;
      float fu = aAnim.w > 0.5 ? aAnim.w - 1.5 : 0.0;
      float sweep = rise * 0.85 + (1.0 - flapK) * 0.05 * sin(C.x * 0.8 + side * 1.7)
        - uWing2.z * (1.0 - flapK) * (0.75 + 0.25 * sin(C.x * 0.6 + side)) * fu;
      float curl = (uWing2.y * (1.0 - flapK) * (0.7 + 0.3 * sin(C.x * 0.5 + side * 2.1)) - rise * 0.35 + 0.12 * flapK * sin(ph - 1.2)) * hs;
      vec3 v = fkRot(p - wrist, vec3(0.0, 1.0, 0.0), side * sweep * open); n = fkRot(n, vec3(0.0, 1.0, 0.0), side * sweep * open);
      v = fkRot(v, vec3(0.0, 0.0, 1.0), side * curl * open); n = fkRot(n, vec3(0.0, 0.0, 1.0), side * curl * open);
      p = wrist + v;
    }
    p = mix(p, aFold, A.z);
    // flap + held dihedral + a slow breathing flex that never stops + the two wings set differently in a turn
    float ang = A.y * sin(phw) * (1.0 + s * uWing.y) + uWing.z
      + (0.05 * sin(C.x * 1.7 + side * 0.9) + 0.03 * sin(C.x * 3.1 + 1.3)) * (1.0 - 0.7 * flapK) + side * C.y * 0.12;
    ang *= open;
    p = aPivot + fkRot(p - aPivot, vec3(0.0, 0.0, 1.0), side * ang); n = fkRot(n, vec3(0.0, 0.0, 1.0), side * ang);
  } else if (part < 1.5) {                       // wing: fold, then flap about the body's long axis at the shoulder
    p = mix(p, aFold, A.z);
    float ang = (A.y * sin(A.x - s * uWing.x) * (1.0 + s * uWing.y) + uWing.z) * (1.0 - A.z);
    vec3 ax = vec3(0.0, 0.0, 1.0);
    p = aPivot + fkRot(p - aPivot, ax, side * ang); n = fkRot(n, ax, side * ang);
  } else if (part < 2.5) {                       // head: pitch (peck, look down), yaw (look round), roll (birds level the head in a bank)
    float w = 1.0 - s;                           // birds: the neck takes less of the turn toward the body (s = stiffness)
    float roll = -C.y * 0.8 * uWing2.w;
    p = aPivot + fkRot(p - aPivot, vec3(1.0, 0.0, 0.0), B.x * w); n = fkRot(n, vec3(1.0, 0.0, 0.0), B.x * w);
    p = aPivot + fkRot(p - aPivot, vec3(0.0, 1.0, 0.0), B.y * w); n = fkRot(n, vec3(0.0, 1.0, 0.0), B.y * w);
    p = aPivot + fkRot(p - aPivot, vec3(0.0, 0.0, 1.0), roll * w); n = fkRot(n, vec3(0.0, 0.0, 1.0), roll * w);
  } else if (part < 3.5) {                       // tail: lifts / dips; birds also fan it (k = place across) and twist it to steer
    float a = B.w * (0.4 + s);
    p = aPivot + fkRot(p - aPivot, vec3(1.0, 0.0, 0.0), a); n = fkRot(n, vec3(1.0, 0.0, 0.0), a);
    if (uWing2.w > 0.5) {
      float f = -C.z * aAnim.w * 1.3, tw = C.y * 0.45;
      p = aPivot + fkRot(p - aPivot, vec3(0.0, 1.0, 0.0), f); n = fkRot(n, vec3(0.0, 1.0, 0.0), f);
      p = aPivot + fkRot(p - aPivot, vec3(0.0, 0.0, 1.0), tw); n = fkRot(n, vec3(0.0, 0.0, 1.0), tw);
    }
  } else if (part < 4.5) {                       // leg: swings with the gait; birds tuck them in flight
    float a = A.w * uLeg.y * sin(A.x * uLeg.z + k * 6.2832) + (1.0 - A.z) * step(0.5, uWing.y + uWing.x) * -1.1;
    vec3 ax = uLeg.x < 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, side);
    p = aPivot + fkRot(p - aPivot, ax, a); n = fkRot(n, ax, a);
  } else if (part < 5.5) {                       // ear: flicks with a hop
    float a = -A.w * 0.5 * sin(A.x * 2.0) - 0.08 * sin(A.x * 0.37 + side);
    p = aPivot + fkRot(p - aPivot, vec3(1.0, 0.0, 0.0), a); n = fkRot(n, vec3(1.0, 0.0, 0.0), a);
  } else if (part < 6.5) {                       // throat: puffs
    p = aPivot + (p - aPivot) * (1.0 + B.w * 0.9 * s);
  } else if (part < 7.5) {                       // claw: opens and closes
    float a = side * 0.35 * sin(A.x * 0.5 + side) * (0.3 + A.w);
    p = aPivot + fkRot(p - aPivot, vec3(0.0, 1.0, 0.0), a); n = fkRot(n, vec3(0.0, 1.0, 0.0), a);
  } else if (part < 8.5) {                       // feeler / antenna: sways
    float a = 0.18 * sin(A.x * 1.3 + k * 3.0);
    p = aPivot + fkRot(p - aPivot, vec3(1.0, 0.0, 0.0), a);
  }
}
`;

/**
 * opts: instanced (bool), skinned (bool), kind (picture: fur | feather | scale | membrane | shell | skin), repeat,
 *       wing [lag, tipBoost, dihedral], wing2 [arm share, tip curl, finger spread, 1 = bird wing] (birds), wiggle [amp, waves, vertical 0/1], leg [axis 0 X / 1 Z, swing, speed],
 *       glow (multiplier), side ('front' | 'double'), seed
 */
export function faunaMaterial(opts = {}) {
  const { instanced = true, kind = 'fur', repeat = 1, wing = [0, 0, 0], wing2 = [0, 0, 0, 0], wiggle = [0, 0, 0], leg = [0, 0.5, 1], seed = 7, roughness = 0.88, double = false } = opts;
  const map = typeof document !== 'undefined' ? paintTexture(kind, { seed }) : null;
  if (map && repeat !== 1) { /* per-material repeat needs its own texture copy */ }
  const mat = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(1.18, 1.18, 1.18), roughness, metalness: 0, side: double ? THREE.DoubleSide : THREE.FrontSide });
  if (map) { map.colorSpace = THREE.NoColorSpace; }
  const uniforms = {
    uWing: { value: new THREE.Vector3(...wing) }, uWing2: { value: new THREE.Vector4(...wing2) }, uWiggle: { value: new THREE.Vector3(...wiggle) }, uLeg: { value: new THREE.Vector3(...leg) },
    uColA: { value: new THREE.Color(0.6, 0.5, 0.4) }, uColB: { value: new THREE.Color(0.8, 0.7, 0.6) }, uColC: { value: new THREE.Color(0.3, 0.2, 0.15) },
    uAnim: { value: new THREE.Vector4(0, 0, 0, 0) }, uAnim2: { value: new THREE.Vector4(0, 0, 0, 0) }, uAnim3: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlow: { value: opts.glow ?? 1 },
  };
  mat.userData.fk = uniforms;
  const patch = (shader, depth) => {
    Object.assign(shader.uniforms, uniforms);
    shader.defines = shader.defines || {};
    if (instanced) shader.defines.FK_INST = '';
    shader.vertexShader = HEAD + shader.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ vec3 fkP0 = position; fkDeform(fkP0, objectNormal); }')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 fkN0 = vec3(0.0, 1.0, 0.0); fkDeform(transformed, fkN0); }\n'
        + (depth ? '' : 'vec3 fkCC = FK_CC; vFkCol = (aPaint.x * FK_CA + aPaint.y * FK_CB + aPaint.z * fkCC + aPaint.w * fkUnpack(aMisc.z)) * aMisc.y;\n'
          + 'vFkGlow = fkCC * aMisc.x * FK_B.z * 2.2;\n'));
    if (!depth) {
      shader.fragmentShader = 'varying vec3 vFkCol; varying vec3 vFkGlow;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vFkCol;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vFkGlow;');
    }
  };
  mat.onBeforeCompile = s => patch(s, false);
  mat.customProgramCacheKey = () => 'fauna' + (instanced ? 'I' : 'U');
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = s => patch(s, true);
  depth.customProgramCacheKey = () => 'faunaD' + (instanced ? 'I' : 'U');
  mat.userData.depth = depth;
  // FK_INST is in the materials' own defines from the start: patch() used to add it to MeshStandardMaterial's defines
  // object DURING the first compile, which changed the program's cache key, so every animal material was compiled twice
  // (the second time on screen, mid-game — Oathwild lag reports #197/#206/#207)
  if (instanced) { mat.defines = { ...(mat.defines || {}), FK_INST: '' }; depth.defines = { ...(depth.defines || {}), FK_INST: '' }; }
  return mat;
}

/** Plain arrays (geo.js) → a BufferGeometry with every attribute the material reads. */
export function geometryFrom(a) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
  g.setAttribute('aPaint', new THREE.BufferAttribute(a.paint, 4));
  g.setAttribute('aAnim', new THREE.BufferAttribute(a.anim, 4));
  g.setAttribute('aPivot', new THREE.BufferAttribute(a.pivot, 3));
  g.setAttribute('aFold', new THREE.BufferAttribute(a.fold, 3));
  const misc = new Float32Array(a.vertices * 3);
  for (let i = 0; i < a.vertices; i++) { misc[i * 3] = a.glow[i]; misc[i * 3 + 1] = a.shade[i]; misc[i * 3 + 2] = packRGB(a.col[i * 3], a.col[i * 3 + 1], a.col[i * 3 + 2]); }
  g.setAttribute('aMisc', new THREE.BufferAttribute(misc, 3));
  if (a.skinIndex) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(a.skinIndex, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(a.skinWeight, 4)); }
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeBoundingSphere();
  return g;
}
/** sRGB 0..1 → one float r·65536 + g·256 + b (bytes), unpacked on the graphics card. */
const byte = v => Math.round(Math.min(1, Math.max(0, v)) * 254);   // 254: the packed white must stay below 2^24 for float precision
export const packRGB = (r, g, b) => byte(r) * 65536 + byte(g) * 256 + byte(b);
const toLinear = arr => { const o = new Float32Array(arr.length); for (let i = 0; i < arr.length; i++) o[i] = srgb(arr[i]); return o; };
export const srgb = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const linColor = rgb => new THREE.Color(srgb(rgb[0]), srgb(rgb[1]), srgb(rgb[2]));

/** A skinned mesh from arrays + a bone list [[name, parentName, [x,y,z] world]] (procedural animals with a skeleton). */
export function skinnedFrom(arrays, boneList, mat) {
  const g = geometryFrom(arrays);
  const bones = [], byName = {};
  for (const [name, parent, at] of boneList) {
    const b = new THREE.Bone(); b.name = name;
    const pAt = parent ? boneList.find(x => x[0] === parent)[2] : [0, 0, 0];
    b.position.set(at[0] - pAt[0], at[1] - pAt[1], at[2] - pAt[2]);
    if (parent) byName[parent].add(b);
    bones.push(b); byName[name] = b;
  }
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.add(bones[0]);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.customDepthMaterial = mat.userData.depth;
  return mesh;
}
