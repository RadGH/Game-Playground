// Deepmark — a monster drawn in other colours on an existing body (round D11). The owner's D10 note: Morrowmaw the
// Duskwater Wyrm wore the Cinder Wyrm's orange — a sea wyrm should be sea-green. A monster row (data/bosses.json
// `monsters`, Oathwild's rows or Deepmark's variants laid over them in memory) may carry
//   "recolour": { "hue": "#1f8f86", "mix": 0.9, "sat": 1, "val": 1 }
// and every body drawn for it gets its colours turned to that hue: each pixel of its painted texture keeps its own
// lightness and (scaled) saturation, only the hue moves, so the scales, eyes and shading stay readable — a multiply tint
// (Oathwild's art.json `tint`) only darkens an orange body towards brown. Drawing only; the rules are unchanged.
//
//   recolourOf(rules, defId)      → the row's recolour spec or null
//   recolourBody(group, spec)     → materials cloned for this body and patched (safe to call again: done once a material)
import * as THREE from 'three';

const done = new WeakSet();

/** The recolour spec of a monster row (by its id), or null. */
export function recolourOf(rules, defId) {
  if (!defId) return null;
  const row = rules?.data?.monsters?.monsters?.[defId];
  return row?.recolour || null;
}

const GLSL = `
vec3 dmRgb2Hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y), e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}
vec3 dmHsv2Rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}
uniform float dmRcHue; uniform float dmRcMix; uniform float dmRcSat; uniform float dmRcVal; uniform float dmRcFloor;`;

/** One material turned to the spec's hue (a fresh copy: never the body catalogue's shared material). */
function patch(m, spec) {
  const c = new THREE.Color(spec.hue || '#1f8f86'), hsl = {};
  c.getHSL(hsl);
  const U = {
    dmRcHue: { value: hsl.h }, dmRcMix: { value: spec.mix ?? 0.9 }, dmRcSat: { value: spec.sat ?? 1 },
    dmRcVal: { value: spec.val ?? 1 }, dmRcFloor: { value: spec.satFloor ?? Math.min(0.55, hsl.s * 0.6) },
  };
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  { vec3 dmC = diffuseColor.rgb; vec3 dmH = dmRgb2Hsv(dmC);
    // the hue moves to the row's; a near-grey part takes a little of it (dmRcFloor) so the whole body reads as one colour
    dmH.x = dmRcHue; dmH.y = clamp(max(dmH.y * dmRcSat, dmRcFloor * smoothstep(0.08, 0.3, dmH.z)), 0.0, 1.0); dmH.z *= dmRcVal;
    diffuseColor.rgb = mix(dmC, dmHsv2Rgb(dmH), dmRcMix); }`);
  };
  m.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|dmRecol`;
  m.userData.dmRecol = U;
  m.needsUpdate = true;
  done.add(m);
  return m;
}

/** Turn a body's colours (its own copies of the materials). → how many materials were patched. */
export function recolourBody(group, spec) {
  if (!group || !spec) return 0;
  let n = 0;
  group.traverse(o => {
    if (!o.isMesh || !o.material || o.userData.dmOutline) return;
    const list = [].concat(o.material);
    if (list.every(m => done.has(m))) return;
    const fresh = list.map(m => (done.has(m) || m.isShaderMaterial || !m.color) ? m : patch(m.clone(), spec));
    o.material = Array.isArray(o.material) ? fresh : fresh[0];
    n += fresh.length;
  });
  return n;
}
