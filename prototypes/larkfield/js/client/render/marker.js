// Larkfield — the tile marker (PLAN §1 "the tile you'll hit is outlined before you swing", §3.6; Lead L2). A crisp
// one-tile square ring on the ground (pale when the action can happen, rust red with a cross-hatch when it can't), and
// a dotted run along the row while the context button is held (hold-to-row). The action label beside it ("E Water")
// is HTML in the HUD, placed with renderer.screenOf(marker.labelAt).
//
//   const mk = createMarker(scene)
//   mk.set({ tile: [i, j], centre: [x, z], y, ok, row: [[x, z] …] } | null)      from the sim's me.act (s.d)
//   mk.update(t) · mk.labelAt → [x, y, z] (just right of the tile)
import * as THREE from 'three';

function ringGeometry(inner = 0.42, outer = 0.5) {
  const s = new THREE.Shape();
  s.moveTo(-outer, -outer); s.lineTo(outer, -outer); s.lineTo(outer, outer); s.lineTo(-outer, outer); s.lineTo(-outer, -outer);
  const h = new THREE.Path(); h.moveTo(-inner, -inner); h.lineTo(-inner, inner); h.lineTo(inner, inner); h.lineTo(inner, -inner); h.lineTo(-inner, -inner);
  s.holes.push(h);
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
}

export function createMarker(scene) {
  const okCol = new THREE.Color('#f4eedc'), noCol = new THREE.Color('#d06a3a');
  const mat = new THREE.MeshBasicMaterial({ color: okCol, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, fog: false });
  mat.userData.bsSkip = true;
  const ring = new THREE.Mesh(ringGeometry(), mat); ring.name = 'tile marker'; ring.renderOrder = 6; ring.visible = false;
  const crossMat = mat.clone(); crossMat.color.copy(noCol);
  const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.08).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), crossMat);
  cross.add(new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.08).rotateX(-Math.PI / 2).rotateY(-Math.PI / 4), crossMat));
  ring.add(cross);
  const dotMat = mat.clone(); dotMat.transparent = true; dotMat.opacity = 0.85;
  const dots = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.16).rotateX(-Math.PI / 2), dotMat, 32);
  dots.count = 0; dots.name = 'row marker'; dots.renderOrder = 6; dots.frustumCulled = false;
  scene.add(ring, dots);
  const labelAt = [0, 0, 0], m4 = new THREE.Matrix4();
  let cur = null;
  return {
    ring, get labelAt() { return labelAt; }, get target() { return cur; },
    set(m) {
      cur = m;
      ring.visible = !!m;
      if (!m) { dots.count = 0; return; }
      ring.position.set(m.centre[0], (m.y ?? 0) + 0.03, m.centre[1]);
      mat.color.copy(m.ok === false ? noCol : okCol);
      cross.visible = m.ok === false;
      labelAt[0] = m.centre[0] + 0.7; labelAt[1] = m.y ?? 0; labelAt[2] = m.centre[1];
      const row = m.row || [];
      row.slice(0, 32).forEach(([x, z], i) => dots.setMatrixAt(i, m4.makeTranslation(x, (m.y ?? 0) + 0.03, z)));
      dots.count = Math.min(32, row.length); dots.instanceMatrix.needsUpdate = true;
    },
    update(t) {
      if (!cur) return;
      const k = 0.5 + 0.5 * Math.sin(t * 5);                      // a gentle breath so it reads as "the next tile"
      ring.scale.setScalar(1 + 0.04 * k);
    },
  };
}
