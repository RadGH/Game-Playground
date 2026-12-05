// Water Kit — styles as data, the height / depth / flow questions, and the meshes built from the same bodies
// (lessons rule 22).  node --test waterkit/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const kit = await import('../js/kit.js');
const { waterStyles, waterStyle, styleFor, KINDS, createWaterWorld, waveHG, gridWater, createWaterView, RIVER_DATA } = kit;

const BIOMES = JSON.parse(readFileSync(new URL('../../biomekit/data/biomes.json', import.meta.url), 'utf8'));
const biomeIds = Object.keys(BIOMES.biomes || BIOMES).filter(k => !k.startsWith('_'));
const HEX = /^#[0-9a-f]{6}$/i;

test('every style has every number in range and real colours; every kind has styles; no lava', () => {
  const all = waterStyles();
  assert.ok(all.length >= 20, `only ${all.length} styles`);
  for (const k of KINDS) assert.ok(waterStyles(k).length >= 2, `kind ${k} has ${waterStyles(k).length} styles`);
  for (const { id } of all) {
    const s = waterStyle(id);
    assert.match(s.shallow, HEX, id); assert.match(s.deep, HEX, id);
    for (const k of ['murk', 'milk', 'foam', 'shoreFoam', 'ripple', 'scum', 'reflect', 'caustics', 'glow']) assert.ok(s[k] >= 0 && s[k] <= 1, `${id}.${k} = ${s[k]}`);
    assert.ok(s.flow >= 0 && s.flow < 4, `${id}.flow`); assert.ok(s.waves >= 0 && s.waves < 1, `${id}.waves`);
    assert.ok(s.wavelength > 0 && s.clarity > 0, `${id} wavelength / clarity`);
    assert.ok(!/lava|magma/i.test(id + s.label), `${id}: lava is not water`);
  }
});

test('the Biome Kit river styles are read as they are, not copied', () => {
  for (const [id, r] of Object.entries(RIVER_DATA.styles)) {
    const s = waterStyle(id);
    assert.equal(s.source, 'river'); assert.deepEqual(s.kinds, ['river']);
    for (const k of ['shallow', 'deep', 'murk', 'milk', 'foam', 'flow', 'ripple', 'scum']) assert.equal(s[k], r.water[k], `${id}.${k}`);
    assert.equal(s.waves, 0, 'rivers have no swell');
  }
  // the glacial river is milky, the swamp one has scum and hardly moves
  assert.ok(waterStyle('glacial').milk > 0.4 && waterStyle('swamp').scum > 0.4 && waterStyle('swamp').flow < 0.3);
});

test('every Biome Kit biome gets a style for every kind of water, of that kind', () => {
  for (const b of biomeIds) for (const k of KINDS) {
    const s = styleFor(k, b);
    assert.ok(s.kinds.includes(k), `${b} ${k} → ${s.id} (kinds ${s.kinds})`);
  }
  assert.equal(styleFor('sea', 'tundra').id, 'northern_sea');
  assert.equal(styleFor('sea', 'tropical_rainforest').id, 'tropical_lagoon');
  assert.equal(styleFor('pond', 'swamp_wetland').id, 'swamp_water');
  assert.equal(styleFor('lake', 'moor').id, 'peat_tarn');
  assert.throws(() => styleFor('lava', 'meadow'));
  assert.throws(() => waterStyle('nope'));
});

test('waves: the slope is the height\'s real slope, and still water has none', () => {
  const sea = waterStyle('northern_sea');
  for (const [x, z, t] of [[3, 7, 0], [-40, 12.5, 3.3], [120, -80, 17]]) {
    const [h, gx, gz] = waveHG(x, z, t, sea, 0.9), e = 1e-3;
    const fx = (waveHG(x + e, z, t, sea, 0.9)[0] - waveHG(x - e, z, t, sea, 0.9)[0]) / (2 * e), fz = (waveHG(x, z + e, t, sea, 0.9)[0] - waveHG(x, z - e, t, sea, 0.9)[0]) / (2 * e);
    assert.ok(Math.abs(fx - gx) < 1e-3 && Math.abs(fz - gz) < 1e-3, `slope at ${x},${z}`);
    assert.ok(Math.abs(h) <= sea.waves * 1.001);
  }
  assert.deepEqual(waveHG(1, 2, 3, waterStyle('garden_pond')), [0, 0, 0]);
});

// a bowl for a lake at the origin (bottom -3), a channel for a river along z = 40 falling to +x, a beach sloping into a sea at x > 60
const ground = (x, z) => {
  const lake = Math.min(0, Math.hypot(x, z) * 0.15 - 3);
  const river = Math.abs(z - 40) < 6 ? -1.5 * (1 - (Math.abs(z - 40) / 6) ** 2) - x * 0.01 : 0;
  const beach = x > 50 ? -(x - 50) * 0.1 : 0;
  return Math.min(lake + 0.5, river + 0.5 - x * 0.01, beach + 0.5) - 0.5 + 0.5;
};
function world() {
  const W = createWaterWorld({ groundAt: ground });
  W.add({ id: 'lake', kind: 'lake', style: 'clear_lake', level: -0.5, shape: { x: 0, z: 0, r: 17, wobble: 0.05 } });
  W.add({ id: 'river', kind: 'river', style: 'mountain_stream', path: [[-30, 40], [0, 40], [30, 40]], width: 9, surface: [0.4, 0.1, -0.2] });
  W.add({ id: 'sea', kind: 'sea', style: 'temperate_sea', level: -0.3, bounds: [50, -60, 160, 60], dir: 0 });
  W.add({ id: 'puddle', kind: 'puddle', style: 'rain_puddle', x: -20, z: -25, r: 0.8 });
  return W;
}

