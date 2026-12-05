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
import { rollItem, rollShare, setPieceDrop } from '../../js/rules/loot.js';
import { tabardItems, shopStock, armourSetOf } from '../../js/game/gear.js';

const S = rules.data.armourSets, FROM = S.fromLevel;
const TABARD = JSON.parse(readFileSync(new URL('../../../../avatar-3d/tabard/data/items.json', import.meta.url), 'utf8')).items;
const KIND = { head: 'helm', chest: 'chest', hands: 'gauntlets', legs: 'legs', feet: 'boots' };
const isSet = k => !!S.bases[k];

test('every set has a piece for each Oathwild armour slot, laid over the armour bases, a little better than the plain piece', () => {
  assert.deepEqual(Object.keys(S.sets).sort(), ['bellflower', 'drakehide', 'duskhound', 'glasswing', 'goldmane', 'gryphonmark', 'hawkridge', 'highmoor', 'ironoak', 'lanternwick', 'nightjar', 'stonereach']);
  const A = rules.data.items.armorBases;
  for (const [id, set] of Object.entries(S.sets)) {
    for (const [slot, kind] of Object.entries(KIND)) {
      const key = `${id}_${kind}`, b = A[key];
      assert.ok(b, `${key} is an armour base`);
      assert.equal(b.slot, slot); assert.equal(b.tier, set.tier); assert.equal(b.armourSet, id);
      const from = set.fromLevel || FROM;
      assert.ok(b.minLevel >= from, `${key} asks for level ${from}+`);
      const low = A[armourKindFor(rules, key, 1)];
      assert.notEqual(armourKindFor(rules, key, from - 1), key, `${key} is not made below item level ${from}`);
      // a level-5 set: a little better than the plain piece; a mid-game set (O5, level 7): better than the level-5 piece below it
      const step = set.fromLevel ? A[armourKindFor(rules, key, from - 1)] : low;
      if (set.fromLevel) assert.ok(step.armourSet && b.armor > step.armor && b.armor <= step.armor * 1.4 + 1, `${key} ${b.armor} vs level-5 ${step.armor}`);
      else if (low.tier === b.tier) assert.ok(b.armor >= low.armor && b.armor <= low.armor * 1.6 + 1, `${key} ${b.armor} vs plain ${low.armor}`);   // (cloth has no plain gloves / boots)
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
  const low = roll(3), high = roll(10);
  assert.equal(low.filter(it => isSet(it.baseKey)).length, 0, 'none at level 3');
  const sets = high.filter(it => isSet(it.baseKey));
  assert.ok(sets.length > 20, `${sets.length} set pieces in 600 level-10 rolls`);
  assert.deepEqual([...new Set(sets.map(it => S.bases[it.baseKey].armourSet))].sort(), ['bellflower', 'drakehide', 'duskhound', 'glasswing', 'goldmane', 'gryphonmark', 'hawkridge', 'highmoor', 'ironoak', 'lanternwick', 'nightjar', 'stonereach']);
  for (const it of sets) {
    const from = S.sets[S.bases[it.baseKey].armourSet].fromLevel || FROM;
    assert.ok(it.ilvl >= from && levelGate(rules, it) >= from, `${it.name} ilvl ${it.ilvl}, asks ${levelGate(rules, it)}`);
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

test('mid-game sets (O5): from item level 7; at 5-6 they come out as the level-5 set of the same material, below 5 as the plain piece', () => {
  const pairs = { lanternwick: 'bellflower', duskhound: 'nightjar', hawkridge: 'stonereach', ironoak: 'highmoor' };
  for (const [mid, low] of Object.entries(pairs)) {
    assert.equal(S.sets[mid].fromLevel, 7);
    assert.equal(S.sets[mid].tier, S.sets[low].tier);
    for (const p of ['helm', 'chest', 'gauntlets', 'legs', 'boots']) {
      assert.equal(armourKindFor(rules, `${mid}_${p}`, 7), `${mid}_${p}`);
      assert.equal(armourKindFor(rules, `${mid}_${p}`, 6), `${low}_${p}`);
      assert.ok(!S.bases[armourKindFor(rules, `${mid}_${p}`, 3)], `${mid}_${p} at item level 3 is a plain piece`);
    }
  }
  // a level-7 chest in each mid-game set brings its own shoulders + belt; gloves bring the bracers
  const gen = k => rules.rpg.loot.generate(k, 'normal', 'medium', { rng: makeRng(5), ilvl: 7, level: 7 });
  for (const mid of Object.keys(pairs)) {
    const items = tabardItems(rules, { gear: { chest: gen(`${mid}_chest`), hands: gen(`${mid}_gauntlets`), head: gen(`${mid}_helm`) } });
    for (const id of [`shoulders_${mid}`, `belt_${mid}`, `bracers_${mid}`, `hands_${mid}`, `${mid}_head`]) assert.ok(items.includes(id), `${mid}: ${id}`);
  }
});

test('endgame sets (O7): from item level 9; at 7-8 they come out as the level-7 set of the same material', () => {
  const pairs = { glasswing: 'lanternwick', drakehide: 'duskhound', gryphonmark: 'hawkridge', goldmane: 'ironoak' };
  for (const [top, mid] of Object.entries(pairs)) {
    assert.equal(S.sets[top].fromLevel, 9);
    assert.equal(S.sets[top].tier, S.sets[mid].tier);
    for (const p of ['helm', 'chest', 'gauntlets', 'legs', 'boots']) {
      assert.equal(armourKindFor(rules, `${top}_${p}`, 9), `${top}_${p}`);
      assert.equal(armourKindFor(rules, `${top}_${p}`, 8), `${mid}_${p}`);
      assert.equal(armourKindFor(rules, `${top}_${p}`, 6), S.sets[mid].fromLevel === 7 ? armourKindFor(rules, `${mid}_${p}`, 6) : null);
      // about a sixth more armour than the level-7 piece
      const a = S.bases[`${top}_${p}`].armor, b = S.bases[`${mid}_${p}`].armor;
      assert.ok(a > b && a <= Math.ceil(b * 1.25), `${top}_${p} ${a} vs ${b}`);
    }
  }
  const gen = k => rules.rpg.loot.generate(k, 'normal', 'medium', { rng: makeRng(5), ilvl: 10, level: 10 });
  for (const top of Object.keys(pairs)) {
    const items = tabardItems(rules, { gear: { chest: gen(`${top}_chest`), hands: gen(`${top}_gauntlets`), head: gen(`${top}_helm`), legs: gen(`${top}_legs`), feet: gen(`${top}_boots`) } });
    for (const id of [`shoulders_${top}`, `belt_${top}`, `bracers_${top}`, `hands_${top}`, `${top}_head`, `legs_${top}`, `feet_${top}`]) assert.ok(items.includes(id), `${top}: ${id}`);
  }
});

test('boss prizes (O7): Old Rootjaw and the top arena champions may drop an endgame piece, made at item level 9+', () => {
  const ENDGAME = ['drakehide', 'glasswing', 'goldmane', 'gryphonmark'];
  const tally = who => { const rng = makeRng(17); const got = []; for (let i = 0; i < 400; i++) { const it = setPieceDrop(rules, who, 7, rng); if (it) got.push(it); } return got; };
  const root = tally({ monster: 'deep_troll', name: 'Old Rootjaw' });
  assert.ok(root.length > 90 && root.length < 190, `${root.length} of 400 Rootjaw kills`);
  for (const it of root) {
    assert.ok(ENDGAME.includes(S.bases[it.baseKey]?.armourSet), it.baseKey);
    assert.ok(it.ilvl >= 9 && levelGate(rules, it) >= 9 && it.armor > 0, `${it.name} ilvl ${it.ilvl}`);
  }
  assert.deepEqual([...new Set(root.map(it => S.bases[it.baseKey].armourSet))].sort(), ENDGAME);
  assert.equal(tally({ monster: 'deep_troll', name: 'Deep Troll' }).length, 0, 'a plain deep troll drops none');
  assert.equal(tally({ monster: 'goblin_warrior' }).length, 0);
  assert.ok(tally({ champion: 'aldis' }).length > 90, 'the Grand Champion');
  assert.equal(tally({ champion: 'garran' }).length, 0, 'not the rank-10 champion');
  // through the corpse share: the boss table with his name
  let n = 0; const rng = makeRng(23);
  for (let i = 0; i < 200; i++) n += rollShare(rules, 'boss', 7, rng, { family: 'giant', monster: 'deep_troll', name: 'Old Rootjaw' }).items.filter(it => ENDGAME.includes(S.bases[it.baseKey]?.armourSet)).length;
  assert.ok(n > 40, `${n} endgame pieces in 200 Rootjaw shares`);
});
