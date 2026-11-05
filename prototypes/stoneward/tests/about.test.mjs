// Info cards (js/ui/about.js): every building has words and numbers, and the numbers come from the
// data the sim reads — move a knob and the card moves with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBuildings } from '../js/data.js';
import { kindCard, toolCard, powerCard, cardHtml } from '../js/ui/about.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url)));
const data = await loadBuildings(read);
const about = read('about.json');

test('every building kind has a description and a cost line', () => {
  for (const id of Object.keys(data.kinds)) {
    const c = kindCard(id, data, about);
    assert.ok(c.text.length > 10, `${id} has no description in data/about.json`);
    assert.equal(c.stats[0][0], 'Cost', id);
    assert.ok(!/undefined|NaN/.test(cardHtml(c)), `${id}: ${cardHtml(c)}`);
  }
});

test('homes list how many people they house; numbers follow the data', () => {
  const c = kindCard('cottage', data, about);
  assert.deepEqual(c.stats.find(r => r[0] === 'Houses'), ['Houses', `${data.kinds.cottage.houses} people`]);
  const moved = structuredClone(data); moved.kinds.cottage.houses = 9;
  assert.deepEqual(kindCard('cottage', moved, about).stats.find(r => r[0] === 'Houses'), ['Houses', '9 people']);
});

test('outpost shows its scan range, storage and people', () => {
  const s = Object.fromEntries(kindCard('outpost', data, about).stats);
  assert.match(s.Scans, new RegExp(String(data.kinds.outpost.scan)));
  assert.match(s.Holds, new RegExp(String(data.kinds.outpost.storage)));
  assert.match(s['Also houses'], /2 people/);
});

test('towers show damage per second worked out from the military data', () => {
  const t = data.towers.watchtower;
  const s = Object.fromEntries(kindCard('watchtower', data, about).stats);
  assert.equal(s.Damage, `${t.dmg} every ${t.cd} s (${Math.round(t.dmg / t.cd * 10) / 10} a second)`);
});

test('tools and powers have cards', () => {
  for (const id of Object.keys(about.tools)) assert.ok(toolCard(id, data, about).stats.length, id);
  for (const id of Object.keys(data.powers)) for (const sz of [0, 1, 2]) {
    const c = powerCard(id, data, sz);
    assert.match(c.stats[0][1], new RegExp(`^${data.powers[id].cost[sz]} `), id);
  }
});
