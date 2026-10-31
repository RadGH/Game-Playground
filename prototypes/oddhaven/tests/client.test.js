// The page's pure parts: the short list, mood, tapping, voices, saves and looks. Everything here runs with no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ordersFor, isOpenAt, placeName } from '../js/client/orders.js';
import { moodOf, moodIndex, MOODS, clockText } from '../js/client/mood.js';
import { rayHitsBox, pick } from '../js/client/picking.js';
import { profileFor, delivery, registerEngine, engineIds } from '../js/client/voice-api.js';
import { toVoice as formantVoice } from '../js/client/voice-engines/formant.js';
import { toVoice as babbleVoice } from '../js/client/voice-engines/babble.js';
import { toBase64, fromBase64 } from '../js/client/saves.js';
import { buildAvatar, createLooks } from '../js/client/looks.js';
import { normalizeAvatar } from '../../../avatar-2d/js/render.js';
import { CHIBI2_RACE_IDS } from '../../../avatar-3d/js/chibi2-races.js';
import { createSim } from '../js/sim/index.js';
import { rosterOf, createSnapshotter, createMirror } from '../js/sim/snapshot.js';
import { createDriver } from '../js/sim/driver.js';
import { DATA_FILES } from '../js/sim/data.js';
import { fakeTown } from '../js/sim/fake-town.js';

