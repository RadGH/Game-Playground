// Planet Kit — towns (js/towns.js): every band (near House Kit town, mid stand-ins, night lights) comes from one plan
// per pass town, and that plan is repeatable, inside the town, clear of the pass's roads and rivers, and on the ground
// the page draws.   node --test planetkit/tests/towns.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makePlanetPass } from '../js/planetpass.js';
import { makeFrame } from '../js/frame.js';
import { planTown, townLights, townImpostors, townSegments, miniFeatures, lightsPerHouse, sunHour, nightAmount, lightsSchedule } from '../js/towns.js';

const gen = makePlanetGen(BODIES.planet);
gen.setFeatures(makePlanetPass(gen));
const pass = gen.features;
// one of each preset, plus every market town (the crowded ones: their streets have to take the pass's roads)
const pick = [...new Map(pass.towns.map(t => [t.preset, t])).values(), ...pass.towns.filter(t => t.preset === 'market-town')];
const towns = [...new Set(pick)];
const plans = new Map();
const frameOf = t => makeFrame(gen, t.dir, { spacing: 0.5 });
function planOf(t) {
  if (!plans.has(t.id)) { const F = frameOf(t); plans.set(t.id, planTown(t, { segs: townSegments(gen, t, F, { reach: 0 }).segs }).plan); }
  return plans.get(t.id);
}
const corners = H => { const c = Math.cos(H.facing), s = Math.sin(H.facing); return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]].map(([a, b]) => { const lx = a * H.w / 2, lz = b * H.d / 2; return [H.at[0] + lx * c + lz * s, H.at[1] - lx * s + lz * c]; }); };

test('a plan is the same every time (per town)', () => {
  for (const t of towns.slice(0, 5)) {
    const F = frameOf(t), segs = townSegments(gen, t, F, { reach: 0 }).segs;
    assert.deepEqual(planTown(t, { segs }).plan, planTown(t, { segs }).plan, `town ${t.id}`);
  }
});

test('every house stands inside the town (radius × 1.15)', () => {
  for (const t of towns) for (const H of planOf(t).houses) for (const [x, z] of corners(H)) assert.ok(Math.hypot(x, z) <= t.radius * 1.15 + 1e-6, `town ${t.id} house ${H.id} at ${Math.hypot(x, z).toFixed(1)} m`);
});

test('no house on a pass river or road (checked with the pass itself)', () => {
  let dropped = 0;
  for (const t of towns) {
    const P = planOf(t), F = frameOf(t);
    dropped += P.dropped.length;
    for (const H of P.houses) for (const [x, z] of corners(H)) {
      const d = F.dirAt(x, z), rv = pass.riverNear(d), rd = pass.roadNear(d);
      assert.ok(!rv || rv.d > rv.width / 2, `town ${t.id} house ${H.id} in river`);
      assert.ok(!rd || rd.d > rd.width / 2, `town ${t.id} house ${H.id} on road ${rd?.road} (${rd?.d.toFixed(1)} m)`);
    }
  }
  console.log(`  ${towns.length} towns checked, ${dropped} houses left out (no turn cleared them)`);
});

test('the worker\'s ground is the page\'s ground (one town\'s features give the same heights)', () => {
  const R = gen.R, own = makePlanetGen(BODIES.planet);
  for (const t of towns.slice(0, 4)) {
    const F = frameOf(t), { rivers } = townSegments(gen, t, F);
    own.setFeatures(miniFeatures(R, t, rivers));
    const G = makeFrame(own, t.dir, { spacing: 0.5 });
    for (let i = 0; i < 40; i++) {
      const x = ((i * 37) % 260) - 130, z = ((i * 91) % 260) - 130;
      assert.equal(G.groundAt(x, z), F.groundAt(x, z), `town ${t.id} at ${x},${z}`);
    }
  }
});

