// node --test prototypes/oathwild/tests/rules/classes.test.mjs
// Every class tree is valid, every class is reachable (or marked for a later round), and the
// owner's rulings hold: up to 30 classes, base + advanced + specialty, Paladin opens plate,
// druids shapeshift into real animals or go summoner/caster, no spreading guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { classIds, classDef, maxClassLevel, classRefusal, buyNode, choosePath, nodeRefusal, pointsLeft, castRow, spellSources, cleanNodes } from '../../js/rules/classes.js';
import { hasEffect, spellRow } from '../../js/rules/spells.js';
import { STAT_KEYS } from '../../js/rules/sheet.js';
import { STAT_TEXT_KEYS } from '../../js/rules/describe.js';
import { createCharacter, levelUp, addXp } from '../../js/rules/levels.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { makeRng } from '../../js/rules/farhold.js';

const C = rules.data.classes;
const ids = classIds(rules);
const roundOne = ids.filter(c => classDef(rules, c).round === 1);

test('at most 30 classes: 8 base, the rest advanced or specialty', () => {
  assert.ok(ids.length <= 30, `${ids.length} classes`);
  const tiers = ids.map(c => classDef(rules, c).tier);
  assert.equal(tiers.filter(t => t === 'base').length, 8);
  for (const c of ids) {
    const d = classDef(rules, c);
    assert.ok(['base', 'advanced', 'specialty'].includes(d.tier), c);
    assert.equal(d.open, d.tier === 'base', `${c}: only base classes are open at creation`);
    if (!d.open) assert.ok(d.requires && Object.keys(d.requires).length, `${c} has requirements`);
    assert.ok(d.sources?.length, `${c} says where it came from (CLASSES.md)`);
  }
});

test('every node references something real and sits inside its class levels', () => {
  const bad = [];
  for (const c of ids) {
    const d = classDef(rules, c);
    const max = maxClassLevel(rules, c);
    const seen = new Set();
    for (const n of d.nodes) {
      if (seen.has(n.id)) bad.push(`${c}/${n.id}: duplicate id`);
      seen.add(n.id);
      if (!(n.level >= 1 && n.level <= max)) bad.push(`${c}/${n.id}: level ${n.level} outside 1-${max}`);
      if (n.kind === 'spell') {
        if (!rules.spells[n.spell]) bad.push(`${c}/${n.id}: no spell ${n.spell}`);
        else if (!hasEffect(spellRow(rules, n.spell, { rank: 1 }))) bad.push(`${c}/${n.id}: ${n.spell} does nothing in the sim`);
      } else if (n.kind === 'passive') {
        for (const k of Object.keys(n.mods || {})) if (!STAT_KEYS.includes(k)) bad.push(`${c}/${n.id}: unknown stat ${k}`);
        if (!Object.keys(n.mods || {}).length) bad.push(`${c}/${n.id}: passive with no numbers`);
      } else if (n.kind === 'prof') {
        for (const g of n.grants || []) if (!rules.data.proficiency.names[g]) bad.push(`${c}/${n.id}: unknown proficiency ${g}`);
      } else if (n.kind === 'mod') {
        const target = d.nodes.find(x => x.id === n.on);
        if (target?.kind !== 'spell') bad.push(`${c}/${n.id}: modifies ${n.on}, which is not a spell node of this class`);
        if (!n.change || !Object.keys(n.change).length) bad.push(`${c}/${n.id}: changes nothing`);
      } else bad.push(`${c}/${n.id}: unknown kind ${n.kind}`);
    }
    // free starting nodes: a spell at level 1
    if (!d.nodes.some(n => n.free && n.kind === 'spell' && n.level === 1)) bad.push(`${c}: no starting spell`);
    // capstone choice at the class's last level, with at least two options
    const caps = d.nodes.filter(n => n.choice === 'capstone');
    if (caps.length < 2) bad.push(`${c}: fewer than 2 capstones`);
    if (caps.some(n => n.level !== max)) bad.push(`${c}: a capstone below the last level`);
    // specialty classes are short, base/advanced run to 10 (no paths since 2026-11-26: tests/rules/trees.test.mjs)
    if (d.tier === 'specialty') { if (max > C.rules.specialtyMaxLevel) bad.push(`${c}: specialty longer than ${C.rules.specialtyMaxLevel}`); }
    else if (max !== C.rules.maxClassLevel) bad.push(`${c}: not a full tree`);
  }
  assert.deepEqual(bad, []);
});

