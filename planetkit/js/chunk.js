// Planet Kit — one ground patch as plain arrays (runs in a worker, in node for the tests, never needs three.js).
//
//   buildPatch(gen, { f, level, i, j }, N) → {
//     key, f, level, i, j, N, center: [x, y, z] (metres from the body's centre, full precision),
//     position  Float32 ×3  vertex − center (small numbers: precise on the GPU)
//     morph     Float32 ×3  how far the vertex moves to sit on the PARENT patch's surface (geomorph target − position)
//     normal / normalC  Int8 ×3  this patch's normal / the parent's normal at that spot
//     color / colorC    Uint8 ×4 this patch's ground colour + forest canopy (alpha) / the parent's
//     hh        Float32 ×2  true height above sea (not clamped at the sea) here / the parent's — the shader draws sea
//                           where it is below 0, so the coast is sharp at any distance
//     edge      Uint8       which patch sides a vertex lies on (1 = u-min, 2 = u-max, 4 = v-min, 8 = v-max; 16 = skirt)
//     minH, maxH, radius    height range and the bounding-sphere radius around center
//   }
//
// Why the arrays come in pairs: a patch is drawn morphing towards its parent with distance (and over its first
// ~0.4 s on screen), so the moment a patch splits into four or four merge back, the picture is identical — no pop.
// Odd vertices morph onto the straight line / diagonal between their even neighbours, exactly the parent's triangle;
// the parent's heights, normals and colours come from the same functions at twice the spacing. Skirts (a short
// curtain hanging from every edge) hide any hairline gap left by float rounding.
import { faceDir, nodeRect, nodeSize, nodeKey } from './sphere.js';

const B = 2;                                  // border points on every side (normals and colour filters read ±2)

export function patchVertexCount(N) { return (N + 1) * (N + 1) + 4 * (N + 1); }

/** Triangle indices for an N×N patch with skirts (shared by every patch of that N). */
export function patchIndices(N) {
  const V = N + 1, idx = [];
  const at = (a, b) => b * V + a;
  for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
    idx.push(at(a, b), at(a + 1, b), at(a + 1, b + 1), at(a, b), at(a + 1, b + 1), at(a, b + 1));
  }
  // skirts: perimeter in order, each border vertex k has its skirt copy at V*V + k
  const ring = perimeter(N);
  const base = V * V;
  for (let k = 0; k < ring.length; k++) {
    const k2 = (k + 1) % ring.length;
    const t0 = at(...ring[k]), t1 = at(...ring[k2]), s0 = base + k, s1 = base + k2;
    if (ring[k][2] !== ring[k2][2]) continue;                // not along one side (corner wrap)
    idx.push(t0, s0, t1, t1, s0, s1, t0, t1, s0, t1, s1, s0);  // both windings (one-sided let a 1-pixel hole through at 300 km)
  }
  return new Uint32Array(idx);
}

/** The border vertices of the grid in order, each [a, b, side]; corners appear once per side they belong to. */
export function perimeter(N) {
  const out = [];
  for (let a = 0; a <= N; a++) out.push([a, 0, 2]);
  for (let b = 0; b <= N; b++) out.push([N, b, 1]);
  for (let a = N; a >= 0; a--) out.push([a, N, 3]);
  for (let b = N; b >= 0; b--) out.push([0, b, 0]);
  return out;                                                   // 4(N+1) entries
}

