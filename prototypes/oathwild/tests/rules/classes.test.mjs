// node --test prototypes/oathwild/tests/rules/classes.test.mjs
// Every class tree is valid, every class is reachable (or marked for a later round), and the
// owner's rulings hold: up to 30 classes, base + advanced + specialty, Paladin opens plate,
// druids shapeshift into real animals or go summoner/caster, no spreading guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { classIds, classDef, nodeMaxRank, maxClassLevel, rankCapAt, classRefusal, buyNode, choosePath, nodeRefusal, pointsLeft, castRow, spellSources } from '../../js/rules/classes.js';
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
      if (n.path && !d.paths?.[n.path]) bad.push(`${c}/${n.id}: unknown path ${n.path}`);
      if (n.path && n.level < C.rules.pathLevel) bad.push(`${c}/${n.id}: a path node before the path level`);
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
        else if ((n.needsRank || 1) > nodeMaxRank(rules, target)) bad.push(`${c}/${n.id}: needs a rank its spell does not have`);
        if (!n.change || !Object.keys(n.change).length) bad.push(`${c}/${n.id}: changes nothing`);
      } else bad.push(`${c}/${n.id}: unknown kind ${n.kind}`);
    }
    // free starting nodes: a spell at level 1
    if (!d.nodes.some(n => n.free && n.kind === 'spell' && n.level === 1)) bad.push(`${c}: no starting spell`);
    // capstone choice at the class's last level, with at least two options
    const caps = d.nodes.filter(n => n.choice === 'capstone');
    if (caps.length < 2) bad.push(`${c}: fewer than 2 capstones`);
    if (caps.some(n => n.level !== max)) bad.push(`${c}: a capstone below the last level`);
    // specialty classes are short, base/advanced run to 10 with paths
    if (d.tier === 'specialty') { if (max > C.rules.specialtyMaxLevel) bad.push(`${c}: specialty longer than ${C.rules.specialtyMaxLevel}`); }
    else {
      if (max !== C.rules.maxClassLevel) bad.push(`${c}: not a full tree`);
      if (!d.paths || Object.keys(d.paths).length < 2) bad.push(`${c}: needs 2-3 paths`);
      for (const p of Object.keys(d.paths || {})) if (!d.nodes.some(n => n.path === p)) bad.push(`${c}: path ${p} has no nodes`);
    }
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

test('Paladin opens plate (at Paladin 2) and needs Warrior 3, Cleric 1, Strength 14 and Wisdom 12', () => {
  const pal = classDef(rules, 'paladin');
  const plate = pal.nodes.find(n => n.kind === 'prof' && n.grants.includes('plate'));
  assert.equal(plate.level, 2);
  assert.deepEqual(pal.requires.classes, { warrior: 3, cleric: 1 });
  const why = classRefusal(rules, { classLevels: { warrior: 3 } }, 'paladin', { attrs: { str: 15, wis: 12 } });
  assert.match(why, /Cleric 1 \(you have 0\)/);
  assert.equal(classRefusal(rules, { classLevels: { warrior: 3, cleric: 1 } }, 'paladin', { attrs: { str: 15, wis: 12 } }), null);
  assert.match(classRefusal(rules, { classLevels: { warrior: 3, cleric: 1 } }, 'paladin', { attrs: { str: 13, wis: 12 } }), /Strength 14 \(you have 13\)/);
});

test('druid: three real directions — shapeshifter (real wolf and bear), summoner, caster', () => {
  const d = classDef(rules, 'druid');
  assert.deepEqual(Object.keys(d.paths).sort(), ['caster', 'shapeshifter', 'summoner']);
  const shapes = d.nodes.filter(n => n.path === 'shapeshifter' && n.kind === 'spell').map(n => spellRow(rules, n.spell).form?.body?.creature);
  assert.deepEqual(shapes.sort(), ['bear', 'cat', 'wolf']);
  const pack = d.nodes.find(n => n.id === 'pack_leader');
  assert.equal(pack.path, 'shapeshifter');
  assert.ok(pack.change.add.form.pack.pet === 'grove_wolf', 'Pack Leader: the wolf shape calls wolves (owner report #8)');
  assert.ok(d.nodes.some(n => n.path === 'summoner' && n.kind === 'spell' && spellRow(rules, n.spell).pet), 'summoner calls companions');
  // a shapeshifter cannot buy summoner nodes
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['wis', 'con']), cls: 'druid' }, makeRng(1)).char;
  addXp(rules, ch, 99999);
  levelUp(rules, ch, { cls: 'druid' }); levelUp(rules, ch, { cls: 'druid', path: 'shapeshifter' });
  assert.match(nodeRefusal(rules, ch, 'druid', 'call_wolf'), /Summoner path; you chose Shapeshifter/);
  assert.equal(nodeRefusal(rules, ch, 'druid', 'wolf_shape'), null);
});

