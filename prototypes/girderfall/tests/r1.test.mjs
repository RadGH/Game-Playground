// R1 (owner 12-24: "it only cut some of them but not all and wasted charges"): a charge that fires does its job, a
// charge that cannot is not paid for, and several can be placed at once as one group.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, jobs, playJob, tools } from './helpers.mjs';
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
