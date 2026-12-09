// House Kit — the roads and roofs round (owner 2026-11-30, on the Market tab: "No stray roads. There should be a
// connection made. Also there is potential clipping between houses, especially the corners of the roofs." And the
// add-on: road hierarchy, a city 8x the Market demo, decoration slots, fewer stalls, roads through every gate).
// Every page view (Street, Village, Market, Walls & castles town, City) for several seeds and cultures:
//   - no stray road end (js/roads.js roadIssues), every square joined by a paved way, junction pieces where lanes meet
//   - no two houses' real volumes meet (roof slabs, eaves, gable overhangs, bargeboards, chimneys, dormers, jetties,
//     signs, walls — js/envelope.js roofClashes), except along a declared party wall where neither house reaches past it
//   - no two house boxes overlap
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeLayout, houseBox, boxesOverlap } from '../js/layout.js';
import { roadIssues, connectRoads, lineClosest } from '../js/roads.js';
import { roofClashes } from '../js/envelope.js';
import { describeWalls } from '../js/castle.js';
import { planTown } from '../js/town.js';
import { townDecor } from '../js/decor.js';
import { views, cityView } from './views.mjs';

const S = JSON.parse(readFileSync(new URL('../data/styles.json', import.meta.url), 'utf8'));
const C = JSON.parse(readFileSync(new URL('../data/castle.json', import.meta.url), 'utf8'));
const CULTURES = Object.keys(S.cultures).filter(k => !k.startsWith('_'));

function checkPlace(name, L) {
  assert.deepEqual(roadIssues(L), [], `${name}: stray roads`);
  const clashes = roofClashes(L.houses, S);
  assert.deepEqual(clashes, [], `${name}: roofs meet ${JSON.stringify(clashes.slice(0, 4))}`);
  const boxes = L.houses.map(h => houseBox(h.house, S));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.ok(!boxesOverlap(boxes[i], boxes[j], 0.03), `${name}: ${boxes[i].id} overlaps ${boxes[j].id}`);
}

for (const view of ['street', 'village', 'market', 'walls']) {
  test(`${view}: every culture x 2 seeds — no stray road, no roofs meeting, no house over another`, () => {
    for (const culture of CULTURES) for (const seed of [1, 2]) {
      const V = views[view]({ seed, culture });
      checkPlace(`${view} ${culture} ${seed}`, describeLayout(V.desc, S, { groundAt: V.ground }));
    }
  });
}

test('city: sizes 1, 4 and 8 x the Market demo, sparse and dense — connected, no clipping, the hierarchy is there', () => {
  for (const [size, density, culture, seed] of [[1, 0.3, 'timber-village', 1], [4, 0.6, 'stone-town', 2], [8, 0.8, 'market-town', 3], [8, 0.4, 'vale-town', 4]]) {
    const V = cityView(planTown, S, { seed, culture, size, density }), L = describeLayout(V.desc, S, { groundAt: V.ground });
    checkPlace(`city ${size}x ${density}`, L);
    const tiers = new Set(L.roads.streets.map(s => s.tier));
    for (const t of ['main', 'market', 'street']) assert.ok(tiers.has(t), `city ${size}x: a ${t}`);
    if (size >= 4) assert.ok(tiers.has('lane'), `city ${size}x: back lanes`);
    if (size >= 4 && density > 0.45) assert.ok(tiers.has('alley'), `city ${size}x: alleys downtown`);
    // denser downtown: more storeys in the middle than at the edge
    const r = Math.max(...L.houses.map(h => Math.hypot(...h.house.at)));
    const mid = L.houses.filter(h => Math.hypot(...h.house.at) < r * 0.35), edge = L.houses.filter(h => Math.hypot(...h.house.at) > r * 0.7);
    const avg = list => list.reduce((s, h) => s + h.house.storeys, 0) / Math.max(1, list.length);
    if (mid.length > 3 && edge.length > 3) assert.ok(avg(mid) > avg(edge), `city ${size}x: downtown ${avg(mid).toFixed(2)} storeys, edge ${avg(edge).toFixed(2)}`);
    // stalls only on the market square and the market strip (a general street has none)
    const marketLines = L.roads.streets.filter(s => s.tier === 'market');
    for (const b of L.boxes.filter(b => b.kind === 'marketstall' || b.kind === 'stall')) {
      const onSquare = L.markets.some(m => Math.hypot(b.at[0] - m.at[0], b.at[1] - m.at[1]) < Math.hypot(...m.size) / 2 + 1);
      const onStrip = marketLines.some(s => lineClosest(s.pts, b.at).d < s.width / 2 + 0.5);
      assert.ok(onSquare || onStrip || b.kind === 'stall', `city ${size}x: a market stall at ${b.at} off the market`);
    }
    assert.ok(L.boxes.filter(b => b.kind === 'stall').length <= 2, `city ${size}x: ${L.boxes.filter(b => b.kind === 'stall').length} street stalls`);
    // decoration slots of every kind a town has room for, none on a road or in a house
    const slots = townDecor(L, S, { seed, bounds: L.roads.bounds });
    const kinds = new Set(slots.map(s => s.kind));
    for (const k of size >= 4 ? ['yard tree', 'street tree', 'planter'] : ['yard tree', 'planter']) assert.ok(kinds.has(k), `city ${size}x: ${k} slots`);
    if (size >= 4) assert.ok(kinds.has('copse') || kinds.has('green'), `city ${size}x: open ground`);
    for (const s of slots.filter(s => s.r)) for (const b of L.boxes) assert.ok(!(Math.abs(b.at[0] - s.at[0]) < 0.01 && Math.abs(b.at[1] - s.at[1]) < 0.01), 'slot on a collider');
  }
});

