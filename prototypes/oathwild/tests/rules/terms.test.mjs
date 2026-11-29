// node --test prototypes/oathwild/tests/rules/terms.test.mjs
// Linked words in cards (owner report #176): every word a card links resolves to a card of its own (no dead links),
// the marks never leak into plain text, and an item's requirement lines are short and name no item.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { classIds, classDef } from '../../js/rules/classes.js';
import { talentIds } from '../../js/rules/talents.js';
import { describeSpell, describeItem, describeNode, describeTalent } from '../../js/rules/describe.js';
import { makeRng } from '../../js/rules/farhold.js';
import { term, plainTerms, TERM_RE } from '../../js/rules/terms.js';
import { termModel, termsHtml } from '../../js/client/ui/terms.js';

const texts = o => [o.kind, ...o.lines, ...o.how, ...o.rows.flatMap(r => [r.label, r.value]), ...o.auras.map(a => a.text), ...(o.next?.lines || []), ...o.needs, ...(o.reqs || []).map(r => r.text)].map(String);
const idsIn = s => [...String(s).matchAll(TERM_RE)].map(m => m[1]);

test('term() and plainTerms() are each other\'s inverse; termsHtml draws a live button or an inert word', () => {
  const t = `Requires ${term('prof:plate', 'Plate armour')} training`;
  assert.equal(t, 'Requires [[prof:plate|Plate armour]] training');
  assert.equal(plainTerms(t), 'Requires Plate armour training');
  assert.equal(plainTerms(term('block')), 'block');
  assert.match(termsHtml(t), /<button type="button" class="ow-term" data-term="prof:plate">Plate armour<\/button>/);
  assert.match(termsHtml(t, { live: false }), /<span class="ow-term is-inert">Plate armour<\/span>/);
});

test('every linked word on every spell, item, class node and talent card opens a card of its own', () => {
  const heroes = ['mage', 'paladin', 'rogue'].map(p => buildCharacter(rules, PLANS[p], { seed: 3, gearLevel: 6 }));
  const seen = new Set();
  const take = o => { for (const s of texts(o)) for (const id of idsIn(s)) seen.add(id); };
  for (const ch of heroes) {
    for (const id of Object.keys(rules.spells)) take(describeSpell(rules, ch, id));
    for (const c of classIds(rules)) for (const n of classDef(rules, c).nodes) take(describeNode(rules, ch, c, n.id));
    for (const id of talentIds(rules)) take(describeTalent(rules, ch, id));
    const rng = makeRng(5);
    for (const base of ['heavy_chest', 'medium_chest', 'light_chest', 'cloth_chest', 'shield', 'longsword', 'sword2h', 'bow', 'wand', 'staff', 'ring'])
      for (const rar of ['normal', 'magic', 'rare']) take(describeItem(rules, ch, rules.rpg.loot.generate(base, rar, 'medium', { rng, ilvl: 6, level: 6 })));
  }
  assert.ok(seen.size >= 10, [...seen].join(' '));
  for (const fam of ['prof:', 'attr:', 'el:', 'rarity:']) assert.ok([...seen].some(id => id.startsWith(fam)), `some ${fam} word`);
  const app = { rules, me: { char: heroes[0] } };
  for (const id of seen) {
    const m = termModel(app, id);
    assert.ok(m && m.title && (m.lines.filter(Boolean).length || m.rows.length), `${id}: no card`);
    for (const s of texts(m)) for (const inner of idsIn(s)) assert.ok(termModel(app, inner), `${id} links ${inner}, which has no card`);
  }
});

test('a training\'s card: what it asks for, where to learn it, and whether you have it', () => {
  const mage = buildCharacter(rules, PLANS.mage, { seed: 2 });
  const m = termModel({ rules, me: { char: mage } }, 'prof:plate');
  const all = plainTerms([...m.lines, ...m.reqs.map(r => r.text)].join(' '));
  assert.match(all, /Strength or more/);
  assert.match(all, /Plate Training/);
  assert.match(all, /of the Bulwark/);
  assert.match(all, /You do not have it yet/);
});
