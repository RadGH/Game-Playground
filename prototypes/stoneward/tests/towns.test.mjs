// M11 — more towns, commuters, far towns.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim } from './helpers.mjs';

test('a town hall far from the keep founds a new town, and settlers move there', () => {
  const { sim } = townSim({ seed: 7 });
  sim.settings = { rivals: 0, raids: 'off', monsters: 'off' };
  for (let k = 0; k < 6000; k++) sim.step();
  const t = sim.state.town.towns[0];
  const keep = sim.state.town.buildings.find(b => b.kind === 'keep'); keep.store.log = 300; keep.store.stone = 300;
  // find open flat land 150-250 m out
  let spot = null;
  for (let a = 0; a < 64 && !spot; a++) for (const r of [160, 200, 240]) { const x = Math.round(t.x + Math.cos(a / 64 * Math.PI * 2) * r), y = Math.round(t.y + Math.sin(a / 64 * Math.PI * 2) * r); if (sim.town.fits(x, y, 8, 7)) { spot = { x: x + 4, y: y + 3 }; break; } }
  assert.ok(spot, 'somewhere to put it');
  const b = sim.order({ t: 'build', kind: 'town_hall', x: spot.x, y: spot.y });
  assert.ok(b);
  for (let k = 0; k < sim.dayTicks * 2 && sim.state.town.towns.length < 2; k++) sim.step();
  assert.equal(sim.state.town.towns.length, 2, 'two towns');
  const nt = sim.state.town.towns[1];
  assert.ok(sim.state.town.people.some(p => p.town === nt.id), 'people live there');
});

test('a town far from the camera still grows (it runs cheaper, not slower)', () => {
  const near = townSim({ seed: 9 }), far = townSim({ seed: 9 });
  for (const r of [near, far]) r.sim.settings = { rivals: 0, raids: 'off', monsters: 'off' };
  const t = near.sim.state.town.towns[0];
  near.sim.setFocus([{ x0: Math.floor(t.x / 64) - 2, y0: Math.floor(t.y / 64) - 2, x1: Math.floor(t.x / 64) + 2, y1: Math.floor(t.y / 64) + 2 }]);
  far.sim.setFocus([]); far.sim.isHot = () => false;
  for (let k = 0; k < near.sim.dayTicks * 1.5; k++) { near.sim.step(); far.sim.step(); }
  const a = near.sim.state.town.people.length, b = far.sim.state.town.people.length;
  assert.ok(b > a * 0.6, `near ${a}, far ${b}`);
});
