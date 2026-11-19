// Round 2's rules: loot rolls (rare stays rare early, same seed same part), firmware chips really change the numbers,
// crafted weapons, the workshop (known / locked / secret), the dealer, pilot rank, saved builds and the save upgrade
// from round 1. Assert the rule, not the wording or a tuning number.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mechStats, weaponSpec, partsIndex, partNum } from '../../js/sim/loadout.js';
import { chipsIndex, chipLoad } from '../../js/sim/chips.js';
import { rollItem, openCrate, pickRarity, salvageValue, sellValue, lineText, poolFor } from '../../js/sim/loot.js';
import { makeRng } from '../../js/sim/rng.js';
import { craft, recipeState, learn, salvage, fabOptions } from '../../js/sim/craft.js';
import { rankOf, dealerStock } from '../../js/sim/progress.js';
import { resolveBuild, buildProblems, equip, buildsUsing, starterLocker, copyBuild, activeBuild } from '../../js/sim/inventory.js';
import { upgradeSave, freshSave, applyResult, chooseFirstFrame } from '../../js/save.js';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const PARTS = J('../../mechkit/data/parts.json'), MAKERS = J('../../mechkit/data/makers.json').makers;
const CRAFTED = J('data/crafted.json'), CHIPS_J = J('data/chips.json'), RECIPES = J('data/recipes.json').recipes, MISSIONS = J('data/missions.json').missions;
const P = partsIndex(PARTS, CRAFTED), C = chipsIndex(CHIPS_J), CHIPS = CHIPS_J.chips;
const ctx = { PARTS, MAKERS, P, CHIPS, RECIPES, MISSIONS };

test('loot: the same seed rolls the same part; rare stays rare at tier 1', () => {
  assert.deepEqual({ ...rollItem(P, { tier: 1, seed: 42 }), uid: 0, found: 0 }, { ...rollItem(P, { tier: 1, seed: 42 }), uid: 0, found: 0 });
  const count = t => { const n = {}; for (let i = 0; i < 4000; i++) { const r = pickRarity(makeRng(i * 7 + 1), t); n[r] = (n[r] || 0) + 1; } return n; };
  const t1 = count(1), t5 = count(5);
  assert.ok((t1.rare || 0) / 4000 < 0.13, 'rare about 1 in 10 at tier 1 (round 7: a step rarer)');
  assert.ok((t1.prototype || 0) / 4000 < 0.04); assert.equal(t1.experimental || 0, 0);
  assert.ok((t5.prototype || 0) + (t5.experimental || 0) > (t1.prototype || 0) + 100, 'late tiers drop the best');
  // tier 1 never drops higher Mech Kit tiers, and crafted weapons never drop
  for (let i = 0; i < 300; i++) { const it = rollItem(P, { tier: 1, seed: i + 1 }); assert.equal(P[it.id].tier || 1, 1); assert.ok(!P[it.id].crafted); }
});

test('loot: bonus lines match rarity, never repeat a stat, and change the numbers', () => {
  for (let i = 0; i < 200; i++) {
    const it = rollItem(P, { tier: 5, seed: 1000 + i });
    const want = { common: 0, refined: 1, rare: 2, prototype: 3, experimental: 4 }[it.rarity];
    assert.ok(it.rolls.length <= want && it.rolls.length >= Math.min(want, poolFor(P[it.id]).length), `${it.id} ${it.rarity} ${it.rolls.length}`);
    assert.equal(new Set(it.rolls.map(r => r.stat)).size, it.rolls.length);
    for (const r of it.rolls) assert.ok(lineText(r).length > 3);
  }
  const part = P['glint-laser-rifle'];
  assert.ok(partNum(part, { id: part.id, rarity: 'common', rolls: [{ stat: 'damage', value: 10, pct: true }] }, 'damage') > part.damage);
  assert.equal(weaponSpec(part, { id: part.id, rarity: 'common', rolls: [{ stat: 'crit', value: 0.05 }] }).crit, 0.05, 'a crit line on a part with no crit number');
});

