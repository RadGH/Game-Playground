// Tabard hair layer (round 4, 2026-11-23). Its own mesh on the Head bone, built for THIS body's real head, with
// see-through strand edges, any colour, and swinging tails. Styles = the 25 Chibi 2.6 ids, tuned in data/hair.json.
//
//   createHair(ctx) → { set({id, color} | null), setHead(headItemId | null), update(dt), dispose(), ... }
//   ctx = { THREE, D, body, bones, root, group, bodyMesh, geosets, at }   (js/tabard.js passes it)
//
// HOW A HAIRDO IS BUILT
//   1. The head is measured once per body: from a point inside the skull, rays every 5° (up/down × around) find how
//      far the skin is (the body mesh + any face mesh, triangles the Head bone moves). That gives the scalp R(dir):
//      every hair point is asked of it, so hair hugs the man's and the woman's head alike and never sinks in.
//   2. A style (data/hair.json) is a list of pieces in head angles (θ from straight up, φ round from the face toward
//      the character's left, both in degrees; lengths in metres on a ~20 cm wide head, scaled to the head):
//        cap    a shell over the scalp down to a hairline (6 knots: front, temple, sideburn, ear, behind ear, nape),
//               its last band = ragged see-through tips; `lift` = volume (crown, front, side, back); `part`, `noise`
//        locks  painted strand cards that flow over the scalp then fall (fringe, side locks, swept tops)
//        spikes crossed tuft cards pointing out/up (spiky, mohawk, messy)
//        knot   a bun / top knot with a leather tie
//        fins   short curl fins standing off a curly cap (the fuzzy outline of curls)
//        tail   a SWINGING chain: ponytail, braid, loc, twin tails (core tube + crossed see-through cards)
//        sheet  a SWINGING curtain: long hair down the back (a small cloth pinned along the scalp)
//      Each piece may say `hat: 'drop'` (gone under a hat: buns, spikes, crown tails) or `hat: 'only'` (the tucked
//      alternative that appears only under a hat, e.g. a high ponytail becomes a low one).
//   3. All of it is ONE mesh, ONE material per colour (one shared 1024² texture painted in code, js/hair-paint.js):
//      one draw call. Swinging parts are rewritten on the CPU each frame from the physics points (js/cloth.js Verlet).
//
// HEADWEAR (data/items.json head items, `hair`: 'hide' | 'under' | 'keep'; old `hidesHair: true` = 'hide')
//   'under': the hat's model is measured the same way as the scalp (rays from inside the skull to the hat's inner
//   surface); every hair point the hat covers is pressed 4 mm inside it (never below the scalp), crown pieces drop,
//   'only' pieces appear, tails below the rim still swing. tests/qa-hair.mjs checks every style × head item × body.
import { hairCanvas, REGIONS, SIZE } from './hair-paint.js';
import { Verlet, bodyColliders, NECK_T } from './cloth.js';
import { markPainted } from '../../../shared/texfilter.js';
import { beardLandmarks, buildBeard, buildExtra, linRGB } from './beard.js';   // O15: beards with volume + hair extras

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const NT = 37, NP = 72;                       // scalp grid: θ 0..180 step 5°, φ -180..175 step 5°
let STYLES = null;
const shapeCache = new Map(), hatCache = new Map(), MATS = new Map();
// (2026-12-22, Crownmarch R12 phone pass) a worn head item's cache key by what it IS — its shape and its place on the Head
// bone — not by its geometry's id: every new character wears new copies of its helm, so the id never matched and the hat's
// ray grid (36 × 72 rays against every triangle: 60-250 ms of a 4× slowed phone) was cast again for every soldier built
const geoSigs = new WeakMap();
function geoSig(geo) {
  let s = geoSigs.get(geo); if (s) return s;
  const a = geo.attributes.position.array; let h = 2166136261;
  for (let i = 0; i < a.length; i++) { h ^= Math.round(a[i] * 1e4); h = Math.imul(h, 16777619); }
  s = a.length + ':' + (h >>> 0).toString(36) + ':' + (geo.index ? geo.index.count : 0); geoSigs.set(geo, s); return s;
}
const wornKey = worn => worn.map(w => geoSig(w.geo) + '@' + w.toBone.elements.map(e => Math.round(e * 1e4)).join(',')).join(';');
let TEX = null, loaderP = null;

/** The style table (data/hair.json), loaded once. */
/**
 * The back of the skull follows the head only (O12, 2026-12-05: on the woman's shaved styles a small triangle of skin
 * showed at the back of the crown). The hair shell and every head item ride the Head bone rigidly, but the skin at the
 * back of the skull carries a few % neck weight (the woman's 3–6 %), and in every clip that moved it up to 4.6 mm out
 * of the head's frame — through a buzz shell lying 5 mm over the bind-pose scalp. Here, once per body geometry: every
 * vertex in the back half of the head that is at least 60 % Head-weighted is ramped toward 100 % Head (full from 90 %),
 * the other weights scaled down to match. The face (front half, and the face layer over it) keeps its weights, so the
 * face layer can never part from the face. Safe to run more than once (a weight already at 1 stays 1).
 */
const rigidDone = new WeakSet();
export function rigidSkull(mesh) {
  const g = mesh?.geometry, si = g?.attributes.skinIndex, sw = g?.attributes.skinWeight;
  if (!si || !sw || rigidDone.has(g)) return 0;
  rigidDone.add(g);
  const hb = mesh.skeleton.bones.findIndex(b => b.name === 'Head'); if (hb < 0) return 0;
  const pos = g.attributes.position, W = new Float32Array(pos.count);
  let z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hb) W[i] += sw.getComponent(i, k);
    if (W[i] > 0.5) { const z = pos.getZ(i); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  }
  // the mesh's own frame is the bind pose (Y up, the face toward +Z): the back half of the head lies behind its middle
  const zc = (z0 + z1) / 2, smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    const w = W[i]; if (w < 0.6 || w >= 0.9999 || pos.getZ(i) > zc) continue;
    const w2 = w + (1 - w) * smooth((w - 0.6) / 0.3), f = (1 - w2) / (1 - w);
    for (let k = 0; k < 4; k++) sw.setComponent(i, k, si.getComponent(i, k) === hb ? sw.getComponent(i, k) / w * w2 : sw.getComponent(i, k) * f);
    n++;
  }
  sw.needsUpdate = true;
  return n;
}

export async function hairStyles(at) {
  if (!STYLES) STYLES = fetch(at('data/hair.json')).then(r => r.json());
  return STYLES;
}
/** O15: the beard styles + hair extras (data/beards.json), loaded once. */
let BEARD_DATA = null;
export async function beardStyles(at) {
  if (!BEARD_DATA) BEARD_DATA = fetch(at('data/beards.json')).then(r => r.json()).catch(() => ({ styles: {}, extras: {} }));
  return BEARD_DATA;
}
const FACE_DATA = new Map();
function faceData(at, body) {   // the face landmarks (models/<body>_face.json; js/face.js reads the same file)
  if (!FACE_DATA.has(body)) FACE_DATA.set(body, fetch(at(`models/${body}_face.json`)).then(r => r.json()).catch(() => null));
  return FACE_DATA.get(body);
}

// ------------------------------------------------------------------------------------------------ geometry helpers
function rayTri(o, d, a, b, c) {   // Möller–Trumbore, returns t or -1 (both faces)
  const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
  const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
  const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) return -1;
  const inv = 1 / det, tx = o[0] - a[0], ty = o[1] - a[1], tz = o[2] - a[2];
  const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) return -1;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (v < 0 || u + v > 1) return -1;
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}
const dirOf = (th, ph) => [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)];
/** A radial grid: for each direction from the origin, the farthest (or nearest) hit on the triangles. */
function radialGrid(tris, far) {
  const g = new Float32Array(NT * NP).fill(NaN), o = [0, 0, 0];
  // Each triangle's own cone as seen from the origin (its middle's direction and the cosine to its furthest corner): a ray
  // outside that cone cannot hit it, so only a handful of triangles are tested per ray (Far Wilds #351: 0.7-0.9 s frames
  // as townsfolk were dressed). Same hits as testing them all; a cone of 90 degrees or more is always tested.
  const n = tris.length / 9, cone = new Float32Array(n * 4);
  for (let t = 0; t < n; t++) {
    const k = t * 9, u = [];
    for (let c = 0; c < 9; c += 3) { const l = Math.hypot(tris[k + c], tris[k + c + 1], tris[k + c + 2]) || 1; u.push(tris[k + c] / l, tris[k + c + 1] / l, tris[k + c + 2] / l); }
    let x = u[0] + u[3] + u[6], y = u[1] + u[4] + u[7], z = u[2] + u[5] + u[8]; const l = Math.hypot(x, y, z); x /= l || 1; y /= l || 1; z /= l || 1;
    const m = Math.min(u[0] * x + u[1] * y + u[2] * z, u[3] * x + u[4] * y + u[5] * z, u[6] * x + u[7] * y + u[8] * z);
    cone[t * 4] = x; cone[t * 4 + 1] = y; cone[t * 4 + 2] = z; cone[t * 4 + 3] = l > 1e-6 && m > 0.01 ? m - 1e-4 : -2;
  }
  for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) {
    const d = dirOf(i * 5 * DEG, (j * 5 - 180) * DEG); let best = far ? -1 : Infinity;
    for (let q = 0; q < n; q++) {
      if (cone[q * 4] * d[0] + cone[q * 4 + 1] * d[1] + cone[q * 4 + 2] * d[2] < cone[q * 4 + 3]) continue;
      const k = q * 9, t = rayTri(o, d, tris.subarray(k, k + 3), tris.subarray(k + 3, k + 6), tris.subarray(k + 6, k + 9));
      if (t > 0) best = far ? Math.max(best, t) : Math.min(best, t);
    }
    if (far ? best > 0 : best < Infinity) g[i * NP + j] = best;
  }
  return g;
}
/** The hat's nearest surface: the smallest of the 4 grid corners round the direction (a brim changes fast between
 *  grid points; smoothing between them let tails through it). NaN where the hat does not cover. */
function lookupMin(g, x, y, z) {
  const r = Math.hypot(x, y, z) || 1e-9;
  const th = Math.acos(Math.max(-1, Math.min(1, y / r))) / DEG / 5, ph = (Math.atan2(x, z) / DEG + 180) / 5;
  const i0 = Math.min(NT - 2, Math.floor(th)), j0 = Math.floor(ph) % NP, j1 = (j0 + 1) % NP;
  let m = Infinity; for (const v of [g[i0 * NP + j0], g[i0 * NP + j1], g[(i0 + 1) * NP + j0], g[(i0 + 1) * NP + j1]]) if (v === v && v < m) m = v;
  return m === Infinity ? NaN : m;
}
function lookup(g, x, y, z) {   // bilinear in (θ, φ), wraps round in φ; NaN where the grid has none
  const r = Math.hypot(x, y, z) || 1e-9;
  const th = Math.acos(Math.max(-1, Math.min(1, y / r))) / DEG / 5, ph = (Math.atan2(x, z) / DEG + 180) / 5;
  const i0 = Math.min(NT - 2, Math.floor(th)), fi = Math.min(1, th - i0), j0 = Math.floor(ph) % NP, fj = ph - Math.floor(ph), j1 = (j0 + 1) % NP;
  const a = g[i0 * NP + j0], b = g[i0 * NP + j1], c = g[(i0 + 1) * NP + j0], d = g[(i0 + 1) * NP + j1];
  if (a !== a || b !== b || c !== c || d !== d) {       // an edge of the covered area: the nearest known surface
    let m = Infinity; for (const x of [a, b, c, d]) if (x === x && x < m) m = x; return m === Infinity ? NaN : m;
  }
  return (a * (1 - fj) + b * fj) * (1 - fi) + (c * (1 - fj) + d * fj) * fi;
}

/**
 * The head of this body: origin C (inside the skull) in bind space, the matrix from head space (bind axes, origin C)
 * to the Head bone's own frame, the scalp grid R and an outer grid (ears smoothed over, for hair that covers them).
 */
function headShape(ctx) {
  const { THREE, root, bodyMesh } = ctx;
  const key = bodyMesh.geometry.uuid;
  if (shapeCache.has(key)) return shapeCache.get(key);
  const sk = bodyMesh.skeleton, hi = sk.bones.findIndex(b => b.name === 'Head');
  const meshes = []; root.traverse(o => { if (o.isSkinnedMesh && !o.name.startsWith('geo_') && o.skeleton) meshes.push(o); });
  const tri = [], ntri = [];
  const v = new THREE.Vector3();
  let mn = [9, 9, 9], mx = [-9, -9, -9];
  for (const m of meshes) {
    const g = m.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const mhi = m.skeleton.bones.findIndex(b => b.name === 'Head'), mni = m.skeleton.bones.findIndex(b => b.name === 'neck_01');
    const w = new Float32Array(pos.count), wn = new Float32Array(pos.count), P = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      let wh = 0;
      for (let k = 0; k < 4; k++) { const j = si.getComponent(i, k); if (j === mhi) wh += sw.getComponent(i, k); if (j === mni) wn[i] += sw.getComponent(i, k); }
      w[i] = wh;
      v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      if (wh > 0.5) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], P[i * 3 + c]); mx[c] = Math.max(mx[c], P[i * 3 + c]); }
    }
    const idx = g.index ? g.index.array : [...Array(pos.count).keys()];
    for (let k = 0; k < idx.length; k += 3) {
      const a = idx[k], b = idx[k + 1], c = idx[k + 2];
      const into = Math.max(w[a], w[b], w[c]) >= 0.35 ? tri : Math.max(wn[a], wn[b], wn[c]) >= 0.35 ? ntri : null;
      if (into) for (const q of [a, b, c]) into.push(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]);
    }
  }
  const R0 = (mx[0] - mn[0]) / 2, C = [(mn[0] + mx[0]) / 2, mx[1] - 1.05 * R0, (mn[2] + mx[2]) / 2 - 0.1 * R0];
  const local = a => { const T = new Float32Array(a.length); for (let i = 0; i < a.length; i++) T[i] = a[i] - C[i % 3]; return T; };
  // the skull: its farthest skin along each ray; where the head has none (under the skull), the NEAREST neck skin
  // (the farthest would be the shoulders, 20 cm out — a nape hairline flared onto them, 2026-11-23)
  const raw = radialGrid(local(tri), true), neck = radialGrid(local(ntri), false);
  for (let i = 0; i < raw.length; i++) if (raw[i] !== raw[i]) raw[i] = neck[i];
  // below the skull (θ ≥ 120°) the first skin out from the middle is the neck: long nape triangles reach the back
  const near = radialGrid(local(tri.concat(ntri)), false);
  for (let i = 24 * NP; i < raw.length; i++) if (near[i] === near[i] && !(raw[i] <= near[i])) raw[i] = near[i];
  // and rays that pass behind the neck reach the upper back: below the skull the scalp may not grow > 1 cm per 5°
  for (let i = 24; i < NT; i++) for (let j = 0; j < NP; j++) raw[i * NP + j] = Math.min(raw[i * NP + j], raw[(i - 1) * NP + j] + 0.01);
  // fill misses (the neck opening) from the row above, then smooth: never inside the skin (max with a blur)
  for (let i = 1; i < NT; i++) for (let j = 0; j < NP; j++) if (raw[i * NP + j] !== raw[i * NP + j]) raw[i * NP + j] = raw[(i - 1) * NP + j];
  const blur = (g, rad) => {
    const o = new Float32Array(g.length);
    for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) {
      let s = 0, n = 0;
      for (let a = -rad; a <= rad; a++) for (let b = -rad; b <= rad; b++) {
        const ii = Math.min(NT - 1, Math.max(0, i + a)), jj = (j + b + NP) % NP; s += g[ii * NP + jj]; n++;
      }
      o[i * NP + j] = s / n;
    }
    return o;
  };
  const b1 = blur(raw, 1), R = new Float32Array(raw.length);
  for (let i = 0; i < R.length; i++) R[i] = Math.max(raw[i], b1[i]);
  // every head skin point lies under the scalp grid, not only the ones a 5° ray happens to hit (O10: a point between
  // rays on the woman's crown came out through the near-flat buzz shell as a small hole): raise the 4 grid corners
  // round each point by what it sticks out above their blend
  { const T = local(tri);
    for (let k = 0; k < T.length; k += 3) {
      const x = T[k], y = T[k + 1], z = T[k + 2], r = Math.hypot(x, y, z); if (r < 1e-6) continue;
      const th = Math.acos(Math.max(-1, Math.min(1, y / r))) / DEG / 5, ph = (Math.atan2(x, z) / DEG + 180) / 5;
      if (th > 23) continue;                                   // the skull only (below it the neck rules above hold)
      const v = lookup(R, x, y, z); if (!(r > v)) continue;
      const i0 = Math.min(NT - 2, Math.floor(th)), j0 = Math.floor(ph) % NP, j1 = (j0 + 1) % NP, d = r - v;
      for (const q of [i0 * NP + j0, i0 * NP + j1, (i0 + 1) * NP + j0, (i0 + 1) * NP + j1]) R[q] += d;
    } }
  const dil = new Float32Array(raw.length);       // outer: the ears smoothed over (max over ±15°, then blurred)
  for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) {
    let m = 0; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const ii = Math.min(NT - 1, Math.max(0, i + a)); if (ii > 23) continue; m = Math.max(m, R[ii * NP + (j + b + NP) % NP]); }
    dil[i * NP + j] = i > 23 ? R[i * NP + j] : Math.max(m, R[i * NP + j]);   // the ears smoothed over; never below 115°
  }
  const Rout = blur(dil, 2); for (let i = 0; i < Rout.length; i++) Rout[i] = Math.max(Rout[i], R[i]);
  // head space -> Head bone frame (mesh bind space through the bone's inverse bind matrix)
  const M = new THREE.Matrix4().copy(sk.boneInverses[hi]).multiply(bodyMesh.bindMatrix).multiply(new THREE.Matrix4().makeTranslation(C[0], C[1], C[2]));
  // the head collider: a sphere inside the back half of the skull
  let s = 0, n = 0; for (let i = 18; i <= 26; i++) for (let j = 0; j < NP; j++) { const ph = j * 5 - 180; if (Math.abs(ph) > 90) { s += R[i * NP + j]; n++; } }
  const out = { C, R0, k: R0 / 0.098, M, Minv: M.clone().invert(), R, Rout, rHead: 0.93 * s / n };
  shapeCache.set(key, out);
  return out;
}

