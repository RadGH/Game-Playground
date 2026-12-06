// Tabard O11 (owner 2026-12-05): belts on the painted waistline (js/waist-seat.js, data/waist-seat.json, tests/qa-waist.mjs
// in qa.sh) and the boot foot (js/boot-toes.js: boots and shoes smooth the body's modelled toes into one toe box).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootFootPositions, coversToes } from '../js/boot-toes.js';
import { beltSeat, hipItem, waistline } from '../js/waist-seat.js';

const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const J = f => JSON.parse(readFileSync(join(T, f), 'utf8'));
const I = J('data/items.json'), R = J('data/regions.json'), WS = J('data/waist-seat.json');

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

for (const body of ['male', 'female']) test(`boot foot (${body}): only the toes move (at most 5 mm in, 2 cm in all), the sole stays down, the clefts fill`, () => {
  const M = bodyMesh(body);
  const { pos, moved } = bootFootPositions(M.pos, M.index, M.toe, { normal: M.nor });
  assert.ok(moved > 150, `${moved} toe vertices moved`);
  let inward = 0, far = 0, low = 0, worst = 0;
  const floor = Math.min(...[...Array(M.toe.length).keys()].filter(i => M.toe[i] > 0).map(i => M.pos[3 * i + 1]));
  for (let i = 0; i < M.toe.length; i++) {
    const d = [0, 1, 2].map(c => pos[3 * i + c] - M.pos[3 * i + c]), len = Math.hypot(...d);
    if (!M.toe[i]) { if (len > 0) far++; continue; }
    worst = Math.max(worst, len);
    if (d[0] * M.nor[3 * i] + d[1] * M.nor[3 * i + 1] + d[2] * M.nor[3 * i + 2] < -0.0051) inward++;
    if (pos[3 * i + 1] < floor - 1e-6) low++;
  }
  assert.equal(far, 0, 'vertices away from the toes moved');
  assert.equal(low, 0, 'the sole dropped below the ground');
  assert.ok(inward < 6, `${inward} vertices moved more than 5 mm into the foot`);
  assert.ok(worst < 0.0201, `a toe vertex moved ${(worst * 100).toFixed(1)} cm`);
  // the clefts: how deep the toe surface dips in between its neighbours — summed over the toe points, the amount the
  // middle of each point's neighbours lies OUTSIDE it along its outward normal (a cleft between toes; 0 on a smooth or
  // rounded surface)
  const nb = new Map(), key = i => [0, 1, 2].map(c => Math.round(M.pos[3 * i + c] * 1e5)).join(',');
  const rep = new Map(); for (let i = 0; i < M.toe.length; i++) if (!rep.has(key(i))) rep.set(key(i), i);
  for (let t = 0; t < M.index.length; t += 3) for (let e = 0; e < 3; e++) {
    const p = rep.get(key(M.index[t + e])), q = rep.get(key(M.index[t + (e + 1) % 3])); if (p === q) continue;
    if (!nb.has(p)) nb.set(p, new Set()); if (!nb.has(q)) nb.set(q, new Set()); nb.get(p).add(q); nb.get(q).add(p);
  }
  const rough = P => {
    let s = 0;
    for (const i of rep.values()) {
      if (!(M.toe[i] > 0.5) || !nb.has(i)) continue;
      const c = [0, 0, 0]; for (const q of nb.get(i)) for (let k = 0; k < 3; k++) c[k] += P[3 * q + k] / nb.get(i).size;
      const d = [0, 1, 2].reduce((x, k) => x + (c[k] - P[3 * i + k]) * M.nor[3 * i + k], 0);
      if (d > 0) s += d;
    }
    return s;
  };
  const r0 = rough(M.pos), r1 = rough(pos);
  assert.ok(r1 < r0 * 0.6, `clefts ${(r0 * 1000).toFixed(1)} -> ${(r1 * 1000).toFixed(1)} mm`); console.log(`${body} clefts ${(r0 * 1000).toFixed(0)} -> ${(r1 * 1000).toFixed(0)} mm`);
});

test('boots and shoes cover the toes; sandals, foot-wraps and bare feet keep them', () => {
  const feet = Object.entries(I.items).filter(([, it]) => it.slot === 'feet');
  const bare = feet.filter(([, it]) => !coversToes(it)).map(([id]) => id);
  for (const id of bare) assert.match(id + ' ' + I.items[id].name, /sandal|wrap/i, `${id} keeps its toes`);
  for (const id of ['town_sandals', 'trade_monk_shoes', 'sandals_mossgrove', 'trade_beggar_wraps']) assert.ok(bare.includes(id), id);
  for (const id of ['farm_riding_boots', 'farm_plimsolls', 'trade_noble_slippers', 'town_turnshoes']) assert.ok(coversToes(I.items[id]), id);
  assert.equal(coversToes(null), false, 'no feet item = bare feet');
});

test('belt seats name worn hip items, go up only, and stay snug', () => {
  const D = { items: I, regions: R, waistSeat: WS };
  for (const body of ['male', 'female']) for (const [id, s] of Object.entries(WS.seat[body] || {})) {
    const it = I.items[id]; assert.ok(it, `${body}: ${id} is an item`);
    assert.ok((it.boxes || R.slots[it.slot]).includes('torso_lower'), `${id} paints the hips`);
    assert.ok(s.dz > 0 && s.dz <= 0.08, `${body}/${id}: up ${s.dz}`);
    for (const k of ['kx', 'ky']) assert.ok(s[k] > 0.6 && s[k] <= 1.05, `${body}/${id}: ${k} ${s[k]}`);
  }
  // the owner's shot: the woman in the Ranch shirt + jeans
  const worn = { chest: 'farm_ranch_shirt', legs: 'farm_ranch_jeans', belt: 'belt_farm_ranch' };
  assert.equal(hipItem(D, worn), 'farm_ranch_jeans');
  assert.ok(beltSeat(D, 'female', worn).dz > 0.02, 'the ranch belt goes up on the woman');
  assert.ok(beltSeat(D, 'male', worn).dz < 0.02, 'and stays about where it was on the man');
});

test('waistline: where the trousers under the belt end going up; nothing when the belt is worn over another garment', () => {
  const ys0 = -2, step = 0.3, band = [9.5, 14];
  const prof = f => Array.from({ length: 110 }, (_, i) => f(ys0 + i * step));
  const jeans = [0.2, 0.3, 0.5], tan = [0.8, 0.6, 0.3], white = [0.95, 0.95, 0.95], green = [0.2, 0.5, 0.4], grey = [0.5, 0.5, 0.55];
  // jeans to 19 cm, a tan shirt over it (the owner's shot): found near 19, over the belt's top
  const a = waistline(prof(y => (y < 19 ? jeans : tan)), ys0, step, band);
  assert.ok(a.edge > 17 && a.edge <= 19.2, `edge ${a.edge}`);
  // jeans to 13.5 (under the belt's top), then a striped shirt and a darker panel higher up: the first change counts
  const b = waistline(prof(y => (y < 13.5 ? jeans : y < 20 ? (Math.floor(y) % 2 ? white : tan) : grey)), ys0, step, band);
  assert.ok(b.edge != null && b.edge < 14.5, `edge ${b.edge}`);
  // plate legs under a padded coat the belt is worn on, a breastplate edge at 22: no waistline
  const c = waistline(prof(y => (y < 8 ? grey : y < 22 ? green : grey)), ys0, step, band);
  assert.equal(c.edge, null, c.why);
});
