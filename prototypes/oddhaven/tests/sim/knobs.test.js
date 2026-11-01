// A number in balance.json that nothing reads is a lie. Two checks: every leaf is read at all (dead-data audit), and a
// sample moved to an odd value changes what the sim DOES (not "the file equals a constant", which passes for any orphan).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, newSim, run, ticksFor, town } from './helpers.js';
import { withKnobs } from '../../js/sim/data.js';
import { createSim } from '../../js/sim/index.js';
import { createClock } from '../../js/sim/clock.js';
import { startFeud, threadsOnLog } from '../../js/sim/threads.js';
import { castSpell } from '../../js/sim/spells.js';
import { inspectPerson } from '../../js/sim/snapshot.js';

import { buildWorld } from '../../js/world/build-world.js';
import { FIRST_MAP } from '../../js/world/first-map.js';
import { townFromWorld } from '../../js/sim/world-town.js';
import { officerTick, fighterTick, walkTo } from './m9-bot.js';

function tracked(obj, path, reads) {
  return new Proxy(obj, {
    get(target, key) {
      const v = target[key];
      if (typeof key !== 'string') return v;
      const p = path ? `${path}.${key}` : key;
      if (v && typeof v === 'object' && !Array.isArray(v)) return tracked(v, p, reads);
      reads.add(p);
      return v;
    },
  });
}
function leaves(obj, path = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (k === '_doc') continue;
    const p = path ? `${path}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) leaves(v, p, out); else out.push(p);
  }
  return out;
}

test('every number in balance.json is read by the sim', () => {
  const data = loadData(), reads = new Set(), want = leaves(data.balance);
  const sim = createSim({ seed: 3, data: { ...data, balance: tracked(data.balance, '', reads) }, town });
  const levels = ['off', 'essentials', 'full'];
  sim.tick([{ kind: 'focus', points: [{ x: 140, z: 140 }], party: [0, 1, 2, 3] }, ...sim.state.households.map((h, i) => ({ kind: 'autonomy', household: h.id, level: levels[i % 3] }))]);
  for (let i = 0; i < ticksFor(sim, 7); i++) {
    const cmds = [];
    if (i === 100) cmds.push({ kind: 'placeObstacle', edge: 'bridge' });
    if (i === 3000) cmds.push({ kind: 'clearObstacle', id: 1 });
    if (i % 400 === 0 && sim.state.trips[0]) cmds.push({ kind: 'flipCar', trip: sim.state.trips[0].id });
    if (i === 200) cmds.push({ kind: 'order', who: 4, order: { kind: 'chat', person: 40 } });
    if (i === 300) cmds.push({ kind: 'order', who: sim.state.people.find(p => p.job).id, order: { kind: 'work' } });
    sim.tick(cmds);
    sim.drainEvents();
  }
  // M2's control block: a jump, a party, a summoned car left out, a recap
  const fam = sim.state.households.find(h => h.members.length >= 2 && h.cars.some(id => sim.state.cars[id].at >= 0)), carId = fam.cars.find(id => sim.state.cars[id].at >= 0);
  sim.tick([{ kind: 'take', who: fam.members[0] }, { kind: 'partyAdd', who: fam.members[1] }, { kind: 'summon', car: carId, x: 0, z: 0, yaw: 0 }]);
  sim.tick([{ kind: 'pos', people: [[fam.members[0], 3, 3, 0, sim.context.roads.edges[0].id, true, 4]] }]);
  sim.tick([{ kind: 'release' }]);
  sim.tick(); sim.tick();
  // M3: a press within reach, and a passenger asking to get out
  const c = sim.context, [bld, plan] = [...c.buildingPlans].find(([, p]) => p.shutter), who = fam.members[0];
  sim.tick([{ kind: 'take', who }]);
  sim.tick([{ kind: 'press', who, building: bld, thing: 'shut-out' }]);
  sim.tick([{ kind: 'release' }]);
  let tr = null;
  for (let i = 0; i < 3000 && !tr; i++) { sim.tick(); tr = sim.state.trips.find(t => t.v > 3); }
  if (tr) { const p = sim.state.people.find(q => q.at >= 0 && !q.hold), id = p.id; sim.tick([{ kind: 'take', who: id }]); p.hold.ride = tr.id; (tr.riders ||= []).push(id); sim.tick([{ kind: 'rideOut', who: id }]); for (let i = 0; i < 40; i++) sim.tick(); sim.tick([{ kind: 'release' }]); }
  // M4: a player's hands on the timber chain
  const T = sim.context.town.timber, onShift = () => sim.state.crew.map(id => sim.state.people[id]).find(p => p.job === 'logger' && p.act);
  for (let i = 0; i < 4000 && !onShift(); i++) sim.tick();
  const L = onShift();
  assert.ok(L, 'nobody on shift');
  {
    const tree = sim.state.sites.trees.findIndex(x => x.st === 0), at = T.trees[tree];
    sim.tick([{ kind: 'take', who: L.id }]);
    sim.tick([{ kind: 'pos', people: [[L.id, at.x, at.z, 0]] }]);
    for (const q of [1, 0.6, 0]) { sim.tick([{ kind: 'work', who: L.id, verb: 'swing', tree, q }]); sim.tick(); sim.tick(); }
    sim.tick([{ kind: 'release' }]);
  }
  // M5: a fire with a sprinkler, an extinguisher, a player's engine, a paged crew, and a Moment looked at
  {
    const fc = sim.context, id = sim.state.fire.calls.length;
    void id;
    const off = fc.town.buildings.find(b => b.kind === 'office').id;
    sim.tick([{ kind: 'startFire', building: off }]);
    sim.happening();
    for (let i = 0; i < 400; i++) sim.tick();
    for (let i = 0; i < 3000 && !sim.state.people.some(q => q.job === 'firefighter' && q.act?.a === 'work' && !q.call); i++) sim.tick();
    const you = sim.state.people.find(q => q.job === 'firefighter' && q.act?.a === 'work' && !q.call) ?? sim.state.people.find(q => q.job === 'firefighter');
    sim.tick([{ kind: 'take', who: you.id }]);
    const shop = fc.town.buildings.find(b => b.kind === 'grocery' && !sim.context.burning.has(b.id));
    sim.tick([{ kind: 'startFire', building: shop.id }]);
    const plan = fc.buildingPlans.get(shop.id), t = plan.things.find(x => x.id === 'ext'), q = fc.frames.get(shop.id);
    const at = { x: q.cx + t.x * Math.cos(q.yaw) + t.z * Math.sin(q.yaw), z: q.cz - t.x * Math.sin(q.yaw) + t.z * Math.cos(q.yaw) };
    sim.tick([{ kind: 'pos', people: [[you.id, at.x, at.z, 0]] }]);
    sim.tick([{ kind: 'press', who: you.id, building: shop.id, thing: 'ext' }]);
    for (let i = 0; i < 200; i++) sim.tick();
    for (const r of sim.state.fire.calls) { const car = sim.state.cars[r.engine]; if (car.at >= 0) sim.tick([{ kind: 'summon', car: r.engine, x: 0, z: 0, yaw: 0 }]); }
    for (let i = 0; i < 1600; i++) sim.tick();
    sim.tick([{ kind: 'release' }]);
    // somebody asleep behind a jammed door: smoke wakes them, they cannot get out, the crew break in, the clinic takes them, the street brings a pie
    for (let i = 0; i < 4000 && !sim.state.people.some(q => q.act?.a === 'sleep' && !q.hold && !sim.context.burning.has(fc.places[q.at].building) && !sim.state.fire.repairs.some(j => j.b === fc.places[q.at].building) && fc.places[q.at].role === 'home'); i++) sim.tick();
    const sleeper = sim.state.people.find(q => q.act?.a === 'sleep' && !q.hold && !sim.state.fire.repairs.some(j => j.b === fc.places[q.at].building) && fc.places[q.at].role === 'home');
    sim.tick([{ kind: 'startFire', building: fc.places[sleeper.at].building, jam: true }]);
    for (let i = 0; i < 5000; i++) sim.tick();
    for (let i = 0; i < sim.clock.ticksPerDay * 2; i++) { sim.tick(); sim.drainEvents(); }
    // a player on the crew: the engine waits for them, they drive it to the fire
    for (let i = 0; i < 14000 && !sim.state.people.some(q => q.job === 'firefighter' && q.act?.a === 'work' && !q.call && !q.hold); i++) sim.tick();
    const driver = sim.state.people.find(q => q.job === 'firefighter' && q.act?.a === 'work' && !q.call && !q.hold);
    assert.ok(driver, 'no firefighter at work');
    if (driver) {
      sim.tick([{ kind: 'take', who: driver.id }]);
      const near = fc.town.buildings.filter(b => fc.buildingPlans.has(b.id) && !sim.state.fire.burnt[b.id] && !fc.burning.has(b.id) && b.kind === 'house').sort((p, q) => fc.roads.distance(fc.places[driver.work].node, p.node) - fc.roads.distance(fc.places[driver.work].node, q.node))[0];
      sim.tick([{ kind: 'startFire', building: near.id, noCall: true }]);
      sim.tick([{ kind: 'ringNow', building: near.id }]);
      for (let i = 0; i < 12; i++) sim.tick();
      let C = sim.state.fire.calls.find(x => x.crew.includes(driver.id));
      if (!C) { C = sim.state.fire.calls.find(x => x.st === 'turnout'); assert.ok(C, 'no engine waiting'); sim.tick([{ kind: 'release', who: driver.id }, { kind: 'take', who: C.crew[0] }]); }
      if (C) {
        sim.tick([{ kind: 'summon', car: C.engine, x: C.spot.x, z: C.spot.z, yaw: 0 }]);
        sim.tick(); sim.tick(); sim.tick(); sim.tick(); sim.tick();
        const row = sim.state.live.find(r => r.car === C.engine);
        if (row) { sim.tick([{ kind: 'carIn', who: C.crew.includes(driver.id) ? driver.id : C.crew[0], car: row.id }]); sim.tick([{ kind: 'pos', cars: [[row.id, C.spot.x, C.spot.z, 0, 0]] }]); for (let i = 0; i < 12; i++) sim.tick(); }
      }
      sim.tick([{ kind: 'release' }]);
      for (let i = 0; i < 400; i++) sim.tick();
    }
    // nobody on shift, and a player who never comes: the call waits, then it moves on
    for (let i = 0; i < 4000 && !sim.state.people.some(q => q.job === 'firefighter' && q.act?.a === 'work' && !q.call); i++) sim.tick();
    const lazy = sim.state.people.find(q => q.job === 'firefighter' && q.act?.a === 'work' && !q.call);
    const free = fc.town.buildings.filter(b => b.kind === 'house' && !sim.state.fire.burnt[b.id] && !fc.burning.has(b.id)), far = lazy && free.sort((p, q) => fc.roads.distance(fc.places[lazy.work].node, p.node) - fc.roads.distance(fc.places[lazy.work].node, q.node))[0].id;
    if (lazy) { sim.tick([{ kind: 'take', who: lazy.id }, { kind: 'startFire', building: far, jam: true }, { kind: 'ringNow', building: far }]); for (let i = 0; i < 1400; i++) sim.tick(); }
    sim.tick([{ kind: 'release' }]);
    // somebody inside, with a crew on the way, however long it takes to find them
    for (let n = 0; n < 6 && !sim.state.fire.stats.rescues; n++) {
      for (let i = 0; i < 3000 && !sim.state.people.some(q => q.act?.a === 'sleep'); i++) sim.tick();
      const z = sim.state.people.find(q => q.act?.a === 'sleep' && !fc.burning.has(fc.places[q.at].building) && !sim.state.fire.repairs.some(j => j.b === fc.places[q.at].building));
      if (z) sim.tick([{ kind: 'startFire', building: fc.places[z.at].building, jam: true }]);
      for (let i = 0; i < 2600; i++) sim.tick();
    }
    assert.ok(sim.state.fire.stats.rescues > 0, 'no rescue in the audit run');
    { const hurt = sim.state.people.find(q => q.at >= 0 && !q.hold && !q.call && q.act); hurt.hurt = 0.9; hurt.wake = sim.t + 1; }      // the clinic
    for (let i = 0; i < 3000; i++) sim.tick();
    // nobody on shift: the crew are paged in
    for (const p of sim.state.people) if (p.job === 'firefighter') p.dayOffset = 0;
    fc.jobById.firefighter = { ...fc.jobById.firefighter, days: [0, 7] };
    const house = fc.town.buildings.filter(b => b.kind === 'house').at(-1).id;
    sim.tick([{ kind: 'startFire', building: house }]);
    for (let i = 0; i < 2600; i++) sim.tick();
  }
  sim.save();
  sim.catchUp(1000);
  // M6: a feud hushed, a spell that goes wrong, a promotion that rankles, a person looked at
  {
    const fc = sim.context, s = sim.state, [a, b] = s.people.filter(p => !p.hold && !fc.foes.has(p.id)).reduce((o, p) => (o[0] && p.household !== o[0].household ? [o[0], o[1] ?? p] : o[0] ? o : [p, null]), [null, null]);
    const th = startFeud(fc, a, b, 'bins') ?? s.social.threads.find(x => x.k === 'feud');
    castSpell(fc, s.people[th.a], 'hush', { target: th.b });
    // whether a spell goes wrong is a hash of the moment: try until one has
    for (let i = 0; i < 60 && !reads.has('spells.wrongHeat'); i++) { a.mood = 0; a.sp = 0; a.quirks = ['bad_spells']; fc.fx[a.id] = { wrong: 50 }; s.people[th.a].mood = 0; s.people[th.a].sp = 0; fc.fx[th.a] = { wrong: 50 }; s.people[th.b].hu = 0; castSpell(fc, s.people[th.a], 'hush', { target: th.b }); for (let k = 0; k < 170; k++) sim.tick(); if (!fc.s.social.threads.includes(th)) fc.s.social.threads.push(th); }
    threadsOnLog(fc, { kind: 'promoted', who: s.people.find(p => p.work >= 0).id, t: s.t });
    inspectPerson(fc, s.people.find(p => fc.partner.has(p.id)).id);
  }

  // M9: the law and the rifts need real streets. The same tracked numbers, a real town, a stand-in officer and a stand-in hunter
  {
    const world = buildWorld(FIRST_MAP), real = townFromWorld(world, data.buildings), sim2 = createSim({ seed: 9, data: { ...data, balance: tracked(data.balance, '', reads) }, town: real }), S = sim2.state;
    for (let i = 0; i < 5 * sim2.clock.ticksPerDay; i++) { sim2.tick(); sim2.drainEvents(); }
    const off = S.people.find(p => p.job === 'officer'), w = S.people.find(p => p.job === 'rift_warden');
    sim2.tick([{ kind: 'take', who: off.id }]);
    for (let i = 0; i < 2400; i++) { if (!off.beat) { const C = S.law.calls.find(x => x.st === 'open' && x.k !== 'patrol'); if (C) sim2.tick([{ kind: 'law', who: off.id, verb: 'take', id: C.id }]); else { if (i % 100 === 0) sim2.tick([{ kind: 'startCall', call: ['theft', 'fender', 'lost_pet'][i % 3] }]); sim2.tick(); } } else officerTick(sim2, off.id, { how: 'arrest', pace: 20 }); sim2.drainEvents(); }
    sim2.tick([{ kind: 'startRift', site: real.riftSites[1].id, size: 'small', now: true }, { kind: 'take', who: w.id }]);
    const R = S.rifts.list[0]; if (R) { sim2.tick([{ kind: 'pos', people: [[w.id, R.x + 8, R.z, 0]] }]); for (let i = 0; i < 1600 && S.rifts.list.length; i++) { fighterTick(sim2, w.id); sim2.drainEvents(); } }
    // the rough end of it: everybody runs, a blow knocks you flat, and a car on a chase
    const hard = { ...data, monsters: { ...data.monsters, kinds: Object.fromEntries(Object.entries(data.monsters.kinds).map(([k, m]) => [k, { ...m, dmg: 200 }])) }, balance: tracked({ ...data.balance, law: { ...data.balance.law, fleeChance: 1, simCatchChance: 0.5 } }, '', reads) };
    const sim3 = createSim({ seed: 4, data: hard, town: real }), T = sim3.state, tick = n => { for (let i = 0; i < n; i++) { sim3.tick(); sim3.drainEvents(); } };
    while (sim3.t < sim3.clock.tickAt(1, 660)) tick(1);
    for (let i = 0; i < 40; i++) { sim3.tick([{ kind: 'startCall', call: 'theft' }]); tick(40); }
    const nurse = T.people.find(p => p.job === 'nurse'), cop = T.people.find(p => p.job === 'officer' && !p.beat && p.at === p.work) ?? T.people.find(p => p.job === 'officer' && !p.beat), plain = T.people.find(p => p.job === 'clerk' && p.at >= 0 && !p.hold);
    sim3.tick([{ kind: 'take', who: nurse.id }, { kind: 'take', who: cop.id }, { kind: 'startCall', call: 'theft' }]);
    tick(8);          // something on the radio and a played officer: the town waits a moment for them
    const hurt = T.people.find(p => p.at === p.home && !p.hold && !p.trip); hurt.hurt = 0.6; hurt.wake = sim3.t; tick(1);
    const mc = T.law.calls.find(x => x.k === 'medic'); if (mc) { sim3.tick([{ kind: 'law', who: nurse.id, verb: 'take', id: mc.id }]); for (let i = 0; i < 900 && nurse.beat; i++) officerTick(sim3, nurse.id, { pace: 20 }); }
    // a suspect runs, and the officer lets them go
    for (let i = 0; i < 40 && !cop.beat; i++) { sim3.tick([{ kind: 'startCall', call: 'theft' }]); tick(3); const th = T.law.calls.find(x => x.k === 'theft' && x.st === 'open'); if (th) sim3.tick([{ kind: 'law', who: cop.id, verb: 'take', id: th.id }]); }
    for (let i = 0; i < 900 && cop.beat && !T.law.calls.find(x => x.id === cop.beat.id)?.run; i++) officerTick(sim3, cop.id, { pace: 25 });
    tick(60); if (cop.beat) sim3.tick([{ kind: 'law', who: cop.id, verb: 'drop' }]);
    // a car, lights, a speeder, a chase, a cordon
    const van = T.cars.find(x => x.van && x.at >= 0 && x.base === cop.work) ?? T.cars.find(x => x.van && x.model === 'police_car');
    sim3.tick([{ kind: 'pos', people: [[cop.id, c.places[0].x, c.places[0].z, 0]] }, { kind: 'summon', car: van.id, x: c.places[0].x, z: c.places[0].z, yaw: 0 }]);
    const row = T.live.find(q => q.car === van.id); if (row) sim3.tick([{ kind: 'carIn', who: cop.id, car: row.id }]);
    sim3.tick([{ kind: 'law', who: cop.id, verb: 'lights' }]);
    for (let i = 0; i < 200 && !T.law.calls.some(x => x.k === 'speeding' && x.st === 'open'); i++) sim3.tick([{ kind: 'startCall', call: 'speeding' }]);
    const sp = T.law.calls.find(x => x.k === 'speeding' && x.st === 'open'); if (sp) { sim3.tick([{ kind: 'law', who: cop.id, verb: 'take', id: sp.id }]); for (let i = 0; i < 60 && cop.beat; i++) { const at = sp.who >= 0 ? sim3.positionOf(sp.who) : null; if (at && row) sim3.tick([{ kind: 'pos', cars: [[row.id, at.x, at.z, 0, 5]], people: [[cop.id, at.x, at.z, 0]] }]); else tick(1); } }
    sim3.tick([{ kind: 'release' }]); tick(4);
    const b0 = [...sim3.context.buildingPlans.keys()].find(q => sim3.context.town.buildings.find(x => x.id === q).kind === 'house');
    sim3.tick([{ kind: 'take', who: cop.id }, { kind: 'startFire', building: b0, cause: 'wiring' }]);
    for (let i = 0; i < 700; i++) { const cc = T.law.calls.find(x => x.k === 'cordon'); if (cc && cc.st === 'open' && !cop.beat) sim3.tick([{ kind: 'law', who: cop.id, verb: 'take', id: cc.id }]); else if (cop.beat) officerTick(sim3, cop.id, { pace: 25 }); else tick(1); sim3.drainEvents(); }
    sim3.tick([{ kind: 'release' }]);
    // nobody can hold it: a plain person, a big rift, and three crews knocked flat
    sim3.tick([{ kind: 'startRift', site: real.riftSites[2].id, size: 'big', now: true }, { kind: 'take', who: plain.id }]);
    const Q = T.rifts.list[0]; if (Q) { sim3.tick([{ kind: 'pos', people: [[plain.id, Q.x + 3, Q.z, 0]] }]); for (let i = 0; i < 6000 && T.rifts.list.length; i++) { fighterTick(sim3, plain.id); sim3.drainEvents(); } }
  }

  const dead = want.filter(p => !reads.has(p));
  assert.deepEqual(dead, []);
});

test('an odd clock is the clock: a 7-minute day has 1,680 ticks', () => {
  const c = createClock({ ...loadData().balance.clock, realMinutesPerDay: 7 });
  assert.equal(c.ticksPerDay, 1680);
  const sim = newSim(1, withKnobs(loadData(), { clock: { realMinutesPerDay: 7 } }));
  assert.equal(sim.clock.ticksPerDay, 1680);
});

test('population knobs make that many people', () => {
  const sim = newSim(1, withKnobs(loadData(), { population: { people: 137, households: 53 } }));
  assert.equal(sim.state.people.length, 137);
  assert.equal(sim.state.households.length, 53);
});

test('need decay: doubling hunger empties stomachs faster', () => {
  const low = k => {
    const data = withKnobs(loadData(), { needs: { decayPerHour: { food: k } } });
    const sim = newSim(1, data), food = sim.context.needIds.indexOf('food');
    run(sim, ticksFor(sim, 1.2));
    return sim.state.people.reduce((n, p) => n + sim.needsOf(p.id)[food], 0);
  };
  assert.ok(low(0.17) < low(0.03));
});

test('bills: a 5-day cycle bills on day 5 and 10', () => {
  const sim = newSim(1, withKnobs(loadData(), { economy: { billsEveryDays: 5 } })), days = [];
  for (let i = 0; i < ticksFor(sim, 11); i++) { sim.tick(); for (const e of sim.drainEvents()) if (e.kind === 'bills') days.push(sim.clock.day(e.t)); }
  assert.deepEqual(days, [5, 10]);
});

test('orders.max: a queue of five takes five', () => {
  const sim = newSim(1, withKnobs(loadData(), { orders: { max: 5 } })), p = sim.state.people.find(x => x.retired);
  run(sim, 3);
  const c = sim.context, order = { kind: 'order', who: p.id, order: { kind: 'go', place: c.places[0].id } };
  sim.tick(Array(9).fill(order));
  const taken = 9 - sim.drainEvents().filter(e => e.kind === 'cmd.refused').length;
  assert.ok(taken >= 5 && taken <= 7, `${taken} taken`); // five queued, and up to two already started
});

test('the reset timer: 7 seconds means 7 seconds', () => {
  const sim = newSim(1, withKnobs(loadData(), { traffic: { resetSeconds: 7, invoice: { flipped: 123 } } })), c = sim.context;
  let trip;
  for (let i = 0; i < 4000 && !trip; i++) { sim.tick(); trip = sim.state.trips.find(x => x.car >= 0); }
  sim.tick([{ kind: 'flipCar', trip: trip.id }]);
  run(sim, 7 * c.clock.tps - 2);
  assert.equal(trip.state, 'flipped');
  run(sim, 3);
  assert.equal(trip.state, 'rail');
  assert.equal(sim.state.households[sim.state.cars[trip.car].household].ledger.tow, -123);
});

test('the snapshot radius follows the level radius: a tiny L0 radius means almost no L0', () => {
  const count = r => {
    const sim = newSim(1, withKnobs(loadData(), { levels: { l0Radius: r } }));
    sim.tick([{ kind: 'focus', points: [{ x: 140, z: 140 }], party: [] }]);
    run(sim, 6);
    return sim.state.people.filter(p => p.lv === 0).length;
  };
  assert.ok(count(5) < count(160));
});

test('walking speed moves arrival times', () => {
  const walkEnd = v => {
    const sim = newSim(1, withKnobs(loadData(), { travel: { walkSpeed: v } })), c = sim.context;
    const p = sim.state.people.find(x => x.retired && x.car < 0), park = c.places.filter(x => x.role !== 'home').sort((a, b) => c.roads.distance(c.places[p.home].node, a.node) - c.roads.distance(c.places[p.home].node, b.node)).find(x => c.roads.distance(c.places[p.home].node, x.node) > 40);
    sim.tick(); sim.tick([{ kind: 'order', who: p.id, order: { kind: 'go', place: park.id } }]);
    for (let i = 0; i < 400; i++) { sim.tick(); if (p.trip?.mode === 'walk') return p.trip.end - p.trip.start; }
    return null;
  };
  const fast = walkEnd(11), slow = walkEnd(2);
  assert.ok(fast && slow && fast < slow, `${fast} vs ${slow}`);
});
