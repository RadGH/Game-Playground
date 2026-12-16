// Drive Kit — the snow field drawn as snow (F4 polish, lead review 2026-12-16: "the snow field reads as a flat grey slab
// with a hard edge — make it a real snow scene"). Physics are not touched: the sled still rides the track's ground and
// its surface ('snow' where T.snowAt > 0.5); this is the look over it.
//
//   const S = createSnowField({ THREE, T, quality, shadows })   T = createTrack(...)
//   scene.add(S.group); every frame: S.update(dt, sled)          (sled = the Drive Kit vehicle, or null)
//   S.surfaceY(x, z) → the snow's top there · S.stats · S.dispose()
//
//   surface   one grid over the field and its fringe (1 m, 1.6 m on Low): soft drifts and wind ripples a few centimetres
//             to ~0.15 m over the ground (deepest in the middle, none at the edge), shaded by its own normals; cool blue
//             in shade and in hollows; a patchy melting edge (cut per pixel by noise against the track's cover number,
//             no transparency to sort); a glitter of tiny sparkles that come and go as the view moves (Medium / High)
//   tracks    the sled's runners leave two grooves (a ring of quads laid as it moves on snow)
//   capped    rocks and fallen logs round the field wearing snow on every upward face (one material trick, solid)
//   (the snowy pines are the page's: Tree Kit winter pines under a wind with snow on)
import { vnoise, SNOW } from './track.js';

export const SNOW_CAP_GLSL = `
  float capN = fract(sin(dot(floor(vSnowW.xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
  float cap = smoothstep(0.6, 0.82, vSnowN.y + (capN - 0.5) * 0.18);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.99), cap);`;

/** A material that puts snow on every upward face of whatever wears it (rocks, logs). */
export function snowCapMaterial(THREE, base) {
  const m = base.clone();
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowN; varying vec3 vSnowW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vSnowW = (modelMatrix * vec4(transformed, 1.0)).xyz; vSnowN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowN; varying vec3 vSnowW;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + SNOW_CAP_GLSL);
  };
  m.customProgramCacheKey = () => 'dk-snowcap';
  return m;
}

