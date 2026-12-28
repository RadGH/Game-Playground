// Far Wilds F1 — the rules of towns, trainers, the loadout, achievements + unlocks, waystones and bounties, in Node.
//   node --test prototypes/farwilds/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootFarWilds } from '../js/rules/boot.js';
import { createHero, gainXp, loadoutOf, SLOTS } from '../js/rules/hero.js';
import { trainerKinds, trainerOf, switchClass, talentRows, buyTalent, forgetTalents, loadoutChoices, setLoadoutSlot, effectiveLoadout, loadoutPlaceRefusal, knownClasses } from '../js/rules/trainers.js';
import { createProfile, cleanProfile, bump, reach, checkAchievements, achievementRows, classLock, lockText, finishQuest } from '../js/rules/achieve.js';
import { waystonesOf, dragonRoost, lightNear, travelRefusal } from '../js/rules/waystones.js';
import { boardJobs, boardOf, takeJob, killed, cleared, eliteDown, progress, handIn, reward, trophyWord } from '../js/rules/bounties.js';
import { townPosts, placeOf, townAt, toWorld } from '../js/rules/towns.js';
import { realmBrief, townsBrief, START } from '../js/rules/bands.js';
import { packAt } from '../js/rules/packs.js';
import { classIds, castRow, pointsLeft, classDef } from '../../oathwild/js/rules/classes.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { planSettlement } from '../../../housekit/js/settlement.js';

const { rules, D } = await bootFarWilds({ seed: 3 });
const T = D.T;
const HK_STYLES = JSON.parse(readFileSync(new URL('../../../housekit/data/styles.json', import.meta.url), 'utf8'));
const HK_PRESETS = JSON.parse(readFileSync(new URL('../../../housekit/data/settlements.json', import.meta.url), 'utf8'));
const hero = (cls = 'mage', level = 1) => { const c = createHero(rules, D, { cls, name: 'T' }, makeRng(4)); if (level > 1) gainXp(rules, c, xpToReach(rules, level) - c.xp); return c; };

test('three trainer kinds only, and every class has exactly one', () => {
  const K = trainerKinds(D);
  assert.deepEqual(K.map(k => k.id), ['combat', 'magic', 'faith']);
  for (const cls of classIds(rules)) assert.ok(trainerOf(D, cls), `${cls} has a trainer`);
  const all = K.flatMap(k => k.classes);
  assert.equal(new Set(all).size, all.length, 'no class taught by two trainers');
  assert.equal(all.length, 27);
});

test('switching class keeps the level, keeps each class\'s talents for later, and gives a weaponless class its kit', () => {
  const c = hero('mage', 8);
  const lv = c.level;
  const open = talentRows(rules, c, 'mage').find(r => r.state === 'open' && !r.free);
  assert.ok(open, 'a mage talent to buy');
  assert.ok(buyTalent(rules, c, open.id).ok);
  const r = switchClass(rules, D, c, 'warrior', { rng: makeRng(2) });
  assert.ok(r.ok, r.why);
  assert.equal(c.level, lv, 'level carries over');
  assert.equal(c.classLevels.warrior, lv);
  assert.equal(Object.keys(c.classLevels).length, 1);
  assert.ok(c.gear.weapon, 'a weapon the warrior can hold');
  for (const s of loadoutSpells(c)) assert.ok(castRow(rules, c, s), `warrior knows ${s}`);
  assert.ok(pointsLeft(rules, c, 'warrior') > 0, 'a fresh class has its points');
  assert.deepEqual(knownClasses(c).sort(), ['mage', 'warrior']);
  // back to mage: the bought talent is still there
  assert.ok(switchClass(rules, D, c, 'mage').ok);
  assert.ok(c.nodes[`mage/${open.id}`] > 0, 'mage talent kept');
  assert.equal(switchClass(rules, D, c, 'mage').ok, false, 'already a mage');
  assert.equal(switchClass(rules, D, c, 'cleric', { locked: 'Locked.' }).ok, false, 'a locked class refuses');
});
function loadoutSpells(c) { const L = effectiveLoadout(rules, D, c); return [...new Set(SLOTS.map(s => L[s]))]; }

