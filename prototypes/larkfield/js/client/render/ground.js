// Larkfield — the ground (PLAN §5.3, Lead L2): one mesh per 64 m chunk, ONE material for all of them (one program).
// Colour is painted in the shader, world-tied (it never swims): meadow grass with clover-dark patches, dirt, gravel,
// tarmac and shore sand from a per-vertex surface mix; the farm's tiles from farm-tiles.js (furrowed tilled soil,
// watered soil dark, a faint tile grid, paths); the weather from the Biome Kit's BK_WEATHER (wet darkens — watered farm
// soil uses the SAME dark, so rain visibly waters the field — snow lies on it, drought yellows the grass).
//
//   const gm = groundMaterial({ farm })                 farm = createFarmTiles() (or null)
//   const mesh = groundChunk({ x0, z0, size: 64, res: 1, heightAt, surfaceAt }, gm)
//     surfaceAt(x, z) → [dirt, gravel, tarmac, sand] weights 0..1 (grass = what is left)
import * as THREE from 'three';
import { BK_WEATHER } from '../../../../../biomekit/js/kit.js';

const PARS = /* glsl */`
  attribute vec4 aSurf; varying vec4 vSurf; varying vec3 vGW;`;
const FPARS = /* glsl */`
  varying vec4 vSurf; varying vec3 vGW;
  uniform vec4 uBkWx; uniform sampler2D tLfFarm; uniform vec4 uLfFarm; uniform float uLfFarmOn; uniform vec3 uLfFocus;
  float gH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gH(i), gH(i + vec2(1, 0)), f.x), mix(gH(i + vec2(0, 1)), gH(i + vec2(1, 1)), f.x), f.y); }
  vec3 lfSoil(float health, float wet) {
    vec3 dry = mix(vec3(0.50, 0.36, 0.23), vec3(0.44, 0.31, 0.19), health);
    return mix(dry, vec3(0.34, 0.23, 0.15), wet);       // wet soil: darker, still brown (a rain day's sky darkens it more)
  }`;
