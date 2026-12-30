// R7 (owner 2026-12-30): the wrecking balls go through walls, the ball crane finds its own way to a target, the cannon.
//   node --test prototypes/girderfall/tests/r7.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, jobs, playJob } from './helpers.mjs';
const speed = pc => { const v = pc.body.GetLinearVelocity(); return Math.hypot(v.GetX(), v.GetY(), v.GetZ()); };
const house = (at, wall = 'brick') => ({ id: 'h', name: 'the house', role: 'target', strength: 0.8, modules: [{ kind: 'house', at, size: [8, 7], storeys: 2, height: 3, wall, floor: 'wood', roof: 'wood', pitch: 1.6, panel: 2.2 }] });

test('a swung ball goes through a brick wall and keeps most of its speed', async () => {
  const sim = await newSim(); sim.load({ buildings: [house([4, -3.5])], cranes: [{ id: 'c', at: [2, -13], height: 21, reach: 14, maxReach: 20, angle: 0, rope: 12, ball: 2.1, mass: 8000 }] }); sim.drain();
  const ball = [...sim.state.pieces.values()].find(p => p.kind === 'ball'); assert.ok(sim.act({ type: 'craneSwing', id: 'c', at: [4, 2.4, 0], normal: [-1, 0, 0], power: 1 }), sim.why);
  let before = 0, after = 0, deep = -99; const events = [];
  for (let i = 0; i < 60 * 25; i++) { sim.step(); events.push(...sim.drain()); const c = sim.extras().cranes[0], x = sim.pieceAt(ball.id).at[0]; if (c.phase !== 'swing') continue; const v = speed(ball); if (x < 2.6) before = Math.max(before, v); if (x > 5.2 && !after) after = v; deep = Math.max(deep, x); }
  assert.ok(before > 11, `it arrives at ${before.toFixed(1)} m/s`); assert.ok(after > before * 0.6, `${after.toFixed(1)} of ${before.toFixed(1)} m/s left behind the front wall`); assert.ok(deep > 8, `it reaches ${(deep - 4).toFixed(1)} m into the house`);
  assert.ok(events.some(e => e.type === 'smash' && e.power > 0 && e.m), 'and says so (sound, shake)'); sim.destroy();
});

const yard = () => ({ buildings: [house([14, -3.5])], vehicles: [{ id: 'ball', kind: 'crawler', at: [-14, 9], angle: 90 }] });
test('a ball crane sent at a target turns, drives up and hits it', async () => {
  const sim = await newSim(); sim.load(yard()); sim.drain(); assert.ok(sim.act({ type: 'vact', id: 'ball', action: 'swing', at: [14, 2, 0], power: 1 }), sim.why);
  assert.equal(sim.extras().vehicles[0].phase, 'drive'); let hit = 0;
  for (let i = 0; i < 60 * 25 && !hit; i++) { sim.step(); if (sim.drain().some(e => e.type === 'smash')) hit = i / 60; }
  assert.ok(hit > 1 && hit < 22, `the first hit after ${hit.toFixed(1)} s`); sim.destroy();
});
test('the player takes the ball crane back by driving', async () => {
  const sim = await newSim(); sim.load(yard()); sim.act({ type: 'vact', id: 'ball', action: 'swing', at: [14, 2, 0], power: 1 }); run(sim, 1);
  sim.act({ type: 'drive', id: 'ball', throttle: -1, steer: 0 }); run(sim, 0.2); assert.notEqual(sim.extras().vehicles[0].phase, 'drive'); sim.destroy();
});

test('the cannon: it hits what was tapped, breaks a column and panes, and its ball is taken away', async () => {
  const job = jobs.find(j => j.id === 'glasstower'), sim = await newSim(); sim.load(job.site); sim.drain();
  const col = sim.findPart('glass', (pc, h) => pc.tag === 'column' && h[1] > 6 && h[1] < 9 && h[0] > 3 && h[2] > 3)[0], at = [...col.home];
  assert.ok(sim.act({ type: 'fire', at, from: [at[0] + 30, at[1] + 6, at[2] + 20] })); const events = []; run(sim, 2, () => events.push(...sim.drain()));
  assert.ok(events.some(e => e.type === 'fire')); assert.ok(events.some(e => e.type === 'shatter'), 'glass breaks'); assert.ok(!sim.pieceAt(col.id) || events.some(e => e.type === 'smash'), 'the column it was aimed at breaks');
  run(sim, 7); assert.ok(![...sim.state.pieces.values()].some(p => p.tag === 'shot'), 'the ball is gone'); assert.equal(sim.act({ type: 'fire', at: [0, 0, 0], from: [0, 0, 0] }), false); sim.destroy();
});
test('the cannon is paid for and counted', async () => {
  const job = jobs.find(j => j.id === 'glass-needle'), r = await playJob(job, g => { g.fire([2.6, 1.5, 2.6], [0, 0, 1], 0.2); }, { maxSeconds: 3 });
  assert.equal(r.spent, 150); assert.equal(r.used.cannon, 1);
});