test('talents: rows for any class, buy spends points, forget gives them back', () => {
  const c = hero('cleric', 6);
  const prev = talentRows(rules, c, 'warrior');
  assert.ok(prev.length && prev.every(r => r.state === 'preview'), 'another class is a preview');
  const rows = talentRows(rules, c, 'cleric');
  assert.ok(rows.some(r => r.state === 'owned') && rows.some(r => r.state === 'open'));
  const p0 = pointsLeft(rules, c, 'cleric');
  const pick = rows.find(r => r.state === 'open' && !r.free);
  assert.ok(buyTalent(rules, c, pick.id).ok);
  assert.equal(pointsLeft(rules, c, 'cleric'), p0 - pick.cost);
  const locked = rows.find(r => r.state === 'locked');
  if (locked) assert.equal(buyTalent(rules, c, locked.id).ok, false);
  assert.ok(forgetTalents(rules, D, c) > 0);
  assert.equal(pointsLeft(rules, c, 'cleric'), p0);
  for (const s of loadoutSpells(c)) assert.ok(castRow(rules, c, s), 'the loadout still works after forgetting');
});

test('loadout: only the class\'s own known spells, only in a town or at a waystone', () => {
  const c = hero('mage', 6);
  const choices = loadoutChoices(rules, D, c);
  assert.ok(choices.length >= 4);
  const own = new Set(classDef(rules, 'mage').nodes.filter(n => n.kind === 'spell').map(n => n.spell));
  for (const s of choices) assert.ok(own.has(s), `${s} is a mage spell`);
  const other = choices.find(s => s !== loadoutOf(D, 'mage').tap);
  assert.ok(loadoutPlaceRefusal(null));
  assert.equal(setLoadoutSlot(rules, D, c, 'tap', other, null).ok, false, 'not in the wilds');
  assert.ok(setLoadoutSlot(rules, D, c, 'tap', other, 'town').ok);
  assert.equal(effectiveLoadout(rules, D, c).tap, other);
  assert.ok(setLoadoutSlot(rules, D, c, 'ult', other, 'waystone').ok);
  assert.equal(setLoadoutSlot(rules, D, c, 'hold', 'cleave', 'town').ok, false, 'a warrior spell is refused');
  assert.equal(setLoadoutSlot(rules, D, c, 'nope', other, 'town').ok, false);
  // the choice is per class: a warrior has its own loadout, and the mage's comes back
  switchClass(rules, D, c, 'warrior');
  assert.equal(effectiveLoadout(rules, D, c).tap, loadoutOf(D, 'warrior').tap);
  switchClass(rules, D, c, 'mage');
  assert.equal(effectiveLoadout(rules, D, c).tap, other);
});

test('achievements: counted from the profile, earned once, kept through a save; the list shows progress', () => {
  const P = createProfile();
  assert.deepEqual(checkAchievements(D, P, { allTowns: 6 }), []);
  bump(P, 'kills');
  const got = checkAchievements(D, P, { allTowns: 6 }, 100);
  assert.deepEqual(got.map(a => a.id), ['first_win']);
  assert.deepEqual(checkAchievements(D, P, { allTowns: 6 }), [], 'earned once');
  reach(P, 'level', 12); reach(P, 'level', 5);
  assert.equal(P.stats.level, 12, 'a best-so-far stat keeps its best');
  reach(P, 'towns', 6);
  const ids = checkAchievements(D, P, { allTowns: 6 }).map(a => a.id);
  assert.ok(ids.includes('level_10') && ids.includes('traveller'));
  const back = cleanProfile(JSON.stringify(P));
  assert.deepEqual(back, P);
  assert.deepEqual(cleanProfile('broken{'), createProfile());
  const rows = achievementRows(D, back, { allTowns: 6 });
  assert.equal(rows.length, D.achievements.list.filter(a => !a.needsNight || D.sky.dayNight !== false).length);   // (C2: night-only ones hidden while it is always day)
  const hunter = rows.find(r => r.id === 'hunter');
  assert.equal(hunter.have, 1); assert.equal(hunter.need, 50); assert.equal(hunter.done, false);
  for (const a of D.achievements.list) assert.ok(D.achievements.groups[a.group], `${a.id} group`);
});

