// node --test prototypes/oathwild/tests/rules/world.test.mjs
// Individual loot (per player, gold must be taken), chests that refill per player, buffs and
// debuffs, use-skills (non-combat), and the shared world state that saves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createContainer, openFor, takeItem, takeGold, takeAll, isEmpty, rollShare, chestOpenFor, monsterTable, chestsGone } from '../../js/rules/loot.js';
import { applyAura, tickAuras, dispel, control, auraList } from '../../js/rules/auras.js';
import { gainSkill, skillValue, milestonesReached, noticeRange, priceMult, ensureSkills, roundOneSkills, hasPerk } from '../../js/rules/skills-use.js';
import { talentPointsEarned } from '../../js/rules/talents.js';
import * as WS from '../../js/rules/world-state.js';
import { makeRng } from '../../js/rules/farhold.js';

// ------------------------------------------------------------------ loot

test('every helper gets their own contents; nobody else can open or take them', () => {
  const c = createContainer({ id: 'k1', kind: 'corpse', level: 5, table: 'boss', eligible: ['a', 'b'], seed: 99 });
  const a = openFor(rules, c, 'a'), b = openFor(rules, c, 'b');
  assert.ok(a.allowed && b.allowed);
  assert.ok(a.items.length >= 2 && b.items.length >= 2, 'a boss gives each player their own items');
  assert.notDeepEqual(a.items.map(i => i.name), b.items.map(i => i.name));
  const stranger = openFor(rules, c, 'c');
  assert.equal(stranger.allowed, false);
  assert.match(stranger.why, /did not help/);
  const ch = { bag: [], gold: 0 };
  assert.equal(takeItem(rules, c, 'c', ch, a.items[0].id).ok, false);
});

test('the same player always sees the same roll (seeded per container and player)', () => {
  const c1 = createContainer({ id: 'k2', level: 4, table: 'elite', eligible: ['a'], seed: 5 });
  const c2 = createContainer({ id: 'k2', level: 4, table: 'elite', eligible: ['a'], seed: 5 });
  assert.deepEqual(openFor(rules, c1, 'a').items.map(i => i.name), openFor(rules, c2, 'a').items.map(i => i.name));
  assert.equal(openFor(rules, c1, 'a').gold, openFor(rules, c1, 'a').gold);
});

test('gold must be looted: opening adds nothing; taking it does, once', () => {
  const c = createContainer({ id: 'k3', level: 6, table: 'chest_camp', eligible: ['a'], seed: 7 });
  const ch = { bag: [], gold: 10 };
  const view = openFor(rules, c, 'a', { char: ch });
  assert.ok(view.gold > 0);
  assert.equal(ch.gold, 10, 'opening the window does not pay');
  const g = takeGold(c, 'a', ch);
  assert.equal(ch.gold, 10 + g.gold);
  assert.equal(takeGold(c, 'a', ch).ok, false);
  takeAll(rules, c, 'a', ch);
  assert.ok(isEmpty(c));
});

test('loot tables: item level near the region, proficiency enchantments can roll, bosses drop magic or better', () => {
  const rng = makeRng(3);
  let prof = 0, items = 0;
  for (let i = 0; i < 400; i++) {
    const s = rollShare(rules, 'chest_boss', 8, rng);
    for (const it of s.items) {
      if (it.uniqueId) continue;     // a unique or set piece has its own fixed level (data/uniques.json; uniques.test.mjs)
      items++;
      assert.ok(it.ilvl >= 7 && it.ilvl <= 9, `ilvl ${it.ilvl}`);
      assert.notEqual(it.rarity, 'normal');
      if (it.affixes.some(a => a.stat === 'proficiency')) prof++;
    }
  }
  assert.ok(items > 600);
  assert.ok(prof > 3, `${prof} proficiency enchantments in ${items} items`);
  assert.equal(monsterTable(rules, { rank: 'boss', family: 'beast' }), 'boss');
  assert.equal(monsterTable(rules, { rank: 'normal', family: 'humanoid' }), 'humanoid');
});

