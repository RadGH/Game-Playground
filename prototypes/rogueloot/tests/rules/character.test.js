import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newCharacter, gainXp, spendAttr, derived } from '../../js/rules/character.js';
import { validateCharacter } from '../../js/rules/validate.js';
import { xpToNext, xpAtLevel, levelForXp, killXp, partyShares, LEVEL_CAP } from '../../js/rules/progression.js';

test('a new character is a valid level-1 Wanderer', () => {
  const c = newCharacter({ name: '  Ana  <b>', now: 1 });
  assert.equal(c.level, 1); assert.equal(c.path, null); assert.equal(c.name, 'Ana b');
  assert.ok(validateCharacter(c).ok);
});
test('levelling hands out 5 attribute points and 1 skill point a level, and stops at the cap', () => {
  let c = newCharacter({}); c = gainXp(c, xpAtLevel(4));
  assert.equal(c.level, 4); assert.equal(c.unspent, 15); assert.equal(c.skillPoints, 3);
  c = gainXp(c, 1e12); assert.equal(c.level, LEVEL_CAP);
  assert.ok(validateCharacter(c).ok);
});
test('the xp curve rises every level and levelForXp inverts xpAtLevel', () => {
  for (let L = 1; L < LEVEL_CAP; L++) { assert.ok(xpToNext(L + 1) > xpToNext(L) || L + 1 === LEVEL_CAP); assert.equal(levelForXp(xpAtLevel(L)), L); }
});
test('kills well below you pay nothing; above you pay more', () => {
  assert.equal(killXp(4, 10), 0); assert.ok(killXp(12, 10) > killXp(10, 10)); assert.ok(killXp(10, 10, 'boss') > 10 * killXp(10, 10));
});
test('party split favours nobody for being carried', () => {
  const [hi, lo] = partyShares(18, [18, 4]); assert.ok(hi > lo * 3, `${hi} vs ${lo}`);
});
test('spending points', () => {
  let c = gainXp(newCharacter({}), xpAtLevel(2)); const r = spendAttr(c, 'str', 5); assert.equal(r.attrs.str, 17); assert.equal(r.unspent, 0);
  assert.ok(spendAttr(r, 'str', 1).err); assert.ok(derived(r).meleePower > derived(c).meleePower);
});
test('the server refuses impossible characters (ruling 8), not lucky ones', () => {
  const c = gainXp(newCharacter({}), xpAtLevel(5));
  assert.ok(validateCharacter(c).ok);
  assert.equal(validateCharacter({ ...c, level: 99 }).ok, false);
  assert.equal(validateCharacter({ ...c, xp: 0 }).ok, false, 'level 5 with no experience');
  assert.equal(validateCharacter({ ...c, attrs: { ...c.attrs, str: 500 } }).ok, false, 'more points than levels give');
  assert.equal(validateCharacter({ ...c, unspent: c.unspent + 1 }).ok, false);
  assert.equal(validateCharacter({ ...c, look: { junk: 'x'.repeat(5000) } }).ok, false);
  assert.equal(validateCharacter(null).ok, false);
  const ok = validateCharacter({ ...c, name: '<script>', extra: 1 }); assert.ok(ok.ok); assert.equal(ok.character.name, 'script');
});
