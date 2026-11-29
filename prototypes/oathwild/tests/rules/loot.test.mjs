// node --test prototypes/oathwild/tests/rules/loot.test.mjs
// Loot tables by monster family (owner reports #172 / #177, 2026-11-28: "enemies don't drop enough gold or loot … create
// loot tables", "It ain't worth killing regular monsters. 2 gold lol"), trophies that stack and sell, the rarity a bag or
// chest glows in, and no gold lost on death (#173). These assert the rules, not the tuning numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import {
  createContainer, openFor, takeAll, rollShare, monsterTable, monsterFamily, bestRarity, shareBest, chestOpenFor, chestPeek,
  makeTrophy, stackInto, RARITY_ORDER,
} from '../../js/rules/loot.js';
import { createWorld, addPlayer, spawnMonster, die, respawnPlayer } from '../../js/rules/combat.js';
import { sellPrice, buyPrice, shopStock } from '../../js/game/gear.js';
import { makeRng } from '../../js/rules/farhold.js';
import * as WS from '../../js/rules/world-state.js';

const LT = rules.data.lootTables;
const MONSTERS = Object.keys(rules.data.monsters.monsters).filter(k => !k.startsWith('_'));
const NORMAL_FAMILIES = ['beast', 'humanoid', 'goblin', 'undead', 'elemental', 'plant'];
/** Average gold, gear pieces and goods value of `n` shares of a table at `level`. */
function sample(table, level, n = 400, opts = {}) {
  const rng = makeRng(1234 + level);
  let gold = 0, gear = 0, withGear = 0, goods = 0;
  for (let i = 0; i < n; i++) {
    const s = rollShare(rules, table, level, rng, opts);
    gold += s.gold;
    const g = s.items.filter(it => it.type !== 'trophy');
    gear += g.length; if (g.length) withGear++;
    for (const it of s.items) if (it.type === 'trophy') goods += it.value * it.count;
  }
  return { gold: gold / n, gear: gear / n, gearChance: withGear / n, goods: goods / n };
}

test('every monster lands on a loot table, and every table it names exists', () => {
  const world = createWorld(rules, { seed: 2 });
  const bad = [];
  for (const id of MONSTERS) {
    const u = spawnMonster(world, id, 3, [0, 0]);
    if (!u) { bad.push(`${id}: cannot be made`); continue; }
    const t = monsterTable(rules, u), f = monsterFamily(rules, u);
    if (!LT.tables[t]) bad.push(`${id}: table ${t}`);
    if (!LT.tables[f]) bad.push(`${id}: family ${f}`);
  }
  for (const [id, fam] of Object.entries(LT.families)) if (!id.startsWith('_') && (!MONSTERS.includes(id) || !LT.tables[fam])) bad.push(`families.${id} -> ${fam}`);
  for (const [id, list] of Object.entries(LT.trophiesOf)) {
    if (!MONSTERS.includes(id)) bad.push(`trophiesOf.${id}: no such monster`);
    for (const [t] of list) if (!LT.trophies[t]) bad.push(`trophiesOf.${id}: trophy ${t}`);
  }
  for (const [id, t] of Object.entries(LT.tables)) for (const [tr] of t.trophies || []) if (!LT.trophies[tr]) bad.push(`tables.${id}: trophy ${tr}`);
  assert.deepEqual(bad, []);
  // families say what the body is: goblins are goblins (not bandits), the dead are the dead, a boss uses the boss table
  const tableOf = (id, rank = 'normal') => monsterTable(rules, { ...spawnMonster(world, id, 3, [0, 0]), rank });
  assert.equal(tableOf('goblin_warrior'), 'goblin');
  assert.equal(tableOf('skeleton_warrior'), 'undead');
  assert.equal(tableOf('water_elemental'), 'elemental');
  assert.equal(tableOf('road_thug'), 'humanoid');
  assert.equal(tableOf('vale_wolf'), 'beast');
  assert.equal(tableOf('wraith_knight', 'boss'), 'boss');
  assert.equal(tableOf('named_dead', 'rare'), 'elite');
});

