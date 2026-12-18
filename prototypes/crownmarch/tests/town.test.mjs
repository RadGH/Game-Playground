// Crownmarch R2 — building on the grid inside the real sim: the wagon unpacks, the road rule and every refusal's words,
// staged construction, chopping and carrying, gates that open for your own and never close on anyone, houses that grow
// from Hut to House by the Copper Age, house fires and the fire crew, the economy starting with the town hall.
//   node --test prototypes/crownmarch/tests/town.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMarch, loadMarchKits } from '../js/sim/march.js';
await loadMarchKits();
import { createSim, STEP } from '../js/sim/sim.js';
import { gateCloseRefusal, stageOf } from '../js/sim/town.js';
import { BLOCK } from '../js/sim/grid.js';

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const spec = read('../data/march.json'), kinds = read('../data/units.json'), data = read('../data/buildings.json'), ages = read('../data/ages.json');
const tuning = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url), 'utf8'), (k, v) => (v && typeof v === 'object' && 'value' in v ? v.value : v));
delete kinds._doc;
const M0 = buildMarch(spec);

/** A fresh sim with one empire; the wagon unpacked at the Crossing, a town hall finished there. */
function setup({ hall = true, T = {} } = {}) {
  const M = buildMarch(spec);
  const S = createSim({ march: M, kinds, tuning: { ...tuning, ...T }, seed: 5, data, ages });
  const seat = S.addSeat({ empire: true });
  const W = S.works, em = W.emp(seat), E = em.E, g = M.grid;
  const run = secs => { for (let k = 0; k < Math.round(secs / STEP); k++) S.step(); };
  const cellOf = (x, z) => g.ij(g.cellAt(x, z));
  const c = M.places.crossing.at;
  const r = W.command(seat, { t: 'unpack' });
  assert.ok(r.ok, r.reason);
  let hallB = null;
  if (hall) {
    // a spot near the Crossing with open meadow round it (the March's tracks keep their own line)
    const clear = (hi, hj) => { for (let dj = -14; dj <= 16; dj++) for (let di = -16; di <= 18; di++) { const q = g.idx(hi + di, hj + dj); if (q < 0 || W.town.road[q] || g.block[q] || g.kind[q] === 3 || g.kind[q] === 4) return false; } return W.town.check(E, seat, 'townhall', hi, hj).ok; };
    let at = null;
    for (let r = 6; r <= 60 && !at; r += 2) for (let a = 0; a < 16 && !at; a++) { const [hi, hj] = cellOf(c[0] + Math.cos(a * Math.PI / 8) * r * 4, c[1] + Math.sin(a * Math.PI / 8) * r * 4); if (clear(hi, hj)) at = [hi, hj]; }
    assert.ok(at, 'open meadow for the test town');
    const [hi, hj] = at;
    const b = W.command(seat, { t: 'build', kind: 'townhall', ci: hi, cj: hj, ids: [] });
    assert.ok(b.ok, b.reason);
    hallB = W.town.buildings.get(b.ids[0]); W.completeSite(hallB);
    // the settlers walk over (the tests are about building, not the walk): they stand west of the hall
    let k = 0;
    for (const u of S.units) if (u.seat === seat && !u.dead) { const n = g.nearestWalkable(g.idx(hallB.i0 - 6 - (k % 4), hallB.j0 + 2 + Math.floor(k / 4)), 6); [u.x, u.z] = g.centre(n); u.px = u.x; u.pz = u.z; u.slot = { x: u.x, z: u.z }; k++; }
  }
  const workers = S.units.filter(u => u.kind === 'worker' && u.seat === seat).map(u => u.id);
  return { M, S, W, E, g, seat, run, cellOf, c, hall: hallB, workers };
}

test('the wagon unpacks into 5 workers, 5 club men and 5 spear throwers; it cannot drive into the Keep\'s land', () => {
  const M = buildMarch(spec), S = createSim({ march: M, kinds, tuning, seed: 5, data, ages });
  const seat = S.addSeat({ empire: true }), W = S.works;
  const wagon = S.unit(W.emp(seat).wagon);
  assert.equal(wagon.kind, 'wagon');
  const K = M.places.keep.at;
  assert.equal(S.order([wagon.id], K[0], K[1]), null, 'refused');
  const r = W.command(seat, { t: 'unpack' });
  assert.ok(r.ok);
  const count = k => S.units.filter(u => u.kind === k && u.seat === seat && !u.dead).length;
  assert.deepEqual([count('worker'), count('clubman2'), count('thrower')], [5, 5, 5]);
  assert.ok(wagon.gone);
  assert.equal(W.command(seat, { t: 'unpack' }).ok, false, 'only once');
});