async function gltf(THREE, url) {
  if (!loaderP) loaderP = import('three/addons/loaders/GLTFLoader.js').then(m => new m.GLTFLoader());
  const L = await loaderP; return L.loadAsync(url);
}
/** A head item's inner surface as seen from inside the skull (same grid as the scalp). Cached per body + prop. */
async function hatShape(ctx, shape, propId) {
  // O12: the hat AS WORN when tabard.js can say (ctx.wornHead: its nape flare, crown room and shoulder drape change the
  // file's shape — the Bangs' nape hair went 29 mm through the draped back of the Felt hat); else the file
  const worn = ctx.wornHead?.(propId) || null;
  const key = ctx.body + '|' + propId + (worn ? '|' + wornKey(worn) : '');
  if (!hatCache.has(key)) hatCache.set(key, (async () => {
    const { THREE, D } = ctx;
    const tri = [], v = new THREE.Vector3();
    const add = (geo, mm) => {
      const pos = geo.attributes.position, idx = geo.index ? geo.index.array : [...Array(pos.count).keys()];
      for (const i of idx) { v.fromBufferAttribute(pos, i).applyMatrix4(mm); tri.push(v.x, v.y, v.z); }
    };
    if (worn) for (const w of worn) add(w.geo, shape.Minv.clone().multiply(w.toBone));   // mesh -> Head bone -> head space
    else {
      const sock = D.sockets[ctx.body]?.[propId]?.[0]; if (!sock) return null;
      const g = await gltf(THREE, ctx.at(`models/props/${propId}.glb`));
      g.scene.updateMatrixWorld(true);
      // prop -> Head bone frame: socket matrix · (+90° about X, the Y-up undo tabard.js applies) · node matrix
      const toBone = new THREE.Matrix4().fromArray(sock.matrix).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      const toHead = shape.Minv.clone().multiply(toBone);
      g.scene.traverse(m => { if (m.isMesh) add(m.geometry, toHead.clone().multiply(m.matrixWorld)); });
    }
    const R = radialGrid(Float32Array.from(tri), false);
    // err on the safe side at the hat's edges (a brim, an ear flap is thinner than the 5° grid): grow the covered
    // area by two grid steps (10°), each new cell taking its nearest known neighbour's distance
    for (let pass = 0; pass < 2; pass++) {
      const src = R.slice();
      for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) {
        if (src[i * NP + j] === src[i * NP + j]) continue;
        let m = Infinity;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const ii = i + a; if (ii < 0 || ii >= NT) continue; const x = src[ii * NP + (j + b + NP) % NP]; if (x === x && x < m) m = x; }
        if (m < Infinity) R[i * NP + j] = m;
      }
    }
    // a wider version (2 more steps, 10° more) for the points next to tucked hair and for where tails start: a brim
    // that sits ON the skin (the woman's nape under the tipped-back kettle helm) needs hair to dive further
    const Rw = R.slice();
    for (let pass = 0; pass < 2; pass++) {
      const src = Rw.slice();
      for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) {
        if (src[i * NP + j] === src[i * NP + j]) continue;
        let m = Infinity;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const ii = i + a; if (ii < 0 || ii >= NT) continue; const x = src[ii * NP + (j + b + NP) % NP]; if (x === x && x < m) m = x; }
        if (m < Infinity) Rw[i * NP + j] = m;
      }
    }
    const vox = voxels(Float32Array.from(tri));
    const edge = hatEdge(shape, vox);
    return { R, Rw, vox, edge, brim: hatBrim(shape, vox, edge) };
  })());
  return hatCache.get(key);
}

/**
 * The hat's REAL lower edge (O13, 2026-12-05): per bearing φ (every 2.5°), the lowest θ whose ray from the middle of the
 * skull to 3 cm over the scalp crosses one of the hat's own triangles. The 5° hat grid is grown 10–20° past the hat on
 * purpose (a thin brim slips between its rays), and pressing every hair point it covered pushed the whole band of hair
 * under a cap's edge into the skin: short styles showed bare nape skin under every hat, the Bob's curtain crumpled into
 * a flap at the cheek. Below this edge hair is left where it grows (a crossing triangle is still trimmed). NaN = the hat
 * does not reach down that side.
 */
const EDGE_N = 144;
function hatEdge(shape, vox) {
  const edge = new Float32Array(EDGE_N).fill(NaN);
  if (!vox) return edge;
  const k = shape.k;
  for (let j = 0; j < EDGE_N; j++) {
    const ph = -180 + j * 360 / EDGE_N;
    for (let th = 178; th >= 20; th -= 1.5) {
      const d = dirOf(th * DEG, ph * DEG), r = lookup(shape.R, d[0], d[1], d[2]) + 0.03 * k;
      if (r === r && segCrossesHat(vox, 0, 0, 0, d[0] * r, d[1] * r, d[2] * r)) { edge[j] = th; break; }
    }
  }
  return edge;
}
/** Every place (0..1 along a→b) the segment passes through one of the hat's triangles, nearest first. */
function segHits(H, ax, ay, az, bx, by, bz) {
  const { T, mn, dim, cells, stamp } = H, hits = [];
  const lo = [Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz)], hi = [Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz)];
  const i0 = [], i1 = [];
  for (let c = 0; c < 3; c++) {
    i0[c] = Math.max(0, Math.floor((lo[c] - mn[c]) / VOX)); i1[c] = Math.min(dim[c] - 1, Math.floor((hi[c] - mn[c]) / VOX));
    if (i0[c] > i1[c]) return hits;
  }
  if (++H.mark >= 0xffffffff) { stamp.fill(0); H.mark = 1; }
  const mark = H.mark;
  _o[0] = ax; _o[1] = ay; _o[2] = az; _d[0] = bx - ax; _d[1] = by - ay; _d[2] = bz - az;
  for (let x = i0[0]; x <= i1[0]; x++) for (let y = i0[1]; y <= i1[1]; y++) for (let z = i0[2]; z <= i1[2]; z++) {
    const list = cells.get((x * dim[1] + y) * dim[2] + z); if (!list) continue;
    for (const t of list) {
      if (stamp[t] === mark) continue; stamp[t] = mark;
      const u = rayTri(_o, _d, T.subarray(t * 9, t * 9 + 3), T.subarray(t * 9 + 3, t * 9 + 6), T.subarray(t * 9 + 6, t * 9 + 9));
      if (u > 0 && u < 1) hits.push(u);
    }
  }
  return hits.sort((p, q) => p - q);
}
/**
 * The brim below the edge (O14c, 2026-12-06): the hat's edge is measured by rays only to 3 cm over the scalp, but a
 * brim that slopes down and out (the kettle helm, a straw hat) reaches lower further out. Per bearing (as hatEdge) and
 * per 1.5° below the edge (BRIM_ROWS rows), the hat's nearest and farthest distance from the skull's middle along that
 * ray (NaN: nothing there). Swinging hair below the edge keeps inside the nearest one (under the brim) or, where the
 * brim lies on the skin, outside the farthest one — it no longer swings THROUGH the brim, where its triangles were
 * blanked (holes in a running curtain).
 */
const BRIM_ROWS = 30, BRIM_STEP = 1.5;
function hatBrim(shape, vox, edge) {
  const rin = new Float32Array(EDGE_N * BRIM_ROWS).fill(NaN), rout = rin.slice();
  if (!vox) return { rin, rout };
  const far = 0.3 * shape.k;
  for (let j = 0; j < EDGE_N; j++) {
    const e = edge[j]; if (e !== e) continue;
    const ph = -180 + j * 360 / EDGE_N;
    for (let i = 0; i < BRIM_ROWS; i++) {
      const d = dirOf((e + i * BRIM_STEP) * DEG, ph * DEG);
      const h = segHits(vox, 0, 0, 0, d[0] * far, d[1] * far, d[2] * far);
      if (h.length) { rin[j * BRIM_ROWS + i] = h[0] * far; rout[j * BRIM_ROWS + i] = h[h.length - 1] * far; }
    }
  }
  return { rin, rout };
}
/** The hat's edge θ at bearing φ (degrees): the lowest of the samples within ±5° (a slanted rim never lets a point
 *  between two samples count as below it). NaN where the hat has no edge on that side. */
function edgeAt(H, phD) {
  if (!H?.edge) return NaN;
  const f = Math.floor(((phD + 180) % 360 + 360) % 360 / (360 / EDGE_N));
  let m = -Infinity;
  for (let o = -2; o <= 2; o++) { const v = H.edge[((f + o) % EDGE_N + EDGE_N) % EDGE_N]; if (v === v && v > m) m = v; }
  return m === -Infinity ? NaN : m;
}
const o13Off = () => !!globalThis.__tabardO13Off;
const o14Off = () => !!globalThis.__tabardO14Off;
const o15Off = () => !!globalThis.__tabardO15Off;   // O15: no beard volume / hair extras (before numbers: crowd-measure --o15)
const o16Off = () => !!globalThis.__tabardO16Off;   // O16b: swinging hair at full rate at any distance (before numbers)
/**
 * O16b (2026-12-06): swinging hair, beard strands and the extras on them move only near the camera. The game tells the
 * distance (t.setLodDistance, as for the far LOD). Up to `near` metres every frame; to `mid` every second frame, to `far` every third (the
 * physics still runs on the whole time that passed, only the mesh is rewritten half as often), the swing calmed down
 * over the last `ease` metres; past `far` it holds its last shape, riding the head like the still hair (no physics,
 * no mesh writes, no trims). Coming back inside `far - band` it starts from that shape at rest, so nothing jumps.
 * No distance told (the dressing room, a game's own hero) = always near.
 */
export const SWING = { near: 6, mid: 9, far: 12, band: 1, ease: 2 };


// ------------------------------------------------------------------------------------------------ trim (P2c, 2026-12-04)
// Under a brimmed hat (straw, sun, wide-brim, Redfern, Seawarden) pressing hair inside the hat's 5° grid leaves a few
// triangles that still cross the real brim (a lock past the brim's edge, the nape band under a brim that lies low, a
// swinging loc or tail brushing it). Those triangles — and only those — are left out: static ones once when the hair is
// built, swinging ones every frame (their index is blanked while they cross). The hat's real triangles sit in a 2 cm
// voxel grid so one hair edge looks at a handful of them.
const VOX = 0.02;
function voxels(T) {
  const n = T.length / 9; if (!n) return null;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < T.length; i++) { const c = i % 3; if (T[i] < mn[c]) mn[c] = T[i]; if (T[i] > mx[c]) mx[c] = T[i]; }
  const dim = [0, 1, 2].map(c => Math.max(1, Math.ceil((mx[c] - mn[c]) / VOX) + 1));
  const cells = new Map();
  for (let t = 0; t < n; t++) {
    const lo = [0, 1, 2].map(c => Math.floor((Math.min(T[t * 9 + c], T[t * 9 + 3 + c], T[t * 9 + 6 + c]) - mn[c]) / VOX));
    const hi = [0, 1, 2].map(c => Math.floor((Math.max(T[t * 9 + c], T[t * 9 + 3 + c], T[t * 9 + 6 + c]) - mn[c]) / VOX));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const k = (x * dim[1] + y) * dim[2] + z; let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(t);
    }
  }
  // O16b: the cells also as two flat arrays (cell k's triangles = list[start[k] .. start[k + 1]]): no Map lookups per frame
  const nc = dim[0] * dim[1] * dim[2], start = new Int32Array(nc + 1);
  for (const [k, a] of cells) start[k + 1] = a.length;
  for (let k = 0; k < nc; k++) start[k + 1] += start[k];
  const list = new Int32Array(start[nc]);
  for (const [k, a] of cells) list.set(a, start[k]);
  return { T, n, mn, dim, cells, start, list, stamp: new Uint32Array(n), mark: 0 };
}
const _o = [0, 0, 0], _d = [0, 0, 0];
/** Does the segment a→b pass through one of the hat's triangles?
 *  O16b (2026-12-06): no allocation per call (it runs for every swinging hair / beard triangle every frame under a head
 *  item: the old copy made 4 arrays + 3 typed-array views per test, ~2.2 ms a frame in the 48-person crowd). */
function segCrossesHat(H, ax, ay, az, bx, by, bz) {
  const { T, mn, dim, start, list, stamp } = H;
  const x0 = Math.max(0, Math.floor(((ax < bx ? ax : bx) - mn[0]) / VOX)), x1 = Math.min(dim[0] - 1, Math.floor(((ax > bx ? ax : bx) - mn[0]) / VOX)); if (x0 > x1) return false;
  const y0 = Math.max(0, Math.floor(((ay < by ? ay : by) - mn[1]) / VOX)), y1 = Math.min(dim[1] - 1, Math.floor(((ay > by ? ay : by) - mn[1]) / VOX)); if (y0 > y1) return false;
  const z0 = Math.max(0, Math.floor(((az < bz ? az : bz) - mn[2]) / VOX)), z1 = Math.min(dim[2] - 1, Math.floor(((az > bz ? az : bz) - mn[2]) / VOX)); if (z0 > z1) return false;
  if (++H.mark >= 0xffffffff) { stamp.fill(0); H.mark = 1; }
  const mark = H.mark, dx = bx - ax, dy = by - ay, dz = bz - az;
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    const k = (x * dim[1] + y) * dim[2] + z, l1 = start[k + 1];
    for (let li = start[k]; li < l1; li++) {
      const t = list[li]; if (stamp[t] === mark) continue; stamp[t] = mark;
      // Möller–Trumbore against triangle t (both faces), inline: hit when 0 < s < 1 along the segment
      const o = t * 9, px0 = T[o], py0 = T[o + 1], pz0 = T[o + 2];
      const e1x = T[o + 3] - px0, e1y = T[o + 4] - py0, e1z = T[o + 5] - pz0, e2x = T[o + 6] - px0, e2y = T[o + 7] - py0, e2z = T[o + 8] - pz0;
      const qx0 = dy * e2z - dz * e2y, qy0 = dz * e2x - dx * e2z, qz0 = dx * e2y - dy * e2x;
      const det = e1x * qx0 + e1y * qy0 + e1z * qz0; if (det > -1e-12 && det < 1e-12) continue;
      const inv = 1 / det, tx = ax - px0, ty = ay - py0, tz = az - pz0;
      const u = (tx * qx0 + ty * qy0 + tz * qz0) * inv; if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
      const sv = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (sv > 0 && sv < 1) return true;
    }
  }
  return false;
}
/** A hair triangle (three head-space points as flat arrays + offsets) crossing the hat on any of its edges. */
function triCrossesHat(H, P, a, b, c) {
  return segCrossesHat(H, P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2])
    || segCrossesHat(H, P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2])
    || segCrossesHat(H, P[c], P[c + 1], P[c + 2], P[a], P[a + 1], P[a + 2]);
}

