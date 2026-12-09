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
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bootDeepmark } from '../js/rules/boot.js';
import { runDeepSim, toughness } from './deep-sim.mjs';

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
