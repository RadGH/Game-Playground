// node --test prototypes/oathwild/tests/rules/gear-power.test.mjs
// Gear power (owner 2026-11-27: "significantly better upgrades like d2"; report #142, #143): item level grows the base,
// rarity adds enhanced damage / armour, a rare is never worse than the same white, plate does not drop before item
// level 4, the tier word is in the name, the card says it. Rules are asked, not the data copied (memory: testing dead
// data rules).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { makeRng } from '../../js/rules/farhold.js';
import { rollItem } from '../../js/rules/loot.js';
import { describeItem } from '../../js/rules/describe.js';
import { sheetOf } from '../../js/rules/sheet.js';
import { plainTerms } from '../../js/rules/terms.js';   // card text carries linked words (report #176)

const make = (base, rarity, ilvl, seed = 1, quality = 'medium') => rules.rpg.loot.generate(base, rarity, quality, { rng: makeRng(seed), ilvl, level: ilvl });
const avg = it => (it.dmg[0] + it.dmg[1]) / 2;
const mean = (f, n = 40) => { let s = 0; for (let i = 0; i < n; i++) s += f(i + 1); return s / n; };

test('a higher item level means a clearly stronger base: a level-6 sword hits 50%+ harder than a level-1 one', () => {
  const l1 = avg(make('longsword', 'normal', 1)), l6 = avg(make('longsword', 'normal', 6));
  assert.ok(l6 >= l1 * 1.5, `${l1} -> ${l6}`);
  const a1 = make('medium_chest', 'normal', 1).armor, a6 = make('medium_chest', 'normal', 6).armor;
  assert.ok(a6 >= a1 * 1.4, `${a1} -> ${a6}`);
});

test('rarity adds real power: on average magic > normal by 20%+, rare > magic, legendary > rare', () => {
  const by = r => mean(i => avg(make('sword2h', r, 3, i)));
  const n = by('normal'), m = by('magic'), r = by('rare'), l = by('legendary');
  assert.ok(m >= n * 1.2 && r > m && l > r, `normal ${n}, magic ${m}, rare ${r}, legendary ${l}`);
  // owner #142: a blue two-hander is far more than "+1" over the white starting longsword
  const owner = buildCharacter(rules, PLANS.warrior.slice(0, 3), { seed: 3 });
  const before = sheetOf(rules, owner).melee;
  const blue = make('sword2h', 'magic', 3, 7);
  const after = sheetOf(rules, { ...owner, gear: { ...owner.gear, weapon: blue, offhand: undefined } }).melee;
  assert.ok((after[0] + after[1]) / 2 >= (before[0] + before[1]) / 2 * 1.6, `${before} -> ${after}`);
});

test('a rare is never worse than the same white (low-quality rare vs elite white)', () => {
  for (let s = 1; s <= 20; s++) {
    const rare = make('medium_boots', 'rare', 3, s, 'low'), white = make('medium_boots', 'normal', 3, s, 'elite');
    assert.ok(rare.armor >= white.armor, `seed ${s}: rare ${rare.armor} < white ${white.armor}`);
  }
});

test('at level 5 an on-level white sword is a big step up from the starting one (the item carries the growth)', () => {
  const hero = buildCharacter(rules, PLANS.warrior.slice(0, 5), { seed: 3 });
  const hit = w => { const s = sheetOf(rules, { ...hero, gear: { ...hero.gear, weapon: w } }); return (s.melee[0] + s.melee[1]) / 2; };
  const start = hit(make('longsword', 'normal', 1)), found = hit(make('longsword', 'normal', 5));
  assert.ok(found >= start * 1.4, `${start} -> ${found}`);
});

test('#143: plate never drops below item level 4 — a heavy roll comes out as the mail piece; from 4 on plate drops', () => {
  const LT = rules.data.lootTables;
  for (let s = 1; s <= 300; s++) {
    const it = rollItem(rules, { kinds: { armour: 1 }, rarityBoost: 1 }, 1, makeRng(s));
    if (it) assert.ok(!String(it.baseKey).startsWith('heavy_') || it.isShield, `level-1 drop ${it.baseKey}`);
  }
  assert.equal(make('heavy_boots', 'rare', 2).baseKey, 'medium_boots');
  assert.equal(make('heavy_boots', 'rare', 4).baseKey, 'heavy_boots');
  assert.ok(LT.kinds.armour.includes('heavy_boots'));
});

test('the tier word is on the base name from item level 4, and the card shows tier + enhanced line', () => {
  const low = make('longsword', 'magic', 2), mid = make('longsword', 'magic', 5), robe = make('cloth_chest', 'normal', 8);
  assert.doesNotMatch(low.name, /Steel/);
  assert.match(mid.name, /Steel Longsword/);
  assert.match(robe.name, new RegExp(rules.data.lootTables.power.tiers[2].words.cloth));
  const hero = buildCharacter(rules, PLANS.warrior.slice(0, 5), { seed: 3 });
  const card = describeItem(rules, hero, mid);
  assert.ok(card.lines.some(l => /^\+\d+% enhanced damage$/.test(plainTerms(l))), card.lines.join(' | '));
  assert.ok(card.rows.some(r => plainTerms(r.label) === 'Item level' && /Tier 2/.test(r.value)));
  assert.ok(card.compare.some(c => c.label === 'Weapon damage' && c.better));
});

test('the enhanced roll is the item\'s own: the same item made twice is the same; the white starting kit is the plain base', () => {
  assert.deepEqual(make('sword', 'rare', 4, 9).dmg, make('sword', 'rare', 4, 9).dmg);
  const w = make('longsword', 'normal', 1);
  assert.deepEqual(w.dmg, rules.rpg.loot.base('longsword').dmg);
});
