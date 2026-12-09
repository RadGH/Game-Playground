// Deepmark's own rules: slot unlock, loot pools by level band, tiered affixes, ranked skills + +skills, zone scaling,
// generated dungeons. Oathwild's rules are booted as they are; these check only what Deepmark lays over them.
//   node --test prototypes/deepmark/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark, loadDeepmarkData, wrapRules } from '../js/rules/boot.js';
import { bootRules } from '../../oathwild/js/rules/boot.js';
import { slotOpen, openSlots, nextSlot, openedAt } from '../js/rules/slots.js';
import { rollDrops, poolAt, bandFor, baseSlot } from '../js/rules/loot.js';
import { tiersOpen, rollTier, retier, addPlusSkill, tierWeights } from '../js/rules/affixes.js';
import { powerAt, mpAt, rankUp, rankRefusal, effectiveRank, plusRanks, pointsLeft, hardRank } from '../js/rules/ranks.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { floorLevels, depthScale, zoneList, levelAt } from '../js/rules/zones.js';
import { generateBrief, makeDungeon } from '../js/rules/briefs.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const purposes = JSON.parse(readFileSync(new URL('../../../dungeonkit/data/purposes.json', import.meta.url), 'utf8'));
const hero = (cls = 'mage', level = 1, seed = 3) => {
  const h = createHero(rules, D, { cls, name: 'Test' }, makeRng(seed));
  if (level > 1) gainXp(rules, D, h, rules.data.levels.xpToReach[level - 1]);
  return h;
};
const slotOfItem = it => it.type === 'weapon' ? baseSlot(rules, it.baseKey) : it.slot;

// ---------------------------------------------------------------- slots
test('slots: level 1 has the five starting slots; head opens at 11; a future slot never opens; the later slots open at their levels (D5)', () => {
  assert.deepEqual(openSlots(D, 1).sort(), ['chest', 'feet', 'legs', 'offhand', 'weapon']);
  assert.equal(slotOpen(D, 'head', 10), false);
  assert.equal(slotOpen(D, 'head', 11), true);
  assert.equal(slotOpen(D, 'shoulders', 17), false); assert.equal(slotOpen(D, 'shoulders', 18), true);   // round D5: its bases exist now
  assert.equal(slotOpen(D, 'waist', 21), false); assert.equal(slotOpen(D, 'back', 30), true);
  const fut = { ...D, slots: { ...D.slots, slots: { ...D.slots.slots, shoulders: { ...D.slots.slots.shoulders, future: true } } } };
  assert.equal(slotOpen(fut, 'shoulders', 99), false);
  assert.equal(nextSlot(D, 1).slot, 'hands');
  assert.deepEqual(openedAt(D, 5), ['ring']);
  // slots only ever open: each level has every slot the level before had
  for (let l = 2; l <= 40; l++) for (const s of openSlots(D, l - 1)) assert.ok(slotOpen(D, s, l));
});

// ---------------------------------------------------------------- loot pools
test('loot: a level-1 hero never finds gear for a slot he has not opened', () => {
  const h = hero('warrior', 1), rng = makeRng(11);
  let n = 0;
  for (let i = 0; i < 400; i++) for (const it of rollDrops(rules, D, { table: 'humanoid', level: 2, char: h, rng }).items) {
    if (it.type === 'trophy') continue;
    n++;
    assert.ok(slotOpen(D, slotOfItem(it), 1), `${it.name} (${slotOfItem(it)}) dropped for a level-1 hero`);
  }
  assert.ok(n > 40, `only ${n} items in 400 kills`);
});

test('loot: the pool widens with level and never shrinks', () => {
  let prev = null;
  for (let l = 1; l <= 30; l++) {
    const p = poolAt(rules, D, l), all = Object.values(p).flat();
    if (prev) for (const k of prev) assert.ok(all.includes(k), `${k} left the pool at level ${l}`);
    prev = all;
  }
  assert.ok(Object.values(poolAt(rules, D, 1)).flat().length < Object.values(poolAt(rules, D, 12)).flat().length);
  assert.equal(bandFor(D, 1).id, 'first-steps');
});

test('loot: moving a slot to level 1 lets it drop at level 1 (the data is read)', () => {
  const D2 = structuredClone(D); D2.slots.slots.hands.level = 1;
  const h = hero('warrior', 1), rng = makeRng(5);
  let hands = 0;
  for (let i = 0; i < 400; i++) for (const it of rollDrops(rules, D2, { table: 'humanoid', level: 2, char: h, rng }).items) if (it.slot === 'hands') hands++;
  assert.ok(hands > 0, 'no gloves after the hands slot moved to level 1');
});

