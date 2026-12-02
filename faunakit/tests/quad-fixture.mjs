// A stick-figure four-legged body on our free rig's bone names (quad_rig), for node tests of js/gait.js and js/rider.js
// without loading a model: hips at 1.1 m, withers 1 m ahead, three-bone legs with the fore knee bending forward and the
// hind hock back. buildQuad(THREE) → { group, bones }.
export function buildQuad(THREE, { hip = 1.1, length = 1.0, width = 0.22 } = {}) {
  const B = (name, parent, x, y, z) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); parent.add(b); return b; };
  const group = new THREE.Group();
  const hips = B('hips', group, 0, hip, -length / 2);
  const s1 = B('spine_1', hips, 0, 0.02, length / 3), s2 = B('spine_2', s1, 0, 0.02, length / 3), s3 = B('spine_3', s2, 0, 0, length / 3);
  const neck = B('neck', s3, 0, 0.2, 0.15); B('head', neck, 0, 0.3, 0.2);
  let t = hips; for (let i = 1; i <= 4; i++) t = B('tail_' + i, t, 0, i === 1 ? 0 : -0.06, -0.12);
  const leg = (side, end, parent, z, fore) => {
    const x = side === 'l' ? width : -width, top = parent.getWorldPosition(new THREE.Vector3()).y;
    const knee = (fore ? 0.04 : -0.08);
    const a = B(`leg_${end}${side}_1`, parent, x, -0.04, z);
    const b = B(`leg_${end}${side}_2`, a, 0, -(top - 0.04) * 0.5, knee);
    B(`leg_${end}${side}_3`, b, 0, -(top - 0.04) * 0.5 + 0.08, -knee);
  };
  group.updateMatrixWorld(true);
  leg('l', 'f', s3, 0, true); leg('r', 'f', s3, 0, true); leg('l', 'b', hips, 0, false); leg('r', 'b', hips, 0, false);
  group.updateMatrixWorld(true);
  return { group };
}
