// The hero's saved Tabard look preset (2026-12-03, js/game/tabard-look.js + protocol.js cleanPreset): the creator sends
// it with charNew, the server keeps it with the hero and gives it back in the character list (also after a restart),
// the banner rides in the look the world sends, old heroes without a preset still load, and odd presets are refused.
// node --test prototypes/oathwild/tests/net/look-preset.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup } from './harness.mjs';
import { PROTOCOL, cleanLook, cleanPreset, PRESET_MAX } from '../../js/net/protocol.js';
import { charPreset, presetFromChar, lookFromPreset, bannerOf } from '../../js/game/tabard-look.js';
import { normalizePreset, migratePreset, resolvePreset, withLook, readTraveller, writeTraveller, tabardLook } from '../../../../avatar-3d/tabard/js/preset.js';
import { generateBanner, encodeBanner } from '../../../../avatar-3d/tabard/js/banner.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { classDef } from '../../js/rules/classes.js';
import { memoryStore } from '../../server/store.js';

const DATA = { items: JSON.parse(readFileSync(new URL('../../../../avatar-3d/tabard/data/items.json', import.meta.url), 'utf8')) };
const BANNER = generateBanner('Wren of Larkford');
// a traveller made in the Tabard dressing room (mail, a kettle helm and a banner on shield + cape only)
const TRAVELLER = normalizePreset({ format: 'tabard-look', v: 2, name: 'Wren', body: 'female', skin: '#c98e66',
  face: { eyes: 'sharp', eyeColor: '#4a7a4a', brows: 'arched', marks: 'freckles', beard: 'none' }, hair: { id: 'long_braid', color: '#8a3a20' },
  slots: { head: { item: 'helm_kettle' }, chest: { item: 'hauberk_ironlink' } }, banner: BANNER, bannerOn: ['offhand', 'back'] });

const memStore = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };

/** What the creator does (screens/creator.js create()): the look it sends and the preset beside it. */
function creatorSends(traveller, name) {
  const look = lookFromPreset(traveller);
  const preset = normalizePreset({ ...migratePreset(look), name, ...(look.bannerOn ? { bannerOn: look.bannerOn } : {}) });
  return { look, preset };
}

async function makeHero(env, c, name, extra) {
  const def = classDef(env.rules, 'warrior');
  await c.send({ t: 'charNew', name, cls: 'warrior', background: 'farmhand', attributes: suggestedSpread(env.rules, def.primary.slice(0, 3)), ...extra });
  return c.last('chars');
}

test('the traveller → the creator → the server: the hero keeps the preset and the banner, and gets it back after a restart', async () => {
  const store = memoryStore();
  const env = await setup({ store });
  const c = env.client('Wren');
  await c.send({ t: 'hello', v: PROTOCOL, device: 'dev-wren-00000001' });
  const { look, preset } = creatorSends(TRAVELLER, 'Wren');
  assert.equal(typeof look.banner, 'string'); assert.deepEqual(look.bannerOn, ['offhand', 'back']);
  const res = await makeHero(env, c, 'Wren', { look, preset });
  const row = res.list.find(r => r.id === res.made);
  assert.ok(row.preset, 'the list carries the saved preset');
  assert.equal(row.look.banner, encodeBanner(BANNER), 'the look keeps the banner code');
  // read back on the page: the same traveller (body, face, hair, banner)
  const back = charPreset(row, DATA);
  assert.deepEqual([back.body, back.skin, back.face, back.hair], [TRAVELLER.body, TRAVELLER.skin, TRAVELLER.face, TRAVELLER.hair]);
  assert.deepEqual(back.banner, TRAVELLER.banner); assert.deepEqual(back.bannerOn, ['offhand', 'back']);
  assert.equal(back.name, 'Wren');
  // a server restart: a new hub on the same store lists the same preset
  const env2 = await setup({ store });
  const c2 = env2.client('Wren');
  await c2.send({ t: 'hello', v: PROTOCOL, device: 'dev-wren-00000001' });
  await c2.send({ t: 'chars' });
  const row2 = c2.last('chars').list.find(r => r.id === res.made);
  assert.deepEqual(row2.preset, row.preset); assert.deepEqual(row2.look, row.look);
  // in the world: the banner travels in the look other players draw
  await c2.send({ t: 'worldNew', name: 'Wren world', public: true });
  await c2.send({ t: 'join', code: c2.last('worlds').made, char: res.made });
  env2.run(0.3);
  assert.ok(JSON.stringify(c2.box).includes(encodeBanner(BANNER)), 'the world sends the hero look with its banner');
  const { banner, bannerOn } = bannerOf(row2.look);
  assert.deepEqual(banner, TRAVELLER.banner); assert.deepEqual(bannerOn, ['offhand', 'back']);
});

