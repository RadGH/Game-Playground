// Planet Kit — towns (js/towns.js): every band (near House Kit town, mid stand-ins, night lights) comes from one plan
// per pass town, and that plan is repeatable, inside the town, clear of the pass's roads and rivers, and on the ground
// the page draws.   node --test planetkit/tests/towns.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makePlanetPass } from '../js/planetpass.js';
import { makeFrame } from '../js/frame.js';
import { planTown, townLights, townImpostors, townSegments, miniFeatures, lightsPerHouse, sunHour, nightAmount, lightsSchedule, planCastles, planCastle, CASTLE_RADIUS, FOLK, FOLK_RATE, FOLK_STRIDE, folkLook, folkRoster, siteColliders, planSeed, HK_STYLES, HK_PRESETS } from '../js/towns.js';
import { launchSite } from '../js/spot.js';
import { planSettlement } from '../../housekit/js/settlement.js';
import { createTown, townFromSettlement, makeRoster, createTownLife } from '../../shared/schedule.js';
import DATA from '../../shared/schedule-data.js';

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

// ---------------------------------------------------------------- castles (M3.5)
const home = launchSite(gen, pass);
pass.pads = [home.dir];                                   // as the page does
const castles = planCastles(gen, pass);

test('castles: the home town and market towns get one, the same every time', () => {
  assert.ok(castles.some(c => c.town === home.town.id), 'the home town has a castle');
  assert.ok(castles.length >= 4, `only ${castles.length} castles`);
  assert.deepEqual(planCastles(gen, pass), castles);
  for (const c of castles) assert.ok(pass.towns[c.town].preset === 'market-town' || c.town === home.town.id);
});

test('castles stand on land, off rivers and roads, clear of every town, 0.6-2 km from theirs', () => {
  for (const c of castles) {
    const F = makeFrame(gen, c.dir, { spacing: 0.5 }), t = pass.towns[c.town];
    const dist = Math.acos(Math.min(1, c.dir.reduce((s, v, i) => s + v * t.dir[i], 0))) * gen.R;
    assert.ok(dist > 600 && dist < 2100, `castle ${c.id} ${dist.toFixed(0)} m from its town`);
    for (let k = 0; k <= 16; k++) {
      const a = k / 16 * Math.PI * 2, r = k === 16 ? 0 : CASTLE_RADIUS, x = Math.sin(a) * r, z = Math.cos(a) * r, d = F.dirAt(x, z);
      assert.ok(gen.heightAt(d, 4) > 1, `castle ${c.id} in the sea`);
      const rv = pass.riverNear(d), rd = pass.roadNear(d), tw = pass.townNear(d);
      assert.ok(!rv || rv.d > rv.width / 2 + 30, `castle ${c.id} in a river`);
      assert.ok(!rd || rd.d > rd.width / 2 + 5, `castle ${c.id} on a road`);
      assert.ok(!tw || tw.d > tw.town.radius * 1.15 + 10, `castle ${c.id} in town ${tw?.town.id}`);
    }
  }
});

test('a castle plan: walls, towers, keep and bailey from the House Kit, keep lit at night, on the drawn ground', () => {
  const c = castles[0], F = makeFrame(gen, c.dir, { spacing: 0.5 });
  const { plan, P } = planCastle(c, { groundAt: F.groundAt });
  assert.deepEqual(planCastle(c, { groundAt: F.groundAt }).plan, plan);
  assert.ok(plan.blocks.length >= 8 && plan.rounds.length >= 4 && plan.keep && plan.houses.length >= 2);
  const I = townImpostors(plan);
  assert.equal(I.walls.length, plan.houses.length); assert.equal(I.blocks.length, plan.blocks.length); assert.equal(I.rounds.length, plan.rounds.length); assert.equal(I.cones.length, plan.cones.length);
  // the blocks are the castle's own colliders (drawn == measured)
  for (const b of plan.blocks) assert.ok(P.layout.boxes.some(x => x.at[0] === b.at[0] && x.at[1] === b.at[1] && x.w === b.w && x.y1 === b.y1));
  // everything inside the castle's radius
  for (const b of [...plan.blocks, ...plan.rounds]) assert.ok(Math.hypot(...b.at) < CASTLE_RADIUS, 'castle piece outside its radius');
  const L = townLights(plan), keep = [...L.house].filter(h => h === -1).length;
  assert.ok(keep >= 4, 'keep lights');
  for (let i = 0; i < L.house.length; i++) if (L.house[i] === -1) {
    const d = Math.hypot(L.pos[i * 3] - plan.keep.at[0], L.pos[i * 3 + 2] - plan.keep.at[1]);
    assert.ok(Math.abs(d - plan.keep.r - 0.25) < 0.01 && L.pos[i * 3 + 1] <= plan.keep.top, 'keep light off the keep');
  }
  // the worker's ground (the features round its town) is the page's ground at the castle
  const own = makePlanetGen(BODIES.planet), { rivers } = townSegments(gen, c, F);
  own.setFeatures(miniFeatures(gen.R, pass.towns[c.town], rivers));
  const G = makeFrame(own, c.dir, { spacing: 0.5 });
  for (let i = 0; i < 20; i++) { const x = ((i * 37) % 110) - 55, z = ((i * 53) % 110) - 55; assert.equal(G.groundAt(x, z), F.groundAt(x, z)); }
});

