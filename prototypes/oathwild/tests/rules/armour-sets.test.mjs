// node --test prototypes/oathwild/tests/rules/armour-sets.test.mjs
// Named armour sets from level 5 (Tabard F9, 2026-12-03): Bellflower (cloth), Nightjar (leather), Stonereach (mail),
// Highmoor (plate). Their bases join the armour bases, drop and sell only from item level 5, ask for level 5, are a
// little better than the plain piece of the same kind, and draw the set's own Tabard pieces (the chest brings the
// shoulder guards and belt, the gloves the bracers). Below level 5 the old outfits stay the look.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rules } from './setup.mjs';
import { makeRng } from '../../js/rules/farhold.js';
import { armourKindFor } from '../../js/rules/gear-power.js';
import { levelGate } from '../../js/rules/proficiency.js';
import { rollItem } from '../../js/rules/loot.js';
import { tabardItems, shopStock, armourSetOf } from '../../js/game/gear.js';

const S = rules.data.armourSets, FROM = S.fromLevel;
const TABARD = JSON.parse(readFileSync(new URL('../../../../avatar-3d/tabard/data/items.json', import.meta.url), 'utf8')).items;
const KIND = { head: 'helm', chest: 'chest', hands: 'gauntlets', legs: 'legs', feet: 'boots' };
const isSet = k => !!S.bases[k];

test('every set has a piece for each Oathwild armour slot, laid over the armour bases, a little better than the plain piece', () => {
  assert.deepEqual(Object.keys(S.sets).sort(), ['bellflower', 'highmoor', 'nightjar', 'stonereach']);
  const A = rules.data.items.armorBases;
  for (const [id, set] of Object.entries(S.sets)) {
    for (const [slot, kind] of Object.entries(KIND)) {
      const key = `${id}_${kind}`, b = A[key];
      assert.ok(b, `${key} is an armour base`);
      assert.equal(b.slot, slot); assert.equal(b.tier, set.tier); assert.equal(b.armourSet, id);
      assert.ok(b.minLevel >= FROM, `${key} asks for level ${FROM}+`);
      const low = A[armourKindFor(rules, key, 1)];
      assert.notEqual(armourKindFor(rules, key, FROM - 1), key, `${key} is not made below item level ${FROM}`);
      if (low.tier === b.tier) assert.ok(b.armor >= low.armor && b.armor <= low.armor * 1.6 + 1, `${key} ${b.armor} vs plain ${low.armor}`);   // (cloth has no plain gloves / boots)
      assert.ok(A[b.icon], `${key} shows a real item picture (${b.icon})`);
      assert.ok(!/muster|ember|veil/i.test(b.name), b.name);
    }
    // the look: every Tabard piece exists, in the slot the fold says
    for (const [slot, ids] of Object.entries(set.tabard)) for (const tid of ids) {
      assert.ok(TABARD[tid], `${tid} is a Tabard item`);
      const want = slot === 'chest' ? ['chest', 'shoulders', 'belt'] : slot === 'hands' ? ['hands', 'bracers'] : [slot];
      assert.ok(want.includes(TABARD[tid].slot), `${tid} (${TABARD[tid].slot}) folds into ${slot}`);
    }
  }
  assert.equal(armourKindFor(rules, 'bellflower_gauntlets', 2), 'light_gauntlets');   // cloth has no gloves: leather below 5
  assert.equal(armourKindFor(rules, 'highmoor_chest', 2), 'medium_chest');            // and plate stays mail below 4
});

test('set pieces drop and sell only from item level 5, and ask for level 5', () => {
  const rng = makeRng(11), table = { kinds: { armour: 1 }, items: { chance: 1, count: [1, 1] } };
  const roll = level => Array.from({ length: 600 }, () => rollItem(rules, table, level, rng)).filter(Boolean);
  const low = roll(3), high = roll(8);
  assert.equal(low.filter(it => isSet(it.baseKey)).length, 0, 'none at level 3');
  const sets = high.filter(it => isSet(it.baseKey));
  assert.ok(sets.length > 20, `${sets.length} set pieces in 600 level-8 rolls`);
  assert.deepEqual([...new Set(sets.map(it => S.bases[it.baseKey].armourSet))].sort(), ['bellflower', 'highmoor', 'nightjar', 'stonereach']);
  for (const it of sets) {
    assert.ok(it.ilvl >= FROM && levelGate(rules, it) >= FROM, `${it.name} ilvl ${it.ilvl}, asks ${levelGate(rules, it)}`);
    assert.ok(it.armor > 0 && it.name.includes(S.bases[it.baseKey].name), it.name);
  }
  // an armourer for levels 5-8 has some on the rack; one for 1-3 never does
  let shopHigh = 0, shopLow = 0;
  for (let seed = 1; seed <= 30; seed++) {
    shopHigh += shopStock(rules, { sells: ['armour'], levels: [5, 8] }, seed).filter(it => isSet(it.baseKey)).length;
    shopLow += shopStock(rules, { sells: ['armour'], levels: [1, 3] }, seed).filter(it => isSet(it.baseKey)).length;
  }
  assert.ok(shopHigh > 10, `${shopHigh} set pieces on 30 level 5-8 racks`); assert.equal(shopLow, 0);
});

test('a hero in a set wears its Tabard pieces (shoulders + belt with the chest, bracers with the gloves); old gear keeps the old look', () => {
  const gen = k => rules.rpg.loot.generate(k, 'normal', 'medium', { rng: makeRng(3), ilvl: 7, level: 7 });
  const gear = { chest: gen('highmoor_chest'), hands: gen('highmoor_gauntlets'), legs: gen('highmoor_legs'), feet: gen('highmoor_boots'), head: gen('highmoor_helm') };
  assert.equal(armourSetOf(rules, gear.chest).id, 'highmoor');
  const items = tabardItems(rules, { gear });
  for (const id of ['breastplate_highmoor', 'pauldrons_highmoor', 'belt_highmoor', 'gauntlets_highmoor', 'vambraces_highmoor', 'legplates_highmoor', 'sabatons_highmoor', 'sallet_highmoor']) assert.ok(items.includes(id), id);
  assert.ok(!items.includes('pauldrons_bulwark'), 'no second pair of shoulder guards');
  const old = tabardItems(rules, { gear: { chest: gen('heavy_chest'), hands: gen('light_gauntlets') } });
  assert.ok(old.includes('cuirass_bulwark') && old.includes('pauldrons_bulwark') && old.includes('gloves_trail'), old.join(' '));
  // mixed: a Nightjar jerkin with plain leather gloves
  const mix = tabardItems(rules, { gear: { chest: gen('nightjar_chest'), hands: gen('light_gauntlets') } });
  assert.ok(mix.includes('jerkin_nightjar') && mix.includes('pauldrons_nightjar') && mix.includes('gloves_trail') && !mix.includes('bracers_nightjar'), mix.join(' '));
  // a quiver beside a bow is drawn (on the back)
  const bow = { baseKey: 'bow', type: 'weapon', subtype: 'bow', twoHanded: true, ranged: true }, quiver = { baseKey: 'quiver', type: 'armor', slot: 'offhand' };
  assert.ok(tabardItems(rules, { gear: { weapon: bow, offhand: quiver } }).some(id => TABARD[id]?.name?.includes('Quiver')));
});