test('loot: rarer parts are worth more scrap and credits', () => {
  const p = P['bulwark-rifle'];
  const a = salvageValue(p, { rarity: 'common' }), b = salvageValue(p, { rarity: 'prototype' });
  assert.ok(b.scrap > a.scrap && b.alloy > a.alloy && b.exotic > 0);
  assert.ok(sellValue(p, { rarity: 'rare' }) > sellValue(p, { rarity: 'common' }));
});

test('crates: always a part, materials, sometimes chips and schematics', () => {
  let chips = 0, schem = 0;
  for (let i = 0; i < 300; i++) { const c = openCrate(P, CHIPS, { tier: 2, seed: i + 1 }); assert.equal(c.items.length, 1); assert.ok(c.mats.scrap > 0); chips += c.chips.length; schem += c.schematic ? 1 : 0; }
  assert.ok(chips > 30 && chips < 200); assert.ok(schem > 10 && schem < 150);
});

test('chips: each chip changes the stat it says, and only within firmware', () => {
  const lock = starterLocker(PARTS, MAKERS, 'calyx');
  const save = { ...freshSave(null), ...lock };
  const base = { ...resolveBuild(save, activeBuild(save), P), chips: [] };   // round 7: the starter comes with its chip fitted
  const st0 = mechStats(base, P, C);
  const with_ = ids => mechStats({ ...base, chips: ids }, P, C);
  assert.ok(with_(['keen-edge']).critChance > st0.critChance);
  assert.ok(with_(['layered-plate']).hp > st0.hp);
  assert.ok(with_(['deep-cell']).energyMax > st0.energyMax);
  assert.ok(with_(['deep-sink']).heatMax > st0.heatMax);
  assert.ok(with_(['quick-lock']).lockTimeMul < st0.lockTimeMul);
  assert.ok(with_(['wide-net']).lockCount > st0.lockCount);
  assert.ok(with_(['kinetic-mesh']).resist.kinetic > (st0.resist.kinetic || 0));
  assert.ok(with_(['magnet-hook']).magnet > st0.magnet);
  const w = P['glint-laser-rifle'];
  assert.ok(weaponSpec(w, null, with_(['overclock'])).rate > weaponSpec(w, null, st0).rate);
  // over capacity: the chips past the CPU's firmware do nothing
  const many = ['keen-edge', 'keen-edge', 'keen-edge', 'keen-edge', 'keen-edge'];
  assert.ok(chipLoad(many, C) > st0.firmware);
  const capped = with_(many).critChance - st0.critChance;
  assert.ok(capped <= Math.floor(st0.firmware / 2) * 0.06 + 1e-9);
  assert.ok(buildProblems({ ...base, chips: many }, P, C).errors.some(e => /firmware/.test(e)));
});

test('two-handed weapons: need the other arm empty unless Twin Grip', () => {
  const save = { ...freshSave(null), ...starterLocker(PARTS, MAKERS) };
  const b = activeBuild(save);
  save.items.push({ uid: 'rail', id: 'needle-railgun', rarity: 'common', rolls: [] });
  equip(save, b, 'w0', 'rail', P, C);
  assert.equal(b.weapons[1], null, 'equipping a two-hander clears the other arm');
  assert.deepEqual(buildProblems(resolveBuild(save, b, P), P, C).errors, []);
  const built = resolveBuild(save, b, P); built.weapons[1] = { id: 'bulwark-rifle', rarity: 'common', rolls: [] };
  assert.ok(buildProblems(built, P, C).errors.length > 0);
  built.chips = ['twin-grip'];
  assert.deepEqual(buildProblems(built, P, C).errors.filter(e => /two-handed/.test(e)), []);
});

test('crafted weapons: use a Mech Kit model, have their own numbers', () => {
  for (const c of CRAFTED.parts) { const p = P[c.id]; assert.ok(p, c.id); assert.ok(PARTS.parts.some(x => x.id === p.model)); assert.ok(p.crafted); }
  assert.equal(weaponSpec(P['twin-glint']).count, 2);
  assert.ok(P['breaching-slug'].damage > P['doorbreaker-shotgun'].damage * 3);
});

