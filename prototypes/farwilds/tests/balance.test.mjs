// Far Wilds — the feel goal pinned (lessons 81: assert the goal, not the numbers): every class wins a fight against
// one monster of its own level at level 1; over all 27 classes and levels 1-50, one monster is nearly always a win and
// three are harder than one. Played in Oathwild's own sim by tools/sim-fights.mjs (the page's three buttons).
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootFarWilds } from '../js/rules/boot.js';
import { table, fight } from '../tools/sim-fights.mjs';
import { classIds } from '../../oathwild/js/rules/classes.js';

const { rules, D } = await bootFarWilds({ seed: 5 });

test('at level 1 every class beats one monster of its ring', () => {
  for (const cls of classIds(rules)) {
    const r = fight(rules, D, cls, 1, 1, { seed: 1 });
    assert.ok(r.won, `${cls} lost a level-1 fight (${r.seconds.toFixed(1)} s)`);
  }
});

test('over every class and levels 1-50: one foe is a near-sure win, three are clearly harder', () => {
  const rows = table(rules, D, { levels: [1, 10, 25, 50], runs: 1 });
  const share = n => rows.reduce((s, r) => s + r[`v${n}`].win, 0) / rows.length;
  const hp = n => rows.reduce((s, r) => s + r[`v${n}`].hpLeft, 0) / rows.length;
  assert.ok(share(1) >= 0.85, `1v1 won ${Math.round(share(1) * 100)}%`);
  assert.ok(share(3) < share(1) || hp(3) < hp(1) - 10, 'three are harder than one');
});

test('F1: the four late casters hold their own past level 10 (Far Wilds spell power + class power)', () => {
  // F0's known issue: Chronomancer, Starcaller, Oracle and Stormcaller lost to one monster of their level at 10-50
  for (const cls of ['chronomancer', 'starcaller', 'oracle', 'stormcaller']) {
    for (const level of [10, 25, 50]) {
      const won = [1, 2, 3].filter(seed => fight(rules, D, cls, level, 1, { seed }).won).length;
      assert.ok(won >= 2, `${cls} level ${level}: won ${won} of 3 against one monster`);
    }
  }
});
