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

// ---- turning (owner on North Stand: "the vehicle can't really turn"). The old rule nudged the spin by 5 rad/s2 a step
// and the ground's drag ate it: the robot turned at 0.12 rad/s on the flat (7 degrees a second, asked 1.7) and not at
// all in rubble. Tracks now hold the turn rate asked for, on the spot, with their own torque.
import { run } from './helpers.mjs';
import { VEHICLES, VEHICLE_ORDER } from '../js/rules/vehicles.js';
const unwrap = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// light rubble: concrete lumps (0.5-0.8 m) strewn round the machine, touching its sides and ends
const rubble = D => { const out = []; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, L = D.size[0] / 2, W = D.size[2] / 2;
  for (let i = 0; i < 28; i++) { const a = r() * Math.PI * 2, k = 1 + r() * 0.6, e = 0.5 + r() * 0.3; out.push({ m: 'concrete', size: [e, e * 0.7, e * 0.9], at: [Math.cos(a) * (L + 0.5) * k, e * 0.4, Math.sin(a) * (W + 0.5) * k], mass: e * e * e * 0.63 * 2300 }); }
  return out; };
async function turnRate(kind, { steer = 1, throttle = 0, withRubble = false } = {}) {
  const D = VEHICLES[kind], sim = await newSim(); sim.load({ buildings: [], loose: withRubble ? rubble(D) : [], vehicles: [{ id: 'v', kind, at: [0, 0], angle: 0 }] }); sim.drain(); run(sim, 1.5);
  const v = sim.state.vehicles.get('v'), p0 = sim.pieceAt(v.pc.id).at; let h = v.heading, tot = 0; const per = [];
  sim.act({ type: 'drive', id: 'v', steer, throttle }); run(sim, 0.5); h = v.heading;
  for (let s = 0; s < 4; s++) { let part = 0; run(sim, 0.75, () => { const d = unwrap(h, v.heading); part += d; h = v.heading; }); per.push(part / 0.75); tot += part; }
  const p1 = sim.pieceAt(v.pc.id).at; sim.destroy();
  return { rate: tot / 3, per, moved: Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) };
}
for (const kind of VEHICLE_ORDER.filter(k => !VEHICLES[k].wheels)) {
  test(`${VEHICLES[kind].name}: turns on the spot at a steady rate, on the flat and in light rubble`, async () => {
    const D = VEHICLES[kind];
    for (const withRubble of [false, true]) {
      const r = await turnRate(kind, { withRubble }), where = withRubble ? 'in rubble' : 'on the flat';
      assert.ok(Math.abs(r.rate) > D.turn * 0.9, `${where}: ${Math.abs(r.rate).toFixed(2)} rad/s (asked ${D.turn})`);
      assert.ok(Math.max(...r.per.map(Math.abs)) - Math.min(...r.per.map(Math.abs)) < D.turn * (withRubble ? 0.25 : 0.12), `${where}: steady (${r.per.map(x => x.toFixed(2)).join(', ')})`);
      assert.ok(r.moved < 0.6, `${where}: on the spot (moved ${r.moved.toFixed(2)} m)`);
    }
    const half = await turnRate(kind, { steer: 0.5 });
    assert.ok(Math.abs(half.rate) > D.turn * 0.42 && Math.abs(half.rate) < D.turn * 0.58, `half stick, half the rate (${Math.abs(half.rate).toFixed(2)})`);
    const right = await turnRate(kind, { steer: 1 }), left = await turnRate(kind, { steer: -1 });
    assert.ok(Math.sign(right.rate) === -Math.sign(left.rate), 'left and right turn opposite ways');
  });
}
test('the dump truck (wheels) only turns while it rolls', async () => {
  assert.ok(Math.abs((await turnRate('truck')).rate) < 0.02, 'no turn standing still');
  assert.ok(Math.abs((await turnRate('truck', { throttle: 1 })).rate) > VEHICLES.truck.turn * 0.7, 'turns while rolling');
});
