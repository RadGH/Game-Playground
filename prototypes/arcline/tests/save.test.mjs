// Saves: a world is its settings (regenerated from seed + size), cities round-trip through gzip (or the plain
// fallback), the index lists worlds newest first with totals, rename / delete / last world work, a full storage is
// reported instead of thrown, and the migrate hooks run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { useTuning } from '../js/sim/tuning.js';
import { newRegion, found, saveRegion } from '../js/sim/region.js';
import {
  KEYS, CLOUD, REGION_PREFIX, SAVE_VERSION, MIGRATE, listWorlds, newWorldSave, loadWorld, saveRegionTo, deleteWorld,
  renameWorld, lastWorld, pack, unpack, worldTotals, loadSettings, saveSettings, DEFAULT_SETTINGS, planetName, regionKey, storage,
} from '../js/save.js';

useTuning(JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url), 'utf8')));

class FakeStorage {
  constructor(limit = Infinity) { this.m = new Map(); this.limit = limit; }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) {
    const size = [...this.m].reduce((a, [kk, vv]) => a + (kk === k ? 0 : kk.length + vv.length), 0) + k.length + String(v).length;
    if (size > this.limit) { const e = new Error('The quota has been exceeded.'); e.name = 'QuotaExceededError'; throw e; }
    this.m.set(k, String(v));
  }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
const fresh = (limit) => { globalThis.localStorage = new FakeStorage(limit); return globalThis.localStorage; };

test('a new world is stored as settings only and regenerates the same world', async () => {
  fresh();
  const a = newWorldSave({ name: 'Test Planet', seed: 4242, cells: 10, pressure: 1.5 });
  assert.equal(a.ok, true);
  assert.equal(a.world.cells, 10);
  const raw = localStorage.getItem(KEYS.worlds);
  assert.ok(raw.length < 1000, 'the index holds no world data');
  const b = await loadWorld(a.meta.id);
  assert.equal(b.meta.name, 'Test Planet'); assert.equal(b.meta.pressure, 1.5); assert.equal(b.meta.v, SAVE_VERSION);
  assert.deepEqual(b.world.regions.map(r => [r.cx, r.cz, r.span, r.biome, r.name]), a.world.regions.map(r => [r.cx, r.cz, r.span, r.biome, r.name]));
  assert.deepEqual(b.regions, {});
  assert.equal(lastWorld().id, a.meta.id);
});

test('a city round-trips through saveRegionTo / loadWorld (gzip) with every field', async () => {
  fresh();
  const ws = newWorldSave({ name: 'Round Trip', seed: 77, cells: 10 });
  const wr = ws.world.regions.find(r => r.span === 2) || ws.world.regions[0];
  const reg = newRegion(ws.world, wr);
  found(reg, 20, 20); reg.people.total = 1234; reg.money = 5678.4; reg.milestone = 2; reg.day = 95.5; reg.tiles.road[5] = 3; reg.tiles.value[9] = 0.25;
  const res = await saveRegionTo(ws.meta.id, reg);
  assert.equal(res.ok, true); assert.equal(res.packed, 'gz1');
  const plainSize = JSON.stringify(saveRegion(reg)).length;
  assert.ok(res.bytes < plainSize / 2, `gzip shrinks a city (${res.bytes} vs ${plainSize})`);
  const back = await loadWorld(ws.meta.id);
  assert.deepEqual(back.regions[wr.id], JSON.parse(JSON.stringify(saveRegion(reg))));
  const city = back.world.regions[wr.id].city;
  assert.equal(city.population, 1234); assert.equal(city.money, 5678); assert.equal(city.milestone, 2); assert.equal(city.day, 95); assert.equal(city.founded, true);
  assert.deepEqual(worldTotals(back.meta), { cities: 1, people: 1234, money: 5678 });
  assert.equal(listWorlds()[0].totals.people, 1234);
});

test('pack / unpack: gzip and the plain fallback both round-trip, old plain JSON still reads', async () => {
  const obj = { a: 1, b: 'x'.repeat(5000), c: [1, 2, 3] };
  const gz = await pack(obj), plain = await pack(obj, { force: 'plain' });
  assert.ok(gz.startsWith('gz1:') && plain.startsWith('js1:'));
  assert.ok(gz.length < plain.length / 5);
  assert.deepEqual(await unpack(gz), obj); assert.deepEqual(await unpack(plain), obj); assert.deepEqual(await unpack(JSON.stringify(obj)), obj);
});

