// The binding table and the input path (owner #93, round 3's four buttons): every key has one owner in each layout,
// the mouse layout leaves the right-hand keys free for a second player, Defend is never Ctrl (Ctrl+W closes the tab),
// hints name the picked layout's keys, and the held Defend / spell flags survive the trip through the online input
// packing and the local session.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCHEMES, keyOwners, keyLabel, setKeyboardLayout, schemeFor } from '../../js/input/bindings.js';
import { packInput, unpackInput } from '../../js/net/protocol.js';

test('every key has one owner in each layout; the mouse layout shares the keyboard with the right-keys player', () => {
  for (const id of ['kbm', 'kb', 'kbL', 'kbR']) {
    for (const [code, owners] of keyOwners([id])) assert.equal(owners.length, 1, `${id}: ${code} has one action (${owners.map(o => o[1])})`);
  }
  const both = keyOwners(['kbm', 'kbR']);
  for (const [code, owners] of both) if (code !== 'Escape') assert.equal(owners.length, 1, `kbm + kbR both use ${code}`);
  assert.ok(!Object.values(SCHEMES.kbm.keys).flat().some(c => /Control/.test(c)), 'no Ctrl in the mouse layout');
  assert.deepEqual(SCHEMES.kbm.buttons, { attack: 0, heavy: 2 });
});

test('four buttons on every device: Light, Heavy, Spell / Action, Defend (and the menu) — nothing else', () => {
  for (const id of ['kbm', 'kb', 'kbL', 'kbR']) assert.deepEqual(Object.keys(SCHEMES[id].keys).sort(), ['attack', 'defend', 'heavy', 'pause', 'spell'], id);
  assert.deepEqual(Object.keys(SCHEMES.pad.buttons).sort(), ['attack', 'defend', 'heavy', 'pause', 'spell']);
  assert.ok(!SCHEMES.pad.chord, 'no button chords');
  // the controller layout (D6): A Light, X Heavy, Y (and RB) Spell, B (and LB / LT / RT) Defend, Start the menu
  assert.deepEqual(SCHEMES.pad.buttons.attack, [0]); assert.deepEqual(SCHEMES.pad.buttons.heavy, [2]);
  assert.deepEqual(SCHEMES.pad.buttons.spell, [3, 5]); assert.deepEqual(SCHEMES.pad.buttons.defend, [1, 4, 6, 7]); assert.deepEqual(SCHEMES.pad.buttons.pause, [9]);
  const pads = Object.values(SCHEMES.pad.buttons).flat(); assert.equal(new Set(pads).size, pads.length, 'one owner per pad button');
});

test('hints follow the layout picked in Settings', () => {
  setKeyboardLayout('kbm');
  assert.equal(schemeFor('kb'), 'kbm');
  assert.deepEqual(['attack', 'heavy', 'spell', 'defend'].map(a => keyLabel('kb', a)), ['LMB', 'RMB', 'E', 'Space']);
  setKeyboardLayout('kb');
  assert.deepEqual(['attack', 'heavy', 'spell', 'defend'].map(a => keyLabel('kb', a)), ['J', 'K', 'L', 'Space']);
  assert.deepEqual(['attack', 'heavy', 'spell', 'defend'].map(a => keyLabel('kbL', a)), ['F', 'G', 'R', 'C']);
  assert.deepEqual(['attack', 'heavy', 'spell', 'defend'].map(a => keyLabel('kbR', a)), ['K', 'L', 'I', '.']);
  assert.deepEqual(['attack', 'heavy', 'spell', 'defend'].map(a => keyLabel('pad', a)), ['A', 'X', 'Y', 'B']);
  setKeyboardLayout('nonsense');
  assert.equal(schemeFor('kb'), 'kbm', 'an unknown setting falls back to the default');
});

test('held Defend and the held spell button travel through the online input packing', () => {
  const back = unpackInput(packInput({ mx: 0.5, mz: -1, defend: true, spellHeld: true, attack: true }));
  assert.equal(back.spellHeld, true); assert.equal(back.defend, true); assert.equal(back.attack, true); assert.equal(back.heavy, false);
  assert.equal(unpackInput(packInput({ spellHeld: true })).defend, false);
});

test('the local session hands the held flag to every step: holding the button keeps Iron Gale spinning longer', async () => {
  const { readFileSync } = await import('node:fs');
  const D = new URL('../../data/', import.meta.url);
  const data = Object.fromEntries(['classes', 'enemies', 'chapters', 'items', 'story', 'acts'].map(k => [k, JSON.parse(readFileSync(new URL(`${k}.json`, D), 'utf8'))]));
  data.storyActs = JSON.parse(readFileSync(new URL('story-acts.json', D), 'utf8'));
  (await import('../../js/sim/route.js')).mergeActs(data);
  const { createLocalSession } = await import('../../js/game.js');
  const T = Object.fromEntries(Object.entries(JSON.parse(readFileSync(new URL('tuning.json', D), 'utf8'))).map(([k, v]) => [k, v && typeof v === 'object' && 'value' in v ? v.value : v]));
  if (!data.classes.spells.iron_gale?.channel) return;   // the channelled spell is the sim's; nothing to hold without it
  /** Seconds the spin lasts when the button is held for `holdFor` seconds of a 6-second run. */
  function spin(holdFor) {
    const s = createLocalSession({ data, T, chapter: 'millbrook', seed: 5, ally: false,
      heroes: [{ pid: 'p1', name: 'Ash', cls: 'vanguard', level: 10, xp: 0, gear: {}, look: {}, ctrl: 'player' }] });
    s.G.heroes[0].spell = 'iron_gale';   // a trinket spell from the gear round
    let on = null, off = null;
    for (let f = 0; f < 6 * 60; f++) {
      const t = f / 60;
      const { events } = s.tick(1 / 60 + 1e-9, { p1: { mx: 0, mz: 0, spell: f === 2, spellHeld: t < holdFor } });
      for (const e of events) if (e.type === 'channel') { if (e.on) on = on ?? t; else off = off ?? t; }
    }
    return on == null ? 0 : (off ?? 6) - on;
  }
  const tap = spin(0.05), hold = spin(3);
  assert.ok(tap > 0, `a tap spins for its minimum (${tap.toFixed(2)} s)`);
  assert.ok(hold > tap + 1.5, `holding the button keeps it going (${tap.toFixed(2)} s tapped vs ${hold.toFixed(2)} s held)`);
});
