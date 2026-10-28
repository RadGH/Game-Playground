// M3 logistics rules (PLAN §0.9 "nothing teleports", M3 tests): every haul is a carrier walking the distance; inside a
// yard ring buildings share one store, outside they do not; overlapping rings join into one pool.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flat, paintOre, run, put, hqOf, hqStock, stock } from './m3-helpers.js';
import { cellsPerTick } from '../js/sim/logistics/paths.js';

test('nothing moves between two stores without a carrier walking the distance (time >= distance / top speed)', () => {
  const sim = flat({ stock: { timber: 200 } });
  const hq = hqOf(sim);
  paintOre(sim, 256 + 150, 256, 7, 'ore_copper', 3);
  const camp = put(sim, 'camp', 256 + 138, 256, { instant: true });
  assert.ok(!sim.stores.poolOf(camp.id).hq, 'the camp is outside the HQ yard ring');
  let firstAtHq = null;
  run(sim, 8000, (s) => { if (firstAtHq === null && hqStock(s, 'copper_ore') > 0) firstAtHq = s.tick; return false; });
  assert.ok(sim.deliveries.length >= 5, `porters hauled (${sim.deliveries.length})`);
  const fastest = Math.max(...Object.values(sim.data.V).map((v) => cellsPerTick(v) * Math.max(v.road, 1)));
  for (const d of sim.deliveries) {
    const dist = Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1]);
    assert.ok(d.at - d.loadedAt >= dist / fastest, `a ${d.type} covered ${dist.toFixed(1)} cells in ${d.at - d.loadedAt} ticks`);
  }
  // the first copper reached the HQ no sooner than a porter could walk it there from the camp door
  const walk = Math.hypot(camp.door[0] - hq.door[0], camp.door[1] - hq.door[1]) / (cellsPerTick(sim.data.V.porter) * sim.data.V.porter.road);
  assert.ok(firstAtHq >= sim.data.RECIPE.dig_copper.ticks + walk, `first copper at the HQ at tick ${firstAtHq}`);
  // conservation: every unit dug is in a store or on someone's back
  sim.refreshTotals();
  assert.equal((sim.baseStock.copper_ore || 0) + (sim.carried.copper_ore || 0), sim.produced.copper_ore, 'no copper appeared or vanished');
});

test('yard ring sharing: a smelter inside the HQ ring uses the HQ store; one outside it waits for a porter', () => {
  const sim = flat({ stock: { timber: 400, stone: 400, copper_ore: 80, coal: 40 }, size: 768, hq: [384, 384] });
  sim.unlocked.add('smelter');
  const inside = put(sim, 'smelter', 384 + 40, 384, { instant: true });
  const outside = put(sim, 'smelter', 384 + 220, 384, { instant: true });
  assert.ok(sim.stores.poolOf(inside.id).hq, 'inside smelter is in the HQ pool');
  assert.ok(!sim.stores.poolOf(outside.id).hq, 'outside smelter has its own store');
  assert.equal(sim.stores.poolOf(outside.id).members[0], outside);
  run(sim, sim.data.econ.every * 2);
  assert.ok(inside.batch, 'the inside smelter started at once from the shared store');
  assert.ok(!outside.batch, 'the outside one cannot reach the HQ store');
  assert.match(outside.lamps.input || '', /copper ore/, 'and says what it lacks');
  run(sim, 3000, () => !!outside.batch);
  assert.ok(outside.batch || outside.made, 'once porters brought ore, it ran');
  const toOutside = sim.deliveries.filter((d) => Math.hypot(d.to[0] - outside.door[0], d.to[1] - outside.door[1]) < 3);
  assert.ok(toOutside.length >= 1 && toOutside.every((d) => d.at - d.loadedAt > 30), 'the ore travelled to it on a carrier');
});

test('overlapping yard rings join into one pool; rings apart stay apart (odd knob: depot ring 41)', () => {
  const sim = flat({ stock: { timber: 400 }, size: 768, hq: [384, 384], edit: (d) => { d.buildings.list.find((b) => b.id === 'depot').ring = 41; } });
  const R = sim.data.B.hq.ring;
  const near = put(sim, 'depot', 384 + R + 41 - 2, 384, { instant: true });     // rings overlap by 2 cells
  const far = put(sim, 'depot', 384 - R - 41 - 4, 384, { instant: true });      // 4 cells apart
  assert.equal(sim.stores.poolOf(near.id), sim.stores.hqPool(), 'overlapping rings: one pool');
  assert.notEqual(sim.stores.poolOf(far.id), sim.stores.hqPool(), 'apart: its own pool');
  // a camp inside the far depot's ring shares the depot store, not the HQ's
  paintOre(sim, far.fp.cx - 34, 384, 5, 'ore_stone', 2);
  const camp = put(sim, 'camp', far.fp.cx - 20, 384 - 2, { instant: true });
  assert.equal(sim.stores.poolOf(camp.id), sim.stores.poolOf(far.id));
  run(sim, 600);
  assert.ok((far.store.stone || 0) > 0 || sim.deliveries.length > 0, 'the camp digs into the depot store');
  assert.equal(camp.store && Object.keys(camp.store).length, 0, 'the camp keeps nothing of its own inside a ring');
});

test('the dispatcher needs no orders: dug ore comes home, producers pull their inputs, and only by carriers', () => {
  const sim = flat({ stock: { timber: 300, stone: 200 } });
  paintOre(sim, 256 - 140, 256, 6, 'ore_coal', 3);
  put(sim, 'camp', 256 - 128, 256, { instant: true });
  run(sim, 6000);
  assert.ok(hqStock(sim, 'coal') > 40, `coal reached the HQ with no orders (${hqStock(sim, 'coal')})`);
  assert.ok(sim.deliveries.every((d) => d.n > 0 && ['porter', 'cart'].includes(d.type)));
  assert.equal(stock(sim, 'coal') + (sim.carried.coal || 0), sim.produced.coal);
});

test('a depot\'s "keep here" pulls that much from the HQ and holds it (carried, not conjured)', () => {
  const sim = flat({ stock: { timber: 300, coal: 200 }, size: 768, hq: [384, 384] });
  const dep = put(sim, 'depot', 384 + 200, 384, { instant: true });
  sim.send({ t: 'setKeep', id: dep.id, res: 'coal', n: 50 });
  run(sim, 200);
  assert.equal(dep.store.coal || 0, 0, 'not yet: the porters are still walking');
  run(sim, 6000, () => (dep.store.coal || 0) >= 50);
  assert.ok((dep.store.coal || 0) >= 50, `the depot holds ${dep.store.coal}`);
  run(sim, 2000);
  assert.ok(dep.store.coal <= 50 + sim.data.V.porter.capacity, 'and no more than it asked for (plus the last load)');
  assert.equal(hqStock(sim, 'coal') + dep.store.coal + (sim.carried.coal || 0), 200, 'every unit accounted for');
});