// ------------------------------------------------------------------------------------------------ material
function material(THREE, color) {
  if (!TEX) {
    TEX = new THREE.CanvasTexture(hairCanvas());
    TEX.flipY = false; TEX.colorSpace = THREE.SRGBColorSpace; TEX.anisotropy = 4; markPainted(TEX);
  }
  const key = String(color);
  if (!MATS.has(key)) {
    const m = new THREE.MeshLambertMaterial({ color: new THREE.Color(color), map: TEX, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
    m.name = 'tabard-hair';
    m.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute float tint;\nvarying float vTint;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint;');
      sh.fragmentShader = 'varying float vTint;\n' + sh.fragmentShader
        // the picture is light/shade only: grey 0.5 = the hair colour, darker toward 0 (roots, gaps), lighter toward 1
        .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 tx = texture2D( map, vMapUv );
  float sh = pow( tx.r, 0.4545 );
  vec3 base = diffuseColor.rgb;
  vec3 hc = sh < 0.5 ? mix( base * 0.2, base, sh * 2.0 ) : mix( base, mix( base * 1.7 + 0.03, vec3( 1.0 ), 0.12 ), sh * 2.0 - 1.0 );
  // O16a: tint above 1 = that much grey (an older look: the temples, flecks in the beard), shaded like the hair
  float gy = clamp( vTint - 1.0, 0.0, 1.0 );
  vec3 gb = vec3( 0.5, 0.49, 0.47 ) * vColor.rgb;
  vec3 gc = sh < 0.5 ? mix( gb * 0.25, gb, sh * 2.0 ) : mix( gb, vec3( 0.9 ), sh * 2.0 - 1.0 );
  hc = mix( hc, gc, gy );
  diffuseColor.rgb = mix( tx.rgb, hc, min( vTint, 1.0 ) );
  diffuseColor.a *= tx.a;
#endif`)
        // hair normals point away from the head on BOTH faces of a card (no dark backs)
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    };
    m.customProgramCacheKey = () => 'tabard-hair-2';   // O16a: grey
    MATS.set(key, m);
  }
  return MATS.get(key);
}

/**
 * O15: a worn head item's own triangles in a voxel grid (head space), for trimming the beard and the hair extras where
 * they would poke through it. As worn when tabard.js can say (ctx.wornHead, with a face cover open or shut as it is
 * now — `sig` says which), else the file. Cached per body + item + sig.
 */
async function itemVox(ctx, shape, propId, sig = '') {
  const worn = ctx.wornHead?.(propId) || null;
  // (R12: sig carries the worn meshes' ids — new for every character — so only its open / shut part goes in the key; what
  // shows is in wornKey already)
  const key = 'vox|' + ctx.body + '|' + propId + '|' + (sig.endsWith('|open') ? 'open' : '') + (worn ? '|' + wornKey(worn) : '');
  if (!hatCache.has(key)) {
    if (hatCache.size > 400) hatCache.clear();
    hatCache.set(key, (async () => {
      const { THREE, D } = ctx, tri = [], v = new THREE.Vector3();
      const add = (geo, mm) => { const pos = geo.attributes.position, idx = geo.index ? geo.index.array : [...Array(pos.count).keys()]; for (const i of idx) { v.fromBufferAttribute(pos, i).applyMatrix4(mm); tri.push(v.x, v.y, v.z); } };
      if (worn) for (const w of worn) add(w.geo, shape.Minv.clone().multiply(w.toBone));
      else {
        const sock = D.sockets[ctx.body]?.[propId]?.[0]; if (!sock) return null;
        const g = await gltf(THREE, ctx.at(`models/props/${propId}.glb`)); g.scene.updateMatrixWorld(true);
        const toHead = shape.Minv.clone().multiply(new THREE.Matrix4().fromArray(sock.matrix).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
        g.scene.traverse(m => { if (m.isMesh) add(m.geometry, toHead.clone().multiply(m.matrixWorld)); });
      }
      return voxels(Float32Array.from(tri));
    })());
  }
  return hatCache.get(key);
}
/** O15c: the hair's outside (head space radius per 5° cell, the farthest hair point in it and its neighbours), or the
 *  scalp + 4 mm where there is no hair: extras sit on top of the hair. */
function hairOuter(st, n, K) {
  const g = new Float32Array(NT * NP);
  for (let i = 0; i < n; i++) {
    const x = st.pos[i * 3], y = st.pos[i * 3 + 1], z = st.pos[i * 3 + 2], r = Math.hypot(x, y, z); if (r < 1e-6) continue;
    const ti = Math.min(NT - 1, Math.round(Math.acos(Math.max(-1, Math.min(1, y / r))) / DEG / 5)), pj = ((Math.round((Math.atan2(x, z) / DEG + 180) / 5) % NP) + NP) % NP;
    if (r > g[ti * NP + pj]) g[ti * NP + pj] = r;
  }
  return (th, ph) => {
    const ti = Math.min(NT - 1, Math.max(0, Math.round(th / 5))), pj = ((Math.round((ph + 180) / 5) % NP) + NP) % NP;
    let m = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const ii = ti + a; if (ii < 0 || ii >= NT) continue; m = Math.max(m, g[ii * NP + (pj + b + NP) % NP]); }
    const d = dirOf(th * DEG, ph * DEG);
    return Math.max(m, K.Rs(d) + 0.004 * K.k);
  };
}

// ------------------------------------------------------------------------------------------------ the builder
/** Writes vertices in head space. Static pieces go to `st`, swinging ones to `dy` (bound to physics chains). */
function makeBuilder() {
  const mk = () => ({ pos: [], nor: [], uv: [], col: [], tint: [], idx: [], bind: [] });
  return { st: mk(), dy: mk() };
}
function vert(b, p, n, uv, ao = 1, alpha = 1, tint = 1) {
  b.pos.push(p[0], p[1], p[2]); b.nor.push(n[0], n[1], n[2]); b.uv.push(uv[0], uv[1]); b.col.push(ao, ao, ao, alpha); b.tint.push(tint);
  return b.pos.length / 3 - 1;
}
const quad = (b, a, c, d, e) => b.idx.push(a, c, d, c, e, d);   // a-c top row, d-e bottom row: (a, c, d) (c, e, d)
const regUV = (reg, u, v) => { const [x, y, w, h] = REGIONS[reg]; return [(x + 0.5 + u * (w - 1)) / SIZE, (y + 0.5 + v * (h - 1)) / SIZE]; };

const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function hash(i, j) { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {   // smooth value noise
  const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
  return (hash(xi, yi) * (1 - fx) + hash(xi + 1, yi) * fx) * (1 - fy) + (hash(xi, yi + 1) * (1 - fx) + hash(xi + 1, yi + 1) * fx) * fy;
}

/** Angles/lengths → head-space points on this scalp. */
function makeKit(shape) {
  const k = shape.k;
  const Rs = (p, outer) => lookup(outer ? shape.Rout : shape.R, p[0], p[1], p[2]);
  const S = (thD, phD, lift = 0, outer = false) => { const d = dirOf(thD * DEG, phD * DEG); return V3.mul(d, Rs(d, outer) + lift * k); };
  const sph = p => { const r = V3.len(p); return { r, th: Math.acos(Math.max(-1, Math.min(1, p[1] / r))) / DEG, ph: Math.atan2(p[0], p[2]) / DEG }; };
  const downT = (thD, phD) => { const t = thD * DEG, f = phD * DEG; return [Math.cos(t) * Math.sin(f), -Math.sin(t), Math.cos(t) * Math.cos(f)]; };
  const eastT = phD => [Math.cos(phD * DEG), 0, -Math.sin(phD * DEG)];
  /** keep a point at least `lift` off the scalp */
  const outside = (p, lift, outer) => { const d = V3.norm(p), m = Rs(d, outer) + lift * k; return V3.len(p) < m ? V3.mul(d, m) : p; };
  return { k, Rs, S, sph, downT, eastT, outside };
}

/** The hairline θ (degrees) at bearing φ, from 6 knots at |φ| = 0, 45, 75, 95, 130, 180. */
function hairline(line, skew = 0) {
  const K = [0, 45, 75, 95, 130, 180];
  return phD => {
    let p = Math.abs(((phD + 180) % 360 + 360) % 360 - 180);
    for (let i = 1; i < K.length; i++) if (p <= K[i]) { const u = smooth((p - K[i - 1]) / (K[i] - K[i - 1])); return line[i - 1] + (line[i] - line[i - 1]) * u + skew * Math.sin(phD * DEG); }
    return line[5];
  };
}
/** front / side / back blend of four numbers [crown, front, side, back] at bearing φ (crown handled by the caller). */
function around(v, phD) {
  const c = Math.cos(phD * DEG); return c >= 0 ? v[2] + (v[1] - v[2]) * c * c : v[2] + (v[3] - v[2]) * c * c;
}

// -------------------------------------------------------------------- static pieces
/** A cap piece's hairline θ (degrees) at bearing φ: its 6 knots plus ±`wobble`° of smooth noise round the head (a
 *  hairline is never a ruler line). The face layer paints its roots along the SAME line (faceEdge, O10). */
function capLine(P) {
  const line0 = hairline(P.line || [56, 64, 92, 76, 118, 145], P.skew || 0);
  // noise read on a circle (O10: read along φ it differed at -180° and +180°, so the shell's last and first panels
  // did not meet: a crack down the back of the afro, at -135° on curly hair)
  return ph => line0(ph) + (P.wobble ?? 2.5) * (vnoise(3.7 + 5.2 * Math.cos(ph * DEG), 5.2 * Math.sin(ph * DEG)) * 2 - 1);
}
function buildCap(B, K, P) {
  const lift = P.lift || [0.008, 0.005, 0.004, 0.005], line = capLine(P);
  const cols = P.cols || 24, rows = P.rows || 8, rep = P.rep || 3, tex = P.tex || 'cap', fr = P.fringe ?? 9;
  const tiled = tex === 'cap';                // cap: strands; curl/buzz: tiles, ragged edge by vertex alpha
  const soft = P.edge === 'soft' || !tiled;   // soft: the last band is short fuzz (buzz picture) fading out
  const back = P.flow === 'back';             // combed back: roots (dark) at the hairline, strands run up to the crown
  const per = cols / rep;
  const seamOff = rep % 2 === 0 ? 180 / rep : 0;   // where the picture repeats: never down the middle of the forehead
  const liftAt = (t, ph, th) => {
    let L = around(lift, ph) + (lift[0] - around(lift, ph)) * (1 - t) ** 2;
    // the volume rolls down onto the scalp at the hairline (O10 2026-12-05: a curly shell ended 1 cm off the forehead —
    // a floating rim with bare scalp under it); thick shells start rolling sooner so the slope stays rounded
    L *= 1 - smooth((t - (L > 0.015 ? 0.5 : 0.62)) / (L > 0.015 ? 0.5 : 0.38));
    if (P.part != null) { const dp = ((ph - P.part + 540) % 360) - 180; L *= 1 - 0.8 * Math.exp(-((dp / 9) ** 2)) * (1 - smooth((t - 0.6) / 0.3)); }
    if (P.noise) L += P.noise * (vnoise(th / 14 + 4.1 * Math.cos(ph * DEG), 4.1 * Math.sin(ph * DEG)) - 0.3) * (1 - smooth((t - 0.75) / 0.25));   // periodic round the head
    return L + 0.0008;   // always just over the hairline strip (its solid top showed through as a dashed line)
  };
  const partAO = (ph, t) => { if (P.part == null) return 1; const dp = ((ph - P.part + 540) % 360) - 180; return 1 - 0.45 * Math.exp(-((dp / 6) ** 2)) * (1 - t); };
  /** one grid of panels; at(j, ph) -> [θ, lift, v, alpha, ao] */
  const grid = (nRows, at, region) => {
    for (let r0 = 0; r0 < rep; r0++) {          // panels: each repeat of the picture gets its own vertices (no wrap seam)
      const base = b.pos.length / 3;
      for (let j = 0; j <= nRows; j++) for (let i = 0; i <= per; i++) {
        const ph = -180 + seamOff + 360 * (r0 * per + i) / cols, [th, L, v, alpha, ao] = at(j, ph);
        // + more room low on the head: the neck bends that skin out past the head's own frame
        const p = K.S(th, ph, L + 0.004 + 0.004 * smooth((th - 95) / 30), !!P.outer);   // 4 mm: the posed scalp comes ~3 mm past the bind-pose measure (2026-11-23 buzz holes)
        vert(b, p, V3.norm(p), regUV(region, i / per, v), ao * (P.ao ?? 1), alpha);
      }
      for (let j = 0; j < nRows; j++) for (let i = 0; i < per; i++) {
        const a = base + j * (per + 1) + i; quad(b, a, a + 1, a + per + 1, a + per + 2);
      }
    }
  };
  const b = B.st;
  /** The hairline strip (O10): from 3° under the shell's edge to `len(φ)`° past it, lying on the scalp, painted as
   *  single short hairs (hair-paint.js `edge`) — the old speckled buzz band read as a hard jagged stripe, darker than
   *  the hair. Shorter over the forehead (no comb of teeth), longer at the temples and the nape. */
  const edgeBand = (len, lift0) => grid(2, (j, ph) => {
    const edge = line(ph), th = edge - 3 + (len(ph) + 3) * j / 2;
    return [th, lift0 * (2 - j) / 2, [0, 0.3, 1][j], 1, 0.92];
  }, 'edge');
  if (!soft) {       // strands down to the hairline, then a band of ragged tips past it
    // over the forehead the tips stay short (a full band of tips there read as a comb of teeth — owner review
    // 2026-11-23); they grow to full length by the temples, where hair hangs. A soft fuzz band covers the front edge.
    const tipK = ph => { const a = Math.abs(((ph + 540) % 360) - 180); return 0.3 + 0.7 * smooth((a - 35) / 55); };
    grid(rows + 1, (j, ph) => {
      const edge = line(ph), t = Math.min(1, j / rows), th = j <= rows ? edge * t : edge + fr * tipK(ph);
      return [th, j > rows ? 0 : liftAt(t, ph, th), j <= rows ? 0.8 * t : 1, 1, partAO(ph, t) * (j > rows ? 0.85 : 1)];
    }, tex);
    edgeBand(ph => fr * (0.45 + 0.25 * tipK(ph)), 0);
  } else {
    grid(rows, (j, ph) => {
      const edge = line(ph), t = j / rows, th = edge * t;
      const v = tiled ? (back ? 0.03 + 0.74 * (1 - t) : 0.78 * t) : t * 0.97;
      return [th, liftAt(t, ph, th), v, tiled ? 1 : 1 - 0.25 * smooth((t - 0.9) / 0.1), partAO(ph, t)];
    }, tex);
    edgeBand(ph => fr * (0.6 + 0.4 * smooth((Math.abs(((ph + 540) % 360) - 180) - 30) / 60)), 0);
  }
}

/** March a strand over the scalp then let it fall: returns points (head space). */
function march(K, root, dir0, len, segs, { lift = 0.006, hang = 0.5, curl = 0, outer = false, wave = 0, waveDir = null, phase = 0, hug = false }) {
  let p = root, dir = V3.norm(dir0); const pts = [p], step = len * K.k / segs;
  for (let s = 0; s < segs; s++) {
    let q = V3.add(p, V3.mul(dir, step));
    const n = V3.norm(q), before = V3.len(q);
    q = hug ? V3.mul(V3.norm(q), K.Rs(V3.norm(q), outer) + lift * K.k) : K.outside(q, lift, outer);   // hug: lies on the scalp all the way
    const onSkin = hug || V3.len(q) > before + 1e-5;
    if (wave && waveDir) q = V3.add(q, V3.mul(waveDir, Math.sin((s + 1) / segs * Math.PI * 2.5 + phase) * wave * K.k * Math.min(1, (s + 1) / 2)));
    pts.push(q); p = q;
    let nd = V3.add(dir, V3.add(V3.mul([0, -1, 0], hang * 0.5), V3.mul(n, curl * 0.5)));
    if (onSkin) { const o = V3.dot(nd, n); if (o < 0) nd = V3.sub(nd, V3.mul(n, o)); }
    dir = V3.norm(nd);
  }
  return pts;
}

/** A painted card along points: width w(t), 3 across (the middle a little raised). */
function card(b, pts, width, tex, { taper = 0.25, ao = 1, flip = false, bow = 0.18, normalOut = true, uFlip = false } = {}) {
  const n = pts.length, base = b.pos.length / 3;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), p = pts[i];
    const tan = V3.norm(V3.sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
    const out = V3.norm(p);
    let side = V3.norm(V3.cross(out, tan)); if (flip) side = V3.mul(side, -1);
    const up = V3.norm(V3.cross(tan, side));
    const w = width * (1 - (1 - taper) * smooth(t)) / 2;
    const nrm = normalOut ? V3.norm(V3.add(out, V3.mul(up, 0.5))) : up;
    for (let c = 0; c < 3; c++) {
      const x = (c - 1) * w, q = V3.add(V3.add(p, V3.mul(side, x)), V3.mul(up, c === 1 ? w * bow : 0));
      vert(b, q, nrm, regUV(tex, uFlip ? 1 - c / 2 : c / 2, t * 0.98), ao * (0.85 + 0.15 * (1 - t)));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let c = 0; c < 2; c++) { const a = base + i * 3 + c; quad(b, a, a + 1, a + 3, a + 4); }
}

function rootsOf(P) {   // `at`: [[θ, φ], …] or `row`: { from, to, count, theta (number | [a, b]) }
  if (P.at) return P.at;
  const r = P.row, out = [];
  for (let i = 0; i < r.count; i++) {
    const u = r.count === 1 ? 0.5 : i / (r.count - 1), ph = r.from + (r.to - r.from) * u;
    const th = Array.isArray(r.theta) ? r.theta[0] + (r.theta[1] - r.theta[0]) * Math.sin(u * Math.PI) : r.theta;
    out.push([th, ph]);
  }
  return out;
}

function buildLocks(B, K, P) {
  const roots = rootsOf(P), segs = P.segs || 5;
  roots.forEach(([th0, ph], i) => {
    const th = K.below ? K.clamp(Math.max(th0, K.below(th0, ph, P.lift ?? 0.007)), ph) : th0;   // under a hat: from under the rim
    if (K.below && K.line && Math.abs(ph) < 60 && th > K.line(ph) + 2) return;   // would start on the bare forehead: dropped
    const j = P.jitter ? (hash(i, 7) - 0.5) * P.jitter : 0;
    const swing = (Array.isArray(P.swing) ? P.swing[0] + (P.swing[1] - P.swing[0]) * (roots.length > 1 ? i / (roots.length - 1) : 0.5) : P.swing || 0) + j * 20;
    const root = K.S(th, ph, P.lift ?? 0.007, !!P.outer);
    const d0 = K.downT(th, ph), e0 = K.eastT(ph), sw = swing * DEG;
    const dir = V3.add(V3.mul(d0, Math.cos(sw)), V3.mul(e0, Math.sin(sw)));
    const len = (P.length || 0.06) * (1 + j * 0.3);
    const pts = march(K, root, P.rise ? V3.add(dir, V3.mul(V3.norm(root), P.rise)) : dir, len, segs,
      { lift: (P.lift ?? 0.007) + 0.002, hang: P.hang ?? 0.5, curl: P.curl || 0, outer: !!P.outer, wave: P.wave || 0, waveDir: e0, hug: !!P.hug });
    card(B.st, pts, (P.width || 0.03) * K.k * (1 + j * 0.2), P.tex || 'lock', { taper: P.taper ?? 0.2, ao: P.ao ?? 1, uFlip: i % 2 === 1 });
  });
}

function buildSpikes(B, K, P) {
  const roots = rootsOf(P), segs = 2;
  roots.forEach(([th, ph], i) => {
    const j = (hash(i, 3) - 0.5) * (P.jitter ?? 0.4);
    const root = K.S(th, ph, (P.lift ?? 0.004) - 0.004, !!P.outer), out = V3.norm(root);
    const back = K.downT(th, ph);   // toward the nape/ears, along the scalp
    let dir = V3.norm(V3.add(V3.add(V3.mul(out, 1 - (P.up || 0)), V3.mul([0, 1, 0], P.up || 0)), V3.mul(back, (P.tilt || 0) + j * 0.5)));
    const len = (P.length || 0.05) * K.k * (1 + j * 0.4), w = (P.width || 0.03) * K.k * (1 + j * 0.2);
    const pts = []; for (let s = 0; s <= segs; s++) {
      const t = s / segs; pts.push(V3.add(V3.add(root, V3.mul(dir, len * t)), V3.mul(back, (P.droop || 0) * K.k * t * t)));
    }
    const side = V3.norm(V3.cross(dir, out[1] > 0.95 ? [1, 0, 0] : [0, 1, 0]));
    for (const [sx, nm] of [[side, V3.cross(dir, side)], [V3.norm(V3.cross(dir, side)), side]]) {
      const base = B.st.pos.length / 3;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs, hw = w / 2 * (1 - 0.85 * t), nrm = V3.norm(V3.add(out, V3.mul(dir, 0.3)));
        for (let c = 0; c < 2; c++) vert(B.st, V3.add(pts[s], V3.mul(sx, (c * 2 - 1) * hw)), nrm, regUV(P.tex || 'tuft', c, t * 0.97), (P.ao ?? 1) * (0.8 + 0.2 * t));
      }
      for (let s = 0; s < segs; s++) { const a = base + s * 2; quad(B.st, a, a + 1, a + 2, a + 3); }
      void nm;
    }
  });
}

function buildKnot(B, K, P) {
  const [th0, ph] = P.at, th = K.below ? Math.max(th0, K.below(th0, ph, 0.03, (P.size || [0.05])[0] * K.k)) : th0;
  if (th === Infinity) return;                                     // no room below the brim: tucked inside the hat
  const size = (P.size || [0.05, 0.045, 0.05]).map(x => x * K.k);
  const root = K.S(th, ph, 0), out = V3.norm(root), east = K.eastT(ph), up = V3.norm(V3.cross(out, east));
  const c = V3.add(root, V3.mul(out, size[1] * 0.75 + (P.lift || 0) * K.k));
  const b = B.st, base = b.pos.length / 3, NU = 10, NV = 7;
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const v = j / NV, u = i / NU, a = u * TAU, e = (v - 0.5) * Math.PI;
    const lump = 1 + 0.08 * Math.sin(a * 3 + v * 4);
    const local = [Math.cos(e) * Math.cos(a) * size[0] * lump, Math.sin(-e) * size[1], Math.cos(e) * Math.sin(a) * size[2] * lump];
    // local x = east, y = out (away from the head), z = up the head
    const p = V3.add(c, V3.add(V3.add(V3.mul(east, local[0]), V3.mul(out, -local[1])), V3.mul(up, local[2])));
    const n = V3.norm(V3.sub(p, c));
    vert(b, p, n, regUV('cap', u, 0.05 + 0.7 * v), 0.75 + 0.25 * Math.cos(e));
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = base + j * (NU + 1) + i; quad(b, a, a + 1, a + NU + 1, a + NU + 2); }
  if (P.tie !== false) ring(b, V3.add(root, V3.mul(out, size[1] * 0.18)), out, east, size[0] * 0.55, size[1] * 0.32);
}

