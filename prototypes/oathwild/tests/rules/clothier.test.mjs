// O21 (2026-12-10): the clothier — Tabard's civilian clothing tiers bought with gold and worn as town clothes.
// a) data/clothier.json is the current copy of trades.json (tools/clothier-data.mjs) and matches Tabard's clothierStock;
// b) buying is all-or-nothing, owned clothes are put on for free, a colour must be the outfit's own;
// c) the wardrobe offers a sold outfit only once owned; a hero who already wore one keeps it.
// node --test prototypes/oathwild/tests/rules/clothier.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clothierTable } from '../../tools/clothier-data.mjs';
import { clothierStock, buyClothes, isBoughtClothes, ownsClothes, keepWornClothes, allowedTown, tierLabel } from '../../js/rules/clothier.js';
import { clothierStock as tabardStock } from '../../js/game/npc-dress.js';
import { cleanLook } from '../../js/net/protocol.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const W = J('../../../../avatar-3d/tabard/data/trades.json'), T = J('../../data/clothier.json');
const NPCS = J('../../data/npcs.json').npcs;
const ALL = ['clothier', 'tailor', 'courtier'];

test('data/clothier.json is the current copy of Tabard\'s civilian tiers (run tools/clothier-data.mjs)', () => {
  assert.deepEqual(T, JSON.parse(JSON.stringify(clothierTable(W))));
  for (const [id, o] of Object.entries(T.outfits)) {
    assert.equal(W.outfits[id].category, 'civil'); assert.ok(!W.outfits[id].wip, `${id} is finished`);
    assert.ok(o.colours.every(c => W.palette[c]), `${id}: colours from Tabard's palette`);
  }
  assert.deepEqual(T.tiers.map(t => t.name), ['Plain', 'Common', 'Fine', 'Rich', 'Splendid']);
});

test('the stock: one price per outfit (the lower of two shop kinds), Plain first, the same prices as Tabard\'s clothierStock', () => {
  for (const kind of Object.keys(T.vendors)) {
    const mine = clothierStock(T, kind), theirs = tabardStock(W, kind).filter(o => o.category === 'civil');
    assert.deepEqual(mine.map(o => [o.id, o.price]), theirs.map(o => [o.id, o.price]).sort((a, b) => T.outfits[a[0]].tier - T.outfits[b[0]].tier || a[1] - b[1] || 0), kind);
  }
  const s = clothierStock(T, ALL);
  assert.ok(s.length >= 7, 'at least the finished ones');
  for (let i = 1; i < s.length; i++) assert.ok(s[i - 1].tier <= s[i].tier, 'Plain first');
  for (const o of s) {
    const kinds = ALL.filter(k => T.vendors[k].tiers.includes(o.tier));
    assert.equal(o.price, Math.min(...kinds.map(k => Math.max(1, Math.round(T.outfits[o.id].value * T.vendors[k].markup)))), o.id);
    assert.equal(o.tierName, tierLabel(T, o.tier));
  }
  assert.ok(s.find(o => o.tier === 5).price > s.find(o => o.tier === 1).price * 50, 'Splendid is far dearer than Plain');
  assert.deepEqual(clothierStock(T, 'nobody'), []);
});

test('the Weaver in Larkford is the clothier, and sells every tier', () => {
  const sv = NPCS.widow_perrin.services.find(s => s.kind === 'clothier');
  assert.ok(sv);
  assert.deepEqual([...new Set(clothierStock(T, sv.vendors).map(o => o.tier))], [...new Set(Object.values(T.outfits).map(o => o.tier))].sort());
});

test('buying: all-or-nothing, puts it on, keeps the hat; owned = free to put on; a colour must be its own', () => {
  const s = clothierStock(T, ALL), cheap = s[0], dear = s.at(-1);
  const c = { gold: cheap.price + 5, look: cleanLook({ body: 'female', town: { id: 'town_tunic', hat: 'hat_civ_fine' } }) };
  const poor = buyClothes(T, c, ALL, dear.id);
  assert.equal(poor.ok, false); assert.match(poor.why, /costs/); assert.equal(c.gold, cheap.price + 5); assert.ok(!c.clothes);
  assert.equal(buyClothes(T, c, ALL, 'town_tunic').ok, false, 'a free outfit is not sold');
  assert.equal(buyClothes(T, c, ['clothier'], dear.id).ok, false, 'not sold by this kind of shop');
  const col = cheap.colours[0];
  const r = buyClothes(T, c, ALL, cheap.id, { colour: col });
  assert.ok(r.ok); assert.equal(r.price, cheap.price); assert.equal(c.gold, 5);
  assert.ok(ownsClothes(c, cheap.id));
  assert.deepEqual(c.look.town, { id: cheap.id, ...(col ? { colour: col } : {}), hat: 'hat_civ_fine' }); assert.equal(c.look.townOn, true);
  assert.deepEqual(cleanLook(c.look).town, c.look.town, 'the server keeps it');
  c.look.townOn = false;
  const again = buyClothes(T, c, ALL, cheap.id, { colour: 'not_a_colour' });
  assert.ok(again.ok && again.wore); assert.equal(again.price, 0); assert.equal(c.gold, 5); assert.equal(c.clothes.length, 1);
  assert.equal(c.look.town.colour, undefined, 'an unknown colour is dropped'); assert.equal(c.look.townOn, true);
});

test('the wardrobe: sold clothes only once owned; an outfit worn before the clothier opened stays the hero\'s', () => {
  const sold = Object.keys(T.outfits)[0];
  assert.ok(isBoughtClothes(T, sold)); assert.ok(!isBoughtClothes(T, 'town_tunic'));
  const c = { look: { town: { id: sold }, townOn: true } };
  assert.equal(allowedTown(T, { }, { id: sold }), null);
  assert.deepEqual(allowedTown(T, {}, { id: 'town_tunic' }), { id: 'town_tunic' }, 'town clothes stay free');
  assert.equal(keepWornClothes(T, c), true); assert.ok(ownsClothes(c, sold));
  assert.equal(keepWornClothes(T, c), false, 'once');
  assert.deepEqual(allowedTown(T, c, { id: sold }), { id: sold });
});