const data = Object.fromEntries(DATA_FILES.map(f => [f, JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'))]));
const presets = JSON.parse(readFileSync(new URL('../../../avatar-2d/data/presets.json', import.meta.url), 'utf8'));
const sim = createSim({ seed: 3, data, town: fakeTown() }), roster = rosterOf(sim.context);
const person = roster.people.find(p => p.job && p.work !== p.home), id = person.id ?? roster.people.indexOf(person), who = { ...person, id };
const placeOf = kind => roster.places.find(p => p.kind === kind);

test('the short list: a place offers what it is for, and a shut one says when it opens', () => {
  const cafe = placeOf('cafe'), rows = ordersFor({ who, target: { kind: 'place', places: [cafe] }, roster, minute: 600 });
  assert.ok(rows.some(r => r.order.kind === 'go' && r.order.place === cafe.id));
  assert.ok(rows.some(r => r.order.action === 'coffee' && /^Have/.test(r.label)));
  assert.ok(!rows.some(r => r.order.action === 'gym'), 'a cafe has no gym');
  for (const r of rows) assert.equal(r.off, undefined);
  const shut = ordersFor({ who, target: { kind: 'place', places: [cafe] }, roster, minute: 60 });
  assert.match(shut.find(r => r.order.action === 'coffee').off, /opens 06:00/);
});
test('the short list: your own home offers home things, a person offers a chat, you offer yourself a menu', () => {
  const home = roster.places[who.home];
  assert.ok(ordersFor({ who, target: { kind: 'place', places: [home] }, roster, minute: 600 }).some(r => r.order.action === 'nap'));
  assert.equal(ordersFor({ who, target: { kind: 'person', id: 9, name: 'Ada Birch' }, roster, minute: 600 })[0].label, 'Have a chat with Ada');
  assert.ok(ordersFor({ who, target: { kind: 'self' }, roster, minute: 600 }).some(r => r.order.kind === 'work'));
});
test('every order on every list is one the sim accepts', () => {
  const s2 = createSim({ seed: 3, data, town: fakeTown() }), lists = [{ kind: 'self' }, ...roster.places.filter((p, i) => i % 5 === 0).map(p => ({ kind: 'place', places: [p] }))];
  s2.tick();
  for (const target of lists) for (const r of ordersFor({ who, target, roster, minute: 600 })) {
    s2.drainEvents(); s2.state.people[id].orders = [];
    s2.tick([{ kind: 'order', who: id, order: r.order }]);
    assert.ok(!s2.drainEvents().some(e => e.kind === 'cmd.refused'), r.label);
  }
});
test('opening hours that run past midnight', () => { assert.ok(isOpenAt({ hours: [16, 2] }, 60)); assert.ok(!isOpenAt({ hours: [16, 2] }, 600)); assert.ok(isOpenAt({ hours: null }, 3)); });
test('places read as words, never ids', () => { for (const p of roster.places) assert.ok(/^[A-Z]/.test(placeName(p)), p.kind); });

test('mood: every number has one weather, in order', () => {
  assert.equal(moodOf(0.9).id, 'sunny'); assert.equal(moodOf(0).id, 'stormy');
  let last = 0; for (let m = 1; m >= 0; m -= 0.02) { const i = moodIndex(m); assert.ok(i >= last && i < MOODS.length); last = i; }
});
test('the clock reads like a clock', () => { assert.equal(clockText(0, 0), 'Mon 00:00'); assert.equal(clockText(605.7, 8), 'Tue 10:05'); });

test('tapping: a ray hits a box, a person beats a building, an empty spot is nothing', () => {
  const b = { x: 0, y: 0, z: 0, yaw: 0.6, w: 10, d: 6, h: 8 };
  assert.ok(rayHitsBox({ origin: { x: 0, y: 30, z: 0 }, direction: { x: 0, y: -1, z: 0 } }, b) > 0);
  assert.equal(rayHitsBox({ origin: { x: 40, y: 30, z: 0 }, direction: { x: 0, y: -1, z: 0 } }, b), null);
  const project = (x, y, z) => ({ x: x * 10, y: z * 10 }), ray = { origin: { x: 0, y: 30, z: 0 }, direction: { x: 0, y: -1, z: 0 } };
  assert.deepEqual(pick({ sx: 0, sy: 0, people: [{ id: 4, x: 0.5, y: 0, z: 0 }], project, ray, ground: null, buildings: [b], parks: [] }), { kind: 'person', id: 4 });
  assert.equal(pick({ sx: 0, sy: 0, people: [{ id: 4, x: 90, y: 0, z: 0 }], project, ray, ground: null, buildings: [b], parks: [] }).kind, 'building');
  assert.equal(pick({ sx: 900, sy: 0, people: [], project, ray: { origin: { x: 90, y: 30, z: 0 }, direction: ray.direction }, ground: { x: 90, z: 0 }, buildings: [b], parks: [] }), null);
});

test('voice: a profile names no engine, each engine reads the same one, and a new engine is one line', () => {
  const dwarf = profileFor({ id: 4, race: 'dwarf', gender: 'm', age: 40 }), goblin = profileFor({ id: 4, race: 'goblin', gender: 'm', age: 40 });
  assert.deepEqual(Object.keys(dwarf).sort(), ['age', 'gender', 'pitch', 'rough', 'seed', 'speed', 'warmth']);
  assert.ok(goblin.pitch > dwarf.pitch);
  assert.deepEqual(profileFor({ id: 4, race: 'dwarf', gender: 'm', age: 40 }), dwarf, 'the same person always sounds the same');
  assert.equal(formantVoice(dwarf).engine, 'formant'); assert.equal(babbleVoice(dwarf).engine, 'babble');
  registerEngine('kazoo', async () => ({ id: 'kazoo', render: () => null }));
  assert.ok(engineIds().includes('kazoo'));
});
test('voice: strangers mutter a short bark, your household speaks the whole line', () => {
  const line = 'I told everyone at the park how great you are.';
  assert.deepEqual(delivery(line, { household: true }), { engine: 'formant', text: line, priority: 2 });
  const d = delivery(line, {}); assert.equal(d.engine, 'babble'); assert.ok(d.text.split(' ').length <= 4);
});

test('a save survives the trip through localStorage text', () => {
  const bytes = new Uint8Array(70000).map((_, i) => (i * 31) & 255);
  assert.deepEqual(fromBase64(toBase64(bytes)), bytes);
});

test('all nine races as looks, with modern clothes that survive the shared normaliser, and the same id gives the same look', () => {
  for (const race of CHIBI2_RACE_IDS) for (const gender of ['f', 'm']) for (let v = 0; v < 8; v++) {
    const look = `${race}-${gender}-${v}`, a = buildAvatar({ race, gender, look, presets }), n = normalizeAvatar(a);
    assert.equal(a.body.race, race);
    for (const slot of ['top', 'bottom', 'shoes']) assert.equal(n[slot].id, a[slot].id, `${look} ${slot} ${a[slot].id} did not survive`);
    assert.equal(a.held.id, 'none');
    assert.deepEqual(buildAvatar({ race, gender, look, presets }), a);
  }
});
test('every premade: 12 or more households, real races, traits, quirks and jobs, one-sentence stories, every clothing id real', () => {
  const P = data.premades.households, looks = createLooks({ presets, premades: data.premades }), races = new Set(), quirks = new Set(data.people.quirks.map(q => q.id)), traits = new Set(data.people.traits.map(t => t.id)), jobs = new Set(data.jobs.jobs.map(j => j.id));
  assert.ok(P.length >= 12);
  for (const h of P) {
    assert.equal(h.story.match(/[.!?]/g).length, 1, h.id);
    h.members.forEach((r, m) => {
      races.add(r.race);
      assert.ok(quirks.has(r.quirk), r.quirk); for (const t of r.traits) assert.ok(traits.has(t), t); if (r.job) assert.ok(jobs.has(r.job), r.job);
      const a = looks.premadeAvatar(h, m), n = normalizeAvatar(a);
      for (const slot of ['top', 'bottom', 'shoes']) assert.equal(n[slot].id, r.look[slot], `${h.id} ${r.given} ${slot}`);
    });
  }
  assert.deepEqual([...races].sort(), [...CHIBI2_RACE_IDS].sort());
});
test('the premades live in town under their own names, with the jobs their stories promise', () => {
  const people = sim.state.people, h = sim.state.households.find(x => x.premade === 'kettles');
  assert.equal(h.members.length, 4);
  assert.equal(people[h.members[0]].name, 'Mabel Kettle');
  assert.ok(people[h.members[0]].retired);
  assert.equal(people[h.members[1]].job, 'mechanic');
  assert.ok(roster.households.some(x => x.premade === 'gale'));
  assert.equal(people.length, 300);
});

test('a fast run still sends the L1 people, and speed never reaches the sim', () => {
  const s = createSim({ seed: 5, data, town: fakeTown() }), mirror = createMirror(), d = createDriver({ sim: s, post: m => mirror.apply(m) });
  d.command({ kind: 'focus', points: [{ x: 140, z: 140 }], party: [] });
  d.stepNow(3); d.setTestSpeed(40); d.pump(0);
  for (let ms = 50; ms < 2000; ms += 50) d.pump(ms);
  assert.ok(s.t > 300, String(s.t));
  const visible = s.state.people.filter(p => p.lv < 2);
  assert.equal(mirror.people.size, visible.length);
  void createSnapshotter;
});