test('a normal kill is worth it: real gold at level 1, about 1 in 3 drops gear, and gold rises with level', () => {
  for (const fam of NORMAL_FAMILIES) {
    const s1 = sample(fam, 1, 400, { family: fam }), s5 = sample(fam, 5), s9 = sample(fam, 9);
    assert.ok(s1.gold + s1.goods >= 6, `${fam}: a level-1 kill is worth ${s1.gold.toFixed(1)} gold + ${s1.goods.toFixed(1)} in goods`);
    assert.ok(s5.gold > s1.gold * 1.5 && s9.gold > s5.gold * 1.2, `${fam}: gold by level ${s1.gold.toFixed(1)} / ${s5.gold.toFixed(1)} / ${s9.gold.toFixed(1)}`);
    assert.ok(s1.gearChance >= 0.18 && s1.gearChance <= 0.5, `${fam}: gear from ${Math.round(s1.gearChance * 100)}% of kills`);
  }
  // people carry the most coin; a level-1 bandit is round 8-12 gold (it was 2-7)
  const p1 = sample('humanoid', 1);
  assert.ok(p1.gold >= 8 && p1.gold <= 14, `bandit gold at level 1: ${p1.gold}`);
  assert.ok(p1.gearChance >= 0.28, `bandit gear chance ${p1.gearChance}`);
  // across the families a normal kill drops gear about 1 time in 3
  const avg = NORMAL_FAMILIES.reduce((s, f) => s + sample(f, 3).gearChance, 0) / NORMAL_FAMILIES.length;
  assert.ok(avg >= 0.25 && avg <= 0.45, `average gear chance ${avg}`);
});

test('elites and bosses always drop gear; bosses magic or better and more of it', () => {
  const rng = makeRng(77);
  for (let i = 0; i < 200; i++) {
    const e = rollShare(rules, 'elite', 4, rng, { family: 'undead', monster: 'named_dead' });
    assert.ok(e.items.some(it => it.type !== 'trophy'), 'an elite always drops gear');
    const b = rollShare(rules, 'boss', 6, rng, { family: 'undead', monster: 'deep_king' });
    const gear = b.items.filter(it => it.type !== 'trophy');
    assert.ok(gear.length >= 2, 'a boss drops at least two pieces');
    assert.ok(gear.every(it => it.rarity !== 'normal'), 'boss gear is magic or better');
  }
  assert.ok(sample('elite', 4).gold > sample('humanoid', 4).gold * 2, 'an elite is richer than a normal kill');
  assert.ok(sample('boss', 4).gold > sample('elite', 4).gold * 2, 'a boss is richer than an elite');
});

test('a short session of kills buys a piece from the town shop', () => {
  const ch = buildCharacter(rules, PLANS.warrior, { seed: 3 });
  const stock = shopStock(rules, { sells: ['weapon', 'armour'], levels: [2, 4] }, 11);
  const white = stock.filter(it => it.rarity === 'normal').map(it => buyPrice(rules, ch, it));
  const blue = stock.filter(it => it.rarity === 'magic').map(it => buyPrice(rules, ch, it));
  // what a level-3 kill brings in on average: its gold, its goods, and the gear it drops sold back to the shop
  const s = sample('humanoid', 3), w = sample('beast', 3);
  const gearSell = (() => { const rng = makeRng(5); let v = 0, n = 0; for (let i = 0; i < 200; i++) for (const it of rollShare(rules, 'humanoid', 3, rng).items) { v += sellPrice(rules, ch, it); n++; } return n ? v / n : 0; })();
  const perKill = ((s.gold + s.gear * gearSell) + (w.gold + w.goods + w.gear * gearSell)) / 2;
  const kills = price => Math.ceil(price / perKill);
  assert.ok(white.length && Math.max(...white) / perKill <= 12, `the dearest plain shop piece (${Math.max(...white)} gold) takes ${kills(Math.max(...white))} kills at ${perKill.toFixed(1)} a kill`);
  if (blue.length) assert.ok(Math.max(...blue) / perKill <= 30, `a magic shop piece (${Math.max(...blue)} gold) takes ${kills(Math.max(...blue))} kills`);
});

