// Crownmarch — R9: every machine drawn instanced (the late ages bring crowds of tanks, guns, walkers and aircraft: one
// Vehicle Kit model per unit was 3–9 draws each). One prototype per look (model + swatch + marks); its still parts (body,
// wheels, marks on the body) merged into ONE instanced mesh, each moving part (a turret, rotors, legs) one instanced mesh
// of its own, posed per unit through the prototype (the kit's animateModel on the shared prototype, set back to rest for
// each unit, so every unit keeps its own rotor angle and stride). So a kind on screen costs 1 + its moving parts draws,
// however many there are.
//
//   const MC = createMachines({ scene, M, quality, rows })
//   MC.update(dt, list)        list = the page's unit records (x, z, yaw, kind, dead, moving, fight…)
//   MC.handles(row)            true when this row is drawn here (draw 'vehicle', no ox team)
//   MC.stats() → { kinds, draws, instances, tris }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function createMachines({ scene, M, quality = 'medium', rows = {} }) {
  let vk = null, loading = null, failed = false;
  const root = new THREE.Group(); root.name = 'machines'; scene.add(root);
  const protos = new Map();             // look key → { model, still: InstancedMesh, movers: [{ node, mesh: InstancedMesh, src }], cap, n, rest: [[node, quaternion, position]] }
  const state = new Map();              // unit id → { spin, walk, lx, lz, aim, deadT }
  const _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
  const handles = K => !!K && K.draw === 'vehicle' && !K.oxen;
  const keyOf = K => `${K.vehicle}|${K.paint || ''}|${(K.marks || []).join(',')}`;
  const stats = { kinds: 0, draws: 0, instances: 0, tris: 0 };

  function load() {
    if (vk || failed) return !!vk;
    loading ||= import('../../../../vehiclekit/js/kit.js').then(m => { vk = m; }).catch(e => { failed = true; console.warn('crownmarch: no Vehicle Kit', e); });
    return false;
  }
  /** The prototype for a row's look (null while the kit loads, or for a model the kit does not have). */
  function proto(K) {
    const key = keyOf(K); let P = protos.get(key);
    if (P !== undefined) return P;
    if (!load()) return null;
    if (!vk.CATALOG?.[K.vehicle]) { protos.set(key, P = false); console.warn('crownmarch: the Vehicle Kit has no', K.vehicle); return P; }
    let model;
    try { model = vk.buildModel(K.vehicle, { paint: K.paint || undefined, trim: K.trim || undefined }); } catch (e) { protos.set(key, P = false); console.warn('crownmarch: the Vehicle Kit could not build', K.vehicle, e?.message || e); return P; }
    if (K.marks?.length) vk.setMarks(model, K.marks);
    model.updateMatrixWorld(true);
    const U = model.userData, moverNodes = new Set((U.movers || []).filter(m => m.node).map(m => m.node));
    const underMover = o => { for (let p = o; p && p !== model; p = p.parent) if (moverNodes.has(p)) return p; return null; };
    const shown = o => { for (let p = o; p && p !== model; p = p.parent) if (!p.visible) return false; return true; };
    const still = [], moving = new Map();          // mover node → [meshes under it]
    model.traverse(o => { if (!o.isMesh || !shown(o)) return; const n = underMover(o); if (n) { if (!moving.has(n)) moving.set(n, []); moving.get(n).push(o); } else still.push(o); });
    const geoOf = (list, rel = null) => {
      const inv = rel ? new THREE.Matrix4().copy(rel.matrixWorld).invert() : null;
      const gs = list.map(o => { const g = o.geometry.clone(); const mm = inv ? new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) : o.matrixWorld; g.applyMatrix4(mm); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; });
      return gs.length === 1 ? gs[0] : mergeGeometries(gs, false);
    };
    const mat = vk.vehicleMaterial(), cap = 64;
    const mk = g => { const im = new THREE.InstancedMesh(g, mat, cap); im.count = 0; im.frustumCulled = false; im.castShadow = quality === 'high'; im.receiveShadow = false; root.add(im); return im; };
    const stillGeo = still.length ? geoOf(still) : null;
    P = { model, key, cap, n: 0, still: stillGeo ? mk(stillGeo) : null, movers: [], rest: [], cycle: vk.modelSpec?.(K.vehicle)?.gait?.cycle || 3 };
    for (const [node, list] of moving) P.movers.push({ node, mesh: mk(geoOf(list, node)) });
    model.traverse(o => P.rest.push([o, o.quaternion.clone(), o.position.clone()]));
    // (far away — or on Low beyond 45 m — a machine's moving parts stand at rest: their matrices are kept, not posed per unit)
    for (const q of P.movers) q.rest = q.node.matrixWorld.clone();
    P.tris = [P.still, ...P.movers.map(q => q.mesh)].filter(Boolean).reduce((t, im) => t + (im.geometry.index ? im.geometry.index.count : im.geometry.attributes.position.count) / 3, 0);
    protos.set(key, P);
    return P;
  }
  /** More room in a prototype's instanced meshes (doubling). */
  function grow(P) {
    const cap = P.cap * 2, swap = im => { const n = new THREE.InstancedMesh(im.geometry, im.material, cap); n.count = 0; n.frustumCulled = false; n.castShadow = im.castShadow; root.add(n); im.removeFromParent(); im.dispose(); return n; };
    if (P.still) P.still = swap(P.still);
    for (const q of P.movers) q.mesh = swap(q.mesh);
    P.cap = cap;
  }

  const _cam = new THREE.Vector3();
  const near = quality === 'low' ? 45 : quality === 'medium' ? 90 : 160;
  function update(dt, list, camera = null) {
    if (camera) camera.getWorldPosition(_cam);
    for (const P of protos.values()) if (P) P.n = 0;
    const now = performance.now();
    for (const r of list) {
      if (!r || r.gone) continue;
      const K = rows[r.kind]; if (!handles(K)) continue;
      let st = state.get(r.id);
      if (!st) state.set(r.id, st = { spin: Math.random() * 6, walk: 0, lx: r.x, lz: r.z, deadT: 0 });
      if (r.dead) { st.deadT += dt; if (st.deadT > 3) continue; }
      const P = proto(K); if (!P) continue;
      if (P.n >= P.cap) grow(P);
      const d = Math.hypot(r.x - st.lx, r.z - st.lz); st.lx = r.x; st.lz = r.z;
      // rotors turn (slowing as a flyer falls); legs stride 2π per gait cycle of ground covered (the kit's rule)
      st.spin += dt * (r.dead ? 0.4 : 2.2); st.walk += d * 2 * Math.PI / (P.cycle || 3);
      // where it stands: on the ground (a hover tank a little above it), a flyer at its height (falling when shot down)
      const gy = M.walkY(r.x, r.z), fly = K.fly || 0, hover = K.hover || 0;
      const y = gy + hover + (fly ? fly * (r.dead ? Math.max(0, 1 - st.deadT / 2) : 1) + Math.sin(now / 900 + r.id) * 0.25 : 0) - (r.dead && !fly ? Math.min(1, st.deadT / 3) * 1.2 : 0);
      const sc = K.drawScale || 1;
      _q.setFromEuler(_e.set(r.dead && fly ? Math.min(0.9, st.deadT * 0.5) : 0, Math.PI - r.yaw, 0, 'YXZ'));
      _b.compose(_p.set(r.x, y, r.z), _q, _s.set(sc, sc, sc));
      const k = P.n++;
      if (P.still) P.still.setMatrixAt(k, _b);
      const close = !camera || (r.x - _cam.x) ** 2 + (r.z - _cam.z) ** 2 < near * near;
      if (P.movers.length && !close) for (const q of P.movers) { _m.multiplyMatrices(_b, q.rest); q.mesh.setMatrixAt(k, _m); }
      else if (P.movers.length) {
        // pose the shared prototype for this unit (rest first: every unit its own angles), then read each moving part
        for (const [o, q, p] of P.rest) { o.quaternion.copy(q); o.position.copy(p); }
        try { vk.animateModel(P.model, { spin: st.spin, walk: st.walk, aim: 0, roll: 0 }); } catch { /* a model without movers */ }
        P.model.updateMatrixWorld(true);
        for (const q of P.movers) { _m.multiplyMatrices(_b, q.node.matrixWorld); q.mesh.setMatrixAt(k, _m); }
      }
    }
    stats.kinds = 0; stats.draws = 0; stats.instances = 0; stats.tris = 0;
    for (const P of protos.values()) {
      if (!P) continue;
      for (const im of [P.still, ...P.movers.map(q => q.mesh)]) { if (!im) continue; im.count = P.n; im.instanceMatrix.needsUpdate = true; im.visible = P.n > 0; if (P.n) stats.draws++; }
      if (P.n) { stats.kinds++; stats.instances += P.n; stats.tris += P.n * P.tris; }
    }
    // (forget the units that left)
    if (state.size > 4 * list.length + 64) for (const id of state.keys()) if (!list.some(r => r && r.id === id)) state.delete(id);
  }

  return { root, update, handles: row => handles(row), stats: () => ({ ...stats }), protos, warm: K => proto(K) };
}
