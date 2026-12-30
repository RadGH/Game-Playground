// Far Wilds R1 — the owner's 2026-12-28/29 reports about the land, checked on a real Far Wilds world in Node:
//   356 a town keeps only what is built clear (at its FULL tier), plants grow between and round it, workers agree;
//   365 / 366 a bridge is walked on its drawn boards, its ends reached without a step, a swimmer stays under it;
//   364 / 367 the near things wear the ground's own air and snow.
//   node --test prototypes/farwilds/tests/r1-kits.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { bootFarWilds } = await import('../js/rules/boot.js');
const { realmBrief } = await import('../js/rules/bands.js');
const { generateRealm, realmFromData } = await import('../../../realmkit/js/realm.js');
const { createDeckSides, RAMP } = await import('../../../realmkit/js/decks.js');
const { bridgeParts, townSeed } = await import('../../../realmkit/js/townbuild.js');
const { HK_STYLES } = await import('../../../realmkit/js/towngrounds.js');
const { HK_PRESETS } = await import('../../../realmkit/js/network.js');
const { planSettlement } = await import('../../../housekit/js/settlement.js');

const { D } = await bootFarWilds({ seed: 3 });
const brief = { ...realmBrief(D), plan: 512, grid: 1024 }, realm = generateRealm(brief, 4242);
const world = (t, lx, lz) => { const c = Math.cos(t.yaw), s = Math.sin(t.yaw); return [t.x + lx * c + lz * s, t.z - lx * s + lz * c]; };

test('356: every town keeps its full-tier houses, streets and props clear, and leaves the rest to grow', () => {
  assert.ok(realm.net.towns.length >= 4);
  const q = {};
  for (const t of realm.net.towns) {
    const P = planSettlement(t.preset, HK_STYLES, HK_PRESETS, { seed: townSeed(realm, t), groundAt: () => 0, tier: 99, ...(t.look ? { culture: t.look } : {}) });
    const clear = (lx, lz, what) => { realm.netQuery.at(...world(t, lx, lz), q); assert.ok(q.built > 0.95 && q.builtD < 0.8, `${t.preset}: ${what} at ${lx.toFixed(1)}, ${lz.toFixed(1)} (built ${q.built.toFixed(2)}, ${q.builtD.toFixed(1)} m)`); };
    for (const h of P.layout.houses) { const H = h.house, c = Math.cos(H.facing || 0), s = Math.sin(H.facing || 0); for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) clear(H.at[0] + a * H.w * c + b * H.d * s, H.at[1] - a * H.w * s + b * H.d * c, 'house ' + H.id); }
    for (const b of P.layout.boxes) { realm.netQuery.at(...world(t, b.at[0], b.at[1]), q); assert.ok(q.built > 0.5 && q.builtD < 1.2, `${t.preset}: ${b.kind} at ${b.at.join(', ')} (${q.built.toFixed(2)}, ${q.builtD.toFixed(1)} m)`); }      // (a lamp post is smaller than a cell)
    for (const s of P.layout.roads.streets) for (let i = 0; i + 1 < s.pts.length; i++) for (const f of [0.1, 0.5, 0.9]) clear(s.pts[i][0] + (s.pts[i + 1][0] - s.pts[i][0]) * f, s.pts[i][1] + (s.pts[i + 1][1] - s.pts[i][1]) * f, 'street ' + s.id);
    for (const a of P.anchors) clear(a.at[0], a.at[1], 'anchor ' + a.id);
    // what may grow: most of the circle for grass, a good part of it for trees; the town share itself is as before
    let n = 0, grass = 0, tree = 0;
    for (let x = -t.R; x <= t.R; x += 4) for (let z = -t.R; z <= t.R; z += 4) { if (Math.hypot(x, z) > t.R) continue; n++; realm.netQuery.at(...world(t, x, z), q); if (q.built < 0.1) grass++; if (q.built <= 0.3 && q.builtD >= 4.5) tree++; }
    assert.ok(grass / n > 0.35 && tree / n > 0.12, `${t.preset}: grass on ${(grass / n * 100).toFixed(0)}%, trees on ${(tree / n * 100).toFixed(0)}% of its circle`);
    realm.netQuery.at(t.x, t.z, q); assert.equal(q.town, 1, 'the near-town rules read the whole circle still');
  }
});