test('beasts leave goods: they stack in the bag, sell at their value, and never glow', () => {
  const s = sample('beast', 2, 200, { family: 'beast', monster: 'vale_wolf' });
  assert.ok(s.goods > 0, 'a wolf leaves pelts or fangs');
  const pelt = makeTrophy(rules, 'wolf_pelt', 2);
  const bag = [];
  stackInto(bag, pelt);
  stackInto(bag, makeTrophy(rules, 'wolf_pelt', 1));
  stackInto(bag, makeTrophy(rules, 'fang', 1));
  assert.equal(bag.length, 2, 'the same goods share one stack');
  assert.equal(bag.find(it => it.trophy === 'wolf_pelt').count, 3);
  assert.equal(new Set(bag.map(it => it.id)).size, 2, 'every stack has its own id');
  const ch = buildCharacter(rules, PLANS.warrior, { seed: 4 });
  const stack = bag.find(it => it.trophy === 'wolf_pelt');
  const one = sellPrice(rules, ch, { ...stack, count: 1 });
  assert.ok(sellPrice(rules, ch, stack) >= one * 3 - 1, 'the whole stack sells at once');
  assert.ok(one >= LT.trophies.wolf_pelt.value * 0.7, 'goods sell near their value (not the 40% gear gets)');
  assert.equal(bestRarity(bag), null, 'goods alone do not glow');
});

test('the glow colour is the best rarity inside, the same one the window then shows', () => {
  const mk = (rarity, extra = {}) => ({ id: rarity, type: 'armor', rarity, ...extra });
  assert.equal(bestRarity([]), null);
  assert.equal(bestRarity([mk('normal')]), 'normal');
  assert.equal(bestRarity([mk('normal'), mk('rare'), mk('magic')]), 'rare');
  assert.equal(bestRarity([mk('rare'), mk('legendary', { isUnique: true })]), 'unique');
  assert.equal(bestRarity([{ type: 'quest', quest: true, rarity: 'quest' }]), null);
  assert.deepEqual(RARITY_ORDER.slice(0, 3), ['normal', 'magic', 'rare']);
  // a corpse: the glow is this player's own share
  for (let seed = 1; seed < 40; seed++) {
    const c = createContainer({ id: `k${seed}`, level: 4, table: 'elite', family: 'beast', monster: 'brown_bear', eligible: ['a', 'b'], seed });
    const glow = shareBest(rules, c, 'a');
    assert.equal(glow, bestRarity(openFor(rules, c, 'a').items));
    assert.ok(glow, 'an elite always holds gear, so it always glows');
    assert.equal(shareBest(rules, c, 'stranger'), null, 'not yours: no glow');
  }
  // a chest: the peek is what the next open shows, and an emptied chest stops glowing until it refills
  const ws = WS.createWorldState({ id: 'w' });
  const ch = buildCharacter(rules, PLANS.rogue, { seed: 1 });
  const peek = chestPeek(rules, ws, 'riverbank_cache', 'a', 0);
  const open = chestOpenFor(rules, ws, 'riverbank_cache', 'a', 0, { char: ch });
  assert.ok(peek.ready && open.ok);
  assert.equal(peek.best, bestRarity(open.view.items));
  takeAll(rules, open.container, 'a', ch);
  assert.equal(chestPeek(rules, ws, 'riverbank_cache', 'a', 60).ready, false, 'emptied: nothing to glow');
  assert.equal(chestPeek(rules, ws, 'riverbank_cache', 'a', 20 * 60 + 1).ready, true, 'refilled');
});

test('a kill leaves a corpse rolled on its family table, with its trophies', () => {
  const world = createWorld(rules, { seed: 9 });
  const ch = buildCharacter(rules, PLANS.warrior, { seed: 9 });
  const p = addPlayer(world, ch, { at: [0, 0] });
  let goods = 0;
  for (let i = 0; i < 30; i++) {
    const m = spawnMonster(world, 'vale_wolf', 2, [1, 0]);
    m.tappers.add(p.id);
    die(world, m, p);
    const c = [...world.containers.values()].pop();
    assert.equal(c.table, 'beast');
    assert.equal(c.monster, 'vale_wolf');
    goods += openFor(rules, c, p.id).items.filter(it => it.type === 'trophy').length;
  }
  assert.ok(goods >= 15, `wolves left goods in ${goods} of 30 bodies`);
});

