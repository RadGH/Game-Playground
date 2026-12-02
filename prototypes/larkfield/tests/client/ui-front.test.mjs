// C2 front screens: every module of the UI loads in node (no DOM at import time), the creator's rows only offer
// parts Tabard has today (no armour, no weapons), looks stay valid presets, and the names screen cleans its input.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { LOOK_ROWS, setLook, lookValue, randomLook, defaultFarmLook, suggestFarmName, cleanName, LOAD_STAGES } from '../../js/client/ui/front.js';
import { normalizePreset } from '../../../../avatar-3d/tabard/js/preset.js';

const TB = new URL('../../../../avatar-3d/tabard/data/', import.meta.url);
const hair = JSON.parse(readFileSync(new URL('hair.json', TB), 'utf8')).styles;
const items = JSON.parse(readFileSync(new URL('items.json', TB), 'utf8')).items;

test('every UI module imports in node', async () => {
  const dir = new URL('../../js/client/ui/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'preview.js' && f !== 'padnav.js')) await import(new URL(f, dir).href);
});

test('the creator offers only parts Tabard has, and no armour or weapons', () => {
  for (const o of LOOK_ROWS.hair[0].options) assert.ok(hair[o[0]], `hair ${o[0]}`);
  for (const row of LOOK_ROWS.clothes) for (const [id] of row.options) {
    if (id === 'none') continue;
    assert.ok(items[id], `item ${id}`);
    assert.equal(items[id].slot, row.id, `${id} goes on ${row.id}`);
    assert.ok(!/helm|plate|mail|sabaton|gauntlet|sword|shield|staff|axe|bow|mace|spear/.test(id), id);
  }
  for (const tab of Object.values(LOOK_ROWS)) assert.ok(tab.length <= 6, 'at most 6 rows a tab (nothing scrolls on a phone)');
  for (const row of Object.values(LOOK_ROWS).flat()) for (const [, name] of row.options) assert.doesNotMatch(name, /_|bwarb|warrior/i, name);
});

test('stepping and randomising keep a valid preset', () => {
  let p = defaultFarmLook();
  let s = 3; const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < 40; i++) {
    p = randomLook(p, r);
    assert.deepEqual(normalizePreset(p), p);
    for (const row of Object.values(LOOK_ROWS).flat()) assert.ok(row.options.some(o => o[0] === lookValue(p, row.id)) || (row.id === 'beard' && p.body === 'female'), `${row.id}=${lookValue(p, row.id)}`);
  }
  p = setLook(p, 'hands', 'none'); assert.equal(p.slots.hands, undefined);
  p = setLook(p, 'head', 'cap_trail'); assert.equal(p.slots.head.item, 'cap_trail');
  p = setLook(p, 'body', 'female'); assert.equal(p.face.beard, 'none');
  const one = randomLook(p, () => 0.99, 'skin'); assert.equal(one.hair.id, p.hair.id); assert.equal(one.skin, '#5e3b28');
});

test('names: suggestions are two plain words; input is cleaned to 1–24 characters', () => {
  let s = 1; const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < 20; i++) assert.match(suggestFarmName(r), /^[A-Z][a-z]+ [A-Z][a-z]+$/);
  assert.equal(cleanName('  <b>Robin</b>  of   the {vale}  '), 'bRobin/b of the vale');
  assert.equal(cleanName('x'.repeat(40)).length, 24);
  assert.deepEqual(LOAD_STAGES.map(s => s[1]), ['The valley', 'Your farm', 'Neighbours', 'Sounds']);
});
