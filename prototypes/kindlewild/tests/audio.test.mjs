// Kindlewild's sounds: every id it asks for exists in the shared catalog, and nothing it plays for a
// moment (a meteor, a whirlwind) is a loop — those hung on forever before 2026-10-29.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAST_SOUNDS, EVENT_SOUNDS, ambienceFor } from '../js/ui/audio.js';

const catalog = JSON.parse(readFileSync(new URL('../../../sfx/data/catalog.json', import.meta.url), 'utf8'));
const byId = new Map(catalog.sounds.map(s => [s.id, s]));
const src = readFileSync(new URL('../js/ui/audio.js', import.meta.url), 'utf8');

test('every spell has a cast sound, and it is a known one-shot', () => {
  const spells = JSON.parse(readFileSync(new URL('../data/spells.json', import.meta.url), 'utf8')).spells;
  for (const id of Object.keys(spells)) {
    if (id === 'lightning') continue;   // its sound is the thunder where it lands
    const s = byId.get(CAST_SOUNDS[id]);
    assert.ok(s, `${id} -> ${CAST_SOUNDS[id]}`);
    assert.ok(!s.loop, `${id} plays a loop`);
  }
});

test('every id named in audio.js exists, and only ambience beds loop', () => {
  const ids = new Set([...src.matchAll(/'([a-z]+(?:\.[a-z]+)+)'/g)].map(m => m[1]).filter(x => !x.endsWith('.js')));
  for (const v of Object.values(EVENT_SOUNDS)) if (v) ids.add(v);
  for (const id of ids) {
    const s = byId.get(id);
    assert.ok(s, `unknown sound ${id}`);
    if (!id.startsWith('ambience.')) assert.ok(!s.loop, `${id} loops`);
  }
});

test('play() forces a one-shot', () => {
  assert.match(src, /sfx\.cue\(id, \{ \.\.\.opts, loop: false \}\)/);
});

test('the ambience follows the world', () => {
  const w = (burning, rain) => ({ stats: { burning }, rain });
  assert.equal(ambienceFor(w(200, []), 1), 'ambience.fire');
  assert.equal(ambienceFor(w(0, [{ storm: true }]), 1), 'ambience.storm');
  assert.equal(ambienceFor(w(0, [{}]), 1), 'ambience.rain.light');
  assert.equal(ambienceFor(w(0, []), 0.1), 'ambience.night');
  assert.equal(ambienceFor(w(0, []), 1), 'ambience.forest');
});
