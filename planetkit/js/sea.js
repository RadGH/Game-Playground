// Planet Kit — the near sea, drawn by the Water Kit (M3.5; waterkit/ committed 2026-12-04).
//
// Far away the ground shader draws the sea (flat at sea level, coloured by the true depth, sun glint, sky sheen). Round
// the camera (2–3.5 km by tier) a round patch of Water Kit water lies over it: the kit's material and style (tropical
// lagoon / temperate / cold northern by the climate there, waterkit `styleFor('sea', biome)`), its three crossing
// swells moving the vertices, foam at the shore and on crests, ripples, rain rings. The patch fades out over its last
// quarter into the ground's sea, so there is one sea. Its waves are laid in a fixed ~15 km tile frame (js/seawave.js),
// and the ship floats on the same numbers (js/sim/env.js → seaAt), so what floats and what is drawn agree.
//
//   const sea = createSea({ THREE, scene, gen, pool, tier })
//   sea.update(cam, sunDir, t, { sky, day })   every frame        await sea.warm(renderer, camera, scene)
//   sea.seaAt(dir, t) → { level, depth, look }  (js/seawave.js)    sea.splash(dir, strength)   a ring on the water
//   planetWater(material, { far })  → a Water Kit material made to work on the planet (also used by js/lines.js):
//       its waves and ripples are laid in the mesh's own (local, flat) coordinates instead of the world's (the world is
//       camera-relative here, so world-laid ripples would slide with the camera), its normals turned by the frame
//       (uPkRot), and it fades out between far[0] and far[1] metres from the camera.
import { waterMaterial, waterAttributes, tickWater, waterRing } from '../../waterkit/js/kit.js';
import { seaAt as seaAt0, seaKey, frameOfKey, seaLook, toFrame, WAVE_DIR } from './seawave.js';
import { warmShaders } from '../../shared/shader-warm.js';

const REACH = { low: 1600, medium: 2600, high: 3600 };

export function planetWater(THREE, m, { far = [1e9, 1e9] } = {}) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  const U = { uPkRot: { value: new THREE.Matrix3() }, uPkFar: { value: new THREE.Vector2(far[0], far[1]) } };
  m.userData.pk = U;
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vPkDist;')
      .replace('vec4 wkWp = modelMatrix * vec4(transformed, 1.0);', 'vec4 wkWp = vec4(transformed, 1.0);   // planet: the mesh\'s own flat frame\n  vPkDist = length((modelMatrix * vec4(position, 1.0)).xyz);');
    sh.fragmentShader = sh.fragmentShader
      // (M6) crest foam: the kit reads one value noise on a square 0.3 m grid, which close up shows as small square
      // blocks; here three turned layers (no shared grid) and softer edges make it streaky, rounded white water
      .replace('smoothstep(0.55, 0.85, crest) * smoothstep(0.45, 0.8, wkNb)', 'smoothstep(0.5, 0.9, crest) * smoothstep(0.42, 0.78, pkFoamN(wkP.xz, wkT))')
      // (M6) sun sparkles: ripples finer than a pixel turned the sharp sun into lone 1-pixel dots. Widen the highlight by
      // how much the normal changes across the pixel (specular anti-aliasing) and a little with distance
      .replace('roughnessFactor = mix(wkLook < 0.5 ? 0.035 : 0.08, 0.6, max(wkFoam, wkScum));', 'roughnessFactor = mix(wkLook < 0.5 ? 0.035 : 0.08, 0.6, max(wkFoam, wkScum));\n  { vec3 pdx = dFdx(wkN3), pdy = dFdy(wkN3); float pkVar = 0.5 * (dot(pdx, pdx) + dot(pdy, pdy));\n    float pkR = roughnessFactor * roughnessFactor + min(2.0 * pkVar, 0.25) + smoothstep(30.0, 900.0, vPkDist) * 0.012;\n    roughnessFactor = sqrt(clamp(pkR, 0.0, 1.0)); }')
      .replace('#include <common>', '#include <common>\nuniform mat3 uPkRot; uniform vec2 uPkFar; varying float vPkDist;\nfloat pkH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat pkNz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pkH(i), pkH(i + vec2(1.0, 0.0)), f.x), mix(pkH(i + vec2(0.0, 1.0)), pkH(i + vec2(1.0, 1.0)), f.x), f.y); }\nfloat pkFoamN(vec2 p, float t) {\n  return pkNz(mat2(0.8, -0.6, 0.6, 0.8) * p * 1.3 - t * 0.17) * 0.5 + pkNz(mat2(0.28, 0.96, -0.96, 0.28) * p * 3.4 + t * 0.23 + 4.1) * 0.32 + pkNz(mat2(-0.5, 0.87, -0.87, -0.5) * p * 7.9 - t * 0.31 + 9.7) * 0.18; }');
    if (sh.fragmentShader.indexOf('pkFoamN(wkP') < 0) console.warn('planetWater: the Water Kit shader changed; the M6 foam fix is not applied');
    sh.fragmentShader = sh.fragmentShader
      .replace('normal = normalize((viewMatrix * vec4(wkN3, 0.0)).xyz);', 'normal = normalize((viewMatrix * vec4(uPkRot * wkN3, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= 1.0 - smoothstep(uPkFar.x, uPkFar.y, vPkDist);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|planet-m6'; };
  m.needsUpdate = true;
  /** The frame's axes (E, U, S): the mesh's local x, y, z in the world. */
  m.userData.setFrame = F => U.uPkRot.value.set(F.E[0], F.U[0], F.S[0], F.E[1], F.U[1], F.S[1], F.E[2], F.U[2], F.S[2]);
  return m;
}

