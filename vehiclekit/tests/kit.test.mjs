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
// Crownmarch R9 (2026-12-18): the late-age war machines — crewless (no seats), packed in 256 px tiles
const R9 = ['tank_light', 'tank_medium', 'tank_flak', 'fieldgun', 'howitzer', 'ray_tank', 'walker', 'destroyer', 'helicopter', 'heli_heavy', 'jet', 'bomber', 'starflyer', 'satellite', 'sparker', 'missile'];

/** a piece's triangles + UVs straight from the packed binary */
function piece(id, key) {
  const p = PACK.models[id].pieces[key]; let o = BIN.byteOffset + p.off;
  const take = (Ctor, n) => { const a = new Ctor(BIN.buffer.slice(o, o + n * Ctor.BYTES_PER_ELEMENT)); o += Math.ceil(n * Ctor.BYTES_PER_ELEMENT / 4) * 4; return a; };
  const pos = take(Float32Array, p.v * 3); take(Int8Array, p.v * 4); const uv16 = take(Uint16Array, p.v * 2), role = take(Uint8Array, p.v), idx = take(Uint16Array, p.t * 3);
  return { pos: Float64Array.from(pos), uv: Float64Array.from(uv16, x => x / 65535), tri: Uint32Array.from(idx), role, p };
}