test('chests refill per player on a timer; every chest opens freely (no lockpicking, #218)', () => {
  const ws = WS.createWorldState({ id: 'w' });
  const ch = buildCharacter(rules, PLANS.rogue, { seed: 1 });
  const a1 = chestOpenFor(rules, ws, 'riverbank_cache', 'a', 0, { char: ch });
  assert.ok(a1.ok);
  takeAll(rules, a1.container, 'a', ch);
  const empty = chestOpenFor(rules, ws, 'riverbank_cache', 'a', 60, { char: ch });
  assert.ok(!empty.ok && empty.left === 19 && !/fills again|minute/.test(empty.why), 'an emptied chest says no refill time (#253): ' + empty.why);
  assert.ok(chestOpenFor(rules, ws, 'riverbank_cache', 'b', 60, { char: ch }).ok, 'another player has their own fill');
  assert.ok(chestOpenFor(rules, ws, 'riverbank_cache', 'a', 20 * 60 + 1, { char: ch }).ok, 'refilled');
  assert.ok(chestOpenFor(rules, ws, 'bandit_strongbox', 'a', 0, { char: ch }).ok, 'the old "locked" strongbox opens on the first try');
  for (const r of Object.values(rules.data.regions.regions)) for (const [id, c] of Object.entries(r.chests || {})) assert.ok(!('lock' in c), `${id} still has a lock`);
  assert.ok(!rules.data.skillsUse.skills.lockpicking, 'Lockpicking is gone from the skills');
  const old = { skills: { lockpicking: { v: 30, xp: 0 } } };
  ensureSkills(rules, old);
  assert.ok(!old.skills.lockpicking, 'an old save loses the Lockpicking row');
});

test('#253 an emptied chest is hidden until it fills again; far chests keep what was known', () => {
  const chests = [{ id: 'a', at: [0, 0] }, { id: 'b', at: [50, 0] }, { id: 'c', at: [300, 0] }];
  let gone = chestsGone(null, chests, new Map([['b', 'rare']]), { x: 0, z: 0 }, 95);
  assert.deepEqual([...gone], ['a'], 'near and not listed by the server = empty for me');
  gone = chestsGone(gone, chests, new Map(), { x: 300, z: 0 }, 95);
  assert.deepEqual([...gone].sort(), ['a', 'c'], 'a stays hidden from afar; c is near and empty');
  gone = chestsGone(gone, chests, new Map([['a', ''], ['b', 'rare']]), { x: 0, z: 0 }, 95);
  assert.deepEqual([...gone], ['c'], 'a filled again (gold only counts) and shows; c, far off now, stays hidden as last known');
});

// ------------------------------------------------------------------ auras

test('stacking: a weaker copy from someone else only lengthens; a stronger one replaces; stacks stack', () => {
  const u = { hp: 500, maxHp: 500, statuses: {} };
  applyAura(rules, u, 'burn', { power: 30, source: 'a' });
  applyAura(rules, u, 'burn', { power: 10, source: 'b', bonusSeconds: 5 });
  assert.equal(u.statuses.burn.power, 30);
  assert.equal(u.statuses.burn.source, 'a');
  assert.ok(u.statuses.burn.remaining >= 10);
  applyAura(rules, u, 'burn', { power: 50, source: 'b' });
  assert.equal(u.statuses.burn.source, 'b');
  for (let i = 0; i < 5; i++) applyAura(rules, u, 'poison', { power: 5, source: 'a', stackMax: 3 });
  assert.equal(u.statuses.poison.stacks, 3);
});

test('damage over time ticks once a second and is credited to who applied it', () => {
  const u = { hp: 500, maxHp: 500, statuses: {} };
  applyAura(rules, u, 'burn', { power: 20, source: 'a' });
  let dmg = 0; const by = {};
  for (let i = 0; i < 40; i++) { const r = tickAuras(rules, u, 0.25); dmg += r.damage; for (const [k, v] of Object.entries(r.bySource)) by[k] = (by[k] || 0) + v; }
  assert.ok(dmg > 0 && Math.abs(by.a - dmg) < 0.01);
  assert.equal(u.statuses.burn, undefined, 'it ran out');
});

test('dispel kinds: magic cures what magic does, poison cures poison, bleeds cannot be cured', () => {
  const u = { hp: 100, maxHp: 100, statuses: {} };
  applyAura(rules, u, 'chill', { source: 'a' });
  applyAura(rules, u, 'poison', { power: 3, source: 'a' });
  applyAura(rules, u, 'bleed', { power: 3, source: 'a' });
  applyAura(rules, u, 'might', { source: 'u' });
  assert.deepEqual(dispel(rules, u, 'poison', { count: 5 }), ['poison']);
  assert.deepEqual(dispel(rules, u, 'magic', { count: 5 }), ['chill']);
  assert.deepEqual(dispel(rules, u, 'any', { count: 5 }), []);
  assert.ok(u.statuses.bleed && u.statuses.might);
  assert.ok(auraList(rules, u).some(a => a.kind === 'buff'));
});

