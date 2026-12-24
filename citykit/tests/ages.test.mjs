// Ages (Railbloom) — js/kit/ages.js in node (textures are painted on a do-nothing canvas; the geometry is real):
//   kinds     AGE_KINDS is complete and sane (footprints, ages, storey ranges, budgets)
//   lots      every kind × age × density, seeds 1–4, several footprints: nothing past the 0.06 margin, nothing under
//             the ground, triangles within budget
//   repeat    same spec → the same geometry, byte for byte; storeys clamp; an age a kind lacks snaps to one it has
//   variety   seeds 1–4 give four different models for every kind × density × age
//   instance  flattenForInstancing keeps every triangle, one entry per material, the wind rotor apart with its pivot
//   textures  every material carries a picture, except lights (neon / beacons) — lessons rule 77
//   planes    no two faces facing the same way overlap in one plane (z-fighting) — lessons rule 83
//   node --test citykit/tests/ages.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { installCanvasStub } = await import('./canvas-stub.mjs');
installCanvasStub();
const THREE = await import('three');
const A = await import('../js/kit/ages.js');
const { ageModel, flattenForInstancing, ageParts, AGE_KINDS, ageRows, normalizeSpec, triBudget, setAgeNight, AGE_MATS } = A;

const MARGIN = 0.06, EPS = 1e-6;
const ROWS = ageRows();
const sizesFor = kind => AGE_KINDS[kind].densities || kind === 'park' || kind === 'plaza'
  ? [AGE_KINDS[kind].size, [1, 1], [2, 1], [1, 3], [3, 2], [4, 4]] : [AGE_KINDS[kind].size];
const sig = g => { let h = 0, n = 0; g.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 7) h = (h * 31 + Math.round(p[i] * 1e4)) | 0; n += p.length; }); return `${n}:${h}`; };

test('AGE_KINDS: footprints, ages, storeys and budgets are sane', () => {
  const kinds = Object.keys(AGE_KINDS);
  for (const k of ['res', 'com', 'ind', 'townhall', 'power_coal', 'power_gas', 'power_wind', 'power_solar', 'power_hydro', 'power_fusion',
    'water_pump', 'water_tower', 'water_works', 'fire', 'fire_hq', 'clinic', 'hospital', 'school', 'university', 'lab', 'park', 'plaza', 'stadium', 'bus_depot',
    'airport', 'vertiport', 'landmark_expo', 'landmark_elevator']) assert.ok(kinds.includes(k), `kind ${k}`);
  for (const [kind, K] of Object.entries(AGE_KINDS)) {
    assert.ok(K.label, kind);
    assert.ok(K.size.every(n => Number.isInteger(n) && n >= 1 && n <= 4), `${kind} size`);
    assert.ok(K.ages.length && K.ages.every(a => a >= 0 && a <= 3), `${kind} ages`);
    for (const d of K.densities ? [1, 2, 3] : [1]) for (const age of K.ages) {
      const [lo, hi] = A.storeyRange(kind, age, d); assert.ok(lo >= 1 && hi >= lo, `${kind} d${d} a${age} storeys`);
      assert.ok(triBudget({ kind, age, density: d }) > 0);
    }
  }
  assert.deepEqual(AGE_KINDS.airport.size, [4, 4]);
  assert.deepEqual(AGE_KINDS.power_fusion.ages, [2, 3]);
  assert.deepEqual(AGE_KINDS.vertiport.ages, [2, 3]);
  assert.deepEqual(AGE_KINDS.landmark_elevator.ages, [3]);
});

test('every kind × age × density stays in its lot, above the ground and within its triangle budget', () => {
  const bad = [], over = [];
  for (const { kind, density } of ROWS) for (const age of AGE_KINDS[kind].ages) for (const [w, d] of sizesFor(kind)) for (let seed = 1; seed <= 4; seed++) {
    const spec = { kind, age, density, w, d, seed };
    const g = ageModel(spec), b = new THREE.Box3().setFromObject(g);
    const lx = w / 2 - MARGIN, lz = d / 2 - MARGIN;
    const out = Math.max(b.max.x - lx, -lx - b.min.x, b.max.z - lz, -lz - b.min.z, -b.min.y);
    if (out > EPS) bad.push({ ...spec, out: +out.toFixed(4) });
    if (g.userData.tris > triBudget(spec)) over.push({ ...spec, tris: g.userData.tris, budget: triBudget(spec) });
  }
  assert.deepEqual(bad, [], 'outside the lot: ' + JSON.stringify(bad.slice(0, 6)));
  assert.deepEqual(over, [], 'over budget: ' + JSON.stringify(over.slice(0, 6)));
});

test('houses and towers keep to the budgets the game plans for', () => {
  for (const age of [0, 1, 2, 3]) for (let seed = 1; seed <= 8; seed++) {
    assert.ok(ageModel({ kind: 'res', density: 1, age, seed }).userData.tris <= 300, `house a${age} s${seed}`);
    for (const kind of ['res', 'com']) for (const [w, d] of [[1, 1], [2, 2]]) assert.ok(ageModel({ kind, density: 3, age, w, d, seed }).userData.tris <= 640, `${kind} tower a${age} s${seed}`);
  }
});

