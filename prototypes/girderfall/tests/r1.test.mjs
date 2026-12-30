// R1 (owner 12-24: "it only cut some of them but not all and wasted charges"): a charge that fires does its job, a
// charge that cannot is not paid for, and several can be placed at once as one group.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, jobs, playJob, tools, tuning } from './helpers.mjs';
import { cutInTwo } from '../js/rules/fracture.js';
import { createKit } from '../js/rules/goals.js';

const count = (ev, type) => ev.filter(e => e.type === type).length;
const office = jobs.find(j => j.id === 'office');
const free = level => ({ ...level, budget: 1e6, tools: { cutter: 99, charge: 99 } });

test('a cut anywhere along a part leaves two real halves', () => {
  for (const size of [[0.4, 3, 0.4], [5, 0.3, 0.3], [0.4, 1.1, 0.4], [0.3, 0.3, 0.7]]) for (const where of [-0.5, -0.4, -0.2, 0, 0.33, 0.5]) {
    const { axis, pieces } = cutInTwo(size, where);
    for (const p of pieces) assert.ok(p.size[axis] >= 0.08, `size ${size} cut at ${where}: a half of ${p.size[axis]}`);
    assert.ok(pieces[0].size[axis] + pieces[1].size[axis] <= size[axis] + 1e-9);
  }
});

test('the bug: cutters stuck near the foot or the head of a column cut it all the same (every one fires, every one cuts)', async () => {
  for (const off of [-1.4, -1.0, 0.9, 1.4]) {
    const r = await playJob(free(office), g => {
      const cols = g.parts('office', (pc, h) => pc.tag === 'column' && h[1] < 2);
      for (const c of cols) g.place('cutter', c, [c.home[0] + 0.21, c.home[1] + off, c.home[2]]);
      g.detonate(); g.wait(0.2); g.refunds();
      assert.equal(count(g.events, 'boom'), cols.length, 'every cutter fired');
      assert.equal(count(g.events, 'cut'), cols.length, `every column was cut (cutters ${off} m from the middle)`);
    }, { maxSeconds: 1 });
    assert.equal(r.spent, 12 * tools.cutter.price);
  }
});

test('a second cutter on the same part is refused, with the reason, and costs nothing', async () => {
  const sim = await newSim(); sim.load({ buildings: [{ id: 's', modules: [{ kind: 'frame', bays: [1, 1], storeys: 2 }] }] }); sim.drain();
  const col = sim.findPart('s', (pc, h) => pc.tag === 'column' && h[1] < 2)[0];
  assert.ok(sim.act({ type: 'place', tool: 'cutter', piece: col.id, at: col.home }) > 0);
  assert.equal(sim.act({ type: 'place', tool: 'cutter', piece: col.id, at: [col.home[0], col.home[1] + 1, col.home[2]] }), 0);
  assert.match(sim.why, /already has a cutter/);
  assert.equal(sim.extras().charges.length, 1);
  sim.destroy();
});

test('a whole floor of columns in one go: one group, one fuse, one take-off; and it brings the floor down', async () => {
  const r = await playJob(free(office), g => {
    const col = g.parts('office', (pc, h) => pc.tag === 'column' && h[1] < 2)[0];
    const ids = g.floor('cutter', col);
    assert.equal(ids.length, 12, 'every ground-floor column of the office');
    const ex = g.sim.extras().charges; assert.ok(ex[0].group > 0 && ex.every(c => c.group === ex[0].group), 'one group');
    g.delay(ids[3], 1.5); assert.ok(g.sim.extras().charges.every(c => c.delay === 1.5), 'the fuse is the whole group\'s');
    // taken off together, every one handed back
    const kinds = g.sim.act({ type: 'unplace', id: ids[5] }); assert.equal(kinds.length, 12); for (const k of kinds) g.kit.refund(k);
    assert.equal(g.kit.spent, 0); assert.equal(g.sim.extras().charges.length, 0);
    assert.equal(g.floor('cutter', col).length, 12);
    g.detonate();
  });
  assert.equal(count(r.events, 'cut'), 12, 'all twelve cut');
  assert.ok(r.stats.office.standing < 0.2, `and the office has dropped (${r.stats.office.standing} of it still where it was built)`);
});

