// The level gap in a fight (owner report #184, js/rules/level-gap.js, data/combat.json levelGap): a monster above you
// costs a small, capped share of your damage and adds the same share to its blows — never its whole armour curve.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bootRules } from '../../js/rules/boot.js';
import { buildCharacter } from '../../js/rules/hero-ai.js';
import { createWorld, addPlayer, spawnMonster, hit } from '../../js/rules/combat.js';
import { PLANS } from './plans.mjs';

const rules = await bootRules({ seed: 7 });
const G = rules.data.combat.levelGap;
/** average hero hit on a monster at `lv`, and its average blow on the hero (crits and dodges included, many rolls) */
function exchange(cls, heroLv, id, lv) {
  const ch = buildCharacter(rules, PLANS[cls].slice(0, heroLv), { seed: 5, gearLevel: heroLv, gearRarity: 'magic' });
  const w = createWorld(rules, { seed: 3 }), u = addPlayer(w, ch, { at: [0, 0] }), m = spawnMonster(w, id, lv, [1, 0]);
  let out = 0, n = 0, inn = 0, k = 0;
  for (let i = 0; i < 600; i++) {
    m.hp = m.maxHp; const r = hit(w, u, m, { mult: 1 }, { basic: true }); if (r && !r.dodged) { out += r.amount; n++; }
    u.hp = u.maxHp; u.downed = null; u.safeUntil = 0; const b = hit(w, m, u, { mult: 1 }, { basic: true }); if (b && !b.dodged) { inn += b.amount; k++; }
  }
  return { out: out / n, in: inn / k };
}

test('a level-6 hero still deals at least ~75% of their damage to a level-8 monster (the Wraith Knight of #184)', () => {
  for (const cls of ['warrior', 'mage', 'cleric']) for (const id of ['wraith_knight', 'orc_grunt', 'brown_bear']) {
    const same = exchange(cls, 6, id, 6), up2 = exchange(cls, 6, id, 8);
    assert.ok(up2.out >= same.out * 0.75, `${cls} vs ${id}: lv 8 ${up2.out.toFixed(1)} vs lv 6 ${same.out.toFixed(1)}`);
    assert.ok(up2.in <= same.in * (1 + G.max) * 1.05, `${id}'s blows two levels up: ${up2.in.toFixed(1)} vs ${same.in.toFixed(1)}`);
  }
});

test('the share is capped: five levels up costs no more than the cap, and a monster at or below you is untouched by the rule', () => {
  const same = exchange('warrior', 5, 'orc_grunt', 5), up5 = exchange('warrior', 5, 'orc_grunt', 10);   // from 5: no new-hero softening on either side
  assert.ok(up5.out >= same.out * (1 - G.max) * 0.95, `five up: ${up5.out.toFixed(1)} vs ${same.out.toFixed(1)}`);
  assert.ok(up5.in <= same.in * (1 + G.max) * 1.05, `five up, its blows: ${up5.in.toFixed(1)} vs ${same.in.toFixed(1)}`);
  // below: the old curve (lower armour, weaker blows) — easier than the same level, never harder
  const down = exchange('warrior', 6, 'orc_grunt', 4), six = exchange('warrior', 6, 'orc_grunt', 6);
  assert.ok(down.out > six.out && down.in < six.in);
});

test('the Wraith Knight is a tough normal, not a wall: its armour and blows at level 6 sit with the other brutes', () => {
  const w = createWorld(rules, { seed: 1 });
  const at = id => spawnMonster(w, id, 6, [0, 0]);
  const peers = ['orc_grunt', 'brown_bear', 'road_thug', 'mountain_lion'].map(at);
  const k = at('wraith_knight');
  assert.ok(k.armor <= Math.max(...peers.map(p => p.armor)) * 1.5, `armour ${k.armor}`);
  assert.ok(k.dmg[1] <= Math.max(...peers.map(p => p.dmg[1])) * 1.15, `blows ${k.dmg.join('-')}`);
});
