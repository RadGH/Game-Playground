// M7, the sim half: a person from the creator lives in town like anybody else, and everyone changes clothes at every detail level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createSim, SAVE_VERSION } from '../../js/sim/index.js';
import { loadData, newSim, run, ticksFor, problems } from './helpers.js';
import { realTown } from '../door-list.js';
import { rosterOf } from '../../js/sim/snapshot.js';
import { WEARS, coldDay } from '../../js/sim/wardrobe.js';

const data = loadData(), real = realTown().town;
const fast = (sim, n) => { for (let i = 0; i < n; i++) sim.tick(); sim.drainEvents(); };
const maker = over => ({ kind: 'addPerson', given: 'Tess', family: 'Newby', gender: 'f', race: 'orc', age: 33, traits: ['kind', 'brave'], quirk: 'gossip', voice: { pitch: 0.3, warmth: 0.6, rough: 0.2, speed: 0.5, engine: 'formant' }, design: { v: 1, hello: 'kept as it is' }, household: null, ...over });

test('a newcomer with a home of their own: end of the list, a free home, a car, a job, nobody else moved', () => {
  const sim = createSim({ seed: 3, data, town: real }), before = sim.state.people.length, h0 = sim.state.households.length;
  sim.tick([maker({})]);
  const p = sim.state.people[before], h = sim.state.households[h0], ev = sim.drainEvents().find(e => e.kind === 'person.added');
  assert.equal(p.id, before); assert.equal(p.name, 'Tess Newby'); assert.equal(p.household, h0); assert.equal(h.members[0], p.id);
  assert.ok(ev && ev.row.id === p.id && ev.house.id === h0, 'the page is told');
  assert.ok(p.job, 'someone with no job in a home alone would need the hardship fund'); assert.ok(p.car >= 0);
  assert.equal(sim.state.households.filter(x => x.home === h.home).length, 1, 'nobody else lives there');
  assert.deepEqual(p.traits, ['kind', 'brave']); assert.deepEqual(p.quirks, ['gossip']); assert.equal(p.voice.pitch, 0.3); assert.equal(p.design.hello, 'kept as it is');
  assert.deepEqual(problems(sim), []);
});

test('joining a family: same home, known to them, the bill goes up, a full house says no', () => {
  const sim = createSim({ seed: 3, data, town: real }), h = sim.state.households[1], bill = h.bill;
  sim.tick([maker({ household: 1 })]);
  const p = sim.state.people.at(-1);
  assert.equal(p.home, h.home); assert.ok(h.members.includes(p.id)); assert.ok(h.bill >= bill);
  assert.ok(p.f[h.members[0]]?.[0] > 0, 'they know each other');
  for (let i = 0; i < 8; i++) sim.tick([maker({ household: 1, given: `N${i}` })]);
  assert.ok(h.members.length <= sim.context.places[h.home].caps.bed);
  assert.ok(sim.drainEvents().some(e => e.kind === 'cmd.refused' && e.why === 'household full'));
});

test('a picked job is the job if there is a seat; a retired person retires; nonsense is refused', () => {
  const sim = createSim({ seed: 3, data, town: real });
  sim.tick([maker({ job: 'teacher' })]);
  const p = sim.state.people.at(-1); assert.equal(p.job, 'teacher'); assert.ok(p.work >= 0);
  sim.tick([maker({ job: 'none', age: 70, given: 'Old' })]);
  assert.equal(sim.state.people.at(-1).retired, true);
  const n = sim.state.people.length;
  sim.tick([maker({ race: 'martian' }), maker({ given: '' }), maker({ design: { huge: 'x'.repeat(7000) } })]);
  assert.equal(sim.state.people.length, n);
});

test('a made person lives a normal week: works, sleeps, eats, gets paid, audit clean, and the save keeps every word', () => {
  const sim = createSim({ seed: 8, data, town: real });
  sim.tick([maker({ job: 'clerk' })]);
  const id = sim.state.people.at(-1).id, seen = new Set();
  for (let i = 0; i < ticksFor(sim, 7); i++) { sim.tick(i % 40 ? [] : [{ kind: 'focus', points: [{ x: sim.context.places[sim.state.people[id].home].x, z: sim.context.places[sim.state.people[id].home].z }], party: [id] }]); const a = sim.state.people[id].act?.a; if (a) seen.add(a); }
  const p = sim.state.people[id], h = sim.state.households[p.household];
  for (const a of ['work', 'sleep']) assert.ok(seen.has(a), `never did ${a}: ${[...seen]}`);
  assert.ok(p.shifts >= 3, `${p.shifts} shifts`); assert.ok((h.ledger.pay ?? 0) > 0); assert.equal(h.hardship ?? 0, 0);
  assert.deepEqual(problems(sim), []);
  const again = createSim({ data, town: real, save: sim.save(1) });
  assert.equal(again.hash(), sim.hash()); assert.deepEqual(again.state.people[id], JSON.parse(JSON.stringify(p)));
  assert.equal(rosterOf(again.context).people[id].design.hello, 'kept as it is');
});

test('rule 4: a made household left alone for 30 days, with and without a chosen job', () => {
  for (const seed of [2, 9]) {
    const sim = createSim({ seed, data, town: real });
    sim.tick([maker({}), maker({ given: 'Fred', job: 'barista', race: 'giant' }), maker({ given: 'Old', job: 'none', age: 80, race: 'undead' }), maker({ household: 3, given: 'Lodger' })]);
    const made = sim.state.households.slice(100);
    fast(sim, ticksFor(sim, 30));
    for (const h of made) { assert.equal(h.hardship ?? 0, 0, `household ${h.id} needed a grant`); assert.ok(h.money > 0); console.log(`    seed ${seed}: ${h.name} ends on ${h.money} coins`); }
    assert.deepEqual(problems(sim), []);
  }
});

