// Planet Kit — the cube-sphere: six square faces, each a quadtree of patches, pushed out onto a sphere.
// Pure maths, shared by the worker (building patches), the LOD picker and the tests.
//
// Face f has a normal N, a u axis A and a v axis B with A × B = N, so a triangle (u, v) → (u+1, v) → (u+1, v+1) is
// counter-clockwise seen from outside on every face. A point on the face is the cube point N + u·A + v·B (u, v in
// −1 … 1); it goes onto the sphere with the "spherified cube" map (Nowell), which spreads patches evenly and uses only
// + − × and sqrt — so a point on a shared cube edge gives the SAME bits from both faces (no cracks along face seams,
// and the server, a worker and a browser all agree).

export const FACES = [
  { n: [1, 0, 0], a: [0, 0, -1], b: [0, 1, 0] },
  { n: [-1, 0, 0], a: [0, 0, 1], b: [0, 1, 0] },
  { n: [0, 1, 0], a: [1, 0, 0], b: [0, 0, -1] },
  { n: [0, -1, 0], a: [1, 0, 0], b: [0, 0, 1] },
  { n: [0, 0, 1], a: [1, 0, 0], b: [0, 1, 0] },
  { n: [0, 0, -1], a: [-1, 0, 0], b: [0, 1, 0] },
];

/** The cube point of (face, u, v), written into out[0..2]. */
export function cubePoint(f, u, v, out) {
  const F = FACES[f];
  out[0] = F.n[0] + u * F.a[0] + v * F.b[0];
  out[1] = F.n[1] + u * F.a[1] + v * F.b[1];
  out[2] = F.n[2] + u * F.a[2] + v * F.b[2];
  return out;
}

/** Cube point → unit direction (spherified cube). Symmetric in the other two axes, so edges match bit for bit. */
export function cubeToSphere(c, out) {
  const x = c[0], y = c[1], z = c[2];
  const x2 = x * x, y2 = y * y, z2 = z * z;
  out[0] = x * Math.sqrt(1 - (y2 + z2) * 0.5 + (y2 * z2) / 3);
  out[1] = y * Math.sqrt(1 - (x2 + z2) * 0.5 + (x2 * z2) / 3);
  out[2] = z * Math.sqrt(1 - (x2 + y2) * 0.5 + (x2 * y2) / 3);
  return out;
}

const tmp = [0, 0, 0];
/** Unit direction of (face, u, v). */
export function faceDir(f, u, v, out = [0, 0, 0]) { return cubeToSphere(cubePoint(f, u, v, tmp), out); }

/** Which face and (u, v) a CUBE point lies on (for finding neighbours: cube points just past an edge land here). */
export function cubeToFace(c) {
  const ax = Math.abs(c[0]), ay = Math.abs(c[1]), az = Math.abs(c[2]);
  let f;
  if (ax >= ay && ax >= az) f = c[0] > 0 ? 0 : 1;
  else if (ay >= az) f = c[1] > 0 ? 2 : 3;
  else f = c[2] > 0 ? 4 : 5;
  const F = FACES[f];
  const m = Math.max(ax, ay, az);
  const p = [c[0] / m, c[1] / m, c[2] / m];
  return { f, u: p[0] * F.a[0] + p[1] * F.a[1] + p[2] * F.a[2], v: p[0] * F.b[0] + p[1] * F.b[1] + p[2] * F.b[2] };
}

/** Unit direction → cube point (the inverse of cubeToSphere, by Newton's method; good to ~1e-12). */
export function sphereToCube(d) {
  const ax = Math.abs(d[0]), ay = Math.abs(d[1]), az = Math.abs(d[2]);
  const k = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;              // this axis stays ±1
  const [i, j] = [0, 1, 2].filter(x => x !== k);
  const c = [0, 0, 0]; c[k] = Math.sign(d[k]) || 1; c[i] = d[i] / Math.abs(d[k]); c[j] = d[j] / Math.abs(d[k]);
  const ti = d[i] / Math.abs(d[k]), tj = d[j] / Math.abs(d[k]);
  const o = [0, 0, 0];
  const res = () => { cubeToSphere(c, o); return [o[i] / Math.abs(o[k]) - ti, o[j] / Math.abs(o[k]) - tj]; };
  for (let it = 0; it < 12; it++) {
    const r = res(); if (Math.abs(r[0]) + Math.abs(r[1]) < 1e-15) break;
    const h = 1e-7, ci = c[i], cj = c[j];
    c[i] = ci + h; const ri = res(); c[i] = ci;
    c[j] = cj + h; const rj = res(); c[j] = cj;
    const a11 = (ri[0] - r[0]) / h, a21 = (ri[1] - r[1]) / h, a12 = (rj[0] - r[0]) / h, a22 = (rj[1] - r[1]) / h;
    const det = a11 * a22 - a12 * a21 || 1e-30;
    c[i] = Math.max(-1, Math.min(1, ci - (r[0] * a22 - r[1] * a12) / det));
    c[j] = Math.max(-1, Math.min(1, cj - (a11 * r[1] - a21 * r[0]) / det));
  }
  return c;
}

/** Face size in metres for a sphere of radius R (a quarter of the great circle). */
export const faceSize = R => (Math.PI / 2) * R;
/** A patch's nominal size at a level (metres). */
export const nodeSize = (R, level) => faceSize(R) / 2 ** level;

/** u, v range of a patch: level L, column i, row j (0 … 2^L − 1). Exact dyadic numbers. */
export function nodeRect(level, i, j) {
  const s = 2 / 2 ** level;
  return { u0: -1 + i * s, v0: -1 + j * s, s };
}

export const nodeKey = (f, level, i, j) => `${f}/${level}/${i}/${j}`;
export function parseKey(k) { const [f, level, i, j] = k.split('/').map(Number); return { f, level, i, j }; }

export const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