test('worlds list newest first; rename, delete (with its cities) and last world', async () => {
  fresh();
  const a = newWorldSave({ name: 'First', seed: 1, cells: 10 });
  await new Promise(r => setTimeout(r, 5));
  const b = newWorldSave({ name: 'Second', seed: 2, cells: 10 });
  assert.deepEqual(listWorlds().map(w => w.name), ['Second', 'First']);
  const reg = newRegion(a.world, a.world.regions[0]); found(reg, 10, 10);
  await new Promise(r => setTimeout(r, 5));
  await saveRegionTo(a.meta.id, reg);
  assert.deepEqual(listWorlds().map(w => w.name), ['First', 'Second'], 'playing a world moves it to the top');
  assert.equal(lastWorld().id, a.meta.id);
  assert.ok(renameWorld(a.meta.id, '  Renamed  '));
  assert.equal(listWorlds()[0].name, 'Renamed');
  assert.ok(localStorage.getItem(regionKey(a.meta.id, reg.id)));
  assert.ok(deleteWorld(a.meta.id));
  assert.equal(localStorage.getItem(regionKey(a.meta.id, reg.id)), null, 'its cities are gone too');
  assert.deepEqual(listWorlds().map(w => w.id), [b.meta.id]);
  assert.equal(lastWorld().id, b.meta.id, 'last world falls back to the newest left');
  assert.equal(await loadWorld(a.meta.id), null);
});

test('a full storage is reported, never thrown; no storage at all still works', async () => {
  fresh(4000);
  const ws = newWorldSave({ name: 'Tiny', seed: 9, cells: 10 });
  const reg = newRegion(ws.world, ws.world.regions[0]); found(reg, 10, 10);
  const res = await saveRegionTo(ws.meta.id, reg);
  assert.equal(res.ok, false); assert.equal(res.reason, 'full');
  delete globalThis.localStorage;
  assert.deepEqual(listWorlds(), []);
  assert.equal(lastWorld(), null);
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
  const n = newWorldSave({ name: 'Nowhere', seed: 3, cells: 10 });
  assert.equal(n.ok, false); assert.ok(n.world.regions.length > 0, 'you can still play without storage');
});

test('settings persist and keep defaults for missing fields', () => {
  fresh();
  saveSettings({ volume: 0.3, effects: 'light' });
  const s = loadSettings();
  assert.equal(s.volume, 0.3); assert.equal(s.effects, 'light'); assert.equal(s.weather, true);
  localStorage.setItem(KEYS.settings, '{broken');
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
});

test('migrate hooks run for old worlds and old cities', async () => {
  fresh();
  const ws = newWorldSave({ name: 'Old', seed: 5, cells: 10 });
  const reg = newRegion(ws.world, ws.world.regions[0]); found(reg, 10, 10);
  await saveRegionTo(ws.meta.id, reg);
  // pretend the city was saved by an older build (v0 → v1 adds a field)
  const key = regionKey(ws.meta.id, reg.id);
  const old = await unpack(localStorage.getItem(key)); old.v = 0; delete old.reputation;
  localStorage.setItem(key, await pack(old));
  MIGRATE.region[0] = r => ({ ...r, reputation: 0.5 });
  try {
    const back = await loadWorld(ws.meta.id);
    assert.equal(back.regions[reg.id].reputation, 0.5); assert.equal(back.regions[reg.id].v, 1);
  } finally { delete MIGRATE.region[0]; }
});

test('cloud save names every key the game writes', async () => {
  fresh();
  const ws = newWorldSave({ name: 'Cloud', seed: 6, cells: 10 });
  saveSettings({ volume: 1 });
  const reg = newRegion(ws.world, ws.world.regions[0]); found(reg, 10, 10);
  await saveRegionTo(ws.meta.id, reg);
  const covered = k => Object.values(CLOUD.keys).includes(k) || Object.values(CLOUD.prefixes).some(p => k.startsWith(p));
  for (const k of storage.keys()) assert.ok(covered(k), `${k} travels with the account`);
  assert.ok(storage.keys().some(k => k.startsWith(REGION_PREFIX)));
});

test('planet names are original words from a seed, the same each time', () => {
  assert.equal(planetName(12), planetName(12));
  const names = new Set(Array.from({ length: 40 }, (_, i) => planetName(i)));
  assert.ok(names.size > 30);
  for (const n of names) assert.match(n, /^[A-Z][a-z]+( [A-Z][a-z]+| [IV]+)?$/);
});
