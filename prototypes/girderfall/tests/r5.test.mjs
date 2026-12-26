// Girderfall R5 — owner bugs on the high-rises, played through the real physics in node.
//   item 6 ("most all the glass breaks instantly. To be realistic it should travel in a wave"): the panes of a falling
//     tower break over time, never most of them in one tenth of a second;
//   item 8 ("these flat rectangular pieces seem to be the toughest thing in the game"): the floor plates break up when a
//     tower lands, and a thin wide slab breaks by bending, not by its volume.
//   node --test prototypes/girderfall/tests/r5.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { jobs, materials } from './helpers.mjs';
import { SOLUTIONS, BLAST_SOLUTIONS } from './solutions.mjs';
import { glassTimes, spread } from './glass-wave.mjs';
import { breakEnergy } from '../js/rules/fracture.js';

test('a thin wide slab breaks by bending: a 14 m floor plate needs far less than its volume says, a wall panel the same', () => {
  const plate = breakEnergy([14, 0.3, 14], materials.concrete), wall = breakEnergy([2.2, 2.8, 0.3], materials.brick);
  assert.ok(plate < 0.25e6, `floor plate ${Math.round(plate)} J`);
  assert.equal(wall, materials.brick.tough * (0.5 + 2.2 * 2.8 * 0.3), 'a wall panel is still measured by its volume');
});

for (const [id, most, was] of [['sky-harbour', 4, 14], ['sky-crown', 8, 35]]) {
  test(`${id}: the glass breaks in a wave and the floor plates break up`, { timeout: 300000 }, async () => {
    const job = jobs.find(j => j.id === id), t = await glassTimes(job, BLAST_SOLUTIONS[id] || SOLUTIONS[id]), s = spread(t);
    assert.ok(s.n > 300, `${s.n} panes broke`);
    assert.ok(s.peak < 0.35, `the busiest tenth of a second broke ${Math.round(s.peak * 100)} % of the panes (was 72-90 %)`);
    assert.ok(t.slabs.slabs <= most, `${t.slabs.slabs} whole floor plates left in the rubble (was ${was})`);
  });
}

// ---- item 10 (owner 12-25: "Add a scoring system and show time taken because money isn't the only thing to compare")
import { scoreRun, speedPoints, offSite, SCORING, cleanMax } from '../js/rules/score.js';
import { recordRun, betterOn, cleanSave, blankSave, deviceTotal } from '../js/save.js';
import { data } from './helpers.mjs';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

test('scores: a fast, cheap, clean run scores the most; a slow careful three-star run still scores well', () => {
  const book = data('levels.json');
  assert.deepEqual(book.scoring, SCORING, 'levels.json carries the weights the server checks with');
  for (const job of book.jobs) {
    assert.ok(job.parTime > 0 && job.timeFloor > 0 && job.timeFloor < job.parTime && job.fewTools >= 1, `${job.id}: par ${job.parTime}, floor ${job.timeFloor}, few ${job.fewTools}`);
    const cheap = job.par[1] * 0.8, fast = scoreRun(job, { stars: 3, spent: cheap, time: job.parTime * 0.45, others: true, off: 0, explosives: 1, goes: 1 });
    const slow = scoreRun(job, { stars: 3, spent: job.par[1], time: job.parTime * 1.8, others: true, off: 0.02, explosives: job.fewTools + 3, goes: 3 });
    const poor = scoreRun(job, { stars: 1, spent: job.budget, time: job.parTime * 3, others: false, off: 0.5, explosives: 99, goes: 5 });
    assert.ok(fast.total > slow.total && slow.total > poor.total, `${job.id}: ${fast.total} > ${slow.total} > ${poor.total}`);
    assert.ok(slow.total >= 3300, `${job.id}: a slow careful three-star run scores ${slow.total}`);
    assert.equal(poor.total, 1000, 'one star and nothing else');
  }
  assert.equal(speedPoints(30, 60), 1500); assert.equal(speedPoints(60, 60), 1000); assert.equal(speedPoints(120, 60), 0);
  assert.equal(cleanMax(), 1000);
  assert.equal(offSite([{ at: [0, 0, 0], size: [1, 1, 1] }, { at: [50, 0, 0], size: [1, 1, 1] }, { at: [60, 5, 0], home: [60, 5, 0], size: [9, 9, 9] }], 40), 0.5, 'a part still where it was built does not count');
});

