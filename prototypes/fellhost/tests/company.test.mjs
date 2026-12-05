// The company: hiring, the troop tree, wages, healing, and a battle's result written into the roster.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, rngOf } from './helpers.mjs';
import { newCompany, recruit, recruitsLeft, upgradeQuote, upgrade, payDay, dailyWages, healDay, applyBattle, pickField, pickBand, companySize, fieldable, heroLevelFor, heroStats, sellSpoil, spoilPrice } from '../js/sim/company.js';

test('the troop tree: militia train into spearmen, bowmen and riders, each into its top troop', async () => {
  const { troops } = await setup();
  assert.deepEqual(troops.militia.upgrades.sort(), ['bowman', 'rider', 'spearman']);
  assert.deepEqual(troops.spearman.upgrades, ['pikeman']);
  assert.deepEqual(troops.bowman.upgrades, ['longbowman']);
  assert.deepEqual(troops.rider.upgrades, ['lancer']);
  for (const id of ['pikeman', 'longbowman', 'lancer']) assert.deepEqual(troops[id].upgrades, []);
  for (const [id, t] of Object.entries(troops)) {
    if (t.side !== 'player') continue;
    for (const u of t.upgrades) { assert.ok(troops[u].tier === t.tier + 1, `${id} → ${u} is one tier up`); assert.ok(troops[u].cost > t.cost, 'better troops cost more'); }
  }
});

test('hiring: costs silver, a town only has so many recruits a day, they come back the next day', async () => {
  const { T, troops, W } = await setup();
  const c = newCompany({ T }), st = { day: 1 }, town = { id: 'x', kind: 'village' };
  const before = c.silver, n0 = companySize(c);
  const r = recruit(c, st, town, 10, troops, T);
  assert.ok(r.ok); assert.equal(c.silver, before - 10 * troops.militia.cost); assert.equal(companySize(c), n0 + 10);
  assert.equal(recruitsLeft(st, town, T), T.recruitsVillage - 10);
  recruit(c, st, town, 999, troops, T);
  assert.equal(recruitsLeft(st, town, T), 0);
  assert.equal(recruit(c, st, town, 1, troops, T).ok, false);
  st.day = 2; assert.equal(recruitsLeft(st, town, T), T.recruitsVillage);
  c.silver = 5; const poor = recruit(c, st, town, 3, troops, T); assert.equal(poor.ok, false); assert.match(poor.why, /silver/);
  void W;
});

test('training: the quote shows what it costs without changing anything; experience and silver are spent', async () => {
  const { T, troops } = await setup();
  const c = newCompany({ T });
  let q = upgradeQuote(c, 'militia', 'spearman', 5, troops, T);
  assert.equal(q.ok, false); assert.match(q.why, /experience/);
  c.roster.militia.xp = troops.militia.xp * 5 + 7;
  const snap = JSON.stringify(c);
  q = upgradeQuote(c, 'militia', 'spearman', 10, troops, T);
  assert.equal(JSON.stringify(c), snap, 'looking changes nothing');
  assert.equal(q.n, 5); assert.equal(q.max, 5);
  assert.equal(q.silverEach, Math.round((troops.spearman.cost - troops.militia.cost) * T.upgradeSilverShare));
  const silver = c.silver;
  const r = upgrade(c, 'militia', 'spearman', 10, troops, T);
  assert.equal(r.n, 5);
  assert.equal(c.roster.spearman.n, 5); assert.equal(c.roster.militia.n, T.startMilitia - 5); assert.equal(c.roster.militia.xp, 7);
  assert.equal(c.silver, silver - 5 * q.silverEach);
  assert.equal(upgradeQuote(c, 'militia', 'lancer', 1, troops, T).ok, false, 'no skipping the tree');
  c.roster.militia.wounded = c.roster.militia.n; c.roster.militia.xp = 9999;
  assert.match(upgradeQuote(c, 'militia', 'bowman', 1, troops, T).why, /wounded/);
});