test('every stat a passive uses has a reader (sheet) and a sentence (describe)', () => {
  for (const k of STAT_KEYS) assert.ok(STAT_TEXT_KEYS.includes(k), `describe has no words for ${k}`);
});

test('requirements name real classes, attributes, use-skills (non-combat), talents', () => {
  for (const c of ids) {
    const r = classDef(rules, c).requires || {};
    for (const k of Object.keys(r.classes || {})) assert.ok(classDef(rules, k), `${c} needs unknown class ${k}`);
    for (const k of Object.keys(r.attrs || {})) assert.ok(rules.data.attributes.names[k], `${c}: attribute ${k}`);
    for (const k of Object.keys(r.skills || {})) assert.ok(rules.data.skillsUse.skills[k], `${c}: skill ${k}`);
    for (const t of r.talents || []) assert.ok(rules.data.talents.talents[t], `${c}: talent ${t}`);
  }
});

test('round 1: at least 8 unlockable classes are reachable by level 10; the rest are marked for a later round', () => {
  const reach = c => {
    const r = classDef(rules, c).requires || {};
    const levels = Object.values(r.classes || {}).reduce((s, v) => s + v, 0);
    return levels + 1 <= rules.data.levels.cap && !(r.characterLevel > rules.data.levels.cap);
  };
  const unlockable = roundOne.filter(c => !classDef(rules, c).open);
  assert.ok(unlockable.length >= 8, `${unlockable.length}`);
  for (const c of unlockable) assert.ok(reach(c), `${c} is marked round 1 but cannot be reached by level 10`);
  for (const c of ids.filter(c => classDef(rules, c).round > 1)) assert.ok(classRefusal(rules, { classLevels: {} }, c)?.includes('later round'), c);
});

test('Paladin opens plate (by Paladin 3) and needs Warrior 3, Cleric 1, Strength 14 and Wisdom 12', () => {
  const pal = classDef(rules, 'paladin');
  const plate = pal.nodes.find(n => n.kind === 'prof' && n.grants.includes('plate'));
  assert.ok(plate && plate.level <= 3, 'the plate training node');
  assert.deepEqual(pal.requires.classes, { warrior: 3, cleric: 1 });
  const why = classRefusal(rules, { classLevels: { warrior: 3 } }, 'paladin', { attrs: { str: 15, wis: 12 } });
  assert.match(why, /Cleric 1 \(you have 0\)/);
  assert.equal(classRefusal(rules, { classLevels: { warrior: 3, cleric: 1 } }, 'paladin', { attrs: { str: 15, wis: 12 } }), null);
  assert.match(classRefusal(rules, { classLevels: { warrior: 3, cleric: 1 } }, 'paladin', { attrs: { str: 13, wis: 12 } }), /Strength 14 \(you have 13\)/);
});

test('druid: shapeshifts into REAL animals, calls animals, and casts — all in one tree (no paths)', () => {
  const d = classDef(rules, 'druid');
  assert.equal(d.paths, undefined);
  const shapes = d.nodes.filter(n => n.kind === 'spell').map(n => spellRow(rules, n.spell).form?.body?.creature).filter(Boolean);
  assert.ok(shapes.includes('wolf') && shapes.includes('bear'), `real wolf and bear shapes (owner reports #8, #21): ${shapes}`);
  assert.ok(d.nodes.some(n => n.kind === 'spell' && (spellRow(rules, n.spell).pet || spellRow(rules, n.spell).summon)), 'calls companions');
  assert.ok(d.nodes.some(n => n.kind === 'spell' && !spellRow(rules, n.spell).form && spellRow(rules, n.spell).mult), 'casts attacks');
});

