// Biome Kit — a river STYLE PREVIEW (three.js): the bank and bed painted from a style (data/rivers.json), its
// decorations (planRiverBank → buildProps + the Tree Kit's ferns) and a STAND-IN water surface coloured from the style's
// water numbers. The real water surface is the shared water kit's job (K9): it reads the same riverWater(style) numbers,
// so a style never depends on how the water is drawn. Used by the Biome Styles page and the Biome Kit's shots.
//
//   const R = carveRiver(groundAt, path, { width })                     (rivers.js: the ground with the river cut in)
//   const view = await buildRiverPreview({ path, width, style, biome, groundAt: R.groundAt, near: R.near, quality, wind, seed })
//   scene.add(view.group); every frame: view.update(seconds); view.dispose()
//   view.plan → planRiverBank's plan (items, shrubs, colliders, counts)
import * as THREE from 'three';
import { makeForest } from '../../treekit/js/kit.js';
import { buildProps, loadKitTextures, paintedTexture, paintedInfo, BK_WEATHER } from './build.js';
import { riverStyle, riverStyleOf, riverWater, planRiverBank } from './rivers.js';

const lin = h => new THREE.Color(h);   // THREE.Color reads hex as sRGB → linear

/** The ribbon along the river: `across` signed metres from the middle line (one row of points each), y from `yAt`. */
function ribbon(path, near, across, yAt, step = 1.2) {
  const pts = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, z0] = path[i], [x1, z1] = path[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < n + (i === path.length - 2 ? 1 : 0); k++) { const t = k / n; pts.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]); }
  }
  const rows = pts.length, cols = across.length, pos = new Float32Array(rows * cols * 3), aD = new Float32Array(rows * cols * 2), idx = [];
  let s = 0;
  for (let r = 0; r < rows; r++) {
    const a = pts[Math.max(0, r - 1)], b = pts[Math.min(rows - 1, r + 1)], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / dl, nz = (b[0] - a[0]) / dl, N = near(pts[r][0], pts[r][1]);
    if (r) s += Math.hypot(pts[r][0] - pts[r - 1][0], pts[r][1] - pts[r - 1][1]);
    for (let c = 0; c < cols; c++) {
      const off = across[c](N.half), x = pts[r][0] + nx * off, z = pts[r][1] + nz * off, o = (r * cols + c);
      pos.set([x, yAt(x, z, N), z], o * 3); aD.set([Math.abs(off) - N.half, s], o * 2);
    }
  }
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.BufferAttribute(aD, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  // face up whichever way the path runs (a river drawn from east to west would otherwise face the ground)
  const nrm = g.getAttribute('normal'); let ny = 0; for (let i = 0; i < nrm.count; i++) ny += nrm.getY(i);
  if (ny < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  g.computeBoundingSphere();
  return g;
}

function bankMaterial(style) {
  const bank = style.bank, bed = style.bed;
  const tb = paintedTexture(bank.texture), te = paintedTexture(bed.texture), ib = paintedInfo(bank.texture) || { metres: 2, mean: 0.15 }, ie = paintedInfo(bed.texture) || { metres: 2, mean: 0.15 };
  const U = {
    tBank: { value: tb }, tBed: { value: te }, uBankK: { value: 1 / ib.metres }, uBedK: { value: 1 / ie.metres }, uBankMean: { value: ib.mean }, uBedMean: { value: ie.mean },
    uBankCol: { value: lin(bank.color) }, uBedCol: { value: lin(bed.color) }, uWet: { value: bank.wet ?? 1 }, uBankW: { value: bank.width ?? 3 }, uBkWx: BK_WEATHER,
  };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aD; varying vec2 vRD; varying vec3 vRW;')
      .replace('#include <project_vertex>', 'vRD = aD; vRW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vRD; varying vec3 vRW; uniform sampler2D tBank; uniform sampler2D tBed; uniform float uBankK; uniform float uBedK; uniform float uBankMean; uniform float uBedMean;
      uniform vec3 uBankCol; uniform vec3 uBedCol; uniform float uWet; uniform float uBankW; uniform vec4 uBkWx;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        float d = vRD.x;                                   // metres from the water line (< 0: under the water)
        vec3 bk = texture2D(tBank, vRW.xz * uBankK).rgb, be = texture2D(tBed, vRW.xz * uBedK).rgb;
        // the painted picture's own light and dark, tinted toward the style's colour (half the hue from each)
        vec3 cBank = mix(bk / uBankMean * 0.18, uBankCol * dot(bk, vec3(0.2126, 0.7152, 0.0722)) / uBankMean, 0.5);
        vec3 cBed = mix(be / uBedMean * 0.14, uBedCol * dot(be, vec3(0.2126, 0.7152, 0.0722)) / uBedMean, 0.5) * 0.8;
        vec3 c = mix(cBed, cBank, smoothstep(-0.3, 0.2, d));
        c *= mix(0.55, 1.0, smoothstep(0.0, uWet, d));      // wet and dark at the water line, drying up the bank
        c *= 1.0 - 0.3 * uBkWx.x;
        diffuseColor.rgb = c;
        float edge = smoothstep(uBankW - 1.4, uBankW + 0.6, d + (dot(bk, vec3(0.33)) / uBankMean - 1.0) * 0.8);
        diffuseColor.a = 1.0 - edge;                       // the bank fades into the land with a ragged edge
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.35, roughnessFactor, smoothstep(0.0, uWet, vRD.x));');
  };
  m.customProgramCacheKey = () => 'biomekit-riverbank';
  m.name = 'biomekit river bank';
  return m;
}

