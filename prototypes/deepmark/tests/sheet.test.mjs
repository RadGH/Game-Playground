// Deepmark round D3 — the character sheet's rules: attribute points wait for the hero (spent by hand), raise the sheet's
// numbers the way Oathwild's sheet says, survive the save; the rank layer's summary adds up. Pure (node):
//   node --test prototypes/deepmark/tests/sheet.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { sheetOf } from '../../oathwild/js/rules/sheet.js';
import { attrPointsLeft, spendAttrPoint } from '../../oathwild/js/rules/attributes.js';
import { pointsLeft, pointsSpent, effectiveRank, hardRank, plusRanks, treesOf } from '../js/rules/ranks.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const hero = (cls = 'warrior') => createHero(rules, D, { cls, name: 'Tester' }, makeRng(3));
const toLevel = (c, n) => gainXp(rules, D, c, rules.data.levels.xpToReach[n - 1] - (c.xp || 0));

test('attribute points wait for the sheet (no longer spent by themselves); an old save marked attrsByHand false keeps the old way', () => {
  const c = hero('warrior');
  toLevel(c, 6);
  assert.equal(attrPointsLeft(rules, c), 3, 'levels 2, 4 and 6 each give a point');
  assert.equal(Object.values(c.attrSpent || {}).reduce((a, b) => a + b, 0), 0, 'nothing spent by itself (class levels still grow attributes on their own)');
  const old = hero('warrior'); old.dm.attrsByHand = false; toLevel(old, 6);
  assert.equal(attrPointsLeft(rules, old), 0, 'the old way spends them');
});

test('spending a point raises the attribute and what it powers, and stops at none left', () => {
  const c = hero('mage'); toLevel(c, 4);
  const s0 = sheetOf(rules, c);
  assert.ok(spendAttrPoint(rules, c, 'con').ok);
  const s1 = sheetOf(rules, c);
  assert.equal(s1.A.con, s0.A.con + 1);
  assert.ok(s1.maxHp > s0.maxHp, 'Constitution gives health');
  assert.ok(spendAttrPoint(rules, c, 'int').ok);
  const s2 = sheetOf(rules, c);
  assert.ok(s2.spell.int[1] >= s1.spell.int[1] && s2.maxMp > s1.maxMp, 'Intelligence gives spell power and mana');
  assert.equal(spendAttrPoint(rules, c, 'str').ok, false, 'no points left');
  const back = JSON.parse(JSON.stringify(c));
  assert.deepEqual(back.attrSpent, c.attrSpent, 'the save keeps them');
  assert.equal(sheetOf(rules, back).maxHp, s2.maxHp);
});

test('the rank summary: points earned = spent + left; a learned skill\'s rank is its points plus its gear ranks', () => {
  const c = hero('mage'); toLevel(c, 5);
  assert.equal(pointsSpent(c) + pointsLeft(D, c), D.ranks.pointsPerLevel * c.level);
  const ids = treesOf(D, c.dm.cls).flatMap(t => t.skills.map(([s]) => s)).filter(id => hardRank(c, id) > 0);
  assert.ok(ids.length >= 1);
  for (const id of ids) assert.equal(effectiveRank(D, c, id), hardRank(c, id) + plusRanks(D, c, id));
});
