// M5 — walls, damage, collapse, rubble, repair, fire fighting, zones, firebreaks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim, M } from './helpers.mjs';
import { BURN } from '../js/sim/cells.js';

function setup() {
  const { sim } = townSim({ seed: 7 });
  const keep = sim.state.town.buildings.find(b => b.kind === 'keep');
  keep.store.log = 300; keep.store.stone = 300;
  return { sim, keep, t: sim.state.town.towns[0] };
}
const cell = (sim, x, y) => { const p = sim.cell(x, y); return { m: p.c.mat[p.i], hp: p.c.hp[p.i], tall: p.c.tall[p.i], g: p.c.ground[p.i] }; };

test('a drawn wall is built at the best tier, with towers at the ends and a gate on the road', () => {
  const { sim, keep } = setup();
  // a line straight across the dirt road that runs south from the keep
  const rx = keep.x + (keep.w >> 1), y = keep.y + keep.h + 14;
  const r = sim.order({ t: 'wall', x0: rx - 20, y0: y, x1: rx + 20, y1: y });
  assert.ok(r, 'built');
  assert.equal(r.tier, 'thick', 'best tier the stock allows');
  assert.ok(r.towers >= 2, 'towers at the ends');
  assert.ok(r.gates >= 1, 'a gate where the road crosses');
  assert.equal(cell(sim, rx, y).m, M.id.gate);
});

test('wall cells crack, break, drop rubble that fades, and are repaired for free', () => {
  const { sim, keep } = setup();
  keep.store.stone = 0;   // so it is a palisade
  const x = keep.x - 30, y = keep.y - 30;
  const r = sim.order({ t: 'wall', x0: x, y0: y, x1: x + 12, y1: y });
  assert.equal(r.tier, 'wood');
  const mx = x + 6;
  assert.equal(sim.walls.damage(mx, y, 50), false, 'cracks first');
  assert.ok(cell(sim, mx, y).hp < 255);
  assert.equal(sim.walls.damage(mx, y, 500), true, 'then breaks');
  assert.equal(cell(sim, mx, y).m, M.id.rubble, 'the column fell straight down as rubble');
  // repair brings it back (no enemies around)
  for (let k = 0; k < 2000; k++) sim.step();
  assert.equal(cell(sim, mx, y).m, M.id.wall_wood, 'repaired');
});

test('rubble from a fallen building fades after a few minutes', () => {
  const { sim, keep } = setup();
  const x = keep.x - 40, y = keep.y + 40;
  sim.order({ t: 'wall', x0: x, y0: y, x1: x + 4, y1: y });
  sim.walls.damage(x + 2, y, 9999);
  // stop the repair from putting it back, to watch the rubble alone
  sim.state.walls.list.length = 0;
  for (let k = 0; k < 20 * 200; k++) sim.step();
  const near = [0, 1, -1].map(o => cell(sim, x + 2 + o, y).m);
  assert.ok(!near.includes(M.id.rubble), 'gone');
});

test('a keep-clear area stops the town building there', () => {
  const { sim, t } = setup();
  sim.order({ t: 'zone', kind: 'clear', x0: t.x - 200, y0: t.y - 200, x1: t.x + 200, y1: t.y + 200 });
  assert.equal(sim.town.fits(t.x + 30, t.y + 30, 4, 4), false);
});

test('a firebreak stops a grass fire', () => {
  const { sim, t } = setup();
  const y0 = t.y + 80, x0 = t.x + 60;
  for (let dy = 0; dy < 20; dy++) for (let dx = 0; dx < 40; dx++) { const p = sim.cell(x0 + dx, y0 + dy); p.c.mat[p.i] = 0; p.c.tall[p.i] = 0; p.c.part[p.i] = 0; p.c.ground[p.i] = M.id.grass; p.c.flag[p.i] = 0; p.c.temp[p.i] = 40; }
  sim.order({ t: 'firebreak', x0: x0 + 20, y0, x1: x0 + 20, y1: y0 + 19 });
  sim.wind = { x: 1, y: 0, strength: 0.8 };
  sim.order({ t: 'poke', kind: 'fire', x: x0 + 4, y: y0 + 10, r: 2 });
  for (let k = 0; k < 900; k++) sim.step();
  let east = 0;
  for (let dy = 0; dy < 20; dy++) for (let dx = 24; dx < 40; dx++) { const p = sim.cell(x0 + dx, y0 + dy); if (p.c.flag[p.i] & BURN || p.c.ground[p.i] === M.id.scorched) east++; }
  assert.equal(east, 0, 'nothing burned past the strip');
});

test('neighbours and firefighters put out a fire near homes', () => {
  const { sim, t } = setup();
  for (let k = 0; k < 8000; k++) sim.step();                       // let homes appear
  // beside a home, on open land that will burn (which home and which side depends on how the town grew)
  let fx = null, fy = null;
  const open = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const p = sim.cell(x + dx, y + dy); if (p.c.part[p.i] || (p.c.mat[p.i] && (M.built[p.c.mat[p.i]] || M.liquid[p.c.mat[p.i]] || M.solid[p.c.mat[p.i]])) || !M.walk[p.c.ground[p.i]] || M.flag.road[p.c.ground[p.i]]) return false; } return true; };
  for (const home of sim.state.town.buildings.filter(b => sim.data.kinds[b.kind].home && b.state === 'up')) {
    // (homes have yards now, so look a little further out)
    for (let d = 3; d <= 9 && fx == null; d++) for (const [x, y] of [[home.x + home.w + d, home.y], [home.x - d - 1, home.y], [home.x, home.y + home.h + d + 1], [home.x, home.y - d - 1]]) if (fx == null && open(x, y)) { fx = x; fy = y; }
    if (fx != null) break;
  }
  assert.ok(fx != null, 'open land beside a home');
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const p = sim.cell(fx + dx, fy + dy); p.c.mat[p.i] = M.id.bush; p.c.tall[p.i] = 1; p.c.life[p.i] = 200; }
  sim.order({ t: 'poke', kind: 'fire', x: fx, y: fy, r: 1 });
  let doused = false;
  for (let k = 0; k < 1200 && !doused; k++) { sim.step(); doused = sim.state.town.people.some(p => p.task?.t === 'douse'); }
  assert.ok(doused, 'someone answered the fire');
  // and it goes out
  let burning = 1;
  for (let k = 0; k < 2400 && burning; k++) { sim.step(); if (k % 40 === 0) { burning = 0; for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { const p = sim.cell(fx + dx, fy + dy); if (p.c.flag[p.i] & 1) burning++; } } }
  assert.equal(burning, 0, 'the fire is out');
});