export function createSea({ THREE, scene, gen, pool = null, tier = 'medium' }) {
  const reach = REACH[tier] || REACH.medium, quality = tier === 'low' ? 'low' : tier === 'high' ? 'high' : 'medium';
  const R = gen.R;
  const group = new THREE.Group(); group.name = 'sea'; group.matrixAutoUpdate = false; scene.add(group);
  const mats = new Map();                 // look id → material (one per sea style; one shader for them all)
  const matFor = look => {
    let m = mats.get(look.id);
    if (!m) { m = planetWater(THREE, waterMaterial(look, { quality, dir: WAVE_DIR }), { far: [reach * 0.72, reach * 0.97] }); mats.set(look.id, m); }
    return m;
  };
  // the patch: rings round the camera's spot, close together near it (2 m) and wide at the edge
  const SEG = tier === 'low' ? 48 : 72, RINGS = tier === 'low' ? 26 : 36;
  const radii = [0]; for (let k = 1; k <= RINGS; k++) radii.push(reach * Math.pow(k / RINGS, 2.2));
  const nv = 1 + RINGS * SEG;
  const idx = [];
  for (let s = 0; s < SEG; s++) idx.push(0, 1 + ((s + 1) % SEG), 1 + s);
  for (let k = 1; k < RINGS; k++) for (let s = 0; s < SEG; s++) {
    const a = 1 + (k - 1) * SEG + s, b = 1 + (k - 1) * SEG + (s + 1) % SEG, c = 1 + k * SEG + s, d = 1 + k * SEG + (s + 1) % SEG;
    idx.push(a, b, c, b, d, c);
  }
  let mesh = null, F = null, centre = null, pending = false, version = 0;
  const stats = { shown: false, style: null, builds: 0, ms: 0 };

  function points(cam) {
    // the camera's spot on the sea, and the ring points round it on the sea-level sphere (planet-centred directions)
    const r = Math.hypot(...cam), up = cam.map(v => v / r);
    const l = Math.hypot(up[0], up[2]) || 1, E = [up[2] / l, 0, -up[0] / l];
    const S = [E[1] * up[2] - E[2] * up[1], E[2] * up[0] - E[0] * up[2], E[0] * up[1] - E[1] * up[0]];
    const dirs = new Float64Array(nv * 3);
    let v = 0;
    const put = (x, z) => { const p = [up[0] * R + E[0] * x + S[0] * z, up[1] * R + E[1] * x + S[1] * z, up[2] * R + E[2] * x + S[2] * z], pl = Math.hypot(...p); dirs[v++] = p[0] / pl; dirs[v++] = p[1] / pl; dirs[v++] = p[2] / pl; };
    put(0, 0);
    for (let k = 1; k <= RINGS; k++) for (let s = 0; s < SEG; s++) { const a = s / SEG * Math.PI * 2; put(Math.cos(a) * radii[k], Math.sin(a) * radii[k]); }
    return { dirs, up };
  }
  function build(dirs, depths, key) {
    const Fk = frameOfKey(key, R), look = seaLook(gen, key);
    const pos = new Float32Array(nv * 3), water = new Float32Array(nv * 4), lift = look.waves || 0;
    let wet = 0;
    for (let k = 0; k < nv; k++) {
      const d = [dirs[k * 3], dirs[k * 3 + 1], dirs[k * 3 + 2]], q = toFrame(Fk, [d[0] * (R + lift), d[1] * (R + lift), d[2] * (R + lift)]);
      pos[k * 3] = q[0]; pos[k * 3 + 1] = q[1]; pos[k * 3 + 2] = q[2];
      const dp = depths[k];
      // depth (from the lifted surface), metres to the shore (a sea floor falls ~1 m in 25 m near a coast), no current
      water[k * 4] = dp + lift; water[k * 4 + 1] = Math.min(400, Math.max(0, dp) * 25); water[k * 4 + 2] = 0; water[k * 4 + 3] = 0;
      if (dp > 0) wet++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nv * 2), 2));
    waterAttributes(g, water);
    g.setIndex(idx);
    if (mesh) { group.remove(mesh); mesh.geometry.dispose(); mesh = null; }
    F = Fk;
    if (wet) {
      mesh = new THREE.Mesh(g, matFor(look)); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.name = 'sea ' + look.id;
      mesh.material.userData.setFrame(Fk);
      group.add(mesh);
    } else g.dispose();
    stats.style = look.id; stats.builds++; version++;
  }
  function request(cam) {
    const { dirs } = points(cam);
    const key = seaKey(cam.map(v => v / Math.hypot(...cam)));
    centre = cam.slice(); pending = true;
    const t0 = performance.now();
    const done = depths => { pending = false; stats.ms = Math.round(performance.now() - t0); build(dirs, depths, key); };
    const job = pool?.request({ type: 'heights', dirs, spacing: 8 });
    if (job) job.then(r => done(r.depths), () => { pending = false; });
    else { const out = new Float32Array(nv); for (let k = 0; k < nv; k++) out[k] = Math.max(0, -gen.heightAt([dirs[k * 3], dirs[k * 3 + 1], dirs[k * 3 + 2]], 8)); done(out); }
  }

  function update(cam, sunDir, t, { sky = null, day = 1 } = {}) {
    tickWater(t, { sky });
    const alt = Math.hypot(...cam) - R;
    group.visible = alt < reach * 0.7;
    stats.shown = group.visible && !!mesh;
    if (!group.visible) return;
    if (!pending && (!centre || Math.hypot(cam[0] - centre[0], cam[1] - centre[1], cam[2] - centre[2]) > reach * 0.18)) request(cam);
    if (F) group.matrix.set(F.E[0], F.U[0], F.S[0], F.O[0] - cam[0], F.E[1], F.U[1], F.S[1], F.O[1] - cam[1], F.E[2], F.U[2], F.S[2], F.O[2] - cam[2], 0, 0, 0, 1);
    group.matrixWorldNeedsUpdate = true;
    void sunDir; void day;
  }
  async function warm(renderer, camera, sc) {
    // every sea style's material on one stand-in (they share one program per quality)
    const g = new THREE.Group(), geo = waterAttributes(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new Float32Array(16).fill(1));
    const m = new THREE.Mesh(geo, matFor(seaLook(gen, seaKey([0, 0, 1])))); m.frustumCulled = false; g.add(m);   // one program serves every sea style
    await warmShaders(renderer, g, { camera, scene: sc, into: ['screen'], shadows: false });
  }
  /** A ring on the water where something hit it (the ship splashing down). */
  function splash(dir, strength = 1) {
    if (!F) return;
    const q = toFrame(F, [dir[0] * R, dir[1] * R, dir[2] * R]); waterRing(q[0], q[2], strength);
  }
  return { update, warm, splash, group, stats, get version() { return version; }, available: true, seaAt: (dir, t) => seaAt0(gen, dir, t) };
}