/** A short leather band (not tinted) round an axis. */
function ring(b, c, axis, side, r, h) {
  const up = V3.norm(V3.cross(axis, side)), base = b.pos.length / 3, N = 8;
  for (let j = 0; j < 2; j++) for (let i = 0; i <= N; i++) {
    const a = i / N * TAU, d = V3.add(V3.mul(side, Math.cos(a)), V3.mul(up, Math.sin(a)));
    vert(b, V3.add(V3.add(c, V3.mul(axis, (j - 0.5) * h)), V3.mul(d, r)), d, regUV('tie', i / N, j), 1, 1, 0);
  }
  for (let i = 0; i < N; i++) quad(b, base + i, base + i + 1, base + N + 1 + i, base + N + 2 + i);
}

function buildFins(B, K, P) {
  // O10 (2026-12-05): the old fins were 5 cm square cards standing straight out along the meridian with a straight-cut
  // picture — from behind they read as flat tiles hanging off the volume (and crossed cards standing straight out are
  // edge-on, thin crosses, from straight behind). Now: half again as many, ~60% the size, each ONE loose curl cluster
  // (hair-paint.js `puff`: round ragged outline, see-through round it) of its own size, turned to its own angle, laid
  // like a shingle — leaning 35° out of the shell and down it from a root sunk in the shell — so it faces the viewer
  // from outside and still bumps the outline at the edges of the head.
  const b = B.st, line = P.line ? hairline(P.line) : null;
  for (const th of P.rings) {
    const n = Math.max(5, Math.round((P.count || 14) * 1.5 * Math.sin(th * DEG)));
    for (let i = 0; i < n; i++) {
      const ph = -180 + 360 * (i + (hash(th, i) - 0.5) * 0.6) / n + (th % 10), thj = th + (hash(i, th + 7) - 0.5) * 6;
      if (line && thj > line(ph) - (P.inset ?? 10)) continue;          // never on the face / below the hairline
      const p0 = K.S(thj, ph, (P.lift || 0.03) - 0.008, !!P.outer), out = V3.norm(p0), tan = K.downT(thj, ph);
      const s = Math.max(P.height || 0.025, (P.width || 0.05) * 0.62) * K.k * (0.7 + hash(i, th) * 0.6);
      const east0 = V3.norm(V3.cross(out, tan)), a = (hash(th, i + 3) - 0.5) * 1.2;
      const down = V3.add(V3.mul(tan, Math.cos(a)), V3.mul(east0, Math.sin(a)));     // down the shell, turned a little
      const across = V3.norm(V3.cross(out, down));
      const lean = 0.45 + 0.25 * hash(i + 5, th);                                   // 25–40° out of the shell
      const up = V3.norm(V3.add(V3.mul(down, -Math.cos(lean)), V3.mul(out, Math.sin(lean))));   // from the root up and out
      const base = b.pos.length / 3, half = (i + (th | 0)) % 2 * 0.5;
      for (let j = 0; j < 2; j++) for (let c = 0; c < 2; c++) {
        const q = V3.add(V3.add(p0, V3.mul(across, (c - 0.5) * s)), V3.mul(up, (j - 0.2) * s));
        vert(b, q, out, regUV('puff', half + c * 0.5, 1 - j), 0.92);
      }
      quad(b, base + 2, base + 3, base, base + 1);
    }
  }
}

/** A static curtain of strands (cap picture: solid, then pointed clump tips): straight-cut bangs, a bob's fringe. */
function buildFringe(B, K, P) {
  const [pa, pb] = P.span || [-60, 60], cols = P.cols || 9, rows = P.rows || 4, b = B.st, per = P.per || 4;
  const cols3 = [];
  for (let c = 0; c < cols; c++) {
    const u = c / (cols - 1), ph = pa + (pb - pa) * u, top0 = Array.isArray(P.top) ? P.top[0] + (P.top[1] - P.top[0]) * Math.sin(u * Math.PI) : (P.top || 45);
    const top = K.below ? K.clamp(Math.max(top0, K.below(top0, ph, P.lift ?? 0.01)), ph) : top0;   // bangs peek out under a brim
    const len = (P.length || 0.07) * (1 + (P.jag || 0.15) * (hash(c, 11) - 0.5) * 2);
    const sw = (P.swing || 0) * DEG, dir = V3.add(V3.mul(K.downT(top, ph), Math.cos(sw)), V3.mul(K.eastT(ph), Math.sin(sw)));
    cols3.push(march(K, K.S(top, ph, P.lift ?? 0.01, !!P.outer), dir, len, rows, { lift: (P.lift ?? 0.01) + 0.002, hang: P.hang ?? 0.2, outer: !!P.outer, curl: P.curl || 0 }));
  }
  for (let c0 = 0; c0 < cols - 1; c0 += per) {
    const c1 = Math.min(cols - 1, c0 + per), w = c1 - c0 + 1, base = b.pos.length / 3;
    for (let r = 0; r <= rows; r++) for (let c = c0; c <= c1; c++) {
      const p = cols3[c][r], t = r / rows;
      vert(b, p, V3.norm(p), regUV(P.tex || 'cap', (c - c0) / per, 0.35 + 0.65 * t), (P.ao ?? 1) * (0.8 + 0.2 * (1 - t)));
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c + 1 < w; c++) { const a = base + r * w + c; quad(b, a, a + 1, a + w, a + w + 1); }
  }
}

// -------------------------------------------------------------------- swinging pieces (bound to physics chains)
// A chain = physics points (rest positions in head space, pinned count, pull per point). A dynamic vertex =
// (chain, f along it, a along the chain's side, b along its normal, normal mix) — rewritten each frame.
function addChain(Ph, rest, { pinned = 2, pull = [0.3, 0.01], rad = 0.012, kind = 'tail', side0 = [1, 0, 0], bend = 0.4 }) {
  const first = Ph.rest.length, ids = [];
  const rth = Math.acos(Math.max(-1, Math.min(1, rest[0][1] / (Math.hypot(...rest[0]) || 1)))) / DEG;   // the root's θ
  rest.forEach((p, i) => {
    (Ph.rth ||= []).push(rth);
    ids.push(Ph.rest.length); Ph.rest.push(p);
    const t = Math.max(0, (i - pinned + 1) / Math.max(1, rest.length - pinned));
    Ph.pin.push(i < pinned ? 1 : 0); Ph.pull.push(pull[0] + (pull[1] - pull[0]) * Math.pow(t, 0.6)); Ph.rad.push(rad);
    if (i > 0) Ph.links.push([first + i - 1, first + i, 1]);
    if (i > 1) Ph.links.push([first + i - 2, first + i, bend]);
  });
  Ph.chains.push({ ids, kind, side0 });
  return Ph.chains.length - 1;
}
function dvert(b, chain, f, a, bb, na, nb, uv, ao = 1, tint = 1) {
  b.bind.push(chain, f, a, bb, na, nb);
  return vert(b, [0, 0, 0], [0, 1, 0], uv, ao, 1, tint);
}

function buildTail(B, K, P, Ph, shape) {
  for (const [th0, ph] of rootsOf(P)) {
    const th = K.below ? Math.max(th0, K.below(th0, ph, P.lift ?? 0.01, (P.width || 0.05) * 0.5 * K.k)) : th0;   // under a hat: out from under the rim, tie and all
    if (th === Infinity) continue;                                   // no room below the brim: tucked inside the hat
    const segs = P.segs || 8, len = (P.length || 0.3) * K.k * (th > th0 ? Math.max(0.5, 1 - (th - th0) / 120) : 1), seg = len / segs;
    const lift = P.lift ?? 0.01, root = K.S(th, ph, lift, !!P.outer), out = V3.norm(root);
    let dir = V3.norm(P.dir ? V3.add(V3.mul(P.dir, 1), V3.mul(out, 0.2)) : V3.add(V3.mul(out, 0.55), [0, -1, 0]));
    if (P.mirror && ph < 0) dir = [-dir[0], dir[1], dir[2]];
    const rest = [root]; let p = root;
    const w0 = (P.width || 0.05) * K.k;
    for (let i = 1; i <= segs; i++) {
      p = V3.add(p, V3.mul(dir, seg));
      p = K.outside(p, lift + w0 * 0.25, true);
      rest.push(p);
      dir = V3.norm(V3.add(dir, V3.mul([0, -1, 0], P.droop ?? 0.35)));
    }
    const side0 = V3.norm(V3.cross([0, 1, 0], out).map((x, i) => x || [1, 0, 0][i]));
    const ci = addChain(Ph, rest, { pinned: 2, pull: P.pull || [0.008, 0.0004], rad: w0 * 0.35, side0, bend: P.bend ?? 0.4 });
    Object.assign(Ph.chains[ci], { w0, root, seg, n: rest.length - 1 });   // O15c: hair extras (beads, rings, a ribbon) find it
    const kind = P.style || 'tail', b = B.dy, n = rest.length - 1, steps = n * 2;
    const prof = t => kind === 'braid' ? 0.75 - 0.25 * t : kind === 'loc' ? 1 - 0.3 * t
      : (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 1.25)) ** 0.6) * (1 - 0.85 * smooth((t - 0.6) / 0.4));
    const flat = kind === 'braid' ? 0.55 : kind === 'loc' ? 0.9 : 0.7;
    // core: a 4-sided tube (5 verts a ring: the seam doubles)
    const sides = kind === 'loc' ? 3 : 4, coreTex = kind === 'braid' ? 'braid' : kind === 'loc' ? 'loc' : 'cap';
    const base = b.pos.length / 3;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, f = t * n, r = w0 / 2 * prof(t) * (kind === 'tail' ? 0.8 : 1);
      for (let i = 0; i <= sides; i++) {
        const a = i / sides * TAU + Math.PI / sides, ca = Math.cos(a), sa = Math.sin(a);
        const v = coreTex === 'cap' ? 0.05 + 0.72 * t : t * 0.96;
        dvert(b, ci, f, ca * r, sa * r * flat, ca, sa, regUV(coreTex, coreTex === 'cap' ? i / sides : 0.15 + 0.7 * Math.abs(i / sides * 2 - 1), v), 0.8 + 0.2 * Math.max(0, sa));
      }
    }
    for (let s = 0; s < steps; s++) for (let i = 0; i < sides; i++) { const a = base + s * (sides + 1) + i; quad(b, a, a + 1, a + sides + 1, a + sides + 2); }
    // crossed see-through cards for a soft outline (not on locs)
    if (kind !== 'loc') for (const [pa, pb] of kind === 'braid' ? [[1, 0], [0, 1]] : [[1, 0], [0.5, 0.866], [-0.5, 0.866]]) {
      const cb = b.pos.length / 3, tex = kind === 'braid' ? 'braid' : 'lock';
      for (let s = 0; s <= steps; s++) {
        const t = s / steps, f = t * n, hw = w0 / 2 * (kind === 'braid' ? prof(t) * 1.25 : 1.05 * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.15 + t))));
        for (let c = 0; c < 2; c++) {
          const x = (c * 2 - 1) * hw;
          dvert(b, ci, f, pa * x, pb * x * (kind === 'braid' ? 0.6 : 0.85), 0.35 * pa, 0.94, regUV(tex, c, t * 0.99), 0.9);
        }
      }
      for (let s = 0; s < steps; s++) { const a = cb + s * 2; quad(b, a, a + 1, a + 2, a + 3); }
    }
    if (P.tie !== false) ring(B.st, V3.add(root, V3.mul(dir, 0)), V3.norm(V3.sub(rest[1], rest[0])), side0, w0 * 0.3, w0 * 0.28);
    void shape;
  }
}

