// node --test prototypes/oathwild/tests/rules/levels.test.mjs
// Level 1 -> 10 for every round-1 class and several multiclass mixes; the level-up contract;
// XP; attribute and talent points; respec; the character record survives a save.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS, PLAN_SKILLS, MIXES } from './plans.mjs';
import { createCharacter, levelUp, addXp, xpToReach, levelForXp, killXp, pendingLevels, respec, respecPrice, blankCharacter, levelRefusal } from '../../js/rules/levels.js';
import { pointBuyRefusal, pointBuyCost, suggestedSpread, attrPointsLeft, spendAttrPoint } from '../../js/rules/attributes.js';
import { pointsLeft, totalLevel, classDef } from '../../js/rules/classes.js';
import { talentPointsEarned } from '../../js/rules/talents.js';
import { sheetOf } from '../../js/rules/sheet.js';
import { makeRng } from '../../js/rules/farhold.js';

for (const [name, plan] of Object.entries({ ...PLANS, ...MIXES })) {
  test(`level 1 -> 10: ${name}`, () => {
    const ch = buildCharacter(rules, plan, { seed: 11, skills: PLAN_SKILLS[name] || {} });
    assert.equal(ch.level, 10);
    assert.equal(totalLevel(ch), 10);
    for (const c of Object.keys(ch.classLevels)) assert.ok(pointsLeft(rules, ch, c) >= 0);
    const s = sheetOf(rules, ch);
    for (const k of ['maxHp', 'maxMp', 'maxStamina', 'armor', 'critChance', 'moveSpeed', 'carry']) assert.ok(Number.isFinite(s[k]), `${name}: ${k}`);
    assert.ok(ch.bar.length >= 3, `${name}: knows at least 3 spells (${ch.bar})`);
    assert.deepEqual(s.unknownMods, []);
  });
}

test('the record has every field and survives JSON', () => {
  const ch = buildCharacter(rules, PLANS.paladin, { seed: 3 });
  const keys = Object.keys(blankCharacter());
  for (const k of keys) assert.ok(k in ch, k);
  const back = JSON.parse(JSON.stringify(ch));
  assert.deepEqual(sheetOf(rules, back).maxHp, sheetOf(rules, ch).maxHp);
});

test('point buy: 27 points, 8-15, D&D costs', () => {
  assert.equal(pointBuyCost(rules, { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 }), 27);
  assert.equal(pointBuyRefusal(rules, { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 }), null);
  assert.match(pointBuyRefusal(rules, { str: 15, dex: 15, con: 15, int: 9, wis: 8, cha: 8 }), /costs 28 points/);
  assert.match(pointBuyRefusal(rules, { str: 16 }), /above 15/);
  const s = suggestedSpread(rules, ['int', 'wis']);
  assert.equal(pointBuyRefusal(rules, s), null);
  assert.equal(s.int, 15);
});

test('a new character must start in a base class; advanced classes need their requirements', () => {
  const r = createCharacter(rules, { attributes: suggestedSpread(rules, ['str']), cls: 'paladin' }, makeRng(1));
  assert.equal(r.ok, false);
  assert.match(r.why, /unlocked in play/);
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['str', 'wis']), cls: 'warrior' }, makeRng(1)).char;
  addXp(rules, ch, 99999);
  assert.match(levelUp(rules, ch, { cls: 'paladin' }).why, /Paladin needs Warrior 3 \(you have 1\), Cleric 1 \(you have 0\)/);
  assert.match(levelUp(rules, ch, { cls: 'warlock' }).why, /pact/);
  assert.match(levelUp(rules, ch, { cls: 'starcaller' }).why, /later round/);
});

test('XP: a level needs its XP, the cap is 10, kills share fairly', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['dex']), cls: 'rogue' }, makeRng(2)).char;
  assert.match(levelRefusal(rules, ch, 'rogue'), /need 150 experience for level 2/);
  addXp(rules, ch, 150);
  assert.equal(pendingLevels(rules, ch), 1);
  assert.ok(levelUp(rules, ch, { cls: 'rogue' }).ok);
  addXp(rules, ch, 1e9);
  assert.equal(ch.xp, xpToReach(rules, 10));
  assert.equal(levelForXp(rules, 1e9), 10);
  for (let i = 0; i < 8; i++) levelUp(rules, ch, { cls: 'rogue' });
  assert.equal(ch.level, 10);
  assert.match(levelRefusal(rules, ch, 'rogue'), /as high as anyone can go/);
  const solo = killXp(rules, { monsterXp: 20, monsterLevel: 5, playerLevel: 5, helpers: 1 });
  const duo = killXp(rules, { monsterXp: 20, monsterLevel: 5, playerLevel: 5, helpers: 2 });
  assert.equal(duo, solo, 'a group: every helper gets the full XP (owner 2026-11-27)');
  assert.equal(killXp(rules, { monsterXp: 20, monsterLevel: 1, playerLevel: 9 }), 0, 'grey monsters give nothing');
  assert.ok(killXp(rules, { monsterXp: 20, monsterLevel: 7, playerLevel: 5 }) > solo);
});

