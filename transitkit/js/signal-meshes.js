// Transit Kit — signals and the block overlay drawn (three.js, THREE passed in).
//   const S = createSignalLayer(THREE, parent, railNet)   S.update(ops.signalState(), ops.blockState(), { showBlocks })
// Each signal: a grey mast on the right of its track, a black head with one lens (red / green); chain signals carry
// a blue band. The overlay draws every track piece in its block's colour: free = its own pale colour, reserved =
// amber, occupied = red.
import { TRACK_OFFSET } from './runner.js';

export function createSignalLayer(THREE, parent, R) {
  const group = new THREE.Group(); group.name = 'transitkit-signals';
  parent.add(group);
  const graph = R.graph, sigs = R.signals();
  const T = 1 / 16;      // a metre in tiles
  const mastGeo = new THREE.CylinderGeometry(0.09 * T, 0.12 * T, 4.2 * T, 8);
  mastGeo.translate(0, 2.1 * T, 0);
  const headGeo = new THREE.BoxGeometry(0.5 * T, 0.9 * T, 0.38 * T);
  const bandGeo = new THREE.CylinderGeometry(0.14 * T, 0.14 * T, 0.35 * T, 8);
  const lensGeo = new THREE.CircleGeometry(0.17 * T, 12);
  const mk = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n; m.castShadow = true; group.add(m); return m; };
  const masts = mk(mastGeo, new THREE.MeshStandardMaterial({ color: 0x8a8f93, roughness: 0.5, metalness: 0.5 }), sigs.length);
  const heads = mk(headGeo, new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.6 }), sigs.length);
  const chains = sigs.filter(s => s.kind === 'chain');
  const bands = mk(bandGeo, new THREE.MeshStandardMaterial({ color: 0x2f74d8, roughness: 0.4 }), chains.length);
  const lenses = mk(lensGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), sigs.length);
  lenses.castShadow = false;
  const O = new THREE.Object3D();
  const where = new Map();
  sigs.forEach((g, i) => {
    const p = graph.pointAt(g.edge, g.s), h = g.dir > 0 ? p.heading : p.heading + Math.PI;
    const side = TRACK_OFFSET + 0.16;                                  // right of the track it protects
    const x = p.x - Math.sin(h) * side, z = p.z + Math.cos(h) * side;
    where.set(g.id, i);
    O.position.set(x, p.y, z); O.rotation.set(0, -h, 0); O.updateMatrix(); masts.setMatrixAt(i, O.matrix);
    O.position.set(x, p.y + 4.4 * T, z); O.updateMatrix(); heads.setMatrixAt(i, O.matrix);
    // the lens faces oncoming trains (looking back along the track)
    O.position.set(x - Math.cos(h) * 0.2 * T, p.y + 4.6 * T, z - Math.sin(h) * 0.2 * T); O.rotation.set(0, -h - Math.PI / 2, 0); O.updateMatrix(); lenses.setMatrixAt(i, O.matrix);
    lenses.setColorAt(i, new THREE.Color(0.1, 0.1, 0.1));
  });
  chains.forEach((g, k) => { const i = where.get(g.id); masts.getMatrixAt(i, O.matrix); O.matrix.decompose(O.position, O.quaternion, O.scale); O.position.y += 3.2 * T; O.updateMatrix(); bands.setMatrixAt(k, O.matrix); });
  // block overlay: a strip per track piece, coloured per block
  const blocks = R.blocks(), pos = [], col = [], idx = [], ranges = [];
  const sigsOn = new Map();
  for (const g of sigs) { const k = g.edge + (g.dir > 0 ? '+' : '-'); if (!sigsOn.has(k)) sigsOn.set(k, []); sigsOn.get(k).push(g.s); }
  for (const b of blocks) {
    const start = pos.length / 3;
    for (const pc of b.pieces) {
      const [tk, kk] = pc.split(':'), dir = tk.endsWith('+') ? 1 : -1, edge = tk.slice(0, -1), e = graph.edge(edge), k = +kk;
      if (!e) continue;
      const cuts = (sigsOn.get(tk) || []).slice().sort((a, b2) => dir > 0 ? a - b2 : b2 - a);
      const from = k === 0 ? (dir > 0 ? 0 : e.length) : cuts[k - 1], to = k >= cuts.length ? (dir > 0 ? e.length : 0) : cuts[k];
      const n = Math.max(2, Math.ceil(Math.abs(to - from) / 0.25) + 1), base = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const s = from + (to - from) * i / (n - 1), p = graph.pointAt(edge, s), h = dir > 0 ? p.heading : p.heading + Math.PI;
        const cx = p.x - Math.sin(h) * TRACK_OFFSET, cz = p.z + Math.cos(h) * TRACK_OFFSET, w = 0.035;
        pos.push(cx - Math.sin(h) * w, p.y + 0.014, cz + Math.cos(h) * w, cx + Math.sin(h) * w, p.y + 0.014, cz - Math.cos(h) * w);
        col.push(1, 1, 1, 1, 1, 1);
        if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2, a, a + 3, a + 1, a, a + 2, a + 3); }
      }
    }
    ranges.push([b.id, start, pos.length / 3 - start]);
  }
  const og = new THREE.BufferGeometry();
  og.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); og.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); og.setIndex(idx);
  const overlay = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  overlay.renderOrder = 10; overlay.name = 'block-overlay';
  group.add(overlay);
  const base = new Map(blocks.map((b, i) => [b.id, new THREE.Color().setHSL((i * 0.618) % 1, 0.45, 0.62)]));
  const C = new THREE.Color();
  const RED = new THREE.Color(1, 0.12, 0.08), GREEN = new THREE.Color(0.15, 1, 0.45), AMBER = new THREE.Color(1, 0.7, 0.1), OCC = new THREE.Color(0.95, 0.2, 0.15);
  function update(sigState, blockState, { showBlocks = true } = {}) {
    sigs.forEach((g, i) => { const s = sigState.get(g.id); C.copy(s === 'green' ? GREEN : RED).multiplyScalar(1.6); lenses.setColorAt(i, C); });
    lenses.instanceColor.needsUpdate = true;
    overlay.visible = showBlocks;
    if (!showBlocks) return;
    const c = og.attributes.color;
    for (const [id, start, n] of ranges) {
      const st = blockState.get(id);
      C.copy(st?.occupied ? OCC : st?.by ? AMBER : base.get(id));
      for (let i = 0; i < n; i++) c.setXYZ(start + i, C.r, C.g, C.b);
    }
    c.needsUpdate = true;
  }
  return { group, update, overlay };
}