test('356: a worker\'s copy of the world gives the same clearing, and a world without the flag its whole circle', () => {
  const copy = realmFromData(structuredClone(realm.data())), a = {}, b = {}, t = realm.net.towns[0];
  for (let k = 0; k < 4000; k++) { const x = t.x + Math.cos(k * 2.4) * k / 30, z = t.z + Math.sin(k * 2.4) * k / 30; realm.netQuery.at(x, z, a); copy.netQuery.at(x, z, b); assert.deepEqual(a, b); }
  const plain = structuredClone(realm.data()); for (const o of plain.json.net.towns) delete o.keep;
  const old = realmFromData(plain); let d = 0;
  for (let k = 0; k < 500; k++) { old.netQuery.at(t.x + Math.cos(k) * k / 4, t.z + Math.sin(k) * k / 4, a); if (a.built !== a.town) d++; }
  assert.equal(d, 0);
});

const bridges = realm.net.bridges.map((b, i) => ({ b, i })).filter(({ b }) => !['ford', 'stepping'].includes(b.kind));
const land = (x, z) => realm.groundAt(x, z), water = (x, z) => realm.waterAt(x, z);
const end = (r, d, lat = 0) => ({ x: r.a[0] + r.ux * d - r.uz * lat, z: r.a[1] + r.uz * d + r.ux * lat });

test('365: the walked line is the drawn boards', () => {
  assert.ok(bridges.length >= 5);
  for (const { i } of bridges) {
    const r = realm.decks.line(i), drawn = bridgeParts(realm, i).deck;
    for (const [x, y, z] of drawn.slice(1, -1)) { const d = realm.decks.at(x, z); assert.ok(d && Math.abs(d.y - y) < 0.02, `bridge ${i}: ${d?.y} walked, ${y} drawn`); }
    assert.ok(r.L > 2 && r.W > 1);
  }
});

test('366: every bridge is walked end to end from the bank, both ways, with no step and no slope over the limit', () => {
  for (const { b, i } of bridges) for (const way of [1, -1]) for (const lat of [0, 0.4]) {
    const S = createDeckSides({ decks: realm.decks, land, water }), r = realm.decks.line(i);
    const from = way > 0 ? -(r.ra?.len || 0) - 4 : r.L + (r.rb?.len || 0) + 4, to = way > 0 ? r.L + (r.rb?.len || 0) + 4 : -(r.ra?.len || 0) - 4;
    let p = end(r, from, lat), onDeck = 0, over = 0;
    for (let u = from; way * (to - u) > 0; u += way * 0.1) {
      const n = end(r, u + way * 0.1, lat), s = S.step(p, n, { hero: true }), on = u > 0.2 && u < r.L - 0.2;
      assert.ok(!s.stop && !s.below, `bridge ${i} (${b.kind}): sent under it at ${u.toFixed(1)} of ${r.L.toFixed(1)} m`);
      if (s.onDeck) assert.ok(s.y - s.feet < 0.35, `bridge ${i} (${b.kind}): a step of ${(s.y - s.feet).toFixed(2)} m at ${u.toFixed(1)}`);
      if (on && realm.decks.at(n.x, n.z)?.y > land(n.x, n.z)) { over++; if (s.onDeck) onDeck++; }
      s.commit(); p = n;
    }
    assert.ok(over > 20 && onDeck === over, `bridge ${i} (${b.kind}): on its boards (${onDeck} of ${over})`);
  }
  assert.ok(RAMP.slope <= 0.35);
});

test('366: a raised end has a ramp down to the ground, drawn where it is walked, with nothing solid in the way', () => {
  // the same world with one bridge's ends lifted 1.4 m, as a crossing over a deep river stands
  const data = structuredClone(realm.data()), { i } = bridges.find(({ b }) => b.kind === 'wood') || bridges[0], sp = data.json.net.bridges[i].spec;
  sp.ya += 1.4; sp.yb += 1.4;
  const high = realmFromData(data), ramps = high.decks.ramps(i), B = bridgeParts(high, i);
  assert.equal(ramps.length, 2);
  for (const r of ramps) {
    const foot = [r.at[0] + r.dir[0] * r.len, r.at[1] + r.dir[1] * r.len];
    assert.ok(r.len > 2 && r.y1 <= high.groundAt(...foot) + 0.05, 'it reaches the ground');
    for (let d = 0.2; d < r.len; d += 0.3) {
      const x = r.at[0] + r.dir[0] * d, z = r.at[1] + r.dir[1] * d, y = high.decks.at(x, z).y;
      for (const b of B.boxes) { if (b.under || b.y1 < y + 0.6 || b.y0 > y + 1.7) continue; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.at[0], dz = z - b.at[1]; assert.ok(Math.abs(dx * c - dz * s) > b.w / 2 + 0.4 || Math.abs(dx * s + dz * c) > b.d / 2 + 0.4, `${b.kind} stands in the way ${d.toFixed(1)} m out`); }
    }
  }
  const drawn = B.world.filter(p => p.tag === 'bridge ramp'); assert.equal(drawn.length, 2);
  // on foot: up one ramp, over, down the other
  const S = createDeckSides({ decks: high.decks, land: high.groundAt, water: high.waterAt }), l = high.decks.line(i);
  let p = end(l, -ramps[0].len - 3), top = -1e9, worst = 0;
  for (let u = -ramps[0].len - 3; u < l.L + ramps[1].len + 3; u += 0.1) { const n = end(l, u + 0.1), s = S.step(p, n, { hero: true }); assert.ok(!s.below && !s.stop); if (s.onDeck) worst = Math.max(worst, s.y - s.feet); top = Math.max(top, s.y); s.commit(); p = n; }
  assert.ok(worst < 0.2 && top >= Math.min(sp.ya, sp.yb) - 0.05, `highest step ${worst.toFixed(2)}`);
});

