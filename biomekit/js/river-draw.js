// Biome Kit — a river STYLE PREVIEW (three.js): the bank and bed painted from a style (data/rivers.json), its
// decorations (planRiverBank → buildProps + the Tree Kit's ferns) and the water itself, drawn by the shared Water Kit
// (waterkit/, K9, 2026-12-04 — it replaced the flat stand-in): the style's own colours and numbers, flowing downstream,
// white water round the stones the bank planner set in the water, rain rings. Used by the Biome Styles page and the
// Biome Kit's shots.
//
//   const R = carveRiver(groundAt, path, { width })                     (rivers.js: the ground with the river cut in)
//   const view = await buildRiverPreview({ path, width, style, biome, groundAt: R.groundAt, near: R.near, quality, wind, seed })
//   scene.add(view.group); every frame: view.update(seconds, { rain, wind, sky }); view.dispose()
//   view.plan → planRiverBank's plan (items, shrubs, colliders, counts)
//   view.water → the Water Kit view (water.world.waterAt / inWater for wading and swimming, splash, float, warm)
import * as THREE from 'three';
import { makeForest } from '../../treekit/js/kit.js';
import { buildProps, loadKitTextures, paintedTexture, paintedInfo, BK_WEATHER } from './build.js';
import { riverStyle, riverStyleOf, riverWater, planRiverBank } from './rivers.js';
import { createWaterWorld, createWaterView } from '../../waterkit/js/kit.js';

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

export function bankMaterial(style) {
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

/** A river style preview: bank + bed, decorations, the Water Kit's water. See the header. */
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
  group.add(bank);
  // the decorations
  const plan = planRiverBank({ style: S, biome, path, width, seed, groundAt, waterAt: (x, z) => near(x, z).surf, density });
  // the water (Water Kit): the same surface the decorations float on; white water round the stones standing in it
  const stones = plan.items.filter(it => it.solid && (it.zone === 'shallows' || it.zone === 'water')).map(it => ({ x: it.x, z: it.z, r: Math.max(0.3, it.size * 0.45) }));
  const world = createWaterWorld({ groundAt });
  world.add({ id: 'river', kind: 'river', style: S.id, path, width, surface: (x, z) => near(x, z).surf, obstacles: stones, margin: 1.2 });
  const water = createWaterView(world, { quality, seed });
  group.add(water.group);
  const props = buildProps(plan.items, { quality, wind });
  group.add(props.group);
  let ferns = null;
  if (plan.shrubs.length) { ferns = await makeForest(plan.shrubs, { quality, wind, season: 'summer' }); group.add(ferns.group); }
  let lastT = null;
  return {
    group, plan, style: S, numbers: riverWater(S), water,
    update(t, { rain = null, wind = null, sky = null } = {}) { const dt = lastT == null ? 0 : Math.max(0, t - lastT); lastT = t; water.update(dt, { t, rain, wind, sky }); },
    dispose() { group.removeFromParent(); bankGeo.dispose(); bank.material.dispose(); water.dispose(); props.dispose(); ferns?.dispose?.(); },
  };
}
