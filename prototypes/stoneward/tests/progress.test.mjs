// M12 — milestones, landmarks, achievements, and the one unlock check every path goes through.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim, BUILDINGS } from './helpers.mjs';

test('reaching a population milestone pays a chest and earns a landmark to place', () => {
  const { sim } = townSim({ seed: 7 });
  sim.settings = { rivals: 0, raids: 'off', monsters: 'off' };
  const t = sim.state.town;
  const keep = t.buildings.find(b => b.kind === 'keep');
  while (t.people.length < 55) t.people.push({ ...t.people[0], id: 9000 + t.people.length, task: null, path: null, home: null, job: null });
  const gold0 = t.gold, log0 = keep.store.log || 0;
  let ms = null;
  for (let k = 0; k < 200 && !ms; k++) { sim.step(); ms = sim.events.find(e => e.t === 'milestone') || ms; sim.events.length = 0; }
  assert.ok(ms, 'a milestone event');
  assert.equal(ms.pop, 50);
  assert.ok(t.gold >= gold0 + 150 - 50);
  assert.ok((keep.store.log || 0) > log0);
  assert.deepEqual(sim.state.progress.landmarks, ['great_fountain']);
  // a landmark can't be built from the menu, only placed through the milestone
  assert.equal(sim.order({ t: 'build', kind: 'great_fountain', x: keep.x + 30, y: keep.y + 30 }).error, 'landmark');
});

test('achievements fire once: first walls', () => {
  const { sim } = townSim({ seed: 7 });
  const keep = sim.state.town.buildings.find(b => b.kind === 'keep'); keep.store.log = 200;
  sim.order({ t: 'wall', x0: keep.x - 30, y0: keep.y - 30, x1: keep.x - 10, y1: keep.y - 30 });
  const got = [];
  for (let k = 0; k < 300; k++) { sim.step(); for (const e of sim.events) if (e.t === 'achieve') got.push(e.id); sim.events.length = 0; }
  assert.deepEqual(got.filter(x => x === 'first_walls'), ['first_walls']);
});

test('every build, hire, wall, road, power, rail and train path asks the one unlock check', () => {
  const { sim } = townSim({ seed: 7 });
  const asked = new Set();
  sim.unlockAsked = id => asked.add(id);
  const t = sim.state.town.towns[0];
  sim.state.town.gold = 5000;
  sim.order({ t: 'build', kind: 'smelter', x: t.x + 40, y: t.y + 40 });
  sim.order({ t: 'hire', kind: 'archer' });
  sim.order({ t: 'wall', x0: t.x - 40, y0: t.y - 40, x1: t.x - 30, y1: t.y - 40 });
  sim.order({ t: 'road', x0: t.x, y0: t.y + 40, x1: t.x + 10, y1: t.y + 40, tier: 'gravel' });
  sim.order({ t: 'power', id: 'lightning', size: 'small', x: t.x + 60, y: t.y });
  sim.order({ t: 'rail', x0: t.x + 50, y0: t.y, x1: t.x + 60, y1: t.y });
  sim.order({ t: 'train.add', line: 1, kind: 'freight' });
  for (const id of ['smelter', 'guard:archer', 'wall:thick', 'road:gravel', 'power:lightning', 'rail']) assert.ok(asked.has(id), `asked about ${id}`);
});

test('with gating on, a locked building is refused and research opens it', () => {
  const { sim } = townSim({ seed: 7 });
  sim.order({ t: 'unlock.everything', on: false });
  const t = sim.state.town.towns[0];
  assert.equal(sim.unlocked('smelter'), false);
  sim.state.unlock.points = 1000;
  for (const n of ['masonry', 'mining', 'smelting']) assert.ok(sim.order({ t: 'research', id: n }).done);
  assert.equal(sim.unlocked('smelter'), false, 'researched, but a village is needed for industry');
  const people = sim.state.town.people; while (people.length < 90) people.push({ ...people[0], id: 9000 + people.length });
  assert.equal(sim.unlocked('smelter'), true);
  assert.ok(BUILDINGS.unlockEverything, 'the shipped default is everything unlocked');
  assert.ok(t);
});
