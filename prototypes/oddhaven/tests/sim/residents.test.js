import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, loadData, town } from './helpers.js';
import { CHIBI2_RACES } from '../../../../avatar-3d/js/chibi2-races.js';
import { travelTicks } from '../../js/sim/people.js';
import { fakeTown } from '../../js/sim/fake-town.js';
import { createSim } from '../../js/sim/index.js';

const sim = newSim(21), s = sim.state, c = sim.context;

test('300 people in 100 households, all housed, none over the size the data allows', () => {
  assert.equal(s.people.length, c.k.population.people);
  assert.equal(s.households.length, c.k.population.households);
  const homes = new Set(s.households.map(h => h.home));
  assert.equal(homes.size, s.households.length, 'no two households share a home');
  for (const h of s.households) {
    assert.equal(c.places[h.home].role, 'home');
    for (const m of h.members) assert.equal(s.people[m].home, h.home);
  }
  assert.equal(s.households.reduce((n, h) => n + h.members.length, 0), s.people.length);
});

test('every person has a name, a real Chibi race, a look, traits and a quirk', () => {
  const names = new Set();
  for (const p of s.people) {
    assert.ok(p.name.includes(' '));
    names.add(p.name);
    assert.ok(CHIBI2_RACES[p.race], p.race);
    assert.ok(p.look.startsWith(p.race));
    assert.ok(p.traits.length >= 1 && p.quirks.length >= 1);
    assert.ok(p.age >= 18, 'adults only (PLAN rule 10)');
  }
  assert.equal(names.size, s.people.length, 'no two people share a full name');
});

test('all nine races live in town across a few seeds, and every race in the data is a Chibi race', () => {
  const seen = new Set();
  for (const seed of [1, 2, 3, 4]) for (const p of newSim(seed).state.people) seen.add(p.race);
  assert.deepEqual([...seen].sort(), Object.keys(CHIBI2_RACES).sort());
});

test('every household has a way to earn', () => {
  for (const h of s.households) assert.ok(h.members.some(m => s.people[m].job || s.people[m].retired), `household ${h.id}`);
});

test('everyone is either employed or retired, and each job fits its building', () => {
  for (const p of s.people) {
    assert.ok(!!p.job !== p.retired, `person ${p.id}`);
    if (!p.job || c.jobById[p.job].fallback) continue;
    assert.ok(c.places[p.work].jobs[p.job], `${p.job} at ${c.places[p.work].kind}`);
  }
  const counts = {};
  for (const p of s.people) if (p.job && !c.jobById[p.job].fallback) { const key = `${p.work}/${p.job}`; counts[key] = (counts[key] || 0) + 1; }
  for (const [key, n] of Object.entries(counts)) {
    const [place, job] = key.split('/');
    assert.ok(n <= c.places[place].jobs[job], `${key} is overstaffed`);
  }
});

test('a town with too few jobs falls back to work from home, nobody is left without', () => {
  const data = loadData();
  for (const k of Object.values(data.buildings.kinds)) if (k.jobs) k.jobs = Object.fromEntries(Object.keys(k.jobs).map(j => [j, 1]));
  const w = createSim({ seed: 3, data, town: fakeTown() });
  assert.ok(w.state.people.some(p => p.job === 'freelance'));
  for (const p of w.state.people) assert.ok(p.job || p.retired);
});

test('schedules work back from travel time: the alarm leaves room for morning and commute', () => {
  const k = c.k.schedule;
  for (const p of s.people) {
    if (!p.job) continue;
    const start = c.jobById[p.job].shifts[p.shift][0] * 60;
    if (start >= 660 && start < 1200) continue;
    const commute = travelTicks(c, p, p.home, p.work) * c.clock.minPerTick;
    const spare = (start - p.sch.wake + 1440) % 1440;
    assert.ok(spare + 1 >= commute + k.morningMinutes, `person ${p.id}: ${spare} minutes for a ${commute} minute commute`);
  }
});

test('moving a job further away moves the alarm earlier', async () => {
  const { buildSchedule } = await import('../../js/sim/people.js');
  const p = s.people.find(x => x.job && x.car >= 0 && c.jobById[x.job].shifts[x.shift][0] === 9 && !c.jobById[x.job].fallback);
  const copy = { ...p, work: p.home, job: 'freelance', shift: 0 };
  const near = { ...copy }, far = { ...copy, job: 'office_clerk', work: c.places.find(x => x.kind === 'sawmill').id };
  far.home = c.places.find(x => x.kind === 'office').id;
  near.home = far.home; near.work = far.home; near.job = 'office_clerk';
  const saveRng = s.rng;
  buildSchedule(c, near); s.rng = saveRng; buildSchedule(c, far);
  assert.ok(far.sch.wake < near.sch.wake, `${far.sch.wake} vs ${near.sch.wake}`);
});

test('a town with fewer homes than households says so at once', () => {
  const small = { ...town, id: 'small', buildings: town.buildings.filter(b => b.kind !== 'house') };
  assert.throws(() => newSim(1, loadData(), small), /homes/);
});

test('a building nobody can reach is refused at load', () => {
  const broken = { ...town, id: 'broken', nodes: [...town.nodes, { id: 'lost', x: 0, z: 0 }], buildings: [...town.buildings, { id: 'bx', kind: 'house', node: 'lost', x: 0, z: 0 }] };
  assert.throws(() => newSim(1, loadData(), broken), /reached/);
});
