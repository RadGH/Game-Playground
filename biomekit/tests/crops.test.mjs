// Biome Kit — farm crops (js/crops.js, 2026-12-01, PLAN §7 A5): every crop × stage builds, wears the painted atlas (never
// untextured: lessons rule 77), stays under its triangle budget (≤ 300 a plant when ripe), is the size it says (rule 21),
// grows stage by stage; a field draws ONE call per crop × stage; the atlas is the same bytes every time; debris resolves.
// A6 (2026-12-02): summer / autumn / winter crops + log mushrooms, giants (whole + split), heirloom looks, picked produce.
//   node --test biomekit/tests/crops.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const C = await import('../js/crops.js');
const { PROPS } = await import('../js/data.js');

const SPRING = ['radish', 'spinach', 'carrot', 'potato', 'tulip', 'sweet_pea', 'lettuce', 'garlic', 'peas', 'onion', 'cauliflower', 'cabbage', 'strawberry', 'rhubarb', 'asparagus'];
const SUMMER = ['tomato', 'courgette', 'pepper', 'cucumber', 'wheat', 'sunflower', 'lavender', 'chilli', 'beans', 'melon', 'sweetcorn', 'blueberry', 'redcabbage'];
const AUTUMN = ['beetroot', 'chard', 'kale', 'leek', 'squash', 'dahlia', 'aubergine', 'sweetpotato', 'pumpkin', 'artichoke', 'grape', 'cranberry'];
const WINTER = ['parsnip', 'swede', 'winterlettuce', 'savoy', 'sprouts', 'snowpeas', 'snowrose', 'forcedrhubarb', 'logmushroom'];
const tris = g => g.userData.triangles;

test('the 15 spring crops and clover are there — and every summer, autumn and winter crop', () => {
  const list = C.cropList();
  for (const id of [...SPRING, 'clover', ...SUMMER, ...AUTUMN, ...WINTER]) assert.ok(list.includes(id), id);
  assert.equal(SUMMER.length + AUTUMN.length + WINTER.length, 34);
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
  assert.ok(m.map && m.map.image.data.length === 256 * 512 * 4 && m.map.image.height === 512, 'a texture (4 × 8 cells of 64 px)');
  assert.equal(m.userData.kind, 'leaf'); assert.ok(m.alphaTest > 0 && m.vertexColors);
  const a = C.paintCropAtlas(), b = C.paintCropAtlas();
  assert.deepEqual(a.data, b.data);
  // every painted cell has many tones (a picture, not a flat colour); leaf cells have transparent edges
  for (const [name, cell] of Object.entries(C.CELLS)) {
    const tones = new Set(); let clear = 0;
    const cx = cell % 4, cy = Math.floor(cell / 4);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const o = ((cy * 64 + y) * 256 + cx * 64 + x) * 4; if (a.data[o + 3] === 0) clear++; else tones.add(a.data[o] << 16 | a.data[o + 1] << 8 | a.data[o + 2]); }
    assert.ok(tones.size > 12, `${name}: ${tones.size} tones`);
    if (['broad', 'frilly', 'blade', 'frond', 'trefoil', 'round', 'petal', 'pod', 'flowerhead', 'grain'].includes(name)) assert.ok(clear > 300, `${name}: a leaf shape`);
  }
});