test('the rule itself: a dead end gets a turning circle, a stray end runs on to a street or the edge, a stub past a crossing is trimmed, a square gets a way in', () => {
  const desc = { seed: 1, culture: 'vale-town', bounds: [-60, -60, 60, 60], markets: [{ at: [0, 30], size: [20, 14], shops: ['back'] }],
    streets: [{ from: [-40, 0], to: [40, 0] }, { from: [10, -30], to: [10, -8] }, { from: [-20, -30], to: [-20, 6] }, { from: [30, -40], to: [30, -20], deadEnd: true }] };
  const net = connectRoads(desc, S);
  const j = (id, e) => net.joins.find(x => x.street === id && x.end === e);
  assert.equal(j('street2', 1).kind, 'junction', 'runs on to the main street');
  assert.equal(j('street3', 1).trimmed > 0, true, 'a 6 m stub past the street is trimmed to a T');
  assert.equal(j('street4', 1).kind, 'deadEnd');
  assert.ok(net.streets.some(s => s.square === 'market1'), 'the square gets a paved way to the street');
  const L = describeLayout(desc, S, {});
  assert.deepEqual(roadIssues(L), []);
  assert.ok(L.world.some(p => p.tag === 'turning circle'), 'a turning circle is drawn');
  assert.ok(L.world.some(p => p.tag === 'junction'), 'junction pieces are drawn');
  // a junction piece fills the T: no lane slab lies over another (the joining lane stops at the through lane's edge)
  const lanes = L.world.filter(p => p.tag === 'lane' || p.tag === 'connector');
  const boxOf = p => { const [a, b] = p.ab, L2 = Math.hypot(b[0] - a[0], b[1] - a[1]); return { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w: p.h - 0.1, d: L2 - 0.1, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }; };
  for (let a = 0; a < lanes.length; a++) for (let b = a + 1; b < lanes.length; b++) {
    const A = boxOf(lanes[a]), B = boxOf(lanes[b]);
    if (Math.abs(Math.atan2(Math.sin(A.yaw - B.yaw), Math.cos(A.yaw - B.yaw))) < 0.05 || Math.abs(Math.abs(Math.atan2(Math.sin(A.yaw - B.yaw), Math.cos(A.yaw - B.yaw))) - Math.PI) < 0.05) continue;   // (one line run on: end to end)
    assert.ok(!boxesOverlap(A, B, 0.05), `two lane slabs overlap at ${A.at} / ${B.at}`);
  }
});

test('walls: castle.json outline.roadClear moves the wall off the lanes (read by describeWalls)', () => {
  const V = views.walls({ seed: 3, culture: 'stone-town', size: 'village' }); V.desc.walls = [{ style: 'town', keep: false }];
  const L = describeLayout(V.desc, S, { groundAt: V.ground });
  const a = describeWalls(V.desc, L, S, { groundAt: V.ground })[0].rings[0].line;
  const C2 = structuredClone(C); C2.outline.roadClear = C.outline.roadClear * 1.37 + 3;
  const b = describeWalls(V.desc, L, S, { groundAt: V.ground, castle: C2 })[0].rings[0].line;
  assert.notDeepEqual(a, b);
});

