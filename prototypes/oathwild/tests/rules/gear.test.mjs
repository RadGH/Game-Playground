// node --test prototypes/oathwild/tests/rules/gear.test.mjs
// Proficiency (plate refused to a mage unless an enchantment or talent grants it — and Strength
// still counts), carry weight, durability, enchanting and the horse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { canWear, profSources, addProfAffix, profAffix, itemNeeds, trainingWays } from '../../js/rules/proficiency.js';
import { describeItem } from '../../js/rules/describe.js';
import { plainTerms } from '../../js/rules/terms.js';
import { takeTalent } from '../../js/rules/talents.js';
import { sheetOf, attrTotals } from '../../js/rules/sheet.js';
import { itemWeight, carriedWeight, wearOnRespawn, isBroken, repairItem, disenchant, enchant, enchantRefusal, mountRefusal } from '../../js/rules/inventory.js';
import { makeRng } from '../../js/rules/farhold.js';
import { createCharacter } from '../../js/rules/levels.js';
import { suggestedSpread } from '../../js/rules/attributes.js';

const plate = rng => rules.rpg.loot.generate('heavy_chest', 'normal', 'medium', { rng, ilvl: 5, level: 5 });
const PLATE_STR = () => rules.data.proficiency.attrNeeds.armour.plate.base + Math.floor(5 / rules.data.proficiency.attrNeeds.perLevels);   // what a level-5 plate chest asks

test('a mage cannot wear plate; the refusal names what is missing in numbers', () => {
  const mage = buildCharacter(rules, PLANS.mage, { seed: 2 });
  const r = canWear(rules, mage, plate(makeRng(1)), { slot: 'chest' });
  assert.equal(r.ok, false);
  assert.match(r.why, new RegExp(`Plate armour training and ${PLATE_STR()} Strength \\(you have \\d+\\)`));
  // the card (report #176): short "Requires" lines without the item name; the training and the attribute are linked
  // words whose own card says where training comes from
  const it = plate(makeRng(1));
  const card = describeItem(rules, mage, it, { slot: 'chest' });
  const req = card.reqs.map(x => plainTerms(x.text));
  assert.ok(req.some(t => /^Requires Plate armour training$/.test(t)), req.join(' | '));
  assert.ok(req.some(t => new RegExp(`^Requires ${PLATE_STR()} Strength \\(you have \\d+\\)$`).test(t)), req.join(' | '));
  assert.ok(card.reqs.every(x => !x.ok), 'both are missing');
  assert.ok(card.reqs.some(x => x.text.includes('[[prof:plate|')) && card.reqs.some(x => x.text.includes('[[attr:str|')), 'linked words');
  assert.ok([...card.reqs.map(x => x.text), ...card.needs, ...card.lines].every(t => !t.includes(it.name)), 'no item name in its own card');
  const ways = trainingWays(rules, 'plate').join(' | ');
  assert.match(ways, /Plate Training/); assert.match(ways, /of the Bulwark/);
});

test('an "of the Bulwark" enchantment grants plate training — on the item itself or worn elsewhere — but not the Strength', () => {
  const mage = buildCharacter(rules, PLANS.mage, { seed: 2 });
  const p = addProfAffix(plate(makeRng(2)), profAffix(rules, 'of_the_bulwark'));
  let r = canWear(rules, mage, p, { slot: 'chest' });
  assert.equal(r.ok, false);
  assert.doesNotMatch(r.why, /training/);
  assert.match(r.why, new RegExp(`${PLATE_STR()} Strength`));
  mage.attributes.str = PLATE_STR();
  r = canWear(rules, mage, p, { slot: 'chest' });
  assert.ok(r.ok, r.why);
  // a ring of the Bulwark lets a plain plate chest on
  const ring = addProfAffix(rules.rpg.loot.generate('ring', 'magic', 'medium', { rng: makeRng(3), ilvl: 5 }), profAffix(rules, 'of_the_bulwark'));
  mage.gear.ring = ring;
  assert.ok(canWear(rules, mage, plate(makeRng(4)), { slot: 'chest' }).ok);
  assert.ok(profSources(rules, mage).plate.some(s => s.includes(ring.name)));
});

