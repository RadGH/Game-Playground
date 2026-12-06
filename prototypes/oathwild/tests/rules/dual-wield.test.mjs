// node --test prototypes/oathwild/tests/rules/dual-wield.test.mjs
// Report #270 (owner 2026-12-05: "Dual wield rogue attacks way so fast lol"): two blades struck twice on every
// main-hand swing — two daggers made 3.9 swings and 7.8 hits a second. Now the hands take turns (js/rules/combat.js
// dualSwing, combat.json dualWield): each hand on its own clock, the off hand half a swing behind, the off hand at
// Farhold's 60 % share, and each blow one 'swing' event naming its hand (the browser plays that hand's clip).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measure, weaponOf, rules } from '../../tools/dual-probe.mjs';
import { handClip, DUAL_HAND } from '../../js/game/hero-clips.js';
import { OFFHAND_DAMAGE } from '../../js/rules/farhold.js';

const rep = (c, n) => Array(n).fill(c);
const L = 10;
const rogue = gear => measure(rep('rogue', L), gear);
const warrior = gear => measure(rep('warrior', L), gear);

test('two daggers: about two blows a second, hands taking turns, one hit per blow', () => {
  const r = rogue({ weapon: weaponOf('dagger', L), offhand: weaponOf('dagger', L) });
  assert.ok(r.swingsPerSec <= 2.2 && r.swingsPerSec >= 1.6, `swings a second ${r.swingsPerSec}`);
  assert.ok(Math.abs(r.hitsPerSec - r.swingsPerSec) < 0.1, `one hit per blow (${r.hitsPerSec} hits vs ${r.swingsPerSec} swings)`);
  assert.ok(Math.abs(r.hands.main - r.hands.off) <= 1, `hands take turns ${JSON.stringify(r.hands)}`);
  // strictly alternating, the off hand half a hand-clock after the main hand
  const seq = r.swings.map(s => s.hand);
  for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1], `blow ${i} alternates`);
  const gaps = r.swings.slice(1).map((s, i) => s.t - r.swings[i].t);
  const mainEvery = r.swings.filter(s => s.hand === 'main').slice(1).map((s, i, a) => s.t - (i ? a[i - 1].t : r.swings.find(x => x.hand === 'main').t));
  assert.ok(Math.min(...gaps) >= 0.45, `no blow sooner than 0.45 s after the last (min ${Math.min(...gaps)})`);
  assert.ok(mainEvery.every(g => g >= 0.95), `each hand swings at most once a second at this speed (${mainEvery.slice(0, 4)})`);
});

test('two swords swing no faster than one sword does, and each hand keeps its weapon damage a second', () => {
  const one = warrior({ weapon: weaponOf('sword', L) });
  const two = warrior({ weapon: weaponOf('sword', L), offhand: weaponOf('sword', L) });
  assert.ok(two.swingsPerSec <= one.swingsPerSec + 0.05, `two ${two.swingsPerSec} vs one ${one.swingsPerSec} swings a second`);
  const want = one.dps * (1 + OFFHAND_DAMAGE);
  assert.ok(Math.abs(two.dps / want - 1) < 0.1, `two swords ${two.dps.toFixed(0)} ≈ one sword ${one.dps.toFixed(0)} × ${1 + OFFHAND_DAMAGE}`);
});

test('damage a second: two blades stay level with a two-hander (no free extra hits)', () => {
  const pairs = [
    [warrior({ weapon: weaponOf('sword', L), offhand: weaponOf('sword', L) }), warrior({ weapon: weaponOf('sword2h', L) }), 'sword+sword vs two-handed sword'],
    [warrior({ weapon: weaponOf('battleaxe', L), offhand: weaponOf('battleaxe', L) }), warrior({ weapon: weaponOf('axe2h', L) }), 'axe+axe vs two-handed axe'],
  ];
  for (const [dual, two, name] of pairs) {
    const k = dual.dps / two.dps;
    assert.ok(k >= 0.75 && k <= 1.1, `${name}: ${dual.dps.toFixed(0)} / ${two.dps.toFixed(0)} = ${k.toFixed(2)}`);
  }
  // two daggers: their weapon's damage a second x 1.6, never the old double strike
  const one = rogue({ weapon: weaponOf('dagger', L) }), two = rogue({ weapon: weaponOf('dagger', L), offhand: weaponOf('dagger', L) });
  assert.ok(two.dps / one.dps <= (1 + OFFHAND_DAMAGE) * 1.1, `daggers ${two.dps.toFixed(0)} vs one ${one.dps.toFixed(0)}`);
});

test('attack speed still speeds both hands', () => {
  const g = { weapon: weaponOf('dagger', L), offhand: weaponOf('dagger', L) };
  const base = rogue(g), fast = measure(rep('rogue', L), g, { haste: 50 });
  assert.ok(fast.swingsPerSec > base.swingsPerSec * 1.3, `+50 % attack speed: ${fast.swingsPerSec} vs ${base.swingsPerSec}`);
});

test('each blow plays its own hand\'s clip (main = right-hand blow, off = left-hand blow)', () => {
  for (const chain of Object.keys(DUAL_HAND)) {
    const st = { n: 0 };
    assert.equal(handClip(chain, 'main', st), DUAL_HAND[chain][0]);
    assert.equal(handClip(chain, 'off', st), DUAL_HAND[chain][1]);
    assert.equal(handClip(chain, null, st), DUAL_HAND[chain][0], 'a key press with no hand named carries on the turn');
    assert.equal(handClip(chain, null, st), DUAL_HAND[chain][1]);
  }
  assert.ok(rules.data.combat.dualWield.handPace >= 1.5, 'dualWield data read');
});
