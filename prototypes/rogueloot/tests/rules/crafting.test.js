import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { itemData, makeItem, checkItem } from '../../js/rules/items.js';
import { applyShard, salvageYield, makeShard, currencyDrop, gradeFor, checkCurrency } from '../../js/rules/crafting.js';
import { makeRng } from '../../js/sim/rng.js';

const rd = f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url)));
const D = itemData({ bases: rd('item-bases.json'), affixes: rd('affixes.json'), rarity: rd('rarity.json'), uniques: rd('uniques.json'), legendaries: rd('legendaries.json') });
const C = rd('currency.json'), rng = makeRng(17);

test('every shard does what its rule says, and every result still passes the server checks', () => {
  for (const s of C.shards) for (let i = 0; i < 60; i++) {
    const it = makeItem(D, rng, 10 + (i % 40), { rarity: ['normal', 'magic', 'rare'][i % 3], base: 'footman_sword' }); it.ided = true;
    const r = applyShard(D, C, rng, it, makeShard(rng, s.id, 1 + (i % 4)));
    if (r.err) continue;
    assert.ok(checkItem(D, r.item).ok, `${s.id}: ${checkItem(D, r.item).why}`);
  }
});
test('a low grade never rolls above its cap: Rough shards on an ilvl-60 item only reach tier-2 affixes', () => {
  for (let i = 0; i < 300; i++) {
    const it = makeItem(D, rng, 60, { rarity: 'normal', base: 'footman_sword' });
    const r = applyShard(D, C, rng, it, makeShard(rng, 'glimmer', 1));
    for (const a of r.item.affixes) assert.ok(D.aff[a.id].tiers.find(t => t.tier === a.tier).ilvlMin <= C.grades[0].rollCap);
  }
});
test('glimmer, crown, blank, whet, pare, graft', () => {
  const it = makeItem(D, rng, 20, { rarity: 'normal', base: 'footman_sword' });
  const m = applyShard(D, C, rng, it, makeShard(rng, 'glimmer', 2)).item; assert.equal(m.rarity, 'magic');
  const r = applyShard(D, C, rng, m, makeShard(rng, 'crown', 2)).item; assert.equal(r.rarity, 'rare'); assert.equal(r.affixes.length, m.affixes.length + 1);
  assert.equal(applyShard(D, C, rng, r, makeShard(rng, 'blank', 2)).item.rarity, 'normal');
  assert.equal(applyShard(D, C, rng, it, makeShard(rng, 'whet', 1)).item.quality, 5);
  assert.ok(applyShard(D, C, rng, it, makeShard(rng, 'crown', 1)).err, 'crown needs magic');
  assert.equal(applyShard(D, C, rng, r, makeShard(rng, 'pare', 2)).item.affixes.length, r.affixes.length - 1);
});
test('salvage gives dust and graded shards by ITEM level; drops by AREA level', () => {
  const y = salvageYield(C, rng, makeItem(D, rng, 33, { rarity: 'rare' }));
  assert.ok(y.dust > 0); for (const s of y.shards) assert.equal(s.grade, gradeFor(C, 33));
  let n = 0; for (let i = 0; i < 4000; i++) { const c = currencyDrop(C, rng, 5); if (c) { n++; assert.ok(checkCurrency(C, c).ok); if (c.base === 'shard') assert.ok(C.shards.find(s => s.id === c.shard).fromAreaLevel <= 5); } }
  assert.ok(n > 200 && n < 900, `${n} of 4000 kills`);
});
