// Deepmark rounds D8 + D8b — the Endless Deep's balance bounds (tests/deep-sim.mjs; data/world.json endless, data/bosses.json
// deep_* tune, data/ranks.json levelPower). The same seeds every run, so the numbers repeat.
//   * beatable: depths 1, 11 and 21 (just after the act, halfway up, the hero cap), every class at the depth's recommended
//     level in the gear a player has by then, two fights against EACH of the three guardians and two packs per depth: most
//     guardian fights (≥ 70 %) and packs (≥ 60 %) are won at every depth, and every class beats every guardian at least 2
//     times in its 6 fights (owner's lead, round D8b: "every class ≥2/6 vs each guardian at expected gear");
//   * not a walkover: somebody falls at every depth or the winners lose health (on average at most 90 % left), and a
//     guardian takes 15 s to 3 minutes on average;
//   * steadily harder past the cap (round D8b: depth 30 had been easier than 21): the toughness against the expected hero
//     (seconds to bring a guardian down × the share of the hero's health one blow takes, every class, every guardian) rises
//     at every step from depth 21 to 40.
// Round D13 — past depth 21 the depths are held to bounds too, not only measured:
//   * the ordinary depths past the cap (29 and 39, one fight against each guardian and one pack a class): the hero in the
//     gear of that depth still wins most guardian fights (≥ 70 %) and half the packs, every class at least one guardian;
//   * the crowned depths (act 3's bosses come back, deep.js crownOf): at 25 and 30 the expected hero wins most fights
//     (≥ 60 %, every class at least 1 of 3) but not all (somebody falls), and each of the five crowned guardians is tougher
//     than the ordinary guardians of its own depth;
//   * gated by gear: a level-30 hero still in depth 21's gear loses ground at crowned depth 30 (fewer wins than in the
//     depth's own gear, at most 60 %) and is stopped at 40 (at most 30 %) — going deeper takes the gear the depths drop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bootDeepmark } from '../js/rules/boot.js';
import { runDeepSim, runCrownSim, toughness } from './deep-sim.mjs';
import { crownOf } from '../js/rules/deep.js';

const booted = await bootDeepmark({ seed: 7 });

test('the depths stay beatable at the expected level and gear for every class against every guardian, and are not a walkover', async () => {
  const depths = [1, 11, 21];
  const r = await runDeepSim({ fights: 2, depths, booted });
  for (const depth of depths) {
    const rows = r.filter(v => v.depth === depth);
    assert.equal(rows.length, 8, `depth ${depth}: every class fought`);
    const gOf = rows.reduce((s, v) => s + v.guardOf, 0), pOf = rows.reduce((s, v) => s + v.of, 0);
    const gw = rows.reduce((s, v) => s + v.guardWon, 0), pw = rows.reduce((s, v) => s + v.packWon, 0);
    assert.ok(gw / gOf >= 0.7, `depth ${depth}: guardians won ${gw} of ${gOf}`);
    assert.ok(pw / pOf >= 0.6, `depth ${depth}: packs won ${pw} of ${pOf}`);
    const secs = rows.filter(v => v.guardSecs != null).map(v => v.guardSecs), mean = secs.reduce((s, v) => s + v, 0) / secs.length;
    assert.ok(mean >= 15 && mean <= 180, `depth ${depth}: ${Math.round(mean)} s a guardian`);
    const left = rows.filter(v => v.guardHp != null).map(v => v.guardHp), avgLeft = left.reduce((s, v) => s + v, 0) / left.length;
    assert.ok(rows.some(v => v.guardDeaths > 0) || avgLeft <= 90, `depth ${depth}: nobody falls and the winners keep ${Math.round(avgLeft)} %`);
  }
  for (const cls of new Set(r.map(v => v.cls))) {
    for (const g of Object.keys(r[0].byGuardian)) {
      const won = r.filter(v => v.cls === cls).reduce((s, v) => s + v.byGuardian[g], 0);
      assert.ok(won >= 2, `a ${cls} beats ${g} only ${won} of 6 times`);
    }
  }
});

test('past the cap every depth is harder than the one before for the expected hero (no dip at 30)', () => {
  const { rules, D } = booted;
  let prev = 0;
  for (const depth of [21, 25, 30, 35, 40]) {
    const k = toughness(rules, D, depth, { seeds: [1] });
    assert.ok(k > prev, `depth ${depth}: toughness ${k} after ${prev}`);
    prev = k;
  }
});

