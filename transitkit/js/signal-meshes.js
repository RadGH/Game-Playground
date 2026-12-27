// Transit Kit — signals and the block overlay drawn (three.js, THREE passed in).
//   const S = createSignalLayer(THREE, parent, railNet)   S.update(ops.signalState(), ops.blockState(), { showBlocks })
// Each signal (R6, full size): a galvanised mast with a ladder on the right of its track, a round black target with a
// hooded lens lit red / yellow / green with a soft glow around it; chain signals carry a blue band. The overlay draws every track piece in its block's colour: free = its own pale colour, reserved =
// amber, occupied = red.
import { TRACK_OFFSET } from './runner.js';

export function createSignalLayer(THREE, parent, R) {
  const group = new THREE.Group(); group.name = 'transitkit-signals';
  parent.add(group);
  const graph = R.graph, sigs = R.signals();
  const T = 1 / 16;      // a metre in tiles
  // a lineside signal at full size: a 5.5 m galvanised mast with a ladder, a round black target 0.9 m across with a
  // hooded 8-inch lens, a glow around the lit lens (so it reads from the overview), a blue band on chain signals
  const mastGeo = new THREE.CylinderGeometry(0.09 * T, 0.13 * T, 5.5 * T, 8); mastGeo.translate(0, 2.75 * T, 0);
  const footGeo = new THREE.BoxGeometry(0.7 * T, 0.5 * T, 0.7 * T); footGeo.translate(0, 0.25 * T, 0);
  const ladderGeo = new THREE.BoxGeometry(0.04 * T, 4.4 * T, 0.42 * T); ladderGeo.translate(-0.16 * T, 2.6 * T, 0);
  const headGeo = new THREE.CylinderGeometry(0.45 * T, 0.45 * T, 0.12 * T, 20).rotateZ(Math.PI / 2);
  const hoodGeo = new THREE.CylinderGeometry(0.16 * T, 0.16 * T, 0.34 * T, 14, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2);
  const bandGeo = new THREE.CylinderGeometry(0.15 * T, 0.15 * T, 0.4 * T, 10);
  const lensGeo = new THREE.CircleGeometry(0.13 * T, 16);
  const mk = (geo, mat, n, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n; m.castShadow = shadow; group.add(m); return m; };
  const steel = new THREE.MeshStandardMaterial({ color: 0xb2b7ba, roughness: 0.5, metalness: 0.3 });
  const masts = mk(mastGeo, steel, sigs.length), feet = mk(footGeo, new THREE.MeshStandardMaterial({ color: 0x9a9893, roughness: 0.9 }), sigs.length), ladders = mk(ladderGeo, steel, sigs.length);
  const heads = mk(headGeo, new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.55 }), sigs.length);
  const hoods = mk(hoodGeo, new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.55, side: THREE.DoubleSide }), sigs.length);
  const chains = sigs.filter(s => s.kind === 'chain');
  const bands = mk(bandGeo, new THREE.MeshStandardMaterial({ color: 0x2f74d8, roughness: 0.4 }), chains.length);
  const lenses = mk(lensGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), sigs.length, false);
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
  // the glows are points (they face the camera from any angle, the overview included)
  const gPos = new Float32Array(sigs.length * 3), gCol = new Float32Array(sigs.length * 3);
  const gGeo = new THREE.BufferGeometry(); gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3)); gGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3));
  const glows = new THREE.Points(gGeo, new THREE.PointsMaterial({ map: glowTex, size: 16, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  glows.renderOrder = 11; glows.frustumCulled = false; group.add(glows);

  const O = new THREE.Object3D();
  const where = new Map();
  sigs.forEach((g, i) => {
    const p = graph.pointAt(g.edge, g.s), h = g.dir > 0 ? p.heading : p.heading + Math.PI;
    const side = TRACK_OFFSET + 0.2;                                   // right of the track it protects, clear of the cars
    const x = p.x - Math.sin(h) * side, z = p.z + Math.cos(h) * side;
    where.set(g.id, i);
    O.position.set(x, p.y, z); O.rotation.set(0, -h, 0); O.updateMatrix(); masts.setMatrixAt(i, O.matrix); feet.setMatrixAt(i, O.matrix); ladders.setMatrixAt(i, O.matrix);
    // the target faces oncoming trains (looking back along the track): its disc's axis along the track
    const fx = -Math.cos(h), fz = -Math.sin(h), hy = p.y + 5.2 * T;
    O.position.set(x, hy, z); O.rotation.set(0, -h, 0); O.updateMatrix(); heads.setMatrixAt(i, O.matrix);
    O.position.set(x + fx * 0.2 * T, hy, z + fz * 0.2 * T); O.updateMatrix(); hoods.setMatrixAt(i, O.matrix);
    O.position.set(x + fx * 0.07 * T, hy, z + fz * 0.07 * T); O.rotation.set(0, -h - Math.PI / 2, 0); O.updateMatrix(); lenses.setMatrixAt(i, O.matrix);
    gPos.set([x + fx * 0.12 * T, hy, z + fz * 0.12 * T], i * 3);
    lenses.setColorAt(i, new THREE.Color(0.1, 0.1, 0.1));
  });
  chains.forEach((g, k) => { const i = where.get(g.id); masts.getMatrixAt(i, O.matrix); O.matrix.decompose(O.position, O.quaternion, O.scale); O.position.y += 4.2 * T; O.updateMatrix(); bands.setMatrixAt(k, O.matrix); });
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
        const cx = p.x - Math.sin(h) * TRACK_OFFSET, cz = p.z + Math.cos(h) * TRACK_OFFSET, w = 0.06;
        pos.push(cx - Math.sin(h) * w, p.y + 0.03, cz + Math.cos(h) * w, cx + Math.sin(h) * w, p.y + 0.03, cz - Math.cos(h) * w);
        col.push(1, 1, 1, 1, 1, 1);
        if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2, a, a + 3, a + 1, a, a + 2, a + 3); }
      }
    }
    ranges.push([b.id, start, pos.length / 3 - start]);
  }
  const og = new THREE.BufferGeometry();
  og.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); og.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); og.setIndex(idx);
  const overlay = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  overlay.renderOrder = 10; overlay.name = 'block-overlay';
  group.add(overlay);
  const base = new Map(blocks.map((b, i) => [b.id, new THREE.Color().setHSL((0.45 + i * 0.618) % 1 * 0.55 + 0.4, 0.65, 0.55)]));   // free blocks: cool hues (amber / red stay for taken)
  const C = new THREE.Color();
  const RED = new THREE.Color(1, 0.12, 0.08), GREEN = new THREE.Color(0.15, 1, 0.45), YELLOW = new THREE.Color(1, 0.78, 0.1), BLUE = new THREE.Color(0.2, 0.5, 1), AMBER = new THREE.Color(1, 0.7, 0.1), OCC = new THREE.Color(0.95, 0.2, 0.15);
  function update(sigState, blockState, { showBlocks = true } = {}) {
    sigs.forEach((g, i) => { const s = sigState.get(g.id); C.copy(s === 'green' ? GREEN : s === 'yellow' ? YELLOW : s === 'blue' ? BLUE : RED).multiplyScalar(1.6); lenses.setColorAt(i, C); C.multiplyScalar(0.6); gCol.set([C.r, C.g, C.b], i * 3); });
    lenses.instanceColor.needsUpdate = true; gGeo.attributes.color.needsUpdate = true;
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