function buildSheet(B, K, P, Ph) {
  const [pa, pb] = P.span || [100, 260], cols = P.cols || 11, rows = P.rows || 8, top = P.top || 70;
  const len = (P.length || 0.3), lift = P.lift ?? 0.01, b = B.dy, inner = P.inner ?? 0.008;
  // O13 (2026-12-05): under a hat the curtain keeps its own roots, tucked inside the hat, and its full length: pressed
  // under the hat (press) down to the hat's real edge, it comes out from under the brim and hangs as it does bare.
  // (Rooted below the rim it began 5–20° down the neck and lost up to half its length: the Bob's back was a short flap.)
  const tuck = K.below && K.tuck;
  if (K.below && !P._run && !tuck) {
    // under a brim that lies on the neck (the woman's kettle helm) the middle columns have no room to come out: the
    // curtain splits into the runs that do (hair down either side, the nape's share stays tucked) (2026-12-01)
    const phOf = c => pa + (pb - pa) * c / (cols - 1), room = [];
    for (let c = 0; c < cols; c++) {
      const ph = phOf(c), phN = ((ph + 180) % 360 + 360) % 360 - 180;
      const th0 = top + (P.topSides || 0) * (1 - Math.abs(Math.cos(phN * DEG)));
      room.push(K.below(th0, phN, lift, 0.015 * K.k) !== Infinity);
    }
    if (!room.every(Boolean)) {
      for (let c = 0; c < cols;) {
        if (!room[c]) { c++; continue; }
        let e = c; while (e + 1 < cols && room[e + 1]) e++;
        if (e > c) buildSheet(B, K, { ...P, _run: true, span: [phOf(c), phOf(e)], cols: e - c + 1, top: P.top, taper: P.taper }, Ph);
        c = e + 1;
      }
      return;
    }
  }
  const first = Ph.chains.length, hid = new Float32Array(cols);   // hid: share of each column inside the hat (O13)
  for (let c = 0; c < cols; c++) {
    const ph = pa + (pb - pa) * c / (cols - 1), phN = ((ph + 180) % 360 + 360) % 360 - 180;
    const edge = Math.min(1, Math.min(c, cols - 1 - c) / 1.5);
    const th0 = top + (P.topSides || 0) * (1 - Math.abs(Math.cos(phN * DEG)));
    const th = K.below && !tuck ? K.clamp(Math.max(th0, K.below(th0, phN, lift, 0.015 * K.k)), phN) : th0;   // under a hat: hangs from below the rim
    const root = K.S(th, phN, lift, true);
    let cl = len * (P.taper ? 1 - P.taper * (1 - edge) : 1) * Math.max(0.45, 1 - (th - th0) / 110);
    const mk = L => march(K, root, K.downT(th, phN), L, rows - 1,
      { lift: lift + 0.002, hang: P.hang ?? 0.9, outer: true, curl: P.flare || 0, wave: P.wave || 0, waveDir: V3.norm([root[0], 0, root[2]]), phase: c * 1.7 });
    let pts = mk(cl);
    // O13: tucked under a hat, at least 6 cm (on a 20 cm head) of the curtain hangs below the hat's real edge at the back,
    // 2.5 cm at the sides (it is pushed down by the hat; the Bob showed 2-3 cm, a dark band, from behind). Never more
    // than 1.4x the style's own length (longer side columns reached the shoulders and flared out as wings).
    const e = tuck && K.edgeAt ? K.edgeAt(phN) : NaN, cl0 = cl;
    for (let k = 0; k < 3 && e === e; k++) {
      let out = 0; for (let i = 1; i < pts.length; i++) if (K.sph(pts[i]).th > e + 2) out += V3.len(V3.sub(pts[i], pts[i - 1]));
      const backness = Math.max(0, -Math.cos(phN * DEG));
      const want = (0.025 + 0.035 * backness) * K.k * (P.taper ? 1 - P.taper * (1 - edge) : 1); if (out >= want - 0.003) break;
      const next = Math.min(cl0 * 1.4, cl + (want - out) / K.k); if (next <= cl + 1e-4) break;
      cl = next; pts = mk(cl);
    }
    if (e === e) {   // the picture's full strands start where the curtain comes out from under the brim, not its ragged ends
      let tot = 0, inn = 0;
      for (let i = 1; i < pts.length; i++) { const l = V3.len(V3.sub(pts[i], pts[i - 1])); tot += l; if (K.sph(pts[i]).th <= e + 2) inn = tot; }
      hid[c] = Math.min(0.7, inn / (tot || 1));
    }
    let pinned = 0; for (const p of pts) { if (K.sph(p).th < (P.pinTheta || 100) && pinned < rows - 2) pinned++; else break; }
    addChain(Ph, pts, { pinned: Math.max(1, pinned), pull: tuck ? (([a, b]) => [Math.max(a, 0.5), Math.max(b, 0.15)])(P.pull || [0.2, 0.01]) : P.pull || [0.2, 0.01],   // O13: held by the hat, it swings less (a running curtain lifted off the brim's edge)
      rad: 0.012 * K.k, kind: 'col', side0: K.eastT(phN), bend: 0.3 });
  }
  // neighbours in a row hold together (a curtain, not loose strings)
  for (let c = 0; c + 1 < cols; c++) {
    const A = Ph.chains[first + c].ids, Bc = Ph.chains[first + c + 1].ids;
    for (let r = 0; r < rows; r++) Ph.links.push([A[r], Bc[r], 0.6]);
  }
  for (let c = 0; c < cols; c++) { Ph.chains[first + c].sheet = { first, cols, c }; if (tuck && P.fall >= 0) Ph.chains[first + c].fall = P.fall; }
  // mesh: outer + inner layer, 2 sub-rows per physics row (smooth bends); the picture repeats every `per` columns
  // (each repeat has its own column of vertices at the seam, so the strands never squeeze backwards)
  const per = P.per || 4, panels = Math.ceil((cols - 1) / per);
  for (const [off, ao] of [[0, 1], [-inner, 0.62]]) {
    if (off && !inner) continue;
    const sub = 2, R = (rows - 1) * sub;
    for (let pn = 0; pn < panels; pn++) {
      const c0 = pn * per, c1 = Math.min(cols - 1, c0 + per), w = c1 - c0 + 1, base = b.pos.length / 3;
      for (let s = 0; s <= R; s++) for (let c = c0; c <= c1; c++) {
        const t = s / R, tv = hid[c] ? Math.max(0, (t - hid[c]) / (1 - hid[c])) : t;
        dvert(b, first + c, s / sub, 0, off * K.k, 0, 1, regUV(P.tex || 'cap', (c - c0) / per, 0.06 + 0.94 * tv), ao * (0.72 + 0.28 * (1 - tv)));
      }
      for (let s = 0; s < R; s++) for (let c = 0; c + 1 < w; c++) { const a = base + s * w + c; quad(b, a, a + 1, a + w, a + w + 1); }
    }
  }
}

/** A braid (or any strand) lying ON the scalp along a path of [θ, φ] points (round G, 2026-12-03: crown braids, a braid
 *  along the top of the head). `closed`: back to the first point (a crown). `mirror`: also the same path with φ
 *  turned round (left and right). Static: it moves with the head. */
function buildStrip(B, K, P) {
  const paths = [P.path]; if (P.mirror) paths.push(P.path.map(([t, f]) => [t, -f]));
  for (const path0 of paths) {
    const path = path0.map(q => [...q]);
    for (let i = 1; i < path.length; i++) { while (path[i][1] - path[i - 1][1] > 180) path[i][1] -= 360; while (path[i][1] - path[i - 1][1] < -180) path[i][1] += 360; }
    const n = path.length, closed = !!P.closed, spans = closed ? n : n - 1, per = P.segs || 4, pts = [];
    const at = i => closed ? path[((i % n) + n) % n] : path[Math.max(0, Math.min(n - 1, i))];
    for (let s = 0; s < spans; s++) for (let k = 0; k < per || (s === spans - 1 && k === per); k++) {
      const t = k / per, p0 = at(s - 1), p1 = at(s), p2 = at(s + 1), p3 = at(s + 2);
      // the wrap: a closed path's last span runs into the first point, a full turn round
      const fix = (a, ref) => [a[0], a[1] + Math.round((ref[1] - a[1]) / 360) * 360];
      const q1 = p1, q0 = fix(p0, q1), q2 = fix(p2, q1), q3 = fix(p3, q2);
      const cr = j => 0.5 * ((2 * q1[j]) + (-q0[j] + q2[j]) * t + (2 * q0[j] - 5 * q1[j] + 4 * q2[j] - q3[j]) * t * t + (-q0[j] + 3 * q1[j] - 3 * q2[j] + q3[j]) * t * t * t);
      pts.push(K.S(cr(0), cr(1), P.lift ?? 0.01, !!P.outer));
    }
    // the picture repeats every `rep` metres along the strip (one card per repeat, sharing their end points), so a long
    // braid is not one stretched plait
    const rep = (P.rep || 0.09) * K.k;
    let from = 0, run = 0;
    for (let i = 1; i < pts.length; i++) {
      run += V3.len(V3.sub(pts[i], pts[i - 1]));
      if (run >= rep || i === pts.length - 1) {
        if (pts.length - 1 - i < 2 && i !== pts.length - 1) continue;   // never leave a stub of one span at the end
        card(B.st, pts.slice(from, i + 1), (P.width || 0.04) * K.k, P.tex || 'braid', { taper: P.taper ?? 1, bow: P.bow ?? 0.45, ao: P.ao ?? 1 });
        from = i; run = 0;
      }
    }
  }
}

/** O15: the builder's own helpers, handed to js/beard.js (beards + hair extras are built with the hair's pieces). */
const KIT = { V3, vert, quad, regUV, card, march, addChain, dvert, buildTail, smooth };
const BUILD = { fringe: buildFringe, cap: buildCap, locks: buildLocks, spikes: buildSpikes, knot: buildKnot, fins: buildFins, strip: buildStrip };

// ------------------------------------------------------------------------------------------------ the face's roots
const edgeCache = new Map(), faceTriCache = new Map();
/**
 * Where a style's hairline crosses the face layer (O10, 2026-12-05): js/face.js paints the roots along THIS line, so
 * the painted hairline sits right under the shell's edge on every style (it used to follow one fixed landmark line,
 * 1–2 cm off the hair, and ran out at the face layer's own cut edges: a hard jagged stripe).
 * Returns [{ at: [u, v], up: [u, v], down: [u, v] }] in the face texture (0..1, v down), φ from the right temple
 * round the front to the left one, only where the line lies on the face layer; `up` is 6° up into the hair, `down`
 * 12° down the brow (past the hairline strip's longest hairs, 5–9°). null: bald / no cap / no face layer.
 */
export async function faceEdge(ctx, styleId) {
  const { faceMesh, at } = ctx;
  if (!faceMesh || !styleId) return null;
  const S = await hairStyles(at), st = (S.styles || S)[styleId];
  const cap = st?.pieces?.find(p => p.kind === 'cap' && p.hat !== 'only');
  if (!cap) return null;
  const shape = headShape(ctx), key = `${faceMesh.geometry.uuid}|${styleId}`;
  if (edgeCache.has(key)) return edgeCache.get(key);
  let F = faceTriCache.get(faceMesh.geometry.uuid);
  if (!F) {   // the face layer's triangles in head space + their texture points
    const g = faceMesh.geometry, pos = g.attributes.position, uv = g.attributes.uv, v = new ctx.THREE.Vector3();
    const idx = g.index ? g.index.array : [...Array(pos.count).keys()], C = shape.C;
    const P = new Float32Array(idx.length * 3), U = new Float32Array(idx.length * 2);
    idx.forEach((q, n) => {
      v.fromBufferAttribute(pos, q); if (faceMesh.isSkinnedMesh) v.applyMatrix4(faceMesh.bindMatrix);
      P[n * 3] = v.x - C[0]; P[n * 3 + 1] = v.y - C[1]; P[n * 3 + 2] = v.z - C[2]; U[n * 2] = uv.getX(q); U[n * 2 + 1] = uv.getY(q);
    });
    faceTriCache.set(faceMesh.geometry.uuid, F = { P, U });
  }
  const o = [0, 0, 0];
  const hit = (thD, phD) => {   // the face texture point straight out from the skull's middle, or null
    const d = dirOf(thD * DEG, phD * DEG); let best = Infinity, bu = null;
    for (let k = 0; k < F.P.length; k += 9) {
      const A = F.P.subarray(k, k + 3), B2 = F.P.subarray(k + 3, k + 6), C2 = F.P.subarray(k + 6, k + 9);
      const t = rayTri(o, d, A, B2, C2);
      if (t > 0 && t < best) {
        // barycentric weights of the hit for the texture point
        const p = [d[0] * t, d[1] * t, d[2] * t], e1 = V3.sub(B2, A), e2 = V3.sub(C2, A), ep = V3.sub(p, A);
        const d11 = V3.dot(e1, e1), d12 = V3.dot(e1, e2), d22 = V3.dot(e2, e2), dp1 = V3.dot(ep, e1), dp2 = V3.dot(ep, e2), den = d11 * d22 - d12 * d12 || 1e-12;
        const wb = (d22 * dp1 - d12 * dp2) / den, wc = (d11 * dp2 - d12 * dp1) / den, wa = 1 - wb - wc, n = k / 9 * 3;
        best = t; bu = [F.U[n * 2] * wa + F.U[n * 2 + 2] * wb + F.U[n * 2 + 4] * wc, F.U[n * 2 + 1] * wa + F.U[n * 2 + 3] * wb + F.U[n * 2 + 5] * wc];
      }
    }
    return bu;
  };
  const line = capLine(cap), out = [];
  for (let ph = -110; ph <= 110; ph += 2.5) {
    const th = line(ph), p = hit(th, ph);
    if (!p) continue;
    out.push({ at: p, up: hit(th - 6, ph) || p, down: hit(th + 12, ph) || hit(th + 6, ph) || p, ph });
  }
  const res = out.length > 1 ? out : null;
  edgeCache.set(key, res);
  return res;
}

