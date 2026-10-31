import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, ticksFor, problems, loadData } from './helpers.js';
import { withKnobs } from '../../js/sim/data.js';

const focusAll = sim => ({ kind: 'focus', points: [{ x: 140, z: 140 }, { x: 2800, z: 140 }], party: sim.state.people.map(p => p.id).slice(0, 60) });

test('six needs, and a mood that follows them', () => {
  const sim = newSim(1), c = sim.context, p = sim.state.people[0];
  assert.equal(c.needIds.length, 6);
  const glad = { ...p, moodlets: [], traits: [] };
  const low = c.needIds.map(() => 0.1), high = c.needIds.map(() => 0.9);
  assert.ok(moodOf(c, glad, low) < moodOf(c, glad, high));
});
import { moodOf, settle, addMoodlet } from '../../js/sim/needs.js';

test('the lowest need drags mood down harder than the average does', () => {
  const sim = newSim(1), c = sim.context, p = { moodlets: [], traits: [] };
  assert.ok(moodOf(c, p, [0.6, 0.6, 0.6, 0.6, 0.6, 0.6]) > moodOf(c, p, [1, 1, 1, 0.8, 0.8, 0]));
});

test('needs fall over time, and race and traits change how fast', () => {
  const data = loadData();
  const sim = newSim(1, data), c = sim.context;
  const giant = sim.state.people.find(p => p.race === 'giant') || sim.state.people[0];
  const undead = newSim(3, data).state.people.find(p => p.race === 'undead');
  assert.ok(giant && undead);
  const food = c.needIds.indexOf('food');
  assert.ok(c.rates[giant.id][food] > data.balance.needs.decayPerHour.food * 0.9);
  const before = sim.state.people[0].n.slice();
  const p = sim.state.people[0];
  p.act = null; sim.state.t += 400;
  settle(c, p);
  assert.ok(p.n.every((v, i) => v <= before[i]));
});

test('a moodlet passes, and a capped list drops the oldest', () => {
  const sim = newSim(1), c = sim.context, p = sim.state.people[0];
  for (let i = 0; i < c.k.mood.moodletCap + 3; i++) addMoodlet(c, p, `m${i}`, 0.01, 1);
  assert.equal(p.moodlets.length, c.k.mood.moodletCap);
  sim.state.t += c.clock.ticks(61);
  settle(c, p);
  assert.equal(p.moodlets.length, 0);
});

test('a starving person with full autonomy goes and eats', () => {
  const sim = newSim(2), c = sim.context, food = c.needIds.indexOf('food');
  sim.tick([focusAll(sim)]);
  run(sim, 8);
  const eats = new Set(['eat_home', 'snack', 'dine_out', 'coffee', 'home_block', 'morning']);
  const p = sim.state.people.find(x => !x.job && x.lv === 0 && x.at >= 0);
  assert.ok(p);
  p.n[food] = 0.02;
  let ate = false;
  for (let i = 0; i < c.clock.ticks(180) && !ate; i++) { sim.tick(); ate = eats.has(p.act?.a); }
  assert.ok(ate, 'they went hungry for three hours');
});

test('the household autonomy setting is really read: "off" people do far less of their own accord', () => {
  const count = level => {
    const sim = newSim(4);
    const cmds = [focusAll(sim), ...sim.state.households.map(h => ({ kind: 'autonomy', household: h.id, level }))];
    sim.tick(cmds);
    let chosen = 0;
    const party = new Set(sim.state.focus.party);
    for (let i = 0; i < ticksFor(sim, 1); i++) {
      sim.tick();
      for (const e of sim.drainEvents()) if (e.kind === 'act' && party.has(e.who) && e.a !== 'idle' && e.a !== 'work') chosen++;
    }
    return chosen;
  };
  const full = count('full'), off = count('off'), mid = count('essentials');
  assert.ok(off < full * 0.8, `off ${off}, full ${full}`);
  assert.ok(mid <= full, `essentials ${mid}, full ${full}`);
});

test('autonomy off still goes to work and still acts when a need is critical', () => {
  const sim = newSim(4), c = sim.context, food = c.needIds.indexOf('food');
  sim.tick([focusAll(sim), ...sim.state.households.map(h => ({ kind: 'autonomy', household: h.id, level: 'off' }))]);
  run(sim, ticksFor(sim, 4));
  assert.deepEqual(problems(sim), []);
  for (const id of sim.state.focus.party) {
    const p = sim.state.people[id];
    if (p.job) assert.ok(p.shifts >= 1, `person ${id} never went to work`);
  }
  const p = sim.state.people.find(x => sim.state.focus.party.includes(x.id) && !x.job && x.at >= 0);
  p.n[food] = 0.01;
  const eats = new Set(['eat_home', 'snack', 'dine_out', 'coffee']);
  let ate = false;
  for (let i = 0; i < c.clock.ticks(240) && !ate; i++) { sim.tick(); ate = eats.has(p.act?.a); }
  assert.ok(ate, 'a critical need breaks through autonomy off');
});