test('walls: every gate has its road through the passage, the keep a track from its door through the bailey gate to a street; walls keep clear of houses and lanes', () => {
  for (const style of ['town', 'palisade', 'castle', 'ruin']) for (const size of ['hamlet', 'village', 'town']) {
    const V = views.walls({ seed: 3, culture: 'stone-town', size }); V.desc.walls = [{ style, keep: {} }];
    const L = describeLayout(V.desc, S, { groundAt: V.ground }), W = describeWalls(V.desc, L, S, { groundAt: V.ground })[0];
    const town = W.gates.filter(g => g.ring === 'town');
    assert.ok(town.length >= 2, `${style} ${size}: ${town.length} town gates`);
    for (const g of town) {
      const st = L.roads.streets.find(s => lineClosest(s.pts, g.centre).d < 0.6);
      assert.ok(st, `${style} ${size}: no road through the gate at ${g.centre}`);
      const ends = [st.pts[0], st.pts[st.pts.length - 1]];
      assert.ok(ends.every(e => Math.hypot(e[0] - g.centre[0], e[1] - g.centre[1]) > 4), `${style} ${size}: the road stops in the gate at ${g.centre}`);
    }
    const ap = W.keep?.approach;
    assert.ok(ap && ap.clear, `${style} ${size}: the keep's track`);
    const bg = W.gates.find(g => g.ring === 'bailey');
    assert.ok(ap.pts.some(p => Math.hypot(p[0] - bg.centre[0], p[1] - bg.centre[1]) < 0.1), `${style} ${size}: the track runs through the bailey gate`);
    assert.ok(Math.hypot(ap.pts[0][0] - W.keep.door.at[0], ap.pts[0][1] - W.keep.door.at[1]) < 0.1, `${style} ${size}: the track starts at the keep's door`);
    const last = ap.pts[ap.pts.length - 1];
    assert.ok(L.roads.streets.some(s => lineClosest(s.pts, last).d <= s.width / 2 + 0.1), `${style} ${size}: the track ends on a street`);
    // the town wall's line keeps a lane's width from every house, and outline.roadClear from a lane edge (but at a gate)
    const ring = W.rings.find(r => r.kind === 'town').line, half = 0;
    const near = (p, d) => ring.some((a, i) => { const b = ring[(i + 1) % ring.length]; return lineClosest([a, b], p).d < d; });
    for (const h of L.houses) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = Math.cos(h.house.facing), s = Math.sin(h.house.facing), lx = sx * h.house.w / 2, lz = sz * h.house.d / 2;
      const p = [h.house.at[0] + lx * c + lz * s, h.house.at[1] - lx * s + lz * c];
      assert.ok(!near(p, S.roads.tiers.lane.width + half), `${style} ${size}: house ${h.house.id} within a lane of the wall`);
    }
    for (const st of L.roads.streets.filter(s => s.houses !== false && !s.runOn)) for (let k = 0; k < st.pts.length - 1; k++) {
      const a = st.pts[k], b = st.pts[k + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
      for (let i = 0; i <= n; i++) {
        const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n];
        if (town.some(g => Math.hypot(p[0] - g.centre[0], p[1] - g.centre[1]) < 14)) continue;
        assert.ok(!near(p, st.width / 2 + C.outline.roadClear - 0.6), `${style} ${size}: ${st.id} runs along the wall at ${p}`);
      }
    }
  }
});

test('a street that stops short of a bridge runs onto the deck (Deepmark #285): its end sits on the bridge end, along the deck', () => {
  // the high street stopped 1.5 m short of the stone bridge, a strip of grass between road and deck
  const desc = { seed: 3, culture: 'vale-town', streets: [{ from: [-40, 0], to: [12, 0], width: 6 }, { from: [46, 0], to: [70, 0] }],
    bridges: [{ a: [13.5, 0], b: [30.5, 0], kind: 'stone', width: 5.5 }, { a: [44.4, 0.3], b: [32, 0.3], kind: 'wood' }] };
  const net = connectRoads(desc, S);
  const j = (id, e) => net.joins.find(x => x.street === id && x.end === e);
  assert.equal(j('street1', 1).kind, 'bridge');
  assert.equal(j('street1', 1).snapped, 1.5, 'the 1.5 m gap closed');
  assert.deepEqual(net.streets.find(s => s.id === 'street1').pts.at(-1), [13.5, 0]);
  assert.deepEqual(net.streets.find(s => s.id === 'street2').pts[0], [44.4, 0.3], 'the other end too (b end of the second bridge)');
  // a street that only passes the bridge end sideways is not bent onto it
  const side = connectRoads({ seed: 3, streets: [{ from: [12.5, -30], to: [12.5, 0.4] }], bridges: [{ a: [13.5, 0], b: [30.5, 0], kind: 'stone' }] }, S);
  assert.deepEqual(side.streets[0].pts.at(-1), [12.5, 0.4], 'a side-on end is left alone');
  // an end already on the bridge end is untouched (no `snapped`)
  const on = connectRoads({ seed: 3, streets: [{ from: [-40, 0], to: [13.5, 0] }], bridges: [{ a: [13.5, 0], b: [30.5, 0], kind: 'stone' }] }, S);
  assert.equal(on.joins.find(x => x.street === 'street1' && x.end === 1).snapped, undefined);
});

test('a drive laid up to a bridge end is its road: no lane is laid over it, and a road on never turns back across its own deck (Deepmark #285)', () => {
  const bridges = [{ a: [96, 0], b: [112, 0], kind: 'wood', width: 4.6 }];
  const net = connectRoads({ seed: 1, bounds: [-16, -60, 216, 60], drives: [{ pts: [[0, 0], [93, 0], [96, 0]], width: 5 }, { pts: [[112, 0], [115, 0], [200, 4]], width: 5 }], bridges }, S);
  assert.equal(net.streets.length, 0, `no lane over the drives: ${JSON.stringify(net.streets.map(s => s.pts))}`);
  assert.deepEqual(roadIssues(net), [], 'the drives count as the bridge\'s roads');
  // only the west end has a road: the east end's road on runs east to the edge, never back over the deck to the west lane
  const half = connectRoads({ seed: 1, bounds: [-16, -60, 216, 60], streets: [{ from: [0, 0], to: [96, 0] }], bridges }, S);
  for (const s of half.streets.filter(x => x.connector)) assert.ok(s.pts.every(p => p[0] >= 112 - 1e-6), `a road on back across the deck: ${JSON.stringify(s.pts)}`);
});