test('class points: earned per class level, spent only in that class; ranks gated by class level', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['str', 'con']), cls: 'warrior' }, makeRng(2)).char;
  assert.equal(pointsLeft(rules, ch, 'warrior'), C.rules.pointsPerLevel);
  assert.ok(buyNode(rules, ch, 'warrior', 'hardy').ok);
  assert.match(nodeRefusal(rules, ch, 'warrior', 'cleave'), /Rank 2 of Cleave needs Warrior level 3/);
  assert.match(nodeRefusal(rules, ch, 'warrior', 'warcry'), /opens at Warrior level 2/);
  const cleave = classDef(rules, 'warrior').nodes.find(n => n.id === 'cleave');
  assert.equal(rankCapAt(rules, 'warrior', cleave, 1), 1);
  assert.equal(rankCapAt(rules, 'warrior', cleave, 3), 2);
  assert.equal(rankCapAt(rules, 'warrior', cleave, 5), 3);
  // modifiers need their spell at a rank first
  addXp(rules, ch, 99999);
  for (let i = 0; i < 3; i++) levelUp(rules, ch, { cls: 'warrior' });
  assert.match(nodeRefusal(rules, ch, 'warrior', 'wide_arc'), /needs Cleave at rank 2/);
  assert.ok(buyNode(rules, ch, 'warrior', 'cleave').ok);
  assert.ok(buyNode(rules, ch, 'warrior', 'wide_arc').ok);
  assert.ok(castRow(rules, ch, 'cleave').mods.includes('Wide Arc'));
  // capstones exclude each other
  const caps = classDef(rules, 'warrior').nodes.filter(n => n.choice === 'capstone');
  ch.classLevels.warrior = 10; ch.nodes[`warrior/${caps[0].id}`] = 1;
  assert.match(nodeRefusal(rules, ch, 'warrior', caps[1].id), /only one of these/);
});

test('paths are chosen once, at the path level', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['int', 'wis']), cls: 'mage' }, makeRng(3)).char;
  assert.equal(choosePath(rules, ch, 'mage', 'frost').ok, false);
  addXp(rules, ch, 99999);
  levelUp(rules, ch, { cls: 'mage' }); levelUp(rules, ch, { cls: 'mage' });
  assert.ok(choosePath(rules, ch, 'mage', 'frost').ok);
  assert.equal(choosePath(rules, ch, 'mage', 'arcane').ok, false);
});

test('no limit on classes and no spreading penalty: five classes level freely', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['str', 'int']), cls: 'warrior' }, makeRng(4)).char;
  addXp(rules, ch, 99999);
  for (const c of ['rogue', 'mage', 'cleric', 'ranger', 'druid', 'bard', 'shaman']) assert.ok(levelUp(rules, ch, { cls: c }).ok, c);
  assert.equal(Object.keys(ch.classLevels).length, 8);
  assert.equal(C.rules.focus, undefined, 'owner 2026-11-23: no guard at all');
});

test('spells reused heavily: most tree spells are Farhold / Thousandvale rows', () => {
  const used = new Set(ids.flatMap(c => classDef(rules, c).nodes.filter(n => n.kind === 'spell').map(n => n.spell)));
  const reused = [...used].filter(s => rules.spells[s].source !== 'oathwild');
  assert.ok(reused.length / used.size >= 0.7, `${reused.length}/${used.size} reused`);
});

test('a known spell counts for the class it came from (deeper class = stronger)', () => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['str', 'con']), cls: 'warrior' }, makeRng(5)).char;
  const before = castRow(rules, ch, 'cleave').classPower;
  addXp(rules, ch, 99999);
  levelUp(rules, ch, { cls: 'warrior' }); levelUp(rules, ch, { cls: 'warrior' });
  assert.ok(castRow(rules, ch, 'cleave').classPower > before);
  assert.equal(spellSources(rules, ch).cleave.cls, 'warrior');
});