const PAINT = /* glsl */`
  {
    vec2 p = vGW.xz;
    float n1 = gN(p * 0.18), n2 = gN(p * 0.9 + 7.0), n3 = gH(floor(p * 6.0));
    // meadow grass: two greens in soft patches, a little per-cell speckle, darker clover drifts
    vec3 grass = mix(vec3(0.27, 0.42, 0.15), vec3(0.37, 0.50, 0.18), smoothstep(0.3, 0.7, n1));
    grass = mix(grass, vec3(0.20, 0.34, 0.13), smoothstep(0.62, 0.8, gN(p * 0.35 + 3.0)) * 0.35);
    grass *= 0.9 + 0.16 * n3 + 0.08 * n2;
    vec3 dirt = mix(vec3(0.42, 0.32, 0.20), vec3(0.36, 0.27, 0.17), n2) * (0.92 + 0.12 * n3);
    vec3 gravel = mix(vec3(0.55, 0.51, 0.44), vec3(0.44, 0.41, 0.36), step(0.5, n3)) * (0.9 + 0.1 * n2);
    vec3 tarmac = vec3(0.24, 0.24, 0.25) * (0.94 + 0.08 * n3);
    vec3 sand = vec3(0.62, 0.55, 0.40) * (0.92 + 0.1 * n2);
    vec3 c = grass;
    c = mix(c, dirt, smoothstep(0.35, 0.65, vSurf.x + (n2 - 0.5) * 0.3));
    c = mix(c, gravel, smoothstep(0.35, 0.65, vSurf.y + (n3 - 0.5) * 0.2));
    c = mix(c, tarmac, smoothstep(0.45, 0.55, vSurf.z));
    c = mix(c, sand, smoothstep(0.35, 0.65, vSurf.w + (n2 - 0.5) * 0.3));
    float wetSoil = uBkWx.x * (1.0 - uBkWx.y), soilT = 0.0;
    // the farm's tiles
    if (uLfFarmOn > 0.5) {
      vec2 fu = (p - uLfFarm.xy) / uLfFarm.zw;
      if (fu.x >= 0.0 && fu.y >= 0.0 && fu.x < 1.0 && fu.y < 1.0) {
        vec4 T = texture2D(tLfFarm, fu);
        float g = floor(T.r * 255.0 + 0.5), watered = max(T.g, wetSoil);
        vec2 f = fract(p);
        if (g == 1.0) {
          // tilled: soil with three furrows across each tile (east–west), darker when watered
          vec3 s = lfSoil(T.b, watered);
          float furrow = smoothstep(0.08, 0.0, abs(fract(f.y * 3.0) - 0.5) - 0.32);
          s *= 0.86 + 0.22 * (1.0 - furrow) + 0.06 * gH(floor(p * 8.0));
          float edge = max(smoothstep(0.06, 0.0, f.x), smoothstep(0.94, 1.0, f.x));
          s *= 1.0 - edge * 0.25;
          c = s; soilT = 1.0;
        } else if (g == 2.0) {
          c = gravel * 0.95;
        }
        // a faint tile grid within a few metres of you (where you work), never across the whole farm
        float near = 1.0 - smoothstep(3.0, 6.0, distance(p, uLfFocus.xz));
        float grid = max(smoothstep(0.035, 0.0, f.x), smoothstep(0.035, 0.0, f.y));
        c *= 1.0 - grid * near * 0.14;
      }
    }
    // the weather (BK_WEATHER): drought browns green ground, wet darkens it, snow lies over it
    float wxG = clamp((c.g - max(c.r, c.b)) * 6.0, 0.0, 1.0);
    c = mix(c, vec3(dot(c, vec3(0.4, 0.5, 0.1))) * vec3(1.32, 1.05, 0.55), smoothstep(0.3, 0.8, uBkWx.z) * wxG * 0.8);
    c *= 1.0 - 0.3 * wetSoil * (1.0 - 0.7 * soilT);       // tilled soil is already darkened by its own "watered"
    c = mix(c, vec3(0.88, 0.91, 0.96) * (0.92 + 0.08 * n3), uBkWx.y * smoothstep(0.2, 0.6, uBkWx.y + (n1 - 0.5) * 0.4));
    diffuseColor.rgb = pow(max(c, vec3(0.0)), vec3(2.2));      // painted in sRGB, lit in linear
  }`;

/** The one ground material. focus (uLfFocus) = the farmer's position, for the near tile grid. */
export function groundMaterial({ farm = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.name = 'larkfield ground';
  const empty = new THREE.DataTexture(new Uint8Array(4), 1, 1); empty.needsUpdate = true;
  const U = {
    uBkWx: BK_WEATHER, tLfFarm: farm ? farm.uniforms.tLfFarm : { value: empty }, uLfFarm: farm ? farm.uniforms.uLfFarm : { value: new THREE.Vector4(0, 0, 1, 1) },
    uLfFarmOn: { value: farm ? 1 : 0 }, uLfFocus: { value: new THREE.Vector3() },
  };
  m.userData.lf = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vGW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FPARS)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + PAINT);
  };
  m.customProgramCacheKey = () => 'larkfield-ground-1';
  /** Point the ground at a farm's tiles (after the world loads). */
  m.userData.setFarm = f => { U.tLfFarm.value = f.uniforms.tLfFarm.value; U.uLfFarm.value.copy(f.uniforms.uLfFarm.value); U.uLfFarmOn.value = 1; };
  return m;
}

/** One ground chunk: a grid `size` metres square at `res` metres, heights from heightAt, surfaces from surfaceAt. */
export function groundChunk({ x0, z0, size = 64, res = 1, heightAt = () => 0, surfaceAt = () => null }, material) {
  const n = Math.round(size / res);
  const g = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2).translate(x0 + size / 2, 0, z0 + size / 2);
  const pos = g.getAttribute('position'), surf = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
    const s = surfaceAt(x, z);
    if (s) surf.set(s, i * 4);
  }
  g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4));
  g.computeVertexNormals(); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = `ground ${x0},${z0}`; mesh.receiveShadow = true;
  mesh.userData.bsKind = 'ground';
  return mesh;
}
