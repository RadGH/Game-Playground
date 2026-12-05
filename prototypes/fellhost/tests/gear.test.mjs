// F1.9: spoils are whole Oathwild items; the captain wears them — his numbers change and Tabard pieces show on him.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, rngOf } from './helpers.mjs';
import { newCompany, heroStats, applyBattle, sellSpoil } from '../js/sim/company.js';
import { slotOf, equipSpoil, unequipSlot, gearBonus, tabardGear, canWear } from '../js/sim/gear.js';

async function withLoot(n = 12, level = 4) {
  const { R, T } = await setup();
  const c = newCompany({ T, cls: 'warrior' });
  const items = R.rollLoot(rngOf(3), level, ['road_thug', 'bandit_crossbow'], n);
  applyBattle(c, { won: true, field: { militia: 30 }, fallen: {}, foesBeaten: 20, loot: items }, R.troops, T, rngOf(4));
  return { R, T, c, items };
}

test('a win brings whole Oathwild items into the spoils (slot, armour, item level kept)', async () => {
  const { c } = await withLoot();
  assert.ok(c.spoils.length >= 10);
  for (const it of c.spoils) { assert.ok(it.id && it.name && it.baseKey, 'an Oathwild item'); assert.ok(it.level >= 1); }
  assert.ok(c.spoils.some(it => slotOf(it)), 'some of it can be worn');
});

test('wearing armour: armour and health go up; it shows as Tabard pieces; taking it off puts it back', async () => {
  const { R, T, c } = await withLoot(30);
  const before = heroStats(c, T);
  const piece = c.spoils.find(it => ['chest', 'head', 'legs', 'feet', 'hands'].includes(slotOf(it)) && !canWear(c, it, T));
  assert.ok(piece, 'an armour piece to wear');
  const r = equipSpoil(c, piece.id, T);
  assert.ok(r.ok, r.why);
  assert.ok(!c.spoils.includes(piece), 'out of the spoils');
  const after = heroStats(c, T);
  assert.ok(after.armor > before.armor || after.hp > before.hp, `armour ${before.armor}→${after.armor}, health ${before.hp}→${after.hp}`);
  const tabard = tabardGear(R.rules, c);
  assert.ok(tabard.length >= 1, `Tabard pieces: ${tabard}`);
  assert.ok(unequipSlot(c, r.slot).ok && c.spoils.includes(piece));
  assert.deepEqual(gearBonus(c), { armor: 0, power: 0, hp: 0 });
});

test('a weapon raises power; a second piece for the same slot swaps the first back into the spoils', async () => {
  const { T, c } = await withLoot(40);
  const ws = c.spoils.filter(it => slotOf(it) === 'weapon' && !canWear(c, it, T));
  assert.ok(ws.length >= 2, 'two weapons');
  const p0 = heroStats(c, T).power;
  equipSpoil(c, ws[0].id, T);
  assert.ok(heroStats(c, T).power > p0);
  const r = equipSpoil(c, ws[1].id, T);
  assert.equal(r.off, ws[0]); assert.ok(c.spoils.includes(ws[0]));
});

test('too high a level is refused with a reason; worn gear can still be sold only after taking it off', async () => {
  const { T, c } = await withLoot(10, 30);
  const hi = c.spoils.find(it => slotOf(it));
  const why = canWear(c, hi, T);
  assert.match(why, /level/);
  assert.equal(equipSpoil(c, hi.id, T).ok, false);
  assert.ok(sellSpoil(c, hi.id) > 0);
});
