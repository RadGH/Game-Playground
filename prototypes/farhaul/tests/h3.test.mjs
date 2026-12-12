// H3: base, bed, crafting — the Build Kit's rules in the sim, placed things, the workbench, yard machines (pull / push
// order, rates, fuel, a full yard), death and waking at a bed, Return home to a bed, and the canyon test (the deepest
// canyon of 3 realms: Return gets you home).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, loadData, knob, flatGround, ofType, refusal } from './helpers.mjs';
import { machineRate, storagesNear } from '../js/sim/yard.js';
import { patchGround } from '../js/sim/build.js';
import { count } from '../js/sim/bag.js';
import { exportSave, importSave } from '../js/sim/save.js';

const G = flatGround(0);
const goods = (run, list) => { for (const [item, n] of Object.entries(list)) run.do('grant', { item, n }); };
const fixture = (run, kind) => Object.values(run.state.fixtures).filter(f => f.kind === kind);
/** A world with the player at the middle of a flat field, goods in the bag. */
function field(opts = {}) {
  const run = setup({ ground: G, landing: [0, 0, 0], ...opts });
  run.do('move', { at: [0, 0, 0] });
  return run;
}

// ------------------------------------------------------------------ building
test('build: a foundation starts a base, walls go on it, costs come out of the bag, the kit\'s rules refuse with words', () => {
  const run = field();
  // nothing in the bag: the kit's own sentence
  let ev = run.do('build', { at: [4, 0.5, 4], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'] });
  assert.equal(refusal(ev), 'buildRule');
  assert.match(ev.find(e => e.type === 'refused').text, /Needs 8 Planks \(you have 0\)/);
  assert.deepEqual(run.state.bases, {}, 'a refused first piece leaves no empty base behind');
  goods(run, { plank: 100 });
  ev = run.do('build', { at: [4, 0.5, 4], yaw: 0.1, row: [0, 0, 0, 0, 'foundation-low', 'timber'] });
  const b = ofType(ev, 'built')[0];
  assert.ok(b && b.fresh);
  assert.equal(run.state.bases[b.base].yaw, 0, 'the grid turns in 15° steps');
  assert.equal(count(run.p.bag, 'plank'), 92);
  // a floor 5 squares from the foundation: the support rule
  for (let i = 1; i <= 4; i++) assert.equal(refusal(run.do('build', { base: b.base, row: [i, 0, 0, 0, 'foundation-low', 'timber'] })), null);
  run.do('move', { at: [12, 0, 0] });
  const far = run.do('build', { base: b.base, row: [5, 0, 1, 0, 'floor', 'timber'] });
  assert.equal(refusal(far), 'buildRule');
  // walls on the first square
  for (const f of [0, 1, 3]) assert.equal(refusal(run.do('build', { base: b.base, row: [0, 0, 0, f, 'wall', 'timber'] })), null);
  assert.equal(run.state.bases[b.base].rows.length, 8);
  assert.equal(refusal(run.do('build', { base: b.base, row: [0, 0, 0, 0, 'wall', 'timber'] })), 'buildRule', 'one wall per edge');
  // too far from the player
  run.do('move', { at: [200, 0, 0] });
  assert.equal(refusal(run.do('build', { base: b.base, row: [0, 0, 1, 0, 'roof-flat', 'timber'] })), 'tooFar');
});

test('build: taking a piece down refunds 100 % within 60 s, 75 % after; a piece holding others stays', () => {
  const run = field();
  goods(run, { plank: 100 });
  const id = ofType(run.do('build', { at: [0, 0.5, 0], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'] }), 'built')[0].base;
  run.do('build', { base: id, row: [0, 0, 0, 0, 'wall', 'timber'] });
  run.do('build', { base: id, row: [1, 0, 0, 0, 'foundation-low', 'timber'] });
  assert.equal(count(run.p.bag, 'plank'), 100 - 8 - 4 - 8);
  let ev = run.do('unbuild', { base: id, row: [0, 0, 0, 0, 'wall'] });
  assert.deepEqual(ofType(ev, 'unbuilt')[0].refund, { plank: 4 });
  run.now += 61000;
  ev = run.do('unbuild', { base: id, row: [1, 0, 0, 0, 'foundation-low'] });
  assert.deepEqual(ofType(ev, 'unbuilt')[0].refund, { plank: 6 }, '75 % of 8, rounded down');
  // a wall on the last foundation holds it up; then the last piece goes and the base with it
  run.do('build', { base: id, row: [0, 0, 0, 2, 'wall', 'timber'] });
  assert.equal(refusal(run.do('unbuild', { base: id, row: [0, 0, 0, 0, 'foundation-low'] })), 'buildRule');
  run.do('unbuild', { base: id, row: [0, 0, 0, 2, 'wall'] });
  ev = run.do('unbuild', { base: id, row: [0, 0, 0, 0, 'foundation-low'] });
  assert.equal(ofType(ev, 'baseGone').length, 1);
  assert.deepEqual(run.state.bases, {});
});

test('build: rows survive a save, and the kit rebuilds the same base from them', () => {
  const run = field();
  goods(run, { plank: 100 });
  const id = ofType(run.do('build', { at: [0, 0.5, 0], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'] }), 'built')[0].base;
  for (const f of [0, 1, 3]) run.do('build', { base: id, row: [0, 0, 0, f, 'wall', 'timber'] });
  run.do('build', { base: id, row: [0, 0, 1, 0, 'roof-flat', 'timber'] });
  const back = importSave(loadData(), exportSave(run.state, { savedAt: 1 }));
  assert.deepEqual(back.bases, run.state.bases);
  assert.equal(back.bases[id].rows.length, 5);
});

test('build: without a ground source the page\'s height patch is used; none at all is refused', () => {
  const run = setup({ landing: [0, 0, 0] });
  run.do('move', { at: [0, 0, 0] });
  goods(run, { plank: 20 });
  assert.equal(refusal(run.do('build', { at: [0, 0.5, 0], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'] })), 'noGround');
  const n = 9, patch = { x0: -8, z0: -8, step: 2, nx: n, nz: n, h: Array(n * n).fill(0), w: Array(n * n).fill(null) };
  assert.equal(patchGround(patch).heightAt(3.3, -1), 0);
  assert.equal(refusal(run.do('build', { at: [0, 0.5, 0], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'], patch })), null);
  // a patch saying the ground stands above the floor: the kit's ground rule
  const high = { ...patch, h: Array(n * n).fill(2) };
  assert.equal(refusal(run.do('build', { at: [20, 0.5, 0], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'], patch: { ...high, x0: 12 } })), 'buildRule');
});

// ------------------------------------------------------------------ placed things
test('place: a thing stands on the ground or a floor, clear of others and of walls; costs and refunds', () => {
  const run = field();
  goods(run, { plank: 100, log: 30, stone: 30 });
  assert.equal(refusal(run.do('place', { kind: 'workbench', at: [3, 0, 0], yaw: 0 })), null);
  assert.equal(count(run.p.bag, 'log'), 20);
  assert.equal(refusal(run.do('place', { kind: 'crate', at: [3.5, 0, 0], yaw: 0 })), 'thingInWay');
  assert.equal(refusal(run.do('place', { kind: 'crate', at: [6, 2, 0], yaw: 0 })), 'notOnGround');
  assert.equal(refusal(run.do('place', { kind: 'nothing', at: [6, 0, 0], yaw: 0 })), 'badThing');
  assert.equal(refusal(run.do('place', { kind: 'crate', at: [60, 0, 0], yaw: 0 })), 'tooFar');
  // on a base's floor: inside a hut, but not through its wall
  const id = ofType(run.do('build', { at: [10, 0.5, 0], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'] }), 'built')[0].base;
  run.do('build', { base: id, row: [0, 0, 0, 1, 'wall', 'timber'] });          // the east wall at x = 12
  assert.equal(refusal(run.do('place', { kind: 'crate', at: [10, 0.5, 0], yaw: 0 })), null, 'on the foundation');
  assert.equal(refusal(run.do('place', { kind: 'crate', at: [11.9, 0.5, 1], yaw: 0 })), 'wallInWay');
  // a crate with goods in it can't be taken away; empty, it refunds; a thing on a foundation keeps it up
  const crate = fixture(run, 'crate')[0].id;
  run.do('move', { at: [9, 0.5, 0] });
  assert.equal(refusal(run.do('unbuild', { base: id, row: [0, 0, 0, 0, 'foundation-low'] })), 'thingOnIt');
  run.do('bagQuickMove', { from: { c: 'bag', i: run.p.bag.findIndex(s => s?.item === 'stone') }, to: crate });
  assert.equal(refusal(run.do('unplace', { fixture: crate })), 'notEmpty');
  run.do('bagQuickMove', { from: { c: crate, i: 0 }, to: 'bag' });
  const before = count(run.p.bag, 'plank');
  assert.deepEqual(ofType(run.do('unplace', { fixture: crate }), 'unplaced')[0].refund, { plank: 10 });
  assert.equal(count(run.p.bag, 'plank'), before + 10);
  assert.equal(run.state.containers[crate], undefined);
  // a wall can't go through a placed thing
  run.do('place', { kind: 'crate', at: [10, 0.5, -1.95], yaw: 0 });
  assert.equal(refusal(run.do('build', { base: id, row: [0, 0, 0, 0, 'wall', 'timber'] })), 'buildRule');
});

// ------------------------------------------------------------------ the workbench
test('workbench: recipes take from the bag first, then the storage round it; one after another; walking off stops it', () => {
  const run = field();
  goods(run, { log: 18, stone: 6, plank: 10 });
  run.do('place', { kind: 'workbench', at: [2, 0, 0], yaw: 0 });
  run.do('place', { kind: 'crate', at: [5, 0, 0], yaw: 0 });
  const bench = fixture(run, 'workbench')[0].id, crate = fixture(run, 'crate')[0].id;
  run.do('move', { at: [3, 0, 0] });
  // 8 logs left in the bag: 3 go to the crate
  run.do('bagQuickMove', { from: { c: 'bag', i: run.p.bag.findIndex(s => s?.item === 'log') }, to: crate });
  run.do('grant', { item: 'log', n: 2 });
  assert.equal(count(run.p.bag, 'log'), 2);
  assert.equal(count(run.state.containers[crate].slots, 'log'), 8);
  assert.equal(refusal(run.do('craft', { bench, recipe: 'planks', n: 3 })), null);
  assert.equal(count(run.p.bag, 'log'), 1, 'the first log came from the bag');
  run.wait(1999);
  assert.equal(count(run.p.bag, 'plank'), 0);
  let ev = run.wait(1);
  assert.equal(ofType(ev, 'crafted')[0].n, 2, 'Planks by hand: 1 log → 2 planks in 2 s');
  ev = run.wait(4000);
  assert.equal(ofType(ev, 'craftDone')[0].done, 3);
  assert.equal(count(run.p.bag, 'plank'), 6);
  assert.equal(count(run.p.bag, 'log'), 0);
  assert.equal(count(run.state.containers[crate].slots, 'log'), 7, 'the third log came from the crate');
  // not enough: refused with what is short
  ev = run.do('craft', { bench, recipe: 'fittings' });
  assert.equal(refusal(ev), 'needGoods');
  assert.equal(ev.find(e => e.type === 'refused').item, 'iron_bar');
  // walking away gives the batch in hand back
  run.do('craft', { bench, recipe: 'planks', n: 5 });
  assert.equal(count(run.state.containers[crate].slots, 'log'), 6);
  run.do('move', { at: [30, 0, 0] });
  ev = run.wait(100);
  assert.equal(ofType(ev, 'craftStopped')[0].why, 'left');
  assert.equal(count(run.p.bag, 'log'), 1);
  assert.equal(run.p.crafting, null);
  // every recipe makes something real and takes something real
  const data = loadData();
  for (const r of data.recipes.workbench) for (const g of [...Object.keys(r.in), ...Object.keys(r.out)]) assert.ok(data.items.items[g], `${r.id}: ${g} is an item`);
  for (const [k, f] of Object.entries(data.recipes.fixtures)) for (const g of Object.keys(f.cost)) assert.ok(data.items.items[g], `${k}: ${g}`);
});

// ------------------------------------------------------------------ yard machines
/** A sawmill with crates round it: { run, mill, crates: { near, mid, out } } (3 m, 8 m and 13 m away). */
function sawYard() {
  const run = field();
  goods(run, { plank: 100, stone: 20, iron_ore: 4 });
  run.do('place', { kind: 'sawmill', at: [0, 0, 5], yaw: 0 });
  for (const x of [3, 8, 13]) run.do('place', { kind: 'crate', at: [x, 0, 5], yaw: 0 });
  const [near, mid, out] = fixture(run, 'crate').sort((a, b) => a.at[0] - b.at[0]).map(f => f.id);
  return { run, mill: fixture(run, 'sawmill')[0].id, crates: { near, mid, out } };
}
const put = (run, c, item, n) => { const s = run.state.containers[c].slots; for (let i = 0; i < s.length && n > 0; i++) if (!s[i]) { const k = Math.min(n, 50); s[i] = { item, n: k }; n -= k; } };
const has = (run, c, item) => count(run.state.containers[c].slots, item);

test('yard: storage within 12 m, nearest first; a machine with none says so', () => {
  const { run, mill, crates } = sawYard();
  const order = storagesNear(run.state, run.data, run.state.fixtures[mill].at).map(c => c.id);
  assert.deepEqual(order, [crates.near, crates.mid], 'the 13 m crate is out of the yard');
  run.wait(10);
  assert.equal(run.state.fixtures[mill].machine.status, 'noInput');
  run.do('grant', { item: 'stone', n: 30 });
  run.do('move', { at: [30, 0, 0] });
  run.do('place', { kind: 'kiln', at: [40, 0, 0], yaw: 0 });
  run.wait(10);
  assert.equal(fixture(run, 'kiln')[0].machine.status, 'noStorage');
});

test('yard: pulls from the nearest storage first and pushes into the nearest first, then the next', () => {
  const { run, mill, crates } = sawYard();
  put(run, crates.near, 'log', 2); put(run, crates.mid, 'log', 3); put(run, crates.out, 'log', 9);
  const ev = run.wait(0);
  assert.ok(ofType(ev, 'machineStatus').some(e => e.status === 'working'));
  assert.equal(has(run, crates.near, 'log'), 1, 'the first log from the nearest crate');
  run.wait(25000);                       // 5 logs, 5 s each
  assert.equal(has(run, crates.near, 'log') + has(run, crates.mid, 'log'), 0);
  assert.equal(has(run, crates.out, 'log'), 9, 'the crate outside the yard is never touched');
  assert.equal(has(run, crates.near, 'plank'), 20, 'planks go to the nearest crate');
  assert.equal(run.state.fixtures[mill].machine.status, 'noInput');
  // fill the near crate (12 slots: 11 more stacks of something else, one plank stack has room for 30 more)
  const s = run.state.containers[crates.near].slots;
  for (let i = 0; i < s.length; i++) if (!s[i]) s[i] = { item: 'stone', n: 50 };
  put(run, crates.mid, 'log', 10);
  run.wait(0); run.wait(50000);
  assert.equal(has(run, crates.near, 'plank'), 50, 'the near stack fills up to 50');
  assert.equal(has(run, crates.mid, 'plank'), 10, 'the rest (40 made, 30 fitted) goes to the next crate');
});

test('yard: a full yard stops the machine before it takes anything; space makes it run again', () => {
  const { run, mill, crates } = sawYard();
  for (const c of [crates.near, crates.mid]) { const s = run.state.containers[c].slots; for (let i = 0; i < s.length; i++) s[i] = { item: 'stone', n: 50 }; }
  run.state.containers[crates.mid].slots[0] = { item: 'log', n: 3 };
  run.wait(20000);
  assert.equal(run.state.fixtures[mill].machine.status, 'full');
  assert.equal(has(run, crates.mid, 'log'), 3, 'no log taken while there is no room for the planks');
  run.state.containers[crates.near].slots[5] = null;
  run.wait(0); run.wait(15000);
  assert.equal(has(run, crates.near, 'plank'), 12);
  assert.equal(has(run, crates.mid, 'log'), 0);
});

test('machine rates: sawmill 1 log → 4 planks / 5 s, kiln 2 logs → 1 charcoal / 10 s, smelter 2 ore → 1 bar / 8 s with 1 charcoal per 4 bars', () => {
  const data = loadData();
  assert.deepEqual(machineRate(data, 'sawmill').perMinute, { plank: 48 });
  assert.deepEqual(machineRate(data, 'kiln').perMinute, { charcoal: 6 });
  assert.deepEqual(machineRate(data, 'smelter').perMinute, { iron_bar: 7.5 });
  assert.equal(machineRate(data, 'smelter').fuelEvery, 4);
  // sawmill: exact batch ends
  const { run, crates } = sawYard();
  put(run, crates.near, 'log', 10);
  run.wait(0); run.wait(24999);
  assert.equal(has(run, crates.near, 'plank'), 16, '4 batches done at 24.999 s');
  run.wait(1);
  assert.equal(has(run, crates.near, 'plank'), 20, 'the 5th at 25 s');
  // kiln and smelter
  const r2 = field();
  goods(r2, { plank: 100, stone: 100 });
  r2.do('place', { kind: 'kiln', at: [0, 0, 5], yaw: 0 });
  r2.do('place', { kind: 'smelter', at: [6, 0, 5], yaw: 0 });
  r2.do('place', { kind: 'crate', at: [3, 0, 8], yaw: 0 });
  const box = fixture(r2, 'crate')[0].id;
  put(r2, box, 'log', 4); put(r2, box, 'iron_ore', 18);
  r2.wait(0);
  assert.equal(fixture(r2, 'smelter')[0].machine.status, 'noFuel', 'no charcoal yet');
  r2.wait(10000);
  assert.equal(has(r2, box, 'charcoal'), 0, 'the smelter took the kiln\'s first charcoal at once');
  r2.wait(90000);   // kiln: 2nd charcoal at 20 s; smelter from 10 s: 4 bars per charcoal, 8 s each → 8 bars by 74 s
  assert.equal(has(r2, box, 'iron_bar'), 8);
  assert.equal(fixture(r2, 'smelter')[0].machine.status, 'noFuel');
  assert.equal(has(r2, box, 'iron_ore'), 2);
  assert.equal(fixture(r2, 'kiln')[0].machine.status, 'noInput');
});

test('machines catch up across a long gap exactly as second by second, and tuning changes the rate', () => {
  const a = sawYard(), b = sawYard();
  for (const y of [a, b]) put(y.run, y.crates.near, 'log', 40);
  a.run.wait(0); a.run.wait(150000);
  b.run.wait(0); for (let t = 0; t < 150; t++) b.run.wait(1000);
  assert.deepEqual(a.run.state.containers, b.run.state.containers);
  assert.deepEqual(a.run.state.fixtures, b.run.state.fixtures);
  const fast = setup({ data: knob(loadData(), { 'machine.sawmill.seconds': 1 }), ground: G, landing: [0, 0, 0] });
  fast.do('move', { at: [0, 0, 0] });
  goods(fast, { plank: 100, stone: 20, iron_ore: 4 });
  fast.do('place', { kind: 'sawmill', at: [0, 0, 5], yaw: 0 }); fast.do('place', { kind: 'crate', at: [3, 0, 5], yaw: 0 });
  const c = fixture(fast, 'crate')[0].id; put(fast, c, 'log', 10); fast.wait(0); fast.wait(10000);
  assert.equal(has(fast, c, 'plank'), 40);
});

test('taking a machine away gives back the batch it was working on', () => {
  const { run, mill, crates } = sawYard();
  put(run, crates.near, 'log', 1);
  run.wait(100);
  assert.equal(has(run, crates.near, 'log'), 0);
  const logs = count(run.p.bag, 'log');
  run.do('unplace', { fixture: mill });
  assert.equal(count(run.p.bag, 'log'), logs + 1);
});

// ------------------------------------------------------------------ bed, death, Return home
function hut(run) {
  goods(run, { plank: 100, log: 10 });
  const id = ofType(run.do('build', { at: [20, 0.5, 0], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'] }), 'built')[0].base;
  for (const f of [0, 1, 3]) run.do('build', { base: id, row: [0, 0, 0, f, 'wall', 'timber'] });
  assert.equal(refusal(run.do('build', { base: id, row: [0, 0, 1, 0, 'roof-flat', 'timber'] })), null);
  assert.equal(refusal(run.do('place', { kind: 'bed', at: [19.4, 0.5, -0.4], yaw: 0 })), null);
  return { base: id, bed: fixture(run, 'bed')[0] };
}

test('a bed: placing it makes it yours; you wake beside it after a fall, keeping everything (setting off)', () => {
  const run = field();
  const { bed } = hut(run);
  assert.equal(run.p.bed.id, bed.id);
  goods(run, { stone: 30, iron_ore: 7 });
  const bag = structuredClone(run.p.bag);
  run.do('move', { at: [300, -20, 40] });
  const ev = run.do('die');
  assert.equal(ofType(ev, 'died')[0].sack, null);
  run.wait(8000);
  assert.equal(run.p.dead, false);
  assert.deepEqual(run.p.at, [20.5, 0.5, -0.4], 'beside the bed, on the hut floor');
  assert.deepEqual(run.p.bag, bag);
  // taking the bed away: you wake at the Landing again
  run.do('move', { at: [20, 0.5, 0] });
  assert.equal(ofType(run.do('unplace', { fixture: bed.id }), 'bedLost').length, 1);
  assert.equal(run.p.bed, null);
});

test('a bed with "drop carried goods" on: the goods go into a sack where you fell; you still wake at the bed', () => {
  const run = field({ settings: { dropGoodsOnDeath: true } });
  hut(run);
  goods(run, { stone: 30 });
  run.do('move', { at: [300, -20, 40] });
  const sack = ofType(run.do('die'), 'died')[0].sack;
  assert.ok(sack);
  assert.equal(count(run.p.bag, 'stone'), 0);
  assert.equal(count(run.state.sacks[0].slots, 'stone'), 30);
  run.wait(8000);
  assert.deepEqual(run.p.at, [20.5, 0.5, -0.4]);
});

test('Return home goes to the bed; a 2 minute cooldown after; moving cancels the wind-up at no cost', () => {
  const run = field();
  hut(run);
  run.do('move', { at: [500, 3, 500] });
  run.do('returnHome');
  run.do('move', { at: [501, 3, 500] });
  assert.equal(run.p.returning, null);
  assert.equal(run.p.homeReadyAt, 0, 'a cancelled wind-up costs nothing');
  run.do('returnHome');
  run.wait(2999);
  assert.deepEqual(run.p.at, [501, 3, 500]);
  const ev = run.wait(1);
  assert.equal(ofType(ev, 'returned')[0].where, 'bed');
  assert.deepEqual(run.p.at, [20.5, 0.5, -0.4]);
  assert.equal(refusal(run.do('returnHome')), 'cooldown');
  run.wait(120000);
  assert.equal(refusal(run.do('returnHome')), null);
});

test('useBed: a placed bed within reach (and only a bed)', () => {
  const run = field();
  const { bed } = hut(run);
  run.do('place', { kind: 'bed', at: [3, 0, 3], yaw: 0 });
  const second = fixture(run, 'bed').find(f => f.id !== bed.id);
  assert.equal(run.p.bed.id, second.id, 'the last placed bed');
  run.do('move', { at: [20, 0.5, 0] });
  assert.equal(refusal(run.do('useBed', { bed: bed.id })), null);
  assert.equal(run.p.bed.id, bed.id);
  assert.equal(refusal(run.do('useBed', { bed: second.id })), 'tooFar');
  run.do('place', { kind: 'crate', at: [21, 0.5, 1.2], yaw: 0 });
  assert.equal(refusal(run.do('useBed', { bed: fixture(run, 'crate')[0].id })), 'noThing');
});

test('the Landing board: tier 1, the first ask is logs · stone · iron ore (H10 retuned it to 100 · 60 · 20 by the pacing check); the save keeps the town', () => {
  const data = loadData();
  const camp = data.towns.kinds.landing.tiers.find(t => t.tier === 2);
  assert.deepEqual(camp.needs, { log: 100, stone: 60, iron_ore: 20 });
  const run = field();
  assert.equal(run.state.towns.landing.tier, 1); assert.deepEqual(run.state.towns.landing.given, {});
  run.state.towns.landing.given.log = 7;
  assert.deepEqual(importSave(data, exportSave(run.state, { savedAt: 1 })).towns, run.state.towns);
});
