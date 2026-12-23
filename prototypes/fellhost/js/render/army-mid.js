// Fellhost — the MID tier: one InstancedMesh per troop type playing its baked vertex-animation texture (vat-bake.js).
// Per instance: position + facing (instance matrix), the clip (start frame, frame count, start time, loops),
// the side's livery colour (painted on the cape / tabard / shield vertices), burn / char, and a FADE used for the
// dithered hand-over to the near and far tiers (fade 1 = fully drawn; pixels kept where hash < fade; the other tier
// keeps exactly the complementary pixels, so during a hand-over nothing doubles up and nothing has holes).
import * as THREE from 'three';

export const DITHER_GLSL = /* glsl */`
float fhHash(vec2 p) { return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))); }
`;

/** Patch a lit three.js material to play the VAT. Returns the uniforms (uTime is shared by every troop). */
export function vatMaterial(vat, time) {
  const mat = new THREE.MeshLambertMaterial({ map: vat.atlas, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const U = { uPos: { value: vat.pos }, uNrm: { value: vat.nrm }, uTime: time, uFps: { value: vat.clips.idle?.fps || 15 }, uVat: { value: new THREE.Vector2(vat.width, vat.rows) }, uTeamOnly: { value: 0 }, uAlbedoOut: { value: 0 }, uNormalOut: { value: 0 } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float vid; attribute float team; attribute vec4 iAnim; attribute vec4 iTint; attribute float iFade;
uniform highp sampler2D uPos; uniform highp sampler2D uNrm; uniform float uTime; uniform float uFps; uniform vec2 uVat;
varying float vTeam; varying vec4 vTint; varying float vFade;
vec3 vatAt(highp sampler2D t, float frame) {
  int id = int(vid + 0.5); int W = int(uVat.x); int rows = int(uVat.y);
  return texelFetch(t, ivec2(id - (id / W) * W, int(frame + 0.5) * rows + id / W), 0).xyz;
}`)
      .replace('#include <beginnormal_vertex>', `
  float fhT = (uTime - iAnim.z) * uFps;
  float fhN = iAnim.y;
  float fhF = iAnim.w > 0.5 ? mod(fhT, fhN) : clamp(fhT, 0.0, fhN - 1.0);
  float fh0 = floor(fhF);
  float fh1 = iAnim.w > 0.5 ? mod(fh0 + 1.0, fhN) : min(fh0 + 1.0, fhN - 1.0);
  float fhA = fhF - fh0;
  vec3 objectNormal = normalize(mix(vatAt(uNrm, iAnim.x + fh0), vatAt(uNrm, iAnim.x + fh1), fhA));
  #ifdef USE_TANGENT
  vec3 objectTangent = vec3(1.0, 0.0, 0.0);
  #endif`)
      .replace('#include <begin_vertex>', `
  vec3 transformed = mix(vatAt(uPos, iAnim.x + fh0), vatAt(uPos, iAnim.x + fh1), fhA);
  vTeam = team; vTint = iTint; vFade = iFade;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vTeam; varying vec4 vTint; varying float vFade; uniform float uTeamOnly; uniform float uTime; uniform float uAlbedoOut; uniform float uNormalOut;
${DITHER_GLSL}`)
      .replace('void main() {', `void main() {
  if (vFade < 0.999 && fhHash(gl_FragCoord.xy) >= vFade) discard;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  // livery: Tabard paints a faction's colours on capes / tabards / shields in its own shader at draw time, which a
  // bake cannot keep, so the side's colour is laid back on from the cloth's brightness (any base colour can become any side)
  float fhL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb * (0.45 + fhL * 2.1), vTeam * 0.9);
  float fhChar = clamp(vTint.a, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.055, 0.05), fhChar * 0.85);
  if (uTeamOnly > 0.5) diffuseColor.rgb = vec3(vTeam);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (vTint.a > 1.0) {
    float fl = 0.55 + 0.45 * sin(uTime * 23.0 + gl_FragCoord.x * 0.05) * sin(uTime * 17.0 + gl_FragCoord.y * 0.07);
    totalEmissiveRadiance += vec3(1.0, 0.42, 0.08) * (vTint.a - 1.0) * fl * 1.6;
  }`)
      // the far cards' bake (#274): the plain colour (no light) and the facing of each pixel, so the cards are lit by the
      // battle's own sun and sky the way the baked soldiers are
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
  if (uAlbedoOut > 0.5) gl_FragColor.rgb = diffuseColor.rgb;
  if (uNormalOut > 0.5) gl_FragColor.rgb = normalize(normal) * 0.5 + 0.5;`);
  };
  mat.customProgramCacheKey = () => 'fellhost-vat';
  mat.userData.vatUniforms = U;
  return mat;
}

/**
 * One troop type's instanced soldiers. `capacity` = the most that can show at once.
 *   const mid = createMidTier(vat, capacity, timeUniform); scene.add(mid.mesh);
 *   per frame: mid.begin(); mid.add(x, y, z, yaw, clipRow, t0, team (THREE.Color), char, fade); … mid.end();
 */
export function createMidTier(vat, capacity, time) {
  const geo = vat.geometry.clone();
  const iAnim = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iTint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iFade = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iAnim', iAnim); geo.setAttribute('iTint', iTint); geo.setAttribute('iFade', iFade);
  const mat = vatMaterial(vat, time);
  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.count = 0;
  const M = mesh.instanceMatrix.array, A = iAnim.array, T = iTint.array, F = iFade.array;
  let n = 0, lastN = -1;
  return {
    mesh, vat, capacity,
    begin() { n = 0; },
    add(x, y, z, yaw, row, t0, team, char, fade, scale = 1) {
      if (n >= capacity) return false;
      const c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale, o = n * 16;
      // rotation about y by yaw (0 = facing +z), column-major
      M[o] = c; M[o + 1] = 0; M[o + 2] = -s; M[o + 3] = 0;
      M[o + 4] = 0; M[o + 5] = scale; M[o + 6] = 0; M[o + 7] = 0;
      M[o + 8] = s; M[o + 9] = 0; M[o + 10] = c; M[o + 11] = 0;
      M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
      const a = n * 4;
      A[a] = row.start; A[a + 1] = row.frames; A[a + 2] = t0; A[a + 3] = row.loop ? 1 : 0;
      T[a] = team.r; T[a + 1] = team.g; T[a + 2] = team.b; T[a + 3] = char;
      F[n] = fade;
      n++; return true;
    },
    end() {
      mesh.count = n;
      if (n === 0 && lastN === 0) return; lastN = n;          // (R12: nothing to draw again: nothing sent)
      mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true;
      for (const [att, k] of [[iAnim, 4], [iTint, 4], [iFade, 1]]) { att.clearUpdateRanges(); att.addUpdateRange(0, n * k); att.needsUpdate = true; }
    },
    get count() { return n; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