test('a line of cutters stops at what the kit holds: the rest is not placed and not paid for', async () => {
  const r = await playJob({ ...office, budget: 1e6, tools: { cutter: 5 } }, g => {
    const cols = g.parts('office', (pc, h) => pc.tag === 'column' && h[1] < 2);
    assert.equal(g.placeMany('cutter', cols).length, 5); assert.equal(g.kit.spent, 5 * tools.cutter.price);
  }, { maxSeconds: 0.5 });
  assert.equal(r.spent, 5 * tools.cutter.price);
});

test('a cutter whose part is gone before it fires is handed back (never a paid charge that did nothing)', async () => {
  const sim = await newSim(), kit = createKit({ budget: 5000, tools: { cutter: 2, charge: 2 } }, tools);
  sim.load({ buildings: [{ id: 'b', modules: [{ kind: 'parts', parts: [{ m: 'brick', at: [0, 0.2, 0], size: [0.4, 0.4, 0.4] }] }] }] }); sim.drain();
  const pc = [...sim.state.pieces.values()][0];
  kit.take('cutter'); const cut = sim.act({ type: 'place', tool: 'cutter', piece: pc.id, at: pc.home }); sim.act({ type: 'delay', id: cut, delay: 2 });
  kit.take('charge'); sim.act({ type: 'place', tool: 'charge', piece: pc.id, at: pc.home });
  sim.act({ type: 'detonate' }); run(sim, 3);
  const ev = sim.drain(), back = ev.filter(e => e.type === 'unplaced' && e.refund);
  assert.equal(count(ev, 'boom'), 1, 'only the charge fired'); assert.equal(back.length, 1); assert.equal(back[0].refund, 'cutter');
  for (const e of back) kit.refund(e.refund);
  assert.equal(kit.spent, tools.charge.price); assert.equal(kit.counts.cutter, 2);
  sim.destroy();
});

test('a cutter on a part too short to slice still cuts it loose', async () => {
  const sim = await newSim();
  sim.load({ buildings: [{ id: 'b', modules: [{ kind: 'parts', parts: [{ m: 'steel', at: [0, 1, 0], size: [0.3, 2, 0.3], tag: 'column' }, { m: 'steel', at: [0, 2.15, 0], size: [0.3, 0.3, 0.3] }, { m: 'steel', at: [0, 3.3, 0], size: [0.3, 2, 0.3], tag: 'column' }] }] }] }); sim.drain();
  const stub = [...sim.state.pieces.values()].find(p => p.size[1] < 1);
  assert.ok(stub.joints.size >= 2);
  sim.act({ type: 'place', tool: 'cutter', piece: stub.id, at: stub.home }); sim.act({ type: 'detonate' }); run(sim, 0.1);
  assert.equal(count(sim.drain(), 'cut'), 1); assert.equal(stub.joints.size, 0, 'it holds nothing any more');
  sim.destroy();
});

// ---- the wrecking ball (owner: "very hard to control and swings wildly")
import { swingPlan, arcPoint, POWERS } from '../js/rules/crane.js';
const craneSite = (buildings = []) => ({ buildings, cranes: [{ id: 'c', at: [0, 0], height: 20, reach: 12, maxReach: 16, angle: 0, rope: 12, ball: 2.1, mass: 8000 }], watch: [] });
const sway = (sim, ball) => { const c = sim.extras().cranes[0], p = sim.pieceAt(ball.id).at; return Math.hypot(p[0] - c.tip[0], p[2] - c.tip[2]); };

test('turning the crane never whips the ball about: it stays under the hook and is still soon after', async () => {
  const sim = await newSim(); sim.load(craneSite()); sim.drain();
  const ball = [...sim.state.pieces.values()].find(p => p.kind === 'ball'); let worst = 0;
  for (const [slew, trolley, secs] of [[1, 0, 3], [-1, 0, 1.5], [1, -1, 2], [0, 1, 1.5], [-1, 1, 2.5]]) { sim.act({ type: 'crane', id: 'c', slew, trolley }); run(sim, secs, () => { worst = Math.max(worst, sway(sim, ball)); }); }
  sim.act({ type: 'crane', id: 'c', slew: 0, trolley: 0 });
  assert.ok(worst < 1.6, `the ball swung ${worst.toFixed(2)} m out from under the hook at worst`);
  let after = 0; run(sim, 2.5, i => { if (i > 90) after = Math.max(after, sway(sim, ball)); });
  assert.ok(after < 0.35, `${after.toFixed(2)} m of sway left 1.5 s after letting go`);
  sim.destroy();
});

