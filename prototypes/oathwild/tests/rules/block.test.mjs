// A shield blocks by itself (owner 2026-11-25, live report #126: "block should be auto chance, more like classic MMOs"): with a
// shield in the off hand, physical blows from the front are blocked at about the sheet's chance and lose the shield's
// share; from behind, without a shield, or with a quiver, never. No block button exists any more.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './setup.mjs';
import { buildCharacter } from './bot.mjs';
import { PLANS } from './plans.mjs';
import { createWorld, addPlayer, spawnMonster, refreshPlayer, hit } from '../../js/rules/combat.js';
import { sheetOf, shieldBlock } from '../../js/rules/sheet.js';
import { describeItem } from '../../js/rules/describe.js';
import { makeRng } from '../../js/rules/farhold.js';
import { BTN } from '../../js/net/protocol.js';
import { ACTIONS } from '../../js/client/input/bindings.js';
import { plainTerms } from '../../js/rules/terms.js';   // card text carries linked words (report #176)

const B = rules.data.combat.block;
const item = (base, seed = 1) => rules.rpg.loot.generate(base, 'normal', 'low', { rng: makeRng(seed), ilvl: 5, level: 5 });

/** n blows from a wolf standing at (dx, dz) from the hero, who faces +z. Returns the hit events. */
function blows(char, { n = 3000, at = [0, 1.5] } = {}) {
  const world = createWorld(rules, { seed: 21 });
  const p = addPlayer(world, char, { at: [0, 0] });
  p.facing = 0;
  const m = spawnMonster(world, 'vale_wolf', 2, at);
  const out = [];
  for (let i = 0; i < n; i++) {
    p.hp = p.maxHp; p.safeUntil = 0;
    world.events = [];
    hit(world, m, p, { mult: 1, applies: [] }, { basic: true });
    for (const e of world.events) if (e.t === 'hit' && e.to === p.id) out.push(e);
  }
  return { out, p };
}

function withOff(off) {
  const ch = buildCharacter(rules, PLANS.warrior.slice(0, 2), { seed: 5 });
  ch.gear = { ...ch.gear };
  if (off) ch.gear.offhand = off; else delete ch.gear.offhand;
  if (ch.gear.weapon?.twoHanded) delete ch.gear.weapon;
  return ch;
}

test('every shield base has block numbers; a quiver and a magic ward do not block', () => {
  for (const [k, row] of Object.entries(B.shields)) {
    assert.ok(row.chance > 0 && row.chance <= B.maxChance, k);
    assert.ok(row.stops > 0 && row.stops <= 1, k);
  }
  assert.ok(shieldBlock(rules, item('kite_shield')));
  assert.equal(shieldBlock(rules, item('quiver')), null);
  assert.equal(shieldBlock(rules, item('warded_focus')), null);
  assert.equal(shieldBlock(rules, null), null);
});

test('with a shield, about the stated share of blows from the front is blocked and loses the stated part', () => {
  const sh = item('kite_shield');
  const ch = withOff(sh);
  const s = sheetOf(rules, ch);
  assert.ok(s.blockChance >= B.shields.kite_shield.chance, `sheet chance ${s.blockChance}`);
  assert.equal(s.blockStops, B.shields.kite_shield.stops);
  const { out } = blows(ch);
  const blocked = out.filter(e => e.blocked > 0), clean = out.filter(e => !e.blocked);
  const rate = blocked.length / out.length * 100;
  assert.ok(Math.abs(rate - s.blockChance) < 2.5, `blocked ${rate.toFixed(1)}% vs stated ${s.blockChance}%`);
  // a blocked blow lands at about (1 - stops) of a clean one
  const avg = a => a.reduce((t, e) => t + e.amount, 0) / a.length;
  const k = avg(blocked) / avg(clean);
  assert.ok(Math.abs(k - (1 - s.blockStops)) < 0.08, `blocked blows land at ${k.toFixed(2)} of a clean one (want ${1 - s.blockStops})`);
  // the event says how much the shield stopped
  for (const e of blocked.slice(0, 50)) assert.ok(e.blocked >= 1);
});

test('no block from behind, without a shield, or with a quiver', () => {
  const behind = blows(withOff(item('tower_shield')), { n: 800, at: [0, -1.5] }).out;
  assert.equal(behind.filter(e => e.blocked > 0).length, 0, 'from behind');
  const none = withOff(null);
  assert.equal(sheetOf(rules, none).blockChance, 0);
  assert.equal(blows(none, { n: 800 }).out.filter(e => e.blocked > 0).length, 0, 'no shield');
  const quiver = withOff(item('quiver'));
  assert.equal(blows(quiver, { n: 800 }).out.filter(e => e.blocked > 0).length, 0, 'a quiver');
});

test('passive block chance adds only while a shield is held', () => {
  const ch = withOff(null);
  const s0 = sheetOf(rules, ch);
  assert.equal(s0.blockChance, 0);
  const s1 = sheetOf(rules, withOff(item('buckler')));
  assert.ok(s1.blockChance >= B.shields.buckler.chance);
});

test('the shield card states its block; the sheet carries it to the world sim', () => {
  const sh = item('shield');
  const ch = withOff(null);
  const card = describeItem(rules, ch, sh);
  const row = card.rows.find(r => plainTerms(r.label) === 'Block chance');
  assert.ok(row && row.value.startsWith(`${B.shields.shield.chance}%`), JSON.stringify(row));
  assert.ok(card.rows.some(r => r.label === 'A block stops' && r.value.includes(`${Math.round(B.shields.shield.stops * 100)}%`)));
  const world = createWorld(rules, { seed: 3 });
  const p = addPlayer(world, withOff(sh));
  refreshPlayer(world, p.id);
  assert.ok(p.sheet.blockChance > 0);
  assert.equal(p.derived.blockChance, 0, 'rpg.strike never rolls a second block');
});

test('no block or run button is left: the bindings and the wire forgot them', () => {
  assert.equal(BTN.block, undefined);
  assert.equal(BTN.sprint, undefined);
  const ids = ACTIONS.map(a => a[1]);
  assert.ok(!ids.includes('block') && !ids.includes('sprint'), ids.join(' '));
});
