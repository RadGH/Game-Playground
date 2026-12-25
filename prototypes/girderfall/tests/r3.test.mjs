// Girderfall R3 (owner round 12-25): the job is never judged before what was cut has fallen (Floodlight Masts on an
// iPhone: "Before it even collapsed I got a game over screen"), and every tracked machine turns on the spot.
//   node --test prototypes/girderfall/tests/r3.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { jobs, newSim, siteOf } from './helpers.mjs';
import { judge } from '../js/rules/goals.js';

// The page's rule (js/main.js judgeNow), fed the way the worker feeds it: a frame of up to three steps, the stats every
// twelve steps. A job with an empty kit is over unwon when the site is quiet for QUIET_FOR s and AFTER_ACTION s have
// passed since the last blast, cut or blow.
const QUIET_FOR = 6, AFTER_ACTION = 8;
function playFrames(sim, job, seconds, { acted = true } = {}) {
  let statTick = 0, early = null, wonAt = null;
  for (let i = 0; i < seconds * 20; i++) {
    for (let k = 0; k < 3; k++) sim.step();
    if ((statTick += 3) < 12) continue;
    statTick = 0;
    const v = judge(job, sim.stats());
    if (v.won) { wonAt ??= sim.time; continue; }
    const charges = [...sim.state.charges.values()].length;
    if (!early && acted && !charges && sim.quiet >= QUIET_FOR && sim.time - sim.lastAction >= AFTER_ACTION) early = { t: sim.time, goals: v.goals.map(g => g.value) };
  }
  return { early, wonAt };
}

test('Floodlight Masts: the job is not judged on the bang, nor while the cut masts tip; then it is won', async () => {
  const job = jobs.find(j => j.id === 'stad-masts'), sim = await newSim();
  sim.load(siteOf(job)); sim.drain();
  // the owner looked round and placed his cutters for a while first: the site had been quiet a long time before the bang
  for (let i = 0; i < 60 * 12; i++) sim.step();
  assert.ok(sim.quiet > 10, 'quiet before the bang');
  for (const b of ['mast1', 'mast2', 'mast3', 'mast4']) for (const pc of sim.findPart(b, (pc, h) => pc.tag === 'column' && h[1] < 2 && h[2] > 0)) assert.ok(sim.act({ type: 'place', tool: 'cutter', piece: pc.id, at: sim.pieceAt(pc.id).at }));
  sim.act({ type: 'detonate' });
  // the frame the cutters fire in is not quiet (before: the quiet of the minutes before the bang was still reported)
  let first = null; for (let i = 0; i < 60 * 3 && first == null; i++) { sim.step(); if (sim.lastAction >= 0 && sim.time - sim.lastAction < 0.05) first = sim.quiet; }
  assert.ok(first != null && first < 0.1, `quiet right after the bang (${first})`);
  const r = playFrames(sim, job, 40);
  assert.equal(r.early, null, `not judged before the masts fell (${JSON.stringify(r.early)})`);
  assert.ok(r.wonAt != null, 'the masts fall and the job is won');
  sim.destroy();
});

test('a cut mast that leans slowly counts as moving until it settles', async () => {
  const job = jobs.find(j => j.id === 'stad-masts'), sim = await newSim();
  sim.load(siteOf(job)); sim.drain();
  // one leg of one mast: it sags and leans a little, then settles leaning (not a win, and judged only once it is still)
  const leg = sim.findPart('mast1', (pc, h) => pc.tag === 'column' && h[1] < 2 && h[2] > 0)[0];
  sim.act({ type: 'place', tool: 'cutter', piece: leg.id, at: sim.pieceAt(leg.id).at }); sim.act({ type: 'detonate' });
  let movingSeen = 0, lastMoving = 0;
  for (let i = 0; i < 60 * 30; i++) { sim.step(); if (sim.moving > 0) { movingSeen++; lastMoving = sim.time; } }
  assert.ok(movingSeen > 0, 'the lean is seen as moving');
  const r = playFrames(sim, job, 10);
  assert.ok(r.early && r.early.t > lastMoving + QUIET_FOR - 0.3, 'judged only after it settled');
  sim.destroy();
});