test('loot: the first band steers most drops to gear the hero can use', () => {
  const h = hero('mage', 1), rng = makeRng(8);
  let ok = 0, all = 0;
  for (let i = 0; i < 300; i++) for (const it of rollDrops(rules, D, { table: 'humanoid', level: 2, char: h, rng }).items) {
    if (it.type !== 'weapon') continue;
    all++; if (['wand', 'staff', 'quarterstaff', 'dagger', 'scepter'].includes(it.baseKey)) ok++;
  }
  assert.ok(all > 10 && ok / all > 0.6, `${ok}/${all} weapons a mage can use`);
});

// ---------------------------------------------------------------- affix tiers
test('affix tiers: at item level N every tier with min <= N rolls, none above', () => {
  for (const ilvl of [1, 6, 12, 25, 40]) {
    const open = tiersOpen(D, 'str', ilvl).map(t => t.n);
    const seen = new Set(), rng = makeRng(ilvl * 13);
    for (let i = 0; i < 3000; i++) seen.add(rollTier(D, 'str', ilvl, rng).tier);
    assert.deepEqual([...seen].sort((a, b) => a - b), open, `item level ${ilvl}`);
    for (const [min, , , ] of D.tiers.families.str.tiers.filter(t => t[0] > ilvl)) assert.ok(!open.includes(min));
  }
});

test('affix tiers: a high item can still roll the lowest tier; higher tiers are weighted up, never only', () => {
  const rng = makeRng(2), count = {};
  for (let i = 0; i < 6000; i++) { const r = rollTier(D, 'hp', 40, rng); count[r.tier] = (count[r.tier] || 0) + 1; assert.ok(r.value >= r.lo && r.value <= r.hi); }
  assert.ok(count[1] > 200, 'tier 1 almost never rolls at item level 40');
  assert.ok(count[6] > count[1] && count[6] < 6000 * 0.5);
  const w = tierWeights(D, 4);
  assert.ok(w[3] > w[0] && w[3] / w.reduce((a, b) => a + b) < 0.5);
});

test('affix tiers: retier keeps each stat and puts its value inside its tier', () => {
  const rng = makeRng(4);
  const it = { name: 'Test', ilvl: 14, rarity: 'rare', affixes: [{ stat: 'str', value: 99 }, { stat: 'classSkills', value: 1 }, { stat: 'addFire', value: 3 }] };
  retier(D, it, rng);
  const s = it.affixes.find(a => a.stat === 'str');
  assert.ok(s.dm && s.value >= s.dm.lo && s.value <= s.dm.hi && s.dm.tier <= 3);
  assert.ok(!it.affixes.some(a => a.stat === 'classSkills'), 'Oathwild +class ranks stays out');
  assert.equal(it.affixes.find(a => a.stat === 'addFire').value, 3, 'a stat without a family keeps its roll');
});

test('+skills: "+ to all skills" never below item level 24, "+ to a skill" from item level 4', () => {
  const rng = makeRng(9);
  const mk = (ilvl, slot = 'necklace') => addPlusSkill(rules, D, { ilvl, rarity: 'legendary', slot, type: 'accessory', affixes: [] }, 'mage', rng);
  for (let i = 0; i < 3000; i++) {
    const a = mk(20).affixes[0];
    if (a) assert.notEqual(a.stat, 'dmAll');
    const b = mk(3, 'weapon').affixes[0];
    assert.equal(b, undefined, 'a +skills line on an item level 3 weapon');
  }
  let all = 0; for (let i = 0; i < 3000; i++) if (mk(30).affixes[0]?.stat === 'dmAll') all++;
  assert.ok(all > 0);
});

// ---------------------------------------------------------------- ranks
test('ranks: power per rank follows the data (1, 1.98 at 8, 2.78 at 16), mana grows slower', () => {
  assert.equal(powerAt(D, 1), 1);
  assert.ok(Math.abs(powerAt(D, 8) - 1.98) < 1e-9);
  assert.ok(Math.abs(powerAt(D, 16) - 2.78) < 1e-9);
  for (let r = 2; r <= 25; r++) { assert.ok(powerAt(D, r) > powerAt(D, r - 1)); assert.ok(mpAt(D, r) < powerAt(D, r)); }
});

test('ranks: a point raises the cast row Oathwild\'s combat uses', () => {
  const h = hero('mage', 4);
  const r1 = castRow(rules, h, 'fireball');
  assert.equal(r1.dmRank.rank, 1);
  rankUp(rules, D, h, 'fireball'); rankUp(rules, D, h, 'fireball');
  const r3 = castRow(rules, h, 'fireball');
  assert.ok(Math.abs(r3.mult / r1.mult - powerAt(D, 3)) < 1e-6);
  assert.ok(r3.explode.radius > r1.explode.radius);
});

