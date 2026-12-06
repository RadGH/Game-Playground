// Tabard O12: which painted toe faces the boot foot pulls out (tools/toe_paint.py reads this).
//   node avatar-3d/tabard/tools/toe-mask.mjs [body…]   -> avatar-3d/tabard/build/toe_mask_<body>.json
// Per Body triangle with a toe vertex: its UVs and how far the boot foot (js/boot-toes.js, the body's BOOT_PARAMS) moved
// each corner (mm). The side walls of the toes — hidden between them when the boots were painted, so painted dark —
// move most: they are what the smooth toe box now shows.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootFootPositions, BOOT_PARAMS } from '../js/boot-toes.js';
const T = join(dirname(fileURLToPath(import.meta.url)), '..');
function body(name) {
  const b = readFileSync(join(T, 'models', name + '.glb')); const jl = b.readUInt32LE(12);
  const G = JSON.parse(b.subarray(20, 20 + jl).toString()); const bin = b.subarray(20 + jl + 8);
  const acc = i => {
    const a = G.accessors[i], bv = G.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const es = { 5126: 4, 5123: 2, 5121: 1, 5125: 4 }[a.componentType], off = (bv.byteOffset || 0) + (a.byteOffset || 0), st = bv.byteStride || n * es;
    const dv = new DataView(bin.buffer, bin.byteOffset), out = new Float64Array(a.count * n);
    const rd = { 5126: o => dv.getFloat32(o, true), 5123: o => dv.getUint16(o, true), 5121: o => dv.getUint8(o), 5125: o => dv.getUint32(o, true) }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = rd(off + k * st + c * es);
    return out;
  };
  const jn = G.skins[0].joints.map(j => G.nodes[j].name);
  const pr = G.meshes[G.nodes.find(n => n.name === 'Body').mesh].primitives[0];
  const pos = Float32Array.from(acc(pr.attributes.POSITION)), nor = Float32Array.from(acc(pr.attributes.NORMAL)), uv = acc(pr.attributes.TEXCOORD_0);
  const jo = acc(pr.attributes.JOINTS_0), w = acc(pr.attributes.WEIGHTS_0), index = Uint32Array.from(acc(pr.indices));
  const toe = new Float32Array(pos.length / 3);
  for (let i = 0; i < toe.length; i++) for (let c = 0; c < 4; c++) if (/^ball(_leaf)?_[lr]$/.test(jn[jo[4 * i + c]])) toe[i] += w[4 * i + c];
  return { pos, nor, uv, index, toe };
}
mkdirSync(join(T, 'build'), { recursive: true });
for (const name of process.argv.slice(2).length ? process.argv.slice(2) : ['male', 'female']) {
  const M = body(name);
  const { pos } = bootFootPositions(M.pos, M.index, M.toe, { normal: M.nor, ...(BOOT_PARAMS[name] || {}) });
  const mv = i => Math.hypot(pos[3 * i] - M.pos[3 * i], pos[3 * i + 1] - M.pos[3 * i + 1], pos[3 * i + 2] - M.pos[3 * i + 2]) * 1000;
  const tris = [];
  for (let t = 0; t < M.index.length; t += 3) {
    const v = [M.index[t], M.index[t + 1], M.index[t + 2]]; if (!v.some(i => M.toe[i] > 0)) continue;
    tris.push({ uv: v.map(i => [+M.uv[2 * i].toFixed(5), +M.uv[2 * i + 1].toFixed(5)]), mm: v.map(i => +mv(i).toFixed(2)) });
  }
  writeFileSync(join(T, 'build', `toe_mask_${name}.json`), JSON.stringify({ body: name, tris }));
  console.log(name, tris.length, 'toe triangles');
}
