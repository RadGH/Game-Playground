// Girderfall physics, through the real Jolt build (vendor/jolt) in node: joints that hold, bend and break, parts that
// break up, glass, charges, the cutter, ropes and winches, the crane, and the same plan giving the same result.
//   node --test prototypes/girderfall/tests/sim.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, materials } from './helpers.mjs';

const site = parts => ({ buildings: [{ id: 'b', modules: [{ kind: 'parts', parts }] }], watch: [{ building: 'b', line: 1 }] });
const wakeAll = sim => { for (const pc of sim.state.pieces.values()) sim.wake(pc.id); };
const count = (events, type) => events.filter(e => e.type === type).length;

test('a part that pushes down on its joint never breaks it; one that hangs breaks it when it is heavy enough', async () => {
  // a concrete post with a block on top (pushing) and, on an arm, a block hanging below (pulling)
  const build = hung => site([{ m: 'concrete', at: [0, 2, 0], size: [1, 4, 1] }, { m: 'concrete', at: [0, 5, 0], size: [3, 2, 3] }, { m: 'concrete', at: [2.5, 5.5, 0], size: [2, 1, 1] }, { m: 'concrete', at: [3, 4.5, 0], size: [1, 1, 1], ...hung }]);
  const light = await newSim(); light.load(build({})); wakeAll(light); run(light, 3);
  assert.equal(light.counts.breaks, 0, 'forty tonnes resting on the post and a light block hanging: nothing breaks');
  light.destroy();
  const heavy = await newSim({ strength: 0.004 }); heavy.load(build({})); wakeAll(heavy); run(heavy, 3);
  assert.ok(heavy.counts.breaks >= 1, 'with joints made very weak the hanging block drops');
  const hungFell = [...heavy.state.pieces.values()].some(p => p.home && p.home[1] === 4.5 && heavy.pieceAt(p.id).at[1] < 2);
  const topStays = [...heavy.state.pieces.values()].some(p => p.home && p.home[1] === 5 && Math.abs(heavy.pieceAt(p.id).at[1] - 5) < 0.3);
  assert.ok(hungFell && topStays, 'the hanging block fell, the block resting on the post stayed');
  heavy.destroy();
});

test('steel bends and stays bent; concrete only breaks', async () => {
  // a long steel arm out from a steel post, a heavy steel block on its end
  const arm = m => site([{ m, at: [0, 1.2, 0], size: [0.5, 2.4, 0.5], tag: 'column' }, { m, at: [3.25, 2.2, 0], size: [6, 0.4, 0.4], tag: 'beam' }, { m: 'steel', at: [5.75, 2.9, 0], size: [1, 1, 1], tag: 'block' }]);
  const steel = await newSim({ strength: 0.12 }); steel.load(arm('steel')); wakeAll(steel); steel.drain(); run(steel, 4);
  const ev = steel.drain(), bends = ev.filter(e => e.type === 'bend');
  assert.ok(count(ev, 'yield') >= 1 && bends.length >= 1, 'the joint at the post yields and reports its bend');
  assert.ok(bends[bends.length - 1].angle > 0.08, `it bent by ${bends[bends.length - 1].angle.toFixed(2)} rad`);
  const tip = [...steel.state.pieces.values()].find(p => p.tag === 'beam');
  run(steel, 3); const y1 = steel.pieceAt(tip.id).at[1]; run(steel, 2);
  assert.ok(y1 < 1.9, 'the arm sags until its end rests on the ground'); assert.ok(Math.abs(steel.pieceAt(tip.id).at[1] - y1) < 0.2, 'and stays bent (it does not spring back)'); assert.ok(steel.state.pieces.get(tip.id).joints.size >= 1, 'still joined to its post');
  steel.destroy();
  const conc = await newSim({ strength: 0.01 }); conc.load(arm('concrete')); wakeAll(conc); conc.drain(); run(conc, 4);
  const ce = conc.drain();
  assert.equal(count(ce, 'yield') + count(ce, 'bend'), 0, 'concrete never bends'); assert.ok(conc.counts.breaks >= 1, 'it snaps');
  conc.destroy();
});

