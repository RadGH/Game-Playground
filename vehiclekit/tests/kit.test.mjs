// Vehicle Kit — the painted models (K2): every model builds and wears the painted atlas (never untextured: lessons rule
// 77), every piece samples only its own atlas tile, meshes are clean (no stacked / squashed layers, no slivers, no
// broken triangles — the Tabard qa-mesh checks), triangle budgets hold, the footprint is the contract's (so a game's
// drawn == driven sizes still match), sizes against a 1.8 m person (rules 21 / 84), wheels on the ground, sockets where
// a body can use them, paint swaps rewrite colours only, animation turns wheels.
//   node --test vehiclekit/tests/kit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { modelSpec, PACK, CONTRACT, BIN } = await import('../js/spec.js');
const K = await import('../js/kit.js');
const { checkMesh } = await import('../../avatar-3d/tabard/tests/qa-mesh.mjs');

const CAT = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url), 'utf8'));
const PAINTS = JSON.parse(readFileSync(new URL('../data/paints.json', import.meta.url), 'utf8'));
const LOOKS = JSON.parse(readFileSync(new URL('../data/looks.json', import.meta.url), 'utf8'));
const ALL = Object.keys(CAT).filter(k => !k.startsWith('_'));
const VEHICLES = ALL.filter(k => CAT[k].kind !== 'implement'), IMPLEMENTS = ALL.filter(k => CAT[k].kind === 'implement');

/** a piece's triangles + UVs straight from the packed binary */
function piece(id, key) {
  const p = PACK.models[id].pieces[key]; let o = BIN.byteOffset + p.off;
  const take = (Ctor, n) => { const a = new Ctor(BIN.buffer.slice(o, o + n * Ctor.BYTES_PER_ELEMENT)); o += Math.ceil(n * Ctor.BYTES_PER_ELEMENT / 4) * 4; return a; };
  const pos = take(Float32Array, p.v * 3); take(Int8Array, p.v * 4); const uv16 = take(Uint16Array, p.v * 2), role = take(Uint8Array, p.v), idx = take(Uint16Array, p.t * 3);
  return { pos: Float64Array.from(pos), uv: Float64Array.from(uv16, x => x / 65535), tri: Uint32Array.from(idx), role, p };
}

