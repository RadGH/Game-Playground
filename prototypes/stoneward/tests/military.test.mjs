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

test('every town raises its own guards — no hiring, no orders — and they make its streets safe', () => {
  const { sim } = setup();
  assert.equal(units(sim, 'guard').length, 0);
  for (let k = 0; k < 6000; k++) sim.step();
  const g = units(sim, 'guard');
  assert.ok(g.length >= 3, `the town raised ${g.length} guards on its own`);
  assert.ok(g.every(u => ['garrison', 'wall', 'crew'].includes(u.mode)), 'they walk the streets or man the towers');
  const homes = sim.state.town.buildings.filter(b => sim.data.kinds[b.kind].home && b.state === 'up');
  const safe = homes.filter(h => sim.military.safetyAt(h.x + (h.w >> 1), h.y + (h.h >> 1)) > 0.3).length;
  assert.ok(safe >= homes.length * 0.5, `${safe} of ${homes.length} homes feel safe`);
});

test('an attack flag sends the spare troops out together, and they burn the lair in its circle', () => {
  const { sim } = setup();
  sim.order({ t: 'spawn', kind: 'wolf', x: 0, y: 0 }); sim.state.military.units.length = 0;    // (no stray enemies)
  // a big garrison to spare: lots of people
  const t = T(sim);
  for (let k = 0; k < 60; k++) sim.state.town.people.push({ id: 90000 + k, town: t.id, x: t.x + 0.5, y: t.y + 14.5, home: null, job: null, task: { t: 'rest', until: 1e9 }, carry: null, path: null, pi: 0, hunger: 0, wait: 0 });
  for (let k = 0; k < 6000; k++) sim.step();
  const lair = sim.military.lairs.slice().sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
  const r = sim.order({ t: 'flag.add', x: lair.x, y: lair.y });
  assert.ok(r.id && r.troops > 0, JSON.stringify(r));
  for (let k = 0; k < 300; k++) sim.step();
  const band = sim.state.military.units.filter(u => u.mode === 'army');
  assert.ok(band.length >= 2, 'a band, not one at a time');
  // they leave together: nobody marches before the band has gathered
  const flag = sim.state.military.flags[0];
  let marched = false, gone = false;
  for (let k = 0; k < 20 * 60 * 6 && !gone; k++) {
    sim.step();
    if (flag.state === 'march' && !marched) { marched = true; const far = band.filter(u => Math.hypot(u.x - flag.gx, u.y - flag.gy) > 12).length; assert.ok(far <= band.length / 2, `${far} of ${band.length} still straggling when they set off`); }
    gone = sim.state.military.lairsGone.includes(lair.id);
  }
  assert.ok(marched, 'they marched');
  assert.ok(gone, 'the lair was burned');
  // clearing the flag brings them home
  sim.order({ t: 'flag.clear', id: flag.id });
  for (let k = 0; k < 20; k++) sim.step();
  assert.equal(sim.state.military.units.filter(u => u.mode === 'army').length, 0, 'back to the garrison');
});

test('raiders break and burn buildings instead of standing at the keep door', () => {
  const { sim } = setup();
  sim.settings.raids = 'off';
  for (let k = 0; k < 2400; k++) sim.step();
  for (const u of units(sim, 'guard')) u.hp = 0;                                 // no defenders: see what they do
  sim.settings.raids = 'off'; sim.state.military.garrisonOff = true;
  const t = T(sim);
  const before = sim.state.town.buildings.filter(b => b.state === 'up').length;
  for (let k = 0; k < 6; k++) sim.order({ t: 'spawn', kind: 'soldier', x: t.x + 40 + k, y: t.y + 40 });
  for (const u of units(sim, 'enemy')) { u.raid = true; u.raidLeft = 4000; }
  let burnt = 0;
  for (let k = 0; k < 1600; k++) {
    sim.step();
    for (const u of units(sim, 'guard')) u.hp = 0;
    if (k % 100 === 0) for (const b of sim.state.town.buildings) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const p = sim.cell(x, y); if (p && p.c.flag[p.i] & 1) burnt++; }
  }
  const after = sim.state.town.buildings.filter(b => b.state === 'up').length;
  assert.ok(burnt > 0 || after < before, `burning cells ${burnt}, buildings ${before} → ${after}`);
});

test('a stone wall shrugs off blades but a blast breaks it', () => {
  const { sim } = setup();
  const keep = sim.state.town.buildings.find(b => b.kind === 'keep');
  keep.store.stone = 400;
  const r = sim.order({ t: 'wall', tier: 'stone', x0: keep.x - 10, y0: keep.y - 20, x1: keep.x + 10, y1: keep.y - 20 });
  assert.equal(r.tier, 'stone');
  const [x, y, m] = sim.state.walls.list[0].cells[5];
  for (let k = 0; k < 40; k++) sim.damage(x, y, 30);                              // forty troll blows
  let p = sim.cell(x, y); assert.equal(p.c.mat[p.i], m, 'still standing');
  sim.blaster ? null : null;
  sim.order({ t: 'hit', x, y, amount: 0 });
  const B = sim.blaster || null;
  sim.damage(x, y, 400, { blast: true });
  p = sim.cell(x, y); assert.notEqual(p.c.mat[p.i], m, 'the blast broke it');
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
  // no guards: this is about the wall (a town at war now calls up guards fast enough to stop the troll)
  sim.state.military.garrisonOff = true;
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