test('editing someone: name, race and traits take effect at once; the rates follow; their look id changes so old bodies are not reused', () => {
  const sim = createSim({ seed: 3, data, town: real }), p = sim.state.people[5], was = p.look, rate = sim.context.rates[5].slice();
  sim.tick([{ ...maker({}), kind: 'editPerson', who: 5, race: 'giant', traits: ['hungry', 'shy'] }]);
  assert.equal(p.name, 'Tess Newby'); assert.equal(p.race, 'giant'); assert.notEqual(p.look, was); assert.deepEqual(p.traits, ['hungry', 'shy']);
  assert.notDeepEqual([...sim.context.rates[5]], [...rate]);
  fast(sim, 400); assert.deepEqual(problems(sim), []);
});

test('rule: every wear word is real, work clothes need a job, and nobody changes between doors', () => {
  const sim = createSim({ seed: 4, data, town: real }), seen = {};
  let street = 0, last = sim.state.people.map(p => p.wear);
  for (let i = 0; i < ticksFor(sim, 4); i++) {
    sim.tick();
    sim.state.people.forEach((p, k) => {
      assert.ok(WEARS.includes(p.wear), p.wear);
      if (p.wear !== last[k]) { if (p.at < 0 && p.trip && sim.state.t > (p.trip.start ?? 0) + 1 && p.trip.mode === 'walk') street++; last[k] = p.wear; }
      seen[`${p.lv}:${p.wear}`] = (seen[`${p.lv}:${p.wear}`] || 0) + 1;
      if (p.wear === 'work') assert.ok(p.job);
    });
  }
  sim.drainEvents();
  assert.equal(street, 0, 'someone changed on the pavement');
  for (const w of ['casual', 'work', 'sleep', 'sport', 'party', 'smart']) assert.ok(seen[`2:${w}`], `nobody at the background level wore ${w}: ${Object.keys(seen)}`);
});

test('people change for work, for bed and for going out: asleep in nightwear, at work in work clothes, home again in everyday clothes', () => {
  const sim = createSim({ seed: 4, data, town: real }), wrong = { sleep: 0, work: 0 }; let asleep = 0, atWork = 0, homeCasual = 0, homeAny = 0;
  for (let i = 0; i < ticksFor(sim, 3); i++) {
    sim.tick();
    if (i % 25) continue;
    for (const p of sim.state.people) {
      const a = p.act?.a;
      if (a === 'sleep') { asleep++; if (p.wear !== 'sleep') wrong.sleep++; }
      if (a === 'work' || a === 'site_work') { atWork++; if (p.wear !== 'work') wrong.work++; }
      if (a === 'watch_tv' || a === 'eat_home' || a === 'home_block') { homeAny++; if (p.wear === 'casual' || p.wear === 'winter') homeCasual++; }
    }
  }
  sim.drainEvents();
  assert.ok(asleep > 100 && atWork > 100 && homeAny > 100);
  assert.equal(wrong.sleep, 0); assert.equal(wrong.work, 0);
  assert.ok(homeCasual / homeAny > 0.99, `${homeCasual} of ${homeAny}`);
});

test('a cold day is the same day at every detail level, about as often as balance.json says, and moves if the knob does', () => {
  const sim = newSim(6); let cold = 0; const c = sim.context;
  for (let d = 0; d < 400; d++) cold += coldDay(c, c.clock.tickAt(d, 600)) ? 1 : 0;
  assert.ok(Math.abs(cold / 400 - c.k.wear.coldShare) < 0.05, `${cold}`);
  c.k.wear.coldShare = 0.9; let more = 0; for (let d = 0; d < 400; d++) more += coldDay(c, c.clock.tickAt(d, 600)) ? 1 : 0;
  assert.ok(more > 300);
});

test('a v6 save loads: everyone in everyday clothes, nobody loses anything, a newcomer can move in, and it saves again', () => {
  const save = gunzipSync(readFileSync(new URL('../fixtures/save-v6.json.gz', import.meta.url))).toString();
  assert.equal(JSON.parse(save).v, 6);
  const sim = createSim({ data, town: real, save });
  assert.equal(sim.state.v, SAVE_VERSION); assert.ok(sim.state.people.every(p => p.wear === 'casual'));
  sim.tick([maker({})]); fast(sim, 400); assert.deepEqual(problems(sim), []);
  assert.equal(sim.state.people.length, 301);
  const again = createSim({ data, town: real, save: sim.save(1) }); assert.equal(again.hash(), sim.hash());
});

test('same commands, same town: a newcomer does not break repeatability', () => {
  const go = () => { const sim = newSim(11); sim.tick([maker({})]); run(sim, 800); return sim.hash(); };
  assert.equal(go(), go());
});

test('a real v7 save loads: nobody has been brought by a friend yet', () => {
  const save = gunzipSync(readFileSync(new URL('../fixtures/save-v7.json.gz', import.meta.url))).toString();
  assert.equal(JSON.parse(save).v, 7);
  const sim = createSim({ data, town: real, save });
  assert.equal(sim.state.v, SAVE_VERSION); assert.deepEqual(sim.state.guests, []);
  for (let i = 0; i < 40; i++) sim.tick();
  assert.deepEqual(problems(sim), []);
});