test('the catalogue, the contract, the looks and the packed models list the same 18 models; every paint exists', () => {
  const ids = [...ALL].sort();
  assert.equal(ids.length, 18);   // 17 + Drive Kit's rover (2026-12-10)
  assert.deepEqual(Object.keys(CONTRACT).filter(k => !k.startsWith('_')).sort(), ids);
  assert.deepEqual(Object.keys(PACK.models).sort(), ids);
  assert.deepEqual(Object.keys(LOOKS).filter(k => !k.startsWith('_')).sort(), ids);
  for (const id of ids) {
    for (const p of [...CAT[id].paints, ...CAT[id].trims, CAT[id].paint, CAT[id].trim]) assert.ok(PAINTS[p]?.hex?.match(/^#[0-9a-f]{6}$/), `${id}: paint ${p}`);
    assert.ok(CAT[id].paints.includes(CAT[id].paint) && CAT[id].trims.includes(CAT[id].trim), `${id}: default colours are in its lists`);
    assert.equal(CAT[id].kind, CONTRACT[id].implement ? 'implement' : /trailer/.test(id) ? 'trailer' : 'vehicle');
  }
  assert.ok(existsSync(new URL('../models/vehicles.png', import.meta.url)), 'the atlas picture');
  for (const old of ['atlas.js', 'geo.js', 'models.js']) assert.ok(!existsSync(new URL('../js/' + old, import.meta.url)), `the old code-built ${old} is gone`);
});

test('every piece samples only its own atlas tile; meshes are clean; budgets hold', () => {
  const budget = { vehicle: 8500, trailer: 7000, implement: 6000 }, AW = PACK.atlas.w, AH = PACK.atlas.h;
  const faults = [];
  for (const id of ALL) {
    const [tx, ty, ts] = PACK.models[id].tile;
    const u0 = tx / AW, u1 = (tx + ts) / AW, v1 = 1 - ty / AH, v0 = 1 - (ty + ts) / AH;
    for (const key of Object.keys(PACK.models[id].pieces)) {
      const M = piece(id, key);
      for (let i = 0; i < M.uv.length; i += 2) {
        assert.ok(M.uv[i] >= u0 - 1e-4 && M.uv[i] <= u1 + 1e-4 && M.uv[i + 1] >= v0 - 1e-4 && M.uv[i + 1] <= v1 + 1e-4, `${id} ${key}: a UV outside its tile`);
      }
      assert.ok(M.pos.every(Number.isFinite), `${id} ${key}: finite positions`);
      const r = checkMesh({ pos: M.pos, uv: M.uv, tri: M.tri }, ts);
      for (const k of ['flat', 'stacked', 'degenerate', 'sliver', 'nonManifold', 'flipped', 'dupFaces']) if (r[k]) faults.push(`${id} ${key}: ${k} ${r[k]}`);
    }
    const s = modelSpec(id), kind = CAT[id].kind;
    assert.ok(s.tris.total <= budget[kind], `${id}: ${s.tris.total} triangles (budget ${budget[kind]})`);
    assert.ok(s.hints.length >= 3, `${id}: ${s.hints.length} materials`);
  }
  assert.deepEqual(faults, [], 'mesh faults');
});

test('the footprint is the contract\'s; sizes against a 1.8 m person; wheels stand on the ground', () => {
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
  for (const id of VEHICLES) {
    const s = modelSpec(id), b = CONTRACT[id].bounds;
    for (const k of [0, 2]) { near(s.bounds.min[k], b.min[k], 0.01, `${id} footprint min ${'xyz'[k]}`); near(s.bounds.max[k], b.max[k], 0.01, `${id} footprint max ${'xyz'[k]}`); }
    near(s.bounds.min[1], 0, 0.005, `${id}: sits on the ground`);
  }
  const want = { bicycle: [1.6, 1.9, 0.9, 1.25], hatchback: [3.5, 4.1, 1.25, 1.5], pickup: [5.0, 5.6, 1.7, 1.95], jeep: [3.5, 4.1, 1.7, 2.0], boxtruck: [6.8, 7.8, 2.9, 3.4], tractor_red: [3.0, 3.8, 1.9, 2.3], tractor_cab: [3.0, 3.8, 2.4, 2.8], rover: [3.8, 4.4, 2.6, 3.1] };
  for (const [id, [l0, l1, h0, h1]] of Object.entries(want)) {
    const s = modelSpec(id), len = s.bounds.max[2] - s.bounds.min[2], h = s.bounds.max[1];
    assert.ok(len >= l0 && len <= l1, `${id}: ${len} m long`); assert.ok(h >= h0 && h <= h1, `${id}: ${h} m tall`);
  }
  for (const id of VEHICLES) for (const w of modelSpec(id).wheels) if (!w.fixed) near(w.at[1], w.r, 0.001, `${id} ${w.name} touches the ground`);
  const tr = modelSpec('tractor_red').wheels; assert.ok(tr.find(w => w.kind === 'tractor_rear').r > 1.8 * tr.find(w => w.kind === 'tractor_front').r);
  assert.ok(modelSpec('pickup').sockets.bed.at[1] < 0.95);
});

test('sockets: a driver first, seats inside the footprint, hitches at the back, mounts and tongues line up', () => {
  for (const id of VEHICLES.filter(v => !/trailer/.test(v))) {
    const s = modelSpec(id), S = s.sockets;
    assert.ok(S.seats.length >= 1, `${id}: has seats`);
    assert.ok(['drive', 'pedal'].includes(S.seats[0].pose), `${id}: seat 0 is the driver`);
    for (const st of S.seats) {
      assert.ok(Math.abs(st.at[0]) <= s.dims.width / 2 && Math.abs(st.at[2]) <= s.dims.length / 2, `${id}: a seat outside the footprint`);
      assert.ok(st.at[1] > 0.5 && st.at[1] < 1.8, `${id}: seat height ${st.at[1]}`);
    }
    assert.equal(S.seats[0].hands.length, 2, `${id}: two hand points`);
    if (S.hitch) assert.ok(S.hitch[2] < s.bounds.min[2] + 0.4, `${id}: the hitch is at the back`);
  }
  for (const id of ['pickup', 'jeep', 'tractor_red', 'tractor_cab']) assert.ok(modelSpec(id).sockets.hitch, `${id} tows trailers`);
  assert.equal(modelSpec('pickup').sockets.bed.slots.length, 8);
  assert.equal(modelSpec('boxtruck').sockets.bed.slots.length, 30);
  assert.equal(modelSpec('jeep').sockets.bed.slots.length, 3);
  assert.equal(modelSpec('trailer').sockets.bed.slots.length, 12);
  assert.equal(modelSpec('trailer').sockets.bed.logs.length, 8);
  for (const id of ['trailer', 'livestock_trailer']) { const t = modelSpec(id).sockets; assert.ok(t.tongue[2] > 1.5 && t.axle, `${id}: hitch eye in front, one axle`); }
  for (const id of IMPLEMENTS) { const S = modelSpec(id).sockets; assert.deepEqual(S.tongue, [0, 0, 0], `${id}: built from the mount point`); assert.ok(S.bar, `${id}: work bar`); }
  assert.equal(modelSpec('tiller').sockets.bar.width, 3); assert.equal(modelSpec('wide_tiller').sockets.bar.width, 5);
  assert.equal(modelSpec('pickup').sockets.pet.kind, 'bed');
  // the lamps sit on the painted lamps: every head / tail lamp socket is within 6 cm of the body's surface points
  for (const id of VEHICLES) {
    const M = piece(id, 'body'), L = modelSpec(id).sockets.lamps;
    for (const p of [...L.head, ...L.tail]) {
      let best = 9; for (let i = 0; i < M.pos.length; i += 3) best = Math.min(best, Math.hypot(M.pos[i] - p[0], M.pos[i + 1] - p[1], M.pos[i + 2] - p[2]));
      assert.ok(best < 0.06, `${id}: lamp socket ${p} is ${best.toFixed(2)} m from the model`);
    }
  }
});

test('three.js models: textured, one material, a mesh per wheel and moving part, paint swaps rewrite colours only, animation moves wheels', () => {
  for (const id of ALL) {
    const m = K.buildModel(id);
    const st = K.modelStats(m);
    assert.ok(st.textured, `${id}: textured`);
    assert.ok(st.draws <= 12, `${id}: ${st.draws} draws`);
    assert.equal(st.tris, modelSpec(id).tris.total, `${id}: drawn triangles == spec`);
    m.traverse(o => { if (o.isMesh) { assert.equal(o.material, K.vehicleMaterial()); assert.ok(o.geometry.attributes.uv && o.geometry.attributes.color); } });
    for (const w of CONTRACT[id].wheels) assert.ok(m.getObjectByName(w.name), `${id}: wheel ${w.name}`);
    for (const mv of CONTRACT[id].movers) if (['steering_wheel', 'rotor', 'reel'].includes(mv.kind)) assert.ok(m.getObjectByName(mv.name), `${id}: ${mv.name}`);
  }
  const m = K.buildModel('pickup', { paint: 'sage' }), body = m.getObjectByName('body');
  const before = body.geometry.attributes.color.array.slice(), uv = body.geometry.attributes.uv.array.slice();
  K.setLook(m, { paint: 'red' });
  assert.notDeepEqual(body.geometry.attributes.color.array, before);
  assert.deepEqual(body.geometry.attributes.uv.array, uv);
  const roles = body.geometry.userData.roles; assert.ok(roles.includes(1) && roles.includes(0), 'the pickup has body-colour and fixed parts');
  K.setLook(m, { mud: 1 });
  const w = m.userData.wheels.find(x => x.name === 'wheel_fl');
  K.animateModel(m, { roll: 1, steer: 0.3 });
  assert.ok(Math.abs(w.spin.rotation.x - 1 / w.r) < 1e-9 && w.pivot.rotation.y === 0.3);
  assert.equal(m.userData.wheels.find(x => x.name === 'wheel_rl').pivot.rotation.y, 0, 'rear wheels never steer');
  assert.equal(K.vehicleMaterial().userData.kind, 'vehicle');
  const t = K.buildModel('tiller'); K.animateModel(t, { lowered: 0, spin: 0.5 });
  assert.equal(t.userData.holder.position.y, 0.35); assert.equal(t.getObjectByName('rotor').rotation.x, -0.5);
});