test('control statuses stop moving, acting and casting', () => {
  const u = { hp: 100, maxHp: 100, statuses: {} };
  assert.deepEqual(control(u), { move: true, act: true, cast: true, fleeing: false });
  applyAura(rules, u, 'root', { source: 'a' });
  assert.equal(control(u).move, false);
  applyAura(rules, u, 'silence', { source: 'a' });
  assert.equal(control(u).cast, false);
  assert.equal(control(u).act, true);
  applyAura(rules, u, 'sleep', { source: 'a' });
  assert.equal(control(u).act, false);
});

// ------------------------------------------------------------------ use-skills

test('use-skills are non-combat only and rise by doing them', () => {
  const ids = Object.keys(rules.data.skillsUse.skills);
  for (const banned of ['oneHanded', 'twoHanded', 'archery', 'block', 'destruction', 'restoration', 'alteration']) assert.ok(!ids.includes(banned), banned);
  assert.deepEqual(roundOneSkills(rules).sort(), ['enchanting', 'pickpocket', 'sneak', 'speech']);
  const ch = { skills: {}, level: 1 };
  ensureSkills(rules, ch);
  let r;
  for (let i = 0; i < 400; i++) r = gainSkill(rules, ch, 'pickpocket', 'liftItem');
  assert.ok(skillValue(ch, 'pickpocket') >= 25);
  assert.equal(gainSkill(rules, ch, 'smithing', 'craft').gained, 0, 'smithing waits for the forge (a later round)');
  assert.ok(milestonesReached(rules, ch) >= 1);
  assert.ok(talentPointsEarned(rules, ch) >= 1, 'a skill milestone gives a talent point');
  assert.ok(hasPerk(rules, ch, 'nimble'));
});

test('skill effects: sneaking pulls notice in, speech improves with points', () => {
  const lo = { skills: {} }, hi = { skills: {} };
  ensureSkills(rules, lo); ensureSkills(rules, hi);
  hi.skills.sneak.v = 80; hi.skills.speech.v = 80;
  assert.ok(noticeRange(rules, hi, 20, { sneaking: true }) < noticeRange(rules, lo, 20, { sneaking: true }));
  assert.equal(noticeRange(rules, hi, 20, { sneaking: false }), 20);
  assert.ok(priceMult(rules, hi) < priceMult(rules, lo));
  assert.ok(priceMult(rules, hi, { selling: true }) > priceMult(rules, lo, { selling: true }));
});

// ------------------------------------------------------------------ world state

test('world state: flags (world and per player), quests with per-player rewards, camps, shrines, save/load', () => {
  const ws = WS.createWorldState({ id: 'w1', name: 'Test', seed: 4 });
  WS.setFlag(ws, 'bridge_open');
  WS.setFlag(ws, 'pact_sealed', { player: 'a' });
  assert.deepEqual(WS.flagsFor(ws, 'a').sort(), ['bridge_open', 'pact_sealed']);
  assert.deepEqual(WS.flagsFor(ws, 'b'), ['bridge_open']);
  WS.startQuest(ws, 'wolves');
  assert.equal(WS.bumpQuest(ws, 'wolves', 'killed', 3), 3);
  WS.setQuestStep(ws, 'wolves', 'return');
  assert.equal(WS.claimQuestReward(ws, 'wolves', 'a').ok, false);
  WS.completeQuest(ws, 'wolves', 100);
  assert.ok(WS.claimQuestReward(ws, 'wolves', 'a').ok);
  assert.match(WS.claimQuestReward(ws, 'wolves', 'a').why, /already/);
  assert.ok(WS.claimQuestReward(ws, 'wolves', 'late_joiner').ok, 'a player who joined later still collects once');
  WS.clearCamp(ws, 'bandit_camp', 0);
  assert.equal(WS.campReady(rules, ws, 'bandit_camp', 60), false);
  assert.ok(WS.campReady(rules, ws, 'bandit_camp', 20 * 60));
  assert.ok(WS.campsToRespawn(rules, ws, 60).includes('goblin_warren'));
  assert.ok(WS.discoverShrine(ws, 'vale_village', 'a'));
  assert.equal(WS.homeShrine(ws, 'a'), 'vale_village');
  chestOpenFor(rules, ws, 'mill_cellar', 'a', 0, { char: buildCharacter(rules, PLANS.rogue, { seed: 2 }), pick: { rng: () => 0 } });
  const back = WS.fromJSON(JSON.parse(JSON.stringify(WS.toJSON(ws))));
  assert.deepEqual(back, WS.toJSON(ws));
  assert.throws(() => WS.fromJSON({ version: 99 }), /newer version/);
  assert.deepEqual(WS.fromJSON({ id: 'old' }).quests, {});
});