test('a charge breaks brick into chunks and shatters the window beside it; on steel it only bends', async () => {
  const sim = await newSim();
  sim.load({ buildings: [{ id: 'h', modules: [{ kind: 'house', size: [5, 4], storeys: 1, height: 2.8 }] }, { id: 's', modules: [{ kind: 'frame', at: [20, 0], bays: [1, 1], storeys: 2, skin: 'glass' }] }], watch: [] });
  sim.drain();
  const wall = sim.findPart('h', (pc, h) => pc.tag === 'wall' && h[1] < 1.5)[0], before = sim.counts.pieces;
  sim.act({ type: 'place', tool: 'charge', piece: wall.id, at: wall.home });
  assert.equal(sim.extras().charges.length, 1); assert.equal(sim.act({ type: 'detonate' }), 1);
  run(sim, 0.3);
  const ev = sim.drain();
  assert.equal(count(ev, 'boom'), 1); // (since R1 what lies right at the charge goes to dust, a real hole: chunks remain round it, the wall part is gone)
  assert.ok(count(ev, 'fracture') >= 1 && !sim.state.pieces.has(wall.id) && count(ev, 'crumble') + sim.counts.chunks >= 2, 'the wall is broken up');
  assert.ok(count(ev, 'shatter') >= 1, 'a window went with it'); assert.equal(sim.extras().charges.length, 0);
  const col = sim.findPart('s', (pc, h) => pc.tag === 'column' && h[1] < 2)[0], parts = sim.counts.pieces;
  sim.act({ type: 'place', tool: 'charge', piece: col.id, at: col.home }); sim.act({ type: 'detonate' }); run(sim, 0.5);
  const e2 = sim.drain();
  assert.ok(count(e2, 'yield') >= 1 && count(e2, 'fracture') === 0, 'steel yields, it is not broken up'); assert.ok(sim.state.pieces.has(col.id), 'the column is still one part');
  assert.ok(count(e2, 'shatter') >= 4, 'the blast took the glass round it');
  sim.destroy();
});

test('a fuse delays a charge; a charge can be taken off before it is lit, not after', async () => {
  const sim = await newSim(); sim.load(site([{ m: 'brick', at: [0, 1, 0], size: [2, 2, 0.4] }, { m: 'brick', at: [6, 1, 0], size: [2, 2, 0.4] }])); sim.drain();
  const [a, b] = [...sim.state.pieces.values()];
  const c1 = sim.act({ type: 'place', tool: 'charge', piece: a.id, at: a.home }), c2 = sim.act({ type: 'place', tool: 'charge', piece: b.id, at: b.home }), c3 = sim.act({ type: 'place', tool: 'charge', piece: b.id, at: b.home });
  assert.deepEqual(sim.act({ type: 'unplace', id: c3 }), ['charge']); assert.equal(sim.act({ type: 'delay', id: c2, delay: 1.5 }), true);
  sim.act({ type: 'detonate' }); assert.equal(sim.act({ type: 'unplace', id: c2 }), false, 'a lit charge stays');
  run(sim, 0.5); assert.equal(count(sim.drain(), 'boom'), 1, 'the first went at once'); assert.equal(sim.extras().charges.length, 1); assert.ok(c1 > 0);
  run(sim, 1.3); assert.equal(count(sim.drain(), 'boom'), 1, 'the second after its fuse');
  sim.destroy();
});

test('the cutter slices a steel column in two and the floor above comes down', async () => {
  const sim = await newSim(); sim.load({ buildings: [{ id: 's', modules: [{ kind: 'frame', bays: [1, 1], storeys: 2, skin: 'glass' }] }], watch: [{ building: 's', line: 4 }] }); sim.drain();
  const cols = sim.findPart('s', (pc, h) => pc.tag === 'column' && h[1] < 2), n = sim.counts.pieces, top0 = sim.stats().s.top;
  for (const c of cols) sim.act({ type: 'place', tool: 'cutter', piece: c.id, at: c.home });
  sim.act({ type: 'detonate' }); run(sim, 0.2);
  const ev = sim.drain();
  assert.equal(count(ev, 'cut'), 4); assert.equal(sim.counts.pieces, n + 4, 'four columns became eight stubs');
  assert.ok(!sim.state.pieces.has(cols[0].id));
  run(sim, 5);
  assert.ok(sim.stats().s.top < top0 - 2, `the frame dropped (${top0.toFixed(1)} m -> ${sim.stats().s.top.toFixed(1)} m)`); assert.ok(sim.counts.shatters === 8, 'every pane broke as the frame moved');
  sim.destroy();
});

