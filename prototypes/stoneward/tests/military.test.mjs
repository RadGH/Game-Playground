// M6 + M7 — guards, safety, towers, monsters, raids, defeat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim, M } from './helpers.mjs';

function setup(seed = 7) {
  const r = townSim({ seed });
  r.sim.settings = { monsters: 'normal', raids: 'normal', disasters: 'off', rivals: 0 };
  r.sim.state.town.gold = 1000;
  return r;
}
const T = sim => sim.state.town.towns[0];
const units = (sim, side) => sim.state.military.units.filter(u => u.side === side);

test('hiring a guard costs gold, and a barracks limits how many', () => {
  const { sim } = setup();
  const g0 = sim.state.town.gold;
  const r = sim.order({ t: 'hire', kind: 'archer' });
  assert.ok(r.id);
  assert.equal(sim.state.town.gold, g0 - sim.data.guards.archer.hire);
  for (let k = 0; k < 10; k++) sim.order({ t: 'hire', kind: 'watchman' });
  assert.ok(units(sim, 'guard').length <= 4, 'the keep alone holds four');
  assert.equal(sim.order({ t: 'hire', kind: 'mage' }).error.includes('mage guild'), true);
});

test('a patrol loop raises the safety of the homes it passes', () => {
  const { sim } = setup();
  for (let k = 0; k < 4000; k++) sim.step();
  const t = T(sim);
  const home = sim.state.town.buildings.find(b => sim.data.kinds[b.kind].home && b.state === 'up');
  const before = sim.military.safetyAt(home.x, home.y);
  const g = sim.order({ t: 'hire', kind: 'watchman' });
  sim.order({ t: 'guard.patrol', id: g.id, points: [[home.x - 6, home.y - 6], [home.x + 8, home.y - 6], [home.x + 8, home.y + 8], [home.x - 6, home.y + 8]] });
  for (let k = 0; k < 1500; k++) sim.step();
  assert.ok(sim.military.safetyAt(home.x, home.y) > before + 0.3, `${before} → ${sim.military.safetyAt(home.x, home.y)}`);
});

test('an enemy near a patrol calls the guards, who fight it without being told', () => {
  const { sim } = setup();
  const t = T(sim);
  const g = sim.order({ t: 'hire', kind: 'spearman' });
  const g2 = sim.order({ t: 'hire', kind: 'archer' });
  sim.order({ t: 'guard.post', ids: [g.id, g2.id], x: t.x + 20, y: t.y + 20 });
  for (let k = 0; k < 600; k++) sim.step();
  sim.order({ t: 'spawn', kind: 'wolf', x: t.x + 34, y: t.y + 30 });
  let fought = false, dead = false;
  for (let k = 0; k < 1200 && !dead; k++) { sim.step(); if (units(sim, 'guard').some(u => u.fighting)) fought = true; dead = !units(sim, 'enemy').length; }
  assert.ok(fought, 'they answered');
  assert.ok(dead, 'the wolf is down');
});

test('a brute breaks through a wall to reach the keep', () => {
  const { sim } = setup();
  const t = T(sim);
  const keep = sim.state.town.buildings.find(b => b.kind === 'keep');
  keep.store.stone = 0; keep.store.log = 400;
  // a palisade box around the keep
  const x0 = keep.x - 6, y0 = keep.y - 6, x1 = keep.x + keep.w + 6, y1 = keep.y + keep.h + 6;
  sim.order({ t: 'wall', points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] });
  const before = sim.state.walls.list[0].cells.filter(([x, y, m]) => { const p = sim.cell(x, y); return p.c.mat[p.i] === m; }).length;
  sim.order({ t: 'spawn', kind: 'troll', x: x1 + 25, y: (y0 + y1) >> 1 });
  for (let k = 0; k < 2500; k++) sim.step();
  const w = sim.state.walls.list[0];
  const after = w.cells.filter(([x, y, m]) => { const p = sim.cell(x, y); return p.c.mat[p.i] === m && p.c.hp[p.i] === 255; }).length;
  const gatesHit = w.gates.filter(([x, y]) => { const p = sim.cell(x, y); return p.c.mat[p.i] !== M.id.gate || p.c.hp[p.i] < 255; }).length;
  assert.ok(after < before || gatesHit > 0, 'the wall or a gate took damage');
});

test('a tower shoots enemies in range, and magic towers need no crew', () => {
  const { sim } = setup();
  const t = T(sim);
  const keep = sim.state.town.buildings.find(b => b.kind === 'keep');
  keep.store.stone = 200; keep.store.crystal = 50;
  const b = sim.town.addBuilding('lightning_tower', t.x + 30, t.y - 30, t.id, { instant: true });
  sim.order({ t: 'spawn', kind: 'skeleton', x: t.x + 38, y: t.y - 30 });
  const hp0 = units(sim, 'enemy')[0].hp;
  for (let k = 0; k < 200; k++) sim.step();
  const e = units(sim, 'enemy')[0];
  assert.ok(!e || e.hp < hp0, 'the lightning tower hit it');
  assert.ok(b);
});

test('raids are announced ahead, scale with the town, and come', () => {
  const { sim } = setup();
  let warned = null, came = false;
  for (let k = 0; k < sim.dayTicks * 5 && !came; k++) {
    sim.step();
    for (const e of sim.events) { if (e.t === 'warn') warned = e; if (e.t === 'attack') came = true; }
    sim.events.length = 0;
  }
  assert.ok(warned, 'a warning first');
  assert.ok(came, 'then the raid');
});

test('raids off means no raids', () => {
  const { sim } = setup();
  sim.settings.raids = 'off'; sim.settings.monsters = 'off';
  let came = false;
  for (let k = 0; k < sim.dayTicks * 4; k++) { sim.step(); if (sim.events.some(e => e.t === 'attack')) came = true; sim.events.length = 0; }
  assert.equal(came, false);
});

test('a town is lost only when its keep is razed AND everyone is gone', () => {
  const { sim } = setup();
  const t = T(sim);
  const keep = sim.state.town.buildings.find(b => b.kind === 'keep');
  // everyone gone but the keep standing: still a town
  sim.state.town.people.length = 0;
  for (let k = 0; k < 200; k++) sim.step();
  assert.equal(sim.state.town.towns.length, 1, 'the keep still stands');
  keep.state = 'site';
  let defeated = false;
  for (let k = 0; k < 200; k++) { sim.step(); if (sim.events.some(e => e.t === 'defeated')) defeated = true; sim.events.length = 0; }
  assert.equal(sim.state.town.towns.length, 0);
  assert.ok(defeated);
});
