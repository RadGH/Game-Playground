// Owner report #265 (2026-12-05): "stop showing 'You can level up' in chat when killing mobs at max level/XP". addXp says
// how many levels THIS XP earned (`earned`); the server speaks only when that is above 0 (tests/net/reports-dec05).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { createCharacter, addXp, xpToReach, levelCap, pendingLevels } from '../../js/rules/levels.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { makeRng } from '../../js/rules/farhold.js';

const hero = () => createCharacter(rules, { id: 'h', name: 'H', background: 'farmhand', attributes: suggestedSpread(rules, ['str', 'con', 'dex']), cls: 'warrior' }, makeRng(2)).char;

test('#265 addXp: earned counts only the levels this XP brought; at the XP cap it is 0 on every kill', () => {
  const c = hero();
  c.xp = xpToReach(rules, 2) - 5;
  assert.deepEqual(addXp(rules, c, 4), { added: 4, ready: 0, earned: 0 });
  const r = addXp(rules, c, 1);
  assert.equal(r.earned, 1); assert.equal(r.ready, 1);
  assert.equal(addXp(rules, c, 3).earned, 0, 'the same waiting level: nothing new');
  c.xp = xpToReach(rules, levelCap(rules)) - 1;
  const big = addXp(rules, c, 50);
  assert.ok(big.earned >= 1 && big.ready === pendingLevels(rules, c));
  for (let i = 0; i < 5; i++) assert.deepEqual(addXp(rules, c, 40), { added: 0, ready: big.ready, earned: 0 });
});
