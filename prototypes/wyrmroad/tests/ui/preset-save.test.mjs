// The hero's saved Tabard look preset (2026-12-03; js/save.js heroPreset, js/render/tabard-look.js): a hero made from the
// shared traveller keeps its body, face, hair and banner through the real write/load; old saves (no preset) still load
// and get one from their look; the banner rides in the look as a short code, survives the online look cleaner and
// reaches the high-detail body spec; the traveller goes back to the dressing room with its outfit kept.
//   node --test prototypes/wyrmroad/tests/ui/preset-save.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
const data = Object.fromEntries(['classes', 'enemies', 'chapters', 'items', 'story', 'acts'].map(k => [k, JSON.parse(readFileSync(join(D, `${k}.json`), 'utf8'))]));
data.storyActs = JSON.parse(readFileSync(join(D, 'story-acts.json'), 'utf8'));
(await import('../../js/sim/route.js')).mergeActs(data);
const T = join(D, '..', '..', '..', 'avatar-3d', 'tabard');
const TD = { items: JSON.parse(readFileSync(join(T, 'data', 'items.json'), 'utf8')) };

const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear() };

const S = await import('../../js/save.js');
const WR = await import('../../js/render/tabard-look.js');
const { hdIndex, tabardFromLook } = await import('../../js/render/hd-map.js');
const { cleanLook } = await import('../../js/net/protocol.js');
const { dressedLook } = await import('../../js/sim/items.js');
const P = await import('../../../../avatar-3d/tabard/js/preset.js');
const { generateBanner, encodeBanner } = await import('../../../../avatar-3d/tabard/js/banner.js');
const { randomLook } = await import('../../js/ui/looks.js');
const H = hdIndex(JSON.parse(readFileSync(join(D, 'hd-models.json'), 'utf8')), null, TD);

const BANNER = generateBanner('Wren of Larkford');
const TRAVELLER = P.normalizePreset({ format: 'tabard-look', v: 2, name: 'Wren', body: 'female', skin: '#c98e66',
  face: { eyes: 'sharp', eyeColor: '#4a7a4a', brows: 'arched', marks: 'freckles', beard: 'none' }, hair: { id: 'long_braid', color: '#8a3a20' },
  slots: { head: { item: 'helm_kettle' }, chest: { item: 'hauberk_ironlink' } }, banner: BANNER, bannerOn: ['offhand', 'back'] });
const face = p => [p.body, p.skin, p.face, p.hair];

test('the traveller → the creator → the save → load: same body, face, hair and banner', () => {
  store.clear();
  P.writeTraveller(TRAVELLER);
  const t = P.readTraveller();
  const look = WR.lookFromPreset(t, randomLook(data.classes, 'warden'));   // creator "My saved look"
  assert.equal(look.body.form, 'fem'); assert.equal(look.hair.id, 'long_braid');
  assert.equal(look.banner, encodeBanner(BANNER)); assert.equal(look.bannerOn, 'offhand back');
  const preset = WR.presetFromLook(H, look, TD);
  const save = S.freshSave();
  const h = S.newHero(data, { name: 'Wren', cls: 'warden', look, preset });
  save.heroes.push(h);
  P.writeTraveller(P.withLook(P.readTraveller(), h.preset));
  assert.ok(S.writeSave(save));
  const back = S.loadSave(data).heroes[0];
  assert.deepEqual(face(back.preset), face(TRAVELLER));
  assert.deepEqual(back.preset.banner, TRAVELLER.banner); assert.deepEqual(back.preset.bannerOn, ['offhand', 'back']);
  assert.equal(back.preset.name, 'Wren');
  assert.equal(back.look.banner, encodeBanner(BANNER));
  assert.deepEqual(P.resolvePreset(back.preset, { data: TD }).missing, [], 'the dressing room finds every piece');
  // the traveller handed back: the dressing room outfit stays, the looks are the hero's
  const tv = P.readTraveller();
  assert.deepEqual(tv.slots, TRAVELLER.slots); assert.deepEqual(face(tv), face(TRAVELLER)); assert.deepEqual(tv.banner, TRAVELLER.banner);
});

