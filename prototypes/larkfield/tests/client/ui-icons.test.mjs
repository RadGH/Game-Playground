// C2 round-1 fix (lessons rules 17 + 20): one pixel style for every item picture, one picture per item. Every row of
// data/items.json and every tool × tier draws its own icon (no two alike); every shape is 12 × 12 with its outer ring
// empty (so the drawn outline always closes); a crop's colours are the colours its 3D plant is built from
// (biomekit/data/crops-look.json); every crop in data/crops.json has its own shape row; no emoji.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { itemIcon, toolIcon } from '../../js/client/ui/icons.js';
import { T, CROP_ART, ITEM_ART, artFor, allArtIds, SIZE, hasOwnArt } from '../../js/client/ui/item-art.js';
import { loadData, ids } from './ui-fixture.mjs';

const data = loadData();
// helper B lists new item ids here until helper C draws them (round 2); the list may only shrink, and it must be empty
// before a go-live. A listed id that already has its own drawing fails (take it off the list).
const PENDING_URL = new URL('./item-art-pending.json', import.meta.url);
const pendingRaw = existsSync(PENDING_URL) ? JSON.parse(readFileSync(PENDING_URL, 'utf8')) : [];
const PENDING = new Set(Array.isArray(pendingRaw) ? pendingRaw : Array.isArray(pendingRaw.ids) ? pendingRaw.ids : Object.keys(pendingRaw).filter(k => !k.startsWith('_')));
const drawn = () => ids(data.items).filter(id => !PENDING.has(id));

test('item-art-pending.json only lists items that still need a drawing', () => {
  for (const id of PENDING) {
    assert.ok(data.items?.[id], `pending ${id} is a real item`);
    assert.ok(!hasOwnArt(id, data), `${id} has its own drawing now: take it off tests/client/item-art-pending.json`);
  }
});
const look = JSON.parse(readFileSync(new URL('../../../../biomekit/data/crops-look.json', import.meta.url), 'utf8')).crops;

test('every item in items.json has its own picture, and no two items share one', () => {
  const seen = new Map();
  for (const id of drawn()) {
    assert.ok(hasOwnArt(id, data), `${id} has its own drawing`);
    const svg = itemIcon(id, 32, data);
    assert.ok(!seen.has(svg), `${id} looks the same as ${seen.get(svg)}`);
    seen.set(svg, id);
  }
  for (const { id, tier } of allArtIds(data).tools) {
    const svg = toolIcon(id, tier, 32, data);
    assert.ok(!seen.has(svg), `${id} ${tier} looks the same as ${seen.get(svg)}`);
    seen.set(svg, `${id}:${tier}`);
  }
  assert.ok(seen.size >= drawn().length + 7);
});

test('one style: every shape is 12 × 12 with an empty outer ring; every picture has the ink outline', () => {
  for (const [k, rows] of Object.entries(T)) {
    assert.equal(rows.length, SIZE, k);
    rows.forEach((r, i) => assert.equal(r.length, SIZE, `${k} row ${i}`));
    const ring = rows[0] + rows[SIZE - 1] + rows.map(r => r[0] + r[SIZE - 1]).join('');
    assert.ok(/^[.wqSZ]*$/.test(ring), `${k} touches the edge`);
  }
  for (const id of drawn()) assert.ok(artFor(id, data).rows.some(r => r.includes('k')), `${id} outlined`);
  for (const id of drawn()) assert.ok(!/\p{Extended_Pictographic}/u.test(itemIcon(id, 32, data)), `${id} no emoji`);
});

test('every crop has a shape row, a seed packet and an heirloom with the gold sparkle', () => {
  for (const id of ids(data.crops)) {
    assert.ok(CROP_ART[id], `${id} in CROP_ART`);
    assert.ok(T[CROP_ART[id].t], `${id} shape ${CROP_ART[id].t}`);
    const seed = data.crops[id].seed?.id, heir = data.crops[id].heirloom?.id;
    if (seed) assert.ok(artFor(seed, data).rows.join('').length, `${seed}`);
    if (heir && data.items[heir]) assert.ok(artFor(heir, data).rows.join('').includes('S'), `${heir} sparkle`);
  }
  for (const id of Object.keys(ITEM_ART)) assert.ok(data.items[id], `ITEM_ART ${id} is a real item`);
});

test('crop colours come from the 3D crop look (crops-look.json)', () => {
  for (const [id, L] of Object.entries(look)) {
    const art = CROP_ART[id];
    assert.ok(art, `${id} drawn`);
    const mine = [art.A, art.B, art.L].filter(Boolean).map(c => c.toLowerCase());
    const ripe = (L.fruit?.colour || L.colour).toLowerCase();
    assert.ok(mine.includes(ripe), `${id}: the ripe colour ${ripe} in ${mine}`);
    if (L.fruit) assert.ok(mine.includes(L.colour.toLowerCase()) || !art.L, `${id}: leaf ${L.colour}`);
  }
});
