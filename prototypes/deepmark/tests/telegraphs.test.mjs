// Report #280 (recurring, 2026-12-06): "IF an enemy dies their area attack indicators should disappear immediately".
// Oathwild's sim (shared: Deepmark and Oathwild both draw from these events) ends a dying monster's tell, its cast and
// its own pools in the SAME step as its death, before the 'death' event. Lessons rule 98.
//   node --test prototypes/deepmark/tests/telegraphs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootDeepmark } from '../js/rules/boot.js';
import { createWorld, spawnMonster, die } from '../../oathwild/js/rules/combat.js';

const { rules } = await bootDeepmark({ seed: 7 });
const anyMonster = () => Object.keys(rules.data.monsters?.monsters || rules.data.monsters || {}).find(k => !k.startsWith('_'));

test('a monster that dies mid-tell takes its tell, its cast and its pools with it, before its death event', () => {
  const world = createWorld(rules, { seed: 3 });
  const m = spawnMonster(world, anyMonster(), 2, [0, 0], {});
  assert.ok(m, 'a monster');
  m.windup = { spell: 'x', until: world.t + 2 };
  world.zones.push({ id: 'z1', owner: m.id, x: 1, z: 1, radius: 3, until: world.t + 9, every: 1, next: world.t + 1, place: {}, row: {}, ctx: {} });
  world.zones.push({ id: 'z2', owner: m.id, ghost: { id: m.id, x: 0, z: 0 }, x: 2, z: 2, radius: 3, until: world.t + 3, every: 1, next: world.t + 1, place: {}, row: {}, ctx: {} });
  world.zones.push({ id: 'z3', owner: 'someone-else', x: 4, z: 4, radius: 3, until: world.t + 9, every: 1, next: world.t + 1, place: {}, row: {}, ctx: {} });
  world.events.length = 0;
  die(world, m, null);
  const ev = world.events.map(e => e.t + (e.id ? ':' + e.id : ''));
  const at = k => ev.indexOf(k);
  assert.ok(at('windupEnd') >= 0, `tell ended: ${ev}`);
  assert.ok(at('zoneEnd:z1') >= 0, 'its own pool ended');
  assert.ok(at('windupEnd') < at('death') && at('zoneEnd:z1') < at('death'), 'before the death event');
  assert.equal(m.windup, null);
  assert.deepEqual(world.zones.map(z => z.id).sort(), ['z2', 'z3'], 'a ghost burst and other units\' pools stay');
});