test('same spec → same model; storeys clamp; a missing age snaps to one that exists', () => {
  for (const { kind, density } of ROWS) for (const age of AGE_KINDS[kind].ages) {
    const spec = { kind, age, density, seed: 7 };
    const a = ageModel(spec), b = ageModel(spec);
    assert.equal(sig(a), sig(b), `${kind} d${density} a${age}`);
    assert.equal(a.userData.tris, b.userData.tris);
    assert.equal(a.userData.height, b.userData.height);
  }
  assert.equal(normalizeSpec({ kind: 'res', density: 3, age: 0, storeys: 999 }).storeys, A.storeyRange('res', 0, 3)[1]);
  assert.equal(normalizeSpec({ kind: 'power_fusion', age: 0 }).age, 2);
  assert.equal(normalizeSpec({ kind: 'landmark_elevator', age: 1 }).age, 3);
  assert.equal(normalizeSpec({ kind: 'power_coal', age: 3 }).age, 1);
  assert.equal(normalizeSpec({ kind: 'res', w: 9, d: 0 }).w, 4);
  // a building growing taller keeps its look: the same footprint, a taller model
  const lo = ageModel({ kind: 'com', density: 3, age: 0, w: 2, d: 2, seed: 2, storeys: 16 });
  const hi = ageModel({ kind: 'com', density: 3, age: 0, w: 2, d: 2, seed: 2, storeys: 34 });
  assert.ok(hi.userData.height > lo.userData.height + 2);
  assert.throws(() => ageModel({ kind: 'castle' }));
});

test('seeds 1–4 give four different models for every kind × density × age', () => {
  const dull = [];
  for (const { kind, density } of ROWS) for (const age of AGE_KINDS[kind].ages) {
    const sigs = new Set();
    for (let seed = 1; seed <= 4; seed++) sigs.add(sig(ageModel({ kind, age, density, seed })));
    if (sigs.size < 4) dull.push(`${kind} d${density} a${age}: ${sigs.size}`);
  }
  assert.deepEqual(dull, []);
});

test('the four ages of one block are four different buildings, and later towers are taller', () => {
  for (const { kind, density } of ROWS.filter(r => AGE_KINDS[r.kind].ages.length === 4)) {
    const sigs = new Set([0, 1, 2, 3].map(age => sig(ageModel({ kind, density, age, seed: 3 }))));
    assert.equal(sigs.size, 4, `${kind} d${density}`);
  }
  const top = age => A.storeyRange('res', age, 3)[1];
  assert.ok(top(3) > top(0));
});

test('flattenForInstancing keeps every triangle, one entry per material, the rotor apart', () => {
  for (const { kind, density } of ROWS) for (const age of AGE_KINDS[kind].ages) {
    const g = ageModel({ kind, age, density, seed: 2 });
    const parts = flattenForInstancing(g);
    const tris = parts.reduce((s, p) => s + p.geometry.index.count / 3, 0);
    assert.equal(tris, g.userData.tris, `${kind} d${density} a${age}`);
    const fixed = parts.filter(p => !p.name);
    assert.equal(new Set(fixed.map(p => p.material)).size, fixed.length, 'one entry per material');
    for (const p of parts) for (const at of ['position', 'normal', 'uv']) assert.ok(p.geometry.attributes[at], at);
  }
  const wind = flattenForInstancing(ageModel({ kind: 'power_wind', age: 1, seed: 1 }));
  const rotor = wind.filter(p => p.name === 'rotor');
  assert.ok(rotor.length >= 1, 'the rotor is its own part');
  for (const p of rotor) {
    assert.equal(p.pivot.length, 3); assert.ok(p.pivot[1] > 0.9, 'hub up the tower'); assert.deepEqual(p.axis, [0, 0, 1]);
    p.geometry.computeBoundingBox(); const b = p.geometry.boundingBox;
    assert.ok(b.min.x < 0 && b.max.x > 0 && b.min.y < 0 && b.max.y > 0, 'rotor geometry is built round its pivot');
    const R = Math.max(b.max.x, b.max.y); assert.ok(R > 0.3 && R < 0.45, `blade length ${R}`);
  }
  // the rotor, spun to any angle, stays inside the 1 × 1 lot
  const R = Math.max(...rotor.map(p => { const pos = p.geometry.attributes.position; let m = 0; for (let i = 0; i < pos.count; i++) m = Math.max(m, Math.hypot(pos.getX(i), pos.getY(i))); return m; }));
  assert.ok(R <= 0.5 - MARGIN, `rotor sweep ${R}`);
  // ageParts caches by spec
  assert.equal(ageParts({ kind: 'res', age: 0, seed: 3 }), ageParts({ kind: 'res', age: 0, seed: 3, density: 1 }));
});

