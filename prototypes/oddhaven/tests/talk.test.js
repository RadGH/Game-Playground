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

test('800 lines or more, tagged, in pools for race, quirk, mood, relation, situation, fact and scene', () => {
  const intents = Object.keys(pack.symbols), total = intents.reduce((n, s) => n + pack.symbols[s].length, 0);
  console.log(`[oddhaven] ${total} lines in ${intents.length} pools`);
  assert.ok(total >= 800, String(total));
  for (const prefix of ['od_race_', 'od_quirk_', 'od_mood_', 'od_need_', 'od_rel_', 'od_sit_', 'od_fact_', 'od_scene_', 'od_spell_']) assert.ok(intents.some(s => s.startsWith(prefix)), prefix);
  for (const r of CHIBI2_RACE_IDS) assert.ok(pack.symbols[`od_race_${r}`]?.length >= 12, r);
  for (const q of people.quirks) assert.ok(pack.symbols[`od_quirk_${q.id}`]?.length >= 8, q.id);
  const tagged = intents.filter(s => s.startsWith('od_fact_')).flatMap(s => pack.symbols[s]).filter(e => e.tags?.length).length;
  assert.ok(tagged > 100, String(tagged));
});
test('every line renders with no stray brace: every line of every pool, for every race, with and without facts', async () => {
  const words = { name: id => `P${id}`, place: () => 'the cafe in Oddhaven', job: () => 'a nurse', cause: () => 'the hedge', prank: () => 'moved the gnome', ago: () => 'yesterday' };
  const fact = { place: 3, who: 1, with: 2, person: 2, a: 1, b: 2, by: 1, job: 'nurse', cause: 'hedge', rooms: 2, ago: 3, prank: 'gnome' };
  let rendered = 0;
  for (const race of [...CHIBI2_RACE_IDS, 'beast', 'human']) for (const f of [true, false]) {
    let day = 0;
    const t = await createTalk({ seed: rendered + 3, day: () => day });
    const speakers = people.traits.map((tr, i) => ({ id: 100 + i, name: `Sam${i} Teal`, gender: i % 2 ? 'f' : 'm', race, traits: [tr.id], quirks: [] }));
    for (const s of Object.keys(pack.symbols)) for (let k = 0; k < pack.symbols[s].length; k++) {
      let line = null;
      for (let tries = 0; tries < 8 && !line; tries++) line = t.say(speakers[(k + tries) % speakers.length], s, { listener: ada, fact: f ? fact : null, words: f ? words : null });
      if (!line) continue;
      assert.ok(!LEAK.test(line.text), `${s}: ${line.text}`);
      assert.ok(!/undefined|NaN|\[object/.test(line.text), `${s}: ${line.text}`);
      rendered++;
    }
  }
  console.log(`[oddhaven] rendered ${rendered} lines for ${CHIBI2_RACE_IDS.length} races, no stray brace`);
  assert.ok(rendered > 4000, String(rendered));
});
test('a line said by anyone is gone for five days, then it may come back', async () => {
  let day = 0;
  const t = await createTalk({ seed: 11, day: () => day }), pool = pack.symbols.od_small.length, seen = [];
  for (let i = 0; i < pool + 5; i++) { const l = t.say({ ...ada, id: i % 3 }, 'od_small', { listener: bo }); if (l) seen.push(l.id); }
  assert.equal(new Set(seen).size, seen.length, 'no repeats, even with the pool run dry');
  assert.ok(seen.length <= pool);
  day = 4.9; assert.equal(t.say(ada, 'od_small', { listener: bo }), null, 'nothing fresh yet, so nothing is said');
  day = 5.1; assert.ok(t.say(ada, 'od_small', { listener: bo })?.text);
  const rows = t.dump(), u = await createTalk({ seed: 12, day: () => day }); u.load(rows); assert.equal(u.left('od_small').length, t.left('od_small').length, 'it survives a save');
});
test('a conversation opens, runs and closes, and friends and rivals sound different', () => {
  for (let i = 0; i < 7; i++) assert.ok(talk.beat(ada, bo, i, 40)?.text);
  const tense = new Set(pack.symbols.od_tense.map(e => e.t.slice(0, 12)));
  let cold = 0;
  for (let n = 0; n < 8; n++) if (tense.has((talk.beat(bo, ada, 2, -60)?.text ?? '').slice(0, 12))) cold++;
  assert.ok(cold > 3, `only ${cold} sour lines between rivals`);
});
test('what really happened gets talked about first', async () => {
  const t = await createTalk({ seed: 5 }), words = { name: () => 'Bo', place: () => 'the cafe', job: () => 'a nurse', cause: () => 'the hedge', prank: () => 'x', ago: () => 'yesterday' };
  const line = t.beat(ada, bo, 1, 0, { facts: { rel: 'friend', topics: [{ k: 'fire_mine', place: 2, ago: 3, rooms: 2 }] }, words });
  assert.ok(pack.symbols.od_fact_fire_mine.some(e => e.t.slice(0, 6) === line.id.slice(0, 0) + e.t.slice(0, 6)) && line.id.startsWith('od_fact_fire_mine'), line.id);
});
test('no banned or third-party words in the pack', () => {
  const text = JSON.stringify(pack).toLowerCase();
  for (const w of ['ember', 'veil', 'muster', 'mythic', 'horde', 'alliance', 'hearthstone', 'renown', 'exalted', 'keystone', 'delve']) assert.ok(!new RegExp(`\\b${w}\\b`).test(text), w);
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