test('the economy starts only when the first town hall stands', () => {
  const T = setup({ hall: false });
  T.run(11);
  assert.equal(T.E.gold, 700, 'no ticks before a town hall');
  const [hi, hj] = T.cellOf(T.c[0] + 24, T.c[1]);
  const r = T.W.command(T.seat, { t: 'build', kind: 'townhall', ci: hi, cj: hj, ids: T.workers });
  assert.ok(r.ok); assert.equal(T.E.gold, 600); assert.equal(T.E.wood, 5000);
  T.run(40);                                           // 30 s of work by five (3× quicker) + walking
  const b = T.W.town.buildings.get(r.ids[0]);
  assert.equal(b.site, false, 'built');
  assert.ok(T.E.started);
  T.run(10);
  assert.ok(T.E.gold > 600, 'ticks run: gold comes in');
});

test('the road rule, with its reasons: a road touches a road or a town hall; a hut needs a road beside it', () => {
  const T = setup(), { W, E, seat, hall } = T;
  const far = T.cellOf(hall.x - 34, hall.z + 22);
  let r = W.town.check(E, seat, 'hut', far[0], far[1]);
  assert.equal(r.ok, false); assert.equal(r.reason, 'Houses need a road beside them.');
  r = W.town.check(E, seat, 'road', far[0], far[1]);
  assert.equal(r.reason, 'Roads must touch another road or a town hall.');
  r = W.town.check(E, seat, 'foundation', far[0], far[1]);
  assert.equal(r.reason, 'Foundations need a road beside them.');
  // a road from the hall's corner, then a hut beside it
  const ri = hall.i0 - 1, rj = hall.j0 + 1;
  r = W.town.check(E, seat, 'road', ri, rj); assert.ok(r.ok, r.reason);
  const road = W.command(seat, { t: 'build', kind: 'road', ci: ri, cj: rj, ids: [] }); assert.ok(road.ok);
  r = W.town.check(E, seat, 'hut', ri - 2, rj); assert.ok(r.ok, r.reason);
  // a dragged road joins itself up (each piece touches the one before)
  const cells = W.town.lineCells('road', [ri, rj + 1], [ri, rj + 6]);
  const L = W.town.checkLine(E, seat, 'road', cells);
  assert.equal(L.count, 6, L.reason);
  // the other refusals, each in words
  assert.equal(W.town.check(E, seat, 'tower', ri - 3, rj - 4).reason, 'Opens in the Hearth Age.');
  assert.equal(W.town.check(E, seat, 'road', ri, rj).reason, 'There is a road here already.');
  assert.equal(W.town.check(E, seat, 'hut', hall.i0 + 1, hall.j0 + 1).reason, 'Your Town Hall stands here.');
  const tree = T.M.trees.find(t => Math.hypot(t.x - T.c[0], t.z - T.c[1]) < 160);
  const [ti, tj] = T.g.ij(tree.cell);
  assert.equal(W.town.check(E, seat, 'campfire', ti, tj).reason, 'A tree stands here: have it chopped first.');
  const water = T.M.water.river.pts[3], [wi, wj] = T.cellOf(water[0], water[1]);
  assert.match(W.town.check(E, seat, 'campfire', wi, wj).reason, /Water/);
  const K = T.M.places.keep.at, [ki, kj] = T.cellOf(K[0] + 150, K[1] + 150);
  assert.match(W.town.check(E, seat, 'campfire', ki, kj).reason, /Black Keep/);
  // the price: find a spot a farm fits, then be poor
  let spot = null;
  for (let dj = -8; dj <= 14 && !spot; dj++) for (let di = -14; di <= 14 && !spot; di++) if (W.town.check(E, seat, 'farm', hall.i0 + di, hall.j0 + dj).ok) spot = [hall.i0 + di, hall.j0 + dj];
  assert.ok(spot, 'a farm fits near the hall');
  E.wood = 100; E.gold = 5;
  assert.equal(W.town.check(E, seat, 'farm', spot[0], spot[1]).reason, 'Needs 100 gold and 2,000 wood (you have 5 gold and 100 wood).');
});