export function createSnowField({ THREE, T, quality = 'medium', shadows = true }) {
  const low = quality === 'low';
  const [ox, oz] = T.at, pad = 18;
  const x0 = ox + SNOW.x0 - pad, x1 = ox + SNOW.x1 + pad, z0 = oz + SNOW.z0 - pad, z1 = oz + SNOW.z1 + pad;
  const group = new THREE.Group(); group.name = 'snow field';
  // ---- the snow's own height: drifts (long, soft), wind ripples (short), deeper toward the middle
  const depth = (x, z) => {
    const k = T.snowAt(x, z); if (k <= 0) return 0;
    const drift = 0.5 + 0.5 * vnoise(x * 0.045 + 3, z * 0.06 - 1), ripple = 0.5 + 0.5 * Math.sin(x * 0.9 + z * 0.35 + 2 * vnoise(x * 0.1, z * 0.1));
    return k * k * (0.03 + 0.09 * drift + 0.02 * ripple);
  };
  const surfaceY = (x, z) => T.heightAt(x, z) + 0.025 + depth(x, z);
  // ---- the surface grid
  const step = low ? 1.6 : 1, nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2);
  const P = g.getAttribute('position'), cover = new Float32Array(P.count), col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) + (x0 + x1) / 2, z = P.getZ(i) + (z0 + z1) / 2, k = T.snowAt(x, z);
    P.setXYZ(i, x, surfaceY(x, z), z);
    cover[i] = k;
    // hollows a little bluer, crests whiter; the thin fringe a touch grey (wet)
    const d = depth(x, z), hollow = k > 0 ? 1 - Math.min(1, d / (0.13 * k * k + 1e-3)) : 0;
    col.set([0.9 - hollow * 0.06 - (1 - k) * 0.08, 0.93 - hollow * 0.03 - (1 - k) * 0.06, 0.97 + hollow * 0.02 - (1 - k) * 0.03], i * 3);
  }
  g.setAttribute('aCover', new THREE.BufferAttribute(cover, 1));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.78, metalness: 0 });
  const sparkle = !low;
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCover; varying float vCover; varying vec3 vW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vCover = aCover; vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vCover; varying vec3 vW;
float snH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float snN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(snH(i), snH(i + vec2(1, 0)), f.x), mix(snH(i + vec2(0, 1)), snH(i + vec2(1, 1)), f.x), f.y); }`)
      // the melting edge: patches cut by noise at two scales against the cover (no blending: nothing to sort)
      .replace('#include <alphatest_fragment>', `float snEdge = vCover + (snN(vW.xz * 0.35) - 0.5) * 0.55 + (snN(vW.xz * 1.7) - 0.5) * 0.22;
  if (snEdge < 0.42) discard;`)
      // fine grain in the snow (a few % light / dark)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 1.12 * (0.96 + 0.06 * snN(vW.xz * 4.0));')
      // wind-carved ripples and soft drift bumps, as a bend in the normal (no geometry: the sled's runners stay on it)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec2 q = vW.xz; float ph = dot(q, vec2(0.93, 0.37)) * 2.6 + 2.2 * snN(q * 0.12);
    vec2 g = vec2(0.93, 0.37) * cos(ph) * 0.26;
    float e = 0.6, n0 = snN(q * 0.45); g += vec2(snN((q + vec2(e, 0.0)) * 0.45) - n0, snN((q + vec2(0.0, e)) * 0.45) - n0) * 0.55;
    g *= smoothstep(0.4, 0.9, vCover);
    normal = normalize(normal - (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz);
  }`)
      .replace('#include <tonemapping_fragment>', `
  // cool in the shade: the darker the lit colour, the bluer
  float snL = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.78, 0.88, 1.18), (1.0 - smoothstep(0.35, 0.85, snL)) * 0.8);
  ${sparkle ? `// glitter: tiny cells that flash as the view moves over them
  vec2 sc = floor(vW.xz * 9.0); float sp = snH(sc + floor(cameraPosition.xz * 1.3));
  gl_FragColor.rgb += vec3(1.0, 0.98, 0.92) * step(0.9965, sp) * smoothstep(40.0, 6.0, distance(cameraPosition, vW)) * 1.4;` : ''}
#include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => 'dk-snow' + (sparkle ? '1' : '0');
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'snow'; mesh.receiveShadow = true; mesh.position.set(0, 0, 0);
  // (its vertices are already in world terms)
  g.translate(0, 0, 0); mesh.frustumCulled = true; group.add(mesh);

  // ---- rocks and fallen logs round the field with snow on them (solid ones are handed to the page as statics)
  const solids = [], rockBase = new THREE.MeshStandardMaterial({ color: '#7c7a76', roughness: 0.95, flatShading: true }), logBase = new THREE.MeshStandardMaterial({ color: '#6e5238', roughness: 0.9 });
  const rockMat = snowCapMaterial(THREE, rockBase), logMat = snowCapMaterial(THREE, logBase), endMat = new THREE.MeshStandardMaterial({ color: '#b89a72', roughness: 0.9 });
  const rnd = (() => { let s = 17; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  const spots = [[-146, -128, 1.3], [-139, -90, 0.9], [-120, -142, 1.1], [-84, -141, 0.8], [-67, -104, 1.2], [-70, -82, 0.7], [-148, -110, 0.6], [-100, -72, 0.9]];
  for (const [lx, lz, r] of spots) {
    const x = ox + lx, z = oz + lz, geo = new THREE.DodecahedronGeometry(r, 1), p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const n = 0.82 + 0.3 * rnd(); p.setXYZ(i, p.getX(i) * n * 1.25, p.getY(i) * n * 0.75, p.getZ(i) * n); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, rockMat); m.position.set(x, T.heightAt(x, z) + r * 0.3, z); m.rotation.y = rnd() * 6.28;
    m.castShadow = shadows; m.receiveShadow = true; group.add(m);
    solids.push({ kind: 'sphere', at: [x, T.heightAt(x, z) + r * 0.25, z], r: r * 0.9 });
  }
  for (const [lx, lz, len, yaw] of [[-128, -150, 7, 0.4], [-60, -118, 6, 1.3], [-155, -82, 5, 2.2]]) {
    const x = ox + lx, z = oz + lz, r = 0.32;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, len, 12, 1), [logMat, endMat, endMat]);
    log.rotation.set(0, yaw, Math.PI / 2, 'YXZ'); log.position.set(x, T.heightAt(x, z) + r * 0.8, z);
    log.castShadow = shadows; log.receiveShadow = true; group.add(log);
  }

  // ---- the sled's runner tracks: two grooves of quads, laid as it moves on snow (a ring: the oldest are reused)
  const MAX = low ? 300 : 700, tp = new Float32Array(MAX * 2 * 4 * 3), idx = [];
  for (let i = 0; i < MAX * 2; i++) { const b = i * 4; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setIndex(idx);
  const tracks = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: '#7d90a8', transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  tracks.name = 'runner tracks'; tracks.frustumCulled = false; tracks.renderOrder = 2; group.add(tracks);
  let n = 0, last = null;
  const rot = (q, v) => { const [x, y, z, w] = q, [vx, vy, vz] = v, tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx); return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)]; };
  function lay(sled) {
    const P = sled.pose, here = [P.pos[0], P.pos[2]];
    if (T.snowAt(here[0], here[1]) < 0.5 || !sled.state?.grounded) { last = null; return; }
    const runners = [0.3, -0.3].map(sx => { const r = rot(P.quat, [sx, 0, -0.4]); return [P.pos[0] + r[0], P.pos[2] + r[2]]; });
    if (last && Math.hypot(here[0] - last.at[0], here[1] - last.at[1]) < 0.35) return;
    if (last) {
      const f = rot(P.quat, [1, 0, 0]), w = 0.05;
      runners.forEach((p, k) => {
        const a = last.runners[k], b = p, slot = (n % MAX) * 2 + k, o = slot * 12;
        const put = (j, x, z) => { tp[o + j * 3] = x; tp[o + j * 3 + 1] = surfaceY(x, z) + 0.012; tp[o + j * 3 + 2] = z; };
        put(0, a[0] - f[0] * w, a[1] - f[2] * w); put(1, a[0] + f[0] * w, a[1] + f[2] * w); put(2, b[0] - f[0] * w, b[1] - f[2] * w); put(3, b[0] + f[0] * w, b[1] + f[2] * w);
      });
      n++; tg.attributes.position.needsUpdate = true;
    }
    last = { at: here, runners };
  }
  return {
    group, surfaceY, solids,
    stats: { verts: P.count, tracks: () => Math.min(n, MAX) },
    update(dt, sled) { if (sled) lay(sled); },
    dispose() { group.removeFromParent(); g.dispose(); tg.dispose(); mat.dispose(); },
  };
}