test('glass shatters when something flies through it', async () => {
  const sim = await newSim();
  sim.load({ buildings: [{ id: 's', modules: [{ kind: 'frame', bays: [1, 1], storeys: 1, skin: 'glass', dress: false }] }], loose: [{ id: 'shot', m: 'steel', size: [0.5, 0.5, 0.5], at: [-6, 1.5, 2], mass: 200 }], watch: [] }); sim.drain();
  const shot = [...sim.state.pieces.values()].find(p => p.name === 'shot');
  sim.wake(shot.id); shot.body.SetUserData(shot.id);
  const J = sim.state; run(sim, 0.05); assert.equal(sim.counts.shatters, 0);
  // throw it at the pane on the -x face
  const { jolt } = await import('./helpers.mjs'), JJ = await jolt(), v = new JJ.Vec3(14, 2.5, 0); shot.body.SetLinearVelocity(v); JJ.destroy(v);
  run(sim, 0.8);
  const hit = sim.drain().filter(e => e.type === 'shatter');
  assert.ok(hit.length >= 1 && hit[0].hit, 'the pane it flew through broke, from where it was hit'); assert.ok(J.pieces.has(shot.id));
  sim.destroy();
});

test('a rope holds, a winch pulls with a limited pull, and a cut lets go', async () => {
  const sim = await newSim();
  sim.load({ buildings: [], loose: [{ id: 'w', m: 'steel', size: [1, 1, 1], at: [0, 6, 0], mass: 2000 }], watch: [] }); sim.drain();
  const w = [...sim.state.pieces.values()][0];
  const id = sim.act({ type: 'rope', a: { at: [0, 12, 0] }, b: { piece: w.id, at: [0, 6.5, 0] }, slack: 0 });
  assert.equal(id, 0, 'a rope end in mid-air has nothing to hold: both ends need a part or the ground');
  const post = await newSim();
  post.load({ buildings: [{ id: 'g', strength: 20, modules: [{ kind: 'parts', parts: [{ m: 'steel', at: [0, 5, 0], size: [0.6, 10, 0.6], tag: 'column' }, { m: 'steel', at: [2.3, 9.7, 0], size: [4, 0.6, 0.6], tag: 'beam' }] }] }], loose: [{ id: 'w', m: 'steel', size: [1, 1, 1], at: [4, 4, 0], mass: 2000 }], watch: [] }); post.drain();
  const wt = [...post.state.pieces.values()].find(p => p.name === 'w');
  const rope = post.act({ type: 'rope', a: { at: [4, 9.5, 0] }, b: { piece: wt.id, at: [4, 4.5, 0] }, slack: 0 });
  assert.ok(rope > 0); post.wake(wt.id); run(post, 2);
  let r = post.extras().ropes.find(x => x.id === rope);
  assert.ok(Math.abs(post.pieceAt(wt.id).at[1] - 4) < 0.3, 'the weight hangs where it was'); assert.ok(Math.abs(r.tension - 2000 * 9.81) < 4000, `the rope carries its weight (${r.tension} N)`);
  const len0 = r.len; post.act({ type: 'winch', id: rope, dir: -1 }); run(post, 1.5); post.act({ type: 'winch', id: rope, dir: 0 });
  r = post.extras().ropes.find(x => x.id === rope);
  assert.ok(r.len < len0 - 2 && post.pieceAt(wt.id).at[1] > 5.5, 'the winch lifted it'); assert.equal(post.act({ type: 'unrope', id: rope }), false, 'a rope that has been used cannot be taken back');
  assert.equal(post.act({ type: 'cut', id: rope }), true); run(post, 1.5);
  assert.ok(post.pieceAt(wt.id).at[1] < 1.2, 'cut: it falls'); assert.equal(post.extras().ropes.length, 0); assert.ok(post.drain().some(e => e.type === 'ropeCut'));
  sim.destroy(); post.destroy();
});