test('old heroes (look only, no preset) still load, and their preset is rebuilt from the look', async () => {
  const env = await setup();
  const c = env.client('Old');
  await c.send({ t: 'hello', v: PROTOCOL, device: 'dev-old-000000001' });
  const res = await makeHero(env, c, 'Oldtimer', { look: { body: 'male', hair: { id: 'bun', color: '#111111' }, facialHair: { id: 'full' } } });
  const row = res.list.find(r => r.id === res.made);
  assert.equal(row.preset, null);
  const p = charPreset(row, DATA);
  assert.equal(p.body, 'male'); assert.equal(p.hair.id, 'bun'); assert.equal(p.face.beard, 'full'); assert.equal(p.banner, null);
  assert.deepEqual(resolvePreset(p, { data: DATA }).missing, []);
  // the full preset with the hero's gear, as other games read it
  const full = presetFromChar(env.rules, { name: 'Oldtimer', look: row.look, gear: { chest: { baseKey: 'medium_chest' }, weapon: { subtype: 'sword', weaponCategory: 'martial' } } }, DATA);
  assert.equal(full.slots.chest.ref.game, 'oathwild'); assert.ok(DATA.items.items[full.slots.chest.item]);
  assert.deepEqual(tabardLook(full), tabardLook(p));
});

test('the server refuses presets that are not presets or too big, and keeps only a banner code in the look', () => {
  assert.equal(cleanPreset(null), null); assert.equal(cleanPreset({ format: 'other', v: 1 }), null); assert.equal(cleanPreset([1]), null);
  assert.equal(cleanPreset({ format: 'tabard-look', v: 2, junk: 'x'.repeat(PRESET_MAX) }), null);
  assert.equal(cleanPreset({ format: 'tabard-look', v: 2, slots: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`s${i}`, { item: 'x' }])) }), null);
  assert.deepEqual(cleanPreset(TRAVELLER), JSON.parse(JSON.stringify(TRAVELLER)));
  const l = cleanLook({ body: 'female', banner: encodeBanner(BANNER), bannerOn: ['back', 'nope', 'offhand'] });
  assert.equal(l.banner, encodeBanner(BANNER)); assert.deepEqual(l.bannerOn, ['offhand', 'back']);
  assert.equal(cleanLook({ banner: 'x'.repeat(300) }).banner, undefined);
  assert.equal(cleanLook({ banner: 'a b\n' }).banner, undefined);
  assert.equal(cleanLook({ banner: { field: {} } }).banner, undefined);
});

test('the shared traveller: a new hero hands its looks back, the dressing room keeps its outfit', () => {
  const S = memStore();
  assert.equal(readTraveller(null, S), null);
  writeTraveller(TRAVELLER, S);
  assert.deepEqual(readTraveller(null, S), TRAVELLER);
  const { preset } = creatorSends({ ...TRAVELLER, hair: { id: 'bun', color: '#222222' } }, 'Wren');
  writeTraveller(withLook(readTraveller(null, S), preset), S);
  const t = readTraveller(null, S);
  assert.equal(t.hair.id, 'bun'); assert.deepEqual(t.slots, TRAVELLER.slots, 'the dressing room outfit stays');
  assert.deepEqual(t.banner, TRAVELLER.banner);
  S.setItem('tabard.look', '{broken'); assert.equal(readTraveller(null, S), null);
  assert.equal(readTraveller(null, { getItem() { throw new Error('blocked'); } }), null);
  assert.equal(writeTraveller(TRAVELLER, { setItem() { throw new Error('full'); } }), false);
});