test('the Plate Training talent lets a mage wear plate (with Strength 15 and mail first)', () => {
  const mage = buildCharacter(rules, PLANS.mage, { seed: 4 });
  mage.attributes.str = 15;
  mage.talents = {};
  const ctx = () => ({ attrs: attrTotals(rules, mage), profs: profSources(rules, mage) });
  assert.match(takeTalent(rules, mage, 'plate_training', ctx()).why, /Mail armour training first/);
  assert.ok(takeTalent(rules, mage, 'leather_training', ctx()).ok);
  assert.ok(takeTalent(rules, mage, 'mail_training', ctx()).ok);
  assert.ok(takeTalent(rules, mage, 'plate_training', ctx()).ok);
  assert.ok(canWear(rules, mage, plate(makeRng(5)), { slot: 'chest' }).ok);
});

test('a paladin wears plate once its plate training is learned, when Strength allows', () => {
  const pal = buildCharacter(rules, PLANS.paladin, { seed: 5, prefer: ['prof_plate'] });
  assert.ok((profSources(rules, pal).plate || []).length, 'plate training from the tree');
  assert.ok(canWear(rules, pal, plate(makeRng(6)), { slot: 'chest' }).ok);
});

test('weapons: each kind needs its own training (owner 2026-11-26) and two-handers need Strength', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['int', 'wis']), cls: 'mage' }, makeRng(7)).char;
  const sword = rules.rpg.loot.generate('sword2h', 'normal', 'medium', { rng: makeRng(8), ilvl: 3 });
  const A = rules.data.proficiency.attrNeeds, want = A.weapons.sword2h.base + Math.floor(sword.ilvl / A.perLevels);
  assert.equal(itemNeeds(rules, sword).attr.value, want);
  assert.match(canWear(rules, ch, sword, { slot: 'weapon' }).why, new RegExp(`Two-handed weapons training.*and ${want} Strength`));
  const bow = rules.rpg.loot.generate('bow', 'normal', 'medium', { rng: makeRng(9), ilvl: 3 });
  assert.match(canWear(rules, ch, bow, { slot: 'weapon' }).why, /Bows training/);
  const staff = rules.rpg.loot.generate('staff', 'normal', 'medium', { rng: makeRng(9), ilvl: 3 });
  assert.ok(canWear(rules, ch, staff, { slot: 'weapon' }).ok, "the mage's free Staff training");
  // D8: the mage's dagger training is free at level 1 now; a one-handed sword (no mage training) still needs its own
  const sword1 = rules.rpg.loot.generate('sword', 'normal', 'medium', { rng: makeRng(9), ilvl: 3 });
  assert.match(canWear(rules, ch, sword1, { slot: 'weapon' }).why, /Swords? training/, 'a sword is its own training too');
});

test('carry weight: every item weighs something; over the limit you walk at half speed', () => {
  const ch = buildCharacter(rules, PLANS.warrior, { seed: 9 });
  for (const it of Object.values(ch.gear)) assert.ok(itemWeight(rules, it) > 0, it.name);
  const s0 = sheetOf(rules, ch);
  assert.equal(s0.overloaded, false);
  for (let i = 0; i < 40; i++) ch.bag.push(rules.rpg.loot.generate('heavy_chest', 'normal', 'medium', { rng: makeRng(i), ilvl: 3 }));
  const s1 = sheetOf(rules, ch);
  assert.ok(carriedWeight(rules, ch) > s1.carry);
  assert.equal(s1.overloaded, true);
  assert.ok(Math.abs(s1.moveSpeed - s0.moveSpeed * rules.data.inventory.carry.overloadMove) < 0.05);
  const strong = { ...ch, attributes: { ...ch.attributes, str: ch.attributes.str + 3 } };
  assert.ok(sheetOf(rules, strong).carry > s1.carry, 'Strength raises the limit');
});

test('durability: respawning wears gear; a broken piece gives nothing until repaired', () => {
  const ch = buildCharacter(rules, PLANS.warrior, { seed: 10 });
  const armour = sheetOf(rules, ch).armor;
  for (let i = 0; i < 10; i++) wearOnRespawn(rules, ch);
  assert.ok(isBroken(rules, ch.gear.chest));
  assert.ok(sheetOf(rules, ch).armor < armour);
  ch.gold = 10000;
  assert.ok(repairItem(rules, ch, ch.gear.chest).ok);
  assert.equal(isBroken(rules, ch.gear.chest), false);
});