// ------------------------------------------------------------------------------------------------ the layer
export async function createHair(ctx) {
  const { THREE, bones, bodyMesh, group, at } = ctx;
  const [S, BEARDS, F] = await Promise.all([hairStyles(at), beardStyles(at), faceData(at, ctx.body)]);
  const shape = headShape(ctx);
  const head = bones.Head;
  let mesh = null, cur = null, headId = null, headSig = "", hat = null, version = 0, dyn = null, trimmed = 0;
  // O15: the look's beard (data/beards.json id), hair extra { id, color }, the colour the mesh is drawn in, and what the
  // worn head item does to the beard ('keep' | 'trim' | 'hide', js/tabard.js beardRule)
  let beardId = null, extra = null, color = '#4a3020', beardRule = 'keep', beardTrimmed = 0, grey = 0;   // grey (O16a): 1 = an older look
  const LM = beardLandmarks(F, shape.Minv);
  const Mh = shape.M, MhInv = shape.Minv;
  const _w = new THREE.Matrix4(), _l = new THREE.Matrix4(), _v = new THREE.Vector3(), _hm = new THREE.Matrix4();

  function rule(id) {
    const it = id && ctx.D.items.items[id]; if (!it) return 'keep';
    const h = it.hair && typeof it.hair === 'object' ? it.hair[ctx.body] : it.hair;   // may be per body
    return h || (it.hidesHair ? 'hide' : 'keep');
  }

  /** Press a head-space point inside the hat (4 mm under its inner surface). */
  function press(p, extra = 0, wide = false) {   // extra: room (m) for a swinging strand's width; wide: the wide zone
    if (!hat) return p;
    const r = Math.hypot(p[0], p[1], p[2]); if (r < 1e-6) return p;
    if (below(p, r, extra)) return easeUnder(p, r, extra);   // O13: under the hat's real edge the hair hangs free
    const rh = lookupMin(wide ? hat.Rw : hat.R, p[0], p[1], p[2]); if (rh !== rh) return p;
    const lim = rh - 0.004 * shape.k - extra; if (r <= lim) return p;
    // where a rim sits on the skin there is no room for hair: it goes under the rim even if that is under the skin
    // (hidden there by the skin and the hat alike; keeping it on the skin poked it through the rim, 2026-11-23)
    const f = lim / r; return [p[0] * f, p[1] * f, p[2] * f];
  }

  /**
   * O15 (lead review 2026-12-06): a beard strand's rest shape lies ON the chest. Built from the chin straight down it ran
   * inside the neck / chest colliders, so the physics pushed the free points out and the strand kinked forward 60-80°
   * where it met the chest. Here, at the pose of the moment: from its pinned points the strand goes down (world down,
   * leaning 10% forward) a segment at a time, each point pushed out of the body's capsules (+ the strand's radius) and
   * the direction carried on from there, so the rest is a smooth curve over the chest and the strand only sways.
   */
  function restOnChest(Ph, cols) {
    group.updateWorldMatrix(true, true); head.updateWorldMatrix(true, false);
    _hm.copy(head.matrixWorld).multiply(Mh); cols.update();
    const toHead = _l.copy(_hm).invert(), caps = cols.list.filter(c => c.b && c.src?.bone !== 'neck_01').map(c => {
      const a = _v.fromArray(c.a).applyMatrix4(toHead).toArray(), b = _v.fromArray(c.b).applyMatrix4(toHead).toArray();
      return { a, b, r: c.r / _hm.getMaxScaleOnAxis(), tm: c.src?.bone === 'spine_03' ? NECK_T : 1 };
    });
    const down = V3.norm(_v.set(0, -1, 0).transformDirection(toHead).toArray());
    const fwd = V3.norm([0, 0, 1]);
    const out = (p, m) => {
      for (let it = 0; it < 3; it++) for (const c of caps) {
        const ab = V3.sub(c.b, c.a), t = Math.max(0, Math.min(c.tm, V3.dot(V3.sub(p, c.a), ab) / (V3.dot(ab, ab) || 1)));
        const q = V3.add(c.a, V3.mul(ab, t)), d = V3.sub(p, q), L = V3.len(d), want = c.r + m;
        if (L < want && L > 1e-6) p = V3.add(q, V3.mul(d, want / L));
      }
      return p;
    };
    for (const ch of Ph.chains) {
      if (!ch.beard || ch.sheet) continue;
      const ids = ch.ids, seg = ids.slice(1).map((id, i) => V3.len(V3.sub(Ph.rest[id], Ph.rest[ids[i]]))), m = Ph.rad[ids[0]] * 1.15;
      // the strand keeps its own sideways spread (a forked beard's two points part)
      const spread = V3.norm(V3.sub(Ph.rest[ids[ids.length - 1]], Ph.rest[ids[1]]))[0] * 1.6;
      const base = V3.norm(V3.add(V3.add(down, V3.mul(fwd, 0.1)), [spread, 0, 0]));
      let dir = base;
      for (let i = 1; i < ids.length; i++) {
        const prev = Ph.rest[ids[i - 1]];
        let p = i === 1 ? Ph.rest[ids[1]] : V3.add(prev, V3.mul(dir, seg[i - 1]));
        p = out(p, m);
        p = V3.add(prev, V3.mul(V3.norm(V3.sub(p, prev)), seg[i - 1]));   // keep the strand's length
        p = out(p, m);
        if (i > 1) dir = V3.norm(V3.add(V3.mul(V3.norm(V3.sub(p, prev)), 0.6), V3.mul(base, 0.4)));
        Ph.rest[ids[i]] = p;
      }
    }
  }

  /** O15: a beard point past the worn item (a ray from inside the skull crosses the item first) goes in to 3 mm under
   *  the item, never into the skin (where the item lies on the skin it stays, and the trim cuts it). */
  function tuckBeard(p) {
    const r = Math.hypot(p[0], p[1], p[2]); if (r < 1e-6 || !p.length) return p;
    const h = segHits(ivoxNow, 0, 0, 0, p[0], p[1], p[2]); if (!h.length) return p;
    const want = r * h[0] - 0.003 * shape.k, skin = lookup(shape.R, p[0], p[1], p[2]) + 0.0012 * shape.k;
    if (!(want > skin)) return p;
    const f = want / r; return [p[0] * f, p[1] * f, p[2] * f];
  }
  let ivoxNow = null;

  /** O13: is a head-space point below the hat's real edge (by 1.5°, plus a swinging strand's width up to 4°)? */
  function below(p, r, extra = 0) {
    if (!hat?.edge || o13Off()) return false;
    const th = Math.acos(Math.max(-1, Math.min(1, p[1] / r))) / DEG, e = edgeAt(hat, Math.atan2(p[0], p[2]) / DEG);
    if (e !== e) return th > 25;
    return th > e + 1.5 + Math.min(4, extra / r / DEG);
  }

  /** O13: just below the hat's edge (within 9°) hair eases in under the rim — never into the skin — so the strip
   *  coming out from under the brim does not cut through the brim's lower edge (those triangles are trimmed: notches). */
  function easeUnder(p, r, extra) {
    const th = Math.acos(Math.max(-1, Math.min(1, p[1] / r))) / DEG, e = edgeAt(hat, Math.atan2(p[0], p[2]) / DEG);
    if (e !== e || th - e >= 9) return p;
    const rw = lookupMin(hat.Rw, p[0], p[1], p[2]); if (rw !== rw) return p;
    const tgt = Math.max(lookup(shape.R, p[0], p[1], p[2]) + 0.002 * shape.k, rw - 0.004 * shape.k - extra);
    if (r <= tgt) return p;
    const f = (r + (tgt - r) * (1 - smooth((th - e) / 9))) / r;
    return [p[0] * f, p[1] * f, p[2] * f];
  }

  /** O14c: a swinging point below the hat's edge stays clear of a brim that slopes down past it: inside the brim's
   *  nearest surface (with room for the strand's width), or — where that leaves no room over the skin (a brim lying on
   *  the neck) — outside its farthest one. Above the edge and past the measured rows: unchanged. */
  function clearBrim(p, extra = 0) {
    const B = hat?.brim; if (!B || o14Off()) return p;
    const r = Math.hypot(p[0], p[1], p[2]); if (r < 1e-6) return p;
    const th = Math.acos(Math.max(-1, Math.min(1, p[1] / r))) / DEG, ph = Math.atan2(p[0], p[2]) / DEG;
    const j = Math.round(((ph + 180) % 360 + 360) % 360 / (360 / EDGE_N)) % EDGE_N, e = hat.edge[j];
    if (e !== e) return p;
    const i = Math.round((th - e) / BRIM_STEP); if (i < 0 || i >= BRIM_ROWS) return p;
    const rin = B.rin[j * BRIM_ROWS + i]; if (rin !== rin) return p;
    const m = 0.004 * shape.k + extra, skin = lookup(shape.R, p[0], p[1], p[2]);
    let want = r;
    if (r > rin - m) {
      if (skin !== skin || rin - m > skin + 0.002 * shape.k) want = rin - m;            // under the brim
      else { const ro = B.rout[j * BRIM_ROWS + i]; if (r < ro + m) want = ro + m; }    // no room under it: round it
    }
    if (want === r) return p;
    const f = want / r; return [p[0] * f, p[1] * f, p[2] * f];
  }

  /** O14c (2026-12-06): a curtain's `fall` (degrees; a style's `under` knob): under a hat, below the part the hat
   *  presses in, no segment points more than `fall` out from straight down — the rest of the column follows. Pressed
   *  under the hat its upper points sit close to the head and the free ends kinked out from there (the wolf cut's
   *  ends flared out like wings under every hat: 20-28° past straight down, bare it is 15°). */
  function fallChain(ch, rest, t) {
    const ids = ch.ids;
    for (let i = 1; i < ids.length; i++) {
      const a0 = rest[ids[i - 1]], p = rest[ids[i]], d = V3.sub(p, a0), len = V3.len(d), h = Math.hypot(a0[0], a0[2]) || 1, o = [a0[0] / h, 0, a0[2] / h];
      const out = V3.dot(d, o), down = -d[1]; if (out <= Math.max(0, down) * t || len < 1e-6) continue;
      const dn = V3.add(V3.sub(d, V3.mul(o, out)), V3.mul(o, Math.max(0, down) * t));
      const np = V3.add(a0, V3.mul(V3.norm(dn), len));
      const sk = lookup(shape.R, np[0], np[1], np[2]), r = V3.len(np);
      const q = sk === sk && r < sk + 0.003 * shape.k ? V3.mul(np, (sk + 0.003 * shape.k) / r) : np;   // never into the skin
      const sh = V3.sub(q, p);
      for (let j = i; j < ids.length; j++) rest[ids[j]] = V3.add(rest[ids[j]], sh);
    }
  }

  /** press() for a swinging point (th0: its chain's root θ; null = not a chain point): pressed only where there is
   *  room under the hat. Where pressing would push it into the scalp it is out from under the hat (hanging below a
   *  brim that rests on the neck, or swinging past a wide brim's edge): the widened hat grid's cover there is not
   *  real, and pressing it crushed curtains and tails up into the neck and the head (2026-12-01: the kettle helm on
   *  the woman, the wizard hat). */
  function pressHanging(p, th0, extra = 0, wide = false) {
    const q = press(p, extra, wide); if (q === p || th0 == null) return q;
    return Math.hypot(q[0], q[1], q[2]) < lookup(shape.R, p[0], p[1], p[2]) + extra + 0.004 * shape.k ? p : q;
  }

  async function build() {
    const v = ++version;
    const style = cur && S.styles[cur.id];
    const r = rule(headId);
    // O15: the beard shows whatever the hair does (a hood hides the hair, not the beard); a closed face cover hides it
    // (beardRule 'hide', js/tabard.js), any other head item trims what would poke through it. Extras go with the hair.
    const hairOn = !!(style && r !== 'hide' && style.pieces?.length);
    const bst = beardId && BEARDS?.styles[beardId], beardOn = !!(bst?.pieces?.length && LM && beardRule !== 'hide' && !o15Off());
    const extraOn = !o15Off() && !!(extra && r !== 'hide' && (hairOn || extra.id === 'headband' || extra.id === 'flower'));
    hat = null; let ivox = null;
    const it = headId && ctx.D.items.items[headId];
    if (r === 'under' && (hairOn || extraOn)) {
      if (it?.attach) hat = await hatShape(ctx, shape, it.attach);
      if (v !== version) return;
    }
    if (it?.attach && ((beardOn && beardRule === 'trim') || extraOn)) {
      ivox = await itemVox(ctx, shape, [].concat(it.attach)[0], headSig);
      if (v !== version) return;
    }
    if (mesh) { mesh.parent?.remove(mesh); mesh.geometry.dispose(); mesh = null; dyn = null; }
    if (!hairOn && !beardOn && !extraOn) return;
    const K = makeKit(shape), B = makeBuilder();
    if (hat) {
      // how far down a root may go: the base of the skull (140°) at the sides (lower is under the jaw), but at the
      // back the neck: a brim resting close to the nape (the kettle helm, tipped back) leaves no room above it
      const floorAt = ph => { const b = Math.max(0, -Math.cos(ph * DEG)); return 140 + 16 * b * b; };
      K.clamp = (t, ph) => Math.min(t, floorAt(ph));
      K.tuck = !o13Off();
      K.edgeAt = ph => edgeAt(hat, ph);
      // is a piece rooted at θ clear of the hat? Its footprint (the root, out from it, up and to each side by its
      // half-width: a tie, the tube, a bun) must lie inside the hat by 4 mm or where the hat does not reach
      const FOOT = [[0, 0, 0], [1.1, 0, 0], [0.6, 0.6, 0], [0.6, 0, 0.8], [0.6, 0, -0.8], [0, 0.6, 0]];
      const clear = (t, ph, lift, half) => {
        const p0 = K.S(t, ph, lift), o = V3.norm(p0), up = V3.mul(K.downT(t, ph), -1), e = K.eastT(ph);
        for (const [a, b, c] of FOOT) {
          const p = V3.add(V3.add(V3.add(p0, V3.mul(o, a * half)), V3.mul(up, b * half)), V3.mul(e, c * half));
          const rh = lookupMin(hat.R, p[0], p[1], p[2]);
          if (rh === rh && V3.len(p) > rh - 0.004 * K.k) return false;
        }
        return true;
      };
      // the hat grid is 5° wide and a thin brim edge can slip between two of its rays (the kettle helm at the very
      // back): a root takes the lowest answer of its own bearing and 5° either side
      K.below = (th, ph, lift = 0, half = 0) => Math.max(below1(th, ph, lift, half), below1(th, ph - 5, lift, half), below1(th, ph + 5, lift, half));
      const below1 = (th, ph, lift, half) => {    // below the hat's edge, plus `half` (m: the piece's half-width)
        const floor = floorAt(ph);
        // the LAST covered angle going down (a tipped brim can leave a gap between the crown and the brim's back edge)
        // (only where the hat is within 3 cm of the skin: a wide brim far out does not block hair hanging under it)
        let last = -1;
        for (let t = th; t < floor; t += 2) { const p = K.S(t, ph, 0), r = lookupMin(hat.R, p[0], p[1], p[2]); if (r === r && r < V3.len(p) + 0.03 * K.k) last = t; }
        if (last < 0) return th;
        // below that rim by the piece's half-width; then on down (at the back, onto the neck) until it is clear of the
        // brim: a brim within ~3 cm of the nape is the rim for tails, curtains and buns (2026-12-01, kettle helm)
        let t = Math.min(140, last + 5 + half / 0.12 / DEG);
        while (t < floor && !clear(t, ph, lift, half)) t += 2;
        // no room at all (the brim lies on the neck): Infinity — a tail or bun stays tucked inside the hat (dropped);
        // curtains and locks clamp to the floor (K.clamp)
        return t >= floor && !clear(floor, ph, lift, half) ? Infinity : Math.min(floor, t);
      };
    }
    const Ph = { rest: [], pin: [], pull: [], rad: [], links: [], chains: [] };
    const covered = r === 'under';
    const pieces = hairOn ? style.pieces : [];
    // the style's own hairline: under a hat a front lock pushed down below it would hang over the bare forehead and eyes
    // (armour pilot 2026-12-02: the short style's fringe locks under the kettle helm, circlet and tiara showed as dark
    // slashes across the face) — buildLocks drops those instead
    const capP = pieces.find(p => p.kind === 'cap');
    K.line = covered && capP ? hairline(capP.line || [56, 64, 92, 76, 118, 145], capP.skew || 0) : null;
    for (const P0 of pieces) {
      let P = covered && P0.under ? { ...P0, ...P0.under } : P0;   // `under`: this piece's knobs under a hat
      // O13: hair pressed down by a hat spills a little lower at the back and sides (2-8° past its own hairline, longer
      // ragged tips): short styles showed almost nothing under a brim. Strand caps only (a buzz or a curl cap stays).
      if (K.tuck && P.kind === 'cap' && P.hat !== 'only' && ['cap', 'curl'].includes(P.tex || 'cap') && !(P0.under && P0.under.line)) {
        const L = P.line || [56, 64, 92, 76, 118, 145];
        P = { ...P, line: L.map((v, i) => v + [0, 0, 2, 4, 6, 8][i]), fringe: (P.fringe ?? 9) * 1.5 };
      }
      if (covered && P.hat === 'drop') continue;
      if (!covered && P.hat === 'only') continue;
      if (P.kind === 'tail') buildTail(B, K, P, Ph, shape);
      else if (P.kind === 'sheet') buildSheet(B, K, P, Ph);
      else BUILD[P.kind]?.(B, K, P);
    }
    // O15: the beard, then the extras, after the hair in both buckets: [hair | beard | extras] statics, the same swinging
    const nsH = B.st.pos.length / 3, ndH = B.dy.pos.length / 3, nChH = Ph.chains.length;
    if (beardOn) buildBeard(B, makeKit(shape), LM, bst, KIT, Ph, shape);
    const nsB = B.st.pos.length / 3, ndB = B.dy.pos.length / 3;
    if (extraOn) buildExtra(B, makeKit(shape), {
      id: extra.id, rgb: linRGB(extra.color), outer: hairOuter(B.st, nsH, K),
      tails: Ph.chains.slice(0, nChH).map((c, ci) => ({ ...c, ci })).filter(c => c.kind === 'tail' && c.w0),
      covered: p => !!(hat?.vox && segCrossesHat(hat.vox, 0, 0, 0, p[0] * 1.6, p[1] * 1.6, p[2] * 1.6)),
      line: capP ? hairline(capP.line || [56, 64, 92, 76, 118, 145], capP.skew || 0) : null,
    }, KIT);
    const beardTrim = beardOn && beardRule === 'trim' && ivox ? ivox : null; ivoxNow = beardTrim;
    // statics: pressed under the hat, then head space -> Head bone frame
    const st = B.st, dy = B.dy, ns = st.pos.length / 3, nd = dy.pos.length / 3, N = ns + nd;
    const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), col = new Float32Array(N * 4), tint = new Float32Array(N);
    const P2 = [];
    for (let i = 0; i < ns; i++) {
      const q0 = [st.pos[i * 3], st.pos[i * 3 + 1], st.pos[i * 3 + 2]];
      // a tie (not tinted) sits where its tail starts: never half-tucked; extras never pressed; the beard tucks under a
      // hood / coif it would poke through (lead review: a straight cut edge where it was only trimmed)
      const p = i < nsH ? (st.tint[i] ? press(q0) : q0) : i < nsB && beardTrim ? tuckBeard(q0) : q0;
      P2.push(p); P2[i].tucked = p !== q0;
    }
    if (hat) {
      // a triangle with one corner tucked under the hat and the next just below the rim cut through the brim: points
      // next to a tucked point (two rings out) lie down on the scalp, so the hair dives under the rim (2026-11-23)
      const nb = Array.from({ length: ns }, () => []);
      for (let t = 0; t < st.idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = st.idx[t + e], b2 = st.idx[t + (e + 1) % 3]; nb[a].push(b2); nb[b2].push(a); }
      let ring = new Set(); for (let i = 0; i < ns; i++) if (P2[i].tucked) ring.add(i);
      const done = new Set(ring);
      for (let pass = 0; pass < 2; pass++) {
        const next = new Set();
        for (const i of ring) for (const j of nb[i]) if (!done.has(j) && j < nsH && st.tint[j]) { next.add(j); done.add(j); }
        for (const j of next) {
          const p = P2[j], r = Math.hypot(p[0], p[1], p[2]), rw = lookupMin(hat.Rw, p[0], p[1], p[2]);
          if (below(p, r)) continue;   // O13: below the real edge it stays where it grows (crossing triangles are trimmed)
          let floor = lookup(shape.R, p[0], p[1], p[2]) + 0.004;
          if (rw === rw) floor = Math.min(floor, rw - 0.004 * shape.k);   // a rim on the skin: under it, even under the skin
          if (r > floor) { const f = floor / r; P2[j] = [p[0] * f, p[1] * f, p[2] * f]; }
        }
        ring = next;
      }
    }
    for (let i = 0; i < ns; i++) {
      const p = P2[i];
      _v.set(p[0], p[1], p[2]).applyMatrix4(Mh); pos.set([_v.x, _v.y, _v.z], i * 3);
      _v.set(st.nor[i * 3], st.nor[i * 3 + 1], st.nor[i * 3 + 2]).transformDirection(Mh); nor.set([_v.x, _v.y, _v.z], i * 3);
    }
    uv.set(st.uv); uv.set(dy.uv, ns * 2); col.set(st.col); col.set(dy.col, ns * 4); tint.set(st.tint); tint.set(dy.tint, ns);
    if (grey > 0) greyTint(tint, st, ns, nsH, nsB, ndH, ndB);
    // trim (P2c): static triangles that still cross the hat's real surface are left out
    let sIdx = st.idx; trimmed = 0; beardTrimmed = 0;
    if (hat?.vox || ivox) {
      const flat = new Float32Array(ns * 3); P2.forEach((p, i) => { flat[i * 3] = p[0]; flat[i * 3 + 1] = p[1]; flat[i * 3 + 2] = p[2]; });
      sIdx = [];
      for (let t = 0; t < st.idx.length; t += 3) {
        const a = st.idx[t], b2 = st.idx[t + 1], c = st.idx[t + 2];
        // O15: hair against the hat as before; the beard against the worn item (trim rule); extras against either
        const vx = a < nsH ? hat?.vox : a < nsB ? beardTrim : (hat?.vox || ivox);
        if (vx && triCrossesHat(vx, flat, a * 3, b2 * 3, c * 3)) { if (a < nsH) trimmed++; else beardTrimmed++; continue; }
        sIdx.push(a, b2, c);
      }
    }
    const idx = sIdx.concat(dy.idx.map(i => i + ns));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(nd ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(nd ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    g.setAttribute('tint', new THREE.BufferAttribute(tint, 1));
    g.setIndex(N > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    mesh = new THREE.Mesh(g, material(THREE, color));
    mesh.name = 'hair:' + (hairOn ? cur.id : 'none') + (beardOn ? '+' + beardId : ''); mesh.frustumCulled = false;
    // O15c: the dyed extras' vertices (js/lod.js draws them in their own colour in the far mesh)
    mesh.userData.dyed = extraOn ? [[nsB, ns], [ns + ndB, N]] : null;
    mesh.userData.beard = beardOn ? beardId : null;
    mesh.userData.beardRange = beardOn ? [[nsH, nsB], [ns + ndH, ns + ndB]] : null;   // tests/qa-beard.mjs
    head.add(mesh);
    if (nd) {
      const beardPt = new Uint8Array(Ph.rest.length);   // O15: the beard's own chain points (no hat press: it hangs from the chin)
      for (const ch of Ph.chains) if (ch.beard) for (const i of ch.ids) beardPt[i] = 1;
      if (hat) Ph.rest = Ph.rest.map((p, i) => beardPt[i] ? p : pressHanging(p, Ph.rth[i]));   // under a hat the tails start tucked too
      if (hat && !o14Off()) for (const ch of Ph.chains) if (ch.fall >= 0) fallChain(ch, Ph.rest, Math.tan(ch.fall * DEG));
      const V = new Verlet(Ph.rest.length);
      Ph.pin.forEach((x, i) => { V.pin[i] = x; V.pull[i] = Ph.pull[i]; V.rad[i] = Ph.rad[i]; });
      for (const [a, b2, s] of Ph.links) V.link(a, b2, s);
      V.damping = (hairOn ? style.damping : null) ?? 0.05; const damp0 = V.damping; V.jump = 0.5; V.iters = 6;   // 6 passes: a 9-point tail stays within ~5% of its length
      const cols = bodyColliders(bodyMesh, bones, ['neck', 'torso', 'shoulders', 'arms'], [{ a: [0, 0, 0], r: shape.rHead, update(c) {
        _v.set(0, -0.004, -0.004).applyMatrix4(_hm); c.a[0] = _v.x; c.a[1] = _v.y; c.a[2] = _v.z; c.r = shape.rHead * _hm.getMaxScaleOnAxis();
      } }]);
      if (Ph.chains.some(c => c.beard && !c.sheet)) { restOnChest(Ph, cols); V.noNeck = beardPt; }   // the chin's strands: no neck / head collider
      // O15: which swinging triangles are beard (trimmed against the worn item, never lifted out from under a hat)
      const kindT = new Uint8Array(dy.idx.length / 3); for (let t = 0; t < dy.idx.length; t += 3) kindT[t / 3] = dy.idx[t] >= ndH && dy.idx[t] < ndB ? 1 : 0;
      dyn = { V, Ph, cols, ns, nd, ndH, ndB, damp0, frozen: null, half: (Math.random() * 3) | 0, held: 0,   // half: O16b, staggered so people at a reduced rate do not all write on the same frame
        beardPt, kindT, bvox: beardTrim, bind: Float32Array.from(dy.bind), restW: new Float32Array(Ph.rest.length * 3),
        // trim (P2c): the swinging triangles' place in the mesh index, their own corners, their head-space points
        dI0: sIdx.length, dIdx: Uint32Array.from(dy.idx, i => i + ns), HS: hat?.vox || beardTrim ? new Float32Array(nd * 3) : null, cut: 0,
        P: new Float32Array(Ph.rest.length * 3), T: new Float32Array(Ph.rest.length * 3), Sd: new Float32Array(Ph.rest.length * 3), Nn: new Float32Array(Ph.rest.length * 3) };
      writeRest();
    }
  }

  /** Before the first physics step: swinging parts drawn at their rest shape (head space → bone frame). */
  function writeRest() {
    const { Ph, ns, nd, bind, P } = dyn;
    Ph.rest.forEach((p, i) => { P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2]; });
    for (const ch of Ph.chains) ch.sideW = ch.side0;
    frames(); writeDyn(Mh, true);
    void ns; void nd; void bind;
  }

  /** Per chain point: position (already in dyn.P), tangent, side, normal. */
  function frames() {
    const { Ph, P, T, Sd, Nn } = dyn;
    for (const ch of Ph.chains) {
      const ids = ch.ids, n = ids.length;
      for (let i = 0; i < n; i++) {
        const a = ids[Math.max(0, i - 1)] * 3, b = ids[Math.min(n - 1, i + 1)] * 3, k = ids[i] * 3;
        let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        T[k] = tx; T[k + 1] = ty; T[k + 2] = tz;
        let sx, sy, sz;
        if (ch.sheet) {       // side: toward the next column
          const { first, cols, c } = ch.sheet, A = Ph.chains[first + Math.max(0, c - 1)].ids[i] * 3, Bq = Ph.chains[first + Math.min(cols - 1, c + 1)].ids[i] * 3;
          sx = P[Bq] - P[A]; sy = P[Bq + 1] - P[A + 1]; sz = P[Bq + 2] - P[A + 2];
        } else if (i === 0) { sx = ch.sideW[0]; sy = ch.sideW[1]; sz = ch.sideW[2]; }
        else { const q = ids[i - 1] * 3; sx = Sd[q]; sy = Sd[q + 1]; sz = Sd[q + 2]; }   // carried down the chain
        const d = sx * tx + sy * ty + sz * tz; sx -= d * tx; sy -= d * ty; sz -= d * tz;
        const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
        Sd[k] = sx; Sd[k + 1] = sy; Sd[k + 2] = sz;
        Nn[k] = ty * sz - tz * sy; Nn[k + 1] = tz * sx - tx * sz; Nn[k + 2] = tx * sy - ty * sx;
      }
    }
  }

  /** Dynamic vertices from the chain points. `toBone` maps the points' space to the Head bone frame. */
  function writeDyn(toBone, headSpace) {
    const { Ph, P, T, Sd, Nn, bind, ns } = dyn, g = mesh.geometry, pos = g.attributes.position.array, nor = g.attributes.normal.array;
    const e = toBone.elements;
    const hm = headSpace ? null : _l.copy(MhInv);        // bone frame -> head space for the hat press
    for (let j = 0, vi = ns; j < bind.length; j += 6, vi++) {
      const ids = Ph.chains[bind[j]].ids, f = bind[j + 1], a = bind[j + 2], bb = bind[j + 3], na = bind[j + 4], nb = bind[j + 5];
      const n = ids.length, i0 = Math.min(n - 2, Math.floor(f)), t = f - i0;
      const i_1 = ids[Math.max(0, i0 - 1)] * 3, k0 = ids[i0] * 3, k1 = ids[i0 + 1] * 3, k2 = ids[Math.min(n - 1, i0 + 2)] * 3;
      const t2 = t * t, t3 = t2 * t;
      const c0 = -0.5 * t3 + t2 - 0.5 * t, c1 = 1.5 * t3 - 2.5 * t2 + 1, c2 = -1.5 * t3 + 2 * t2 + 0.5 * t, c3 = 0.5 * t3 - 0.5 * t2;
      let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0;
      for (let c = 0; c < 3; c++) {
        const px = P[i_1 + c] * c0 + P[k0 + c] * c1 + P[k1 + c] * c2 + P[k2 + c] * c3;
        const s = Sd[k0 + c] * (1 - t) + Sd[k1 + c] * t, m = Nn[k0 + c] * (1 - t) + Nn[k1 + c] * t;
        const val = px + s * a + m * bb, nv = s * na + m * nb;
        if (c === 0) { x = val; nx = nv; } else if (c === 1) { y = val; ny = nv; } else { z = val; nz = nv; }
      }
      let X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (hat || dyn.HS) {
        const he = (headSpace ? null : hm.elements);
        const hp = headSpace ? [x, y, z] : [he[0] * X + he[4] * Y + he[8] * Z + he[12], he[1] * X + he[5] * Y + he[9] * Z + he[13], he[2] * X + he[6] * Y + he[10] * Z + he[14]];
        const isBeard = vi - ns >= dyn.ndH && vi - ns < dyn.ndB;   // O15: the beard is never pressed under a hat
        const q = !hat || isBeard ? hp : clearBrim(press(hp, Math.abs(a) + Math.abs(bb), true), Math.abs(a) + Math.abs(bb));   // O14c: clear of a sloping brim
        if (q !== hp) { _v.set(q[0], q[1], q[2]).applyMatrix4(Mh); X = _v.x; Y = _v.y; Z = _v.z; }
        if (dyn.HS) { const o = (vi - ns) * 3; dyn.HS[o] = q[0]; dyn.HS[o + 1] = q[1]; dyn.HS[o + 2] = q[2]; }
      }
      pos[vi * 3] = X; pos[vi * 3 + 1] = Y; pos[vi * 3 + 2] = Z;
      const NX = e[0] * nx + e[4] * ny + e[8] * nz, NY = e[1] * nx + e[5] * ny + e[9] * nz, NZ = e[2] * nx + e[6] * ny + e[10] * nz, nl = Math.hypot(NX, NY, NZ) || 1;
      nor[vi * 3] = NX / nl; nor[vi * 3 + 1] = NY / nl; nor[vi * 3 + 2] = NZ / nl;
    }
    // O16b: only the swinging part goes up to the graphics card each frame (the still hair, beard and extras stay)
    g.attributes.position.addUpdateRange(ns * 3, dyn.nd * 3); g.attributes.normal.addUpdateRange(ns * 3, dyn.nd * 3);
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
    if (dyn.HS && (hat?.vox || dyn.bvox)) trimDyn(g);   // (hat is null for a moment while a new head item is being measured)
  }

  /** Trim (P2c): a swinging triangle crossing the hat's real surface is blanked (all three corners on one vertex) for
   *  this frame; it comes back as soon as it swings clear.
   *  O14c (2026-12-06): first its corners still inside the hat are brought out to just under the hat's real edge, on
   *  the skin (hidden under the hat either way); only a triangle that still crosses after that is blanked. A curtain
   *  tucked under a brim that dips (the kettle helm, low at the back) or past an ear flap had a column inside the hat
   *  next to one hanging free: every triangle between them crossed the brim and the running curtain showed holes
   *  (25-120 blanked a frame). */
  /** O16c: does a hair point (its offset in dyn.HS) hang out from under the hat (below its edge)? 2 = no (inside),
   *  1 = yes, 3 = yes but within 8° under the edge. */
  function hangsFree(o) {
    const HS = dyn.HS, x = HS[o], y = HS[o + 1], z = HS[o + 2], r = Math.hypot(x, y, z); if (r < 1e-6) return false;
    const th = Math.acos(Math.max(-1, Math.min(1, y / r))) / DEG, e = edgeAt(hat, Math.atan2(x, z) / DEG);
    if (!(e === e && th > e + 1.5)) return 2;
    return th < e + 8 ? 3 : 1;   // 3: free, but just under the edge (under an ear flap's bottom, on the neck)
  }
  /** O16c: how far (degrees) a hair point hangs below the hat's edge at its bearing (negative: inside the hat). */
  function edgeMargin(o) {
    const HS = dyn.HS, x = HS[o], y = HS[o + 1], z = HS[o + 2], r = Math.hypot(x, y, z) || 1, e = edgeAt(hat, Math.atan2(x, z) / DEG);
    return e === e ? Math.acos(Math.max(-1, Math.min(1, y / r))) / DEG - e : 180;
  }
  function liftOut(g, x) {
    const { dIdx, HS, ns } = dyn, pos = g.attributes.position.array, H = hat.vox;
    const moved = dyn.moved || (dyn.moved = new Uint8Array(HS.length / 3)); moved.fill(0);
    const k = shape.k; let any = false;
    // O16c: which corners of the crossing triangles hang free, as they are before anything moves (a point moved below
    // the edge must not count as free for its neighbours: the down moves cascaded along a column under an ear flap)
    const free = dyn.free || (dyn.free = new Uint8Array(HS.length / 3)); free.fill(0);
    if (!o16Off()) for (let t = 0; t < dIdx.length; t += 3) if (x[t / 3] && !dyn.kindT[t / 3]) for (let q = 0; q < 3; q++) { const o = (dIdx[t + q] - ns) * 3; free[o / 3] = hangsFree(o); }
    for (let pass = o16Off() ? 1 : 0; pass < 2; pass++) for (let t = 0; t < dIdx.length; t += 3) {   // O16c: sideways moves first, then down
      if (!x[t / 3] || dyn.kindT[t / 3]) continue;   // O15: a beard triangle is only blanked
      let fq = -1;
      if (pass === 0) {   // the corner that hangs free farthest from under the edge: the others go round toward it
        let best = -Infinity;
        for (let q = 0; q < 3; q++) { const o = (dIdx[t + q] - ns) * 3; if (free[o / 3] !== 2) { const m = edgeMargin(o); if (m > best) { best = m; fq = q; } } }
        if (fq < 0 || best < 1.5) continue;
      }
      for (let q = 0; q < 3; q++) {
        const vi = dIdx[t + q], o = (vi - ns) * 3; if (moved[o / 3]) continue;
        const px = HS[o], py = HS[o + 1], pz = HS[o + 2], r = Math.hypot(px, py, pz); if (r < 1e-6) continue;
        const th = Math.acos(Math.max(-1, Math.min(1, py / r))) / DEG, ph = Math.atan2(px, pz) / DEG, e = edgeAt(hat, ph);
        // already out from under the hat — O16c: in the sideways pass a point within 8° under the edge still goes when the
        // edge at the free corner is 6°+ higher (an ear flap's bottom: the strand from there to the free corner wraps the
        // flap's corner)
        if (e !== e || (th > e + 1.5 && !(pass === 0 && th < e + 8 && e - edgeAt(hat, Math.atan2(HS[(dIdx[t + fq] - ns) * 3], HS[(dIdx[t + fq] - ns) * 3 + 2]) / DEG) > 6))) continue;
        // O16c (2026-12-06): beside an ear flap (the trail cap) the hat's edge drops steeply at the flap's back: a column
        // under the flap next to one hanging free behind it. Going DOWN to under the flap's bottom left the triangle still
        // crossing the flap's back corner (20-55 blanked a frame). When a corner of the triangle hangs free, this point
        // slides round the head toward it, at its own height, to just past the hat's edge (never into the skin).
        const f = pass === 0 && q !== fq ? (dIdx[t + fq] - ns) * 3 : -1;
        if (pass === 0 && f < 0) continue;
        if (f >= 0) {
          const fx = HS[f], fz = HS[f + 2], dp = ((Math.atan2(fx, fz) / DEG - ph + 540) % 360) - 180, dir = Math.sign(dp);
          let p2 = NaN;
          for (let s2 = 2.5; dir && s2 <= Math.min(45, Math.abs(dp) + 2.5); s2 += 2.5) { const e2 = edgeAt(hat, ph + dir * s2); if (e2 !== e2 || th > e2 + 2) { p2 = ph + dir * s2; break; } }
          const dd = p2 === p2 ? dirOf(th * DEG, p2 * DEG) : null, rs = dd ? lookup(shape.R, dd[0], dd[1], dd[2]) : NaN;
          if (rs === rs) {
            const R = Math.max(r, rs + 0.003 * k);
            HS[o] = dd[0] * R; HS[o + 1] = dd[1] * R; HS[o + 2] = dd[2] * R;
            _v.set(HS[o], HS[o + 1], HS[o + 2]).applyMatrix4(Mh); pos[vi * 3] = _v.x; pos[vi * 3 + 1] = _v.y; pos[vi * 3 + 2] = _v.z;
            moved[o / 3] = 1; any = true; continue;
          }
        }
        const d = dirOf((e + 2) * DEG, ph * DEG), rr = lookup(shape.R, d[0], d[1], d[2]); if (rr !== rr) continue;
        const R = rr + 0.003 * k;
        HS[o] = d[0] * R; HS[o + 1] = d[1] * R; HS[o + 2] = d[2] * R;
        _v.set(HS[o], HS[o + 1], HS[o + 2]).applyMatrix4(Mh); pos[vi * 3] = _v.x; pos[vi * 3 + 1] = _v.y; pos[vi * 3 + 2] = _v.z;
        moved[o / 3] = 1; any = true;
      }
    }
    if (!any) return;
    g.attributes.position.needsUpdate = true;
    for (let t = 0; t < dIdx.length; t += 3) {                       // test again what the moves touched
      const a = dIdx[t] - ns, b = dIdx[t + 1] - ns, c = dIdx[t + 2] - ns;
      if (!dyn.kindT[t / 3] && (x[t / 3] || moved[a] || moved[b] || moved[c])) x[t / 3] = triCrossesHat(H, HS, a * 3, b * 3, c * 3) ? 1 : 0;
    }
    void ns;
  }
  /** O16b: the swinging triangles' edges, each once (per kind: hair / beard are tested against different items). */
  function edgeTable(dIdx, ns, kindT) {
    const key = new Map(), A = [], B = [], tri = new Int32Array(dIdx.length);
    for (let t = 0; t < dIdx.length; t += 3) for (let q = 0; q < 3; q++) {
      let a = dIdx[t + q] - ns, b = dIdx[t + (q + 1) % 3] - ns; if (a > b) { const x = a; a = b; b = x; }
      const k = (kindT[t / 3] * 2 ** 21 + a) * 2 ** 21 + b;
      let ei = key.get(k); if (ei === undefined) { ei = A.length; key.set(k, ei); A.push(a); B.push(b); }
      tri[t + q] = ei;
    }
    return { tri, a: Int32Array.from(A), b: Int32Array.from(B), seen: new Uint32Array(A.length), hit: new Uint8Array(A.length), mark: 0 };
  }
  function trimDyn(g) {
    const { dI0, dIdx, HS, ns } = dyn, out = g.index.array, H = hat?.vox;
    let changed = false, cut = 0;
    const X = dyn.X || (dyn.X = new Uint8Array(dIdx.length / 3));
    // O16b: each edge is tested once a frame (neighbouring triangles share them: about half the tests), asked only when
    // a triangle needs it (the first crossing edge settles the triangle)
    const E = dyn.edges || (dyn.edges = edgeTable(dIdx, ns, dyn.kindT));
    E.mark = (E.mark + 1) & 0x3fffffff || 1;
    for (let t = 0, ti = 0; t < dIdx.length; t += 3, ti++) {
      const vx = dyn.kindT[ti] ? dyn.bvox : H;   // O15: a beard triangle against the worn item (trim rule)
      if (!vx) { X[ti] = 0; continue; }
      let hit = 0;
      for (let q = 0; q < 3 && !hit; q++) {
        const ei = E.tri[t + q];
        if (E.seen[ei] !== E.mark) {
          const a3 = E.a[ei] * 3, b3 = E.b[ei] * 3; E.seen[ei] = E.mark;
          E.hit[ei] = segCrossesHat(vx, HS[a3], HS[a3 + 1], HS[a3 + 2], HS[b3], HS[b3 + 1], HS[b3 + 2]) ? 1 : 0;
        }
        hit = E.hit[ei];
      }
      X[ti] = hit;
    }
    if (H && !o14Off() && X.some(Boolean)) liftOut(g, X);
    for (let t = 0; t < dIdx.length; t += 3) {
      const a = dIdx[t], b = dIdx[t + 1], c = dIdx[t + 2];
      const x = X[t / 3];
      const k = dI0 + t, B = x ? a : b, C = x ? a : c;
      if (x) cut++;
      if (out[k] !== a || out[k + 1] !== B || out[k + 2] !== C) { out[k] = a; out[k + 1] = B; out[k + 2] = C; changed = true; }
    }
    dyn.cut = cut;
    if (changed) { g.index.addUpdateRange(dI0, dIdx.length); g.index.needsUpdate = true; }   // O16b: the swinging part only
  }

  /**
   * O16a: an older look's grey, written into the tint (1 + grey; the material greys by it). Hair: grey at the temples and
   * over the ears (strongest just above the ear, fading up the side and toward the face and the back), a little salt
   * everywhere else; the swinging hair has no head-space place at build, so it gets the salt only. Beard: flecks — a
   * share of its points (seeded by the point, so the same beard greys the same way) in grey.
   */
  function greyTint(tint, st, ns, nsH, nsB, ndH, ndB) {
    const hash = i => { let x = (i * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return (x >>> 8) / 16777216; };
    for (let i = 0; i < nsH; i++) {
      if (!(tint[i] > 0)) continue;
      const x = st.pos[i * 3], y = st.pos[i * 3 + 1], z = st.pos[i * 3 + 2], r = Math.hypot(x, y, z) || 1;
      const th = Math.acos(Math.max(-1, Math.min(1, y / r))) / DEG, ph = Math.abs(Math.atan2(x, z) / DEG);
      const side = Math.max(0, 1 - Math.abs(ph - 80) / 40), low = Math.max(0, Math.min(1, (th - 60) / 35));
      tint[i] = 1 + Math.min(0.85, 0.12 + 0.7 * side * low + (hash(i) < 0.1 ? 0.3 : 0));
    }
    for (let i = nsH; i < nsB; i++) if (tint[i] > 0) tint[i] = 1 + (hash(i) < 0.38 ? 0.75 : 0.1);
    for (let i = ns; i < ns + ndH; i++) if (tint[i] > 0) tint[i] = 1 + (hash(i) < 0.15 ? 0.45 : 0.14);
    for (let i = ns + ndH; i < ns + ndB; i++) if (tint[i] > 0) tint[i] = 1 + (hash(i) < 0.38 ? 0.75 : 0.1);
  }
  /** O16b: past SWING.far the points are kept in the head's own frame (the mesh already holds their last shape) … */
  function freeze() {
    const V = dyn.V;
    if (!V.ready) { dyn.frozen = { none: true }; return; }
    _l.copy(head.matrixWorld).invert(); const e = _l.elements, P = new Float32Array(V.p.length);
    for (let i = 0; i < P.length; i += 3) {
      const x = V.p[i], y = V.p[i + 1], z = V.p[i + 2];
      P[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    dyn.frozen = { P }; dyn.held = 0;
  }
  /** … and come back where the head is now, standing still (no swing from the time away, no teleport reset). */
  function thaw() {
    const V = dyn.V, F = dyn.frozen; dyn.frozen = null;
    if (F.none) return;
    group.updateWorldMatrix(true, false); head.updateWorldMatrix(true, false);
    const e = head.matrixWorld.elements, P = F.P;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      V.p[i] = V.q[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; V.p[i + 1] = V.q[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; V.p[i + 2] = V.q[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    dyn.thawed = true; V.acc = 0;
  }

  const api = {
    get id() { return cur?.id || null; },
    get mesh() { return mesh; },
    get rule() { return rule(headId); },
    styles: S.styles,
    /** { id, color, beard?, extra? } (a Chibi 2.6 look's hair; O15: + the look's beard id and hair extra { id, color })
     *  or null. Unknown hair ids fall back to 'short'; unknown beards / extras are none. */
    async set(h) {
      const ng = h?.grey > 0 ? 1 : 0;
      const next = h && h.id && h.id !== 'none' ? { id: S.styles[h.id] ? h.id : (S.aliases?.[h.id] || 'short'), color: h.color || '#4a3020' } : null;
      const nb = h?.beard && BEARDS.styles[h.beard]?.pieces?.length ? h.beard : null;
      const nx = h?.extra?.id && h.extra.id !== 'none' && BEARDS.extras[h.extra.id] ? { id: h.extra.id, color: h.extra.color || '#b8323a' } : null;
      const ncol = h?.color || '#4a3020';
      const same = (next?.id || null) === (cur?.id || null) && nb === beardId && (nx?.id || null) === (extra?.id || null) && (nx?.color || null) === (extra?.color || null) && ng === grey;
      if (same && ncol === color && (mesh || (!next && !nb && !nx))) return;
      if (same && mesh) { cur = next; color = ncol; mesh.material = material(THREE, ncol); return; }
      cur = next; beardId = nb; extra = nx; color = ncol; grey = ng; await build();
    },
    /** O15: the beard id shown (null: none / stubble, painted only) and the hair extra. */
    get beard() { return beardId; },
    get extra() { return extra; },
    get beardRule() { return beardRule; },
    /** The head item now worn (or null): picks the hair's version under it (data/items.json `hair` rule). */
    setHead(id, sig = '', bRule = 'keep') {   // sig: the worn item's geometry (O12: a re-fit when its shape changes, e.g. the drape); bRule: O15 beard rule
      id = id || null; if (id === headId && sig === headSig && bRule === beardRule) return api.ready; headId = id; headSig = sig; beardRule = bRule;
      api.ready = build(); return api.ready;
    },
    ready: Promise.resolve(),
    update(dt, dist = 0, extra = null) {   // extra (O18): the worn rigid pieces' shapes (js/worn-fit.js) the strands keep out of
      if (!dyn || !mesh) return;
      const { V, Ph, cols, P } = dyn;
      if (!o16Off()) {   // O16b: the swing tiers (SWING)
        if (dist > (dyn.frozen ? SWING.far - SWING.band : SWING.far)) { if (!dyn.frozen) freeze(); return; }
        if (dyn.frozen) thaw();
        const every = dist > SWING.mid ? 3 : dist > SWING.near ? 2 : 1;
        if (every > 1) { dyn.held += dt; if (++dyn.half < every) return; dyn.half = 0; dt = dyn.held; dyn.held = 0; }
        else if (dyn.held) { dt += dyn.held; dyn.held = 0; }
        const k = Math.min(1, Math.max(0, (dist - (SWING.far - SWING.ease)) / SWING.ease));
        V.damping = dyn.damp0 + (0.45 - dyn.damp0) * k * k;
      }
      group.updateWorldMatrix(true, false); head.updateWorldMatrix(true, false);
      _hm.copy(head.matrixWorld).multiply(Mh);                     // head space -> world
      const e = _hm.elements;
      for (let i = 0; i < Ph.rest.length; i++) {
        const p = Ph.rest[i];
        V.t1[i * 3] = e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12];
        V.t1[i * 3 + 1] = e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13];
        V.t1[i * 3 + 2] = e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14];
      }
      if (dyn.thawed) { V.t0.set(V.t1); dyn.thawed = false; }   // O16b: back from a hold: the pins start where they are now
      for (const ch of Ph.chains) if (!ch.sheet) { _v.set(...ch.side0).transformDirection(_hm); ch.sideW = [_v.x, _v.y, _v.z]; }
      cols.update();
      let C_ = cols;
      if (extra?.length) { const all = dyn.all ||= { list: [] }; all.list.length = 0; for (const c of cols.list) all.list.push(c); for (const c of extra) all.list.push(c); C_ = all; }
      V.step(dt, C_);
      if (hat) {   // the inside of the hat is a collider too: free points it covers go back under it
        _l.copy(_hm).invert(); const ie = _l.elements;
        for (let i = 0; i < Ph.rest.length; i++) {
          if (V.pin[i] || dyn.beardPt[i]) continue;
          const k = i * 3, x = V.p[k], y = V.p[k + 1], z = V.p[k + 2];
          const hp = [ie[0] * x + ie[4] * y + ie[8] * z + ie[12], ie[1] * x + ie[5] * y + ie[9] * z + ie[13], ie[2] * x + ie[6] * y + ie[10] * z + ie[14]];
          const q = clearBrim(pressHanging(hp, Ph.rth?.[i], V.rad[i] * 1.6, true), V.rad[i] * 1.6); if (q === hp) continue;   // O14c: and clear of a sloping brim
          const wx = e[0] * q[0] + e[4] * q[1] + e[8] * q[2] + e[12], wy = e[1] * q[0] + e[5] * q[1] + e[9] * q[2] + e[13], wz = e[2] * q[0] + e[6] * q[1] + e[10] * q[2] + e[14];
          V.q[k] += wx - x; V.q[k + 1] += wy - y; V.q[k + 2] += wz - z; V.p[k] = wx; V.p[k + 1] = wy; V.p[k + 2] = wz;
        }
      }
      P.set(V.p);
      frames();
      writeDyn(_w.copy(head.matrixWorld).invert(), false);
    },
    /** Settle the swinging parts at the current pose (screenshots, a character placed somewhere new). */
    settle() { if (dyn) dyn.V.ready = false; },
    stats() { const g = mesh?.geometry; return g ? { triangles: g.index.count / 3, draws: 1, chains: dyn?.Ph.chains.length || 0, points: dyn?.Ph.rest.length || 0, trimmed, beardTrimmed, swingTrimmed: dyn?.cut || 0 } : { triangles: 0, draws: 0, chains: 0, points: 0, trimmed: 0, beardTrimmed: 0, swingTrimmed: 0 }; },
    /** for tests: head space info */
    _shape: shape, _hat: () => hat, _dyn: () => dyn,
    dispose() { if (mesh) { mesh.parent?.remove(mesh); mesh.geometry.dispose(); mesh = null; } dyn = null; },
  };
  return api;
}
export const _lookupR = (g, x, y, z) => lookup(g, x, y, z);   // tests