test('ranks: tiers open by level, a higher tier needs a point lower in its tree, points come from levels', () => {
  const h = hero('mage', 1);
  assert.match(rankRefusal(D, h, 'frost_nova'), /level 3/);
  assert.match(rankRefusal(D, h, 'meteor'), /level 22/);
  gainXp(rules, D, h, rules.data.levels.xpToReach[2]);   // level 3
  assert.match(rankRefusal(D, h, 'frost_nova'), /earlier Frost skill/);
  assert.equal(rankUp(rules, D, h, 'ice_spikes').ok, true);
  assert.equal(rankRefusal(D, h, 'frost_nova'), null);
  assert.ok(h.bar.includes('ice_spikes'));
  while (pointsLeft(D, h) > 0) rankUp(rules, D, h, 'fireball');
  assert.match(rankRefusal(D, h, 'fireball'), /No skill points/);
});

test('+skills: gear adds on top of points, can pass the cap, and counts only on a skill with a point', () => {
  const h = hero('mage', 25);
  h.dm.ranks.fireball = 20;
  h.gear.necklace = { name: 'Amulet', slot: 'necklace', affixes: [{ stat: 'dmSkill', skill: 'fireball', value: 2 }, { stat: 'dmAll', value: 1 }] };
  h.gear.weapon = { ...h.gear.weapon, affixes: [...(h.gear.weapon.affixes || []), { stat: 'dmTree', cls: 'mage', tree: 'fire', value: 1 }] };
  assert.equal(plusRanks(D, h, 'fireball'), 4);
  assert.equal(effectiveRank(D, h, 'fireball'), 24);
  assert.equal(effectiveRank(D, h, 'blizzard'), 0, 'gear never teaches a skill');
  assert.match(rankRefusal(D, h, 'fireball'), /most points/);
  assert.equal(castRow(rules, h, 'fireball').dmRank.rank, 24);
  assert.equal(hardRank(h, 'fireball'), 20);
});

test('Oathwild unchanged: without Deepmark\'s layer a cast row is Oathwild\'s own', async () => {
  const plain = await bootRules({ seed: 7 });
  assert.equal(plain.rankLayer, undefined);
  const wrapped = wrapRules(await bootRules({ seed: 7 }), await loadDeepmarkData());
  // an Oathwild hero (no Deepmark record) casts the same numbers through either engine
  const h = { classLevels: { mage: 3 }, classOrder: ['mage'], nodes: { 'mage/fireball': 1 }, gear: {}, level: 3, attributes: {} };
  assert.deepEqual(castRow(wrapped, h, 'fireball'), castRow(plain, h, 'fireball'));
});

// ---------------------------------------------------------------- zones + generated dungeons
test('zones: levels rise along the act; floors climb to the boss; the depths have no ceiling', () => {
  const z = zoneList(D);
  for (let i = 1; i < z.length; i++) assert.ok(z[i].levels[0] >= z[i - 1].levels[1]);
  assert.deepEqual(floorLevels([1, 3], 2), [1, 3]);
  assert.deepEqual(floorLevels([4, 8], 3), [4, 6, 8]);
  assert.equal(levelAt(D, 'mill-fields', 0), 1);
  let prev = depthScale(D, 1);
  // (round D8: the level stops at the hero cap + overCap; health, damage and item level keep climbing — tests/deep.test.mjs)
  for (let d = 2; d < 200; d += 7) { const s = depthScale(D, d); assert.ok(s.level >= prev.level && s.hp > prev.hp && s.dmg > prev.dmg && s.ilvl > prev.ilvl); prev = s; }
});

test('generated dungeons: same seed = same brief; the boss is the strongest; the kit\'s checks pass', () => {
  assert.deepEqual(generateBrief(D, 'cellars', { seed: 4 }), generateBrief(D, 'cellars', { seed: 4 }));
  assert.notDeepEqual(generateBrief(D, 'cellars', { seed: 4 }).name + generateBrief(D, 'cellars', { seed: 4 }).levels[0].rooms.map(r => r.purpose), generateBrief(D, 'cellars', { seed: 5 }).name + generateBrief(D, 'cellars', { seed: 5 }).levels[0].rooms.map(r => r.purpose));
  for (const [tpl, seed] of [['cellars', 1], ['cellars', 2], ['caverns', 3], ['caverns', 4]]) {
    const { plan, brief } = makeDungeon(D, { buildDungeon, validateDungeon, purposes }, tpl, { seed, levels: [1, 3], floors: 2, rooms: 4 });
    assert.ok(validateDungeon(plan).ok);
    const boss = plan.encounters.find(e => e.kind === 'boss').members.find(m => m.boss);
    for (const e of plan.encounters) for (const m of e.members) assert.ok(m.level <= boss.level);
    assert.equal(boss.level, brief.levels.at(-1).monsterLevel + 1);
  }
});