test('unlocks: Dragon Knight is the one locked class, opened by slaying a dragon (or a quest that names it)', () => {
  const P = createProfile();
  const locked = classIds(rules).filter(c => classLock(D, P, c));
  assert.deepEqual(locked, ['dragon_knight']);
  const lock = classLock(D, P, 'dragon_knight');
  assert.match(lockText(lock), /dragon/i);
  assert.ok(lock.hint);
  bump(P, 'dragons');
  checkAchievements(D, P, {});
  assert.equal(classLock(D, P, 'dragon_knight'), null, 'open after the dragon');
  // the quest road (data shape): a quest in `by` opens it too
  const D2 = { ...D, unlocks: { classes: { warrior: { by: [{ quest: 'first_bounty_board' }] } }, quests: D.unlocks.quests } };
  const P2 = createProfile();
  assert.ok(classLock(D2, P2, 'warrior'));
  finishQuest(P2, 'first_bounty_board');
  assert.equal(classLock(D2, P2, 'warrior'), null);
});

// a small fake land: flat, with a lake in one corner
const ground = (x, z) => 10 + 0.002 * x;
const water = (x, z) => (x < 5000 && z < 5000 ? 12 : null);
const start = [6144, 6144];
const towns = [{ id: 'town0', name: 'Hearthstead', x: 6144, z: 6144, R: 119, yaw: 0.4, preset: 'farming-village', gates: [{ x: 6260, z: 6144, ox: 1, oz: 0 }] },
  { id: 'town1', name: 'Fort Brack', x: 8200, z: 6400, R: 100, yaw: 1.1, preset: 'frontier-outpost', gates: [{ x: 8300, z: 6400, ox: 1, oz: 0 }] }];

test('waystones: one per town and two in each outer ring, same world same stones, dry ground; light + travel rules', () => {
  const S = waystonesOf(D, 7, { towns, start, ground, water });
  assert.equal(S.length, towns.length + (D.bands.rings.length - 1) * D.wilds.waystones.perRing);
  assert.deepEqual(waystonesOf(D, 7, { towns, start, ground, water }), S);
  assert.notDeepEqual(waystonesOf(D, 8, { towns, start, ground, water }), S);
  for (const s of S) { const w = water(s.x, s.z); assert.ok(w === null || w < ground(s.x, s.z), `${s.id} dry`); }
  for (const t of towns) assert.ok(S.find(s => s.town === t.id), 'town stone');
  const lit = ['ws-town0'];
  const st = S.find(s => s.town === 'town1');
  assert.equal(lightNear(S, lit, st.x + 30, st.z, 4), null, 'too far to light');
  assert.equal(lightNear(S, lit, st.x + 1, st.z, 4).id, st.id);
  assert.ok(lit.includes(st.id));
  const home = S.find(s => s.id === 'ws-town0');
  assert.equal(travelRefusal(S, lit, [home.x, home.z], st.id, 6), null, 'lit to lit');
  assert.ok(travelRefusal(S, lit, [home.x + 300, home.z], st.id, 6), 'not standing at a stone');
  const wild = S.find(s => !s.town);
  assert.match(travelRefusal(S, lit, [home.x, home.z], wild.id, 6), /not lit/);
  const roost = dragonRoost(D, T, 7, { start, ground, water, towns });
  assert.ok(Math.abs(Math.hypot(roost.x - start[0], roost.z - start[1]) - D.wilds.dragon.distance) < 200);
  assert.ok(roost.level > 10, 'the dragon is a far fight');
});

