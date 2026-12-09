// Biome Kit — DRAWING a water scene (js/water-scenes.js planWaterScene): the Water Kit's body in its biome style, the
// shore ground (a ribbon of painted bank / beach / track ground over the land, wet and dark at the water line, fading
// into the biome's ground), and the shore dressing from planRiverBank (reeds, lily pads, stones, driftwood, shells…).
// A river scene is the river preview (js/river-draw.js) as before. Used by the Biome Kit and Biome Styles pages.
//
//   const P = planWaterScene('lake', { biome, groundAt, seed })
//   const view = await buildWaterScene(P, { quality, wind, seed })
//   scene.add(view.group); every frame: view.update(seconds, { rain, wind, sky }); view.dispose()
//   view.water → the Water Kit view (setLook / setReflections / setWaves, splash, float); view.plan → the shore dressing
import * as THREE from 'three';
import { makeForest } from '../../treekit/js/kit.js';
import { buildProps, loadKitTextures } from './build.js';
import { planRiverBank } from './rivers.js';
import { bankMaterial, buildRiverPreview } from './river-draw.js';
import { createWaterWorld, createWaterView } from '../../waterkit/js/kit.js';

/** Points every `step` metres along a path (a closed path's last point is its first). */
function resample(path, step) {
  const pts = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, z0] = path[i], [x1, z1] = path[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < n; k++) pts.push([x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n]);
  }
  pts.push(path.at(-1).slice());
  return pts;
}

/**
 * The shore ribbon: rows along the shore line, columns across it. Each point carries (metres from the water line —
 * negative under the water —, metres along) for the bank material. A track (sh.track = half width) is water-free:
 * its middle is the "bed" (the track's own ground) and both edges fade into the land.
 */
function shoreRibbon(sh, groundAt, step = 1.2) {
  const pts = resample(sh.path, step), rows = pts.length, closed = !!sh.closed;
  const ds = sh.track != null
    ? [-(sh.track + sh.outer), -(sh.track + sh.outer * 0.55), -(sh.track + 0.25), -sh.track, -sh.track * 0.5, 0, sh.track * 0.5, sh.track, sh.track + 0.25, sh.track + sh.outer * 0.55, sh.track + sh.outer]
    : [-sh.inner, -sh.inner * 0.6, -sh.inner * 0.32, -Math.min(2.5, sh.inner * 0.2), -0.8, -0.2, 0, 0.3, 1, sh.outer * 0.35, sh.outer * 0.7, sh.outer];
  const cols = ds.length, pos = new Float32Array(rows * cols * 3), aD = new Float32Array(rows * cols * 2), idx = [];
  let s = 0;
  for (let r = 0; r < rows; r++) {
    const a = closed && r === 0 ? pts[rows - 2] : pts[Math.max(0, r - 1)], b = closed && r === rows - 1 ? pts[1] : pts[Math.min(rows - 1, r + 1)];
    const dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / dl, nz = (b[0] - a[0]) / dl;
    if (r) s += Math.hypot(pts[r][0] - pts[r - 1][0], pts[r][1] - pts[r - 1][1]);
    for (let c = 0; c < cols; c++) {
      const d = ds[c], lat = sh.track != null ? d : -d * sh.waterSide, x = pts[r][0] + nx * lat, z = pts[r][1] + nz * lat, o = r * cols + c;
      pos.set([x, groundAt(x, z) + (sh.track != null ? 0.05 : 0.03), z], o * 3);   // (a track: a little higher, over the coarser biome ground)
      aD.set([sh.track != null ? Math.abs(d) - sh.track : d, s], o * 2);
    }
  }
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.BufferAttribute(aD, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  const nrm = g.getAttribute('normal'); let ny = 0; for (let i = 0; i < nrm.count; i++) ny += nrm.getY(i);
  if (ny < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  g.computeBoundingSphere();
  return g;
}

/** Draw a planned water scene. See the header. */
export async function buildWaterScene(P, { quality = 'medium', wind = null, seed = 1, density = 1 } = {}) {
  if (P.kind === 'river') {
    const v = await buildRiverPreview({ path: P.river.path, width: P.river.width, style: P.riverStyle, biome: P.biome, groundAt: P.groundAt, near: P.river.near, quality, wind, seed, density });
    return Object.assign(v, { kind: 'river', scene: P, view: v.water });
  }
  await loadKitTextures();
  const group = new THREE.Group(); group.name = 'water scene ' + P.id;
  // the shore ground
  const geo = shoreRibbon(P.shore, P.groundAt);
  const shore = new THREE.Mesh(geo, bankMaterial(P.shore.look)); shore.receiveShadow = true; shore.renderOrder = 1; shore.name = 'shore ground';
  group.add(shore);
  // the water (Water Kit): the planned bodies in the biome's style
  const world = createWaterWorld({ groundAt: P.groundAt });
  for (const b of P.bodies) world.add(b);
  const water = createWaterView(world, { quality, seed });
  group.add(water.group);
  // the shore dressing
  const B = P.bank;
  const plan = planRiverBank({ style: B.style, biome: P.biome, path: B.path, width: B.width, seed, groundAt: P.groundAt, waterAt: B.waterAt || null, sides: B.sides, density });
  const props = buildProps(plan.items, { quality, wind });
  group.add(props.group);
  let ferns = null;
  if (plan.shrubs.length) { ferns = await makeForest(plan.shrubs, { quality, wind, season: 'summer' }); group.add(ferns.group); }
  let lastT = null;
  return {
    group, plan, scene: P, kind: P.kind, style: P.style, water, view: water,
    update(t, { rain = null, wind = null, sky = null } = {}) { const dt = lastT == null ? 0 : Math.max(0, t - lastT); lastT = t; water.update(dt, { t, rain, wind, sky }); },
    dispose() { group.removeFromParent(); geo.dispose(); shore.material.dispose(); water.dispose(); props.dispose(); ferns?.dispose?.(); },
  };
}
