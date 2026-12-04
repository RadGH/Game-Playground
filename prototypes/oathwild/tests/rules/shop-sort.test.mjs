// The shop's sorting and "sell all" by rarity (owner report #243): js/game/shop-sort.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortItems, sellBatch, rarityCounts, SORTS } from '../../js/game/shop-sort.js';

const bag = [
  { id: 'a', name: 'Rusty Axe', type: 'weapon', baseKey: 'axe', rarity: 'normal', p: 5 },
  { id: 'b', name: 'Bright Ring', type: 'armor', baseKey: 'ring', rarity: 'rare', p: 90 },
  { id: 'c', name: 'Old Boots', type: 'armor', baseKey: 'boots', rarity: 'magic', p: 30 },
  { id: 'd', name: 'Crown of Ash', type: 'armor', baseKey: 'helm', rarity: 'unique', isUnique: true, p: 400 },
  { id: 'e', name: 'Letter', type: 'quest', quest: true, p: 0 },
  { id: 'f', name: 'Bent Sword', type: 'weapon', baseKey: 'sword', rarity: 'normal', p: 8 },
];
const ids = l => l.map(x => x.id).join('');

test('sorts: newest first, rarity (rarest first, then price), price, kind, name; the input is left alone', () => {
  assert.deepEqual(SORTS.map(s => s.id), ['new', 'rarity', 'price', 'kind', 'name']);
  assert.equal(ids(sortItems(bag, 'new')), 'fedcba');
  assert.equal(ids(sortItems(bag, 'rarity', it => it.p)), 'edbcfa');
  assert.equal(ids(sortItems(bag, 'price', it => it.p)), 'dbcfae');
  assert.equal(ids(sortItems(bag, 'name')), 'bdecaf'.split('').sort((x, y) => bag.find(i => i.id === x).name.localeCompare(bag.find(i => i.id === y).name)).join(''));
  assert.equal(ids(bag), 'abcdef');
  // a shop row { item, price } sorts by its own price
  const rows = bag.slice(0, 3).map(it => ({ item: it, price: it.p * 2 }));
  assert.equal(sortItems(rows, 'price', r => r.price, r => r.item).map(r => r.item.id).join(''), 'bca');
});

test('sell all: only common / magic / rare, never quest goods or rare finds, never what keep() holds back', () => {
  assert.equal(ids(sellBatch(bag, 'normal')), 'af');
  assert.equal(ids(sellBatch(bag, 'normal', { keep: it => it.id === 'f' })), 'a');
  assert.deepEqual(sellBatch(bag, 'unique'), []);
  assert.deepEqual(sellBatch(bag, 'quest'), []);
  assert.deepEqual(rarityCounts(bag), [{ r: 'normal', n: 2 }, { r: 'magic', n: 1 }, { r: 'rare', n: 1 }]);
});