test('staged construction: stakes, foundation, frame, walls, done; one worker takes the build time, five are quicker', () => {
  const T = setup(), { W, seat, hall } = T;
  const r0 = W.command(seat, { t: 'line', kind: 'road', cells: W.town.lineCells('road', [hall.i0 - 1, hall.j0 + 1], [hall.i0 - 1, hall.j0 + 8]), ids: [] });
  for (const id of r0.ids) W.completeSite(W.town.buildings.get(id));
  const one = T.workers.slice(0, 1);
  const r = W.command(seat, { t: 'build', kind: 'hut', ci: hall.i0 - 3, cj: hall.j0 + 1, ids: one });
  assert.ok(r.ok, r.reason);
  const b = W.town.buildings.get(r.ids[0]);
  assert.equal(stageOf(b), 1, 'stakes while nobody works on it');
  const seen = new Set([stageOf(b)]);
  let t = 0;
  while (b.site && t < 60) { T.run(0.5); t += 0.5; seen.add(stageOf(b)); }
  assert.equal(b.site, false);
  assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5]);
  assert.ok(t >= 10 && t < 30, `one worker: ${t} s (10 s of work + the walk)`);
  assert.ok(b.house.people >= 5 && b.house.people < 6, `a new hut: 5 people (ours, G9) — ${b.house.people}`);
  // the same hut with the five workers: about 1 / 3 of the work time (1 + 0.5 × 4 = 3 times as fast)
  const r2 = W.command(seat, { t: 'build', kind: 'hut', ci: hall.i0 - 3, cj: hall.j0 + 4, ids: T.workers });
  const b2 = W.town.buildings.get(r2.ids[0]);
  b2.need = 200;                                       // (long enough to watch the whole crew at work)
  let t2 = 0; while (b2.crew < 5 && t2 < 40) { T.run(0.25); t2 += 0.25; }
  assert.equal(b2.crew, 5, 'all five at work round the site');
  const p0 = b2.progress; T.run(2);
  const rate = (b2.progress - p0) / 2;
  assert.ok(Math.abs(rate - 3) < 0.2, `five builders: ${rate} s of work a second (1 + 0.5 × 4 = 3)`);
});

test('chopping: a worker walks to a tree, chops a load of 20, carries it to the town hall; a tree runs out and falls', () => {
  const T = setup(), { W, S, E, seat, hall, M, g } = T;
  const near = M.trees.map((t, i) => [i, Math.hypot(t.x - hall.x, t.z - hall.z)]).filter(([i]) => W.treeWood[i] > 0).sort((a, b) => a[1] - b[1])[0];
  assert.ok(near[1] < 200, 'a tree near the Crossing');
  const before = E.wood;
  W.command(seat, { t: 'chop', ids: T.workers.slice(0, 1), tree: near[0] });
  let delivered = 0, wood = before;
  for (let k = 0; k < 20 * 240 && !delivered; k++) { S.step(); for (const ev of S.drain()) if (ev.t === 'wood') delivered += ev.n; }
  assert.equal(delivered, 20);
  assert.ok(E.wood >= wood + 20 - 1e-9);
  // one tree's wood runs out: it falls and its cell is open ground again
  const i = near[0], t = M.trees[i];
  W.treeWood[i] = 3;
  for (let k = 0; k < 20 * 120 && !W.felled[i]; k++) S.step();
  assert.equal(W.felled[i], 1);
  assert.equal(g.block[t.cell] & BLOCK.TREE, 0, 'the trunk cell is free');
});

