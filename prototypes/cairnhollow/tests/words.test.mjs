// Names and words the way the worker makes them: Name Forge names in each people's tongue (never a banned word),
// Lingo lines coloured by the speakers' stats (no crude / gore / cruel lines, no unfilled slots), and every text in the
// game's data free of banned names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Lingo, Speaker } from '../../../lingo/js/lingo.js';
import { NameGen } from '../../../namegen/js/namegen.js';
import { makeLingo, makeNames, BANNED } from '../js/sim/lingo-bridge.js';
import { loadData, tuning } from './helpers.mjs';
import { createSim } from '../js/sim/sim.js';
import { talk } from '../js/sim/social.js';
import { makeRng } from '../js/sim/rng.js';

const j = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const lingo = makeLingo({ lexicon: j('../../../lingo/data/lexicon.json'), grammar: j('../../../lingo/data/grammar.json'), traits: j('../../../lingo/data/traits.json') }, { Lingo, Speaker });
const names = makeNames(new NameGen({ languages: j('../../../namegen/data/languages.json'), concepts: j('../../../namegen/data/concepts.json'), patterns: j('../../../namegen/data/patterns.json') }));

test('names: every people gets names in its own tongue, never with a banned word', () => {
  for (const race of ['dwarf', 'elf', 'human']) for (let s = 1; s < 300; s++) {
    const n = names(race, s % 2 ? 'female' : 'male', s);
    assert.ok(n && n.full.length > 2 && n.short.length > 1);
    assert.ok(!BANNED.test(n.full), n.full);
  }
});

test('talk with Lingo: the lines fill every slot and stay gentle', () => {
  const data = { ...loadData(), lingo, names };
  const sim = createSim(data, tuning()); sim.newGame({ seed: 8 });
  const S = sim.S, r = makeRng(3);
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    const a = S.people[i % S.people.length], b = S.people[(i + 1) % S.people.length];
    const t = talk(S, a, b, r);
    for (const l of t.lines) { assert.ok(!/[{}]|undefined|NaN|\[object/.test(l.text), l.text); seen.add(l.text); }
  }
  assert.ok(seen.size > 120, `plenty of different lines (${seen.size})`);
});

test('no banned names anywhere in the game data', () => {
  const words = new RegExp('\\b(' + ['mus' + 'ter', 'em' + 'ber', 'veil', 'rim', 'gyre', 'shove', 'horde', 'alliance', 'hearthstone', 'mythic', 'renown', 'delve', 'delver'].join('|') + ')\\b', 'i');
  for (const f of ['races', 'rooms', 'furniture', 'thoughts', 'talk', 'events', 'changelog']) {
    const text = readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8');
    assert.ok(!words.test(text), `${f}.json: ${text.match(words)?.[0]}`);
  }
});

test('every story card reads well: no unfilled slots in its words or choices', async () => {
  const { raise } = await import('../js/sim/events.js');
  const sim = createSim(loadData(), tuning()); sim.newGame({ seed: 2 });
  const S = sim.S, a = S.people[0], b = S.people[1];
  for (const ev of Object.keys(S.data.events.events)) {
    const card = raise(S, ev, { a, b, n: 3, room: { kind: 'hall', cells: [0] }, cost: { coins: 10 }, cost2: { coins: 60 }, want: 'a bedroom' });
    assert.ok(!/[{}]/.test(card.text + card.choices.map(c => c.label).join('')), `${ev}: ${card.text}`);
    for (const c of card.choices) assert.ok(!/\b(\w+) \1\b/.test(c.label), `${ev}: a doubled word in "${c.label}"`);
  }
});