test('365: who swims or wades in under a bridge stays under it; one on top is not pulled down', () => {
  // a plain made-up bridge over a 3 m deep river: 20 m long along x, its deck 1.6 m over the water
  const decks = { at: (x, z) => (Math.abs(z) < 2 && x >= -10 && x <= 10 ? { i: 0, y: 1.6, ramp: false } : null) };
  const bed = (x, z) => (Math.abs(x) < 9 ? -3 : 1.5), S = createDeckSides({ decks, land: bed, water: x => (Math.abs(x) < 9 ? 0 : null) });
  let p = { x: 0, z: -6 };
  for (let k = 0; k < 120; k++) { const n = { x: 0, z: p.z + 0.1 }, s = S.step(p, n, { hero: true }); assert.ok(!s.onDeck && s.y === -3, 'under the boards at z ' + n.z.toFixed(1)); s.commit(); p = n; S.follow(p.x, p.z); assert.equal(S.ground(p.x, p.z), -3); }
  assert.equal(S.under.length, 0, 'out the other side: forgotten'); assert.equal(S.ground(0, 0), 1.6);
  p = { x: -12, z: 0 };
  for (let k = 0; k < 240; k++) { const n = { x: p.x + 0.1, z: 0 }, s = S.step(p, n, { hero: true }); assert.ok(!s.below); s.commit(); p = n; }
  // a monster below and the hero on top at once
  let m = { x: 5, z: -4 }; for (let k = 0; k < 40; k++) { const n = { x: 5, z: m.z + 0.1 }, s = S.step(m, n, { hero: false }); s.commit(); m = n; }
  assert.equal(S.ground(5, 0), -3); assert.equal(S.ground(-5, 0), 1.6);
});

test('364 / 367: near things take the ground\'s own air, and only while the land is drawn', async () => {
  const THREE = await import('three'), { installNearAir, NEAR_AIR_GLSL } = await import('../../../realmkit/js/nearair.js'), { AIR_GLSL } = await import('../../../realmkit/js/groundmat.js');
  const T = { ShaderChunk: { ...THREE.ShaderChunk }, UniformsLib: { fog: {} }, ShaderLib: { lambert: { uniforms: { fogColor: {} } }, depth: { uniforms: {} } } };
  const air = installNearAir({ THREE: T }); assert.equal(installNearAir({ THREE: T }), air, 'once');
  assert.ok(T.ShaderLib.lambert.uniforms.naAirP && !T.ShaderLib.depth.uniforms.naAirP);
  for (const word of ['uFog', 'uHazeDensity', 'uHazeFall', 'applyAir', 'hazeDepth']) assert.ok(AIR_GLSL.includes(word) && !new RegExp(`\\b${word}\\b`).test(NEAR_AIR_GLSL), word + ' has a name of its own');
  const v = { x: 1, y: 2, z: 3 }, env = { uSunDir: v, uSunCol: { r: 1, g: 0.5, b: 0.2 }, uSkyCol: v, uGroundCol: v, uHazeCol: v, uHazeSun: v, uFog: { x: 40, y: 0.05, z: 0.002, w: 0 }, uHazeDensity: 0.00004, uHazeFall: 0.0007 };
  air.begin(env, { position: { x: 9, y: 8, z: 7 } });
  assert.ok(air.on); assert.deepEqual(air.uniforms.naUFog.value, { x: 40, y: 0.05, z: 0.002, w: 0 }); assert.equal(air.uniforms.naUSunCol.value.y, 0.5); assert.equal(air.uniforms.naUCamPos.value.z, 7);
  air.end(); assert.ok(!air.on);
  // three.js hands the very same value object to every material (it copies vectors, not plain objects)
  const copy = THREE.UniformsUtils.clone(air.uniforms); assert.equal(copy.naUFog.value, air.uniforms.naUFog.value);
});
