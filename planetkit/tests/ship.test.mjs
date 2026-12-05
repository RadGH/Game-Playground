// Planet Kit: the player's skyship model (models/ship.json + ship.bin + ship.png, tools/ship/). No browser.
//   node --test planetkit/tests/ship.test.mjs
// The file loads; triangle budget; UVs inside 0..1; feet on y = 0; nose along +z; 10-14 m long; clean mesh (the Tabard
// qa-mesh checks Vehicle Kit uses: no stacked / flat / duplicate faces, no slivers, no broken triangles); sockets where
// a game can use them; the three.js build has one textured-ready material and hidden flames until throttled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { checkMesh } = await import('../../avatar-3d/tabard/tests/qa-mesh.mjs');
const { shipFromData } = await import('../js/shipmodel.js');

const M = new URL('../models/', import.meta.url);
const J = JSON.parse(readFileSync(new URL('ship.json', M), 'utf8'));
const B = readFileSync(new URL(J.bin, M));
const BUF = B.buffer.slice(B.byteOffset, B.byteOffset + B.byteLength);
const TYPES = { f32: Float32Array, u16: Uint16Array, u32: Uint32Array };
const take = k => { const L = J.layout[k]; return new TYPES[L.type](BUF, L.off, L.count * L.size); };
const pos = take('position'), uv = take('uv'), idx = take('index');

test('the model files load and agree', () => {
  for (const f of [J.bin, J.texture, J.textureLow]) assert.ok(existsSync(new URL(f, M)), f);
  assert.equal(J.format, 'planetkit-ship-1');
  assert.equal(pos.length, J.vertices * 3); assert.equal(uv.length, J.vertices * 2);
  assert.equal(idx.length, J.tris * 3);
  for (const i of idx) assert.ok(i < J.vertices);
  assert.ok(pos.every(Number.isFinite));
  const png = readFileSync(new URL(J.texture, M));
  assert.equal(png.readUInt32BE(16), J.textureSize); assert.equal(png.readUInt32BE(20), J.textureSize);
  assert.ok([1024, 2048].includes(J.textureSize));
});

test('triangle budget and UVs inside 0..1', () => {
  assert.ok(J.tris >= 6000 && J.tris <= 15000, `${J.tris} triangles`);
  for (const v of uv) assert.ok(v >= 0 && v <= 1, `uv ${v}`);
});

test('feet on the ground, nose along +z, sizes', () => {
  let lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
  assert.ok(Math.abs(lo[1]) < 1e-3, `lowest point y ${lo[1]}`);
  const len = hi[2] - lo[2]; assert.ok(len >= 10 && len <= 14, `${len} m long`);
  assert.ok(hi[0] - lo[0] >= 7 && hi[0] - lo[0] <= 9.5, `${hi[0] - lo[0]} m wide`);
  assert.ok(Math.abs(J.size.length - len) < 0.01);
  for (const k of [0, 1, 2]) { assert.ok(Math.abs(J.sockets.bounds.min[k] - lo[k]) < 0.01); assert.ok(Math.abs(J.sockets.bounds.max[k] - hi[k]) < 0.01); }
  // the nose is the +z end: the canopy (cockpit) is forward of the middle and the main engine is at the -z end
  assert.ok(J.sockets.cockpit[2] > (lo[2] + hi[2]) / 2, 'cockpit toward +z');
  assert.ok(J.sockets.engines[0].at[2] < lo[2] + 0.2, 'main engine at the back');
  assert.ok(hi[2] > -lo[2] - 1.5, 'roughly centred on the feet');
  // the four feet: y = 0, two each side, mesh points touch the ground under each foot
  const F = J.sockets.feet; assert.equal(F.length, 4);
  for (const f of F) {
    assert.equal(f[1], 0);
    let ground = 0;
    for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 1]) < 1e-3 && Math.hypot(pos[i] - f[0], pos[i + 2] - f[2]) < 0.5) ground++;
    assert.ok(ground >= 8, `foot ${f} sits on the ground (${ground} points)`);
  }
  assert.equal(F.filter(f => f[0] > 0).length, 2);
  // the origin sits between the feet
  const cx = F.reduce((a, f) => a + f[0], 0) / 4, cz = F.reduce((a, f) => a + f[2], 0) / 4;
  assert.ok(Math.abs(cx) < 0.01 && Math.abs(cz) < 1.0, `feet centre ${cx}, ${cz}`);
});

test('sockets: one main engine backwards, four lifts downwards, cockpit inside, hatch on the left on the ground', () => {
  const S = J.sockets;
  assert.equal(S.engines.length, 1); assert.deepEqual(S.engines[0].dir, [0, 0, -1]);
  assert.equal(S.lifts.length, 4);
  for (const l of S.lifts) { assert.deepEqual(l.dir, [0, -1, 0]); assert.ok(l.at[1] > 0.2 && l.at[1] < 2.5, `lift height ${l.at[1]}`); }
  assert.ok(S.cockpit[1] > 3 && S.cockpit[1] < J.size.height, 'cockpit height');
  assert.ok(S.hatch[0] > 1.5 && S.hatch[1] === 0, 'hatch on the left (+x), on the ground');
});

test('clean mesh: no stacked or duplicate faces, no slivers, no broken triangles', () => {
  // checkMesh hashes 1 cm cells, made for 1-4 m props; the 13 m ship is checked at one tenth size, which makes its
  // "two faces within 0.5 mm" test 10 x stricter (5 mm), never looser
  const r = checkMesh({ pos: Float64Array.from(pos, x => x * 0.1), uv: Float64Array.from(uv), tri: Uint32Array.from(idx) }, J.textureSize);
  const faults = ['flat', 'stacked', 'degenerate', 'sliver', 'nonManifold', 'flipped', 'dupFaces'].filter(k => r[k]).map(k => `${k} ${r[k]}`);
  assert.deepEqual(faults, []);
});

test('three.js build: one material, flames hidden until throttled', () => {
  const { group, sockets, size, tris } = shipFromData(J, BUF);
  assert.equal(tris, J.tris); assert.equal(size.length, J.size.length); assert.equal(sockets, J.sockets);
  const mats = new Set(); let drawn = 0;
  group.traverse(o => { if (o.isMesh && o.name === 'ship hull') { mats.add(o.material); drawn += o.geometry.index.count / 3; } });
  assert.equal(mats.size, 1); assert.equal(drawn, J.tris);
  const [mat] = mats; assert.ok(mat.isMeshStandardMaterial && Math.abs(mat.roughness - 0.7) < 1e-9 && Math.abs(mat.metalness - 0.2) < 1e-9);
  const flames = group.children.filter(o => o.name === 'flame');
  assert.equal(flames.length, 5);
  assert.ok(flames.every(f => !f.visible));
  group.userData.setFlame(1, 0);
  assert.equal(flames.filter(f => f.visible).length, 1);
  group.userData.setFlame(0.5, 0.7);
  assert.equal(flames.filter(f => f.visible).length, 5);
  group.userData.setFlame(0, 0);
  assert.ok(flames.every(f => !f.visible));
});