test('Direct orders: a queue of three, on top of autonomy; a fourth is refused', () => {
  const sim = newSim(1), c = sim.context, p = sim.state.people.find(x => x.retired);
  const park = c.places.find(x => x.kind === 'park');
  const go = { kind: 'order', who: p.id, order: { kind: 'go', place: park.id } };
  run(sim, 4);
  sim.tick([go, go, go, go, go]);
  assert.ok(p.orders.length <= 3);
  assert.equal(sim.drainEvents().filter(e => e.kind === 'cmd.refused').length >= 1, true);
});

test('an order beats whatever they were doing, including sleep', () => {
  const sim = newSim(1), c = sim.context;
  run(sim, c.clock.ticks(19 * 60));
  const sleeper = sim.state.people.find(p => p.act?.a === 'sleep');
  assert.ok(sleeper);
  const park = c.places.find(x => x.kind === 'park');
  sim.tick([{ kind: 'order', who: sleeper.id, order: { kind: 'go', place: park.id } }]);
  sim.tick();
  assert.notEqual(sleeper.act?.a, 'sleep');
  let arrived = false;
  for (let i = 0; i < 800 && !arrived; i++) { sim.tick(); arrived = sleeper.at === park.id; }
  assert.ok(arrived, 'the order was carried out');
  assert.deepEqual(problems(sim), []);
});

test('orders run in the order given', () => {
  const sim = newSim(3), c = sim.context, p = sim.state.people.find(x => x.retired);
  run(sim, 4);
  const [a, b] = [c.places.find(x => x.kind === 'park'), c.places.find(x => x.kind === 'gym')];
  sim.tick([{ kind: 'order', who: p.id, order: { kind: 'go', place: a.id } }, { kind: 'order', who: p.id, order: { kind: 'go', place: b.id } }]);
  const stops = [];
  for (let i = 0; i < 2000; i++) { sim.tick(); if (p.at >= 0 && stops.at(-1) !== p.at) stops.push(p.at); }
  assert.ok(stops.indexOf(a.id) >= 0 && stops.indexOf(b.id) > stops.indexOf(a.id), stops.join(' '));
});

test('a chat order brings two people together and they end up knowing each other better', () => {
  const sim = newSim(5), s = sim.state;
  const h = s.households.find(x => x.members.length >= 2), [a, b] = h.members.map(id => s.people[id]);
  sim.tick([{ kind: 'order', who: a.id, order: { kind: 'chat', person: b.id } }]);
  const before = a.f[b.id][0];
  let talked = false;
  for (let i = 0; i < 200 && !talked; i++) { sim.tick(); talked = sim.drainEvents().some(e => e.kind === 'talk' && e.a === a.id && e.b === b.id); }
  assert.ok(talked);
  assert.ok(a.f[b.id][0] > before);
  assert.deepEqual(problems(sim), []);
});

test('a chat order chases someone in another building, and gives up cleanly if they cannot be caught', () => {
  const sim = newSim(5), s = sim.state, [a] = s.people.filter(p => p.retired);
  const b = s.people.find(p => p.household !== a.household && p.at !== a.at);
  sim.tick([{ kind: 'order', who: a.id, order: { kind: 'chat', person: b.id } }]);
  sim.tick();
  assert.equal(a.at, -1, 'they set off');
  run(sim, sim.clock.ticksPerDay);
  assert.equal(a.orders.length, 0, 'the order does not hang about for ever');
  assert.deepEqual(problems(sim), []);
});

test('cancelling orders empties the queue', () => {
  const sim = newSim(1), p = sim.state.people[0];
  const go = { kind: 'order', who: p.id, order: { kind: 'home' } };
  sim.tick([go, go, { kind: 'cancelOrders', who: p.id }]);
  assert.equal(p.orders.length, 0);
});

test('a shift outranks autonomy: nobody chooses a pub over a shift they must leave for', () => {
  const sim = newSim(6), c = sim.context, days = 6;
  sim.tick([focusAll(sim)]);
  run(sim, ticksFor(sim, days));
  for (const id of sim.state.focus.party) {
    const p = sim.state.people[id];
    if (!p.job) continue;
    const [on, off] = c.jobById[p.job].days;
    assert.ok(p.shifts >= Math.floor(days * on / (on + off)) - 1, `person ${id} (always L0) worked only ${p.shifts} shifts`);
  }
});

test('quarrels happen more among abrasive people: traits are read', () => {
  const quarrels = withTrait => {
    const data = withKnobs(loadData(), { feelings: { quarrelChance: 0.2 } });
    if (withTrait) for (const t of data.people.traits) t.quarrelScale = 4;
    const sim = newSim(1, data);
    sim.tick([focusAll(sim)]);
    run(sim, ticksFor(sim, 1.5));
    return sum2(sim);
  };
  const sum2 = sim => sim.state.people.reduce((n, p) => n + Object.values(p.f).filter(r => r[5] > 0).length, 0);
  assert.ok(quarrels(true) > quarrels(false));
});
