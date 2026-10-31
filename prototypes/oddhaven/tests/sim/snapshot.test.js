import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, loadData } from './helpers.js';
import { createSnapshotter, createMirror, rosterOf, inspectPerson } from '../../js/sim/snapshot.js';
import { createDriver } from '../../js/sim/driver.js';

const focus = { kind: 'focus', points: [{ x: 140, z: 140 }], party: [0] };

test('the client mirror always matches the visible town, and L2 people are never sent', () => {
  const sim = newSim(1), snaps = createSnapshotter(sim), mirror = createMirror();
  sim.tick([focus]);
  for (let i = 0; i < 2500; i++) {
    sim.tick();
    mirror.apply(snaps.snapshot(sim.drainEvents()));
    if (i % 97 !== 0 || sim.t % 4) continue;
    const visible = sim.state.people.filter(p => p.lv < 2);
    assert.equal(mirror.people.size, visible.length);
    for (const p of visible) {
      const m = mirror.people.get(p.id), pos = sim.positionOf(p.id);
      assert.equal(m.a ?? null, p.act ? p.act.a : null);
      assert.ok(Math.hypot(m.x - pos.x, m.z - pos.z) < 0.2);
    }
  }
});

test('a snapshot stays small at the busiest moment of a day, close to the target of 8 KB a tick', () => {
  const sim = newSim(2), snaps = createSnapshotter(sim);
  sim.tick([{ kind: 'focus', points: [{ x: 140, z: 140 }], party: [] }]);
  run(sim, 10);
  snaps.snapshot(sim.drainEvents());
  let worst = 0, total = 0, n = 0;
  for (let i = 0; i < 3840; i++) {
    sim.tick();
    const bytes = JSON.stringify(snaps.snapshot(sim.drainEvents()), (k, v) => (k === 'routes' ? undefined : v)).length;
    worst = Math.max(worst, bytes); total += bytes; n++;
  }
  console.log(`[oddhaven] snapshot: ${(total / n / 1024).toFixed(2)} KB average, ${(worst / 1024).toFixed(2)} KB worst`);
  assert.ok(total / n < 8 * 1024);
});

test('a car on screen comes with its route, sent once', () => {
  const sim = newSim(1), snaps = createSnapshotter(sim);
  sim.tick([focus]);
  const seen = new Map();
  let again = 0;
  for (let i = 0; i < 1500; i++) {
    sim.tick();
    const snap = snaps.snapshot(sim.drainEvents());
    for (const id of Object.keys(snap.routes || {})) { if (seen.has(id)) again++; seen.set(id, true); }
    for (const car of snap.cars) assert.ok(seen.has(car[2]), 'a car arrived before its route');
  }
  assert.equal(again, 0);
  assert.ok(seen.size > 0);
});

test('the roster tells the client everything fixed, and every id in it resolves', () => {
  const sim = newSim(1), r = rosterOf(sim.context);
  assert.equal(r.people.length, sim.state.people.length);
  assert.equal(r.clock.ticksPerSecond, 4);
  for (const p of r.people) {
    assert.ok(r.places[p.home]);
    if (p.job) assert.ok(r.jobs[p.job].title);
  }
  JSON.stringify(r);
});

test('inspect gives the details panel without moving anything', () => {
  const sim = newSim(1), h = sim.hash(), d = inspectPerson(sim.context, 3);
  assert.equal(Object.keys(d.needs).length, 6);
  assert.equal(sim.hash(), h);
  assert.equal(inspectPerson(sim.context, 9999), null);
});

test('the driver holds speed at 1x while someone has control, and pause runs nothing', () => {
  const sim = newSim(1), out = [], d = createDriver({ sim, post: m => out.push(m) });
  d.pump(0);
  d.setSpeed(3);
  d.pump(1000);
  const threeX = sim.t;
  assert.equal(threeX, 12);
  d.setControlled(true);
  d.pump(2000);
  assert.equal(sim.t - threeX, 4);
  d.setControlled(false);
  d.setSpeed(0);
  const paused = sim.t;
  d.pump(5000);
  assert.equal(sim.t, paused);
  d.setSpeed(7);
  assert.equal(d.speed, 0, 'a speed that does not exist is ignored');
  assert.ok(out.every(m => m.type === 'snap'));
});

test('a sleeping tab drops its backlog instead of leaping the clock', () => {
  const sim = newSim(1), d = createDriver({ sim, post() {}, maxStepsPerPump: 10 });
  d.pump(0);
  d.pump(3600000);
  assert.equal(sim.t, 10);
  d.pump(3600250);
  assert.equal(sim.t, 11);
});

test('worker.js speaks its protocol (run under node with a stand-in for self)', async () => {
  const sent = [], listeners = [];
  globalThis.self = { postMessage: m => sent.push(m), addEventListener: (_, f) => listeners.push(f) };
  const realSet = globalThis.setInterval, ivs = [];
  globalThis.setInterval = f => { ivs.push(f); return ivs.length; };
  await import('../../js/sim/worker.js');
  const send = async msg => { for (const f of listeners) await f({ data: msg }); };
  await send({ type: 'init', seed: 3, data: loadData() });
  assert.equal(sent[0].type, 'ready');
  assert.equal(sent[0].roster.people.length, 300);
  await send({ type: 'cmd', cmd: focus });
  await send({ type: 'step', n: 8 });
  const snap = sent.filter(m => m.type === 'snap').at(-1);
  assert.equal(snap.t, 8);
  assert.ok(snap.people.length > 0, 'the focus reached the sim');
  await send({ type: 'inspect', id: 2 });
  assert.equal(sent.at(-1).type, 'inspected');
  await send({ type: 'save', id: 'a', now: 123 });
  const saved = sent.at(-1);
  assert.equal(saved.type, 'saved');
  await send({ type: 'init', save: new Uint8Array(saved.bytes), data: loadData() });
  await send({ type: 'step', n: 1 });
  assert.equal(sent.filter(m => m.type === 'snap').at(-1).t, 9, 'loaded and carried on');
  globalThis.setInterval = realSet;
  delete globalThis.self;
});