test('round D13: the ordinary depths past the cap (29, 39) stay beatable in the gear of that depth, for every class', async () => {
  const depths = [29, 39];
  const r = await runDeepSim({ fights: 1, depths, booted });
  for (const depth of depths) {
    const rows = r.filter(v => v.depth === depth);
    assert.equal(rows.length, 8, `depth ${depth}: every class fought`);
    const gOf = rows.reduce((s, v) => s + v.guardOf, 0), gw = rows.reduce((s, v) => s + v.guardWon, 0), pw = rows.reduce((s, v) => s + v.packWon, 0);
    assert.ok(gw / gOf >= 0.7, `depth ${depth}: guardians won ${gw} of ${gOf}`);
    assert.ok(pw >= 4, `depth ${depth}: packs won ${pw} of 8`);
    for (const v of rows) assert.ok(v.guardWon >= 1, `depth ${depth}: a ${v.cls} beats no guardian (${v.guardWon} of ${v.guardOf})`);
    const secs = rows.filter(v => v.guardSecs != null).map(v => v.guardSecs), mean = secs.reduce((s, v) => s + v, 0) / secs.length;
    assert.ok(mean >= 20 && mean <= 240, `depth ${depth}: ${Math.round(mean)} s a guardian`);
  }
});

test('round D13: the crowned depths — beatable in the depth\'s gear by every class, somebody falls, and each crowned guardian is tougher than its depth\'s ordinary ones', async () => {
  const { rules, D } = booted;
  const depths = [25, 30];
  const r = await runCrownSim({ fights: 3, depths, booted });
  for (const depth of depths) {
    const rows = r.filter(v => v.depth === depth), won = rows.reduce((s, v) => s + v.won, 0), of = rows.reduce((s, v) => s + v.of, 0);
    assert.equal(rows.length, 8, `crowned depth ${depth}: every class fought`);
    assert.ok(won / of >= 0.6, `crowned depth ${depth} (${rows[0].name}): won ${won} of ${of}`);
    assert.ok(won < of && rows.some(v => v.deaths > 0), `crowned depth ${depth}: nobody ever falls to ${rows[0].name}`);
    for (const v of rows) assert.ok(v.won >= 1, `${rows[0].name}: a ${v.cls} won ${v.won} of ${v.of}`);
    const secs = rows.filter(v => v.secs != null).map(v => v.secs), mean = secs.reduce((s, v) => s + v, 0) / secs.length;
    assert.ok(mean >= 25 && mean <= 180, `${rows[0].name}: ${Math.round(mean)} s to bring down`);
  }
  for (const depth of [25, 30, 35, 40, 45]) {
    const c = crownOf(D, depth);
    const crowned = toughness(rules, D, depth, { seeds: [1], guardians: [c.id] }), plain = toughness(rules, D, depth, { seeds: [1] });
    assert.ok(crowned > plain, `depth ${depth}: ${c.name} (${crowned}) is tougher than the depth's ordinary guardians (${plain})`);
  }
  // the same guardian again a whole round deeper is far tougher (depth 50 against 25)
  assert.ok(toughness(rules, D, 50, { seeds: [1], guardians: ['crown_dust'] }) > 3 * toughness(rules, D, 25, { seeds: [1], guardians: ['crown_dust'] }));
});

test('round D13: the deep is gated by gear — a level-30 hero still in depth 21\'s gear slips at crowned depth 30 and is stopped at 40', async () => {
  const { rules, D } = booted;
  const own = await runCrownSim({ fights: 3, depths: [30], booted });
  const old = await runCrownSim({ fights: 3, depths: [30, 40], booted, gearDepth: 21 });
  const sum = (rows, d) => rows.filter(v => v.depth === d).reduce((s, v) => s + v.won, 0);
  const of = 24;
  assert.ok(sum(old, 30) < sum(own, 30), `crowned depth 30: ${sum(old, 30)} of ${of} in depth 21's gear against ${sum(own, 30)} in the depth's own`);
  assert.ok(sum(old, 30) / of <= 0.6, `crowned depth 30 in old gear: ${sum(old, 30)} of ${of}`);
  assert.ok(sum(old, 40) / of <= 0.3, `crowned depth 40 in old gear: ${sum(old, 40)} of ${of}`);
  for (const depth of [30, 40]) {
    const id = crownOf(D, depth).id;
    assert.ok(toughness(rules, D, depth, { seeds: [1], guardians: [id], gearDepth: 21 }) > 1.5 * toughness(rules, D, depth, { seeds: [1], guardians: [id] }), `depth ${depth}: old gear makes it much tougher`);
  }
});
