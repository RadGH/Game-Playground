// Every Girderfall job, played through the real physics in node: it stands when left alone (nothing breaks under its
// own weight, doing nothing never wins), a player's plan finishes it (tests/solutions.mjs), and felling a tower on the
// building beside it loses. About half a minute.
//   node --test prototypes/girderfall/tests/jobs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { jobs, playJob, newSim, run, siteOf, tools, data } from './helpers.mjs';
import { judge } from '../js/rules/goals.js';
import { SOLUTIONS } from './solutions.mjs';

test('every job has a plan', () => { for (const j of jobs) assert.equal(typeof SOLUTIONS[j.id], 'function', j.id); });

for (const job of jobs) {
  test(`${job.name}: stands when left alone, and doing nothing does not win`, async () => {
    const sim = await newSim(); sim.load(siteOf(job)); sim.drain();
    run(sim, 2);
    assert.equal(sim.counts.awake, 0, 'asleep until touched (it costs nothing to stand there)');
    for (const pc of sim.state.pieces.values()) if (pc.kind === 'part') sim.wake(pc.id);       // wake every part: its own weight is on its joints
    run(sim, 7);
    const c = sim.counts, v = judge(job, sim.stats());
    assert.equal(c.breaks, 0, 'no joint breaks under its own weight'); assert.equal(c.fractures + c.shatters, 0, 'nothing cracks');
    assert.ok(c.bends <= 2, `no steel bends (${c.bends})`);
    const zones = new Set((job.site.zones || []).map(z => z.id));
    for (const [id, s] of Object.entries(sim.stats())) if (!zones.has(id)) assert.ok(s.standing > 0.99, `${id} stands`);
    assert.equal(v.won, false, 'idling is not a win'); assert.equal(v.lost, false);
    sim.destroy();
  });
  test(`${job.name}: a player's plan finishes it`, async () => {
    const r = await playJob(job, SOLUTIONS[job.id]);
    const line = Object.entries(r.stats).map(([k, s]) => `${k}: ${Math.round(s.above * 100)}% above, ${Math.round(s.standing * 100)}% standing`).join('; ');
    assert.equal(r.lost, false, `nothing it must keep was wrecked (${line})`);
    assert.equal(r.won, true, `the goals are met (${line})`);
    assert.ok(r.stars >= 1 && r.spent <= job.budget, `${r.stars} star(s) for $${Math.round(r.spent)} of $${job.budget}`);
    assert.ok(r.seconds < (job.site.vehicles || job.site.cranes ? 420 : 60), 'it comes to rest');
  });
}

test('Good Neighbour: felling the tower towards the house wrecks it and loses the job', async () => {
  const job = jobs.find(j => j.id === 'neighbour');
  const r = await playJob(job, g => { for (const c of g.parts('tower', (pc, h) => pc.tag === 'column' && h[1] < 2 && h[0] > 0)) g.place('cutter', c); g.detonate(); });
  assert.equal(r.lost, true, `the house: ${Math.round(r.stats.house.standing * 100)}% standing`); assert.equal(r.won, false); assert.equal(r.stars, 0);
});
test('money is the limit: a job cannot be finished by placing more than its kit', async () => {
  const job = jobs.find(j => j.id === 'chimney');
  await assert.rejects(playJob(job, g => { for (const b of g.parts('stack', (pc, h) => h[1] < 3).slice(0, 4)) g.place('charge', b); }), /cannot place charge/);
  assert.ok(job.tools.charge * tools.charge.price >= job.budget);
});

// the sandbox's own sites (no goal): they stand when left alone too
for (const site of data('levels.json').sandbox || []) {
  test(`sandbox site ${site.name}: stands when left alone`, async () => {
    const sim = await newSim(); sim.load(siteOf(site)); sim.drain();
    run(sim, 2); assert.equal(sim.counts.awake, 0, 'asleep until touched');
    for (const pc of sim.state.pieces.values()) if (pc.kind === 'part') sim.wake(pc.id);
    run(sim, 7);
    assert.equal(sim.counts.breaks, 0, 'no joint breaks under its own weight'); for (const [id, s] of Object.entries(sim.stats())) assert.ok(s.standing > 0.99, `${id} stands`);
    sim.destroy();
  });
}
