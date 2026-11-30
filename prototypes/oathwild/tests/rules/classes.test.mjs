// node --test prototypes/oathwild/tests/rules/classes.test.mjs
// Every class tree is valid, every class is reachable (or marked for a later round), and the
// owner's rulings hold: up to 30 classes, base + advanced + specialty, Paladin opens plate,
// druids shapeshift into real animals or go summoner/caster, no spreading guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { classIds, classDef, maxClassLevel, classRefusal, buyNode, choosePath, nodeRefusal, pointsLeft, castRow, spellSources, cleanNodes, passiveMods, synergyOf, seeRespecNotice, TREE_VERSION, suggestSpend } from '../../js/rules/classes.js';
import { sheetOf } from '../../js/rules/sheet.js';
import { createWorld, addPlayer, spawnMonster, castSpell, step } from '../../js/rules/combat.js';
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
  // D8: every training is free at its level (no point): the level-1 axe training is simply known
  assert.equal(ch.nodes['warrior/prof_axe'], 1, 'a level-1 training unlocks with the level');
  assert.match(nodeRefusal(rules, ch, 'warrior', 'prof_axe'), /already have/);
  assert.equal(pointsLeft(rules, ch, 'warrior'), C.rules.pointsPerLevel, 'trainings cost nothing');
  assert.match(nodeRefusal(rules, ch, 'warrior', 'shield_bash'), /opens at Warrior level 2/);
  addXp(rules, ch, 99999);
  for (let i = 0; i < 4; i++) levelUp(rules, ch, { cls: 'warrior' });   // Warrior 5
  // a rank node is its own icon and needs the rank before; a modifier needs its spell; a mastery its training
  assert.match(nodeRefusal(rules, ch, 'warrior', 'shield_bash_2'), /needs Shield Bash first/);
  assert.ok(buyNode(rules, ch, 'warrior', 'shield_bash').ok);
  assert.ok(buyNode(rules, ch, 'warrior', 'shield_bash_2').ok);
  assert.equal(castRow(rules, ch, 'shield_bash').rank, 2, 'Shield Bash II raises the spell to rank 2');
  // a mastery needs its training — free at its level since D8, so the mastery is open straight away
  assert.equal(nodeRefusal(rules, ch, 'warrior', 'mastery_mace'), null);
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

// ---------------------------------------------------------------- D8 (owner 2026-11-29): ranked passives, free trainings,
// synergies, one free respec

const hero = (cls, lvl, seed = 4) => {
  const ch = createCharacter(rules, { attributes: suggestedSpread(rules, ['int', 'wis', 'con']), cls }, makeRng(seed)).char;
  addXp(rules, ch, 999999);
  for (let i = 1; i < lvl; i++) assert.ok(levelUp(rules, ch, { cls }).ok);
  return ch;
};

test('D8: a ranked passive takes one point a rank, one more rank each class level, and the sheet counts every rank', () => {
  const ch = hero('mage', 3);
  const before = sheetOf(rules, ch).mods.spellPct || 0;
  for (let r = 1; r <= 3; r++) assert.ok(buyNode(rules, ch, 'mage', 'arcane_mind').ok, `rank ${r}`);
  assert.equal(ch.nodes['mage/arcane_mind'], 3);
  assert.match(nodeRefusal(rules, ch, 'mage', 'arcane_mind'), /Rank 4 of Arcane Mind opens at Mage level 4/);
  assert.equal(pointsLeft(rules, ch, 'mage'), 3 * C.rules.pointsPerLevel - 3);
  const per = classDef(rules, 'mage').nodes.find(n => n.id === 'arcane_mind').mods.spellPct;
  assert.equal((sheetOf(rules, ch).mods.spellPct || 0) - before, per * 3, 'three ranks = three steps');
  assert.ok(passiveMods(rules, ch).some(p => /Arcane Mind 3\/5/.test(p.source)));
  ch.classLevels.mage = 10;
  ch.nodes['mage/arcane_mind'] = 5;
  assert.match(nodeRefusal(rules, ch, 'mage', 'arcane_mind'), /highest rank \(5\)/);
});

test('D8: trainings unlock by themselves at their level and never cost a point', () => {
  const ch = hero('mage', 1);
  const d = classDef(rules, 'mage');
  for (const n of d.nodes.filter(x => x.kind === 'prof')) assert.equal(!!ch.nodes[`mage/${n.id}`], n.level <= 1, `${n.id} at mage 1`);
  assert.ok(levelUp(rules, ch, { cls: 'mage' }).ok);
  for (const n of d.nodes.filter(x => x.kind === 'prof' && x.level <= 2)) assert.equal(ch.nodes[`mage/${n.id}`], 1, `${n.id} at mage 2`);
  assert.equal(pointsLeft(rules, ch, 'mage'), 2 * C.rules.pointsPerLevel);
});

