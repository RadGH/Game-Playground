// M8 — rival kingdoms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim } from './helpers.mjs';

function setup(rivals = 3) {
  const r = townSim({ seed: 7, width: 8192 });
  r.sim.settings = { rivals, monsters: 'off', raids: 'off', disasters: 'off' };
  r.sim.state.town.gold = 2000;
  for (let k = 0; k < 40; k++) r.sim.step();
  return r;
}
const R = sim => sim.state.rivals.list;

test('the right number of rivals appear far away, with a split of stances', () => {
  const { sim } = setup(3);
  assert.equal(R(sim).length, 3);
  const t = sim.state.town.towns[0];
  for (const rv of R(sim)) assert.ok(Math.hypot(rv.towns[0].x - t.x, rv.towns[0].y - t.y) > 300, 'far from you');
  const stances = new Set(R(sim).map(r => r.stance));
  assert.ok(stances.size >= 2, 'not all the same');
});

test('rival towns are real cells on the map and grow', () => {
  const { sim } = setup(2);
  const rv = R(sim)[0], town = rv.towns[0];
  const at = sim.cell(town.x, town.y); assert.ok(at.c.mat[at.i], 'a keep stands there');
  const p0 = town.pop;
  for (let k = 0; k < sim.dayTicks * 2; k++) sim.step();
  assert.ok(town.pop > p0);
});

test('gifts raise opinion and can turn a neutral into an ally (who shares a road)', () => {
  const { sim } = setup(3);
  const rv = R(sim).find(r => r.stance === 'neutral') || R(sim)[0];
  rv.opinion = 30; rv.stance = 'neutral';
  sim.order({ t: 'gift', rival: rv.id, gold: 100 });
  assert.equal(rv.stance, 'ally');
});

test('refusing a demand sours them; an enemy marches', () => {
  const { sim } = setup(3);
  const rv = R(sim)[0];
  rv.demand = { gold: 50, until: sim.tick + 999 };
  const o = rv.opinion;
  sim.order({ t: 'tribute', rival: rv.id, pay: false });
  assert.ok(rv.opinion < o);
  rv.opinion = -80; rv.stance = 'enemy'; rv.army = 10; rv.next.act = 0;
  let marched = false;
  for (let k = 0; k < sim.dayTicks + 10 && !marched; k++) { sim.step(); marched = sim.state.military.units.some(u => u.rival === rv.id); }
  assert.ok(marched);
});

test('an ally caravan walks in and trades what the market says', () => {
  const { sim } = setup(3);
  const rv = R(sim)[0]; rv.stance = 'ally'; rv.opinion = 80; rv.next.caravan = 0;
  const keep = sim.state.town.buildings.find(b => b.kind === 'keep'); keep.store.log = 200;
  sim.order({ t: 'market', sell: { log: 20 }, buy: {} });
  const g0 = sim.state.town.gold;
  let traded = false;
  for (let k = 0; k < sim.dayTicks * 3 && !traded; k++) { sim.step(); traded = sim.state.town.gold > g0 + 20; }
  assert.ok(traded, 'gold came in from selling logs');
});