// ---------------------------------------------------------------- townsfolk (M3.5)
test('townsfolk: the nearest town day from the Schedule Kit, cheap enough for a worker tick', () => {
  const t = pass.towns.find(x => x.preset === 'market-town');
  const P = planSettlement(t.preset, HK_STYLES, HK_PRESETS, { seed: planSeed(t) });
  const town = createTown(townFromSettlement(P));
  for (const q of ['low', 'medium']) {
    const roster = folkRoster(makeRoster(town, DATA, { seed: planSeed(t), count: FOLK[q].count }), FOLK[q].count, DATA);
    assert.equal(roster.length, FOLK[q].count, `${q}: ${roster.length} people`);
    const life = createTownLife({ town, data: DATA, roster, rate: FOLK_RATE });
    const looks = roster.map(folkLook);
    assert.deepEqual(roster.map(folkLook), looks);                         // same person, same clothes
    let minute = 10 * 60, ms = 0;
    for (let f = 0; f < 240; f++) { minute += FOLK_RATE / 60; const t0 = performance.now(); life.update(1 / 60, { day: 2, minute, focus: [0, 0] }); if (f > 20) ms += performance.now() - t0; }
    ms /= 219;
    assert.ok(ms < 1, `${q}: ${ms.toFixed(3)} ms a tick`);
    const out = life.people.filter(p => !p.inside);
    assert.ok(out.length > 0, 'somebody is out at 10:00');
    for (const p of out) assert.ok(Math.hypot(p.x, p.z) < t.radius * 1.3, 'a person far outside the town');
    console.log(`  ${q}: ${roster.length} people, ${out.length} out at 10:00, ${ms.toFixed(3)} ms a tick (in the folk worker), stride ${FOLK_STRIDE}`);
  }
});

// ---------------------------------------------------------------- colliders for the player on foot (M4)
test('colliders are the House Kit own footprints, on the drawn spots, the same every time', () => {
  const t = pass.towns.find(x => x.preset === 'market-town'), F = makeFrame(gen, t.dir, { spacing: 0.5 });
  const flat = planOf(t);
  const { plan, P } = planTown(t, { groundAt: F.groundAt, fit: { yaw: flat.yaw, off: flat.off, dropped: flat.dropped } });
  const drop = new Set(plan.dropped);
  const boxes = P.layout.boxes.filter(b => !(drop.has(b.id) && /^house/.test(b.kind || '')));
  const all = siteColliders(plan, boxes, F, F.toWorld(0, 0, 0), 400);
  assert.equal(all.length, boxes.length);
  assert.deepEqual(siteColliders(plan, boxes, F, F.toWorld(0, 0, 0), 400), all);
  // every house drawn has a box collider exactly on its footprint (centre, size, turn) and from its base to its roof
  for (const H of plan.houses) {
    const c = all.find(k => k.kind === 'box' && /^house/.test(k.source) && (() => { const L = F.toLocal(k.frame.O); return Math.hypot(L[0] - H.at[0], L[2] - H.at[1]) < 0.01; })());
    assert.ok(c, `house ${H.id} has no collider`);
    assert.ok(Math.abs(c.half[0] - H.w / 2) < 1e-6 && Math.abs(c.half[2] - H.d / 2) < 1e-6, `house ${H.id} collider size`);
    const e = F.toLocal([F.O[0] + c.frame.E[0], F.O[1] + c.frame.E[1], F.O[2] + c.frame.E[2]]);
    // the same footprint: its local x along the house's (a half turn is the same box), to the kit's rounding of the turn
    assert.ok(Math.abs(Math.abs(e[0] * Math.cos(H.facing) - e[2] * Math.sin(H.facing)) - 1) < 2e-3, `house ${H.id} collider turn`);
    const L = F.toLocal(c.frame.O);
    assert.ok(L[1] - c.half[1] <= H.baseY + 1e-6 && L[1] + c.half[1] >= H.wallTop, `house ${H.id} collider height`);
  }
  // only what is near: everything returned reaches within the radius
  const pt = F.toWorld(20, 0, -10), few = siteColliders(plan, boxes, F, pt, 12);
  assert.ok(few.length > 0 && few.length < all.length);
  for (const k of few) { const L = F.toLocal(k.kind === 'box' ? k.frame.O : k.centre), reach = k.kind === 'box' ? Math.hypot(k.half[0], k.half[2]) : k.r; assert.ok(Math.hypot(L[0] - 20, L[2] + 10) - reach <= 12 + 1e-6); }
});

test('castle colliders: walls and gates as boxes, the round keep as a circle', () => {
  const c = castles[0], F = makeFrame(gen, c.dir, { spacing: 0.5 });
  const { plan, P } = planCastle(c, { groundAt: F.groundAt });
  const all = siteColliders(plan, P.layout.boxes, F, F.toWorld(0, 0, 0), 200);
  assert.equal(all.length, P.layout.boxes.length);
  assert.ok(all.filter(k => k.source === 'wall').length >= 6);
  assert.equal(all.filter(k => k.kind === 'circle').length, P.layout.boxes.filter(b => b.r).length);
  const keep = all.find(k => k.source === 'keep');
  assert.ok(keep && (keep.kind === 'circle' ? keep.r > 3 : keep.half[0] > 3));
});