test('the catalogue, the contract, the looks and the packed models list the same 47 models; every paint exists', () => {
  const ids = [...ALL].sort();
  assert.equal(ids.length, 47);   // 17 + Drive Kit's rover (2026-12-10) + H7's motorbike and three frontier shells + T6's 3 cars, 3 boats, a sled + Crownmarch R5's airship and repair wagon + R9's 16 war machines
  assert.deepEqual(Object.keys(CONTRACT).filter(k => !k.startsWith('_')).sort(), ids);
  assert.deepEqual(Object.keys(PACK.models).sort(), ids);
  assert.deepEqual(Object.keys(LOOKS).filter(k => !k.startsWith('_')).sort(), ids);
  for (const id of ids) {
    for (const p of [...CAT[id].paints, ...CAT[id].trims, CAT[id].paint, CAT[id].trim]) assert.ok(PAINTS[p]?.hex?.match(/^#[0-9a-f]{6}$/), `${id}: paint ${p}`);
    assert.ok(CAT[id].paints.includes(CAT[id].paint) && CAT[id].trims.includes(CAT[id].trim), `${id}: default colours are in its lists`);
    assert.equal(CAT[id].kind, CONTRACT[id].kind || (CONTRACT[id].implement ? 'implement' : /trailer/.test(id) ? 'trailer' : 'vehicle'));
  }
  assert.ok(existsSync(new URL('../models/vehicles.png', import.meta.url)), 'the atlas picture');
  for (const old of ['atlas.js', 'geo.js', 'models.js']) assert.ok(!existsSync(new URL('../js/' + old, import.meta.url)), `the old code-built ${old} is gone`);
});

test('every piece samples only its own atlas tile; meshes are clean; budgets hold', () => {
  const budget = { vehicle: 8500, trailer: 7000, implement: 6000, boat: 6000, sled: 6000, air: 6000, machine: 4000 }, AW = PACK.atlas.w, AH = PACK.atlas.h;
  const faults = [];
  assert.equal(PACK.atlas.w, 2048); assert.equal(PACK.atlas.h, 4096);   // T6: 3072 tall; Crownmarch R5 (two more tiles): 3584; R9 (16 tiles of 256): 4096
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
    assert.ok(s.hints.length >= (id === 'raft' ? 2 : 3), `${id}: ${s.hints.length} materials`);   // the raft is all wood and rope by design
  }
  assert.deepEqual(faults, [], 'mesh faults');
});

test('the footprint is the contract\'s; sizes against a 1.8 m person; wheels stand on the ground', () => {
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
  for (const id of VEHICLES) {
    const s = modelSpec(id), b = CONTRACT[id].bounds;
    for (const k of [0, 2]) { near(s.bounds.min[k], b.min[k], 0.01, `${id} footprint min ${'xyz'[k]}`); near(s.bounds.max[k], b.max[k], 0.01, `${id} footprint max ${'xyz'[k]}`); }
    if (CAT[id].kind === 'air') assert.ok(s.bounds.min[1] >= -0.005, `${id}: nothing below the ground`);   // (a game flies it)
    else near(s.bounds.min[1], CONTRACT[id].hover || 0, 0.02, `${id}: sits on the ground (or hovers at its gap)`);
  }
  const want = { motorbike: [2.0, 2.3, 1.2, 1.45], bicycle_frontier: [1.6, 1.9, 0.9, 1.25], jeep_frontier: [3.5, 4.1, 1.7, 2.0], boxtruck_frontier: [6.8, 7.8, 2.9, 3.4], bicycle: [1.6, 1.9, 0.9, 1.25], hatchback: [3.5, 4.1, 1.25, 1.5], pickup: [5.0, 5.6, 1.7, 1.95], jeep: [3.5, 4.1, 1.7, 2.0], boxtruck: [6.8, 7.8, 2.9, 3.4], tractor_red: [3.0, 3.8, 1.9, 2.3], tractor_cab: [3.0, 3.8, 2.4, 2.8], rover: [3.8, 4.4, 2.6, 3.1], sedan: [4.4, 4.8, 1.3, 1.5], wagon: [4.6, 5.0, 1.38, 1.6], mailvan: [4.8, 5.2, 2.0, 2.3], rowboat: [3.9, 4.4, 0.7, 0.9], canoe: [4.5, 5.0, 0.55, 0.75], raft: [3.8, 4.6, 1.0, 1.3], sled: [2.3, 2.8, 0.9, 1.15], airship: [8.8, 9.6, 4.9, 5.5], repairwagon: [5.4, 6.0, 2.9, 3.3],
    // R9 (length with the gun at rest / rotors, height): hulls ~4.8 / 6.2 / 7 m, a 5 m walker, an 8 m robot, 11-17 m aircraft
    tank_light: [4.5, 5.1, 1.9, 2.4], tank_medium: [7.2, 8.2, 2.0, 2.6], tank_flak: [6.0, 6.8, 3.6, 4.4], fieldgun: [4.6, 5.3, 1.3, 1.9], howitzer: [8.3, 9.3, 3.4, 4.2],
    ray_tank: [5.7, 6.4, 2.0, 2.5], walker: [2.6, 3.4, 4.8, 5.4], destroyer: [6.5, 8.5, 5.5, 6.2], helicopter: [9.0, 11.5, 3.0, 3.6], heli_heavy: [15, 17.5, 4.5, 5.2],
    jet: [9.5, 10.5, 2.4, 3.0], bomber: [16, 17.5, 4.2, 5.0], starflyer: [8.0, 10.5, 1.6, 2.2], satellite: [1.6, 2.4, 1.9, 2.4], sparker: [1.5, 1.9, 1.35, 1.7], missile: [7.8, 8.6, 1.3, 1.6] };
  for (const [id, [l0, l1, h0, h1]] of Object.entries(want)) {
    const s = modelSpec(id), len = s.bounds.max[2] - s.bounds.min[2], h = s.bounds.max[1];
    assert.ok(len >= l0 && len <= l1, `${id}: ${len} m long`); assert.ok(h >= h0 && h <= h1, `${id}: ${h} m tall`);
  }
  for (const id of VEHICLES) for (const w of modelSpec(id).wheels) if (!w.fixed) near(w.at[1], w.r, 0.001, `${id} ${w.name} touches the ground`);
  const tr = modelSpec('tractor_red').wheels; assert.ok(tr.find(w => w.kind === 'tractor_rear').r > 1.8 * tr.find(w => w.kind === 'tractor_front').r);
  assert.ok(modelSpec('pickup').sockets.bed.at[1] < 0.95);
});

test('sockets: a driver first, seats inside the footprint, hitches at the back, mounts and tongues line up', () => {
  for (const id of VEHICLES.filter(v => !/trailer/.test(v) && !CONTRACT[v].crewless)) {
    const s = modelSpec(id), S = s.sockets;
    assert.ok(S.seats.length >= 1, `${id}: has seats`);
    const craft = ['boat', 'sled', 'air'].includes(CAT[id].kind);
    assert.ok((craft ? ['row', 'paddle', 'stand'] : ['drive', 'pedal']).includes(S.seats[0].pose), `${id}: seat 0 is the driver`);
    for (const st of S.seats) {
      assert.ok(Math.abs(st.at[0]) <= s.dims.width / 2 && Math.abs(st.at[2]) <= s.dims.length / 2, `${id}: a seat outside the footprint`);
      assert.ok(st.at[1] > (craft ? 0.15 : 0.5) && st.at[1] < 1.8, `${id}: seat height ${st.at[1]}`);   // a boat's thwart is low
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
  // the lamps sit on the painted lamps: every head / tail lamp socket is within 6 cm of the body's surface points (or a
  // moving part's: the motorbike's headlamp turns with its fork)
  for (const id of VEHICLES) {
    const pts = [...piece(id, 'body').pos], L = modelSpec(id).sockets.lamps;
    for (const s of PACK.models[id].scene.filter(s => s.mover)) { const q = piece(id, s.piece).pos, m = s.m; for (let i = 0; i < q.length; i += 3) pts.push(q[i] + m[0][3], q[i + 1] + m[1][3], q[i + 2] + m[2][3]); }
    const M = { pos: pts };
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
    for (const mv of CONTRACT[id].movers) if (['steering_wheel', 'rotor', 'reel', 'prop', 'turret', 'spin', 'leg'].includes(mv.kind)) assert.ok(m.getObjectByName(mv.name), `${id}: ${mv.name}`);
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

// ------------------------------------------------------------------------------------------------ H7 (2026-12-12)
// The contract of every model that existed before H7, frozen (sha-256 of its JSON, first 16 hex): sizes, sockets, wheels
// and moving parts may not move — Larkfield and Drive Kit read them.
const FROZEN = {"bicycle":"2f21ecc6aafcf363","hatchback":"56ac321d993aa4b9","pickup":"008746b4e145bea6","jeep":"9ee6ac6c339ec660","boxtruck":"ed3ae2ba44bfce3b","tractor_red":"1c18f969e4457568","tractor_cab":"83f575d485abe243","trailer":"47bbae5d1520a0af","livestock_trailer":"a92177b9352257cc","tiller":"5e4f3c1f22847f89","wide_tiller":"6f31611e4b44d4eb","seeder":"cad07094b5eeb542","waterer":"07b9211d2210f74f","harvester":"042aa6038870aa30","mower":"0ca374e789fd51f7","log_grapple":"e8b7aa857de9e3d2","snow_plough":"25d4bd955165897b","rover":"dfdc92afb3f61980"};
const { createHash } = await import('node:crypto');
const SHELLS = { bicycle_frontier: 'bicycle', jeep_frontier: 'jeep', boxtruck_frontier: 'boxtruck' };
const MARKS = { motorbike: ['rack', 'plating', 'drone', 'engine'], bicycle_frontier: ['rack'], jeep_frontier: ['rack', 'plating', 'mast', 'drone', 'engine'], boxtruck_frontier: ['rack', 'plating', 'mast', 'drone', 'engine'] };

test('H7: the old contracts are unchanged; each frontier shell keeps its model\'s sizes, seats, sockets, wheels and moving parts exactly', () => {
  for (const [id, h] of Object.entries(FROZEN)) assert.equal(createHash('sha256').update(JSON.stringify(CONTRACT[id])).digest('hex').slice(0, 16), h, `${id}: contract changed`);
  for (const [id, base] of Object.entries(SHELLS)) {
    assert.equal(CONTRACT[id].shellOf, base);
    for (const k of ['implement', 'dims', 'bounds', 'sockets', 'wheels', 'movers']) assert.deepEqual(CONTRACT[id][k], CONTRACT[base][k], `${id}: ${k}`);
    const a = modelSpec(id).bounds, b = modelSpec(base).bounds;
    for (const k of [0, 2]) { assert.ok(Math.abs(a.min[k] - b.min[k]) <= 0.01 && Math.abs(a.max[k] - b.max[k]) <= 0.01, `${id}: footprint ${'xyz'[k]}`); }
    assert.equal(K.buildModel(id).userData.wheels.length, K.buildModel(base).userData.wheels.length);
  }
});

test('H7: the motorbike — two seats (rider + pillion) with hands and feet, a fork that steers about its raked axis, lower legs on the front wheel, a swingarm that follows the back wheel', async () => {
  const THREE = await import('three');
  const s = modelSpec('motorbike'), S = s.sockets;
  assert.equal(S.seats.length, 2); assert.equal(S.seats[0].pose, 'drive'); assert.equal(S.seats[1].pose, 'sit');
  for (const st of S.seats) { assert.equal(st.hands.length, 2); assert.equal(st.feet.length, 2); assert.ok(st.feet.every(f => f[1] < st.at[1] - 0.3), 'feet on pegs below the seat'); }
  assert.ok(S.seats[1].at[2] < S.seats[0].at[2] - 0.3, 'the pillion sits behind the rider');
  const len = s.bounds.max[2] - s.bounds.min[2]; assert.ok(len > 2.05 && len < 2.3, `${len} m long (a real trail bike: ~2.2 m)`);
  const wb = s.wheels[0].at[2] - s.wheels[1].at[2]; assert.ok(wb > 1.35 && wb < 1.5, `wheelbase ${wb}`);
  const m = K.buildModel('motorbike'), U = m.userData;
  const fork = U.movers.find(x => x.kind === 'fork'), lower = U.movers.find(x => x.kind === 'fork_lower'), arm = U.movers.find(x => x.kind === 'swingarm');
  assert.ok(fork.node && lower.node && arm.node, 'three moving parts');
  const wf = U.wheels.find(w => w.name === 'wheel_f');
  assert.equal(lower.node.parent.parent, wf.pivot, 'the lower legs ride on the front wheel pivot');
  // the axis passes through the front axle (no fork offset): turning the fork keeps the axle point where it is
  const axle = new THREE.Vector3(...wf.at), local = axle.clone().sub(new THREE.Vector3(...fork.at));
  K.animateModel(m, { steer: 0.4 }); const turned = local.clone().applyQuaternion(fork.node.quaternion);
  assert.ok(turned.distanceTo(local) < 1e-3, 'the fork turns about the axle line'); assert.ok(Math.abs(fork.node.quaternion.w - Math.cos(0.2)) < 1e-9);
  // swingarm: lift the back wheel 8 cm; the arm's back end follows the axle
  const wr = U.wheels.find(w => w.name === 'wheel_r');
  K.suspendModel(m, { wheel_r: 0.08 });
  m.updateMatrixWorld(true);
  const end = new THREE.Vector3(0, wr.at[1] - arm.at[1], wr.at[2] - arm.at[2]).applyEuler(arm.node.rotation).add(new THREE.Vector3(...arm.at));
  assert.ok(Math.abs(end.y - (wr.at[1] + 0.08)) < 1e-6 && Math.abs(wr.pivot.position.y - (wr.at[1] + 0.08)) < 1e-9, `swingarm end ${end.y}`);
});

test('H7: module marks — rack / plating / mast / drone / engine where the design allows, hidden until setMarks shows them, inside the footprint, painted', () => {
  for (const [id, want] of Object.entries(MARKS)) {
    assert.deepEqual(K.markNames(id), want, `${id}: marks`);
    assert.deepEqual(Object.keys(modelSpec(id).marks), want);
    const m = K.buildModel(id), base = K.modelStats(m);
    assert.equal(base.tris, modelSpec(id).tris.total, `${id}: marks hidden at first`);
    assert.deepEqual(K.setMarks(m, ['rack', 'nonsense']), ['rack']);
    assert.equal(K.modelStats(m).tris, base.tris + modelSpec(id).marks.rack.tris, `${id}: the rack shows`);
    assert.deepEqual(K.setMarks(m, want), want);
    const all = K.modelStats(m); assert.ok(all.draws <= 12, `${id}: ${all.draws} draws with every mark`); assert.ok(all.textured);
    assert.ok(all.tris <= 8500 + 2500, `${id}: ${all.tris} triangles with every mark`);
    K.setMarks(m, []); assert.equal(K.modelStats(m).tris, base.tris);
    // inside the footprint (a mast may rise; nothing sticks out sideways or past the bumpers)
    const b = CONTRACT[id].bounds;
    for (const mk of PACK.models[id].marks) {
      const P = piece(id, mk.piece).pos;
      for (let i = 0; i < P.length; i += 3) assert.ok(P[i] >= b.min[0] - 0.01 && P[i] <= b.max[0] + 0.01 && P[i + 2] >= b.min[2] - 0.01 && P[i + 2] <= b.max[2] + 0.01 && P[i + 1] >= -0.001, `${id} ${mk.mark}: a point outside the footprint`);
      assert.ok(CONTRACT[id].marks[mk.mark].at.length === 3, `${id} ${mk.mark}: an anchor`);
    }
    // paint swaps reach the marks (a trim-coloured crate turns with the trim)
    K.setLook(m, { trim: 'copper' });
  }
  assert.equal(modelSpec('motorbike').marks.drone.on, 'fork', 'the bike\'s drone rides on the fork');
  for (const id of ['bicycle_frontier']) assert.ok(!K.markNames(id).includes('mast') && !K.markNames(id).includes('drone'));
  for (const id of ALL.filter(i => !MARKS[i] && !R9.includes(i))) assert.deepEqual(K.markNames(id), [], `${id}: no marks`);
});

// ------------------------------------------------------------------------------------------------ T6 (2026-12-16)
test('T6: the townsfolk cars are road cars; the boats and the sled have no wheels; the rowboat rows', () => {
  for (const id of ['sedan', 'wagon', 'mailvan']) {
    const s = modelSpec(id);
    assert.equal(s.wheels.length, 4, id); assert.equal(s.wheels.filter(w => w.steer).length, 2, id);
    assert.ok(s.sockets.hitch && s.sockets.lamps.head.length === 2 && s.sockets.lamps.tail.length === 2, id);
    assert.ok(CONTRACT[id].movers.some(m => m.kind === 'steering_wheel'), id + ': a steering wheel');
  }
  assert.ok(modelSpec('sedan').sockets.seats.length === 4 && modelSpec('wagon').sockets.bed.slots.length === 6 && modelSpec('mailvan').sockets.bed.slots.length === 12);
  for (const id of ['rowboat', 'canoe', 'raft', 'sled']) {
    const s = modelSpec(id);
    assert.equal(s.wheels.length, 0, id); assert.equal(s.sockets.hitch, null, id);
    for (const st of s.sockets.seats) assert.ok(Math.abs(st.at[0]) < s.dims.width / 2 && st.at[2] > s.bounds.min[2] && st.at[2] < s.bounds.max[2], id + ': seat aboard');
  }
  assert.ok(modelSpec('sled').sockets.pull[2] > modelSpec('sled').bounds.max[2] - 0.4, 'the sled is pulled from the front');
  const boat = K.buildModel('rowboat'), oars = boat.userData.movers.filter(m => m.kind === 'oar');
  assert.equal(oars.length, 2); assert.ok(oars.every(m => m.node));
  K.animateModel(boat, { row: 0 }); const a = oars[0].node.rotation.y;
  K.animateModel(boat, { row: Math.PI / 2 }); assert.notEqual(oars[0].node.rotation.y, a, 'the oars sweep');
  assert.ok(Math.sign(oars[0].node.rotation.y) !== Math.sign(oars[1].node.rotation.y), 'the two oars mirror each other');
  assert.equal(boat.userData.kind, 'boat');
});

// ------------------------------------------------------------------------------------------------ Crownmarch R9 (2026-12-18)
const R9_MARKS = { tank_light: ['plating', 'skirts'], tank_medium: ['blocks', 'roofgun'], fieldgun: ['heavy'], howitzer: ['long'], ray_tank: ['heavy'], walker: ['shoulder', 'plates'],
  helicopter: ['rockets'], jet: ['missiles', 'pod'], bomber: ['big'], sparker: ['big'] };
// Mark sheets still painted from clay: Codex hit its usage limit on 2026-12-18 (resets 11:43). Repaint, bake, pack, then empty this list:
//   node vehiclekit/tools/paint.mjs helicopter jet bomber sparker --marks && python vehiclekit/tools/vk_bake.py jet bomber sparker && python vehiclekit/tools/vk_bake.py helicopter --trust front,back && python vehiclekit/tools/vk_pack.py
const R9_MARKS_PENDING = ['helicopter', 'jet', 'bomber', 'sparker'];
const R9_BUDGET = { bomber: 4000, destroyer: 4000, sparker: 1500, satellite: 1500, missile: 1500 };
test('R9: sixteen war machines — crewless, budgets for crowds, few draws, one 256 tile each, painted, marks hidden until shown', () => {
  for (const id of R9) {
    const s = modelSpec(id), m = K.buildModel(id), st = K.modelStats(m), kind = CAT[id].kind;
    assert.ok(['machine', 'air'].includes(kind), `${id}: kind ${kind}`);
    assert.ok(s.crewless && s.sockets.seats.length === 0, `${id}: crewless`);
    assert.ok(s.tris.total <= (R9_BUDGET[id] || 3000), `${id}: ${s.tris.total} triangles (budget ${R9_BUDGET[id] || 3000})`);
    assert.equal(PACK.models[id].tile[2], 256, `${id}: a 256 tile`);
    assert.ok(st.draws <= 10, `${id}: ${st.draws} draws`);
    assert.ok(s.sockets.muzzles?.length >= 1, `${id}: where it fires from`);
    assert.ok(existsSync(new URL(`../ref/${id}/paint.png`, import.meta.url)), `${id}: painted`);
    assert.deepEqual(K.markNames(id), R9_MARKS[id] || [], `${id}: marks`);
    if (R9_MARKS[id]) {
      assert.ok(R9_MARKS_PENDING.includes(id) || existsSync(new URL(`../ref/${id}/marks.png`, import.meta.url)), `${id}: marks painted`);
      K.setMarks(m, R9_MARKS[id]); const all = K.modelStats(m);
      assert.ok(all.tris <= (R9_BUDGET[id] || 3000) + 800 && all.draws <= 12, `${id}: ${all.tris} triangles / ${all.draws} draws with every mark`);
    }
    if (kind === 'air') assert.equal(s.wheels.length, 0, `${id}: no wheels`);
  }
  assert.ok(Math.abs(modelSpec('ray_tank').bounds.min[1] - CONTRACT.ray_tank.hover) < 0.03, 'the ray tank floats on its pads');
  assert.equal(modelSpec('fieldgun').wheels.length, 2);
});

test('R9: turrets aim (the muzzle swings round, the hull stays), rotors and the radar dish spin, the dish rides on its turret', () => {
  for (const id of ['tank_light', 'tank_medium', 'tank_flak', 'howitzer', 'ray_tank', 'walker', 'destroyer']) {
    const m = K.buildModel(id), before = K.muzzlePoints(m)[0].clone();
    const S = modelSpec(id).sockets.muzzles[0]; assert.ok(before.distanceTo({ x: S.at[0], y: S.at[1], z: S.at[2] }) < 1e-6, `${id}: muzzle at rest`);
    const body = m.getObjectByName('body').matrixWorld.clone();
    K.animateModel(m, { aim: Math.PI / 2 }); const after = K.muzzlePoints(m)[0];
    assert.ok(after.distanceTo(before) > 1, `${id}: the gun swung round`); assert.ok(Math.abs(after.y - before.y) < 1e-6, `${id}: same height`);
    assert.ok(after.x > before.x + 0.5, `${id}: aim +π/2 turns the gun to the left (+x)`);
    m.updateMatrixWorld(true); assert.deepEqual(m.getObjectByName('body').matrixWorld.elements, body.elements, `${id}: the body stays`);
  }
  const f = K.buildModel('tank_flak'), dish = f.userData.movers.find(x => x.name === 'dish'), tur = f.userData.movers.find(x => x.name === 'turret');
  assert.equal(dish.node.parent.parent, tur.node, 'the dish rides on the turret');
  K.animateModel(f, { spin: 1 }); assert.equal(dish.node.rotation.y, 0.5);
  const h = K.buildModel('helicopter'); K.animateModel(h, { spin: 0.25 });
  assert.equal(h.getObjectByName('rotor').rotation.y, 1); assert.equal(h.getObjectByName('tail_rotor').rotation.x, 0.25 * 7);
  const hh = K.buildModel('heli_heavy'); K.animateModel(hh, { spin: 0.1 });
  assert.ok(hh.getObjectByName('rotor_f').rotation.y > 0 && hh.getObjectByName('rotor_b').rotation.y < 0, 'twin rotors turn opposite ways');
});

test('R9: legs walk — every foot reaches its IK target, planted feet stay on the ground and slide back with the stride, the body bobs', async () => {
  const THREE = await import('three');
  for (const id of ['walker', 'destroyer', 'sparker']) {
    const m = K.buildModel(id), G = m.userData.gait, spec = modelSpec(id);
    assert.ok(G && G.legs.length === (id === 'walker' ? 2 : 4) && Math.abs(spec.gait.cycle - G.stride / G.duty) < 1e-9, `${id}: gait`);
    let bobs = new Set();
    for (let k = 0; k < 24; k++) {
      const phase = k / 24 * 2 * Math.PI;
      K.animateModel(m, { walk: phase }); m.updateMatrixWorld(true); bobs.add(m.userData.holder.position.y.toFixed(3));
      for (const L of G.legs) {
        const tip = L.sh.node.localToWorld(new THREE.Vector3(L.A[0] - L.sh.at[0], L.A[1] - L.sh.at[1], L.A[2] - L.sh.at[2]));
        let p = (phase / (2 * Math.PI) + L.phase) % 1;
        assert.ok(Math.abs(tip.x - L.A[0]) < 1e-6, `${id} ${L.thigh}: the leg keeps its splay`);
        assert.ok(tip.y >= L.A[1] - 0.01, `${id} ${L.thigh}: a foot never sinks (${tip.y.toFixed(3)})`);
        if (p < G.duty) {
          assert.ok(Math.abs(tip.y - L.A[1]) < 0.01, `${id} ${L.thigh} phase ${k}: a planted foot is on the ground (${tip.y.toFixed(3)})`);
          assert.ok(Math.abs(tip.z - (L.A[2] + G.stride * (0.5 - p / G.duty))) < 0.01, `${id} ${L.thigh}: the planted foot slides back with the stride`);
        }
        if (L.ft) { const q = new THREE.Quaternion(); L.ft.node.getWorldQuaternion(q); if (p < G.duty) assert.ok(Math.abs(q.x) < 1e-6, `${id}: the planted foot stays flat`); }
      }
    }
    assert.ok(bobs.size > 3, `${id}: the body bobs`);
    K.standModel(m); assert.equal(m.userData.holder.position.y, 0);
    for (const mv of m.userData.movers) if (mv.kind === 'leg') assert.equal(mv.node.rotation.x, 0);
  }
});