test('materials are shared between models, and every one is textured unless it is a light', () => {
  const mats = g => { const s = new Set(); g.traverse(o => o.isMesh && s.add(o.material)); return s; };
  const a = mats(ageModel({ kind: 'res', density: 2, age: 0, seed: 5 })), b = mats(ageModel({ kind: 'res', density: 2, age: 0, seed: 5 }));
  assert.deepEqual([...a], [...b], 'the same material objects');
  for (const { kind, density } of ROWS) for (const age of AGE_KINDS[kind].ages) for (const seed of [1, 2]) ageModel({ kind, age, density, seed });
  const plain = [...AGE_MATS].filter(m => !m.map && !m.userData.glow);
  assert.deepEqual(plain.map(m => m.color.getHexString()), [], 'untextured materials');
  assert.ok(AGE_MATS.size < 450, `materials ${AGE_MATS.size}`);
  const lit = [...AGE_MATS].filter(m => m.userData.glow);
  setAgeNight(0); assert.ok(lit.every(m => m.emissiveIntensity <= m.userData.baseEmissive * m.userData.dayGlow + 1e-9));
  setAgeNight(1); assert.ok(lit.every(m => Math.abs(m.emissiveIntensity - m.userData.baseEmissive) < 1e-9));
});

// ---------------------------------------------------------------------------------------------------------------
// lessons rule 83: two faces facing the same way, in one plane, overlapping → z-fighting. Scan the merged triangles.
function coplanarOverlaps(parts) {
  const tris = [];
  for (const p of parts.filter(p => !p.name)) {
    const pos = p.geometry.attributes.position, idx = p.geometry.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const v = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(pos, idx[i + k]));
      const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0]));
      const area = n.length() / 2; if (area < 1e-7) continue;
      n.normalize(); tris.push({ v, n, d: n.dot(v[0]), mat: p.material, area });
    }
  }
  const key = t => `${Math.round(t.n.x * 200)},${Math.round(t.n.y * 200)},${Math.round(t.n.z * 200)},${Math.round(t.d * 400)}`;
  const groups = new Map();
  for (const t of tris) { const k = key(t); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  const hits = [];
  for (const list of groups.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (Math.abs(a.d - b.d) > 1e-3 || a.n.dot(b.n) < 0.9999) continue;
    const ov = overlap2D(a, b);
    if (ov > 2e-5) hits.push({ ov: +ov.toFixed(6), at: a.v[0].toArray().map(x => +x.toFixed(3)), n: a.n.toArray().map(x => +x.toFixed(2)) });
  }
  return hits;
}
function overlap2D(a, b) {
  const ax = Math.abs(a.n.x), ay = Math.abs(a.n.y), az = Math.abs(a.n.z);
  const pr = ax >= ay && ax >= az ? v => [v.y, v.z] : ay >= az ? v => [v.x, v.z] : v => [v.x, v.y];
  let poly = a.v.map(pr); const clip = b.v.map(pr);
  const cw = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const sgn = Math.sign(cw(clip[0], clip[1], clip[2])) || 1;
  for (let i = 0; i < 3 && poly.length; i++) {
    const p = clip[i], q = clip[(i + 1) % 3], next = [];
    for (let k = 0; k < poly.length; k++) {
      const c = poly[k], d = poly[(k + 1) % poly.length];
      const ci = sgn * cw(p, q, c) >= 0, di = sgn * cw(p, q, d) >= 0;
      if (ci) next.push(c);
      if (ci !== di) { const t = cw(p, q, c) / (cw(p, q, c) - cw(p, q, d)); next.push([c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t]); }
    }
    poly = next;
  }
  let s = 0; for (let k = 0; k < poly.length; k++) { const c = poly[k], d = poly[(k + 1) % poly.length]; s += c[0] * d[1] - d[0] * c[1]; }
  return Math.abs(s) / 2;
}

test('no two faces facing the same way overlap in one plane (lessons rule 83)', () => {
  const bad = [];
  for (const { kind, density } of ROWS) for (const age of AGE_KINDS[kind].ages) for (const seed of [1, 2, 3, 4]) {
    const hits = coplanarOverlaps(flattenForInstancing(ageModel({ kind, age, density, seed })));
    if (hits.length) bad.push(`${kind} d${density} a${age} s${seed}: ${hits.length} e.g. ${JSON.stringify(hits[0])}`);
  }
  assert.deepEqual(bad, []);
});

test('the scan catches a real overlap (two boxes sharing a top)', async () => {
  const { Kit } = await import('../js/kit/ages-shapes.js');
  const { surf } = await import('../js/kit/ages-paint.js');
  const k = new Kit(); k.box(0.4, 0.2, 0.4, 0, 0, 0, { side: surf('conc', '#999999') }); k.box(0.4, 0.2, 0.4, 0.2, 0, 0, { side: surf('conc', '#777777') });
  assert.ok(coplanarOverlaps(flattenForInstancing(k.toGroup())).length > 0);
});