test('the crane turns, the ball swings after it, and can be dropped', async () => {
  const sim = await newSim(); sim.load({ buildings: [], cranes: [{ id: 'c', at: [0, 0], height: 20, reach: 12, angle: 0, rope: 12 }], watch: [] }); sim.drain();
  const ball = [...sim.state.pieces.values()].find(p => p.kind === 'ball'), x0 = sim.pieceAt(ball.id).at;
  assert.ok(Math.abs(x0[0] - 12) < 0.1 && x0[1] < 9);
  sim.act({ type: 'crane', id: 'c', slew: 1 }); run(sim, 2); sim.act({ type: 'crane', id: 'c', slew: 0 });
  const c = sim.extras().cranes[0], p = sim.pieceAt(ball.id).at;
  assert.ok(c.angle > 0.5 && c.ran > 1.9, `turned ${c.angle.toFixed(2)} rad in ${c.ran.toFixed(1)} s`); assert.ok(p[2] > 3, 'the ball followed'); assert.ok(Math.hypot(p[0], p[2]) < 12 + 8, 'on its rope');
  sim.act({ type: 'crane', id: 'c', hoist: -1 }); run(sim, 1); sim.act({ type: 'crane', id: 'c', hoist: 0 }); assert.ok(sim.extras().cranes[0].rope < 12 - 1.5, 'the rope winds in');
  assert.equal(sim.act({ type: 'drop', id: 'c' }), true); run(sim, 3);
  assert.ok(sim.pieceAt(ball.id).at[1] < 1.3 && sim.extras().cranes[0].dropped, 'the ball is on the ground');
  sim.destroy();
});

test('the same plan gives the same collapse', async () => {
  const once = async () => {
    const sim = await newSim(); sim.load({ buildings: [{ id: 's', modules: [{ kind: 'frame', bays: [2, 1], storeys: 4, skin: 'glass' }] }], watch: [{ building: 's', line: 5 }] });
    for (const c of sim.findPart('s', (pc, h) => pc.tag === 'column' && h[1] < 2 && h[0] < 5)) sim.act({ type: 'place', tool: 'cutter', piece: c.id, at: c.home });
    sim.act({ type: 'detonate' }); run(sim, 6);
    const out = { stats: sim.stats().s, counts: sim.counts }; sim.destroy(); return out;
  };
  assert.deepEqual(await once(), await once());
});

test('knobs are read: weaker joints break sooner, gravity pulls harder', async () => {
  const drop = async over => { const sim = await newSim(over); sim.load({ buildings: [{ id: 's', modules: [{ kind: 'stack', side: 2.4, thick: 0.5, course: 1.2, height: 9.6 }] }], watch: [{ building: 's', line: 3 }] }); const foot = sim.findPart('s', (pc, h) => h[1] < 1.3).sort((a, b) => b.home[0] - a.home[0])[0]; sim.act({ type: 'place', tool: 'charge', piece: foot.id, at: foot.home }); sim.act({ type: 'detonate' }); run(sim, over.secs || 1.2); const o = { breaks: sim.counts.breaks, top: sim.stats().s.top }; sim.destroy(); return o; };
  // (timed while it is still falling: since R1 the charge leaves a real hole, so after 2.5 s both are already down)
  const normal = await drop({ secs: 1.2 }), heavy = await drop({ gravity: 19, secs: 1.2 }), long = await drop({ secs: 6 }), strong = await drop({ strength: 30, secs: 6 });
  assert.ok(strong.breaks < long.breaks, `stronger joints: ${strong.breaks} breaks against ${long.breaks}`);
  assert.ok(heavy.top < normal.top - 0.3, 'under double gravity it is further down after the same time');
  assert.ok(materials.steel.yield > 0);
});

test('tuning changed between jobs reaches the next job (the worker keeps one sim)', async () => {
  const { tuning: base, tools: tl, jolt } = await import('./helpers.mjs'), { createSim } = await import('../js/sim/sim.js');
  const cfg = { materials, tools: tl, tuning: { ...base } }, sim = createSim(await jolt(), cfg), fall = () => { sim.load({ buildings: [], loose: [{ id: 'w', m: 'steel', size: [1, 1, 1], at: [0, 30, 0] }], watch: [] }); const w = [...sim.state.pieces.values()][0]; sim.wake(w.id); run(sim, 1); return sim.pieceAt(w.id).at[1]; };
  const y1 = fall(); Object.assign(cfg.tuning, { gravity: 19 }); const y2 = fall();
  assert.ok(y2 < y1 - 3, `it fell further under the new gravity (${y1.toFixed(1)} m then ${y2.toFixed(1)} m)`);
  sim.destroy();
});