test('lake: depth is level minus ground, dry outside; wading and swimming by depth', () => {
  const W = world();
  const c = W.waterAt(0, 0);
  assert.equal(c.id, 'lake'); assert.equal(c.rest, -0.5); assert.ok(Math.abs(c.depth - (-0.5 - ground(0, 0))) <= 0.03 + 1e-9, 'depth = level − ground (give or take the lake waves)');
  assert.equal(W.waterAt(0, 25), null, 'outside the lake is dry');
  assert.ok(W.inWater(0, ground(0, 0) + 0.1, 0).swim, 'deep in the middle: swim');
  const edge = [...Array(200).keys()].map(i => i * 0.1).find(r => { const w = W.waterAt(r, 0); return w && w.depth < 0.5; });
  const p = W.inWater(edge, ground(edge, 0), 0);
  assert.ok(p.wet && p.wade && !p.swim, 'near the edge: wade');
  assert.ok(!W.inWater(0, 2, 0).wet, 'above the water is not in it');
});

test('river: surface along the path, flow downstream and fastest in the middle', () => {
  const W = world();
  const a = W.waterAt(-15, 40), b = W.waterAt(15, 40), m = W.waterAt(0, 40), side = W.waterAt(0, 43.5);
  assert.ok(Math.abs(a.surface - 0.25) < 1e-6 && Math.abs(b.surface - -0.05) < 1e-6, `${a.surface} ${b.surface}`);
  assert.ok(m.flow[0] > 0 && Math.abs(m.flow[1]) < 1e-9, 'flows toward +x');
  assert.ok(Math.abs(m.speed - waterStyle('mountain_stream').flow) < 1e-9 && side.speed < m.speed, 'slower near the bank');
  const W2 = createWaterWorld({ groundAt: ground });
  W2.add({ kind: 'river', style: 'swamp', path: [[30, 40], [-30, 40]], width: 9, surface: (x, z) => 0.3 + x * 0.001 });
  assert.ok(W2.waterAt(0, 40).flow[0] < 0, 'flow follows the path order'); assert.equal(W2.waterAt(10, 40).surface, 0.31);
  // the review toggle: still water everywhere, and the queries agree
  W.bodies.forEach(x => { x.flowOn = 0; });
  assert.equal(W.waterAt(0, 40).speed, 0);
});

test('sea: waves move the surface, but die away in the shallows; topmost body wins', () => {
  const W = world();
  const deep = [0, 1, 2, 3].map(t => W.surfaceAt(140, 0, t)), shore = [0, 1, 2, 3].map(t => W.surfaceAt(53.5, 0, t));
  const span = v => Math.max(...v) - Math.min(...v);
  assert.ok(span(deep) > 0.1, `deep water swells (${span(deep)})`);
  assert.ok(span(shore) < span(deep) * 0.5, 'the swell fades at the shore');
  const p = W.waterAt(-20, -25);
  assert.equal(p.kind, 'puddle'); assert.ok(p.depth > 0 && p.depth < 0.15 && !W.inWater(-20, ground(-20, -25), -25).swim, 'a puddle is a few cm');
});

test('a game grid: shore distance grows inland, flow runs downhill, a flat pool is still', () => {
  const nx = 20, nz = 10, water = new Float32Array(nx * nz).fill(NaN);
  for (let k = 2; k < 8; k++) for (let i = 0; i < nx; i++) water[k * nx + i] = i < 12 ? 5 - i * 0.05 : 2;   // a river falling to +x, a pool after
  const G = gridWater({ nx, nz, cell: 2, minX: 0, minZ: 0, water });
  const r = G.at(10, 9), pool = G.at(32, 9);
  assert.ok(r.fx > 0 && Math.abs(r.fz) < 1e-6, 'downhill');
  assert.equal(pool.speed, 0);
  assert.ok(G.at(10, 4).shore < G.at(10, 8).shore, 'further from the bank in the middle');
});

test('meshes are built from the same bodies: every vertex sits on its body\'s surface and carries its depth', () => {
  const W = world(), V = createWaterView(W, { quality: 'medium' });
  const st = V.stats();
  assert.equal(st.meshes, 4); assert.equal(st.materials, 4); assert.ok(st.triangles > 1000);
  for (const m of V.group.children.filter(o => o.isMesh)) {
    const P = m.geometry.getAttribute('position'), A = m.geometry.getAttribute('aWater');
    for (let i = 0; i < P.count; i += 7) {
      const x = P.getX(i), z = P.getZ(i), y = P.getY(i);
      assert.ok(Number.isFinite(y) && Number.isFinite(A.getX(i)) && Number.isFinite(A.getZ(i)), 'no NaN');
      assert.ok(Math.abs(A.getX(i) - (y - ground(x, z))) < 1e-4, `${m.name}: depth = surface − ground`);
    }
  }
  // the river's faces point up
  const rv = V.group.children.find(o => o.name === 'water mountain_stream'); rv.geometry.computeVertexNormals();
  assert.ok(rv.geometry.getAttribute('normal').getY(5) > 0.9);
  // a floating thing rides the sea's waves
  const obj = { position: { x: 140, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
  V.float(obj, { size: 0.6, drift: false });
  V.update(0.016, { t: 2.5 });
  assert.ok(Math.abs(obj.position.y - (W.surfaceAt(140, 0, 2.5) - 0.18)) < 0.03, 'bobs on the surface');
  assert.equal(V.splash(0, 0, 1), true); assert.equal(V.splash(0, 30, 1), false, 'a splash on dry land makes no ring');
  V.setQuality('low'); assert.equal(V.stats().quality, 'low');
  V.dispose();
});
