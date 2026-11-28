// Oathwild — draws every bridge from its plan (js/world/bridge-plan.js: the same data the tests check against the
// walked deck, lessons rule 22). Owner report #129 (2026-11-25): "Bridge looks MVP. It is not even textured."
//
// 2026-11-28: the bridges are painted with the House Kit's Codex atlas (housekit/, the same painted wood, stone and
// cobbles as the town's houses) and built by the kit's builder: every board, beam, pile, arch stone, the arched body
// and the Kenney newel / lantern posts of one bridge are ONE mesh with the kit's one material (it was 4 materials and
// up to 4 meshes a bridge, with canvas-drawn textures). The plan is unchanged, so the walked deck is unchanged.
//
//   const bridges = createBridgeView({ T, tileGroup, quality })
//   bridges.stats   { bridges, meshes, triangles }      bridges.ready  (a promise: the kit is loaded and the bridges are in)
import * as THREE from 'three';
import { bridgePlan } from '../../world/bridge-plan.js';
import { loadHouseKit } from '../../../../../housekit/js/build.js';

// plan materials → House Kit looks (atlas squares) + the base tint each is multiplied by
const LOOK = { wood: ['timber', [0.74, 0.7, 0.66]], stone: ['stone', [0.7, 0.74, 0.8]], paving: ['cobbles', [0.8, 0.8, 0.82]] };   // weathered: greyer wood and cooler stone than the houses' (a river bridge, not a painted house front)
const hex = (rgb, t) => '#' + rgb.map(c => Math.round(Math.max(0, Math.min(1, c * (0.4 + 0.6 * t))) * 255).toString(16).padStart(2, '0')).join('');

/** A bridge plan → House Kit parts in the bridge's own frame (x across, z along, y world height). */
export function bridgeParts(plan, kitCells) {
  const out = [];
  for (const q of plan.parts) {
    const [m, rgb] = LOOK[q.mat] || LOOK.stone, t = hex(rgb, q.tint ?? 1), [sx, sy, sz] = q.size;
    if (q.shape === 'cyl') out.push({ s: 'cyl', m, t, rt: sx / 2 * 0.92, rb: sx / 2, h: sy, n: 9, p: q.at, r: q.rot || [0, 0, 0] });
    else out.push({ s: 'box', m, t, w: sx, h: sy, d: sz, p: q.at, r: q.rot || [0, 0, 0] });   // (plan rotations turn about one axis only, so the order is free)
  }
  if (plan.body) {
    // the arched body: its side profile [[z, y]…] stood up and pushed across x0..x1 (prism x → z, prism z → y)
    const b = plan.body, [m, rgb] = LOOK[b.mat] || LOOK.stone;
    out.push({ s: 'prism', m, t: hex(rgb, 1), pts: b.profile, h: b.x1 - b.x0, p: [(b.x0 + b.x1) / 2, 0, 0], r: [-Math.PI / 2, -Math.PI / 2, 0] });
  }
  for (const k of plan.kit) {
    const s = Array.isArray(k.scale) ? k.scale : [k.scale, k.scale, k.scale];
    out.push({ s: 'kit', kit: 'town', id: k.id, p: k.at, r: [0, k.yaw || 0, 0], sc: s, cells: kitCells });
  }
  return out;
}

export function createBridgeView({ T, tileGroup, quality = 'medium' }) {
  const stats = { bridges: 0, meshes: 0, triangles: 0 };
  const ready = (async () => {
    const kit = await loadHouseKit({ quality });
    for (const b of T.bridges) {
      if (b.kind !== 'bridge') continue;
      const plan = bridgePlan(T, b);
      const sink = kit.sink();
      kit.addParts(sink, bridgeParts(plan, kit.S.kitCells.town), { at: plan.frame.mid, facing: plan.frame.yaw });
      const mesh = new THREE.Mesh(sink.geometry(), kit.material);
      mesh.name = b.name || b.id; mesh.userData.bridge = true; mesh.castShadow = mesh.receiveShadow = true;
      tileGroup(plan.frame.mid[0], plan.frame.mid[1]).add(mesh);
      stats.bridges++; stats.meshes++; stats.triangles += sink.n;
    }
    if (kit.stats.missing.size) console.warn('bridges: kit pieces missing', [...kit.stats.missing]);
  })().catch(e => console.warn('bridges', e));
  return { stats, ready };
}