test('enchanting: break a magic item to learn an affix, put it on your own gear, Enchanting rises', () => {
  const ch = buildCharacter(rules, PLANS.mage, { seed: 12 });
  ch.gold = 1000;
  const rng = makeRng(13);
  let source;
  for (let i = 0; i < 50 && !source; i++) { const it = rules.rpg.loot.generate('ring', 'rare', 'high', { rng, ilvl: 6 }); if (it.affixes.some(a => !a.baseIntrinsic)) source = it; }
  const before = ch.skills.enchanting.v + ch.skills.enchanting.xp;
  const d = disenchant(rules, ch, source, rng);
  assert.ok(d.ok, d.why);
  assert.ok(ch.enchant.known.length >= 1);
  const target = ch.gear.chest;
  const id = ch.enchant.known[0];
  const why = enchantRefusal(rules, ch, target, id, { sheet: sheetOf(rules, ch) });
  if (why) { assert.match(why, /cannot go on|already carries/); return; }
  const e = enchant(rules, ch, target, id, rng, { sheet: sheetOf(rules, ch) });
  assert.ok(e.ok, e.why);
  assert.ok(target.affixes.some(a => a.enchanted));
  assert.ok(ch.skills.enchanting.v + ch.skills.enchanting.xp > before);
  assert.match(enchantRefusal(rules, ch, target, id, { sheet: sheetOf(rules, ch) }), /already/);
  assert.equal(disenchant(rules, ch, rules.rpg.loot.generate('ring', 'normal', 'medium', { rng, ilvl: 2 }), rng).ok, false);
});

test('the horse: owned, standing still, and not in a fight', () => {
  assert.match(mountRefusal(rules, { owned: false }), /stable sells one/);
  assert.match(mountRefusal(rules, { owned: true, inCombatFor: 1 }), /middle of a fight/);
  assert.equal(mountRefusal(rules, { owned: true, inCombatFor: 60 }), null);
});

test('gear asks for attributes and training, hardly level (owner 2026-11-25)', async () => {
  const { levelGate, attrHave } = await import('../../js/rules/proficiency.js');
  const { attrTotals } = await import('../../js/rules/sheet.js');
  const ring = rules.rpg.loot.generate(rules.data.lootTables.kinds.jewellery[0], 'magic', 'high', { rng: makeRng(3), ilvl: 9, level: 9 });
  assert.equal(levelGate(rules, ring), 1, 'a magic item has no level gate');
  const rare = rules.rpg.loot.generate(rules.data.lootTables.kinds.jewellery[0], 'rare', 'high', { rng: makeRng(4), ilvl: 9, level: 9 });
  assert.equal(levelGate(rules, rare), 1, 'rings and amulets never ask for a level, whatever their rarity');
  const rareSword = rules.rpg.loot.generate('sword', 'rare', 'high', { rng: makeRng(4), ilvl: 9, level: 9 });
  assert.equal(levelGate(rules, rareSword), 9 - rules.data.proficiency.attrNeeds.levelGate.rare, 'a rare weapon asks well below its item level');
  // a level-1 hero wears a legendary ring from their first kill
  const fresh = createCharacter(rules, { attributes: suggestedSpread(rules, ['str', 'con']), cls: 'warrior' }, makeRng(7)).char;
  const leg = rules.rpg.loot.generate(rules.data.lootTables.kinds.jewellery[0], 'legendary', 'high', { rng: makeRng(6), ilvl: 6, level: 6 });
  assert.ok(canWear(rules, fresh, leg, { slot: 'ring' }).ok, canWear(rules, fresh, leg, { slot: 'ring' }).why);
  // the knob is read: a higher base asks for more
  const bow = rules.rpg.loot.generate('bow', 'normal', 'medium', { rng: makeRng(5), ilvl: 8 });
  const before = itemNeeds(rules, bow).attr.value;
  rules.data.proficiency.attrNeeds.weapons.bow.base += 3;
  assert.equal(itemNeeds(rules, bow).attr.value, before + 3);
  rules.data.proficiency.attrNeeds.weapons.bow.base -= 3;
  // either attribute meets an either-or need: a Wisdom druid wears leather, a Charisma bard holds a sword
  for (const p of ['druid', 'bard', 'warrior', 'mage', 'rogue']) {
    const ch = buildCharacter(rules, PLANS[p], { seed: 3 });
    for (const [slot, it] of Object.entries(ch.gear)) {
      const f = rules.rpg.loot.generate(it.baseKey, 'magic', 'high', { rng: makeRng(1), ilvl: 10, level: 10 });
      const n = itemNeeds(rules, f);
      if (n?.attr) assert.ok(attrHave(n.attr, attrTotals(rules, ch)) >= n.attr.value, `${p} cannot meet ${n.attr.name} ${n.attr.value} for ${f.name}`);
    }
  }
});

