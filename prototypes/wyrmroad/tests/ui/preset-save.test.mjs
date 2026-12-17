// The hero's look is its Tabard preset (R2, 2026-12-16; js/save.js, js/render/tabard-look.js, js/net/protocol.js):
// a hero made from the shared traveller keeps its body, face, hair and banner through the real write / load; a version
// 1 save (an old Chibi-shaped `look`, with or without a preset) is converted once and its look dropped; the preset
// travels online through cleanPreset (size limit, no gear claims) and reaches the Tabard body spec with the hero's gear
// on top; the traveller goes back to the dressing room with its outfit kept.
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
const { hdIndex, hdSpecFor, heroTabard } = await import('../../js/render/hd-map.js');
const { cleanPreset, cleanHero, PRESET_MAX } = await import('../../js/net/protocol.js');
const { starterGear } = await import('../../js/sim/items.js');
const P = await import('../../../../avatar-3d/tabard/js/preset.js');
const { generateBanner, encodeBanner } = await import('../../../../avatar-3d/tabard/js/banner.js');
const { randomPreset } = await import('../../js/ui/looks.js');
const H = hdIndex(JSON.parse(readFileSync(join(D, 'hd-models.json'), 'utf8')), null, TD);

const BANNER = generateBanner('Wren of Larkford');
const TRAVELLER = P.normalizePreset({ format: 'tabard-look', v: 2, name: 'Wren', body: 'female', skin: '#c98e66',
  face: { eyes: 'sharp', eyeColor: '#4a7a4a', brows: 'arched', marks: 'freckles', beard: 'none' }, hair: { id: 'long_braid', color: '#8a3a20' },
  slots: { head: { item: 'helm_kettle' }, chest: { item: 'hauberk_ironlink' } }, banner: BANNER, bannerOn: ['offhand', 'back'] });
const face = p => [p.body, p.skin, p.face, p.hair];

test('the traveller → the creator → the save → load: same body, face, hair and banner; the look is the preset alone', () => {
  store.clear();
  P.writeTraveller(TRAVELLER);
  const t = P.readTraveller();
  const preset = P.normalizePreset({ ...t, slots: {} });                      // creator "My saved look"
  const save = S.freshSave();
  assert.equal(save.v, S.SAVE_VERSION);
  const h = S.newHero(data, { name: 'Wren', cls: 'warden', preset });
  assert.ok(!('look' in h), 'a new hero has no old-style look');
  save.heroes.push(h);
  P.writeTraveller(P.withLook(P.readTraveller(), h.preset));
  assert.ok(S.writeSave(save));
  const back = S.loadSave(data).heroes[0];
  assert.deepEqual(face(back.preset), face(TRAVELLER));
  assert.deepEqual(back.preset.banner, TRAVELLER.banner); assert.deepEqual(back.preset.bannerOn, ['offhand', 'back']);
  assert.equal(back.preset.name, 'Wren');
  assert.ok(!('look' in back));
  // the traveller handed back: the dressing room outfit stays, the looks are the hero's
  const tv = P.readTraveller();
  assert.deepEqual(tv.slots, TRAVELLER.slots); assert.deepEqual(face(tv), face(TRAVELLER)); assert.deepEqual(tv.banner, TRAVELLER.banner);
});

test('the hero is drawn from preset + gear: face and banner from the preset, worn pieces from the gear', () => {
  const gear = starterGear(data.items, 'warden');
  const t = heroTabard(H, data, { cls: 'warden', gear, preset: TRAVELLER });
  assert.equal(t.body, 'female'); assert.equal(t.look.hair.id, 'long_braid'); assert.equal(t.look.skin.color, '#c98e66');
  assert.equal(t.banner, encodeBanner(BANNER)); assert.deepEqual(t.bannerOn, ['offhand', 'back']);
  assert.ok(!t.items.includes('helm_kettle'), 'the traveller\'s own dressing-room gear is not drawn: the hero wears its gear');
  assert.ok(t.items.some(id => TD.items.items[id]?.slot === 'offhand'), 'the warden\'s shield is worn');
  const spec = hdSpecFor(H, data, { side: 'hero', cls: 'warden', gear, preset: TRAVELLER });
  assert.equal(spec.type, 'tabard');
  // no preset at all (a quick hero from an old page): a default traveller, never a crash
  assert.equal(hdSpecFor(H, data, { side: 'hero', cls: 'vanguard', gear: {}, preset: null }).type, 'tabard');
  // a random traveller: no banner unless one is made
  assert.equal(heroTabard(H, data, { cls: 'vanguard', preset: randomPreset(() => 0.3) }).banner, undefined);
});

