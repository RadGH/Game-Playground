// M3 production rules: keep-in-stock switches a producer off at its target and on below it (odd knob); the jam lamps
// name what is wrong; power is one number and machines slow evenly when short; the unlock list follows production.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flat, paintOre, run, put, hqOf, stock } from './m3-helpers.js';

test('keep-in-stock (odd knob 37): the smelter stops at 37 copper bars and starts again below it', () => {
  const sim = flat({ stock: { copper_ore: 400, coal: 100, timber: 100, stone: 100 } });
  sim.unlocked.add('smelter');
  const sm = put(sim, 'smelter', 256 + 44, 256, { instant: true });
  sim.send({ t: 'setKeep', id: sm.id, res: 'copper_bar', n: 37 });
  run(sim, 6000);
  const made = sim.produced.copper_bar;
  assert.ok(stock(sim, 'copper_bar') >= 37, 'it reached the target');
  assert.ok(made < 37 + 4 + 1, `and stopped there (made ${made}; one batch makes 4)`);
  assert.equal(sm.batch, null);
  run(sim, 2000);
  assert.equal(sim.produced.copper_bar, made, 'stays off while the stock holds');
  // somebody uses 20 bars: below the target, so it starts again
  const p = sim.stores.hqPool(); sim.stores.take(p, 'copper_bar', 20);
  run(sim, 2000);
  assert.ok(sim.produced.copper_bar > made, 'below the target it runs again');
  assert.ok(stock(sim, 'copper_bar') >= 37 && stock(sim, 'copper_bar') < 37 + 5);
});

test('keep OFF (0) switches a producer off; ∞ (null) never stops it', () => {
  const sim = flat({ stock: { timber: 500, stone: 100 } });
  const saw = put(sim, 'sawmill', 256 + 44, 256, { instant: true });
  sim.send({ t: 'setKeep', id: saw.id, res: 'planks', n: 0 });
  run(sim, 1000);
  assert.equal(sim.produced.planks || 0, 0);
  sim.send({ t: 'setKeep', id: saw.id, res: 'planks', n: null });
  run(sim, 6000);
  assert.ok(sim.produced.planks >= 0.9 * 3 * Math.floor(6000 / sim.data.RECIPE.planks.ticks), `no limit: ${sim.produced.planks}`);
});

test('jam lamps: with no coal (and no timber) the smelter\'s INPUT lamp names coal; a full camp lights OUTPUT', () => {
  const sim = flat({ stock: { copper_ore: 100 } });
  sim.unlocked.add('smelter');
  const sm = put(sim, 'smelter', 256 + 44, 256, { instant: true });
  run(sim, 200);
  assert.match(sm.lamps.input || '', /coal/, `INPUT says: ${sm.lamps.input}`);
  assert.equal(sm.lamps.power, null);
  const ev = sim.drainEvents().filter((e) => e.e === 'jam' && e.id === sm.id);
  assert.ok(ev.length === 1 && ev[0].lamp === 'input' && /coal/.test(ev[0].why), 'the teletype is told once');
  sim.send({ t: 'dev.give', res: 'coal', n: 10 });
  run(sim, 100);
  assert.equal(sm.lamps.input, null, 'coal arrives: the lamp goes out');
  assert.ok(sm.batch || sm.made);
  // a camp in the open with nobody to fetch: OUTPUT
  const sim2 = flat({ stock: { timber: 100 } });
  for (const v of sim2.ents.list('vehicle')) sim2.ents.remove(v.id);
  paintOre(sim2, 256 + 160, 256, 6, 'ore_stone', 4);
  const camp = put(sim2, 'camp', 256 + 148, 256, { instant: true });
  run(sim2, 5000);
  assert.match(camp.lamps.output || '', /full/);
});

test('power is one number per base: short power slows every powered machine evenly (supply / demand)', () => {
  const sim = flat({ stock: { timber: 1000, stone: 1000 } });
  sim.unlocked.add('stonecutter');
  const a = put(sim, 'sawmill', 256 + 44, 256 - 20, { instant: true });
  const b = put(sim, 'stonecutter', 256 + 44, 256 + 20, { instant: true });
  for (const x of [a, b]) x.keep = { [Object.keys(x.keep)[0]]: null };
  // the HQ makes 20; draw 16 → full speed. Odd knob: HQ supply 7 → factor 7/16
  run(sim, 100);
  assert.equal(sim.power.factor, 1);
  const before = sim.produced.planks || 0;
  run(sim, 2000); const full = (sim.produced.planks || 0) - before;
  sim.data.B.hq.power.supply = 7;
  run(sim, 20);
  assert.ok(Math.abs(sim.power.factor - 7 / 16) < 1e-9, `factor ${sim.power.factor}`);
  assert.match(a.lamps.power || '', /short/);
  assert.equal(a.lamps.power, b.lamps.power, 'both machines show the same shortage');
  const mid = sim.produced.planks;
  run(sim, 2000); const slow = sim.produced.planks - mid;
  const ratio = slow / full;
  assert.ok(Math.abs(ratio - 7 / 16) < 0.12, `planks at ${ratio.toFixed(2)} of full speed`);
});

test('a generator burns coal (or timber) only while the base draws more than it makes', () => {
  const sim = flat({ stock: { timber: 400, stone: 400, coal: 50, planks: 40 } });
  sim.unlocked.add('generator'); sim.unlocked.add('stonecutter');
  const gen = put(sim, 'generator', 256 - 44, 256, { instant: true });
  run(sim, 400);
  assert.equal(sim.consumed.coal || 0, 0, 'nothing draws: no coal burned');
  for (const [i, dy] of [[0, -24], [1, 24]]) { const s = put(sim, i ? 'stonecutter' : 'sawmill', 256 + 44, 256 + dy, { instant: true }); s.keep = { [Object.keys(s.keep)[0]]: null }; }
  sim.data.B.hq.power.supply = 4;
  run(sim, 1000);
  assert.ok(sim.consumed.coal > 0, 'now it burns');
  assert.equal(sim.power.factor, 1, 'and the base has enough');
  assert.ok(gen.running);
});

test('the unlock list follows what was produced (odd knob: Smelting at 9 copper ore)', () => {
  const sim = flat({ stock: { timber: 100 }, edit: (d) => { d.research.list.find((n) => n.id === 'smelting').needs.produced.copper_ore = 9; } });
  assert.ok(!sim.unlocked.has('smelter'));
  assert.equal(sim.buildings.canPlace('smelter', 256 + 44, 256).ok, false);
  sim.made('copper_ore', 8); run(sim, 40);
  assert.ok(!sim.unlocked.has('smelter'), '8 is not enough');
  sim.made('copper_ore', 1); run(sim, 40);
  assert.ok(sim.unlocked.has('smelter'), '9 is');
  assert.ok(sim.drainEvents().some((e) => e.e === 'researchDone' && e.node === 'smelting' && e.unlocks.includes('smelter')));
  void hqOf;
});