test('D8: a hero saved before the new trees gets every point back ONCE, with a message; a new hero does not', () => {
  const fresh = hero('warrior', 3);
  assert.equal(fresh.treeVer, TREE_VERSION);
  suggestSpend(rules, fresh, 'warrior');
  const kept = structuredClone(fresh.nodes);
  cleanNodes(rules, fresh);
  assert.deepEqual(fresh.nodes, kept, 'a hero made on these trees keeps their points');
  assert.equal(fresh.respecNotice, undefined);
  // the live save shape: no treeVer, points spent on trainings and passives
  const old = structuredClone(fresh);
  delete old.treeVer;
  old.nodes['warrior/heavy_blows'] = 1; old.bar = ['cleave', 'whirlwind'];
  assert.equal(cleanNodes(rules, old), true);
  assert.equal(pointsLeft(rules, old, 'warrior'), 3 * C.rules.pointsPerLevel, 'every point back');
  assert.ok(old.respecNotice?.points > 0, 'the message says how many came back');
  assert.equal(old.nodes['warrior/cleave'], 1, 'free nodes stay');
  assert.deepEqual(old.bar, ['cleave'], 'the bar keeps what is still known');
  assert.equal(old.treeVer, TREE_VERSION);
  suggestSpend(rules, old, 'warrior');
  const spent = structuredClone(old.nodes);
  assert.equal(cleanNodes(rules, old), false, 'only once');
  assert.deepEqual(old.nodes, spent);
  assert.equal(seeRespecNotice(old), true);
  assert.equal(old.respecNotice, undefined);
  assert.equal(seeRespecNotice(old), false);
});

/** The damage one cast of `spell` does to a still, very tough monster, in the world sim. */
function castDamage(ch, spell) {
  const world = createWorld(rules, { seed: 9 });
  const u = addPlayer(world, structuredClone(ch), { at: [0, 0] });
  u.safeUntil = 1e9; u.mp = u.maxMp = 9999;
  u.derived.critChance = 0; if (u.sheet) u.sheet.critChance = 0;
  const m = spawnMonster(world, 'road_thug', 5, [0, 4]);
  m.speed = 0; m.attackEvery = 1e6; m.aggroRange = 0; m.hp = m.maxHp = 1e8; m.armor = 0; if (m.derived) m.derived.armor = 0;
  assert.ok(castSpell(world, u, spell, { aim: { origin: [0, 1, 0], dir: [0, 0, 1] }, at: [0, 4] }), `cast ${spell}`);
  let dmg = 0;
  for (let t = 0; t < 6; t += 1 / rules.data.combat.tickHz) {
    for (const e of step(world, 1 / rules.data.combat.tickHz, {})) if ((e.t === 'hit' || e.t === 'tick') && e.to === m.id) dmg += e.amount;
    m.x = 0; m.z = 4; m.flight = null;
  }
  return dmg;
}

test('D8: synergies add their share per point, read on the card and DEALT in the sim', () => {
  const ch = hero('mage', 4);
  const node = classDef(rules, 'mage').nodes.find(n => n.spell === 'ice_spikes' && !(n.rank > 1));
  const [passiveId, spellId] = [Object.keys(node.synergy).find(id => classDef(rules, 'mage').nodes.find(n => n.id === id).kind === 'passive'), Object.keys(node.synergy).find(id => classDef(rules, 'mage').nodes.find(n => n.id === id).kind === 'spell')];
  assert.ok(passiveId && spellId, 'Ice Spikes lists a passive and a spell');
  assert.ok(buyNode(rules, ch, 'mage', 'ice_spikes').ok);
  const plain = castDamage(ch, 'ice_spikes');
  assert.equal(synergyOf(rules, ch, 'ice_spikes', 'mage').pct, 0);
  // the spell partner: one point (its rank-1 node) — and the passive's school bonus must not leak into this check
  assert.ok(buyNode(rules, ch, 'mage', spellId).ok);
  const syn = synergyOf(rules, ch, 'ice_spikes', 'mage');
  assert.equal(syn.pct, node.synergy[spellId]);
  assert.ok(Math.abs(castRow(rules, ch, 'ice_spikes').classPower / castRow(rules, ch, 'ice_spikes').levelPower - (1 + syn.pct / 100)) < 1e-6);
  const withSpell = castDamage(ch, 'ice_spikes');
  assert.ok(Math.abs(withSpell / plain - (1 + syn.pct / 100)) < 0.03, `one point in ${spellId}: ${plain} -> ${withSpell}`);
  // the passive partner: each rank adds its share on top (the parts add, Diablo 2 style)
  const sch = () => sheetOf(rules, ch).school.ice || 0;
  const s0 = sch();
  for (let r = 0; r < 2; r++) assert.ok(buyNode(rules, ch, 'mage', passiveId).ok);
  const syn2 = synergyOf(rules, ch, 'ice_spikes', 'mage');
  assert.equal(syn2.pct, node.synergy[spellId] + 2 * node.synergy[passiveId]);
  const both = castDamage(ch, 'ice_spikes');
  const expect = plain * (1 + syn2.pct / 100) * (1 + sch() / 100) / (1 + s0 / 100);
  assert.ok(Math.abs(both / expect - 1) < 0.03, `two ranks in ${passiveId}: ${both} vs ${Math.round(expect)}`);
});

test('D8: a summon\'s synergy reaches the companion it calls', () => {
  const ch = hero('warlock' in rules.data.classes.classes ? 'mage' : 'mage', 1);
  ch.classLevels = { warlock: 5 }; ch.classOrder = ['warlock']; ch.nodes = {}; ch.treeVer = TREE_VERSION;
  cleanNodes(rules, ch);
  ch.nodes['warlock/summon_imp'] = 1;
  const node = classDef(rules, 'warlock').nodes.find(n => n.spell === 'summon_imp' && !(n.rank > 1));
  const pid = Object.keys(node.synergy)[0];
  const p0 = castRow(rules, ch, 'summon_imp').petPower || 1;
  ch.nodes[`warlock/${pid}`] = Math.min(3, classDef(rules, 'warlock').nodes.find(n => n.id === pid).maxRank || 1);
  assert.ok((castRow(rules, ch, 'summon_imp').petPower || 1) > p0, 'more pet power');
});
