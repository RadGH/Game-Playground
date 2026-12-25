// Cairnhollow — water and lava as surfaces over the cells that hold them: heights from the amounts (1–7), corners
// smoothed between neighbours so a river or a flood reads as one sheet; water deepens in colour and ripples, lava
// glows through a moving crust. Rebuilt a few times a second while anything flows.
//   const fl = createFluids({ scene, mirror, cut })   cut = the ground's uCut uniform (hidden above the level viewed)
//   fl.update(dt, view, force)
import * as THREE from 'three';
import { W, D, H, TILE, LEVEL, F, FMAX, idx , LAYER } from '../sim/consts.js';

const NOISE = `
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1,0)), f.x), mix(hsh(i + vec2(0,1)), hsh(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnz(p); p *= 2.03; a *= 0.5; } return s; }`;

export function createFluids({ scene, mirror, cut }) {
  const U = { uTime: { value: 0 }, uCut: cut, uIce: { value: 0 } };
  const water = new THREE.MeshStandardMaterial({ color: 0x3f8fb8, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.82, depthWrite: false });
  water.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float depth; attribute float ice; varying float vDepth; varying float vIce; varying vec3 vW; uniform float uCut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y = min(transformed.y, uCut - 0.05); vDepth = depth; vIce = ice; vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying float vDepth; varying float vIce; varying vec3 vW;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rip = fbm(vW.xz * 0.9 + vec2(uTime * 0.35, uTime * 0.21)) - 0.5;
        vec3 shallow = vec3(0.36, 0.72, 0.74), deep = vec3(0.08, 0.27, 0.42);
        diffuseColor.rgb = mix(shallow, deep, clamp(vDepth, 0.0, 1.0)) + rip * 0.08;
        float foam = smoothstep(0.62, 0.8, fbm(vW.xz * 2.2 - vec2(uTime * 0.6, 0.0))) * (1.0 - clamp(vDepth * 1.6, 0.0, 1.0));
        diffuseColor.rgb += foam * 0.35;
        diffuseColor.a = mix(0.62, 0.9, clamp(vDepth, 0.0, 1.0));
        // winter: open water under the sky is ice (pale, cracked, no ripples)
        float crack = smoothstep(0.47, 0.5, abs(fbm(vW.xz * 0.8) - 0.5) * 2.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.88, 0.95) - crack * 0.12, vIce * 0.85); diffuseColor.a = mix(diffuseColor.a, 0.95, vIce);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        vec2 e = vec2(0.15, 0.0);
        float n0 = fbm(vW.xz * 1.3 + uTime * 0.4), nx = fbm(vW.xz * 1.3 + e.xy + uTime * 0.4), nz = fbm(vW.xz * 1.3 + e.yx + uTime * 0.4);
        normal = normalize(normal + vec3((n0 - nx) * 2.2, 0.0, (n0 - nz) * 2.2) * (1.0 - vIce));`);
  };
  water.customProgramCacheKey = () => 'cairnhollow-water-v1';
  const lava = new THREE.MeshBasicMaterial({ color: 0xffffff });
  lava.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uCut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y = min(transformed.y, uCut - 0.05); vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vW;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q = vW.xz * 0.55 + vec2(uTime * 0.05, uTime * 0.03);
        float crust = fbm(q * 1.6 + fbm(q + uTime * 0.08) * 1.5);
        float hot = smoothstep(0.42, 0.7, crust);
        vec3 rock = vec3(0.045, 0.012, 0.01), glow = vec3(0.92, 0.11, 0.008), core = vec3(1.0, 0.42, 0.06);   // linear colours (the screen brightens them)
        diffuseColor.rgb = mix(glow * 0.95, rock, hot) + core * pow(1.0 - hot, 8.0) * (0.2 + 0.15 * sin(uTime * 2.0 + crust * 9.0));`);
  };
  lava.toneMapped = false;   // its own colours, not pushed to cream by the daylight exposure
  lava.customProgramCacheKey = () => 'cairnhollow-lava-v2';
  const meshes = { [F.WATER]: null, [F.LAVA]: null };
  const group = new THREE.Group(); group.name = 'fluids'; scene.add(group);
  let wait = 0;

  function build(kind, view) {
    const g = mirror.g, P = [], NR = [], DP = [], IC = [];
    const winter = mirror.season === 'Winter';
    const level = (c) => { if (g.fkind[c] !== kind || !g.fluid[c]) return -1; return (c + LAYER < g.fluid.length && g.fkind[c + LAYER] === kind && g.fluid[c + LAYER]) ? 1 : g.fluid[c] / FMAX; };
    for (let y = 0; y <= Math.min(view, H - 1); y++) {
      for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
        const c = idx(x, y, z), h = level(c); if (h < 0) continue;
        // corner heights: the mean of the fluid cells sharing the corner
        const cornerH = (cx, cz) => { let s = 0, n = 0; for (const [ox, oz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const xx = cx + ox, zz = cz + oz; if (xx < 0 || zz < 0 || xx >= W || zz >= D) continue; const v = level(idx(xx, y, zz)); if (v >= 0) { s += v; n++; } } return n ? s / n : h; };
        const base = y * LEVEL;
        const hh = v => base + Math.max(0.06, v * LEVEL * 0.96);
        const c00 = [x * TILE, hh(cornerH(x, z)), z * TILE], c10 = [(x + 1) * TILE, hh(cornerH(x + 1, z)), z * TILE], c11 = [(x + 1) * TILE, hh(cornerH(x + 1, z + 1)), (z + 1) * TILE], c01 = [x * TILE, hh(cornerH(x, z + 1)), (z + 1) * TILE];
        const ice = winter && kind === F.WATER && g.top[z * W + x] < y ? 1 : 0;
        for (const v of [c00, c01, c11, c00, c11, c10]) { P.push(...v); NR.push(0, 1, 0); DP.push(h); IC.push(ice); }
        // sides where the next cell is open and lower (a waterfall edge, a flood front), and at the map's cut edge
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, nz = z + dz, edge = nx < 0 || nz < 0 || nx >= W || nz >= D;
          const j = edge ? -1 : idx(nx, y, nz);
          if (!edge && g.mat[j]) continue;
          const nh = edge ? 0 : Math.max(0, level(j));
          if (nh >= h - 0.05) continue;
          const lo = base + nh * LEVEL * 0.96;
          let a, b;
          if (dx === 1) { a = c11; b = c10; } else if (dx === -1) { a = c00; b = c01; } else if (dz === 1) { a = c01; b = c11; } else { a = c10; b = c00; }
          const al = [a[0], lo, a[2]], bl = [b[0], lo, b[2]];
          for (const v of [al, bl, b, al, b, a]) { P.push(...v); NR.push(dx, 0, dz); DP.push(h); IC.push(0); }
        }
      }
    }
    if (meshes[kind]) { group.remove(meshes[kind]); meshes[kind].geometry.dispose(); meshes[kind] = null; }
    if (!P.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(NR, 3)); geo.setAttribute('depth', new THREE.Float32BufferAttribute(DP, 1)); geo.setAttribute('ice', new THREE.Float32BufferAttribute(IC, 1));
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, kind === F.LAVA ? lava : water);
    m.renderOrder = kind === F.WATER ? 2 : 0; m.name = kind === F.WATER ? 'water' : 'lava'; m.receiveShadow = kind === F.WATER;
    group.add(m); meshes[kind] = m;
  }
  let lastView = -1, lavaSig = 0, lastSeason = null;
  return {
    group, U,
    update(dt, view, force = false) {
      U.uTime.value += dt;
      wait -= dt;
      if (mirror.season !== lastSeason) { lastSeason = mirror.season; force = true; }
      if (!mirror.g || (!force && view === lastView && (!mirror.fluidDirty || wait > 0))) return;
      wait = 0.22; lastView = view; mirror.fluidDirty = false;
      build(F.WATER, view); build(F.LAVA, view);
      // tell the ground when the lava has moved (its glow is baked)
      let s = 0; const g = mirror.g; for (let i = 0; i < g.fluid.length; i += 1) if (g.fkind[i] === F.LAVA) s = (s * 31 + i * 7 + g.fluid[i]) | 0;
      if (s !== lavaSig) { lavaSig = s; mirror.lavaMoved = true; }
    },
  };
}
