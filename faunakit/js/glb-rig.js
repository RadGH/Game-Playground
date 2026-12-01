// Fauna Kit — read a GLB's skeleton without three.js (pure, node or browser): every node's rest position in the model's
// own space, so a test (or a loader) can check a rig before it is drawn: which way the head points, which feet are
// front / back / left / right, how long each leg bone is.
//   const bones = glbJoints(arrayBuffer)   → Map(name → [x, y, z])   (names as written in the file)
//   rigFacing(bones, rig)                  → { forward: +1 | -1, head, hips, legs: { lf: { top, mid, end }, … }, problems: [] }
function mat(t = [0, 0, 0], r = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = r, x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
function mul(a, b) {   // column-major 4×4: a · b
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

export function glbJson(buf) {
  const b = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const len = dv.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + len)));
}

export function glbJoints(buf) {
  const j = glbJson(buf), out = new Map();
  const parent = new Map();
  j.nodes.forEach((n, i) => (n.children || []).forEach(c => parent.set(c, i)));
  const world = new Map();
  const W = i => {
    if (world.has(i)) return world.get(i);
    const n = j.nodes[i];
    const local = n.matrix || mat(n.translation, n.rotation, n.scale);
    const m = parent.has(i) ? mul(W(parent.get(i)), local) : local;
    world.set(i, m); return m;
  };
  j.nodes.forEach((n, i) => { if (n.name) { const m = W(i); out.set(n.name, [m[12], m[13], m[14]]); } });
  return out;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = a => Math.hypot(a[0], a[1], a[2]);

/** Which way does the rig face, and does each leg sit where its name says? */
export function rigFacing(bones, rig) {
  const get = n => bones.get(n) || bones.get(String(n).replace(/[.:/[\]]/g, ''));
  const problems = [];
  const head = get(rig.head), hips = get(rig.hips);
  if (!head || !hips) return { forward: 1, problems: ['head or hips missing'] };
  const legs = {};
  for (const [k, names] of Object.entries(rig.legs)) {
    let [top, mid, end] = names.map(get);
    if (names.length === 2 && top && mid) { end = mid; mid = top.map((v, i) => (v + end[i]) / 2); }   // a one-bone leg
    if (!top || !mid || !end) { problems.push(`${k}: bone missing`); continue; }
    legs[k] = { top, mid, end, l1: len(sub(mid, top)), l2: len(sub(end, mid)) };
  }
  // the head's side of the hips is forward; fore feet must be on that side of the hind feet
  const forward = Math.sign(head[2] - hips[2]) || 1;
  const fz = (legs.lf && legs.rf) ? (legs.lf.end[2] + legs.rf.end[2]) / 2 : null, hz = (legs.lh && legs.rh) ? (legs.lh.end[2] + legs.rh.end[2]) / 2 : null;
  if (fz != null && hz != null && Math.sign(fz - hz) !== forward) problems.push('fore feet are behind the hind feet');
  const lx = legs.lf && legs.rf ? legs.lf.end[0] - legs.rf.end[0] : 0;
  // facing +Z the animal's left is +X; facing −Z its left is −X
  if (lx && Math.sign(lx) !== forward) problems.push('left and right legs are swapped');
  for (const [k, l] of Object.entries(legs)) if (l.l1 < 1e-4 || l.l2 < 1e-4) problems.push(`${k}: a leg bone has no length`);
  return { forward, head, hips, legs, problems };
}
