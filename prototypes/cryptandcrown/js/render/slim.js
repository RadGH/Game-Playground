// Reads the small art files that tools/slim.py writes (assets/slim/): meshes and poses, zipped, as steps between 16 bit numbers.
import * as THREE from 'three';
const open = async r => { const b = await r.arrayBuffer(), u = new Uint8Array(b); return u[0] === 31 && u[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; };
async function parts(r) { const b = await open(r), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), at = 4 + n, lo = new Uint8Array(b, at, head.words), hi = new Uint8Array(b, at + head.words, head.words); return { head, lo, hi, small: new Uint8Array(b, at + head.words * 2) }; }
export async function readMeshes(r) {
  const { head, lo, hi, small } = await parts(r), out = {}; let w = 0, s = 0;
  const run = (to, n, from, step, lo0, k) => { let v = 0; for (let i = 0, j = from; i < n; i++, j += step, w++) { v = (v + lo[w] + (hi[w] << 8)) & 65535; to[j] = lo0 + v * k; } };
  for (const m of head.meshes) {
    const g = new THREE.BufferGeometry(), n = m.n, p = new Float32Array(n * 3), u = new Float32Array(n * 2), ix = new Uint16Array(m.i), nn = new Int8Array(n * 4);
    for (let i = 0; i < 3; i++) run(p, n, i, 3, m.p[i], m.p[i + 3]); for (let i = 0; i < 2; i++) run(u, n, i, 2, m.u[i], m.u[i + 2]); run(ix, m.i, 0, 1, 0, 1);
    for (let i = 0; i < 3; i++) for (let j = 0; j < n; j++) nn[j * 4 + i] = small[s++]; g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nn, 4), 3, 0, true));
    if (m.c) { const c = new Uint8Array(n * 4).fill(255); for (let i = 0; i < m.c; i++) for (let j = 0; j < n; j++) c[j * 4 + i] = small[s++]; g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); }
    for (const [key, name, k] of [['b', '_bone', 1], ['d', '_boneb', 1], ['m', '_mix', 1 / 255]]) if (m[key]) { const a = new Float32Array(n); for (let j = 0; j < n; j++) a[j] = small[s++] * k; g.setAttribute(name, new THREE.BufferAttribute(a, 1)); }
    out[m.name] = g;
  }
  return out;
}
export async function readPoses(r) { const { head, lo, hi } = await parts(r), out = new Float32Array(head.floats); let w = 0; for (const q of head.rigs) for (let b = 0; b < q.b; b++) for (let c = 0; c < 12; c++) { let v = 0; for (let f = 0, j = q.o + b * 12 + c; f < q.f; f++, j += q.b * 12, w++) { v = (v + lo[w] + (hi[w] << 8)) << 16 >> 16; out[j] = v * q.k[c]; } } return out; }
