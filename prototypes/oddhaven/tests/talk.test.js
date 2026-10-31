// Words: the pack renders with no stray braces for anyone, and the opt-in rng keeps a seeded game seeded without touching
// anybody else's Math.random.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTalk } from '../js/client/talk.js';
import { RelationGraph } from '../../../lingo/js/relations.js';
import { CHIBI2_RACE_IDS } from '../../../avatar-3d/js/chibi2-races.js';

const pack = JSON.parse(readFileSync(new URL('../../../lingo/data/packs/oddhaven.json', import.meta.url), 'utf8'));
const relations = JSON.parse(readFileSync(new URL('../../../lingo/data/relations.json', import.meta.url), 'utf8'));
const people = JSON.parse(readFileSync(new URL('../data/people.json', import.meta.url), 'utf8'));
const LEAK = /\{|\}|\.[A-Za-z_]\w*\?/;
const talk = await createTalk({ seed: 7 });
const ada = { id: 1, name: 'Ada Birch', gender: 'f', race: 'elf', traits: ['kind', 'gossip'], quirks: ['gossip'], job: 'nurse' };
const bo = { id: 2, name: 'Bo Reed', gender: 'm', race: 'orc', traits: ['gruff'], quirks: ['names_car'], job: null };

test('about 150 lines, every one of them spoken with no stray brace, for every trait there is', () => {
  assert.ok(talk.ready);
  const intents = Object.keys(pack.symbols), total = intents.reduce((n, s) => n + pack.symbols[s].length, 0);
  assert.ok(total >= 150, String(total));
  const speakers = people.traits.map((t, i) => ({ id: 100 + i, name: `Sam${i} Teal`, gender: i % 2 ? 'f' : 'm', race: 'human', traits: [t.id], quirks: [] }));
  let rendered = 0;
  for (const s of intents) for (let k = 0; k < pack.symbols[s].length * 2; k++) {
    const line = talk.say(speakers[k % speakers.length], s, { listener: ada });
    assert.ok(line?.text, `${s} said nothing`);
    assert.ok(!LEAK.test(line.text), `${s}: ${line.text}`);
    rendered++;
  }
  assert.ok(rendered > 300);
});
test('a line never repeats until its pool has run out', () => {
  const pool = pack.symbols.od_small.length, seen = new Set();
  for (let i = 0; i < pool; i++) { const t = talk.say(ada, 'od_small', { listener: bo }).text.replace(/Bo|the \w+|Oddhaven|Brackenford|\w+ Bridge|River Wend|town hall/g, '_'); seen.add(t); }
  assert.ok(seen.size > pool - 3, `${seen.size} of ${pool}`);
});
test('all nine races and every quirk have something of their own to say', () => {
  for (const r of CHIBI2_RACE_IDS) assert.ok(pack.symbols[`od_race_${r}`]?.length >= 3, r);
  for (const q of people.quirks) assert.ok(pack.symbols[`od_quirk_${q.id}`]?.length >= 2, q.id);
});
test('a conversation opens, runs and closes, and friends and rivals sound different', () => {
  for (let i = 0; i < 7; i++) assert.ok(talk.beat(ada, bo, i, 40)?.text);
  const tense = new Set(pack.symbols.od_tense.map(e => e.t.slice(0, 12)));
  let cold = 0;
  for (let n = 0; n < 12; n++) if (tense.has(talk.beat(bo, ada, 2, -60).text.slice(0, 12))) cold++;
  assert.ok(cold > 5, `only ${cold} of 12 sour lines between rivals`);
});
test('no banned or third-party words in the pack', () => {
  const text = JSON.stringify(pack).toLowerCase();
  for (const w of ['ember', 'veil', 'muster', 'mythic', 'horde', 'alliance', 'hearthstone', 'renown', 'exalted']) assert.ok(!new RegExp(`\\b${w}\\b`).test(text), w);
});
test('relations: an rng passed in is the only randomness used; without one it is Math.random as before', () => {
  const run = rng => { const g = new RelationGraph(relations), r = g.get('a', 'b'); r.familiarity = 0.9; for (let i = 0; i < 40; i++) g.apply('a', 'b', 'kindness', { targetTraits: ['kind', 'brave', 'shy', 'loyal'], ...(rng ? { rng } : {}) }); return [...r.knowledge].sort(); };
  const seeded = () => { let x = 0.1; return () => (x = (x * 7.1 + 0.13) % 1); };
  const real = Math.random; let calls = 0;
  Math.random = () => { calls++; return real(); };
  try {
    assert.deepEqual(run(seeded()), run(seeded()));
    assert.equal(calls, 0, 'a seeded run never touches Math.random');
    run(null);
    assert.ok(calls > 0, 'the old way still uses it');
  } finally { Math.random = real; }
});