test('flat and grounded plans put every house in the same spot (only heights differ)', () => {
  for (const t of towns.slice(0, 3)) {
    const flat = planOf(t), F = frameOf(t);
    const g = planTown(t, { groundAt: F.groundAt, fit: { yaw: flat.yaw, off: flat.off, dropped: flat.dropped } }).plan;
    assert.deepEqual(g.houses.map(h => [h.id, h.at, h.facing, h.w, h.d]), flat.houses.map(h => [h.id, h.at, h.facing, h.w, h.d]));
    // floors sit on the drawn ground: never under it at the house's middle, never far above its lowest corner
    for (const H of g.houses) {
      const ys = corners(H).slice(0, 4).map(([x, z]) => F.groundAt(x, z));
      assert.ok(H.floorY >= Math.max(...ys) - 0.05 && H.floorY <= Math.max(...ys) + 0.5, `town ${t.id} house ${H.id} floor ${H.floorY} vs ground ${Math.max(...ys).toFixed(2)}`);
      assert.ok(H.baseY <= Math.min(...ys) + 0.01, `town ${t.id} house ${H.id} base above the ground`);
    }
  }
});

test('night lights are at the houses (drawn == measured)', () => {
  for (const t of towns) {
    const P = planOf(t), L = townLights(P);
    assert.equal(L.house.length, P.houses.reduce((n, H) => n + lightsPerHouse(H), 0));
    for (let i = 0; i < L.house.length; i++) {
      const H = P.houses[L.house[i]], c = Math.cos(H.facing), s = Math.sin(H.facing);
      const dx = L.pos[i * 3] - H.at[0], dz = L.pos[i * 3 + 2] - H.at[1];
      const lx = dx * c - dz * s, lz = dx * s + dz * c;                  // into the house's own frame
      assert.ok(Math.abs(lx) <= H.w / 2 + 0.2 && Math.abs(lz) <= H.d / 2 + 0.2, `light ${i} off its house`);
      assert.ok(Math.abs(lx) >= H.w / 2 - 0.01 || Math.abs(lz) >= H.d / 2 - 0.01, `light ${i} inside its house, not on a wall`);
      assert.ok(L.pos[i * 3 + 1] > H.floorY && L.pos[i * 3 + 1] < H.wallTop, `light ${i} not between floor and eaves`);
    }
    // each house's schedule is the House Kit's window schedule for its lights seed
    const sched = lightsSchedule(P.houses[0].lights);
    assert.equal(L.sched[0], Math.fround(sched.on));
  }
});

test('stand-in boxes are the plan\'s footprints; roofs cover them', () => {
  for (const t of towns) {
    const P = planOf(t), I = townImpostors(P);
    assert.equal(I.walls.length, P.houses.length);
    P.houses.forEach((H, i) => {
      const b = I.walls[i], r = I.roofs[i];
      assert.deepEqual([b.at, b.yaw, b.w, b.d, b.y0, b.y1], [H.at, H.facing, H.w, H.d, H.baseY, H.wallTop]);
      const along = H.alongX ? H.w : H.d, across = H.alongX ? H.d : H.w;
      assert.ok(r.len >= along && r.span >= across, `house ${H.id} roof smaller than its walls`);
      assert.ok(r.y0 <= H.wallTop && r.y0 + r.rise > H.wallTop && r.rise < 14, `house ${H.id} roof height ${r.rise}`);
    });
  }
});

test('sun time and night at a spot', () => {
  const up = [1, 0, 0];
  assert.ok(Math.abs(sunHour(up, [1, 0, 0]) - 12) < 1e-9);
  assert.ok(Math.abs(sunHour(up, [-1, 0, 0]) % 24) < 1e-9);
  assert.equal(nightAmount(up, [1, 0, 0]), 0);
  assert.equal(nightAmount(up, [-1, 0, 0]), 1);
  // page.js sunAt: sun = m cos H − east sin H, H = (h − 12) / 24 · 2π
  const h = 18, H = (h - 12) / 24 * 2 * Math.PI, m = [0, 0, 1], e = [1, 0, 0];   // east = Y × m
  const sun = [m[0] * Math.cos(H) - e[0] * Math.sin(H), 0, m[2] * Math.cos(H) - e[2] * Math.sin(H)];
  assert.ok(Math.abs(sunHour([0, 0, 1], sun) - 18) < 1e-9);
});
