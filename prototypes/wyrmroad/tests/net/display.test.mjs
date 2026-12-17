// Helmet / cape / face cover toggles (owner F12 2026-12-03; R2 2026-12-16: they live in the hero's Tabard preset):
// Settings changes the preset (js/render/tabard-look.js setDisplay), the body spec draws it (hd-map.js heroTabard
// `display`, a new key so the body rebuilds), the online preset cleaner keeps it, and mid-chapter the room puts message
// 'display' in the hero's preset so every browser's mirror redraws it. Also: the room passes the preset on (protocol 3).
// node --test prototypes/wyrmroad/tests/net/display.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup, playing, data, heroOf } from './harness.mjs';
import { cleanPreset, validate, PROTOCOL } from '../../js/net/protocol.js';
import { setDisplay, displayOfHero } from '../../js/render/tabard-look.js';
import { hdIndex, hdSpecFor, DISPLAY_DEFAULT } from '../../js/render/hd-map.js';
import { heroPreset } from '../../js/save.js';
import { DISPLAY_DEFAULT as TABARD_DEFAULT, displayOf } from '../../../../avatar-3d/tabard/js/preset.js';

const TD = { items: JSON.parse(readFileSync(new URL('../../../../avatar-3d/tabard/data/items.json', import.meta.url), 'utf8')) };
const H = hdIndex(JSON.parse(readFileSync(new URL('../../data/hd-models.json', import.meta.url), 'utf8')), null, TD);

test('a saved hero: the toggles live in its preset; the body spec draws them', () => {
  assert.ok(PROTOCOL >= 3, 'R2 moved the look to the preset: protocol 3 (R3: 4, four gear slots)');
  assert.deepEqual(DISPLAY_DEFAULT, TABARD_DEFAULT);
  const hero = { name: 'Wren', cls: 'vanguard', gear: {}, preset: heroPreset({ name: 'Wren' }) };
  assert.ok(hero.preset.v >= 3);
  assert.deepEqual(displayOfHero(hero), TABARD_DEFAULT, 'a new hero: everything shown');
  const plain = hdSpecFor(H, data, { side: 'hero', ...hero });
  setDisplay(hero, 'showHelm', false); setDisplay(hero, 'faceOpen', true);
  assert.deepEqual([hero.preset.showHelm, hero.preset.faceOpen, hero.preset.showCape], [false, true, true]);
  // online: the preset cleaner keeps booleans
  assert.deepEqual([cleanPreset(hero.preset).showHelm, cleanPreset(hero.preset).faceOpen], [false, true]);
  // the spec: only the differences, and a different key than the plain hero (the body rebuilds)
  const hid = hdSpecFor(H, data, { side: 'hero', ...hero });
  assert.equal(plain.display, undefined);
  assert.deepEqual(hid.display, { showHelm: false, faceOpen: true });
  assert.notEqual(hid.key, plain.key);
});

test('mid-chapter online: message display puts the toggles in the hero preset, every mirror sees them', async () => {
  assert.equal(validate({ t: 'display', helm: false }), null);
  assert.ok(validate({ t: 'display', helm: 'off' }), 'not a toggle');
  const env = setup();
  const { a, b, R } = await playing(env);
  const pidA = a.starts[0].you;
  const server = R.G.heroes.find(h => h.pid === pidA);
  assert.equal(server.preset?.format, 'tabard-look', 'the hero brought its preset to the room');
  a.send({ t: 'display', helm: false, cape: false });
  env.run(0.2, () => { a.session.tick(1 / 60, {}); b.session.tick(1 / 60, {}); });
  assert.deepEqual([server.preset.showHelm, server.preset.showCape], [false, false]);
  const seen = b.session.mirror.latest.heroes.get(server.id);
  assert.deepEqual(displayOf(seen.preset), { showHelm: false, showCape: false, faceOpen: false }, 'Ben draws Ann without helmet and cape');
  a.send({ t: 'display', helm: true });
  env.run(0.2, () => { a.session.tick(1 / 60, {}); b.session.tick(1 / 60, {}); });
  assert.equal(b.session.mirror.latest.heroes.get(server.id).preset.showHelm, true);
  assert.ok(heroOf('vanguard', 'x').preset, 'the harness heroes carry presets');
});
