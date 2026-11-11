import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { itemData, makeItem, rollRarity, checkItem, itemReq, canEquip, itemName, weaponDamage, gearScore, pickTier, identify, itemMods } from '../../js/rules/items.js';
import { sheet } from '../../js/rules/sheet.js';
import { newCharacter } from '../../js/rules/character.js';
import { makeRng } from '../../js/sim/rng.js';

const rd = f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url)));
const data = itemData({ bases: rd('item-bases.json'), affixes: rd('affixes.json'), rarity: rd('rarity.json'), uniques: rd('uniques.json'), legendaries: rd('legendaries.json') });

test('thousands of rolled items all pass the server checks', () => {
  const rng = makeRng(7);
  for (let i = 0; i < 4000; i++) {
    const ilvl = 1 + (i % 65), r = ['normal', 'magic', 'rare', 'unique', 'legendary'][i % 5];
    const it = makeItem(data, rng, ilvl, { rarity: r });
    const c = checkItem(data, it); assert.ok(c.ok, `${JSON.stringify(it)}: ${c.why}`);
    assert.ok(itemName(data, it).length > 2);
  }
});
test('low item levels never roll high tiers; requirements follow the best tier', () => {
  const rng = makeRng(3);
  for (let i = 0; i < 2000; i++) {
    const it = makeItem(data, rng, 9, { rarity: 'rare' });
    for (const a of it.affixes) assert.ok(a.tier <= 2, `tier ${a.tier} at ilvl 9`);
    const top = Math.max(1, ...it.affixes.map(a => data.aff[a.id].tiers.find(t => t.tier === a.tier).ilvlMin));
    assert.ok(itemReq(data, it).level >= Math.ceil(0.8 * top));
  }
});
test('tier pick at ilvl 20 matches the worked example (34/36/30 %)', () => {
  const rng = makeRng(9), aff = data.aff.honed, c = {};
  for (let i = 0; i < 30000; i++) { const t = pickTier(rng, aff, 20); c[t.tier] = (c[t.tier] || 0) + 1; }
  assert.ok(Math.abs(c[1] / 300 - 34) < 2 && Math.abs(c[2] / 300 - 36) < 2 && Math.abs(c[3] / 300 - 30) < 2, JSON.stringify(c));
});
test('rarity is stingy at level 1 but never zero, and rises with level', () => {
  const rng = makeRng(5), count = (L, n) => { const c = {}; for (let i = 0; i < n; i++) { const r = rollRarity(data, rng, L); c[r] = (c[r] || 0) + 1; } return c; };
  const a = count(1, 200000), b = count(20, 200000);
  assert.ok(a.rare > 0 && a.unique > 0 && a.legendary > 0); assert.ok(b.rare > a.rare * 3);
  assert.ok(a.normal > a.magic * 4);
});
test('the server catches impossible items', () => {
  const rng = makeRng(2), it = makeItem(data, rng, 10, { rarity: 'rare' });
  assert.equal(checkItem(data, { ...it, ilvl: 99 }).ok, false);
  assert.equal(checkItem(data, { ...it, base: 'nope' }).ok, false);
  assert.equal(checkItem(data, { ...it, affixes: [{ id: 'honed', tier: 8, v: 48 }] }).ok, false, 'tier 8 at ilvl 10');
  assert.equal(checkItem(data, { ...it, quality: 50 }).ok, false);
});
test('requirements and proficiency gate equipping', () => {
  const ch = newCharacter({}); const rng = makeRng(4);
  const plate = Object.values(data.bases).find(b => b.proficiency === 'plate' && b.slot === 'chest');
  const r = canEquip(data, ch, makeItem(data, rng, plate.dropLevel, { base: plate.id }), 'chest'); assert.equal(r.ok, false);
  const sword = makeItem(data, rng, 1, { base: 'footman_sword' });
  assert.ok(canEquip(data, ch, sword, 'weapon').ok); assert.equal(canEquip(data, ch, sword, 'head').ok, false);
});
test('the sheet adds gear: a sword hits harder than fists, armour counts, unidentified items give nothing', () => {
  const rng = makeRng(8), ch = newCharacter({});
  const bare = sheet(ch, data);
  const sword = makeItem(data, rng, 1, { base: 'footman_sword' });
  const robe = makeItem(data, rng, 1, { base: 'linen_robe' });
  const dressed = sheet({ ...ch, equip: { weapon: sword, chest: robe } }, data);
  assert.ok(dressed.weapon.max > bare.weapon.max); assert.ok(dressed.armour > 0);
  const full = {}; for (const s of ['weapon', 'chest', 'head', 'hands', 'feet', 'belt']) full[s] = { ilvl: 20, rarity: 'rare' }; assert.equal(gearScore(data, full), Math.round((20 + 3) * (2 + 1.5 + 1 + 0.75 + 0.75 + 0.5) / 9.25));
  const ring = makeItem(data, rng, 30, { rarity: 'rare', base: Object.values(data.bases).find(b => b.slot === 'ring').id });
  assert.equal(Object.keys(itemMods(data, ring)).length, 0, 'unidentified'); assert.ok(Object.keys(itemMods(data, identify(ring))).length > 0);
});
test('light blades (dagger, one-hand sword) are finesse weapons; a greatsword is not', async () => {
  const { weaponDamage } = await import('../../js/rules/items.js');
  const D = JSON.parse((await import('node:fs')).readFileSync(new URL('../../data/item-bases.json', import.meta.url)));
  const data = { bases: Object.fromEntries(D.bases.map(b => [b.id, b])) };
  const of = kind => weaponDamage(data, { base: D.bases.find(b => b.kind === kind).id, affixes: [], quality: 0 });
  assert.ok(of('dagger').finesse && of('sword').finesse && !of('greatsword').finesse && !of('mace').finesse);
});
test('no item is ever made with nothing on it (owner: a bare necklace dropped)', async () => {
  const { makeItem, hasBaseStat } = await import('../../js/rules/items.js');
  const { readFileSync } = await import('node:fs');
  const J = f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url)));
  const { loadContent } = await import('../../js/sim/content.js');
  const D = loadContent(f => J(f)).items;
  let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const base of Object.keys(D.bases)) for (const rarity of ['normal', 'magic']) for (let i = 0; i < 3; i++) {
    const it = makeItem(D, rng, 1 + (i * 7), { base, rarity }); if (!it) continue;
    assert.ok(hasBaseStat(D.bases[it.base]) || it.affixes.length || it.unique || it.power, `${base} ${rarity}: no stat at all`);
  }
});
