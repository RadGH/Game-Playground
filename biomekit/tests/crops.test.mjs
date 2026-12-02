// Biome Kit — farm crops (js/crops.js, 2026-12-01, PLAN §7 A5): every crop × stage builds, wears the painted atlas (never
// untextured: lessons rule 77), stays under its triangle budget (≤ 300 a plant when ripe), is the size it says (rule 21),
// grows stage by stage; a field draws ONE call per crop × stage; the atlas is the same bytes every time; debris resolves.
//   node --test biomekit/tests/crops.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const C = await import('../js/crops.js');
const { PROPS } = await import('../js/data.js');

const SPRING = ['radish', 'spinach', 'carrot', 'potato', 'tulip', 'sweet_pea', 'lettuce', 'garlic', 'peas', 'onion', 'cauliflower', 'cabbage', 'strawberry', 'rhubarb', 'asparagus'];

test('the 15 spring crops and clover are there', () => {
  const list = C.cropList();
  for (const id of [...SPRING, 'clover']) assert.ok(list.includes(id), id);
});

test('every crop × stage (and spent) builds, has uv into the atlas and vertex tints, ≤ 300 triangles a plant', () => {
  for (const id of C.cropList()) for (const st of [...C.STAGES, 'spent']) {
    const g = C.cropGeometry(id, st), n = g.userData.triangles;
    assert.ok(n >= 6, `${id} ${st}: ${n} triangles`);
    assert.ok(n <= C.CROP_LOOKS.budget.stage4, `${id} ${st}: ${n} > budget`);
    for (const a of ['position', 'normal', 'uv', 'color']) assert.ok(g.getAttribute(a), `${id} ${st}: ${a}`);
    const uv = g.getAttribute('uv').array;
    for (let i = 0; i < uv.length; i++) assert.ok(uv[i] >= 0 && uv[i] <= 1 && Number.isFinite(uv[i]), `${id} ${st}: uv`);
    assert.ok(g.getAttribute('position').array.every(Number.isFinite), `${id} ${st}: positions`);
  }
});

test('the material wears the painted atlas: a real picture with see-through leaf edges, the same bytes every time', () => {
  const m = C.cropMaterial();
  assert.ok(m.map && m.map.image.data.length === 256 * 256 * 4, 'a texture');
  assert.equal(m.userData.kind, 'leaf'); assert.ok(m.alphaTest > 0 && m.vertexColors);
  const a = C.paintCropAtlas(), b = C.paintCropAtlas();
  assert.deepEqual(a.data, b.data);
  // every painted cell has many tones (a picture, not a flat colour); leaf cells have transparent edges
  for (const [name, cell] of Object.entries(C.CELLS)) {
    const tones = new Set(); let clear = 0;
    const cx = cell % 4, cy = Math.floor(cell / 4);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const o = ((cy * 64 + y) * 256 + cx * 64 + x) * 4; if (a.data[o + 3] === 0) clear++; else tones.add(a.data[o] << 16 | a.data[o + 1] << 8 | a.data[o + 2]); }
    assert.ok(tones.size > 12, `${name}: ${tones.size} tones`);
    if (['broad', 'frilly', 'blade', 'frond', 'trefoil', 'round', 'petal', 'pod', 'flowerhead'].includes(name)) assert.ok(clear > 300, `${name}: a leaf shape`);
  }
});

test('sizes against a person: ripe heights as the data says, each stage taller than the last', () => {
  for (const id of C.cropList()) {
    const L = C.CROP_LOOKS.crops[id], h = st => { C.cropGeometry(id, st).computeBoundingBox(); return C.cropGeometry(id, st).boundingBox.max.y; };
    const ripe = h(4);
    assert.ok(ripe > L.height * 0.6 && ripe < L.height * 1.45, `${id}: ripe ${ripe.toFixed(2)} m vs ${L.height}`);
    assert.ok(ripe < 1.6, `${id}: no crop over a person's head`);
    for (let s = 1; s <= 3; s++) assert.ok(h(s) >= h(s - 1) - 0.01, `${id}: stage ${s} ${h(s).toFixed(2)} < ${h(s - 1).toFixed(2)}`);
    const box = C.cropGeometry(id, 4).boundingBox, w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    assert.ok(w <= 1.0, `${id}: ${w.toFixed(2)} m across fits its 1 m tile`);
  }
  // stage 4 shows the crop (fruit / head / root / flower) that stage 3 does not have yet: more triangles
  for (const id of ['radish', 'cabbage', 'strawberry', 'peas', 'garlic']) assert.ok(C.cropGeometry(id, 4).userData.triangles > C.cropGeometry(id, 3).userData.triangles, id);
});

test('a field draws ONE call per crop × stage, however many tiles', () => {
  const F = C.createCropField({ max: 2000 }), list = [];
  for (let i = 0; i < 900; i++) list.push({ crop: SPRING[i % 3], stage: i % 2 ? 4 : 2, x: i % 30, z: Math.floor(i / 30), rot: i });
  let s = F.set(list);
  assert.equal(s.draws, 6); assert.equal(s.instances, 900); assert.equal(F.group.children.length, 6);
  // the next morning: some grew, one crop harvested — still one draw per crop × stage, no new materials
  s = F.set(list.filter(it => it.crop !== 'radish').map(it => ({ ...it, stage: 4 })));
  assert.equal(s.draws, 2);
  const mats = new Set(F.group.children.map(m => m.material)); assert.equal(mats.size, 1);
  for (const m of F.group.children) if (m.visible) assert.ok(m.isInstancedMesh);
  F.dispose();
});

test('farm debris: weeds, stones, sticks and stumps resolve to a kit that draws them', () => {
  const kinds = new Set(Object.keys(PROPS.kinds ?? PROPS));
  for (const k of C.debrisList()) {
    const d = C.debrisSpec(k);
    if (d.from === 'biomekit') assert.ok(kinds.has(d.kind), `${k}: Biome Kit prop ${d.kind}`);
    else if (d.from === 'treekit') assert.ok(['stump', 'stump_broken', 'log', 'fallen'].includes(d.state), k);
    else assert.equal(d.builder, 'stick');
  }
  for (const k of ['weeds', 'stone', 'stick', 'stump']) assert.ok(C.debrisList().includes(k), k);
  const st = C.makeStick();
  assert.ok(st.material.map && st.geometry.userData.triangles < 80);
});