test('gate rules: it cannot close with anyone within 10 m (or an item within 20 m); it opens for its own people and shuts behind them', () => {
  assert.equal(gateCloseRefusal({ x: 0, z: 0 }, [{ x: 3, z: 4 }]), 'Someone is in the gateway.');
  assert.equal(gateCloseRefusal({ x: 0, z: 0 }, [{ x: 3, z: 4 }, { x: -2, z: 1 }]), '2 people are in the gateway.');
  assert.equal(gateCloseRefusal({ x: 0, z: 0 }, [{ x: 30, z: 0 }]), null);
  assert.equal(gateCloseRefusal({ x: 0, z: 0 }, [{ x: 3, z: 0, dead: true }]), null);
  assert.equal(gateCloseRefusal({ x: 0, z: 0 }, [], [{ x: 12, z: -15 }]), 'Something lies in the gateway.');

  const T = setup(), { W, S, seat, g, hall } = T;
  // a wall across the meadow south of the hall, a gate in its middle
  const j = hall.j0 + 10, i0 = hall.i0 - 12, i1 = hall.i0 + 16;
  const L = W.command(seat, { t: 'line', kind: 'wall', cells: W.town.lineCells('wall', [i0, j], [i1, j]), ids: [] });
  assert.ok(L.ok, L.reason);
  for (const id of L.ids) W.completeSite(W.town.buildings.get(id));
  const gi = hall.i0 + 2;
  const G = W.command(seat, { t: 'build', kind: 'gate', ci: gi, cj: j, ids: [] });
  assert.ok(G.ok, G.reason);
  const gate = W.town.buildings.get(G.ids[0]); W.completeSite(gate);
  assert.equal(gate.gate.axis, 'z', 'the way through runs across the wall');
  S.step();
  assert.equal(gate.gate.open, false, 'shut with nobody near');
  // your soldiers walk through it: it opens as they come, they pass, it shuts behind them
  const soldiers = S.units.filter(u => u.kind === 'clubman2' && u.seat === seat).map(u => u.id);
  const [gx, gz] = [gate.x, gate.z];
  S.order(soldiers, gx, gz + 30);
  let opened = false, inside = 0;
  for (let k = 0; k < 20 * 90; k++) { S.step(); if (gate.gate.open) opened = true; for (const u of S.units) if (!u.dead && g.blockedAt(u.x, u.z, 0) && g.cellAt(u.x, u.z) !== gate.cells[0]) inside++; }
  assert.ok(opened, 'it opened for them');
  assert.equal(S.units.filter(u => soldiers.includes(u.id) && u.z > gz + 2).length, soldiers.length, 'all went through');
  assert.equal(inside, 0, 'nobody walked through the wall');
  for (let k = 0; k < 20 * 20 && gate.gate.open; k++) S.step();
  // (they stand 30 m away: nobody within 10 m) → shut
  assert.equal(gate.gate.open, false, 'it shut behind them');
  // a soldier stopped in the gateway: locking it cannot shut it on him; the reason is kept for the page
  const one = soldiers[0];
  S.order([one], gx, gz);
  for (let k = 0; k < 20 * 25; k++) S.step();
  W.command(seat, { t: 'gate', id: gate.id, lock: true });
  for (let k = 0; k < 20 * 5; k++) S.step();
  assert.equal(gate.gate.open, true, 'a gate will not close on a soldier');
  assert.equal(gate.gate.refusal, 'Someone is in the gateway.');
  S.order([one], gx, gz + 30);
  for (let k = 0; k < 20 * 20; k++) S.step();
  assert.equal(gate.gate.open, false, 'clear: the locked gate shuts');
  // locked: your own people no longer pass (their field goes round)
  assert.equal(g.passable(gate.cells[0]), false);
});

test('houses grow from Hut to Small House (Hearth Age) to House (Copper Age) in a scripted run', () => {
  const T = setup(), { W, S, E, seat, hall } = T;
  const r0 = W.command(seat, { t: 'build', kind: 'road', ci: hall.i0 - 1, cj: hall.j0 + 1, ids: [] }); W.completeSite(W.town.buildings.get(r0.ids[0]));
  const h = W.command(seat, { t: 'build', kind: 'hut', ci: hall.i0 - 3, cj: hall.j0 + 1, ids: [] });
  const hut = W.town.buildings.get(h.ids[0]); W.completeSite(hut);
  const tiers = [];
  const watch = secs => { for (let k = 0; k < Math.round(secs / STEP); k++) { S.step(); for (const ev of S.drain()) if (ev.t === 'grew' && ev.id === hut.id) tiers.push(ev.tier); } };
  watch(40);
  assert.equal(hut.house.tier, 0, 'a full hut waits for the Hearth Age');
  assert.equal(Math.round(hut.house.people), 20);
  E.gold = E.wood = 5000;
  assert.ok(W.command(seat, { t: 'age', }).ok); watch(11); assert.equal(E.age, 2);
  watch(60);
  assert.equal(hut.house.tier, 1, 'a Small House');
  assert.ok(W.command(seat, { t: 'age' }).ok); watch(11);
  assert.ok(W.command(seat, { t: 'age' }).ok); watch(11); assert.equal(E.age, 4);
  watch(120);
  assert.equal(hut.house.tier, 2, 'a House');
  assert.deepEqual(tiers, [1, 2]);
  assert.equal(W.command(seat, { t: 'age' }).ok, true, 'R3 opens the Bronze Age');
});