test('bounties: three jobs a board (camp, collect, elite), same world same jobs, take → do → hand in → next round', () => {
  const name = id => rules.data.monsters.monsters[id]?.name || id;
  const t = towns[1];
  const jobs = boardJobs(D, T, 7, t, 0, { start, monsterName: name });
  assert.deepEqual(jobs.map(j => j.kind), ['camp', 'collect', 'elite']);
  assert.deepEqual(boardJobs(D, T, 7, t, 0, { start, monsterName: name }), jobs);
  assert.notDeepEqual(boardJobs(D, T, 7, t, 1, { start, monsterName: name }).map(j => j.title), jobs.map(j => j.title));
  const [camp, col, elite] = jobs;
  // the camp is a real pack of the world
  const [i, j] = camp.pack.slice(1).split('_').map(Number);
  assert.ok(packAt(D, T, 7, i, j, start), 'the camp pack exists');
  for (const job of jobs) assert.ok(rules.data.monsters.monsters[job.monster || 'vale_wolf'], 'monster ids are Oathwild\'s');
  assert.ok(trophyWord(D, 'thornmere_wolf') === 'pelt' && trophyWord(D, 'goblin_warrior') === 'badge');
  const fw = {}, B = boardOf(fw, t.id);
  assert.equal(handIn(B, jobs, camp.id).ok, false, 'take it first');
  for (const job of jobs) takeJob(B, job, 1000);
  assert.deepEqual(cleared(B, jobs, camp.pack, 500), [], 'cleared before it was taken does not count');
  assert.deepEqual(cleared(B, jobs, camp.pack, 2000), [camp.id]);
  for (let k = 0; k < 60 && !progress(col, B).done; k++) killed(B, jobs, col.monster, makeRng(k));
  assert.ok(progress(col, B).done, 'collected');
  assert.deepEqual(eliteDown(B, jobs, elite.id), [elite.id]);
  const rw = reward(D, elite, lv => xpToReach(rules, lv + 1) - xpToReach(rules, lv));
  assert.ok(rw.gold > 0 && rw.xp > 0 && rw.rarity);
  assert.ok(handIn(B, jobs, camp.id).ok);
  assert.ok(handIn(B, jobs, col.id).ok);
  assert.equal(handIn(B, jobs, col.id).ok, false, 'once');
  const last = handIn(B, jobs, elite.id);
  assert.ok(last.ok && last.nextRound);
  assert.equal(B.round, 1);
  assert.deepEqual(B.taken, {});
});

test('towns: every post on a House Kit anchor of the real plan, in the world, inside the town', () => {
  for (const preset of ['farming-village', 'frontier-outpost', 'market-town']) {
    const t = { id: 'town3', x: 5000, z: 5000, R: 110, yaw: 0.7, preset };
    const plan = planSettlement(preset, HK_STYLES, HK_PRESETS, { seed: 5, quality: 'low', groundAt: () => 0 });
    const posts = townPosts(D, t, plan);
    assert.deepEqual(posts.map(p => p.post), D.towns.posts.map(p => p.id));
    assert.equal(new Set(posts.map(p => `${p.x},${p.z}`)).size, posts.length, `${preset}: no two posts on one spot`);
    for (const p of posts) assert.ok(Math.hypot(p.x - t.x, p.z - t.z) < 120, `${preset} ${p.post} inside the town`);
    assert.ok(posts.filter(p => p.anchor).length >= 4, `${preset}: most posts on anchors`);
    assert.deepEqual(posts.filter(p => p.kind === 'trainer').map(p => p.group), ['combat', 'magic', 'faith']);
  }
  const [x, z] = toWorld({ x: 10, z: 20, yaw: Math.PI / 2 }, 1, 0);
  assert.ok(Math.abs(x - 10) < 1e-9 && Math.abs(z - 19) < 1e-9, 'the frame turns like Realm Kit\'s townToWorld');
  assert.equal(townAt(towns, 6150, 6150)?.id, 'town0');
  assert.equal(placeOf({ towns, stones: [], lit: [] }, 6150, 6150), 'town');
  assert.equal(placeOf({ towns, stones: [{ id: 'a', x: 0, z: 0 }], lit: ['a'] }, 2, 2), 'waystone');
  assert.equal(placeOf({ towns, stones: [{ id: 'a', x: 0, z: 0 }], lit: [] }, 2, 2), null);
});

test('the brief asks for Hearthstead on every seed and for the outer towns by ring', () => {
  const b = realmBrief(D);
  assert.equal(b.start.always, true);
  const tb = townsBrief(D);
  for (const t of D.bands.towns) { const key = t.slot ? `${t.kind}#${t.slot}` : t.kind; assert.equal(tb[key].count, t.count); assert.equal(tb[key].zone, t.ring); assert.ok(D.bands.rings.some(r => r.id === t.ring)); }   // (C5: more slots of a kind as 'kind#slot')
  assert.equal(START.length, 2);
});

test('near the start no pack is bigger than two', () => {
  let seen = 0;
  for (let i = 80; i < 100; i++) for (let j = 80; j < 100; j++) {
    const p = packAt(D, T, 11, i, j, start); if (!p || p.level > T.smallPacksUntil) continue;
    seen++; assert.ok(p.members.length <= 2, `${p.id} level ${p.level}: ${p.members.length}`);
  }
  assert.ok(seen > 5);
});