test('class points: earned per class level, spent only in that class; nodes need their level and what they build on', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['str', 'con']), cls: 'warrior' }, makeRng(2)).char;
  assert.equal(pointsLeft(rules, ch, 'warrior'), C.rules.pointsPerLevel);
  assert.equal(ch.nodes['warrior/cleave'], 1, 'the free starting spell');
  assert.equal(ch.nodes['warrior/prof_sword'], 1, 'the free starting training');
  assert.ok(buyNode(rules, ch, 'warrior', 'prof_axe').ok);
  assert.match(nodeRefusal(rules, ch, 'warrior', 'prof_axe'), /already have/);
  assert.match(nodeRefusal(rules, ch, 'warrior', 'shield_bash'), /opens at Warrior level 2/);
  addXp(rules, ch, 99999);
  for (let i = 0; i < 4; i++) levelUp(rules, ch, { cls: 'warrior' });   // Warrior 5
  // a rank node is its own icon and needs the rank before; a modifier needs its spell; a mastery its training
  assert.match(nodeRefusal(rules, ch, 'warrior', 'shield_bash_2'), /needs Shield Bash first/);
  assert.ok(buyNode(rules, ch, 'warrior', 'shield_bash').ok);
  assert.ok(buyNode(rules, ch, 'warrior', 'shield_bash_2').ok);
  assert.equal(castRow(rules, ch, 'shield_bash').rank, 2, 'Shield Bash II raises the spell to rank 2');
  assert.match(nodeRefusal(rules, ch, 'warrior', 'mastery_mace'), /needs Mace Training first/);
  assert.ok(buyNode(rules, ch, 'warrior', 'wide_cleave').ok);
  assert.ok(castRow(rules, ch, 'cleave').mods.includes('Wide Cleave'));
  // capstones exclude each other
  const caps = classDef(rules, 'warrior').nodes.filter(n => n.choice === 'capstone');
  ch.classLevels.warrior = 10; ch.nodes[`warrior/${caps[0].id}`] = 1;
  assert.match(nodeRefusal(rules, ch, 'warrior', caps[1].id), /only one of these/);
});

test('no paths: choosing one is refused, and a hero saved on the old ranked trees is cleaned when they join', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['str', 'con']), cls: 'warrior' }, makeRng(3)).char;
  assert.equal(choosePath(rules, ch, 'warrior', 'bulwark').ok, false);
  addXp(rules, ch, 99999);
  levelUp(rules, ch, { cls: 'warrior' }); levelUp(rules, ch, { cls: 'warrior' });
  // the old save shape: ranks above 1, path nodes, a path, grouped talents
  ch.nodes = { 'warrior/cleave': 3, 'warrior/hardy': 2, 'warrior/arms_drill': 1, 'warrior/shield_bash': 1 };
  ch.paths = { warrior: 'bulwark' }; ch.talents = { toughness: 3, martial_training: 1 }; ch.bar = ['cleave', 'breaching_shove'];
  assert.equal(cleanNodes(rules, ch), true);
  assert.deepEqual(ch.paths, {});
  assert.equal(ch.nodes['warrior/cleave'], 1);
  assert.equal(ch.nodes['warrior/hardy'], undefined);
  assert.equal(ch.nodes['warrior/prof_sword'], 1, 'free nodes granted');
  assert.deepEqual(ch.talents, { toughness: 1 });
  assert.ok(!ch.bar.includes('breaching_shove'));
  assert.equal(pointsLeft(rules, ch, 'warrior'), 3 * C.rules.pointsPerLevel - 1, 'every point but Shield Bash came back');
  assert.equal(cleanNodes(rules, ch), false, 'safe to run more than once');
});