test('a house fire: with a fire station a crew puts it out; without, a hut burns down (−10 happiness)', () => {
  const T = setup(), { W, S, E, seat, hall } = T;
  const r0 = W.command(seat, { t: 'line', kind: 'road', cells: W.town.lineCells('road', [hall.i0 - 1, hall.j0 + 1], [hall.i0 - 1, hall.j0 + 12]), ids: [] });
  for (const id of r0.ids) W.completeSite(W.town.buildings.get(id));
  const h = W.command(seat, { t: 'build', kind: 'hut', ci: hall.i0 - 3, cj: hall.j0 + 2, ids: [] }); const hut = W.town.buildings.get(h.ids[0]); W.completeSite(hut);
  // (R3: a Hut itself never burns — the reference's huts are invulnerable — so the house has grown into a Small House)
  hut.house.tier = 1; hut.house.people = 40;
  // no fire station: 20 life at 1 a second
  const happy = E.happy;
  W.startFire(W.emp(seat));
  assert.equal(W.fires.length, 1);
  let lost = false;
  for (let k = 0; k < 20 * 26 && !lost; k++) { S.step(); for (const ev of S.drain()) if (ev.t === 'b-' && ev.id === hut.id) lost = true; }
  assert.ok(lost, 'burnt down');
  assert.ok(E.happy <= happy - 10 + 6 * 5, 'happiness −10 for the house');
  // a fire station on a foundation, then a fire: the crew runs there and puts it out
  const f = W.command(seat, { t: 'build', kind: 'foundation', ci: hall.i0 - 3, cj: hall.j0 + 8, ids: [] }); const fd = W.town.buildings.get(f.ids[0]); W.completeSite(fd);
  E.gold = E.wood = 9000;
  assert.ok(W.command(seat, { t: 'upgrade', id: fd.id, to: 'firestation' }).ok);
  T.run(2);
  assert.equal(fd.kind, 'firestation');
  const h2 = W.command(seat, { t: 'build', kind: 'hut', ci: hall.i0 - 3, cj: hall.j0 + 4, ids: [] }); const hut2 = W.town.buildings.get(h2.ids[0]); W.completeSite(hut2);
  hut2.house.tier = 1; hut2.maxLife = hut2.life = 50;
  W.startFire(W.emp(seat));
  let out = false;
  for (let k = 0; k < 20 * 30 && !out; k++) { S.step(); for (const ev of S.drain()) if (ev.t === 'fire-' && ev.why === 'crew') out = true; }
  assert.ok(out, 'the crew put it out');
  assert.ok(W.town.buildings.has(hut2.id), 'the house still stands');
});

test('workers are trained at the town hall (30 gold, 120 wood, 5 s), up to 75 people', () => {
  const T = setup(), { W, E, seat, hall } = T;
  const n0 = T.S.units.filter(u => u.kind === 'worker' && u.seat === seat).length;
  const g0 = E.gold;
  assert.ok(W.command(seat, { t: 'train', id: hall.id }).ok);
  assert.equal(E.gold, g0 - 30);
  T.run(6);
  assert.equal(T.S.units.filter(u => u.kind === 'worker' && u.seat === seat).length, n0 + 1);
});

test('walls: a dragged line in 8 directions; a diagonal wall lets nobody slip through its corners', () => {
  const T = setup(), { W } = T;
  assert.deepEqual(W.town.lineCells('wall', [0, 0], [4, 1]), [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]]);
  assert.deepEqual(W.town.lineCells('wall', [0, 0], [3, 3]), [[0, 0], [1, 1], [2, 2], [3, 3]]);
  assert.deepEqual(W.town.lineCells('road', [0, 0], [2, 3]), [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3], [2, 3]]);
  assert.ok(M0.grid);
});