test('workshop: known recipes work, locked need rank, secret stay hidden until learned', () => {
  const save = { ...freshSave(null), ...starterLocker(PARTS, MAKERS), credits: 99999, mats: { scrap: 999, alloy: 999, exotic: 99 } };
  const R = id => RECIPES.find(r => r.id === id);
  assert.equal(recipeState(R('fab-weapon'), save, 1).state, 'ready');
  assert.equal(recipeState(R('upgrade-rare'), save, 1).state, 'locked');
  assert.equal(recipeState(R('upgrade-rare'), save, 3).state, 'ready');
  assert.equal(recipeState(R('s-twin-glint'), save, 9).state, 'hidden');
  const opts = fabOptions(R('fab-weapon'), save, P); assert.ok(opts.length > 0 && opts.every(p => p.slot === 'weapon'));
  const n = save.items.length, scrap = save.mats.scrap;
  const out = craft(save, R('fab-weapon'), { partId: opts[0].id }, { P, CHIPS, rank: 1, seed: 5 });
  assert.ok(out.ok); assert.equal(out.item.rarity, 'refined'); assert.equal(save.items.length, n + 1); assert.ok(save.mats.scrap < scrap);
  assert.equal(craft(save, R('s-twin-glint'), {}, { P, CHIPS, rank: 9 }).ok, false);
  const got = learn(save, RECIPES, { schematic: 1 }, 3);
  assert.equal(got.length, 1); assert.equal(recipeState(got[0], save, 1).state, 'ready');
  const c2 = craft(save, got[0], {}, { P, CHIPS, rank: 1, seed: 9 }); assert.ok(c2.ok); assert.ok(P[c2.item.id].crafted);
  // upgrade raises rarity and adds a line; refit keeps rarity
  const it = save.items.find(i => i.rarity === 'refined');
  const up = craft(save, R('upgrade-rare'), { uid: it.uid }, { P, CHIPS, rank: 3, seed: 2 });
  assert.ok(up.ok); assert.equal(it.rarity, 'rare'); assert.equal(it.rolls.length, 2);
  const rf = craft(save, R('refit'), { uid: it.uid, line: 0 }, { P, CHIPS, rank: 3, seed: 77 });
  assert.ok(rf.ok); assert.equal(it.rarity, 'rare');
  // can't afford → refused, nothing spent
  const poor = { ...save, credits: 0, mats: { scrap: 0, alloy: 0, exotic: 0 }, items: save.items.slice() };
  assert.equal(craft(poor, R('fab-weapon'), { partId: opts[0].id }, { P, CHIPS, rank: 1 }).ok, false);
  // S grade teaches the grade recipes
  const g = learn(save, RECIPES, { grade: 'S', mission: 'm01-drop-zone' });
  assert.ok(g.some(r => r.id === 's-breaching-slug')); assert.ok(!g.some(r => r.id === 's-mother-hive'));
});

test('salvage: gives materials, refuses nothing itself; builds report what uses a part', () => {
  const save = { ...freshSave(null), ...starterLocker(PARTS, MAKERS) };
  const used = activeBuild(save).parts.head;
  assert.ok(buildsUsing(save, used).length >= 1);
  save.items.push({ uid: 'x', id: 'bulwark-rifle', rarity: 'rare', rolls: [] });
  assert.equal(buildsUsing(save, 'x').length, 0);
  const got = salvage(save, 'x', P); assert.ok(got.scrap > 0 && got.alloy > 0);
  assert.ok(!save.items.some(i => i.uid === 'x'));
});

