// node --test prototypes/oathwild/tests/rules/offhand-weapon.test.mjs
// Two blades (Tabard P1a, 2026-12-03): a weapon in the off hand draws as the hero's OWN off-hand weapon — Tabard's
// 'off:<main-hand id>' item, the same model held in the left fist — not a mirrored copy of the main weapon. A shield,
// a quiver, an orb or a two-hander keep their own rules; the attack chain is the dual one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rules } from './setup.mjs';
import { tabardItems } from '../../js/game/gear.js';
import { heldKinds } from '../../js/game/hero-clips.js';

const TABARD = JSON.parse(readFileSync(new URL('../../../../avatar-3d/tabard/data/items.json', import.meta.url), 'utf8')).items;
const W = (subtype, extra = {}) => ({ type: 'weapon', baseKey: subtype, subtype, weaponCategory: 'melee', ...extra });

test('a one-handed weapon in the off hand draws as its own off-hand item, held in the left fist', () => {
  for (const sub of ['sword', 'dagger', 'axe', 'mace', 'scepter']) {
    const items = tabardItems(rules, { gear: { weapon: W('sword'), offhand: W(sub) } });
    const off = items.find(id => id.startsWith('off:'));
    assert.ok(off, `${sub}: an off-hand item (${items.join(', ')})`);
    const main = TABARD[off.slice(4)];
    assert.ok(main, `${off}: its main-hand item exists in Tabard`);
    assert.equal(main.slot, 'mainhand'); assert.notEqual(main.hold, 'pole', `${off} is one-handed`); assert.ok(!main.massive && !main.noDualWield);
  }
  // the client's gear (actors.js pseudoGear: every slot but the main hand reads as 'armor', category kept)
  const pseudo = { baseKey: 'sword', subtype: 'sword', weaponCategory: 'melee', isShield: false, twoHanded: false, type: 'armor' };
  assert.ok(tabardItems(rules, { gear: { weapon: W('sword'), offhand: pseudo } }).includes('off:sword_arming'));
});

test('shields, casters, quivers and two-handers in the off hand are not drawn as blades', () => {
  const none = g => !tabardItems(rules, { gear: g }).some(id => id.startsWith('off:'));
  assert.ok(none({ weapon: W('sword'), offhand: { type: 'armor', baseKey: 'kite', isShield: true } }));
  assert.ok(none({ weapon: W('sword'), offhand: W('orb', { weaponCategory: 'magic' }) }));
  assert.ok(none({ weapon: W('bow', { weaponCategory: 'ranged' }), offhand: { type: 'armor', baseKey: 'quiver' } }));
  assert.ok(none({ weapon: W('sword'), offhand: W('sword2h', { twoHanded: true }) }));
});

test('two blades (sword, axe or mace with a blade or dagger beside it) attack with the dual-wield chain', () => {
  const items = { sword_arming: { name: 'Arming Sword' }, 'off:wpn_axe_bearded': { name: 'Bearded Axe' }, 'off:wpn_dagger_rondel': { name: 'Rondel Dagger' } };
  assert.equal(heldKinds('sword_arming', 'off:wpn_dagger_rondel', items).chain, 'dual');
  assert.equal(heldKinds('wpn_axe_bearded', 'off:wpn_axe_bearded', { ...items, wpn_axe_bearded: { name: 'Bearded Axe' } }).chain, 'dual');
});
