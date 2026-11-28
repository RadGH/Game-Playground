// node --test prototypes/oathwild/tests/rules/run-speed.test.mjs
// Every enemy can run (owner 2026-11-28): chasing a hero it moves fast enough for its run clip (render/actors.js
// moveClip: 3.6 m/s and up), but under a hero's own run, so you can still get away. A dummy (speed 0) stays put.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { createWorld, spawnMonster, runSpeedOf } from '../../js/rules/combat.js';

const HERO = rules.data.attributes.base.moveSpeed;
test('every hostile enemy chases at a run, slower than a running hero', () => {
  const world = createWorld(rules, { seed: 3 });
  for (const id of Object.keys(rules.data.monsters.monsters)) {
    const m = spawnMonster(world, id, 5, [0, 0]);
    if (!m || m.temper !== 'hostile') continue;
    const v = runSpeedOf(world, m);
    assert.ok(v >= 3.6 * 1.3, `${id} chases at ${v} m/s — too slow to run`);
    if (m.speed < HERO) assert.ok(v < HERO, `${id} chases at ${v} m/s — a hero (${HERO}) could never pull away`);
    assert.ok(v >= m.speed, `${id} runs slower than it walks`);
  }
});
test('a body with no speed stays put', () => {
  const world = createWorld(rules, { seed: 3 });
  assert.equal(runSpeedOf(world, { speed: 0 }), 0);
});
