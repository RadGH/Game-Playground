// R9.2 Settings (Effects + Music, High / Medium / Low picked for the device, the frame limit) and R9.3 rebindable
// controls (the UI Kit's bindings written into the one table, SCHEMES; a shared keyboard keeps one owner per key).
// node --test prototypes/wyrmroad/tests/ui/settings-controls.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), clear: () => mem.clear() };
const { fixSettings, DEFAULT_SETTINGS } = await import('../../js/save.js');
const B = await import('../../js/input/bindings.js');

test('settings: the old music switch becomes Music 0, an unknown device gets its picked tier, junk is mended', () => {
  const old = fixSettings({ volume: 0.6, quality: 'high', music: false, models: 'legacy' }, () => 'low');
  assert.equal(old.musicVolume, 0); assert.equal(old.music, undefined); assert.equal(old.models, undefined);
  assert.equal(old.quality, 'high', 'a pick already made is kept');
  const fresh = fixSettings({}, () => 'medium');
  assert.equal(fresh.quality, 'medium'); assert.equal(fresh.qualityAuto, true); assert.equal(fresh.fpsCap, 60);
  assert.equal(fresh.musicVolume, DEFAULT_SETTINGS.musicVolume);
  const bad = fixSettings({ quality: 'ultra', fpsCap: 144, volume: 7, musicVolume: 'loud' }, () => 'low');
  assert.equal(bad.quality, 'low'); assert.equal(bad.fpsCap, 60); assert.equal(bad.volume, 1); assert.equal(bad.musicVolume, DEFAULT_SETTINGS.musicVolume);
});

test('rebinding: a key moves into the one table, is saved, readers rebuild, Reset brings the defaults back', () => {
  mem.clear(); B.resetBindings();
  const v0 = B.bindVersion();
  const taken = B.rebindAction('kb', 'heavy', 'KeyJ');                 // J was Light on Keys only
  assert.deepEqual(taken, [['kb', 'attack']]);
  assert.equal(B.SCHEMES.kb.keys.heavy[0], 'KeyJ');
  assert.ok(!B.SCHEMES.kb.keys.attack.includes('KeyJ'), 'one owner per key');
  assert.ok(B.bindVersion() > v0);
  assert.ok(JSON.parse(mem.get('wyrmroad.bindings.kb')).heavy, 'saved on this device (only what changed)');
  // a mouse button on the mouse layout lands in its buttons
  B.rebindAction('kbm', 'spell', 'Mouse1');
  assert.equal(B.SCHEMES.kbm.buttons.spell, 1);
  assert.equal(B.keyLabel('kbm', 'spell'), 'MMB');
  // two on one keyboard: a key given to the left half leaves the right half
  B.rebindAction('kbL', 'heavy', 'KeyK');
  assert.ok(!B.SCHEMES.kbR.keys.attack.includes('KeyK'));
  assert.deepEqual(B.SCHEMES.kbR.join, B.SCHEMES.kbR.keys.attack.slice(0, 1), 'a half joins with its own Light key, none when it has lost it');
  // the controller
  B.rebindAction('pad', 'heavy', 3, { pad: true });
  assert.deepEqual(B.SCHEMES.pad.buttons.heavy.slice(0, 1), [3]);
  assert.ok(!B.SCHEMES.pad.buttons.spell.includes(3));
  // reset all
  B.resetBindings();
  assert.deepEqual(B.SCHEMES.kb.keys.attack, ['KeyJ']); assert.deepEqual(B.SCHEMES.kbR.keys.attack, ['KeyK']);
  assert.deepEqual(B.SCHEMES.pad.buttons.spell, [3, 5]); assert.equal(B.SCHEMES.kbm.buttons.spell, undefined);
  assert.equal(B.bindingsChanged('kb'), false);
  // saved changes come back on the next start
  B.rebindAction('kb', 'defend', 'KeyV');
  B.loadAllBindings();
  assert.equal(B.SCHEMES.kb.keys.defend[0], 'KeyV');
  B.resetBindings();
});