// ---- R9 (owner 2026-12-30: the hull's bilge bars were turned the wrong way and "don't actually connect")
import { openJoints } from '../tools/check-gaps.mjs';
import { jobs as allJobs } from './helpers.mjs';
test('no turned part hangs in the air: it really meets at least one thing it is joined to', () => {
  const sleeved = new Set(['gallery']);                                // (a conveyor's sections meet through a drawn sleeve)
  const bad = allJobs.flatMap(j => j.site.buildings.flatMap(b => openJoints(b, 0.3).loose.filter(p => !sleeved.has(p.tag)).map(p => `${j.id}/${b.id}: ${p.tag} at ${p.at.map(v => v.toFixed(1))}`)));
  assert.deepEqual(bad, []);
});

test('a rusty ship stands firm on her blocks, and breaks up when they are blown out', async () => {
  const job = allJobs.find(j => j.id === 'ship-hull'); let sim;
  const r = await playJob(job, g => { for (const c of g.parts('hull', (pc, h) => pc.tag === 'crib' && h[1] > 1.8)) g.place('charge', c); g.detonate(); }, { onSim: q => { sim = q; const step = q.step; q.step = (...a) => { const x = step(...a); q.peak = q.state.counts.breaks; return x; }; } });
  assert.equal(r.won, true); assert.equal(r.stars, 3, 'four charges are enough for three stars'); assert.ok(sim.peak > 120, `she breaks up (${sim.peak} joints)`);
});

// ---- R10 (owner 2026-12-30, Headframe with all its feet cut: "thing floats lol", "the ball on top also goes crazy and spins around")
import { expandBuilding, gap } from '../js/rules/blueprint.js';
test('nothing is tied to anything through the air', () => {
  const bad = [];
  for (const j of allJobs) for (const def of j.site.buildings) {
    const b = expandBuilding(def);
    for (const t of b.joints) { if (t.b < 0) continue; const p = b.parts[t.a], q = b.parts[t.b]; if (!p.rot && !q.rot) continue; const g = gap(p, q); if (g > 1.1) bad.push(`${j.id}/${b.id} ${p.tag}-${q.tag} ${g.toFixed(1)} m`); }
  }
  assert.deepEqual(bad, []);
});
for (const order of ['leg first', 'leg last', 'all at once']) test(`the headframe falls when its five feet are cut, ${order}`, async () => {
  const job = { ...allJobs.find(j => j.id === 'mine-head'), budget: 1e6 }; let spin = 0, drop = 0;
  await playJob(job, g => {
    const S = g.sim.state, cols = g.parts('head', (pc, h) => pc.tag === 'column' && pc.storey === 0), leg = g.parts('head', pc => pc.tag === 'leg')[0], up = g.parts('head', (pc, h) => pc.tag === 'column' && pc.storey === 1);
    const cutLeg = () => g.place('cutter', leg, [leg.home[0] + (8 - leg.home[1]) * 9 / 24, 8, 0]), cutCols = () => { for (const c of cols) g.place('cutter', c, [c.home[0], 1.5, c.home[2]]); };
    if (order !== 'leg last') cutLeg(); else cutCols(); if (order !== 'all at once') { g.detonate(); run(g.sim, 5); } if (order === 'leg last') cutLeg(); else cutCols(); g.detonate();
    let fast = 0; for (let i = 0; i < 180; i++) { g.sim.step(); let w = 0; for (const p of S.pieces.values()) if (p.tag === 'wheel') w = Math.max(w, p.body.GetAngularVelocity().Length()); if (w > 25) fast++; }
    spin = fast; drop = Math.max(...up.filter(p => S.pieces.has(p.id)).map(p => g.sim.pieceAt(p.id).at[1] - p.home[1]));
  }, { maxSeconds: 0.5 });
  assert.ok(drop < -1.5, `the tower came down (${drop.toFixed(1)} m)`); assert.ok(spin < 20, `its wheels do not whip round (${spin} steps)`);
});