test('rank: rises with experience; the dealer stocks more with rank and turns over every two missions', () => {
  assert.equal(rankOf(0).rank, 1); assert.ok(rankOf(50000).rank > rankOf(5000).rank);
  const a = dealerStock(P, { rank: 1, played: 0 }), b = dealerStock(P, { rank: 1, played: 1 }), c = dealerStock(P, { rank: 1, played: 2 });
  assert.deepEqual(a.items.map(i => i.id), b.items.map(i => i.id));
  assert.notDeepEqual(a.items.map(i => i.id), c.items.map(i => i.id));
  assert.ok(a.items.filter(i => !i.featured).every(i => (P[i.id].tier || 1) === 1 && !P[i.id].crafted && i.price > 0));
  // round 7: never a Common on the shelf; one featured Prototype-or-better; firmware chips for sale
  assert.ok(a.items.every(i => i.rarity !== 'common'));
  const f = a.items.filter(i => i.featured); assert.equal(f.length, 1); assert.ok(['prototype', 'experimental'].includes(f[0].rarity)); assert.ok(f[0].mods.length >= 1);
  assert.equal(dealerStock(P, { rank: 1, played: 0, CHIPS }).chips.length, 2);
  const rareShare = r => { let n = 0, t = 0; for (let k = 0; k < 20; k++) for (const i of dealerStock(P, { rank: r, played: k * 2 }).items) { t++; if (i.rarity !== 'refined') n++; } return n / t; };
  assert.ok(rareShare(7) > rareShare(1), 'rarer shelves at a higher rank');
  assert.ok(dealerStock(P, { rank: 8, played: 0 }).items.some(i => (P[i.id].tier || 1) > 1));
});

test('save: a round 1 save upgrades without losing anything', () => {
  const v1 = { v: 1, callsign: 'Mech', credits: 12345, mats: { scrap: 50, alloy: 4, exotic: 0 }, grades: { 'm01-drop-zone': 'A' }, frame: 'celerity', builds: {}, loot: [{ tier: 1, seed: 9 }, { tier: 1, seed: 10 }], played: 3, settings: { shake: 0.5 } };
  const s = upgradeSave(v1, ctx);
  assert.equal(s.v, 3); assert.equal(s.credits, 12345); assert.equal(s.callsign, 'Mech'); assert.deepEqual(s.grades, v1.grades);
  assert.equal(s.mats.scrap, 50); assert.equal(s.played, 3); assert.equal(s.settings.shake, 0.5);
  assert.equal(s.active, 'b-celerity'); assert.equal(s.builds.length, 4);
  assert.equal(s.items.filter(i => i.found).length, 2, 'the two pickups became parts');
  for (const b of s.builds) assert.deepEqual(buildProblems(resolveBuild(s, b, P), P, C).errors, [], b.name);
  assert.equal(upgradeSave(s, ctx).items.length, s.items.length, 'upgrading twice changes nothing');
  assert.equal(upgradeSave(null, ctx).builds.length, 0, 'a new pilot picks a first frame (round 7)');
});

test('results: pickups become parts, crates open, pay + experience, a lost run still earns a little', () => {
  const s = freshSave(ctx);
  const won = { won: true, grade: 'S', pay: 5000, crates: 2, seed: 4, perPlayer: [{ id: 'p1', mats: { scrap: 10, alloy: 1, exotic: 0 }, loot: [{ tier: 1, seed: 3 }], kills: 100 }] };
  const g = applyResult(s, won, 'm01-drop-zone', ctx);
  assert.equal(g.items.length, 3); assert.equal(s.credits, 5000); assert.ok(s.xp >= 5000); assert.equal(s.grades['m01-drop-zone'], 'S');
  assert.ok(s.learned.includes('s-breaching-slug'));
  const lost = { won: false, grade: null, pay: 0, crates: 0, perPlayer: [{ id: 'p1', mats: { scrap: 3, alloy: 0, exotic: 0 }, loot: [], kills: 40 }] };
  const xp0 = s.xp, c0 = s.credits; applyResult(s, lost, 'm02-fuel-line', ctx);
  assert.equal(s.credits, c0); assert.ok(s.xp > xp0); assert.equal(s.grades['m02-fuel-line'], undefined);
});

test('builds: copies share parts; every starter build is legal', () => {
  const s = freshSave(ctx); for (const mk of MAKERS) chooseFirstFrame(s, ctx, mk.id);
  const nb = copyBuild(s, s.builds[0], 'Mine'); assert.equal(s.builds.length, 5); assert.deepEqual(nb.parts, s.builds[0].parts); assert.notEqual(nb.id, s.builds[0].id);
  for (const b of s.builds) assert.deepEqual(buildProblems(resolveBuild(s, b, P), P, C).errors, []);
});
