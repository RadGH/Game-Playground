// The vehicle catalog (data/vehicle-catalog.json): every model has a row, every row an era. Pure data, so this needs no
// browser and no Three.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MOUNT_TYPES } from '../js/mount-types.js';
import { ERAS, DOMAINS, filterVehicles, facetCounts, tagsOf } from '../js/vehicle-catalog.js';

const read = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const rows = JSON.parse(read('../data/vehicle-catalog.json')).vehicles;
const models = builder => rows.filter(r => r.builder === builder).map(r => r.model);
const BUILDERS = ['vehicles', 'mount', 'tv', 'roverlands', 'ground', 'boat', 'space'];

test('every Roverlands vehicle has a catalog row', () => {
  const vehicles = JSON.parse(read('../../prototypes/roverlands/data/vehicles.json')).vehicles.filter(v => v.type !== 'prop');
  assert.equal(vehicles.length >= 23, true);
  const have = models('roverlands');
  assert.deepEqual(vehicles.map(v => v.id).filter(id => !have.includes(id)), []);
});

test('every row has an id, a name, a known era and a domain', () => {
  const ids = new Set();
  for (const r of rows) {
    assert.ok(r.id && !ids.has(r.id), `id ${r.id}`); ids.add(r.id);
    assert.ok(r.name, r.id);
    assert.ok(ERAS.includes(r.era), `${r.id} era ${r.era}`);
    assert.ok(DOMAINS.includes(r.domain), `${r.id} domain ${r.domain}`);
    assert.ok(Array.isArray(r.tags) && r.tags.length, `${r.id} tags`);
  }
});

test('a row either has a builder and a real module, or says why it cannot be shown', () => {
  for (const r of rows) {
    assert.ok(r.builder ? BUILDERS.includes(r.builder) && r.model : r.notShown, r.id);
    assert.ok(fs.existsSync(new URL('../../' + r.module, import.meta.url)), r.module);
  }
});

test('the other model tables are all in the catalog', () => {
  // read from source: vehicles.js, ground-vehicles.js and boat.js need Three.js
  const cut = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to));
  const keys = (text, re) => [...text.matchAll(re)].map(m => m[1]);
  const carts = keys(cut(read('../js/vehicles.js'), 'export const VEHICLE_TYPES', 'export const VEHICLE_ANIMS'), /^  (\w+): \{$/gm);
  assert.ok(carts.length >= 7);
  assert.deepEqual(carts.filter(k => !models('vehicles').includes(k)), []);
  assert.deepEqual(Object.keys(MOUNT_TYPES).filter(k => !models('mount').includes(k)), []);
  const ground = keys(/const BODIES = \{([^}]+)\}/.exec(read('../js/ground-vehicles.js'))[1], /(\w+):/g);
  assert.deepEqual(ground.filter(k => !models('ground').includes(k)), []);
  const hulls = keys(/const HULLS = \{([^}]+)\}/.exec(read('../../prototypes/farhold/js/boat.js'))[1], /(\w+):/g);
  assert.deepEqual(hulls.filter(k => !models('boat').includes(k)), []);
  const tv = keys(cut(read('../js/tv-vehicles-gallery.js'), 'export const TV_VEHICLES', 'export const TV_VEHICLE_IDS'), /id: '(\w+)'/g);
  assert.deepEqual(tv.filter(k => !models('tv').includes(k)), []);
});

test('filters: era narrows, every tag must match, domain and class count as tags', () => {
  const modern = filterVehicles(rows, { era: 'modern' });
  assert.ok(modern.length && modern.every(r => r.era === 'modern'));
  const rescue = filterVehicles(rows, { tags: ['emergency', 'land'] });
  assert.ok(rescue.some(r => r.id === 'rl_ambulance'));
  assert.ok(rescue.every(r => tagsOf(r).includes('emergency') && r.domain === 'land'));
  assert.equal(filterVehicles(rows, { era: 'future', tags: ['trailer'] }).length, 0);
  assert.equal(Object.values(facetCounts(rows).eras).reduce((a, b) => a + b, 0), rows.length);
});