test('the banner reaches the high-detail body, also through the online look cleaner', () => {
  const look = WR.lookFromPreset(TRAVELLER, randomLook(data.classes, 'vanguard'));
  const dressed = dressedLook(data.classes, data.items, { cls: 'vanguard', look, gear: {} });
  const net = cleanLook(dressed);
  assert.equal(net.banner, encodeBanner(BANNER)); assert.equal(net.bannerOn, 'offhand back');
  const spec = tabardFromLook(H, net);
  assert.equal(spec.banner, encodeBanner(BANNER)); assert.deepEqual(spec.bannerOn, ['offhand', 'back']);
  assert.deepEqual(WR.bannerOfLook(net).banner, TRAVELLER.banner);
  assert.equal(cleanLook({ banner: 'x'.repeat(300) }).banner, undefined);
  assert.equal(tabardFromLook(H, randomLook(data.classes, 'vanguard')).banner, undefined, 'no banner: nothing added');
});

test('old saves: a hero without a preset loads and gets one from its Chibi look; a lost banner code comes back', () => {
  const old = { v: 1, playedAt: 5, lastHero: 'h1', heroes: [{ id: 'h1', name: 'Bryn', cls: 'duelist', level: 2, xp: 50, gold: 3, gear: {}, bag: [],
    look: { body: { form: 'masc', skin: '#8d5a3c' }, hair: { id: 'short', color: '#1d1714' }, facialHair: { id: 'full' }, top: { id: 'hauberk' } } }] };
  const s = S.upgradeSave(data, old);
  const h = s.heroes[0];
  assert.equal(h.preset.format, 'tabard-look'); assert.equal(h.preset.body, 'male'); assert.equal(h.preset.face.beard, 'full');
  assert.equal(h.preset.name, 'Bryn'); assert.deepEqual(h.preset.slots.chest.ref, { game: 'chibi26', id: 'hauberk' });
  const r = P.resolvePreset(h.preset, { data: TD, maps: { chibi26: WR.wyrmroadMap(H) }, game: 'chibi26' });
  assert.ok(TD.items.items[r.slots.chest], 'its Chibi top draws as a Tabard chest piece');
  // a saved preset with a banner but a look without the code (an older client wrote the look): the look gets it back
  const s2 = S.upgradeSave(data, { ...old, heroes: [{ ...old.heroes[0], preset: TRAVELLER }] });
  assert.equal(s2.heroes[0].look.banner, encodeBanner(BANNER));
  assert.deepEqual(face(s2.heroes[0].preset), face(TRAVELLER));
  // junk in place of a preset: rebuilt from the look, never a crash
  const s3 = S.upgradeSave(data, { ...old, heroes: [{ ...old.heroes[0], preset: { format: 'nope' } }] });
  assert.equal(s3.heroes[0].preset.body, 'male');
});

test('O16 face variety: marks list, face paint, lips, eye paint and age reach the high-detail face, also online, and the saved preset', () => {
  const T2 = P.normalizePreset({ ...TRAVELLER, face: { ...TRAVELLER.face, marks: ['freckles', 'scar'], paint: { id: 'dot_arc', color: '#a3302a' }, lips: '#b5605e', eyePaint: { id: 'liner', color: '#1d1a1f' }, age: 'lines' } });
  const look = WR.lookFromPreset(T2, randomLook(data.classes, 'vanguard'));
  const net = cleanLook(dressedLook(data.classes, data.items, { cls: 'vanguard', look, gear: {} }));
  assert.deepEqual(net.extras, { id: 'freckles', list: ['freckles', 'scar'] }, 'the online cleaner keeps the list');
  const spec = tabardFromLook(H, net);
  for (const k of ['extras', 'paint', 'lips', 'eyePaint', 'age']) assert.deepEqual(spec.look[k], P.tabardLook(T2)[k], k);
  assert.deepEqual(WR.presetFromLook(H, look, TD).face, T2.face, 'the hero\'s saved preset keeps them');
});