test('days: wages are paid, unpaid troops leave, the wounded heal', async () => {
  const { T, troops } = await setup();
  const c = newCompany({ T });
  const w = dailyWages(c, troops); assert.equal(w, T.startMilitia * troops.militia.pay);
  const s0 = c.silver; payDay(c, troops, T); assert.equal(c.silver, s0 - w);
  c.silver = 0; const r = payDay(c, troops, T);
  assert.ok(r.left > 0 && companySize(c) === T.startMilitia - r.left, 'some unpaid troops left');
  c.roster.militia.wounded = 10;
  healDay(c, T); assert.ok(c.roster.militia.wounded < 10 && c.roster.militia.wounded >= 0);
  for (let d = 0; d < 30; d++) healDay(c, T);
  assert.equal(c.roster.militia.wounded, 0, 'everyone heals in time');
});

test('a won battle: the fallen are wounded or killed, survivors gain experience, silver and spoils come in', async () => {
  const { T, troops } = await setup();
  const c = newCompany({ T }); c.roster.bowman = { n: 10, wounded: 0, xp: 0 };
  const silver = c.silver;
  const out = applyBattle(c, { won: true, field: { militia: 30, bowman: 10 }, fallen: { militia: 10 }, foesBeaten: 40, loot: [{ id: 'a', name: 'Steel Chain Legs', rarity: 'normal', level: 3 }] }, troops, T, rngOf(4));
  const k = out.killed.militia || 0, w = out.wounded.militia || 0;
  assert.equal(k + w, 10);
  assert.equal(c.roster.militia.n, 30 - k); assert.equal(c.roster.militia.wounded, w);
  assert.ok(out.xp.militia > 0 && out.xp.bowman > 0, 'the survivors learned');
  assert.ok(out.silver > 0 && c.silver === silver + out.silver);
  assert.equal(c.spoils.length, 1); assert.ok(out.heroXp > 0);
  assert.equal(c.stats.won, 1); assert.equal(c.stats.foes, 40);
  const p = spoilPrice(c.spoils[0]); assert.equal(sellSpoil(c, 'a'), p); assert.equal(c.spoils.length, 0);
});

test('a lost battle: captured, not over — a share of troops and silver is taken, the company goes on', async () => {
  const { T, troops } = await setup();
  const c = newCompany({ T });
  const out = applyBattle(c, { won: false, field: { militia: 30 }, fallen: { militia: 20 }, foesBeaten: 6, loot: [] }, troops, T, rngOf(9));
  assert.ok(out.captured && out.captured.silver > 0);
  assert.ok(companySize(c) > 0, 'some of the company is left');
  assert.equal(c.stats.lost, 1); assert.equal(out.silver, 0); assert.equal(out.items.length, 0);
});

test('the battle cap: a big company fields the same share of each troop type; a band is cut the same way', async () => {
  const { T } = await setup();
  const c = newCompany({ T }); c.roster = { militia: { n: 300, wounded: 50, xp: 0 }, bowman: { n: 200, wounded: 0, xp: 0 }, rider: { n: 100, wounded: 0, xp: 0 } };
  const f = pickField(c, 300); const tot = Object.values(f).reduce((a, b) => a + b, 0);
  assert.equal(tot, 300); assert.ok(f.militia > f.rider && f.bowman > f.rider);
  assert.deepEqual(pickField(c, 9999), fieldable(c));
  const b = pickBand({ reaver: 400, reaver_bow: 200 }, 300); assert.ok(b.reaver + b.reaver_bow <= 300 && b.reaver > b.reaver_bow);
});

test('the hero levels up and grows', async () => {
  const { T } = await setup();
  assert.equal(heroLevelFor(0, T), 1); assert.equal(heroLevelFor(T.heroXpPerLevel, T), 2);
  const c = newCompany({ T }); const a = heroStats(c, T); c.hero.xp = 5000; const b = heroStats(c, T);
  assert.ok(b.level > a.level && b.hp > a.hp && b.power > a.power);
});
