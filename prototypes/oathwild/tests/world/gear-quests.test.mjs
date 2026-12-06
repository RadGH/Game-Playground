// node --test prototypes/oathwild/tests/world/gear-quests.test.mjs
// Owner #216 (2026-12-01): "Redesign starting side quests and add new ones where necessary, so that by act 3 you could
// have taken enough quests to get a full set of gear. … they each reward a type of gear (head: plate, mail, leather,
// cloth versions). They should be pre-designated to fit common character builds … There should be a weapon quest early
// on, and another one at the end of act 3 to get a stronger weapon. For these quests you pick a reward, just like classic MMOs."
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rules, W } from './setup.mjs';
import { createWorldState } from '../../js/rules/world-state.js';
import { createCharacter } from '../../js/rules/levels.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { makeRng } from '../../js/rules/farhold.js';
import { profSources, itemNeeds } from '../../js/rules/proficiency.js';
import * as QS from '../../js/world/quests.js';

const book = W.book;
const chapters = JSON.parse(readFileSync(new URL('../../data/chapters.json', import.meta.url), 'utf8')).chapters;
const I = rules.data.items;
const baseOf = b => I.armorBases[b] || I.weaponBases[b] || null;
// Act 3 = the Ford: everything open once "Tracks by the River" is done (chapters I-III)
const act3Main = chapters.filter(c => c.n <= 3).map(c => c.opensAfter).filter(Boolean);
const byAct3 = Object.values(book.quests).filter(q => q.kind === 'side' && (q.requires?.quests || []).every(r => act3Main.includes(r)) && !(q.requires?.flags?.length));
const slotOf = p => baseOf(p.base)?.slot || (baseOf(p.base)?.type === 'weapon' ? 'weapon' : null);
const TIER = { cloth: 'cloth', light: 'leather', medium: 'mail', heavy: 'plate' };

test('by the end of Act 3 side quests offer a whole set: head, chest, legs, hands, feet, a weapon and an off hand', () => {
  const slots = new Set();
  for (const q of byAct3) for (const p of q.rewards?.pick || []) {
    const b = baseOf(p.base); assert.ok(b, `${q.id}: base ${p.base}`);
    if (['head', 'chest', 'legs', 'hands', 'feet', 'offhand'].includes(b.slot)) slots.add(b.slot);
    if (b.type === 'weapon') slots.add('weapon');
  }
  assert.deepEqual([...slots].sort(), ['chest', 'feet', 'hands', 'head', 'legs', 'offhand', 'weapon']);
});

test('each armour quest is a pick of plate, mail, leather and cloth (a caster charm where no cloth piece exists), every row pre-designed', () => {
  const armourQuests = byAct3.filter(q => (q.rewards?.pick || []).some(p => ['head', 'chest', 'legs', 'hands', 'feet'].includes(baseOf(p.base)?.slot)));
  assert.equal(armourQuests.length, 5, armourQuests.map(q => q.id).join(', '));
  for (const q of armourQuests) {
    const kinds = q.rewards.pick.map(p => TIER[baseOf(p.base).tier] || baseOf(p.base).slot);
    assert.deepEqual(kinds.slice(0, 3), ['plate', 'mail', 'leather'], q.id);
    assert.ok(['cloth', 'ring', 'necklace'].includes(kinds[3]), `${q.id}: a cloth choice`);
    for (const p of q.rewards.pick) { assert.ok(p.name && p.for && p.stats?.length, `${q.id}: ${p.base} has a name, who it is for and its stats`); }
  }
});

test('a weapon quest early (level 1) and a stronger one at the end of Act 3, each with a weapon for every build', () => {
  const weaponQuests = byAct3.filter(q => (q.rewards?.pick || []).length && q.rewards.pick.every(p => baseOf(p.base)?.type === 'weapon'));
  const early = weaponQuests.find(q => q.level === 1), late = weaponQuests.find(q => q.level === 3 && q.rewards.pick.every(p => p.rarity === 'rare'));
  assert.ok(early, 'an early weapon quest'); assert.ok(late, 'a rare weapon quest at the end of Act 3');
  for (const q of [early, late]) {
    const kinds = new Set(q.rewards.pick.map(p => baseOf(p.base).subtype));
    for (const k of ['sword', 'hammer', 'dagger', 'bow', 'staff', 'wand', 'scepter']) assert.ok(kinds.has(k), `${q.id} offers a ${k}`);
  }
  assert.ok(Math.max(...late.rewards.pick.map(p => p.ilvl || late.level)) > early.level, 'the late one is made stronger');
});

test('every class can wear at least one choice of each armour quest (its training)', () => {
  const classes = Object.keys(rules.data.classes.classes || rules.data.classes).filter(c => !c.startsWith('_'));
  const armourQuests = byAct3.filter(q => (q.rewards?.pick || []).some(p => ['head', 'chest', 'legs', 'hands', 'feet'].includes(baseOf(p.base)?.slot)));
  let checked = 0;
  for (const cls of classes) {
    let c; try { c = createCharacter(rules, { id: cls, name: cls, background: 'farmhand', attributes: suggestedSpread(rules, ['str', 'con', 'dex']), cls }, makeRng(2)).char; } catch { continue; }
    if (!c) continue;
    c.level = 5;
    const have = profSources(rules, c);
    for (const q of armourQuests) {
      const ok = q.rewards.pick.some(p => { const it = QS.designed(rules, p, q, makeRng(1)); const need = itemNeeds(rules, it); return !need?.prof || !!have[need.prof]; });
      assert.ok(ok, `${cls} can wear something from ${q.id}`);
    }
    checked++;
  }
  assert.ok(checked >= 8, `checked ${checked} classes`);
});

test('the reward is what the card promised: its name, its armour kind and its stats', () => {
  const q = book.quests.pip_in_the_hartwood;
  const ws = createWorldState(); ws.quests[q.id] = { step: 9, data: {}, done: true, rewarded: {} };
  const c = createCharacter(rules, { id: 'p1', name: 'p1', background: 'farmhand', attributes: suggestedSpread(rules, ['str', 'con', 'dex']), cls: 'warrior' }, makeRng(4)).char;
  const r = QS.claimReward(book, rules, ws, q.id, c, { pick: 0 });
  assert.ok(r.ok);
  const it = r.items[0];
  assert.equal(it.name, "Hartwood Warden's Helm");
  assert.equal(I.armorBases[it.baseKey].tier, 'heavy', 'plate stays plate (item level 4)');
  const stats = Object.fromEntries(it.affixes.filter(a => !a.baseIntrinsic).map(a => [a.stat, a.value]));
  assert.deepEqual(stats, { str: 3, con: 2 });
  // the stronger weapon: rare, item level 5
  const s = book.quests.the_smiths_stolen_steel;
  ws.quests[s.id] = { step: 9, data: {}, done: true, rewarded: {} };
  const w = QS.claimReward(book, rules, ws, s.id, c, { pick: 0 }).items[0];
  assert.equal(w.rarity, 'rare'); assert.equal(w.ilvl, 5); assert.equal(w.name, 'Ford-Forged Longsword');
});