test('report #191: a weapon worn without its training goes back to the bag (the ring that granted it came off)', async () => {
  const { dropUnwearable, unequip } = await import('../../js/game/gear.js');
  const c = buildCharacter(rules, PLANS.mage.slice(0, 3), { seed: 4 });
  // (the owner's case was a spear; no enchantment grants spear training, so an axe stands in)
  const spear = rules.rpg.loot.generate('battleaxe', 'normal', 'medium', { rng: makeRng(5), ilvl: 1, level: 1, raw: true });
  assert.ok(spear && !canWear(rules, c, spear, { slot: 'weapon' }).ok, 'a mage has no axe training');
  const def = rules.data.proficiency.affixes.find(a => a.grants === 'axe');
  assert.ok(def, 'an enchantment grants axe training');
  const ring = addProfAffix(rules.rpg.loot.generate('ring', 'magic', 'medium', { rng: makeRng(6), ilvl: 1, level: 1, raw: true }) || { id: 'r1', name: 'Ring', type: 'accessory', slot: 'ring', affixes: [] }, def);
  c.gear.ring = ring;
  assert.ok(canWear(rules, c, spear, { slot: 'weapon' }).ok, 'the ring lends the training');
  const old = c.gear.weapon;
  c.gear.weapon = spear;
  assert.deepEqual(dropUnwearable(rules, c), [], 'nothing moves while the ring is on');
  unequip(c, 'ring');
  const off = dropUnwearable(rules, c);
  assert.equal(off.length, 1);
  assert.equal(off[0].item, spear);
  assert.match(off[0].why, /Axe/);
  assert.ok(!c.gear.weapon && c.bag.includes(spear), 'the axe is in the bag, the hand is empty');
  c.gear.weapon = old;
  assert.deepEqual(dropUnwearable(rules, c), [], 'a mage\'s own staff stays');
});

test('report #187: a paladin has sceptres to pick from — every weaponsmith keeps one, about half are Hallowed (holy), and a paladin may wield them', async () => {
  const { shopStock } = await import('../../js/game/gear.js');
  let n = 0, holy = 0, shops = 0;
  for (let s = 1; s <= 30; s++) {
    const st = shopStock(rules, { sells: ['weapon', 'armour'], levels: [1, 3] }, s * 7919);
    const sc = st.filter(i => i.baseKey === 'scepter');
    shops++; n += sc.length; holy += sc.filter(i => i.castElement === 'holy').length;
    assert.ok(sc.length >= 1, `shop ${s} has a sceptre`);
    for (const i of sc.filter(x => x.castElement === 'holy')) assert.match(i.name, /^Hallowed /, 'named for it, no other element word');
  }
  assert.ok(holy >= n * 0.3 && holy <= n * 0.7, `${holy} of ${n} sceptres hallowed`);
  assert.equal(rules.data.lootTables.kinds.weapon.filter(k => k === 'scepter').length, 2, 'twice as common in the weapon pool');
  const pal = buildCharacter(rules, PLANS.paladin.slice(0, 5), { seed: 3, gearLevel: 5 });
  const sc = shopStock(rules, { sells: ['weapon'], levels: [3, 5] }, 11).find(i => i.baseKey === 'scepter');
  assert.ok(canWear(rules, pal, sc, { slot: 'weapon' }).ok, 'a paladin wields a sceptre');
});
