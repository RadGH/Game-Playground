import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, act, snapshot } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { newCharacter, STARTER_KIT } from '../../js/rules/character.js';
import { makeItem } from '../../js/rules/items.js';
import { makeRng } from '../../js/sim/rng.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const D = content.items, rng = makeRng(3);
const town = () => ({ id: 'town', name: 'Town', level: 1, bounds: { x0: -30, z0: -30, x1: 30, z1: 30 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [], chests: [],
  markers: ['vendor', 'potions', 'gambler', 'stash'].map((id, i) => ({ kind: 'npc', id, x: i * 12, z: 0 })) });
const hero = (gold = 1000) => ({ ...newCharacter({ kit: Object.fromEntries(Object.entries(STARTER_KIT).map(([s, b]) => [s, makeItem(D, rng, 1, { base: b })])) }), gold });
const ev = (w, k) => snapshot(w).events.filter(e => e.k === k);

test('the vendor shows stock only when you stand near; buying costs gold and fills the bag', () => {
  const w = createWorld({ seed: 1, content, area: town() }); const p = addPlayer(w, 'p', hero()); p.x = 30;
  assert.match(act(w, 'p', { do: 'shop', npc: 'vendor' }).err, /Walk up/);
  p.x = 1; assert.ok(act(w, 'p', { do: 'shop', npc: 'vendor' }).ok);
  const shop = ev(w, 'shop')[0]; assert.equal(shop.items.length, 10);
  const it = shop.items[0], g0 = p.char.gold;
  assert.ok(act(w, 'p', { do: 'buy', uid: it.uid }).ok); assert.equal(p.char.gold, g0 - it.price); assert.equal(p.char.bag.length, 1);
  assert.equal(act(w, 'p', { do: 'buy', uid: it.uid }).err, 'Sold out.');
});
test('selling pays; repairs cost gold and mend everything', () => {
  const w = createWorld({ seed: 2, content, area: town() }); const ch = hero(0); ch.bag = [{ ...makeItem(D, rng, 8, { rarity: 'rare', base: 'footman_sword' }), pos: { x: 0, y: 0 } }];
  ch.equip.weapon.dur = [5, ch.equip.weapon.dur[1]];
  const p = addPlayer(w, 'p', ch); p.x = 1;
  assert.match(act(w, 'p', { do: 'repair' }).err, /costs/);
  assert.ok(act(w, 'p', { do: 'sell', uid: ch.bag[0].uid }).ok); assert.ok(p.char.gold > 0);
  assert.ok(act(w, 'p', { do: 'repair' }).ok); assert.equal(p.char.equip.weapon.dur[0], p.char.equip.weapon.dur[1]);
});
test('potions and the gambler', () => {
  const w = createWorld({ seed: 3, content, area: town() }); const p = addPlayer(w, 'p', hero(5000)); p.x = 12;
  assert.ok(act(w, 'p', { do: 'buyPotion', kind: 'health', size: 'minor' }).ok);
  p.x = 24; assert.ok(act(w, 'p', { do: 'gamble', kind: 'jewellery' }).ok);
  const got = p.char.bag.find(i => i.base !== 'potion'); assert.ok(got && got.ided === false);
});
test('the stash: items leave the bag to the device and come back only if they pass the checks', () => {
  const w = createWorld({ seed: 4, content, area: town() }); const ch = hero(); const it = { ...makeItem(D, rng, 5, { rarity: 'magic' }), pos: { x: 0, y: 0 } }; ch.bag = [it];
  const p = addPlayer(w, 'p', ch); p.x = 36;
  assert.ok(act(w, 'p', { do: 'stash', uid: it.uid }).ok); const st = ev(w, 'stashed')[0]; assert.equal(st.item.uid, it.uid); assert.equal(p.char.bag.length, 0);
  assert.ok(act(w, 'p', { do: 'unstash', item: st.item }).ok); assert.equal(p.char.bag.length, 1);
  assert.match(act(w, 'p', { do: 'unstash', item: st.item }).err, /already/);
  assert.match(act(w, 'p', { do: 'unstash', item: { ...st.item, uid: 'x', ilvl: 99 } }).err, /cannot come in/);
});

test('an item with no item level still sells for real gold, and never wipes the purse (live reports #1, #5)', () => {
  const w = createWorld({ seed: 4, content, area: town() });
  const it = makeItem(D, rng, 5, { base: STARTER_KIT.main || Object.values(STARTER_KIT)[0] }); delete it.ilvl;
  const ch = { ...hero(500), bag: [{ ...it, pos: [0, 0] }] };
  const p = addPlayer(w, 'p', ch); p.x = 1;
  assert.ok(act(w, 'p', { do: 'sell', uid: it.uid }).ok);
  assert.ok(Number.isFinite(p.char.gold) && p.char.gold > 500, `gold ${p.char.gold}`);
});
