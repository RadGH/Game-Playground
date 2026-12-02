// B6 — saves (PLAN §2.23, lessons rule 36): every field round-trips through the real export / resume; the farm arrays
// survive RLE + base64 exactly; the kept v1 fixture still loads and plays on; describe() for My farms and the conflict kit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFarmWorld, newSave } from '../../js/sim/world.js';
import { encodeArray, decodeArray, encodeFarm, decodeFarm, migrate, SAVE_VERSION } from '../../js/sim/save.js';
import { createFarm, ARRAY_NAMES, tileCentre } from '../../js/sim/farm.js';
import { describe as describeSave, when, newer, commas } from '../../js/sim/save-summary.js';
import { createRng } from '../../js/sim/rng.js';
import { data } from './helpers.mjs';

// every field PLAN §2.23 lists
const FIELDS = ['v', 'id', 'name', 'seed', 'owner', 'createdAt', 'savedAt', 'playMs', 'clock', 'weather', 'purse', 'ledger', 'farmLevel', 'farm', 'woodpile', 'forest',
  'buildings', 'animals', 'pets', 'vehicles', 'crates', 'prices', 'orders', 'contracts', 'projects', 'stateLayer', 'mail', 'log', 'intros', 'festivals', 'people', 'players'];

test('typed arrays survive RLE + base64 exactly (unsigned, signed, 32-bit)', () => {
  const r = createRng(3);
  for (const T of [Uint8Array, Uint16Array, Uint32Array, Int8Array]) {
    const a = new T(5000);
    for (let i = 0; i < a.length; i++) a[i] = r.chance(0.8) ? 0 : T === Int8Array ? r.int(-128, 127) : T === Uint32Array ? r.int(0, 2 ** 32 - 1) : r.int(0, T === Uint8Array ? 255 : 65535);
    assert.deepEqual(decodeArray(encodeArray(a), T, a.length), a, T.name);
  }
  const f = createFarm({ seed: 5, data }), g = decodeFarm(JSON.parse(JSON.stringify(encodeFarm(f))), 5);
  for (const n of ARRAY_NAMES) assert.deepEqual(g[n], f[n], n);
  assert.ok(JSON.stringify(encodeFarm(f)).length < 200_000);
});

test('every field round-trips through export → JSON → resume → export', () => {
  const w = createFarmWorld({ seed: 12, data, now: 5000 });
  w.join('p1', { name: 'Robin' });
  const [ti, tj] = w.farm.layout.tilled, c = tileCentre(w.farm, ti, tj);
  w.moveTo('p1', [c[0], 0, c[2] + 1]);
  w.apply('p1', { type: 'use', tile: [ti, tj], verb: 'auto' }); w.apply('p1', { type: 'use', tile: [ti, tj], verb: 'auto' });
  w.step(200, []); w.apply('p1', { type: 'ui', op: 'open', shop: 'feed_seed' }); w.apply('p1', { type: 'ui', op: 'buy', shop: 'feed_seed', item: 'spinach_seed', n: 3 }); w.apply('p1', { type: 'ui', op: 'close' });
  for (let k = 0; k < 20; k++) w.step(30, []);
  w.apply('p1', { type: 'ui', op: 'sleep' }); w.endDay();
  const save = w.export();
  for (const f of FIELDS) assert.ok(f in save, `save.${f}`);
  assert.equal(save.v, SAVE_VERSION);
  const text = JSON.stringify(save);
  const again = createFarmWorld({ save: JSON.parse(text), data, now: 5000 });
  assert.deepEqual(again.export(), save);
  assert.deepEqual(JSON.parse(JSON.stringify(again.export())), save);
  assert.deepEqual(again.snapshot('p1'), w.snapshot('p1'));
  // and the two worlds keep agreeing after another day
  for (const x of [w, again]) { x.step(300, []); x.apply('p1', { type: 'ui', op: 'sleep' }); x.endDay(); }
  assert.deepEqual(again.export(), w.export());
});

test('the kept v1 fixture loads and plays on (never regenerated)', () => {
  const fx = JSON.parse(readFileSync(new URL('./fixtures/save-v1-spring2.json', import.meta.url), 'utf8'));
  assert.equal(fx.v, 1);
  const w = createFarmWorld({ save: fx, data, now: 1 });
  const s = w.snapshot('p1');
  assert.deepEqual([s.clock.season, s.clock.day], ['spring', 2]);
  assert.ok(w.farm.crop.some(c => c > 0), 'its radishes are still there');
  w.step(100, []); w.apply('p1', { type: 'ui', op: 'sleep' }); assert.ok(w.endDay().summaries.p1);
});

test('migrations: a newer save is refused in words; an unknown version has no silent path', () => {
  assert.throws(() => migrate({ v: SAVE_VERSION + 1 }), /newer than this game/);
  assert.equal(migrate({ v: 1 }).v, 1);
  assert.throws(() => migrate(null));
});

test('describe() and the conflict kit helpers', () => {
  const s = newSave({ seed: 1, data, now: 0 });
  s.clock = { year: 1, season: 'spring', day: 14, minute: 600 }; s.purse = 12450; s.farmLevel.level = 4; s.playMs = (6 * 60 + 12) * 60000;
  assert.equal(describeSave(s), 'Spring 14, Year 1 · 12,450 coins · Farm Level 4 · 6 h 12 m played');
  assert.equal(when({}, 1000), 'not recorded on this device');
  assert.equal(when({ playedAt: 0 }, 3 * 60000), 'saved 3 min ago');
  const t = structuredClone(s); t.clock.day = 15;
  assert.equal(newer(s, t), 'b'); assert.equal(newer(s, s), 'same');
  assert.equal(commas(1234567), '1,234,567');
});
