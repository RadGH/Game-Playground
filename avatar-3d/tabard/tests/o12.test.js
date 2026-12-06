// Tabard O12 leftovers (2026-12-05): the boot toe box seen from above (js/boot-toes.js `hull`, BOOT_PARAMS), the skull
// skin riding the Head bone (js/hair.js rigidSkull) and the head items' drape / crown data (js/hat-nape.js,
// data/hat-nape.json — measured by tests/qa-hat-nape.mjs in qa.sh).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootFootPositions, BOOT_PARAMS } from '../js/boot-toes.js';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The Body mesh of a body file: positions, index, normals, and the toe bones' weight per vertex. */
function bodyMesh(body) {
  const b = readFileSync(join(T, 'models', body + '.glb')); const jl = b.readUInt32LE(12);
  const G = JSON.parse(b.subarray(20, 20 + jl).toString()); const bin = b.subarray(20 + jl + 8);
  const acc = i => {
    const a = G.accessors[i], bv = G.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const Ty = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array, 5125: Uint32Array }[a.componentType];
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0), es = Ty.BYTES_PER_ELEMENT, st = bv.byteStride || n * es;
    const out = new (Ty === Float32Array ? Float32Array : Float64Array)(a.count * n);
    const dv = new DataView(bin.buffer, bin.byteOffset);
    const rd = { 5126: (o) => dv.getFloat32(o, true), 5123: (o) => dv.getUint16(o, true), 5121: (o) => dv.getUint8(o), 5125: (o) => dv.getUint32(o, true) }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = rd(off + k * st + c * es);
    return out;
  };
  const jn = G.skins[0].joints.map(j => G.nodes[j].name);
  const pr = G.meshes[G.nodes.find(n => n.name === 'Body').mesh].primitives[0];
  const pos = acc(pr.attributes.POSITION), nor = acc(pr.attributes.NORMAL), jo = acc(pr.attributes.JOINTS_0), w = acc(pr.attributes.WEIGHTS_0);
  const index = Uint32Array.from(acc(pr.indices));
  const toe = new Float32Array(pos.length / 3);
  for (let i = 0; i < toe.length; i++) for (let c = 0; c < 4; c++) if (/^ball(_leaf)?_[lr]$/.test(jn[jo[4 * i + c]])) toe[i] += w[4 * i + c];
  return { pos, nor, index, toe };
}

/** The deepest notch in the toes' front outline seen from above (m): per foot, the silhouette's front edge (the farthest
 *  forward the toe surface reaches, every 1 mm across) against its own convex envelope — the step between the big toe
 *  and the smaller toes. The outer 6 mm at each side are left out (the outline turns back there). */
function notch(M, P) {
  let worst = 0;
  for (const side of [-1, 1]) {
    const tris = [];
    for (let t = 0; t < M.index.length; t += 3) { const v = [M.index[t], M.index[t + 1], M.index[t + 2]]; if (v.some(i => M.toe[i] > 0.3) && v.every(i => Math.sign(P[3 * i]) === side)) tris.push(v); }
    let x0 = Infinity, x1 = -Infinity; for (const v of tris) for (const i of v) { x0 = Math.min(x0, P[3 * i]); x1 = Math.max(x1, P[3 * i]); }
    const curve = [];
    for (let x = x0 + 0.006; x <= x1 - 0.006; x += 0.001) {
      let front = -Infinity;
      for (const v of tris) for (let e = 0; e < 3; e++) {
        const p = v[e], q = v[(e + 1) % 3], xp = P[3 * p], xq = P[3 * q]; if ((xp - x) * (xq - x) > 0 || xp === xq) continue;
        const t = (x - xp) / (xq - xp); front = Math.max(front, P[3 * p + 2] + (P[3 * q + 2] - P[3 * p + 2]) * t);
      }
      if (front > -Infinity) curve.push([x, front]);
    }
    const H = [];   // upper convex envelope of the front edge
    for (const p of curve) { while (H.length >= 2 && (H[H.length - 1][0] - H[H.length - 2][0]) * (p[1] - H[H.length - 2][1]) - (H[H.length - 1][1] - H[H.length - 2][1]) * (p[0] - H[H.length - 2][0]) >= 0) H.pop(); H.push(p); }
    for (const [x, z] of curve) {
      let e = 0; for (let k = 0; k + 1 < H.length; k++) if (H[k][0] <= x && x <= H[k + 1][0]) { const t = (x - H[k][0]) / ((H[k + 1][0] - H[k][0]) || 1); e = H[k][1] + (H[k + 1][1] - H[k][1]) * t; }
      worst = Math.max(worst, e - z);
    }
  }
  return worst;
}

for (const body of ['male', 'female']) test(`boot foot (${body}): the toe box is convex from above where O12 asks for it; only toes move; the sole stays down`, () => {
  const M = bodyMesh(body);
  const o11 = bootFootPositions(M.pos, M.index, M.toe, { normal: M.nor }).pos;
  const o12 = bootFootPositions(M.pos, M.index, M.toe, { normal: M.nor, ...(BOOT_PARAMS[body] || {}) }).pos;
  const n0 = notch(M, M.pos), n1 = notch(M, o11), n2 = notch(M, o12);
  console.log(`${body} toe outline notch: bare ${(n0 * 1000).toFixed(1)} mm, O11 boot ${(n1 * 1000).toFixed(1)} mm, O12 boot ${(n2 * 1000).toFixed(1)} mm`);
  if (BOOT_PARAMS[body]?.hull) assert.ok(n2 <= Math.min(0.001, n1 * 0.5), `notch ${(n1 * 1000).toFixed(1)} -> ${(n2 * 1000).toFixed(1)} mm`);
  const floor = Math.min(...[...Array(M.toe.length).keys()].filter(i => M.toe[i] > 0).map(i => M.pos[3 * i + 1]));
  let far = 0, below = 0;
  for (let i = 0; i < M.toe.length; i++) {
    const len = Math.hypot(o12[3 * i] - M.pos[3 * i], o12[3 * i + 1] - M.pos[3 * i + 1], o12[3 * i + 2] - M.pos[3 * i + 2]);
    if (!M.toe[i] && len > 0) far++;
    if (M.toe[i] && o12[3 * i + 1] < floor - 1e-6) below++;
  }
  assert.equal(far, 0, 'vertices away from the toes moved');
  assert.equal(below, 0, 'toe points dropped below the sole');
});

test('head items: the drape / crown tables are well formed (24 directions, small numbers) and every body has a depth field', () => {
  const H = JSON.parse(readFileSync(join(T, 'data/hat-nape.json'), 'utf8'));
  for (const body of ['male', 'female']) {
    const F = H.field?.[body];
    assert.ok(F && F.dims?.length === 3 && F.Minv?.length === 16, `${body}: depth field`);
    assert.equal(Buffer.from(F.depth, 'base64').length, F.dims[0] * F.dims[1] * F.dims[2], `${body}: depth field size`);
    for (const [pid, a] of Object.entries(H.hem?.[body] || {})) { assert.equal(a.length, 24, pid); assert.ok(a.every(x => x >= 0 && x <= 30), pid); }
    for (const [pid, mm] of Object.entries(H.crown?.[body] || {})) assert.ok(mm > 0 && mm <= 8, pid);
  }
});
