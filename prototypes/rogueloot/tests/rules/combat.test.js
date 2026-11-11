import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveHit, hitChance, armourReduction, monsterBaseline, addThreat, taunt, pickTarget } from '../../js/rules/combat.js';
import { makeRng } from '../../js/sim/rng.js';

test('hit chance falls with the level gap, with floors', () => {
  assert.equal(hitChance(10, 10), 95); assert.equal(hitChance(10, 13), 86); assert.equal(hitChance(1, 40), 50); assert.equal(hitChance(20, 10), 99);
});
test('armour reduces less against stronger attackers and is capped', () => {
  assert.ok(armourReduction(200, 5) > armourReduction(200, 20)); assert.equal(armourReduction(1e9, 1), 0.75);
});
test('over many blows the results land near their chances', () => {
  const rng = makeRng(42), a = { level: 10, crit: 20 }, d = { level: 10, dodge: 10, armour: 0, block: { chance: 25, amount: 3 } };
  const n = 20000, c = {};
  for (let i = 0; i < n; i++) { const r = resolveHit(a, d, { amount: 10 }, rng); c[r.result] = (c[r.result] || 0) + 1; }
  const pct = k => (c[k] || 0) / n * 100;
  assert.ok(Math.abs(pct('miss') - 5) < 1, 'miss'); assert.ok(Math.abs(pct('dodge') - 9.5) < 1.2, 'dodge');
  assert.ok(pct('block') > 18 && pct('block') < 24, 'block'); assert.ok(pct('crit') > 10 && pct('crit') < 13, 'crit');
});
test('resists are capped at 75 and difficulty penalties cut them', () => {
  const rng = () => 0.5, a = { level: 10, crit: 0 };
  const r = resolveHit(a, { level: 10, resists: { fire: 200 } }, { amount: 100, type: 'fire', spell: true, noCrit: true }, rng);
  assert.equal(r.amount, 25);
  const p = resolveHit(a, { level: 10, resists: { fire: 200 }, resistPenalty: 160 }, { amount: 100, type: 'fire', spell: true, noCrit: true }, rng);
  assert.equal(p.amount, 60);
});
test('monster baseline grows every level', () => { for (let L = 1; L < 60; L++) { const a = monsterBaseline(L), b = monsterBaseline(L + 1); assert.ok(b.hp > a.hp && b.dmg > a.dmg); } });
test('threat: taunt takes the top, targets do not ping-pong', () => {
  const t = new Map(); addThreat(t, 'mage', 100); addThreat(t, 'tank', 95);
  assert.equal(pickTarget(t, 'tank', () => true), 'tank', 'within 10%: stay');
  addThreat(t, 'mage', 20); assert.equal(pickTarget(t, 'tank', () => true), 'mage');
  taunt(t, 'tank'); assert.equal(pickTarget(t, 'mage', () => true), 'tank');
  assert.equal(pickTarget(t, 'tank', id => id !== 'tank'), 'mage', 'dead targets are skipped');
});
