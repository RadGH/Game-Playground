// node --test prototypes/oathwild/tests/rules/spells.test.mjs
// Ranks are strictly stronger, modifiers change the row, the sim reads every field a row keeps,
// and the tooltip model prints real numbers for everything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS, PLAN_SKILLS } from './plans.mjs';
import { spellRow, rowScore, SUPPORTED, hasEffect, targetKind, maxRankOf } from '../../js/rules/spells.js';
import { classIds, classDef } from '../../js/rules/classes.js';
import { describeSpell, describeItem, describeNode, describeTalent, describeClass, describeSkill, describeAura, modLine } from '../../js/rules/describe.js';
import { hasLongDecimal, makeRng } from '../../js/rules/farhold.js';
import { applyAura } from '../../js/rules/auras.js';
import { plainTerms } from '../../js/rules/terms.js';   // card text carries linked words (report #176)

test('every spell has 1-3 ranks and each rank is strictly stronger than the one before', () => {
  const bad = [];
  for (const id of Object.keys(rules.spells)) {
    const n = maxRankOf(rules, id);
    if (n < 1 || n > 3) bad.push(`${id}: ${n} ranks`);
    for (let r = 2; r <= n; r++) {
      const a = rowScore(spellRow(rules, id, { rank: r - 1 })), b = rowScore(spellRow(rules, id, { rank: r }));
      if (!(b > a)) bad.push(`${id}: rank ${r} (${b.toFixed(1)}) is not stronger than rank ${r - 1} (${a.toFixed(1)})`);
    }
  }
  assert.deepEqual(bad, []);
});

test('some ranks add a new effect (classic MMO style), not only bigger numbers', () => {
  const withNew = Object.keys(rules.spells).filter(id => rules.spells[id].ranks.some(r => r.add));
  assert.ok(withNew.length >= 8, withNew.join(', '));
});

test('every row only keeps fields the sim runs, and does something', () => {
  for (const id of Object.keys(rules.spells)) {
    const row = spellRow(rules, id, { rank: maxRankOf(rules, id) });
    for (const k of Object.keys(row)) assert.ok(SUPPORTED.has(k) || ['applies', 'id', 'rank', 'maxRank', 'mods', 'statusStrength', 'castPower'].includes(k), `${id}.${k}`);
    assert.ok(hasEffect(row), id);
    assert.ok(['bolt', 'ground', 'cone', 'line', 'self', 'beam'].includes(targetKind(row)), id);
  }
});

test('a modifier changes how its spell works', () => {
  const plain = spellRow(rules, 'cleave', { rank: 2 });
  const wide = spellRow(rules, 'cleave', { rank: 2, mods: [{ name: 'Wide Cleave', change: { add: { reach: 1.5, knock: { down: 1 } }, mult: 1.1 } }] });
  assert.equal(wide.reach, plain.reach + 1.5);
  assert.ok(wide.mult > plain.mult);
  assert.equal(wide.knock.down, 1, 'an added knock-down lands on the row');
  assert.equal(wide.knock.push, plain.knock.push, 'and keeps the push it had');
});

// ------------------------------------------------------------------ the tooltip model