export function buildPatch(gen, node, N) {
  const { f, level, i, j } = node;
  const R = gen.R, seaClamp = gen.kind === 'planet';
  const { u0, v0, s } = nodeRect(level, i, j);
  const du = s / N;
  const hs = nodeSize(R, level) / N;                           // nominal metres between vertices
  const G = N + 1 + 2 * B;
  const P = new Float64Array(G * G * 3), PC = new Float64Array(G * G * 3), D = new Float64Array(G * G * 3);
  const HF = new Float64Array(G * G), HC = new Float64Array(G * G), COL = new Float32Array(G * G * 4), COL2 = new Float32Array(G * G * 4);
  const d = [0, 0, 0], h3 = [0, 0, 0], c3 = [0, 0, 0, 0];
  for (let b = -B; b <= N + B; b++) for (let a = -B; a <= N + B; a++) {
    const g = (b + B) * G + (a + B);
    faceDir(f, u0 + a * du, v0 + b * du, d);
    gen.heights(d[0], d[1], d[2], hs, h3);
    const hf = h3[0], hc = h3[1];
    HF[g] = hf; HC[g] = hc;
    const rf = R + (seaClamp ? Math.max(hf, 0) : hf), rc = R + (seaClamp ? Math.max(hc, 0) : hc);
    P[g * 3] = d[0] * rf; P[g * 3 + 1] = d[1] * rf; P[g * 3 + 2] = d[2] * rf;
    PC[g * 3] = d[0] * rc; PC[g * 3 + 1] = d[1] * rc; PC[g * 3 + 2] = d[2] * rc;
    D[g * 3] = d[0]; D[g * 3 + 1] = d[1]; D[g * 3 + 2] = d[2];
    // the colour as this patch shows it (rivers, roads, towns by how much of a spacing they cover) and as the parent
    // shows it (twice the spacing) — the parent's colours are read only at even points
    gen.colorAt(d[0], d[1], d[2], h3[2], c3, hs);
    COL[g * 4] = c3[0]; COL[g * 4 + 1] = c3[1]; COL[g * 4 + 2] = c3[2]; COL[g * 4 + 3] = c3[3] || 0;
    if (((a + B) & 1) === 0 && ((b + B) & 1) === 0) {
      gen.colorAt(d[0], d[1], d[2], h3[2], c3, hs * 2);
      COL2[g * 4] = c3[0]; COL2[g * 4 + 1] = c3[1]; COL2[g * 4 + 2] = c3[2]; COL2[g * 4 + 3] = c3[3] || 0;
    }
  }
  const gi = (a, b) => (b + B) * G + (a + B);
  const center = faceDir(f, u0 + s / 2, v0 + s / 2).map(x => x * R);

  const V = N + 1, nv = patchVertexCount(N);
  const position = new Float32Array(nv * 3), morph = new Float32Array(nv * 3);
  const normal = new Int8Array(nv * 3), normalC = new Int8Array(nv * 3);
  const color = new Uint8Array(nv * 4), colorC = new Uint8Array(nv * 4);
  const hh = new Float32Array(nv * 2), edge = new Uint8Array(nv);

  const nrm = (arr, g1, g2, g3, g4, out) => {                 // (p[g2] − p[g1]) × (p[g4] − p[g3]), normalised
    const ax = arr[g2 * 3] - arr[g1 * 3], ay = arr[g2 * 3 + 1] - arr[g1 * 3 + 1], az = arr[g2 * 3 + 2] - arr[g1 * 3 + 2];
    const bx = arr[g4 * 3] - arr[g3 * 3], by = arr[g4 * 3 + 1] - arr[g3 * 3 + 1], bz = arr[g4 * 3 + 2] - arr[g3 * 3 + 2];
    let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    out[0] = x / l; out[1] = y / l; out[2] = z / l; return out;
  };
  const tent = (a, b, st, out, C = COL) => {                    // [1 2 1] × [1 2 1] / 16 colour filter at stride st
    out[0] = out[1] = out[2] = out[3] = 0;
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const w = (x === 0 ? 2 : 1) * (y === 0 ? 2 : 1) / 16, g = gi(a + x * st, b + y * st);
      out[0] += C[g * 4] * w; out[1] += C[g * 4 + 1] * w; out[2] += C[g * 4 + 2] * w; out[3] += C[g * 4 + 3] * w;
    }
    return out;
  };
  // parent (coarse) values at even vertices, kept for the odd ones
  const cPos = (a, b, out) => { const g = gi(a, b); out[0] = PC[g * 3]; out[1] = PC[g * 3 + 1]; out[2] = PC[g * 3 + 2]; return out; };
  const cNrm = (a, b, out) => nrm(PC, gi(a - 2, b), gi(a + 2, b), gi(a, b - 2), gi(a, b + 2), out);
  const cCol = (a, b, out) => tent(a, b, 2, out, COL2);
  const cH = (a, b) => HC[gi(a, b)];
  const n1 = [0, 0, 0], n2 = [0, 0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0], k1 = [0, 0, 0, 0], k2 = [0, 0, 0, 0];
  let minH = Infinity, maxH = -Infinity, rad = 0;

  const put = (v, a, b) => {
    const g = gi(a, b);
    // this patch's own values
    const px = P[g * 3] - center[0], py = P[g * 3 + 1] - center[1], pz = P[g * 3 + 2] - center[2];
    position[v * 3] = px; position[v * 3 + 1] = py; position[v * 3 + 2] = pz;
    nrm(P, gi(a - 1, b), gi(a + 1, b), gi(a, b - 1), gi(a, b + 1), n1);
    normal[v * 3] = Math.round(n1[0] * 127); normal[v * 3 + 1] = Math.round(n1[1] * 127); normal[v * 3 + 2] = Math.round(n1[2] * 127);
    tent(a, b, 1, k1);
    for (let c = 0; c < 4; c++) color[v * 4 + c] = Math.round(k1[c] * 255);
    hh[v * 2] = HF[g];
    // the parent's values at this spot
    const ea = (a & 1) === 0, eb = (b & 1) === 0;
    let hc;
    if (ea && eb) { cPos(a, b, p1); cNrm(a, b, n2); cCol(a, b, k2); hc = cH(a, b); }
    else {
      const [a1, b1, a2, b2] = !ea && eb ? [a - 1, b, a + 1, b] : ea && !eb ? [a, b - 1, a, b + 1] : [a - 1, b - 1, a + 1, b + 1];
      cPos(a1, b1, p1); cPos(a2, b2, p2); p1[0] = (p1[0] + p2[0]) / 2; p1[1] = (p1[1] + p2[1]) / 2; p1[2] = (p1[2] + p2[2]) / 2;
      cNrm(a1, b1, n2); const nx = n2[0], ny = n2[1], nz = n2[2]; cNrm(a2, b2, n2); n2[0] += nx; n2[1] += ny; n2[2] += nz;
      const l = Math.hypot(n2[0], n2[1], n2[2]) || 1; n2[0] /= l; n2[1] /= l; n2[2] /= l;
      cCol(a1, b1, k2); const r0 = k2[0], g0 = k2[1], b0 = k2[2], a0 = k2[3]; cCol(a2, b2, k2); k2[0] = (k2[0] + r0) / 2; k2[1] = (k2[1] + g0) / 2; k2[2] = (k2[2] + b0) / 2; k2[3] = (k2[3] + a0) / 2;
      hc = (cH(a1, b1) + cH(a2, b2)) / 2;
    }
    morph[v * 3] = p1[0] - center[0] - px; morph[v * 3 + 1] = p1[1] - center[1] - py; morph[v * 3 + 2] = p1[2] - center[2] - pz;
    normalC[v * 3] = Math.round(n2[0] * 127); normalC[v * 3 + 1] = Math.round(n2[1] * 127); normalC[v * 3 + 2] = Math.round(n2[2] * 127);
    for (let c = 0; c < 4; c++) colorC[v * 4 + c] = Math.round(k2[c] * 255);
    hh[v * 2 + 1] = hc;
    edge[v] = (a === 0 ? 1 : 0) | (a === N ? 2 : 0) | (b === 0 ? 4 : 0) | (b === N ? 8 : 0);
    const hv = seaClamp ? Math.max(HF[g], 0) : HF[g], hcv = seaClamp ? Math.max(hc, 0) : hc;
    minH = Math.min(minH, hv, hcv); maxH = Math.max(maxH, hv, hcv);
    rad = Math.max(rad, Math.hypot(px, py, pz));
  };
  for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) put(b * V + a, a, b);

  // skirts: copy each border vertex, pushed down towards the centre
  const depth = Math.max(2, hs * 3);
  const ring = perimeter(N);
  for (let k = 0; k < ring.length; k++) {
    const [a, b] = ring[k], src = b * V + a, v = V * V + k, g = gi(a, b);
    color[v * 4 + 3] = color[src * 4 + 3]; colorC[v * 4 + 3] = colorC[src * 4 + 3];
    for (let c = 0; c < 3; c++) {
      position[v * 3 + c] = position[src * 3 + c] - D[g * 3 + c] * depth;
      morph[v * 3 + c] = morph[src * 3 + c];
      normal[v * 3 + c] = normal[src * 3 + c]; normalC[v * 3 + c] = normalC[src * 3 + c];
      color[v * 4 + c] = color[src * 4 + c]; colorC[v * 4 + c] = colorC[src * 4 + c];
    }
    hh[v * 2] = hh[src * 2]; hh[v * 2 + 1] = hh[src * 2 + 1];
    edge[v] = edge[src] | 16;
    rad = Math.max(rad, Math.hypot(position[v * 3], position[v * 3 + 1], position[v * 3 + 2]));
  }
  return { key: nodeKey(f, level, i, j), f, level, i, j, N, center, position, morph, normal, normalC, color, colorC, hh, edge, minH, maxH, radius: rad };
}

/** The arrays a patch hands to the page (for postMessage's transfer list). */
export const patchBuffers = p => [p.position.buffer, p.morph.buffer, p.normal.buffer, p.normalC.buffer, p.color.buffer, p.colorC.buffer, p.hh.buffer, p.edge.buffer];