test('an aimed swing goes through the point aimed at, at the planned speed, and never wider than it was pulled back', async () => {
  for (const [target, normal, P] of [[[8, 5, 6], [0, 0, 1], POWERS[2]], [[-9, 3, 4], [-1, 0, 0], POWERS[1]], [[6, 8, -9], [0, 1, 0], POWERS[0]]]) {
    const sim = await newSim(); sim.load(craneSite()); sim.drain();
    const ball = [...sim.state.pieces.values()].find(p => p.kind === 'ball'), def = { at: [0, 0], height: 20, reach: 16, near: 4, ball: 2.1 }, plan = swingPlan(def, target, normal, P.power, 9.81 * (tuning.ballFall ?? 1));
    assert.ok(plan.ok); assert.equal(sim.act({ type: 'craneSwing', id: 'c', at: target, normal, power: P.power }), true);
    let near = 9, fast = 0, wide = 0, phases = new Set(), done = false;
    for (let i = 0; i < 60 * 40 && !done; i++) {
      sim.step(); const c = sim.extras().cranes[0], p = sim.pieceAt(ball.id).at; phases.add(c.phase);
      if (c.phase === 'swing' || c.phase === 'settle') { const v = sim.state.pieces.get(ball.id).body.GetLinearVelocity(), sp = Math.hypot(v.GetX(), v.GetY(), v.GetZ()); near = Math.min(near, Math.hypot(p[0] - target[0], p[1] - target[1], p[2] - target[2]) - sp / 120); if (c.phase === 'swing') fast = Math.max(fast, sp); wide = Math.max(wide, Math.hypot(p[0] - target[0], p[2] - target[2])); }
      done = !c.phase;
    }
    assert.ok(done && phases.has('wind') && phases.has('swing') && phases.has('settle'), 'hauled back, swung, settled');
    assert.ok(near < 0.2, `${P.name}: the ball passed ${near.toFixed(2)} m from the point aimed at`);
    assert.ok(Math.abs(fast - plan.speed) < plan.speed * 0.08, `${P.name}: ${fast.toFixed(1)} m/s at the bottom, planned ${plan.speed.toFixed(1)}`);
    assert.ok(wide < plan.len * Math.sin(plan.theta) + 0.3, `${P.name}: never wider than the pull-back (${wide.toFixed(1)} m)`);
    let rest = 0; run(sim, 2, () => { rest = Math.max(rest, sway(sim, ball)); }); assert.ok(rest < 0.6, `at rest under the hook afterwards (${rest.toFixed(2)} m)`);
    assert.ok(arcPoint(plan, 0).every((v, k) => Math.abs(v - plan.at[k]) < 1e-9), 'the drawn path goes through the target');
    sim.destroy();
  }
});

test('an aimed swing breaks the wall it was aimed at; a target out of reach is refused and costs no crane time', async () => {
  const sim = await newSim();
  sim.load(craneSite([{ id: 'w', modules: [{ kind: 'house', at: [6, 4], size: [6, 5], storeys: 2, wall: 'brick', windows: false }] }])); sim.drain();
  const wall = sim.findPart('w', (pc, h) => pc.tag === 'wall' && h[2] < 4.3 && h[1] < 2.8)[0], c = sim.state.cranes.get('c');
  assert.equal(sim.act({ type: 'craneSwing', id: 'c', at: [40, 3, 0], normal: [1, 0, 0], power: 1 }), false); assert.match(sim.why, /cannot reach/); assert.equal(c.ran, 0);
  assert.equal(sim.act({ type: 'craneSwing', id: 'c', at: [1, 3, 1], normal: [1, 0, 0], power: 1 }), false); assert.match(sim.why, /Too close/);
  assert.equal(sim.act({ type: 'craneSwing', id: 'c', at: [wall.home[0], wall.home[1], wall.home[2] - 0.15], normal: [0, 0, -1], power: 1 }), true);
  for (let i = 0; i < 60 * 30 && c.auto; i++) sim.step();
  assert.ok(!sim.state.pieces.has(wall.id), 'the wall panel aimed at is broken'); assert.ok(c.ran > 3 && c.ran < 16, `one swing took ${c.ran.toFixed(1)} s of crane time`);
  assert.ok(sim.stats().w.standing < 0.9);
  sim.destroy();
});

