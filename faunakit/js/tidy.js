// Fauna Kit — skin weight clean-up for auto-rigged four-legged models (three.js, works on a SkinnedMesh at load).
import * as THREE from 'three';

/**
 * Loose bits that bone heat tied to a leg (owner 2026-11-30: the saddled camel's "forwardmost tassel and the back one
 * jump around … attached to the left bone"): a point weighted to a leg but far outside that leg (further from the leg's
 * bones than 2.2 × the leg's own thickness) and above its knee is a saddle cloth, a tassel, a strap or a belly hair —
 * its leg weight moves to the body bone the leg hangs from (spine_3 for a fore leg, hips for a hind leg).
 * Works on the bind pose, once, at load. Returns how many points were moved.
 */
export function tidyLegWeights(mesh, rig) {
  const sk = mesh.skeleton; if (!sk || !rig?.legs) return 0;
  const g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const idx = n => sk.bones.findIndex(b => b.name === n || b.name === THREE.PropertyBinding.sanitizeNodeName(n));
  const bindPos = j => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[j].clone().invert()).applyMatrix4(mesh.bindMatrixInverse);
  const segDist = (p, a, b) => { const ab = _sub(b, a), t = Math.max(0, Math.min(1, _sub(p, a).dot(ab) / Math.max(1e-9, ab.lengthSq()))); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
  const _sub = (a, b) => a.clone().sub(b);
  let moved = 0;
  const p = new THREE.Vector3();
  // the legs, and the tail too (a saddle cloth's back corner was tied to the tail and flapped with it)
  const chains = Object.entries(rig.legs).map(([k, names]) => ({ k, names, body: k[1] === 'f' ? rig.spine[rig.spine.length - 1] : rig.hips }));
  if (rig.tail?.length >= 2) chains.push({ k: 'tail', names: rig.tail, body: rig.hips, tail: true });
  for (const { k, names, body: bodyName, tail } of chains) {
    const ids = names.map(idx); if (ids.some(i => i < 0)) continue;
    const body = idx(bodyName); if (body < 0) continue;
    const pts = ids.map(bindPos);
    const segs = []; for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i], pts[i + 1]]);
    const last = pts[pts.length - 1], prev = pts[pts.length - 2]; segs.push([last, last.clone().addScaledVector(_sub(last, prev), 0.45)]);
    const B = pts[1];
    const dist = q => Math.min(...segs.map(([a, b]) => segDist(q, a, b)));
    const legW = v => { let w = 0; for (let c = 0; c < 4; c++) if (ids.includes(si.getComponent(v, c))) w += sw.getComponent(v, c); return w; };
    // the leg's own thickness: points fully on the leg, below the knee
    const ds = [];
    for (let v = 0; v < pos.count; v++) { p.fromBufferAttribute(pos, v); if ((tail || p.y < B.y) && legW(v) > 0.8) ds.push(dist(p)); }
    if (ds.length < 8) continue;
    ds.sort((a, b) => a - b); const R = ds[Math.floor(ds.length * 0.85)];
    for (let v = 0; v < pos.count; v++) {
      if (legW(v) <= 0) continue;
      p.fromBufferAttribute(pos, v);
      if ((!tail && p.y < B.y) || dist(p) < R * 2.2) continue;
      // move this leg's weights to the body bone
      let add = 0;
      for (let c = 0; c < 4; c++) if (ids.includes(si.getComponent(v, c))) { add += sw.getComponent(v, c); sw.setComponent(v, c, 0); }
      let put = false;
      for (let c = 0; c < 4 && !put; c++) if (si.getComponent(v, c) === body) { sw.setComponent(v, c, sw.getComponent(v, c) + add); put = true; }
      for (let c = 0; c < 4 && !put; c++) if (sw.getComponent(v, c) === 0) { si.setComponent(v, c, body); sw.setComponent(v, c, add); put = true; }
      moved++;
    }
  }
  if (moved) { si.needsUpdate = true; sw.needsUpdate = true; }
  return moved;
}