test('attribute point at every even level; talent points at 3, 6, 9 and skill milestones', () => {
  const ch = buildCharacter(rules, PLANS.warrior, { seed: 5 });
  assert.equal(attrPointsLeft(rules, ch), 0, 'the bot spent them');
  assert.equal(Object.values(ch.attrSpent).reduce((a, b) => a + b, 0), 5);
  assert.equal(talentPointsEarned(rules, ch), 3 + 0);
  const ch2 = createCharacter(rules, { attributes: suggestedSpread(rules, ['str']), cls: 'warrior' }, makeRng(3)).char;
  assert.equal(spendAttrPoint(rules, ch2, 'str').ok, false);
});

test('level-up options are all-or-nothing', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['str', 'con']), cls: 'warrior' }, makeRng(6)).char;
  addXp(rules, ch, 99999);
  const before = JSON.stringify(ch);
  const r = levelUp(rules, ch, { cls: 'warrior', spend: ['shield_bash', 'earthquake'] });
  assert.equal(r.ok, false);
  assert.match(r.why, /Earthquake opens at Warrior level 10/);
  assert.equal(JSON.stringify(ch), before);
  assert.ok(levelUp(rules, ch, { cls: 'warrior', spend: ['shield_bash'] }).ok);
});

test('respec at a shrine: points are cheaper than classes and attributes; both refund properly', () => {
  const ch = buildCharacter(rules, PLANS.paladin, { seed: 7 });
  assert.ok(respecPrice(rules, ch, 'points') < respecPrice(rules, ch, 'full'));
  ch.gold = 0;
  assert.match(respec(rules, ch, 'points').why, /costs \d+ gold/);
  ch.gold = 100000;
  assert.ok(respec(rules, ch, 'points').ok);
  assert.deepEqual(ch.talents, {});
  for (const c of Object.keys(ch.classLevels)) assert.equal(pointsLeft(rules, ch, c), ch.classLevels[c] * rules.data.classes.rules.pointsPerLevel);
  assert.equal(ch.level, 10);
  assert.ok(respec(rules, ch, 'full').ok);
  assert.equal(totalLevel(ch), 0);
  assert.equal(pendingLevels(rules, ch), 10);
  assert.match(levelUp(rules, ch, { cls: 'paladin' }).why, /Paladin needs/);
  assert.ok(levelUp(rules, ch, { cls: 'cleric' }).ok);
  const sneakBefore = ch.skills.sneak.v;
  levelUp(rules, ch, { cls: 'rogue' });
  assert.ok(ch.skills.sneak.v > sneakBefore, 'a new class gives its head start');
  assert.ok(classDef(rules, 'warrior'));
});

// owner 2026-11-27: XP like classic MMOs but our own — 5+ levels below = nothing, 3+ above = capped at +25%, low levels get more,
// and a party is forgiving (every helper gets the full kill XP; a high friend may boost a low one)
test('kill XP by level gap: grey 5 below, falling below, +25% cap from 3 above; low levels boosted; parties share nothing', async () => {
  const { killXp, levelGapFactor } = await import('../../js/rules/levels.js');
  assert.equal(levelGapFactor(rules, -5), 0);
  assert.equal(levelGapFactor(rules, -9), 0);
  assert.ok(levelGapFactor(rules, -4) > 0 && levelGapFactor(rules, -4) < levelGapFactor(rules, -1) && levelGapFactor(rules, -1) < 1);
  assert.equal(levelGapFactor(rules, 0), 1);
  assert.ok(Math.abs(levelGapFactor(rules, 3) - 1.25) < 0.01 && levelGapFactor(rules, 8) === 1.25, 'capped at +25%');
  const at = (pl, ml, helpers = 1) => killXp(rules, { monsterXp: 100, monsterLevel: ml, playerLevel: pl, helpers });
  assert.ok(at(1, 1) > at(8, 8), 'a level-1 hero gets more for a same-level kill than a level-8 one');
  assert.equal(at(3, 3, 3), at(3, 3, 1), 'three helpers: each gets the full XP');
  assert.equal(at(2, 9, 2), Math.round(at(2, 2) * 1.25), 'a low hero carried by a high friend: +25%, no penalty');
});