test('no limit on classes and no spreading penalty: five classes level freely', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['str', 'int']), cls: 'warrior' }, makeRng(4)).char;
  addXp(rules, ch, 99999);
  for (const c of ['rogue', 'mage', 'cleric', 'ranger', 'druid', 'bard', 'shaman']) assert.ok(levelUp(rules, ch, { cls: c }).ok, c);
  assert.equal(Object.keys(ch.classLevels).length, 8);
  assert.equal(C.rules.focus, undefined, 'owner 2026-11-23: no guard at all');
});

test("every tree spell is Oathwild's own row (owner 2026-11-26 rebuild)", () => {
  const used = new Set(roundOne.flatMap(c => classDef(rules, c).nodes.filter(n => n.kind === 'spell').map(n => n.spell)));
  for (const s of used) assert.equal(rules.spells[s].source, 'oathwild', s);
});

test('a known spell counts for the class it came from (deeper class = stronger)', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['str', 'con']), cls: 'warrior' }, makeRng(5)).char;
  const before = castRow(rules, ch, 'cleave').classPower;
  addXp(rules, ch, 99999);
  levelUp(rules, ch, { cls: 'warrior' }); levelUp(rules, ch, { cls: 'warrior' });
  assert.ok(castRow(rules, ch, 'cleave').classPower > before);
  assert.equal(spellSources(rules, ch).cleave.cls, 'warrior');
});

// live report #154 (2026-11-27): a training already known from another class is shown owned and never costs a point
test('#154: staff training from Mage counts as known in another class; its mastery can still be bought', async () => {
  const { rules } = await import('./setup.mjs');
  const { createCharacter, levelUp, addXp, xpToReach } = await import('../../js/rules/levels.js');
  const { nodeRefusal, trainedElsewhere, classDef, nodeKey, buyNode } = await import('../../js/rules/classes.js');
  const { makeRng } = await import('../../js/rules/farhold.js');
  const assert = (await import('node:assert/strict')).default;
  // find two classes that both have a staff training node
  const withStaff = Object.entries(rules.data.classes.classes).filter(([, d]) => d.open && d.nodes.some(n => n.kind === 'prof' && n.grants?.includes('staff'))).map(([k]) => k);
  assert.ok(withStaff.length >= 2, `two base classes train staves (${withStaff})`);
  const [a, b] = withStaff;
  const r = createCharacter(rules, { attributes: { str: 12, dex: 12, con: 12, int: 13, wis: 13, cha: 12 }, cls: a }, makeRng(2));
  assert.ok(r.ok, r.why);
  const ch = r.char;
  addXp(rules, ch, xpToReach(rules, 10));
  while (ch.level < 9) { const lu = levelUp(rules, ch, { cls: ch.level < 5 ? a : b }); assert.ok(lu.ok, lu.why); }
  const nA = classDef(rules, a).nodes.find(n => n.kind === 'prof' && n.grants.includes('staff'));
  if (!(ch.nodes[nodeKey(a, nA.id)] > 0)) assert.ok(buyNode(rules, ch, a, nA.id).ok);
  const nB = classDef(rules, b).nodes.find(n => n.kind === 'prof' && n.grants.includes('staff'));
  if (ch.nodes[nodeKey(b, nB.id)] > 0) return;   // free in both: nothing to waste
  assert.equal(trainedElsewhere(rules, ch, b, nB), classDef(rules, a).name);
  assert.match(nodeRefusal(rules, ch, b, nB.id), /already have .* from /);
  const mastery = classDef(rules, b).nodes.find(n => (n.needs || []).includes(nB.id));
  if (mastery && mastery.level <= ch.classLevels[b]) assert.ok(!/first/.test(nodeRefusal(rules, ch, b, mastery.id) || ''), 'the mastery does not ask for the training again');
});
