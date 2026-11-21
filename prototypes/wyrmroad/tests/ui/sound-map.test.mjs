// Every spell and every shot has its own fitting sound that really exists in the shared sound pack (owner #108: no
// crowd cheering; #113: the Arcanist's magic made a bow sound). Reads the real data files and the real audio.js tables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SPELL, SHOT } from '../../js/audio.js';

const here = new URL('../../', import.meta.url);
const json = p => JSON.parse(readFileSync(new URL(p, here), 'utf8'));
const classes = json('data/classes.json'), enemies = json('data/enemies.json');
const catalog = new Set(json('../../sfx/data/catalog.json').sounds.map(s => s.id));

/** Every "look" of a shot or fan anywhere in a data tree. */
function shotLooks(node, out = new Set()) {
  if (Array.isArray(node)) { for (const v of node) shotLooks(v, out); return out; }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if ((k === 'shot' || k === 'fan') && v && typeof v.look === 'string') out.add(v.look);
      shotLooks(v, out);
    }
  }
  return out;
}

test('every spell has its own sound, and no spell sounds like a crowd', () => {
  for (const [id, S] of Object.entries(classes.spells)) {
    assert.ok(SPELL[S.fx], `${id} (fx ${S.fx}) has a sound in audio.js SPELL`);
    assert.ok(catalog.has(SPELL[S.fx]), `${SPELL[S.fx]} is in the sound pack`);
    assert.doesNotMatch(SPELL[S.fx], /crowd|cheer/, `${id} never plays a crowd`);
  }
});

test('every shot has a sound; only real bows and crossbows sound like a bow', () => {
  // every data file (enemies, classes, chapters, the later acts…): a new shooter without a sound fails here
  const looks = new Set(readdirSync(new URL('data/', here)).filter(f => f.endsWith('.json')).flatMap(f => [...shotLooks(json(`data/${f}`))]));
  assert.ok(looks.size >= 5, 'found the shots');
  for (const look of looks) {
    assert.ok(SHOT[look], `shot look "${look}" has a sound in audio.js SHOT`);
    assert.ok(catalog.has(SHOT[look]), `${SHOT[look]} is in the sound pack`);
    if (!['bolt', 'arrow', 'arrows'].includes(look)) assert.notEqual(SHOT[look], 'arrow.shot', `${look} is not a bow sound`);
  }
  for (const look of ['spark', 'arcane']) assert.match(SHOT[look], /magic|arcane/, `the Arcanist's ${look} sounds like magic`);
});

test('the sounds the game plays outside the tables exist (crate, whirl, victory, beasts)', () => {
  const src = readFileSync(new URL('js/audio.js', here), 'utf8');
  for (const id of ['crate.break', 'blade.whirl', 'victory.horn', 'death.beast']) {
    assert.ok(catalog.has(id), `${id} is in the sound pack`);
    assert.ok(src.includes(`'${id}'`), `audio.js plays ${id}`);
  }
  assert.ok(!/case 'crate': play1?\('wood\.chop'/.test(src), 'crates no longer play the boomy axe chop');
});
