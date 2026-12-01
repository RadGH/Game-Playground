// #222: a sale asks only for a rare find or a real upgrade (js/game/sell-ask.js), read from the card's own compare rows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sellAsk, rowGain } from '../../js/game/sell-ask.js';

const card = (compare, extra = {}) => ({ ok: true, needs: [], reqs: [], compare, ...extra });

test('a plain rare that is not an upgrade sells without a question', () => {
  assert.equal(sellAsk({ rarity: 'rare' }, card([{ label: 'Weapon damage per second', now: '40', then: '31', better: false, lead: true }])), null);
  assert.equal(sellAsk({ rarity: 'magic' }, card([])), null);
});
test('a weapon at least 5% better in damage per second asks; a 2% one does not', () => {
  assert.ok(sellAsk({ rarity: 'magic' }, card([{ label: 'Weapon damage per second', now: '40', then: '46', better: true, lead: true }])));
  assert.equal(sellAsk({ rarity: 'magic' }, card([{ label: 'Weapon damage per second', now: '100', then: '102', better: true, lead: true }])), null);
});
test('armour: more rows better than worse with one +5% asks; a side-grade does not', () => {
  assert.ok(sellAsk({ rarity: 'magic' }, card([{ label: 'Armour', now: '20', then: '26', better: true }, { label: 'Health', now: '300', then: '305', better: true }, { label: 'Dodge', now: '5', then: '4', better: false }])));
  assert.equal(sellAsk({ rarity: 'magic' }, card([{ label: 'Armour', now: '20', then: '26', better: true }, { label: 'Dodge', now: '5', then: '4', better: false }])), null);
});
test('uniques, set pieces and legendaries always ask', () => {
  for (const it of [{ rarity: 'unique' }, { rarity: 'set', setId: 'x' }, { rarity: 'legendary' }]) assert.ok(sellAsk(it, card([])));
});
test('something you cannot wear never asks (unless it is a rare find)', () => {
  assert.equal(sellAsk({ rarity: 'rare' }, card([{ label: 'Weapon damage per second', now: '40', then: '80', better: true, lead: true }], { reqs: [{ ok: false }] })), null);
});
test('filling an empty slot with something better asks', () => {
  assert.ok(sellAsk({ rarity: 'normal' }, card([{ label: 'Armour', now: '0', then: '3', better: true }]), { emptySlot: true }));
});
test('rowGain reads formatted numbers', () => {
  assert.equal(Math.round(rowGain({ now: '1,000', then: '1,100' }) * 100), 10);
});