test('online: cleanPreset keeps the look, drops slots and name, refuses junk and anything too big', () => {
  const net = cleanPreset(JSON.parse(JSON.stringify(TRAVELLER)));
  assert.deepEqual(face(net), face(TRAVELLER)); assert.deepEqual(net.banner, TRAVELLER.banner);
  assert.equal(net.slots, undefined, 'no gear claims on the wire'); assert.equal(net.name, undefined);
  assert.equal(cleanPreset({ format: 'nope' }), null); assert.equal(cleanPreset('x'), null); assert.equal(cleanPreset(null), null);
  assert.equal(cleanPreset({ ...TRAVELLER, junk: 'y'.repeat(PRESET_MAX * 3) }), null, 'too big');
  const odd = cleanPreset({ ...TRAVELLER, skin: 'red', face: { eyes: '<script>' } });
  assert.match(odd.skin, /^#[0-9a-f]{6}$/); assert.match(odd.face.eyes, /^[a-z]/);
  const h = cleanHero(data, { name: 'Wren', cls: 'warden', level: 1, gear: {}, preset: TRAVELLER });
  assert.deepEqual(face(h.preset), face(TRAVELLER));
  assert.equal(h.look, undefined);
});

test('save version 1 → 2: an old Chibi look becomes the preset once and is dropped; a saved preset wins; junk never crashes', () => {
  const old = { v: 1, playedAt: 5, lastHero: 'h1', heroes: [{ id: 'h1', name: 'Bryn', cls: 'duelist', level: 2, xp: 50, gold: 3, gear: {}, bag: [],
    look: { body: { form: 'masc', build: 'slim' }, skin: { color: '#8d5a3c' }, hair: { id: 'short', color: '#1d1714' }, eyes: { id: 'cat', color: '#4a7a4a' },
      brows: { id: 'thin' }, extras: { id: 'freckles', list: ['freckles', 'scar'] }, facialHair: { id: 'full' }, top: { id: 'hauberk' },
      banner: encodeBanner(BANNER), bannerOn: 'offhand back', showHelm: false } }] };
  const s = S.upgradeSave(data, old);
  assert.equal(s.v, S.SAVE_VERSION);
  const h = s.heroes[0];
  assert.ok(!('look' in h), 'the old look is dropped');
  assert.equal(h.preset.format, 'tabard-look'); assert.equal(h.preset.body, 'male'); assert.equal(h.preset.face.beard, 'full');
  assert.equal(h.preset.skin, '#8d5a3c', 'skin kept in skin.color only (before 2026-11-20) still comes through');
  assert.deepEqual(h.preset.face.marks, ['freckles', 'scar']); assert.equal(h.preset.face.eyes, 'cat'); assert.equal(h.preset.hair.id, 'short');
  assert.deepEqual(h.preset.banner, BANNER); assert.deepEqual(h.preset.bannerOn, ['offhand', 'back']);
  assert.equal(h.preset.showHelm, false);
  assert.equal(h.preset.name, 'Bryn');
  // round trip: the converted save written and read again is the same
  store.clear(); assert.ok(S.writeSave(s)); assert.deepEqual(S.loadSave(data).heroes[0].preset, h.preset);
  // a version-1 hero that already had a preset (since 12-03) keeps it
  const s2 = S.upgradeSave(data, { ...old, heroes: [{ ...old.heroes[0], preset: TRAVELLER }] });
  assert.deepEqual(face(s2.heroes[0].preset), face(TRAVELLER)); assert.ok(!('look' in s2.heroes[0]));
  // junk in place of a preset: made from the look, never a crash; an unknown version starts fresh
  const s3 = S.upgradeSave(data, { ...old, heroes: [{ ...old.heroes[0], preset: { format: 'nope' } }] });
  assert.equal(s3.heroes[0].preset.body, 'male');
  assert.equal(S.upgradeSave(data, { v: 9, heroes: [old.heroes[0]] }).heroes.length, 0);
  // the account copy is described from the same shape (no look needed)
  assert.match(S.describeSaves({ save: JSON.stringify(s) }, data).lines[0], /^Bryn: level 2 Duelist/);
});

test('display toggles live in the preset (Settings → the hero changes)', () => {
  const hero = { name: 'Wren', cls: 'vanguard', preset: S.heroPreset({ name: 'Wren' }) };
  assert.deepEqual(WR.displayOfHero(hero), P.DISPLAY_DEFAULT);
  WR.setDisplay(hero, 'showHelm', false); WR.setDisplay(hero, 'faceOpen', true);
  assert.deepEqual([hero.preset.showHelm, hero.preset.faceOpen], [false, true]);
  const t = heroTabard(H, data, { cls: 'vanguard', preset: hero.preset });
  assert.deepEqual(t.display, { showHelm: false, faceOpen: true });
  WR.setDisplay(hero, 'showHelm', true);
  assert.equal(heroTabard(H, data, { cls: 'vanguard', preset: hero.preset }).display?.showHelm, undefined, 'back to the default: left out');
});
