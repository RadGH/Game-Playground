// C7 lines (PLAN §2.19, §7 round 1): for Agnes, Ezra, Mabel, Teodor, June and Otto — data/lines.json is built from the
// .txt files and current; ≥ 3 greetings for every reachable level 0–4 × season × time of day (matched by the sim's own
// talk.js); every line ≤ 140 characters, no banned word, no unresolved {…}; chat topics carry 2–3 answers; every slot a
// talk needs exists; the people rows are complete (birthdays per PLAN §2.18, voice sheets, schedules, Tabard stand-ins).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildLines, MAX_CHARS } from '../../tools/build-lines.mjs';
import { matches, pickLine, expand } from '../../js/sim/talk.js';

const D = new URL('../../data/', import.meta.url);
const read = f => JSON.parse(readFileSync(new URL(f, D), 'utf8'));
const lines = read('lines.json'), people = read('people.json'), schedules = read('schedules.json');
const hair = JSON.parse(readFileSync(new URL('../../../../avatar-3d/tabard/data/hair.json', import.meta.url), 'utf8')).styles;
const SIX = ['agnes', 'ezra', 'mabel', 'teodor', 'june', 'otto'];
const SEASONS = ['spring', 'summer', 'autumn', 'winter'], TIMES = ['dawn', 'morning', 'day', 'evening', 'night'];
const BIRTHDAYS = { agnes: ['spring', 4], ezra: ['autumn', 27], mabel: ['autumn', 5], teodor: ['summer', 7], june: ['autumn', 17], otto: ['autumn', 9] };
const VARS = { player: { short: 'Robin', name: 'Robin Hale' }, farm: { name: 'Lark Hollow' } };
const all = id => lines[id].flatMap(b => b.lines.flatMap(l => [l.text, ...(l.answers || []).flatMap(a => [a.text, a.reply || ''])]));

test('data/lines.json is built from data/lines/*.txt, with no problems, and is current', () => {
  const { json, problems } = buildLines(new URL('lines/', D));
  assert.deepEqual(problems, []);
  assert.deepEqual(json, lines, 'run node prototypes/larkfield/tools/build-lines.mjs');
});

test('≥ 3 greetings for every reachable level 0–4 × season × time of day, for each of the six', () => {
  for (const id of SIX) for (let lvl = 0; lvl <= 4; lvl++) for (const season of SEASONS) for (const time of TIMES) for (const weather of ['clear', 'cloudy', 'rain']) {
    const have = { lvl, season, time, weather, mood: 'fine' };
    const n = lines[id].filter(b => b.slot === 'greet' && matches(b.tags, have)).reduce((k, b) => k + b.lines.length, 0);
    assert.ok(n >= 3, `${id} lvl ${lvl} ${season} ${time} ${weather}: ${n} greetings`);
    assert.ok(pickLine(lines[id], 'greet', have, {}, { day: 3, person: id, vars: VARS }), `${id} picks a greeting`);
  }
});

test('every slot a round-1 talk needs exists for each of the six', () => {
  for (const id of SIX) {
    const slots = new Set(lines[id].map(b => b.slot));
    for (const s of ['greet', 'small', 'bye', 'gift:loved', 'gift:liked', 'gift:neutral', 'gift:disliked', 'birthday']) assert.ok(slots.has(s), `${id} ${s}`);
    assert.ok([...slots].filter(s => s.startsWith('chat:')).length >= 4, `${id} chat topics`);
    if (people[id].shop && people[id].shop !== 'post_office') assert.ok(slots.has('shop'), `${id} shop lines`);
    for (const item of people[id].gifts.loved) assert.ok(pickLine(lines[id], 'gift:loved', { item, lvl: 2 }, {}, { person: id, vars: VARS }), `${id} loves ${item}`);
    for (let lvl = 0; lvl <= 4; lvl++) for (const s of ['small', 'bye']) assert.ok(lines[id].filter(b => b.slot === s && matches(b.tags, { lvl, weather: 'clear', season: 'spring', time: 'day' })).reduce((k, b) => k + b.lines.length, 0) >= 3, `${id} ${s} at level ${lvl}`);
    for (const b of lines[id].filter(b => b.slot.startsWith('chat:'))) for (const l of b.lines) {
      assert.ok(l.answers.length >= 2 && l.answers.length <= 3, `${id} ${b.slot}`);
      assert.ok(l.answers.some(a => a.score === 'good'), `${id} ${b.slot} has a good answer`);
      for (const a of l.answers) assert.ok(a.reply, `${id} ${b.slot}: every answer gets a reply`);
    }
  }
});

test('every line ≤ 140 characters, no banned word, no unresolved {…} after the templates fill', () => {
  let count = 0;
  for (const id of SIX) for (const t of all(id)) {
    if (!t) continue;
    count++;
    assert.ok(t.length <= MAX_CHARS, `${id}: ${t}`);
    assert.doesNotMatch(t, /\b(muster|ember|embers|veil|veils)\b/i, `${id}: ${t}`);
    assert.doesNotMatch(expand(t, VARS), /[{}]/, `${id}: ${t}`);
    assert.doesNotMatch(t, /\b(phone|cell|mobile|text me|email|internet|computer)\b/i, `${id}: era (no phones): ${t}`);
  }
  assert.ok(count >= 450, `${count} lines`);
});

test('the six people rows: birthdays per PLAN §2.18, voice sheets, schedules, Tabard stand-ins that exist today', () => {
  for (const id of SIX) {
    const p = people[id];
    assert.equal(p.id, id);
    assert.deepEqual([p.birthday.season, p.birthday.day], BIRTHDAYS[id], `${id} birthday`);
    assert.ok(schedules[p.schedule], `${id} schedule`);
    assert.equal(p.voice.samples.length, 5, `${id} voice samples`);
    assert.ok(p.voice.uses.length && p.voice.avoids.length);
    assert.ok(hair[p.look.round1.hair], `${id} round-1 hair ${p.look.round1.hair}`);
    assert.ok(['cloth', 'leather', 'sage'].includes(p.look.round1.outfit), `${id} round-1 outfit`);
    assert.ok(p.role && p.short && p.gifts.loved.length >= 3 && p.gifts.disliked.includes('junk'));
    for (const t of p.traits) assert.match(t, /^(early_bird|night_owl|homebody|outdoorsy|gossip|green_thumb|animal_lover|foodie|thrifty|competitive|sentimental|proud|stubborn|shy|tinkerer|artistic|bookworm|storyteller|organiser|worrier|generous)$/, `${id} trait ${t}`);
  }
});
