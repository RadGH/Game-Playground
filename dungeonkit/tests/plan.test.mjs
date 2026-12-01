import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptCatacombs } from '../js/catacombs.js';
import { assertPlan, buildSite, route } from '../js/plan.js';
import { createSession, platformAt } from '../js/session.js';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const camp = json('../data/bandit-camp.json');
const catacombs = json('../../prototypes/oathwild/data/dungeons/catacombs.json');

function arrive(session, area) {
  assert.ok(session.go(area), `route to ${area}`);
  for (let i = 0; i < 1800 && session.state.travel; i++) session.tick(1 / 60);
  assert.equal(session.state.area, area);
  assert.equal(session.state.travel, null);
}

function defeat(session, id) {
  assert.ok(session.interact(id));
  session.fight('strike');
  assert.equal(session.state.duel.health, 2);
  for (let i = 0; i < 3; i++) {
    session.fight('guard');
    session.fight('strike');
  }
  assert.ok(session.state.done.has(id));
}

test('seeded plans round-trip as JSON and vary the outdoor branch', () => {
  const variants = new Set();
  for (const seed of [0, 1, 2, 3, 4, 42, 0xffffffff]) {
    const outdoor = buildSite(camp, seed);
    assert.deepEqual(buildSite(camp, seed), outdoor);
    const branch = outdoor.areas.at(-1);
    variants.add(branch.id);
    assertPlan(JSON.parse(JSON.stringify(outdoor)));
    assertPlan(JSON.parse(JSON.stringify(adaptCatacombs(catacombs, seed))));
  }
  assert.deepEqual([...variants].sort(), ['cache', 'shrine']);
});

test('Blackpine can be completed with jumping disabled, with safe rides in both directions', () => {
  const plan = buildSite(camp, 42);
  const session = createSession(plan);
  assert.equal(session.state.jump, false);
  assert.equal(session.go('gate'), false);
  arrive(session, 'scout');
  assert.ok(session.interact('iron-key'));
  assert.equal(session.take('jump-shortcut'), false);
  arrive(session, 'gate');
  assert.equal(session.interact('brake'), false);
  arrive(session, 'sluice');
  assert.equal(session.go('winch'), false);
  assert.ok(session.interact('pump'));
  arrive(session, 'gate');
  assert.ok(session.interact('brake'));
  arrive(session, 'winch');
  arrive(session, 'sluice');
  arrive(session, 'lookout');
  assert.equal(session.go('escape'), false);
  defeat(session, 'captain');
  arrive(session, 'escape');
  arrive(session, 'lookout');
  arrive(session, 'escape');
  assert.ok(session.finish());
});

test('Catacombs keeps the real three-floor progression and a secret branch', () => {
  const plan = adaptCatacombs(catacombs, 42);
  assert.equal(plan.levels.length, 3);
  assert.equal(plan.links.filter(link => link.mode === 'ramp').length, 2);
  const session = createSession(plan);
  assert.equal(route(plan, plan.start, plan.exit, session.state.done), null);
  arrive(session, 'old-chapel');
  assert.ok(session.interact('secret-hidden-crypt'));
  arrive(session, 'hidden-crypt');
  arrive(session, 'lever-chapel');
  assert.ok(session.interact('gate-throne'));
  arrive(session, plan.exit);
  assert.equal(session.finish(), false);
  defeat(session, 'deep-king');
  assert.ok(session.finish());
});

test('validator rejects a jump-only exit, locked key, broken routes and invalid lift timing', () => {
  const plan = buildSite(camp, 42);
  const edit = (id, changes) => ({ ...plan, links: plan.links.map(link => link.id === id ? { ...link, ...changes } : link) });
  assert.throws(() => assertPlan(edit('rope-ferry', { mode: 'jump' })), /without jumping/);
  assert.throws(() => assertPlan(edit('scout-trail', { requires: ['iron-key'] })), /Unreachable objective iron-key/);
  assert.throws(() => assertPlan(edit('winch-lift', { seconds: 0 })), /platform timing/);
  assert.throws(() => assertPlan(edit('winch-lift', { path: [[0, 0, 0], [1, 1, 1]] })), /Invalid link/);
  assert.throws(() => assertPlan(edit('creek-bridge', { oneWay: true })), /Unreachable objective brake/);
});

test('platform dwells at each endpoint and wraps without teleporting a rider', () => {
  const plan = buildSite(camp, 42);
  const lift = plan.links.find(link => link.id === 'winch-lift');
  assert.deepEqual(platformAt(lift, 0), { progress: 0, dock: 'sluice' });
  assert.deepEqual(platformAt(lift, 3.5), { progress: 0.5, dock: null });
  assert.deepEqual(platformAt(lift, 5.5), { progress: 1, dock: 'winch' });
  assert.deepEqual(platformAt(lift, 9), { progress: 0.5, dock: null });
  assert.deepEqual(platformAt(lift, 11), { progress: 0, dock: 'sluice' });
});