// live report #166 (2026-11-27): "I respecced as lv2 bard and then put 1 pt mage and wanted 1 pt cleric but I can't
// confirm the cleric choice it is disabled." After a full respec char.level stayed at the XP level, so every re-picked
// level claimed an attribute point; the window asked for one each time and the third ran out (Confirm disabled).
test('#166: after a full respec, bard 2 → mage 1 → cleric 1 all go through, attribute points only on even levels', () => {
  const r = createCharacter(rules, { attributes: { str: 10, dex: 12, con: 12, int: 13, wis: 13, cha: 14 }, cls: 'bard' }, makeRng(4));
  assert.ok(r.ok, r.why);
  const ch = r.char;
  addXp(rules, ch, xpToReach(rules, 4));
  for (const cls of ['bard', 'mage', 'cleric']) assert.ok(levelUp(rules, ch, { cls }).ok);
  assert.equal(totalLevel(ch), 4);
  ch.gold = 1e6;
  assert.ok(respec(rules, ch, 'full').ok);
  assert.equal(pendingLevels(rules, ch), 4);
  const gotAttr = [];
  for (const cls of ['bard', 'bard', 'mage', 'cleric']) {
    const before = attrPointsLeft(rules, ch);
    const lu = levelUp(rules, ch, { cls, flags: [] });
    assert.ok(lu.ok, `${cls}: ${lu.why}`);
    if (lu.gained.attrPoint) { gotAttr.push(lu.gained.level); assert.ok(attrPointsLeft(rules, ch) >= 1, `level ${lu.gained.level}: an attribute point to spend (had ${before})`); spendAttrPoint(rules, ch, 'cha'); }
  }
  assert.deepEqual(gotAttr, [2, 4], 'an attribute point on character levels 2 and 4 only');
  assert.deepEqual(ch.classLevels, { bard: 2, mage: 1, cleric: 1 });
  assert.equal(attrPointsLeft(rules, ch), 0);
});

// #166 again (owner, 2026-11-27, screenshot: "Warrior 2 · Character level 4 → 5", an attribute pick shown and
// "No attribute points left", Confirm disabled): level 4 as one class, full respec, warrior 1 + cleric 1, then warrior 2
// and cleric 2 — each must go through, and the banked points must follow the levels actually taken.
test('#166 repeat: respec at 4 → warrior 1, cleric 1, warrior 2, cleric 2 all go through; points follow taken levels', () => {
  const r = createCharacter(rules, { attributes: { str: 15, dex: 10, con: 14, int: 8, wis: 13, cha: 10 }, cls: 'warrior' }, makeRng(9));
  assert.ok(r.ok, r.why);
  const ch = r.char;
  addXp(rules, ch, xpToReach(rules, 4));
  for (let i = 0; i < 3; i++) assert.ok(levelUp(rules, ch, { cls: 'warrior' }).ok);
  spendAttrPoint(rules, ch, 'str'); spendAttrPoint(rules, ch, 'con');
  assert.equal(attrPointsLeft(rules, ch), 0);
  ch.gold = 1e6;
  assert.ok(respec(rules, ch, 'full').ok);
  assert.equal(attrPointsLeft(rules, ch), 0, 'no points before any level is re-taken');
  const steps = [['warrior', 1, 0], ['cleric', 2, 1], ['warrior', 3, 1], ['cleric', 4, 2]];   // cls, total after, points banked
  for (const [cls, total, banked] of steps) {
    const lu = levelUp(rules, ch, { cls });   // the window sends no attribute (#152)
    assert.ok(lu.ok, `${cls} → total ${total}: ${lu.why}`);
    assert.equal(lu.gained.level, total);
    assert.equal(lu.gained.attrPoint, total % 2 === 0, `level ${total}: attribute point only on even levels`);
    assert.equal(attrPointsLeft(rules, ch), banked, `after level ${total}: ${banked} banked`);
  }
  assert.deepEqual(ch.classLevels, { warrior: 2, cleric: 2 });
  // banked points spend on the sheet any time
  assert.ok(spendAttrPoint(rules, ch, 'wis').ok);
  assert.ok(spendAttrPoint(rules, ch, 'str').ok);
  assert.match(spendAttrPoint(rules, ch, 'str').why, /No attribute points left/);
});
