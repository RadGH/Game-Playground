// Kestrel kit, batch 5 — measurements shared by tests/batch5.test.js and the tools: how a worn item fills its gear icon,
// how far apart the legs are sitting cross-legged, where both fists are on a two-handed tool, how low a cape gets.
import * as THREE from 'three';
import { createKestrelCharacter } from '../js/kestrel.js';
import { kestrelLookFromChibi } from '../js/from-chibi.js';
import { KESTREL_ICON_FRAMES, aimIcon } from '../js/icon-frames.js';
import { skin } from './clothes-check.js';

/** The icons' mannequin (prototypes/thousandvale/js/client/ui/item-icons.js armourShot): one ash colour, bald, plain clothes. */
export const MANNEQUIN = '#b9b2a6';
export function mannequinAvatar(parts = {}) {
  const a = {
    body: { height: 0.5, width: 0.5, skin: MANNEQUIN, race: 'human' }, hair: { id: 'bald', color: '#3a2417' }, facialHair: { id: 'none' }, extras: { id: 'none' },
    hat: { id: 'none' }, cape: { id: 'none' }, decor: { id: 'none' }, held: { id: 'none' }, offhand: { id: 'none' },
    top: { id: 'tunic', color: MANNEQUIN }, bottom: { id: 'pants', color: MANNEQUIN }, shoes: { id: 'boots', color: MANNEQUIN },
  };
  for (const [k, v] of Object.entries(parts)) a[k] = structuredClone(v);
  return a;
}
export async function mannequin(parts) {
  const look = kestrelLookFromChibi(mannequinAvatar(parts)); look.mannequin = true;
  const a = await createKestrelCharacter(look, { anims: ['idle'] });
  a.setAnim('idle', 0); for (let i = 0; i < 4; i++) a.update(0.15);
  a.group.updateMatrixWorld(true);
  return a;
}
/** Posed (skinned) positions of every vertex of an actor's LOD 0 mesh. */
export function posed(a) {
  const mesh = a.group.getObjectByName('kestrel-lod0'), g = mesh.geometry;
  const S = new Float32Array(g.attributes.position.count * 3);
  skin(mesh, S);
  return S;
}
/** The vertices of actor `a` (posed `Pa`) that the plain mannequin (`b`, posed `Pb`) does not have, by place (2 mm) and
 *  colour: the item. */
export function itemVertices(a, Pa, b, Pb) {
  const ca = a.group.getObjectByName('kestrel-lod0').geometry.attributes.color.array, cb = b.group.getObjectByName('kestrel-lod0').geometry.attributes.color.array;
  const key = (P, C, i) => `${Math.round(P[i] / 0.002)},${Math.round(P[i + 1] / 0.002)},${Math.round(P[i + 2] / 0.002)},${Math.round(C[i] * 40)},${Math.round(C[i + 1] * 40)},${Math.round(C[i + 2] * 40)}`;
  const base = new Set();
  for (let i = 0; i < Pb.length; i += 3) base.add(key(Pb, cb, i));
  const out = [];
  for (let i = 0; i < Pa.length; i += 3) if (!base.has(key(Pa, ca, i))) out.push(new THREE.Vector3(Pa[i], Pa[i + 1], Pa[i + 2]));
  return out;
}
/**
 * How the item fills its icon: the camera the icon uses (KESTREL_ICON_FRAMES[frame], aimIcon, fov 26), the item's
 * vertices projected → { span (the larger side of its box, 1 = the whole icon), centre [x, y] (-1..1), clipped (share
 * of its vertices outside the picture) }.
 */
export function iconFill(a, verts, frame) {
  const F = KESTREL_ICON_FRAMES[frame], H = a.metrics().height, cam = new THREE.PerspectiveCamera(26, 1, 0.01, 100);
  const target = new THREE.Vector3(), v = new THREE.Vector3(); let n = 0;
  for (const b of F.bones) { const bone = a.parts[b]; if (bone) { bone.getWorldPosition(v); target.add(v); n++; } }
  target.multiplyScalar(1 / n); target.y += H * F.lift; target.z += H * (F.fwd || 0);
  aimIcon(cam, target, H * F.radius, F.yaw, F.pitch ?? 0.12);
  cam.updateMatrixWorld(true);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, out = 0;
  for (const p of verts) {
    v.copy(p).project(cam);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) out++;
    const x = Math.max(-1, Math.min(1, v.x)), y = Math.max(-1, Math.min(1, v.y));
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { span: Math.max(x1 - x0, y1 - y0) / 2, centre: [(x0 + x1) / 2, (y0 + y1) / 2], clipped: out / Math.max(1, verts.length), box: [x0, y0, x1, y1].map(z => +z.toFixed(2)), n: verts.length };
}