// ---- R1 stage (a): the replay is paced near real speed (owner bug #327: "The replays are very slow")
import { replayPlan, replayRate, replayLength } from '../js/rules/replay.js';
test('a replay runs at real speed, slows only round the first blast and the first crash, and is short', async () => {
  // a real job, recorded the way the page records it: the events of every step
  const job = jobs.find(j => j.id === 'tower'), frames = [];
  const sim = await newSim(); sim.load({ ...job.site, watch: [] }); sim.drain();
  const { SOLUTIONS } = await import('./solutions.mjs');
  const r = await playJob(job, g => { SOLUTIONS.tower(g); });          // (to be sure the plan wins; the recording is below)
  assert.equal(r.won, true);
  for (const c of sim.findPart('meridian', (pc, h) => pc.tag === 'column' && h[1] < 2 && h[2] > -1).slice(0, 6)) sim.act({ type: 'place', tool: 'cutter', piece: c.id, at: sim.pieceAt(c.id).at });
  sim.act({ type: 'detonate' });
  for (let i = 0; i < 60 * 30; i++) { sim.step(); frames.push({ t: (i + 1) / 60, events: sim.drain() }); }
  sim.destroy();
  const plan = replayPlan(frames), slowmo = 0.35;
  assert.ok(plan.slow.length >= 1 && plan.slow.length <= 2, `${plan.slow.length} slow windows`);
  const slowTime = plan.slow.reduce((n, [a, b]) => n + b - a, 0);
  assert.ok(slowTime < 2.5, `only ${slowTime.toFixed(1)} s of the job is slowed`);
  assert.equal(replayRate(plan, plan.slow[0][0] + 0.1, slowmo), slowmo); assert.equal(replayRate(plan, plan.end - 0.05, slowmo), 1); assert.equal(replayRate(plan, plan.end - 0.05, slowmo, 2), 2);
  const len = replayLength(plan, slowmo), was = (plan.end - plan.from) / slowmo;
  assert.ok(len <= plan.end - plan.from + slowTime * (1 / slowmo - 1) + 0.1 && len < 26, `${len.toFixed(1)} s to watch`);
  assert.ok(len < was * 0.6, `${len.toFixed(1)} s, it was ${was.toFixed(1)} s all in slow motion`);
  assert.ok(replayLength(plan, slowmo, 2) < len * 0.55, 'twice as fast at 2x');
});
// (R4: past 22 s of the job the replay runs fast instead of stopping, so it shows the whole run and is still short to watch)
test('a replay never runs past its last big moment by much, and past 22 s of the job it runs fast', () => {
  const frames = Array.from({ length: 60 * 80 }, (_, i) => ({ t: i / 60, events: i === 120 ? [{ type: 'boom' }] : i === 300 ? [{ type: 'impact', power: 0.9 }] : i === 60 * 50 ? [{ type: 'impact', power: 1 }] : [] }));
  const p = replayPlan(frames);
  assert.ok(Math.abs(p.from - 1.3) < 0.02 && Math.abs(p.end - 53.5) < 0.02, `from ${p.from} to ${p.end}`);
  assert.ok(replayRate(p, p.from + 30, 0.35) >= 3 && replayLength(p, 0.35) < 22 + 6 + 4, `${replayLength(p, 0.35).toFixed(1)} s to watch`);
  assert.deepEqual(p.slow.map(w => w.map(x => Math.round(x * 100) / 100)), [[1.85, 2.9], [4.75, 5.7]]);
  const q = replayPlan(frames.slice(0, 60 * 12)); assert.ok(Math.abs(q.end - (5 + 3.5)) < 0.02, `ends 3.5 s after the crash: ${q.end}`);
});
