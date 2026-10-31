// M2: the room runs the Worker's sim with commands from several clients, and a save moves between them whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoom } from '../js/sim/room.js';
import { createSim } from '../js/sim/index.js';
import { createDriver } from '../js/sim/driver.js';
import { createMirror } from '../js/sim/snapshot.js';
import { DATA_FILES } from '../js/sim/data.js';
import { fakeTown } from '../js/sim/fake-town.js';
import { gzipText, gunzipText } from '../js/sim/save.js';
import { problems } from '../js/sim/audit.js';

const data = Object.fromEntries(DATA_FILES.map(f => [f, JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'))]));
const town = fakeTown();
const client = () => { const c = { in: [], mirror: createMirror(), send: m => { c.in.push(m); if (m.type === 'snap') c.mirror.apply(m); } }; return c; };
const pump = (room, ms) => { for (let t = 0; t <= ms; t += 50) room.pump(t + (pump.t ||= 0)); pump.t += ms + 50; };

test('two clients in one room: each gets the town, each plays their own person, neither can touch the other', () => {
  const room = createRoom({ data, town, seed: 3 }), a = client(), b = client(), ia = room.join(a.send), ib = room.join(b.send);
  assert.notEqual(ia, ib);
  assert.equal(a.in[0].type, 'ready'); assert.equal(b.in[0].you, ib);
  room.message(ia, { type: 'cmd', cmd: { kind: 'focus', points: [{ x: 100, z: 100 }], party: [] } });
  room.message(ib, { type: 'cmd', cmd: { kind: 'focus', points: [{ x: 2600, z: 100 }], party: [] } });
  room.message(ia, { type: 'cmd', cmd: { kind: 'take', who: 1, owner: ib } });        // a lie about who is asking: the room stamps it
  room.message(ib, { type: 'cmd', cmd: { kind: 'take', who: 2 } });
  room.message(ib, { type: 'cmd', cmd: { kind: 'take', who: 1 } });
  pump(room, 1000);
  assert.equal(room.sim.state.people[1].hold.owner, ia); assert.equal(room.sim.state.people[2].hold.owner, ib);
  assert.ok(b.in.some(m => m.type === 'snap' && m.events.some(e => e.kind === 'cmd.refused' && e.owner === ib)));
  assert.equal(room.sim.state.focus.points.length, 2, 'both screens stay lit');
  room.message(ia, { type: 'cmd', cmd: { kind: 'pos', people: [[1, 321, 123, 0]] } });
  pump(room, 500);
  assert.equal(b.mirror.people.get(1)?.x, 321, 'the other screen sees them move');
  assert.deepEqual(problems(room.sim), []);
  room.leave(ia);
  pump(room, 500);
  assert.equal(room.sim.state.people[1].hold, undefined, 'leaving hands them back');
  assert.ok(room.sim.state.people[2].hold);
  assert.deepEqual(problems(room.sim), []);
});

test('the room holds 1x, and being played holds it there: speed is not the client\'s to set', () => {
  const room = createRoom({ data, town, seed: 3 }), a = client(), id = room.join(a.send);
  room.message(id, { type: 'speed', x: 4 }); room.message(id, { type: 'turbo', x: 40 });
  const t0 = room.sim.t;
  pump(room, 4000);
  assert.ok(room.sim.t - t0 <= 17, String(room.sim.t - t0));
});

test('a save moves Worker -> room -> Worker with not a byte changed, holds, party and live cars included', async () => {
  // the Worker's end: the same sim + driver the Worker file wraps
  const sim = createSim({ seed: 8, data, town }), d = createDriver({ sim, post: () => {} });
  d.command({ kind: 'focus', points: [{ x: 140, z: 140 }], party: [] }); d.stepNow(sim.clock.ticks(70));
  const driver = sim.state.people.find(p => p.trip?.mode === 'drive');
  d.command({ kind: 'take', who: driver.id }); d.command({ kind: 'partyAdd', who: (driver.id + 1) % 300 }); d.stepNow(3);
  const text = sim.save(), gz = await gzipText(text), h0 = sim.hash();
  const room = createRoom({ data, town, save: await gunzipText(gz), paused: true }), a = client(), id = room.join(a.send);
  assert.equal(a.in[0].hash, h0, 'loaded in the room: same hash');
  pump(room, 500);
  assert.equal(room.sim.t, sim.t, 'paused: nothing ran');
  room.message(id, { type: 'save', id: 1 });
  const out = a.in.find(m => m.type === 'saved');
  assert.equal(out.text, text, 'byte for byte');
  const back = createSim({ data, town, save: out.text });
  assert.equal(back.hash(), h0); assert.equal(back.save(), text);
  back.tick([{ kind: 'release' }]); sim.tick([{ kind: 'release' }]);
  for (let i = 0; i < 400; i++) { back.tick(); sim.tick(); }
  assert.equal(back.hash(), sim.hash(), 'and they carry on identically');
  assert.deepEqual(problems(back), []);
});

test('a room run forward by commands matches a sim run forward by the same commands', () => {
  const room = createRoom({ data, town, seed: 5 }), a = client(), id = room.join(a.send), plain = createSim({ seed: 5, data, town });
  room.message(id, { type: 'cmd', cmd: { kind: 'take', who: 7 } });
  room.driver.stepNow(1);
  plain.tick([{ kind: 'focus', points: [], party: [] }, { kind: 'take', who: 7, owner: id }]);
  void plain;
  assert.equal(room.sim.state.people[7].hold.owner, id);
  for (let i = 0; i < 60; i++) { room.driver.stepNow(1); plain.tick(); }
  assert.equal(room.sim.hash(), plain.hash());
});
