// The binding table and the input path (owner #93 + the held spell buttons of round 2):
// every key has one owner in each layout, the mouse layout leaves the right-hand keys free for a second player, Block is
// never Ctrl (Ctrl+W closes the tab), hints name the picked layout's keys, and the held spell flags survive the trip
// through the online input packing and the local session.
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

test('hints follow the layout picked in Settings', () => {
  setKeyboardLayout('kbm');
  assert.equal(schemeFor('kb'), 'kbm');
  assert.deepEqual(['attack', 'heavy', 'spell1', 'spell2', 'breaker', 'jump'].map(a => keyLabel('kb', a)), ['LMB', 'RMB', '1', '2', 'R', 'Space']);
  setKeyboardLayout('kb');
  assert.deepEqual(['attack', 'spell1', 'spell2', 'breaker'].map(a => keyLabel('kb', a)), ['J', 'U', 'I', 'O']);
  setKeyboardLayout('nonsense');
  assert.equal(schemeFor('kb'), 'kbm', 'an unknown setting falls back to the default');
});

test('held spell buttons travel through the online input packing', () => {
  const back = unpackInput(packInput({ mx: 0.5, mz: -1, block: true, spell1Held: true, spell2Held: false, attack: true }));
  assert.equal(back.spell1Held, true); assert.equal(back.spell2Held, false); assert.equal(back.block, true); assert.equal(back.attack, true);
  assert.equal(unpackInput(packInput({ spell2Held: true })).spell2Held, true);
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
      heroes: [{ pid: 'p1', name: 'Ash', cls: 'vanguard', level: 10, xp: 0, gear: {}, spells: ['iron_gale', 'ground_slam'], look: {}, ctrl: 'player' }] });
    s.G.heroes[0].mp = 999; s.G.heroes[0].mpMax = 999;
    let on = null, off = null;
    for (let f = 0; f < 6 * 60; f++) {
      const t = f / 60;
      const { events } = s.tick(1 / 60 + 1e-9, { p1: { mx: 0, mz: 0, spell1: f === 2, spell1Held: t < holdFor } });
      for (const e of events) if (e.type === 'channel') { if (e.on) on = on ?? t; else off = off ?? t; }
    }
    return on == null ? 0 : (off ?? 6) - on;
  }
  const tap = spin(0.05), hold = spin(3);
  assert.ok(tap > 0, `a tap spins for its minimum (${tap.toFixed(2)} s)`);
  assert.ok(hold > tap + 1.5, `holding the button keeps it going (${tap.toFixed(2)} s tapped vs ${hold.toFixed(2)} s held)`);
});