const SAMPLES = ['paladin', 'mage', 'druid', 'spellfletcher', 'warlock'].map(p => buildCharacter(rules, PLANS[p], { seed: 3, gearLevel: 8, skills: PLAN_SKILLS[p] || {} }));
const texts = o => [o.title, o.kind, ...o.lines, ...o.how, ...o.rows.map(r => `${r.label} ${r.value}`), ...o.auras.map(a => a.text), ...o.compare.map(c => `${c.label} ${c.now} ${c.then} ${c.diff}`), ...(o.next?.lines || []), ...o.needs];
function clean(what, o) {
  for (const t of texts(o)) {
    assert.equal(typeof t, 'string', `${what}: a non-string line`);
    assert.doesNotMatch(t, /NaN|undefined|Infinity|\[object|\{|\}|_[a-z]+_/, `${what}: "${t}"`);
    assert.ok(!hasLongDecimal(t), `${what}: long decimal in "${t}"`);
  }
}

test('describeSpell: every spell, at every rank, prints live numbers and no junk', () => {
  for (const ch of SAMPLES) for (const id of Object.keys(rules.spells)) for (let r = 1; r <= maxRankOf(rules, id); r++) {
    const o = describeSpell(rules, ch, id, { rank: r });
    clean(`${id} r${r}`, o);
    assert.ok(o.lines.length, `${id}: no lines`);
    const row = spellRow(rules, id, { rank: r });
    if (row.mult) assert.match(o.lines.join(' '), /[Dd]eal(s|ing) \d[\d,]*(–\d[\d,]*)? \w+ damage/, `${id}: damage line with numbers`);
    if (row.mult) assert.ok(o.how.length, `${id}: how it is worked out`);
    if (r < maxRankOf(rules, id)) assert.ok(o.next?.lines.length, `${id}: next rank preview`);
    assert.ok(o.rows.some(x => plainTerms(x.label) === 'Cooldown'));
  }
});

test('describeNode / describeClass / describeTalent / describeSkill: every one is clean and says something', () => {
  const ch = SAMPLES[0];
  for (const c of classIds(rules)) {
    clean(c, describeClass(rules, ch, c));
    for (const n of classDef(rules, c).nodes) {
      const o = describeNode(rules, ch, c, n.id);
      clean(`${c}/${n.id}`, o);
      assert.ok(o.lines.length, `${c}/${n.id}`);
      assert.ok(o.rows.some(r => r.label === (n.kind === 'prof' ? 'Unlocks at' : 'Opens at')), `${c}/${n.id}`);   // D8: a training unlocks by itself
    }
  }
  for (const id of Object.keys(rules.data.talents.talents)) { const o = describeTalent(rules, ch, id); clean(id, o); assert.ok(o.lines.length, id); }
  for (const id of Object.keys(rules.data.skillsUse.skills)) clean(id, describeSkill(rules, ch, id));
});

test('describeItem: stats, weight, needs, and a green/red comparison against what is worn', () => {
  const ch = SAMPLES[0];
  const rng = makeRng(4);
  let compared = 0;
  for (const key of [...rules.data.lootTables.kinds.weapon, ...rules.data.lootTables.kinds.armour, ...rules.data.lootTables.kinds.jewellery]) {
    for (const rarity of ['normal', 'magic', 'rare', 'legendary']) {
      const it = rules.rpg.loot.generate(key, rarity, 'high', { rng, ilvl: 8, level: 8 });
      const o = describeItem(rules, ch, it);
      clean(`${key} ${rarity}`, o);
      assert.ok(o.rows.some(r => r.label === 'Weight'));
      compared += o.compare.length ? 1 : 0;
      for (const c of o.compare) assert.equal(typeof c.better, 'boolean');
    }
  }
  assert.ok(compared > 20);
});

test('describeAura explains a live status with its numbers', () => {
  const unit = { maxHp: 200, hp: 200, statuses: {} };
  applyAura(rules, unit, 'burn', { power: 20, source: 'p1' });
  applyAura(rules, unit, 'marked', { over: { takeMore: 0.25, seconds: 10 }, source: 'p1' });
  applyAura(rules, unit, 'regen', { source: 'p2' });
  for (const id of Object.keys(unit.statuses)) { const o = describeAura(rules, unit, id); clean(id, o); assert.ok(o.rows.some(r => r.label === 'Time left')); }
  assert.match(describeAura(rules, unit, 'burn').lines[0], /Takes \d+ Fire damage a second/);
  assert.match(describeAura(rules, unit, 'marked').lines.join(' '), /25% more damage/);
});

test('every stat change has a sentence with its number and unit', () => {
  for (const [k, v] of [['maxHpPct', 5], ['critChance', 2], ['carry', 15], ['cooldownPct', 4], ['thorns', 0.03]]) assert.match(modLine(rules, k, v), /\d/);
});