/** Closest distance between segments p1q1 and p2q2. */
export function segDist(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}

const LEG_BONES = ['leg', 'knee', 'foot', 'toe'], SEG = ['thigh', 'shin', 'foot', 'toe'];
/**
 * Do the two legs go through each other in the actor's current pose? Each leg is its bone chain (hip → knee → ankle →
 * toe) with a radius per segment taken from the bind mesh (the 95th percentile of the vertices that hang on that bone,
 * trousers and boots included). Every vertex of one leg (below the groin) is measured against the other leg's posed
 * segments: `depth` = how far inside the other leg's radius it is. → { count (vertices > tol inside), worst (m) }.
 */
export function legsThrough(a, S, tol = 0.01, PCT = 0.75) {
  const mesh = a.group.getObjectByName('kestrel-lod0'), g = mesh.geometry, B = mesh.geometry.attributes.position.array;
  const si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, bones = a.skeleton.bones, names = bones.map(b => b.name);
  const scale = a.group.getObjectByName('kestrel-body').scale.x;
  const side = {}, idx = {};
  for (const s of ['L', 'R']) LEG_BONES.forEach((b, j) => { idx[names.indexOf(b + s)] = [s, j]; });
  const W = n => new THREE.Vector3(...bones[names.indexOf(n)].userData.world);
  const hipY = W('legL').y;
  // which leg bone each vertex hangs on most
  const n = B.length / 3, dom = new Int8Array(n).fill(-1), domS = new Array(n);
  for (let v = 0; v < n; v++) {
    let best = 0, bi = -1;
    for (let k = 0; k < 4; k++) { const w = sw[v * 4 + k]; if (w > best) { best = w; bi = si[v * 4 + k]; } }
    if (best > 0.5 && idx[bi] && B[v * 3 + 1] < hipY - 0.12) { dom[v] = idx[bi][1]; domS[v] = idx[bi][0]; }
  }
  // bind radii per segment
  const radius = {};
  for (const s of ['L', 'R']) {
    const J = LEG_BONES.map(b => W(b + s));
    radius[s] = [0, 1, 2].map(j => {
      const ds = []; const v3 = new THREE.Vector3();
      for (let v = 0; v < n; v++) if (domS[v] === s && dom[v] === j) { v3.set(B[v * 3], B[v * 3 + 1], B[v * 3 + 2]); ds.push(segDist(v3, v3, J[j], J[j + 1])); }
      ds.sort((x, y) => x - y);
      return ds.length ? ds[Math.floor(ds.length * PCT)] : 0.05;
    });
  }
  // posed segments, in the same space as the skinned vertices (world: clothes-check.js skin() includes the holder's scale)
  const P = s => LEG_BONES.map(b => a.group.getObjectByName(b + s).getWorldPosition(new THREE.Vector3()));
  const J = { L: P('L'), R: P('R') };
  let count = 0, worst = 0; const v3 = new THREE.Vector3(), pairs = {};
  for (let v = 0; v < n; v++) {
    if (dom[v] < 0) continue;
    const other = domS[v] === 'L' ? 'R' : 'L';
    v3.set(S[v * 3], S[v * 3 + 1], S[v * 3 + 2]);
    for (let j = 0; j < 3; j++) {
      const d = radius[other][j] * scale - segDist(v3, v3, J[other][j], J[other][j + 1]);
      if (d > tol) { count++; if (d > worst) worst = d; const pk = SEG[dom[v]] + '>' + SEG[j]; pairs[pk] = Math.max(pairs[pk] || 0, +d.toFixed(3)); break; }
    }
  }
  return { count, worst, pairs, radius };
}
