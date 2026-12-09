// Deepmark round D8 — the Endless Deep's balance bounds (tests/deep-sim.mjs; data/world.json endless, data/bosses.json
// deep_* tune). Depths 1, 11 and 21 (just after the act, halfway up, the hero cap), every class, three packs and three
// guardians each (the same seeds every run, so the numbers repeat), the hero at the depth's recommended level in the gear a
// player has by then:
//   * beatable: at every depth most guardian fights are won (≥ 70 %) and most packs (≥ 70 %); every class beats a guardian
//     somewhere (the fragile mage is the weakest, as against the act's bosses);
//   * not a walkover: somebody falls at every depth or the winners lose health (on average at most 90 % left), and a
//     guardian takes 15 s to 3 minutes on average.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runDeepSim } from './deep-sim.mjs';

test('the depths stay beatable at the expected level and gear, and are not a walkover', async () => {
  const r = await runDeepSim({ fights: 3, depths: [1, 11, 21] });
  for (const depth of [1, 11, 21]) {
    const rows = r.filter(v => v.depth === depth);
    assert.equal(rows.length, 8, `depth ${depth}: every class fought`);
    const of = rows.reduce((s, v) => s + v.of, 0);
    const gw = rows.reduce((s, v) => s + v.guardWon, 0), pw = rows.reduce((s, v) => s + v.packWon, 0);
    assert.ok(gw / of >= 0.7, `depth ${depth}: guardians won ${gw} of ${of}`);
    assert.ok(pw / of >= 0.7, `depth ${depth}: packs won ${pw} of ${of}`);
    const secs = rows.filter(v => v.guardSecs != null).map(v => v.guardSecs), mean = secs.reduce((s, v) => s + v, 0) / secs.length;
    assert.ok(mean >= 15 && mean <= 180, `depth ${depth}: ${Math.round(mean)} s a guardian`);
    const left = rows.filter(v => v.guardHp != null).map(v => v.guardHp), avgLeft = left.reduce((s, v) => s + v, 0) / left.length;
    assert.ok(rows.some(v => v.guardDeaths > 0) || avgLeft <= 90, `depth ${depth}: nobody falls and the winners keep ${Math.round(avgLeft)} %`);
  }
  for (const cls of new Set(r.map(v => v.cls))) assert.ok(r.filter(v => v.cls === cls).some(v => v.guardWon > 0), `a ${cls} beats a guardian somewhere`);
});