test('sizes against a person: ripe heights as the data says, each stage taller than the last', () => {
  for (const id of C.cropList()) {
    const L = C.CROP_LOOKS.crops[id], h = st => { C.cropGeometry(id, st).computeBoundingBox(); return C.cropGeometry(id, st).boundingBox.max.y; };
    const ripe = h(4);
    assert.ok(ripe > L.height * 0.6 && ripe < L.height * 1.45, `${id}: ripe ${ripe.toFixed(2)} m vs ${L.height}`);
    const cap = C.CROP_LOOKS.tall?.[id] ?? 1.6;      // only sunflowers and sweetcorn stand over a person (≤ 2.4 m)
    assert.ok(ripe < cap && cap <= 2.4, `${id}: ${ripe.toFixed(2)} m — no crop over a person's head unless named tall`);
    for (let s = 1; s <= 3; s++) assert.ok(h(s) >= h(s - 1) - 0.01, `${id}: stage ${s} ${h(s).toFixed(2)} < ${h(s - 1).toFixed(2)}`);
    const box = C.cropGeometry(id, 4).boundingBox, w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    assert.ok(w <= 1.0, `${id}: ${w.toFixed(2)} m across fits its 1 m tile`);
  }
  // stage 4 shows the crop (fruit / head / root / flower) that stage 3 does not have yet: more triangles
  for (const id of ['radish', 'cabbage', 'strawberry', 'peas', 'garlic', 'tomato', 'pepper', 'grape', 'blueberry', 'beetroot', 'cranberry', 'logmushroom']) assert.ok(C.cropGeometry(id, 4).userData.triangles > C.cropGeometry(id, 3).userData.triangles, id);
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

test('A6 habits: fruit shows where it grows', () => {
  const box = (id, st = 4) => { const g = C.cropGeometry(id, st); g.computeBoundingBox(); return g.boundingBox; };
  // gourds lie on the soil (low and wide), the tall stalks stand tall, wheat ears turn up only from stage 3
  for (const id of ['pumpkin', 'melon', 'squash', 'courgette']) { const b = box(id); assert.ok(b.max.y < 0.6 && b.max.x - b.min.x > 0.5, id); }
  assert.ok(box('sunflower').max.y > 1.8 && box('sweetcorn').max.y > 1.7, 'sunflowers and sweetcorn over a person');
  assert.ok(tris(C.cropGeometry('wheat', 3)) > tris(C.cropGeometry('wheat', 2)), 'wheat ears');
  // log mushrooms: the log from day one, caps added stage by stage
  for (let s = 1; s <= 4; s++) assert.ok(tris(C.cropGeometry('logmushroom', s)) > tris(C.cropGeometry('logmushroom', s - 1)), 'caps at stage ' + s);
  // trellis crops climb canes (the House Kit trellis can stand behind them): taller than a metre
  for (const id of ['peas', 'beans', 'cucumber', 'grape', 'snowpeas']) assert.ok(box(id).max.y > 1.0, id);
});

test('giants: melon, cabbage, pumpkin and savoy fill their 3 × 3 m block; split shows the flesh; ≤ 600 triangles, textured', () => {
  assert.deepEqual(C.giantList().sort(), ['cabbage', 'melon', 'pumpkin', 'savoy']);
  for (const id of C.giantList()) for (const split of [false, true]) {
    const g = C.giantGeometry(id, { split }), b = g.boundingBox, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    assert.ok(tris(g) <= C.CROP_LOOKS.budget.giant && tris(g) >= 100, `${id} ${split}: ${tris(g)} triangles`);
    assert.ok(w >= 2.2 && w <= 3.0, `${id} ${split}: ${w.toFixed(2)} m across a 3 m block`);
    assert.ok(Math.abs(b.max.x + b.min.x) < 0.2 && Math.abs(b.max.z + b.min.z) < 0.2, `${id}: centred on the block`);
    assert.ok(b.min.y > -0.2 && b.max.y < 2.6, `${id}: on the soil, ${b.max.y.toFixed(2)} m tall`);
    for (const a of ['position', 'normal', 'uv', 'color']) assert.ok(g.getAttribute(a), a);
    assert.ok(g.getAttribute('position').array.every(Number.isFinite));
    assert.ok(g.getAttribute('uv').array.every(v => v >= 0 && v <= 1));
  }
  // the split look uses the flesh cell; the whole one does not
  const inFlesh = g => { const uv = g.getAttribute('uv').array; let n = 0; for (let i = 0; i < uv.length; i += 2) if (Math.floor(uv[i] * 4) + Math.floor(uv[i + 1] * 8) * 4 === C.CELLS.flesh) n++; return n; };
  for (const id of C.giantList()) { assert.equal(inFlesh(C.giantGeometry(id)), 0, id); assert.ok(inFlesh(C.giantGeometry(id, { split: true })) > 30, id + ' split'); }
});

test('heirlooms: one look for every heirloom, built on its crop, a different colour from the plain crop', () => {
  const list = C.heirloomList();
  assert.equal(list.length, 49);
  for (const id of list) {
    const base = C.CROP_LOOKS.heirlooms[id].base;
    assert.ok(C.cropList().includes(base), id + ' base');
    assert.equal(id, base + '_heirloom');
    for (const st of [...C.STAGES, 'spent']) assert.ok(tris(C.cropGeometry(id, st)) <= C.CROP_LOOKS.budget.stage4, id + ' ' + st);
    const a = C.cropGeometry(id, 4).getAttribute('color').array, b = C.cropGeometry(base, 4).getAttribute('color').array;
    assert.ok(a.length !== b.length || a.some((v, i) => Math.abs(v - b[i]) > 0.02), id + ': looks the same as ' + base);
  }
  // stripe / speckle heirlooms wear the patterned cells
  for (const id of ['cucumber_heirloom', 'radish_heirloom', 'melon_heirloom']) assert.ok(C.CROP_LOOKS.heirlooms[id].fruit.cell, id);
  assert.throws(() => C.cropGeometry('nope_heirloom', 4));
});

test('produce: every crop and heirloom has its picked look, small, textured, ≤ 150 triangles', () => {
  for (const id of [...C.cropList(), ...C.heirloomList()]) {
    const g = C.produceGeometry(id);
    assert.ok(tris(g) >= 6 && tris(g) <= C.CROP_LOOKS.budget.produce, `${id}: ${tris(g)} triangles`);
    const b = g.boundingBox, size = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
    assert.ok(size > 0.03 && size < 0.8, `${id}: ${size.toFixed(2)} m`);
    assert.ok(g.getAttribute('uv').array.every(v => v >= 0 && v <= 1) && g.getAttribute('position').array.every(Number.isFinite), id);
  }
  const a = C.produceGeometry('carrot_heirloom').getAttribute('color').array, b = C.produceGeometry('carrot').getAttribute('color').array;
  assert.ok(a.some((v, i) => Math.abs(v - b[i]) > 0.02), 'golden carrot ≠ carrot');
});
