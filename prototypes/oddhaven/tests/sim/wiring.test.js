// The wiring test (PLAN M3): every lever, button and plate in town does what its data says. The expected result is worked out from
// data/wiring.json row by row, not written here, so a thing whose wire does nothing fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, problems } from './helpers.js';
import { createSim } from '../../js/sim/index.js';
import { realTown } from '../door-list.js';
import { mechValue, fire, timers } from '../../js/sim/wiring.js';
import { toWorld } from '../../js/sim/interior.js';

const T = realTown(), data = loadData();
const newTown = () => { const sim = createSim({ seed: 21, data, town: T.town }); return { sim, c: sim.context }; };

test('every wired thing, in every building, does exactly what its data says', () => {
  const { sim, c } = newTown(), S = sim.state, who = S.people[0], counts = {};
  let wires = 0;
  for (const [b, plan] of c.buildingPlans) {
    for (const t of plan.things) {
      counts[t.kind] = (counts[t.kind] || 0) + 1;
      for (const w of plan.wires.filter(x => x.from === t.id)) {
        // gates are fired by what feeds them, tested below; a chest pays once, tested below
        if (t.kind === 'gate') continue;
        const before = Object.fromEntries(w.do.filter(a => a.target).map(a => [a.target, mechValue(c, b, a.target)]));
        const rev = c.mechRev, n = fire(c, b, t.id, w.on, who);
        assert.ok(n >= 1, `${b} ${t.id} heard nothing`);
        for (const a of w.do) {
          if (a.act === 'toggle') assert.equal(mechValue(c, b, a.target), before[a.target] ? 0 : 1, `${b} ${t.id} ${w.on}: ${a.target}`);
          else if (a.act === 'set') assert.equal(mechValue(c, b, a.target), a.value, `${b} ${t.id} ${w.on}: ${a.target}`);
          else if (a.act === 'pay') assert.ok(mechValue(c, b, `once:${a.once}`), `${b} ${t.id} paid`);
        }
        if (Object.keys(before).length) assert.ok(c.mechRev > rev || Object.entries(before).every(([k, v]) => mechValue(c, b, k) === v), `${t.id} changed nothing`);
        wires++;
      }
    }
  }
  console.log(`    ${wires} wires fired: ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  for (const k of ['switch', 'button', 'lever', 'plate']) assert.ok(counts[k] > 0, k);
  assert.deepEqual(problems(sim), []);
});

test('every switch has a light, every button a door, nothing wired to something that is not there', () => {
  const { c } = newTown();
  for (const [b, plan] of c.buildingPlans) {
    const rooms = new Set(plan.rooms.map(r => r.id)), doors = new Set(plan.doors.map(d => d.id)), things = new Set(plan.things.map(t => t.id));
    for (const w of plan.wires) {
      assert.ok(things.has(w.from), `${b}: a wire from nothing (${w.from})`);
      for (const a of w.do) {
        if (!a.target) continue;
        const [kind, id] = a.target.split(':');
        if (kind === 'light') assert.ok(rooms.has(id), `${b} ${a.target}`);
        if (kind === 'door') assert.ok(doors.has(id), `${b} ${a.target}`);
        if (kind === 'thing') assert.ok(things.has(id), `${b} ${a.target}`);
      }
    }
    for (const t of plan.things) if (t.kind === 'switch' || t.kind === 'button' || t.kind === 'lever') assert.ok(plan.wires.some(w => w.from === t.id), `${b}: ${t.id} does nothing`);
  }
});

test('the test room: wrong levers, nothing; right levers, stand on the plate, the strongroom opens and stays open; the chest pays once', () => {
  const { sim, c } = newTown(), [b, plan] = [...c.buildingPlans].find(([, p]) => p.vault), door = `door:${plan.vault.door}`, fr = c.frames.get(b);
  const at = id => { const t = plan.things.find(x => x.id === id), q = toWorld(fr, t.x, t.z); return [q.x, q.z]; };
  const who = sim.state.people.find(p => p.at >= 0).id, h = sim.state.households[sim.state.people[who].household];
  sim.tick([{ kind: 'take', who }]);
  const stand = (id, cmd) => { const [x, z] = at(id); sim.tick([{ kind: 'pos', people: [[who, x, z, 0, null, null, null, 0, -1]] }]); sim.tick([cmd]); };
  stand('plate', { kind: 'plate', who, building: b, thing: 'plate', on: true });
  assert.equal(mechValue(c, b, door), 0, 'the plate alone opened it');
  stand('lever-b', { kind: 'press', who, building: b, thing: 'lever-b' });
  stand('lever-a', { kind: 'press', who, building: b, thing: 'lever-a' });
  assert.equal(mechValue(c, b, door), 0, 'the wrong levers opened it');
  stand('lever-b', { kind: 'press', who, building: b, thing: 'lever-b' });
  assert.equal(mechValue(c, b, door), 1, 'the right levers on the plate did not open it');
  stand('plate', { kind: 'plate', who, building: b, thing: 'plate', on: false });
  assert.equal(mechValue(c, b, door), 1, 'it shut again');
  const money = h.money;
  stand('chest', { kind: 'press', who, building: b, thing: 'chest' });
  assert.equal(h.money, money + 40);
  sim.drainEvents();
  stand('chest', { kind: 'press', who, building: b, thing: 'chest' });
  assert.equal(h.money, money + 40, 'paid twice');
  assert.ok(sim.drainEvents().some(e => e.kind === 'mech.empty'));
  assert.deepEqual(problems(sim), []);
});

test('you have to be standing there, and playing someone', () => {
  const { sim, c } = newTown(), [b, plan] = [...c.buildingPlans].find(([, p]) => p.garage), t = plan.things.find(x => x.id === 'gd-out'), door = `door:${plan.garage.door}`;
  sim.tick([{ kind: 'press', who: 3, building: b, thing: t.id }]);
  assert.ok(sim.drainEvents().some(e => e.why === 'not yours')); assert.equal(mechValue(c, b, door), 0);
  sim.tick([{ kind: 'take', who: 3 }]);
  sim.tick([{ kind: 'pos', people: [[3, 0, 0, 0]] }]);
  sim.tick([{ kind: 'press', who: 3, building: b, thing: t.id }]);
  assert.ok(sim.drainEvents().some(e => e.why === 'too far away')); assert.equal(mechValue(c, b, door), 0);
  const q = toWorld(c.frames.get(b), t.x, t.z);
  sim.tick([{ kind: 'pos', people: [[3, q.x, q.z, 0]] }]); sim.tick([{ kind: 'press', who: 3, building: b, thing: t.id }]);
  assert.equal(mechValue(c, b, door), 1);
});

test('shops shutter by their hours, a save keeps it, a person can still get out', () => {
  const { sim, c } = newTown(), [b, plan] = [...c.buildingPlans].find(([, p]) => p.kind === 'grocery'), door = `door:${plan.shutter}`;
  assert.equal(mechValue(c, b, door), 0, 'open at 06:00 with hours 7-22');
  for (let i = 0; i < sim.clock.ticks(90); i++) sim.tick();
  assert.equal(mechValue(c, b, door), 1, 'shut at 07:30');
  const copy = createSim({ data, town: T.town, save: sim.save() });
  assert.equal(copy.hash(), sim.hash());
  timers(c, 23 * 60);
  assert.equal(mechValue(c, b, door), 0);
  fire(c, b, 'shut-in', 'press', sim.state.people[0]);
  assert.equal(mechValue(c, b, door), 1, 'the inside button should raise it');
});

test('near the camera, people put the lights on in the evening and off at bedtime; the same switches you press', () => {
  const { sim, c } = newTown(), S = sim.state, h = S.households.find(x => c.places[x.home].kind === 'house'), pl = c.places[h.home];
  let lit = false, darkAfter = false, on = 0;
  for (let i = 0; i < 1.2 * sim.clock.ticksPerDay; i++) {
    sim.tick(i % 8 ? [] : [{ kind: 'focus', points: [{ x: pl.x, z: pl.z }], party: h.members }]);
    sim.drainEvents();
    const n = Object.keys(S.mech[pl.building] || {}).filter(k => k.startsWith('light:')).length;
    if (n > on) lit = true;
    if (lit && n < on) darkAfter = true;
    on = n;
  }
  assert.ok(lit, 'nobody turned a light on'); assert.ok(darkAfter, 'nobody turned a light off');
});
