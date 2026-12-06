// Helmet / cape / face cover toggles (owner F12 2026-12-03, Tabard preset v3): Settings changes the hero's look + preset
// (js/render/tabard-look.js setDisplay; only non-defaults kept in the look), the high-detail spec draws it (hd-map.js
// tabardFromLook `display`, a new key so the body rebuilds), the online look cleaner keeps it, and mid-chapter the room
// puts message 'display' in the hero's look so every browser's mirror redraws it.
// node --test prototypes/wyrmroad/tests/net/display.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup, playing } from './harness.mjs';
import { cleanLook, validate } from '../../js/net/protocol.js';
import { setDisplay, displayOfLook, presetFromLook, lookFromPreset } from '../../js/render/tabard-look.js';
import { hdIndex, hdSpecFor, DISPLAY_DEFAULT } from '../../js/render/hd-map.js';
import { heroPreset } from '../../js/save.js';
import { DISPLAY_DEFAULT as TABARD_DEFAULT, normalizePreset } from '../../../../avatar-3d/tabard/js/preset.js';

const TD = { items: JSON.parse(readFileSync(new URL('../../../../avatar-3d/tabard/data/items.json', import.meta.url), 'utf8')) };
const H = hdIndex(JSON.parse(readFileSync(new URL('../../data/hd-models.json', import.meta.url), 'utf8')), null, TD);

test('a saved hero: the toggles live in its look (non-defaults only) and its preset; the body spec draws them', () => {
  assert.deepEqual(DISPLAY_DEFAULT, TABARD_DEFAULT);
  const hero = { name: 'Wren', cls: 'vanguard', look: { hair: { id: 'short', color: '#3a2a1a' } } };
  hero.preset = heroPreset({ name: hero.name, look: hero.look });
  assert.ok(hero.preset.v >= 3);   // v3 brought the toggles (v4: hair extras)
  assert.deepEqual(displayOfLook(hero.look), TABARD_DEFAULT, 'an old hero: everything shown');
  setDisplay(hero, 'showHelm', false); setDisplay(hero, 'faceOpen', true);
  assert.deepEqual([hero.look.showHelm, hero.look.faceOpen, 'showCape' in hero.look], [false, true, false]);
  assert.deepEqual([hero.preset.showHelm, hero.preset.faceOpen], [false, true]);
  // the save's own path: a preset made from that look keeps the toggles; a preset turned back into a look too
  assert.equal(presetFromLook(H, hero.look, TD).showHelm, false);
  assert.equal(lookFromPreset(normalizePreset({ showCape: false })).showCape, false);
  // online: the look cleaner keeps booleans
  assert.deepEqual([cleanLook(hero.look).showHelm, cleanLook(hero.look).faceOpen], [false, true]);
  // the high-detail spec: only the differences, and a different key than the plain hero (the body rebuilds)
  const e = { side: 'hero' };
  const plain = hdSpecFor(H, {}, e, { hair: hero.look.hair });
  const hid = hdSpecFor(H, {}, e, hero.look);
  assert.equal(plain.display, undefined);
  assert.deepEqual(hid.display, { showHelm: false, faceOpen: true });
  assert.notEqual(hid.key, plain.key);
  setDisplay(hero, 'showHelm', true);
  assert.ok(!('showHelm' in hero.look), 'back to the default: left out');
});

test('mid-chapter online: message display puts the toggles in the hero look, every mirror sees them', async () => {
  assert.equal(validate({ t: 'display', helm: false }), null);
  assert.ok(validate({ t: 'display', helm: 'off' }), 'not a toggle');
  const env = setup();
  const { a, b, R } = await playing(env);
  const pidA = a.starts[0].you;
  a.send({ t: 'display', helm: false, cape: false });
  env.run(0.2, () => { a.session.tick(1 / 60, {}); b.session.tick(1 / 60, {}); });
  const server = R.G.heroes.find(h => h.pid === pidA);
  assert.deepEqual([server.look.showHelm, server.look.showCape], [false, false]);
  const seen = b.session.mirror.latest.heroes.get(server.id);
  assert.deepEqual(displayOfLook(seen.look), { showHelm: false, showCape: false, faceOpen: false }, 'Ben draws Ann without helmet and cape');
  a.send({ t: 'display', helm: true });
  env.run(0.2, () => { a.session.tick(1 / 60, {}); b.session.tick(1 / 60, {}); });
  assert.ok(!('showHelm' in b.session.mirror.latest.heroes.get(server.id).look));
});
