// K10 (2026-12-04): every Oathwild spell plays its own Sound Lab cues (wind-up on the key press, cast, travel for what
// flies, impact on a hit, linger for what stays), read from the Spell Kit's Oathwild catalogue; the old generic cues
// only until it loads.   node --test prototypes/oathwild/tests/world/spell-sounds.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSpellSounds, genericCue } from '../../js/client/play/spell-sounds.js';

const json = u => JSON.parse(readFileSync(new URL(u, import.meta.url), 'utf8'));
const cat = json('../../../../avatar-3d/spellkit/data/oathwild-catalogue.json');
const spells = json('../../data/spells.json').spells;
const sfx = json('../../../../sfx/data/catalog.json').sounds;
const IDS = new Set((Array.isArray(sfx) ? sfx : Object.values(sfx)).map(s => s.id));
const table = Object.fromEntries(Object.entries(cat.recipes).map(([id, r]) => [id, r.sounds]));

test('every spell of the game has its own cues for every step, all real Sound Lab ids', () => {
  const snd = createSpellSounds(table);
  for (const id of Object.keys(spells)) {
    for (const step of ['windup', 'cast', 'impact']) { const c = snd.cue(id, step, spells[id].element); assert.ok(IDS.has(c), `${id} ${step}: ${c}`); assert.equal(c, table[id][step]); }
    if (table[id].travel) assert.ok(IDS.has(snd.cue(id, 'travel')));
  }
  // not all one sound: the cast and the impact differ across the game
  assert.ok(new Set(Object.keys(spells).map(id => snd.cue(id, 'impact'))).size >= 25);
  assert.ok(new Set(Object.keys(spells).map(id => snd.cue(id, 'cast'))).size >= 10);
});

test('until the catalogue loads (or for a spell it lacks) the old generic cues play; a linger is silent', () => {
  const snd = createSpellSounds(null);
  assert.equal(snd.loaded, false);
  assert.equal(snd.cue('fireball', 'cast', 'fire'), 'cast.start');
  assert.equal(snd.cue('fireball', 'impact', 'fire'), 'spell.fire.impact');
  assert.equal(snd.cue('nope', 'travel'), 'magic.missile');
  assert.equal(snd.cue('fireball', 'linger'), null);
  assert.equal(genericCue('impact', 'ice'), 'spell.ice.impact');
});

test('the catalogue covers exactly the game\'s spells and uses its visual mapping', () => {
  const map = json('../../data/spell-visuals.json').spells;
  assert.deepEqual(Object.keys(cat.recipes).sort(), Object.keys(spells).sort());
  for (const [id, m] of Object.entries(map)) assert.equal(cat.recipes[id].visual, typeof m === 'string' ? m : m.visual, id);
});