test('this device keeps its best run on each measure and the last few', () => {
  const s = blankSave();
  assert.deepEqual(recordRun(s, 'tower', { at: 1, stars: 2, spent: 3000, points: 4000, time: 50 }), ['score', 'money', 'time']);
  assert.deepEqual(recordRun(s, 'tower', { at: 2, stars: 3, spent: 2600, points: 3900, time: 80 }), ['money']);
  assert.deepEqual(recordRun(s, 'tower', { at: 3, stars: 2, spent: 3000, points: 4500, time: 41.26 }), ['score', 'time']);
  const back = cleanSave(JSON.parse(JSON.stringify(s)));
  assert.equal(back.runs.tower.recent.length, 3); assert.equal(back.runs.tower.time.time, 41.3); assert.equal(back.runs.tower.money.spent, 2600);
  assert.equal(deviceTotal(back, ['tower', 'cottage']), 4500);
  assert.ok(betterOn('money', { stars: 3, spent: 9000 }, { stars: 2, spent: 10 }), 'more stars beats less money');
});

test('the leaderboard server scores the same way (rads-game-server girderfallBase), when it is checked out beside this repo', async t => {
  const file = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'rads-game-server', 'api', 'src', 'boards.js');
  if (!existsSync(file)) return t.skip('rads-game-server is not beside the playground');
  const { girderfallBase } = await import(pathToFileURL(file).href), book = data('levels.json');
  for (const job of book.jobs) for (const [stars, spent, time] of [[3, job.par[1], job.parTime * 0.4], [2, job.par[0], job.parTime], [1, job.budget, job.parTime * 2.5]]) {
    const run = { stars, spent: Math.ceil(spent), time: Math.round(time * 10) / 10, others: true, off: 0.01, explosives: 2, goes: 1 }, sc = scoreRun(job, run), srv = girderfallBase(job, book.scoring, run);
    const clean = sc.parts.filter(p => p.clean).reduce((n, p) => n + p.points, 0);
    assert.equal(sc.total - clean, srv.base, `${job.id}: stars + money + speed agree`); assert.equal(srv.clean, cleanMax(book.scoring));
  }
});

// ---- item 13, bug #331 ("some of the decorations storage crates are floating"): nothing stands on air
import { containerSpots, rnd } from '../js/rules/yard.js';
import { expandBuilding } from '../js/rules/blueprint.js';
test('#331: every storage container stands on the ground or squarely on another, round every site of both acts', () => {
  const book = data('levels.json');
  for (const [i, job] of [...book.jobs, ...(book.sandbox || [])].entries()) for (const seed of [i + 3, 7]) {
    const list = containerSpots(job.half || 34, rnd(seed));
    for (const c of list) {
      const bottom = c.at[1] - c.size[1] / 2;
      if (c.on < 0) assert.ok(Math.abs(bottom) < 0.01, `${job.id}: a container's foot at ${bottom.toFixed(2)} m`);
      else { const u = list[c.on]; assert.ok(Math.abs(bottom - (u.at[1] + u.size[1] / 2)) < 0.01 && Math.hypot(c.at[0] - u.at[0], c.at[2] - u.at[2]) < 0.3, `${job.id}: a top container sits on the one under it`); }
    }
  }
});
test('#331: furniture (desks, shelves) stands on the floor it belongs to in every building of both acts', () => {
  const book = data('levels.json');
  for (const job of [...book.jobs, ...(book.sandbox || [])]) for (const def of job.site.buildings) {
    const b = expandBuilding(def);
    for (const d of b.decor) {
      if (d.kind !== 'desk' && d.kind !== 'shelf') continue;
      const h = b.parts[d.host], top = h.at[1] + h.size[1] / 2, foot = d.at[1] - d.size[1] / 2;
      // (a high-rise segment carries the floors of its storeys: the foot is on one of them)
      const off = h.inner ? Math.abs(((foot - (h.at[1] - h.size[1] / 2) + 0.015) % h.inner.H) - 0.015) : Math.abs(foot - top);
      assert.ok(off < 0.03 && foot <= top + 0.03, `${job.id} ${def.id}: a ${d.kind} ${(foot - top).toFixed(2)} m off its floor`);
    }
  }
});
