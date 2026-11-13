// Item cards (game standards §5b) and skill text: the same stat is ONE line, the hand is the first line, and every
// placeholder in a skill's text becomes a number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { makeItem, itemArmour } from '../../js/rules/items.js';
import { cardStats, FOLDED } from '../../js/rules/card.js';
import { skillText } from '../../js/rules/skill-text.js';
import { makeRng } from '../../js/sim/rng.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const D = content.items, rng = makeRng(3);
const affixFor = (stat, kind) => [...D.prefixes, ...D.suffixes].find(a => a.stat === stat && a.kinds?.includes(kind));
const withAffix = (base, stat, kind) => { const it = makeItem(D, rng, 30, { base }); const a = affixFor(stat, kind); assert.ok(a, `an affix for ${stat} on ${kind}`); const t = a.tiers[0]; it.affixes = [{ id: a.id, tier: t.tier, v: t.max }]; it.rarity = 'magic'; return { it, v: t.max }; };

test('base armour and an armour affix are one "+N Armour" line with the split beside it', () => {
  const chest = Object.values(D.bases).find(b => b.slot === 'chest' && b.armour);
  const { it, v } = withAffix(chest.id, 'armourFlat', 'chest');
  const c = cardStats(D, it), lines = c.lines.filter(l => l.key === 'armour');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, `+${itemArmour(D, it)} Armour`); assert.equal(itemArmour(D, it), chest.armour + v);
  assert.match(lines[0].split, new RegExp(`${chest.armour} base \\+${v}`));
  assert.equal(c.mods.armourFlat, undefined, 'the affix is not listed a second time');
});

test('weapon damage folds in flat damage and attack speed; nothing a base line absorbed shows again', () => {
  const { it } = withAffix('footman_sword', 'physDamageFlat', 'sword');
  const c = cardStats(D, it);
  assert.equal(c.lines.filter(l => l.key === 'damage').length, 1);
  for (const k of [...FOLDED.damage]) assert.equal(c.mods[k], undefined, k);
  assert.equal(c.hand, 'One-handed');
  assert.equal(cardStats(D, makeItem(D, rng, 20, { base: 'claymore' })).hand, 'Two-handed');
  assert.equal(cardStats(D, makeItem(D, rng, 20, { base: 'willow_wand' })).hand, 'Main hand only');
  assert.equal(cardStats(D, makeItem(D, rng, 20, { base: 'hip_quiver' })).hand, 'Off hand only');
  assert.equal(cardStats(D, makeItem(D, rng, 20, { base: 'buckler' })).hand, 'Off hand only');
  const ring = Object.values(D.bases).find(b => b.slot === 'ring');
  assert.equal(cardStats(D, makeItem(D, rng, 20, { base: ring.id, rarity: 'magic' })).hand, null, 'rings are not held');
});

test('two affixes or an implicit + affix of one stat are summed into one line (attributes, resistances, anything)', () => {
  for (let i = 0; i < 300; i++) {
    const it = makeItem(D, rng, 40, { rarity: 'rare' }); if (!it) continue; it.ided = true;
    const c = cardStats(D, it), keys = [...c.lines.map(l => l.key), ...Object.keys(c.mods)];
    assert.equal(new Set(keys).size, keys.length, 'one line per stat');
  }
});

test('every skill text fills its placeholders with numbers (no "for … of your weapon")', () => {
  for (const s of Object.values(content.skills)) {
    for (const L of [Math.max(1, s.reqLevel || 1), 20]) {
      const t = skillText(s, 1, L, null, content.skills);
      assert.ok(!/[{}…]/.test(t), `${s.id}: ${t}`);
      assert.ok(!/\b(for|soaks|in|takes)\s+(weapon|seconds|of)\b/.test(t), `${s.id} lost a number: ${t}`);
    }
  }
  assert.match(skillText(content.skills.sure_strike, 1, 1), /\d+% of your weapon/);
});
