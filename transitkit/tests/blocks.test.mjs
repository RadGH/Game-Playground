// Transit Kit — the signalled network (blocks.js, rail-demo.js): signals cut tracks into blocks, junctions and
// diamonds make shared blocks, a chain signal reserves on through the next one, and an hour of five freight trains on
// the demo network runs with no two trains in a block, nobody stuck, everyone completing trips.
//   node --test "transitkit/tests/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrackGraph } from '../js/graph.js';
import { createRailNet, createRailOps } from '../js/blocks.js';
import { buildRailDemo } from '../js/rail-demo.js';

test('blocks: a signal cuts a track in two; the two tracks of a line are separate; a switch joins its pieces', () => {
  const g = createTrackGraph();
  const e = g.addTrack({ pieces: [{ type: 'line', x0: 0, z0: 0, x1: 40, z1: 0 }], kind: 'regional' });
  const R = createRailNet(g);
  assert.equal(R.blocks().length, 2, 'no signals: one block per track direction');
  R.addSignal({ edge: e, dir: 1, s: 20 });
  assert.equal(R.blocks().length, 3);
  assert.notEqual(R.blockAt(e, 1, 10), R.blockAt(e, 1, 30));
  assert.notEqual(R.blockAt(e, 1, 10), R.blockAt(e, -1, 10), 'each track its own blocks');
  // a branch: the switch's pieces are one junction block
  const n = g.nearest(30, 0, 1);
  g.addTrack({ pieces: [{ type: 'line', x0: n.x, z0: n.z, x1: n.x + 30, z1: 0.5 }], kind: 'regional' });
  const R2 = createRailNet(g);
  assert.ok(R2.blocks().some(b => b.pieces.length >= 3), 'pieces joined through the switch');
});

test('diamonds: two lines crossing at grade share a block; one passing over does not', () => {
  const g = createTrackGraph();
  g.addTrack({ pieces: [{ type: 'line', x0: 0, z0: 0, x1: 40, z1: 0 }], kind: 'regional' });
  const c = g.addTrack({ pieces: [{ type: 'line', x0: 20, z0: -20, x1: 20, z1: 20 }], kind: 'regional' });
  const R = createRailNet(g);
  assert.equal(R.diamonds().length, 1);
  assert.equal(R.blocks().length, 1, 'all four tracks meet in the diamond block');
  g.edge(c).ys.fill(2);   // the cross line on a bridge, 32 m up
  const R2 = createRailNet(g);
  assert.equal(R2.diamonds().length, 0);
});

test('a chain signal reserves on through the block after the next signal', () => {
  const g = createTrackGraph();
  const e = g.addTrack({ pieces: [{ type: 'line', x0: 0, z0: 0, x1: 120, z1: 0 }], kind: 'regional' });
  const A = g.addStation({ edge: e, s: 10, length: 8, name: 'West' }).id, B = g.addStation({ edge: e, s: 110, length: 8, name: 'East' }).id;
  const R = createRailNet(g);
  R.addSignal({ edge: e, dir: 1, s: 40, kind: 'chain' });
  R.addSignal({ edge: e, dir: 1, s: 50, kind: 'rail' });
  const ops = createRailOps(R);
  ops.addTrain({ consist: ['loco', 'boxcar'], schedule: [{ station: A, wait: { time: 1 } }, { station: B, wait: { time: 1 } }], at: { station: A } });
  let both = false;
  for (let k = 0; k < 2000 && !both; k++) { ops.step(0.05); const t = ops.T[0]; both = t.held.has(R.blockAt(e, 1, 45)) && t.held.has(R.blockAt(e, 1, 60)) && t.pos.s < 40; }
  assert.ok(both, 'both blocks held before the train reached the chain signal');
});

test('an hour of five freight trains on the signalled demo: no two in a block, nobody stuck, everyone moving goods', () => {
  const g = createTrackGraph();
  const D = buildRailDemo(g);
  assert.deepEqual(D.log.filter(l => !l.startsWith('siding')), []);
  assert.equal(D.ops.T.length, 5, 'five trains placed');
  assert.ok(D.R.diamonds().length >= 2, 'diamonds');
  assert.ok(D.R.signals().some(s => s.kind === 'chain') && D.R.signals().some(s => s.kind === 'rail'));
  let stuckEver = 0;
  for (let m = 0; m < 60; m++) { D.ops.step(60); stuckEver = Math.max(stuckEver, D.ops.check().stuck); }
  const c = D.ops.check();
  assert.equal(c.collisions, 0, 'two trains in one block: ' + JSON.stringify(c.firstHit));
  assert.equal(stuckEver, 0, 'a train held at a signal for two minutes');
  assert.ok(c.trips.every(n => n >= 5), 'trips per train ' + c.trips);
  // mixed wagons, cargo carried
  assert.ok(D.ops.poses().some(p => p.model === 'hopper') && D.ops.poses().some(p => p.model === 'tanker'));
});

test('safety without signals: one big block, trains take turns, never meet', () => {
  const g = createTrackGraph();
  const D = buildRailDemo(g, { trains: false });
  for (const s of D.R.signals()) D.R.removeSignal(s.id);
  const ops = createRailOps(D.R);
  const st = D.stations;
  ops.addTrain({ consist: ['loco', 'boxcar', 'boxcar'], schedule: [{ station: st.ashford, wait: { time: 5 } }, { station: st.brick, wait: { time: 5 } }], at: { station: st.ashford } });
  ops.addTrain({ consist: ['loco', 'tanker'], schedule: [{ station: st.brick, wait: { time: 5 } }, { station: st.ashford, wait: { time: 5 } }], at: { station: st.brick } });
  for (let m = 0; m < 20; m++) ops.step(60);
  assert.equal(ops.check().collisions, 0);
});