/** The stand-in water: the style's colours (deep in the middle, shallow at the edges), murk as how much shows through,
 *  milk, scum, ripples and foam drifting with the flow. K9's water kit replaces it and reads the same numbers. */
function waterMaterial(style) {
  const w = riverWater(style), sh0 = style.shallows || {};
  const U = {
    uShallow: { value: lin(w.shallow) }, uDeep: { value: lin(w.deep) }, uMurk: { value: w.murk }, uMilk: { value: w.milk }, uFoam: { value: w.foam * (0.4 + 0.6 * (sh0.riffles ?? 0.3)) },
    uFlow: { value: w.flow }, uRipple: { value: w.ripple }, uScum: { value: w.scum }, uTime: { value: 0 }, uShW: { value: sh0.width ?? 1.5 },
  };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.0, transparent: true, depthWrite: false });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aD; varying vec2 vRD; varying vec3 vRW;')
      .replace('#include <project_vertex>', 'vRD = aD; vRW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vRD; varying vec3 vRW; uniform vec3 uShallow; uniform vec3 uDeep; uniform float uMurk; uniform float uMilk; uniform float uFoam;
      uniform float uFlow; uniform float uRipple; uniform float uScum; uniform float uTime; uniform float uShW;
      float rh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rh(i), rh(i + vec2(1, 0)), f.x), mix(rh(i + vec2(0, 1)), rh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        float d = -vRD.x;                                   // metres in from the water line
        float sh = 1.0 - smoothstep(0.0, uShW * 1.4, d);      // 1 in the shallows
        vec2 q = vec2(vRD.y - uTime * uFlow, d);              // along the river, moving downstream
        float rip = rn(q * vec2(0.35, 0.9)) * 0.6 + rn(q * vec2(1.1, 2.3) + 7.0) * 0.4;
        vec3 c = mix(uDeep, uShallow, sh);
        c = mix(c, vec3(0.62, 0.78, 0.82), uMilk * 0.35);
        c *= 0.88 + 0.24 * rip * uRipple;
        float foam = smoothstep(0.78, 0.95, rn(q * vec2(0.8, 1.6) + 3.0) * (0.6 + 0.6 * sh)) * uFoam;
        c = mix(c, vec3(0.92, 0.95, 0.96), foam * 0.85);
        float scum = smoothstep(0.55, 0.75, rn(vRW.xz * 1.7)) * smoothstep(0.2, 1.0, sh + 0.3) * uScum;
        c = mix(c, vec3(0.16, 0.26, 0.06), scum * 0.8);
        diffuseColor.rgb = c;
        // murky water hides the bed; clear water shows it, most of all in the shallows
        diffuseColor.a = clamp(mix(0.35, 0.97, uMurk) + (1.0 - sh) * 0.25 + foam * 0.5 + scum * 0.6, 0.0, 1.0);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.08, 0.5, max(uScum * 0.7, uMilk * 0.4));');
  };
  m.userData.U = U;
  m.customProgramCacheKey = () => 'biomekit-river-standin-water';
  m.name = 'biomekit stand-in water';
  return m;
}

/** A river style preview: bank + bed, decorations, stand-in water. See the header. */
export async function buildRiverPreview({ path, width = 9, style = null, biome = null, groundAt, near, quality = 'medium', wind = null, seed = 1, density = 1 } = {}) {
  await loadKitTextures();
  const S = style ? (typeof style === 'string' ? riverStyle(style) : style) : riverStyleOf(biome);
  const group = new THREE.Group(); group.name = 'river preview ' + S.id;
  const bankW = S.bank.width ?? 3;
  // bank + bed: one ribbon from bank edge to bank edge, sitting 3 cm over the carved ground
  const sideCols = [h => -(h + bankW + 1.2), h => -(h + bankW * 0.6), h => -(h + bankW * 0.25), h => -(h + 0.2)];
  const mid = [h => -h * 0.7, h => -h * 0.35, () => 0, h => h * 0.35, h => h * 0.7];
  const cols = [...sideCols, h => -h, ...mid, h => h, ...sideCols.map(f => h => -f(h)).reverse()];
  const bankGeo = ribbon(path, near, cols, (x, z) => groundAt(x, z) + 0.03);
  const bank = new THREE.Mesh(bankGeo, bankMaterial(S)); bank.receiveShadow = true; bank.name = 'river bank + bed'; bank.renderOrder = 1;
  // stand-in water: a ribbon a little wider than the river (the banks rise above it), flat at the surface
  const waterGeo = ribbon(path, near, [h => -(h + 0.8), h => -h * 0.6, () => 0, h => h * 0.6, h => h + 0.8], (x, z, N) => N.surf);
  const water = new THREE.Mesh(waterGeo, waterMaterial(S)); water.name = 'stand-in water (K9 draws the real one)'; water.renderOrder = 2;
  group.add(bank, water);
  // the decorations
  const plan = planRiverBank({ style: S, biome, path, width, seed, groundAt, waterAt: (x, z) => near(x, z).surf, density });
  const props = buildProps(plan.items, { quality, wind });
  group.add(props.group);
  let ferns = null;
  if (plan.shrubs.length) { ferns = await makeForest(plan.shrubs, { quality, wind, season: 'summer' }); group.add(ferns.group); }
  const W = water.material;
  return {
    group, plan, style: S, water: riverWater(S),
    update(t) { W.userData.U.uTime.value = t; },
    dispose() { group.removeFromParent(); bankGeo.dispose(); waterGeo.dispose(); bank.material.dispose(); W.dispose(); props.dispose(); ferns?.dispose?.(); },
  };
}