test('skill trees: every skill is an Oathwild spell of that class, each class has a starter in tier 1', () => {
  for (const [cls, row] of Object.entries(D.trees.classes)) {
    const def = rules.data.classes.classes[cls];
    assert.ok(def, cls);
    for (const t of row.trees) for (const [id, tier] of t.skills) {
      assert.ok(rules.spells[id], `${cls}: ${id} is not a spell`);
      assert.ok(def.nodes.some(n => n.kind === 'spell' && n.spell === id), `${cls}: ${id} is not in Oathwild's ${cls} tree`);
      assert.ok(tier >= 1 && tier <= D.trees.tierLevels.length);
    }
    const h = createHero(rules, D, { cls, name: 'T' }, makeRng(1));
    assert.ok(castRow(rules, h, row.starter), `${cls} cannot cast its starter ${row.starter}`);
    assert.deepEqual(h.bar, [row.starter]);
  }
});

test('rounded numbers: the card line and the rolled value are the same number (lead review 2026-12-06)', async () => {
  const { describeItem } = await import('../../oathwild/js/rules/describe.js');
  const h = hero('ranger', 6), rng = makeRng(21);
  let checked = 0;
  for (let i = 0; i < 300 && checked < 40; i++) for (const it of rollDrops(rules, D, { table: 'humanoid', level: 6, char: h, rng }).items) {
    for (const a of it.affixes || []) {
      if (!a.dm || !['str', 'dex', 'int', 'con', 'wis', 'hp'].includes(a.stat)) continue;
      assert.equal(a.value, Math.round(a.value), `${a.stat} ${a.value} is not whole`);
      if ((it.affixes || []).filter(b => b.stat === a.stat).length > 1) continue;      // two rolls of one stat print as one summed line
      const name = { str: 'Strength', dex: 'Dexterity', int: 'Intelligence', con: 'Constitution', wis: 'Wisdom', hp: 'maximum health' }[a.stat];
      const lines = describeItem(rules, h, it).lines.join(' | ');
      assert.ok(lines.includes(`+${a.value} ${name}`), `card says "${lines}" for ${a.stat} ${a.value}`);
      checked++;
    }
  }
  assert.ok(checked > 10, `only ${checked} lines checked`);
});

test('spawn safety (reports #277-#279): nobody at the way in or in its sight, elites capped in the first zone, named deep', async () => {
  const { planSpawns } = await import('../js/rules/spawns.js');
  const S = D.world.spawnSafety;
  const packs = [
    { id: 'a', kind: 'pack', home: [5, 0], members: [{ monster: 'road_thug', at: [5, 0], level: 1 }] },                       // at the door
    { id: 'b', kind: 'pack', home: [25, 0], members: [{ monster: 'road_thug', at: [25, 0], level: 1 }] },                     // in sight, 25 m
    { id: 'c', kind: 'named', home: [60, 0], members: [{ monster: 'road_thug', at: [60, 0], level: 3, rank: 'rare', name: 'X' }] },
    { id: 'd', kind: 'boss', home: [90, 0], members: [{ monster: 'bandit_chief', at: [90, 0], level: 4, rank: 'boss' }] },
  ];
  const out = planSpawns(D, packs, { arrive: { x: 0, z: 0 }, heroLevel: 1, firstZone: true, sees: () => true });
  assert.deepEqual(out.map(s => s.pack.id), ['c', 'd']);
  assert.ok(out.every(s => Math.hypot(s.member.at[0], s.member.at[1]) >= S.clearMetres));
  assert.equal(out.find(s => s.pack.id === 'c').level, 1 + S.eliteOverHero, 'the elite is capped');
  assert.equal(out.find(s => s.pack.id === 'd').level, 4, 'the boss keeps its level');
  assert.equal(planSpawns(D, packs, { arrive: { x: 0, z: 0 }, heroLevel: 1, firstZone: false, sees: () => false }).find(s => s.pack.id === 'c').level, 3, 'later zones keep the elite');
  // a generated two-floor cellar puts its named elite on the deepest floor
  for (const seed of [1, 2, 3, 4, 5]) {
    const b = generateBrief(D, 'cellars', { seed, floors: 2, rooms: 4 });
    const room = b.named[0]?.room;
    assert.ok(!room || b.levels.at(-1).rooms.some(r => r.id === room), `seed ${seed}: named in ${room}`);
  }
});
