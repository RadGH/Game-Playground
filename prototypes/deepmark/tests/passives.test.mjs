// Deepmark round D4 — ranked passives (PLAN §5: "a point a level … rank 1-20 … +skills"): Oathwild's passive nodes of each
// class sit in Deepmark's trees, take points like skills, scale per rank, take +skills from gear, and reach combat
// through Oathwild's sheet (rules.modsLayer). Pure (node):  node --test prototypes/deepmark/tests/passives.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bootDeepmark } from '../js/rules/boot.js';
import { bootRules } from '../../oathwild/js/rules/boot.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { treesOf, treeRows, isPassive, skillName, passiveAt, passiveMods, rankUp, rankRefusal, effectiveRank, pointsLeft, allSkills } from '../js/rules/ranks.js';
import { sheetOf } from '../../oathwild/js/rules/sheet.js';
import { createWorld, addPlayer } from '../../oathwild/js/rules/combat.js';
import { classDef } from '../../oathwild/js/rules/classes.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const hero = (cls, level = 1) => { const c = createHero(rules, D, { cls, name: 'T' }, makeRng(3)); if (level > 1) gainXp(rules, D, c, rules.data.levels.xpToReach[level - 1] - (c.xp || 0)); return c; };

test('every class has ranked passives in its trees, each a real Oathwild passive of that class with mods, never on the bar', () => {
  for (const cls of Object.keys(D.trees.classes)) {
    const ps = treesOf(D, cls).flatMap(t => t.passives || []);
    assert.ok(ps.length >= 4, `${cls}: ${ps.length} passives`);
    for (const [id, tier] of ps) {
      const n = classDef(rules, cls).nodes.find(x => x.id === id);
      assert.ok(n?.kind === 'passive' && Object.keys(n.mods || {}).length, `${cls}/${id}`);
      assert.ok(tier >= 1 && tier <= 6 && isPassive(D, cls, id));
      assert.notEqual(skillName(rules, D, cls, id), id, 'a player name');
    }
    assert.ok(treesOf(D, cls).every(t => treeRows(t).length === t.skills.length + (t.passives || []).length));
  }
});

test('per-rank scaling: 1x, 5x at 5, 8x at 10, 11.5x at 20, always rising, each rank worth less after 5 and 10', () => {
  assert.equal(passiveAt(D, 0), 0); assert.equal(passiveAt(D, 1), 1); assert.equal(passiveAt(D, 5), 5); assert.equal(passiveAt(D, 10), 8); assert.ok(Math.abs(passiveAt(D, 20) - 11.5) < 1e-9);
  for (let r = 1; r < 25; r++) assert.ok(passiveAt(D, r + 1) > passiveAt(D, r));
  assert.deepEqual(passiveMods(rules, D, 'warrior', 'hard_strikes', 5), { meleePct: 30 });
});

test('a point in a passive raises the sheet combat reads (and the unit in the world sim); points, tiers and prerequisites as for skills', () => {
  const c = hero('warrior', 4);
  const before = sheetOf(rules, c);
  const left = pointsLeft(D, c);
  assert.ok(rankUp(rules, D, c, 'iron_body').ok);
  assert.ok(rankUp(rules, D, c, 'iron_body').ok);
  assert.equal(pointsLeft(D, c), left - 2);
  assert.equal(effectiveRank(D, c, 'iron_body'), 2);
  const after = sheetOf(rules, c);
  assert.ok(after.maxHp > before.maxHp, `health ${before.maxHp} -> ${after.maxHp}`);
  assert.ok(!c.bar.includes('iron_body'), 'passives never go on the bar');
  const w = createWorld(rules, { seed: 1 }); const u = addPlayer(w, c, { at: [0, 0] });
  assert.equal(u.maxHp, after.maxHp, 'the world sim reads it');
  // a tier-3 passive opens at level 6: refused now, with the level named
  assert.match(rankRefusal(D, c, 'killer_instinct') || '', /level/i);
});

test('+skills from gear add passive ranks (named, tree, all) — only on a passive with a point; the card line can name a passive', () => {
  const c = hero('warrior', 3);
  c.gear.ring = { id: 'r1', name: 'Ring', slot: 'ring', affixes: [{ stat: 'dmTree', cls: 'warrior', tree: 'shield', value: 2 }, { stat: 'dmSkill', skill: 'hard_strikes', value: 1 }] };
  assert.equal(effectiveRank(D, c, 'iron_body'), 0, 'no point: gear adds nothing');
  rankUp(rules, D, c, 'iron_body');
  assert.equal(effectiveRank(D, c, 'iron_body'), 3);
  rankUp(rules, D, c, 'hard_strikes');
  assert.equal(effectiveRank(D, c, 'hard_strikes'), 2);
  assert.ok(allSkills(D, 'warrior').includes('hard_strikes'));
});

test('Oathwild unchanged: without Deepmark its sheet has no extra source (rules.modsLayer unset)', async () => {
  const ow = await bootRules({ seed: 7 });
  assert.equal(ow.modsLayer, undefined);
});
