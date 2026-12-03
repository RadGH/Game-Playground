// Vehicle Kit — every model builds, wears the painted atlas (never untextured: lessons rule 77), every triangle samples
// inside ONE atlas cell, stays under its triangle budget, is the size it says against a 1.8 m person (rules 21 / 84),
// has its wheels on the ground and its sockets where a body can use them; the atlas is the same bytes every time.
//   node --test vehiclekit/tests/kit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { paintAtlas, cellOf, CELLS, GRID } = await import('../js/atlas.js');
const { createGeo } = await import('../js/geo.js');
const { VEHICLES, IMPLEMENTS, buildBody, buildWheel } = await import('../js/models.js');
const { modelSpec } = await import('../js/spec.js');
const K = await import('../js/kit.js');

const ALL = [...VEHICLES, ...IMPLEMENTS];
const CAT = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url), 'utf8'));
const PAINTS = JSON.parse(readFileSync(new URL('../data/paints.json', import.meta.url), 'utf8'));

test('the atlas: 8 × 8 cells, every named cell painted, the same bytes every time', () => {
  const a = paintAtlas(512), b = paintAtlas(512);
  assert.equal(a.size, 512); assert.equal(a.data.length, 512 * 512 * 4);
  assert.deepEqual(a.data, b.data);
  assert.ok(Object.values(CELLS).every(c => c < GRID * GRID));
  // a painted cell is not one flat colour (it has a picture)
  for (const [name, cell] of Object.entries(CELLS)) {
    const cx = cell % GRID, cy = Math.floor(cell / GRID), seen = new Set();
    for (let y = 4; y < 60; y += 5) for (let x = 4; x < 60; x += 5) { const o = ((cy * 64 + y) * 512 + cx * 64 + x) * 4; seen.add(a.data[o] >> 3 | (a.data[o + 1] >> 3) << 5 | (a.data[o + 2] >> 3) << 10 | (a.data[o + 3] >> 7) << 15); }
    assert.ok(seen.size >= 2, `${name} is a flat colour`);
  }
});

test('the catalogue lists exactly the models the kit builds; every paint exists', () => {
  const ids = Object.keys(CAT).filter(k => !k.startsWith('_'));
  assert.deepEqual(ids.sort(), [...ALL].sort());
  for (const id of ids) {
    for (const p of [...CAT[id].paints, ...CAT[id].trims, CAT[id].paint, CAT[id].trim]) assert.ok(PAINTS[p]?.hex?.match(/^#[0-9a-f]{6}$/), `${id}: paint ${p}`);
    assert.ok(CAT[id].paints.includes(CAT[id].paint) && CAT[id].trims.includes(CAT[id].trim), `${id}: default colours are in its lists`);
    assert.equal(CAT[id].kind, IMPLEMENTS.includes(id) ? 'implement' : /trailer/.test(id) ? 'trailer' : 'vehicle');
  }
});

test('every model: every triangle samples inside one atlas cell, normals are unit, budgets hold', () => {
  const budget = { vehicle: 2200, trailer: 800, implement: 1100 };
  for (const id of ALL) {
    const g = createGeo(), b = buildBody(id, g), o = g.out();
    const parts = [o];
    for (const w of b.wheels) { const gw = createGeo(); buildWheel(w.kind, w.r, w.width, gw); parts.push(gw.out()); }
    for (const m of parts) {
      assert.equal(m.uv.length / 2, m.position.length / 3);
      for (let t = 0; t < m.uv.length; t += 6) {
        const c = [0, 2, 4].map(k => cellOf(m.uv[t + k], m.uv[t + k + 1]));
        assert.ok(c[0] === c[1] && c[1] === c[2], `${id}: a triangle spans cells ${c}`);
      }
      for (let i = 0; i < m.normal.length; i += 3) { const l = Math.hypot(m.normal[i], m.normal[i + 1], m.normal[i + 2]); assert.ok(Math.abs(l - 1) < 1e-3, `${id}: normal length ${l}`); }
      assert.ok(m.position.every(Number.isFinite), `${id}: finite positions`);
    }
    const s = modelSpec(id), kind = CAT[id].kind;
    assert.ok(s.tris.total <= budget[kind], `${id}: ${s.tris.total} triangles (budget ${budget[kind]})`);
    assert.ok(s.cells.length >= 3, `${id}: uses ${s.cells.length} atlas cells`);
  }
});

test('sizes against a 1.8 m person; wheels stand on the ground; the footprint matches dims', () => {
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
  const want = { bicycle: [1.6, 1.9, 0.9, 1.25], hatchback: [3.5, 4.1, 1.25, 1.5], pickup: [5.0, 5.6, 1.7, 1.95], jeep: [3.5, 4.1, 1.7, 2.0], boxtruck: [6.8, 7.8, 2.9, 3.4], tractor_red: [3.0, 3.8, 1.9, 2.3], tractor_cab: [3.0, 3.8, 2.4, 2.8] };
  for (const id of VEHICLES) {
    const s = modelSpec(id), len = s.bounds.max[2] - s.bounds.min[2], h = s.bounds.max[1];
    if (want[id]) { assert.ok(len >= want[id][0] && len <= want[id][1], `${id}: ${len} m long`); assert.ok(h >= want[id][2] && h <= want[id][3], `${id}: ${h} m tall`); }
    near(len, s.dims.length, 0.4, `${id} length vs dims`);
    near(s.bounds.max[0] - s.bounds.min[0], s.dims.width, 0.5, `${id} width vs dims`);
    assert.equal(s.bounds.min[1], 0, `${id}: sits on the ground`);
    for (const w of s.wheels) if (!w.fixed) near(w.at[1], w.r, 0.001, `${id} ${w.name} touches the ground`);
  }
  // the tractor's back wheels are taller than its front ones; a grown-up's hip is above the pickup's bed floor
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
    if (S.seats[0].pose === 'drive' || S.seats[0].pose === 'pedal') assert.equal(S.seats[0].hands.length, 2, `${id}: two hand points`);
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
});

test('three.js models: textured, one material, paint swaps rewrite colours only, animation moves wheels', () => {
  for (const id of ALL) {
    const m = K.buildModel(id);
    const st = K.modelStats(m);
    assert.ok(st.textured, `${id}: textured`);
    assert.ok(st.draws <= 12, `${id}: ${st.draws} draws`);
    m.traverse(o => { if (o.isMesh) { assert.equal(o.material, K.vehicleMaterial()); assert.ok(o.geometry.attributes.uv && o.geometry.attributes.color); } });
  }
  const m = K.buildModel('pickup', { paint: 'sage' }), body = m.getObjectByName('body');
  const before = body.geometry.attributes.color.array.slice(), uv = body.geometry.attributes.uv.array.slice();
  K.setLook(m, { paint: 'red' });
  assert.notDeepEqual(body.geometry.attributes.color.array, before);
  assert.deepEqual(body.geometry.attributes.uv.array, uv);
  K.setLook(m, { mud: 1 });
  const w = m.userData.wheels.find(x => x.name === 'wheel_fl');
  K.animateModel(m, { roll: 1, steer: 0.3 });
  assert.ok(Math.abs(w.spin.rotation.x - 1 / w.r) < 1e-9 && w.pivot.rotation.y === 0.3);
  assert.equal(m.userData.wheels.find(x => x.name === 'wheel_rl').pivot.rotation.y, 0, 'rear wheels never steer');
  assert.equal(K.vehicleMaterial().userData.kind, 'vehicle');
});
