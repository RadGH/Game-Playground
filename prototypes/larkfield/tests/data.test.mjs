// Every Larkfield data file parses, has its note, and its ids are lower_snake (players only ever see names). Every file
// PLAN §6.1 lists for round 0 exists with at least two rows (round-0 contract; helpers fill them).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const D = new URL('../data/', import.meta.url);
const read = f => JSON.parse(readFileSync(new URL(f, D), 'utf8'));
const ROWS = ['items', 'crops', 'tools', 'trees', 'animals', 'buildings', 'pets', 'fish', 'forage', 'recipes', 'shops', 'vehicles',
  'implements', 'skills', 'farm-level', 'milestones', 'intros', 'projects', 'people', 'relations', 'schedules', 'festivals', 'mail',
  'topics', 'lines', 'bindings', 'palettes', 'sky', 'sounds', 'weather-words'];
const ID = /^[a-z0-9][a-z0-9_]*$/;

test('every JSON in data/ parses', () => {
  const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(new URL(e.name + '/', dir)) : e.name.endsWith('.json') ? [new URL(e.name, dir)] : []);
  const files = walk(D);
  assert.ok(files.length >= 35, `${files.length} files`);
  for (const f of files) assert.doesNotThrow(() => JSON.parse(readFileSync(f, 'utf8')), f.pathname);
});

test('every row file exists, has a _doc note and at least two rows with clean ids', () => {
  for (const name of ROWS) {
    assert.ok(existsSync(new URL(name + '.json', D)), name);
    const j = read(name + '.json');
    assert.equal(typeof j._doc, 'string', name + ' _doc');
    const rows = Object.keys(j).filter(k => !k.startsWith('_'));
    assert.ok(rows.length >= 2, `${name}: ${rows.length} rows`);
    for (const id of rows) assert.match(id, ID, `${name}: ${id}`);
  }
  assert.ok(existsSync(new URL('weather.json', D)) && existsSync(new URL('changelog.json', D)) && existsSync(new URL('tuning.json', D)));
  for (const f of ['world/brief.json', 'world/places.json', 'world/state-layer.json', 'interiors/farmhouse.json']) assert.ok(existsSync(new URL(f, D)), f);
  assert.ok(readdirSync(new URL('lines/', D)).filter(f => f.endsWith('.txt')).length >= 2);
});

test('example rows point at each other correctly', () => {
  const items = read('items.json'), crops = read('crops.json'), shops = read('shops.json'), people = read('people.json'), schedules = read('schedules.json');
  for (const [id, c] of Object.entries(crops)) if (!id.startsWith('_')) assert.ok(c.seed.id.endsWith('_seed'), id);
  assert.equal(items.radish_seed.plants, 'radish');
  assert.ok(crops.radish && items.radish);
  for (const [id, p] of Object.entries(people)) if (!id.startsWith('_')) { assert.equal(p.id, id); assert.ok(schedules[p.schedule], `schedule for ${id}`); }
  for (const [id, s] of Object.entries(shops)) if (!id.startsWith('_')) assert.ok(s.hours.open < s.hours.close, id);
  const words = read('weather-words.json');
  for (const k of ['clear', 'cloudy', 'rain', 'storm', 'fog', 'snow', 'heatwave', 'drought', 'windy']) assert.ok(words[k]?.word, k);
  const catalog = JSON.parse(readFileSync(new URL('../../../sfx/data/catalog.json', import.meta.url), 'utf8'));
  const sfx = new Set(catalog.sounds.map(s => s.id));
  for (const [id, s] of Object.entries(read('sounds.json'))) if (!id.startsWith('_')) assert.ok(sfx.has(s.sfx), `${id} → ${s.sfx}`);
});

test('changelog has the What\'s new shape', () => {
  const c = read('changelog.json');
  assert.ok(Array.isArray(c.entries));
});
