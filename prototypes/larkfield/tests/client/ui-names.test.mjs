// Lessons rule 2 (C1): no raw id is ever shown. Every id the data files and the mock snapshot carry comes out of
// names.js as words; every item card built from the mock bag reads as plain words; frames and icons are well formed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../js/client/ui/names.js';
import { itemCardHtml } from '../../js/client/ui/card.js';
import { framePixels, FRAME_KINDS, FRAME_SIZE } from '../../js/client/ui/frames.js';
import { glyph, GLYPHS, hearts, weatherIcon, itemIcon } from '../../js/client/ui/icons.js';
import { loadData, mockState, ids, MOCK } from './ui-fixture.mjs';

const data = loadData();
const RAW = /[a-z]+_[a-z]|\{|\}|undefined|NaN|\[object/;
const words = s => assert.ok(typeof s === 'string' && s.length && !RAW.test(s), `raw: ${JSON.stringify(s)}`);
const textOf = html => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ');

test('every data id has a name, and the fallback never shows an underscore', () => {
  for (const id of ids(data.items)) { words(N.itemName(id)); assert.ok(data.items[id].name, `items.json ${id} has a name`); }
  for (const id of ids(data.people)) { words(N.personName(id)); words(N.personName(id, { full: true })); }
  for (const id of ids(data.skills)) { words(N.skillName(id)); for (const p of Object.values(data.skills[id].perks || {}).flat()) words(N.perkName(id, p)); }
  for (const id of ids(data['weather-words'])) words(N.weatherWord(id));
  for (const id of ids(data.shops)) words(N.shopName(id));
  for (const id of ids(data.crops)) words(N.cropName(id));
  for (const s of ['spring', 'summer', 'autumn', 'winter']) words(N.seasonName(s));
  for (const d of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) words(N.weekdayName(d));
  for (const q of [0, 1, 2, 3]) words(N.qualityWord(q));
  for (const v of ['till', 'water', 'plant', 'harvest', 'pick_up', 'talk']) words(N.verbName(v));
  for (const t of ['hoe', 'watering_can', 'axe', 'scythe', 'fishing_rod']) words(N.toolName(t, 'basic'));
  words(N.plain('spinach_seed')); words(N.plain('post_office.flat'));
});

test('every id in the mock snapshot comes out as words', () => {
  const st = mockState().v;
  for (const s of st.me.bag.filter(Boolean)) words(N.itemName(s.item));
  for (const p of st.people) words(N.personName(p.id));
  for (const k of Object.keys(st.me.skills)) words(N.skillName(k));
  for (const r of st.shop.rows) words(N.itemName(r.item));
  for (const p of st.summary.perks) for (const o of p.options) words(N.perkName(p.skill, o));
  words(N.weatherWord(st.weather.kind)); words(N.buffName(st.me.buff.id)); words(N.placeName(st.me.place));
  for (const v of st.vehicles) words(N.vehicleName(v.kind));
  words(N.dateText(st.summary.date)); words(N.clockText(st.clock.minute));
  assert.equal(N.clockText(580), '9:40'); assert.equal(N.clockText(1500), '1:00'); assert.equal(N.hourText(17), '17:00');
});

test('item cards from the mock bag are plain words with formatted numbers', () => {
  const st = mockState().v;
  for (const s of st.me.bag.filter(Boolean)) {
    const t = textOf(itemCardHtml({ data, state: st }, s));
    assert.ok(!RAW.test(t), `${s.item}: ${t}`);
    assert.ok(!/\d+\.\d{3,}/.test(t));
  }
  assert.match(textOf(itemCardHtml({ data, state: st }, { item: 'radish', q: 1, n: 12 })), /Restores 10 energy/);
  assert.ok(MOCK.messages.length >= 8);
});

test('frames are 16 × 16 rings with clear corners; icons are SVG', () => {
  for (const k of FRAME_KINDS) {
    const px = framePixels(k);
    assert.equal(px.length, FRAME_SIZE); for (const r of px) assert.equal(r.length, FRAME_SIZE);
    assert.equal(px[0][0], null, `${k} corner`);
    assert.ok(px[8][8], `${k} middle`);
  }
  for (const g of GLYPHS) assert.match(glyph(g), /^<svg[^>]+viewBox="0 0 \d+ \d+"/);
  for (const w of ids(data['weather-words'])) assert.match(weatherIcon(w), /<rect/);
  assert.equal((hearts(5).match(/<svg/g) || []).length, 5);
  assert.match(itemIcon('radish', 32, data), /<rect/);
});