test('no gold is lost on death (owner report #173); the gear still wears', () => {
  const world = createWorld(rules, { seed: 4 });
  const ch = buildCharacter(rules, PLANS.warrior, { seed: 4 });
  ch.gold = 5000;
  const p = addPlayer(world, ch, { at: [0, 0], shrine: [10, 10] });
  p.hp = 0; p.alive = false; p.downed = { until: world.t + 30 };
  const r = respawnPlayer(world, p.id);
  assert.equal(r.gold, 0);
  assert.equal(ch.gold, 5000);
  assert.ok(r.wear.length > 0 && r.wear.some(w => w.to < w.from), 'worn gear takes wear');
  const D = rules.data.combat.death;
  assert.ok(!('goldShare' in D) && !('goldCapPerLevel' in D), 'no gold cost left in the death numbers');
});

test('worn "of Fortune" gear brings more gold from kills (it was printed on the card but did nothing)', () => {
  const plain = buildCharacter(rules, PLANS.warrior, { seed: 6 });
  const lucky = structuredClone(plain);
  const ring = { id: 'r1', type: 'accessory', slot: 'ring', rarity: 'magic', name: 'Ring of Fortune', affixes: [{ stat: 'goldFind', value: 50 }] };
  lucky.gear.ring = ring;
  let a = 0, b = 0;
  for (let seed = 1; seed < 60; seed++) {
    const mk = () => createContainer({ id: `g${seed}`, level: 3, table: 'humanoid', family: 'humanoid', eligible: ['p'], seed });
    a += openFor(rules, mk(), 'p', { char: plain }).gold;
    b += openFor(rules, mk(), 'p', { char: lucky }).gold;
  }
  assert.ok(b > a * 1.35, `${a} gold plain, ${b} with +50% gold found`);
});

test('worn "magic find" gear brings better items (it was printed on the card but did nothing)', () => {
  const plain = buildCharacter(rules, PLANS.warrior, { seed: 6 });
  const lucky = structuredClone(plain);
  lucky.gear.ring = { id: 'r2', type: 'accessory', slot: 'ring', rarity: 'magic', name: 'Ring of Finding', affixes: [{ stat: 'magicFind', value: 200 }] };
  const good = items => items.filter(it => ['magic', 'rare', 'legendary'].includes(it.rarity)).length;
  let a = 0, b = 0;
  for (let seed = 1; seed < 200; seed++) {
    const mk = () => createContainer({ id: `m${seed}`, level: 5, table: 'humanoid', family: 'humanoid', eligible: ['p'], seed });
    a += good(openFor(rules, mk(), 'p', { char: plain }).items);
    b += good(openFor(rules, mk(), 'p', { char: lucky }).items);
  }
  assert.ok(b > a, `${a} magic-or-better plain, ${b} with +200% magic find`);
});

test('worn "more experience" gear raises kill experience', () => {
  const run = xpFind => {
    const world = createWorld(rules, { seed: 4 });
    const ch = buildCharacter(rules, PLANS.warrior.slice(0, 3), { seed: 6 });   // under the level cap, so xp can rise
    if (xpFind) ch.gear.ring = { id: 'r3', type: 'accessory', slot: 'ring', rarity: 'magic', name: 'Ring of Learning', affixes: [{ stat: 'xpFind', value: 50 }] };
    const p = addPlayer(world, ch, { at: [0, 0] });
    const m = spawnMonster(world, 'vale_wolf', ch.level, [1, 0]);   // its own level: a grey monster gives nothing
    m.tappers.add(p.id);
    const before = p.char.xp || 0;
    die(world, m, p);
    return (p.char.xp || 0) - before;
  };
  const a = run(0), b = run(50);
  assert.ok(a > 0 && b > a, `${a} xp plain, ${b} with +50% experience`);
});
