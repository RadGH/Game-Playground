// node --test prototypes/oathwild/tests/world/story-guide.test.mjs
// Owner #211 (2026-12-01): "I'm stuck at a quest says 'elder maren will send for you when the time comes'. That is not a
// good direction … Guide the player better. There should be an NPC near the zone which can give you the same quest
// without having to go back to town every time."
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { W } from './setup.mjs';
import { createWorldState, flagsFor } from '../../js/rules/world-state.js';
import { chapterLocks } from '../../js/world/chapters.js';
import * as QS from '../../js/world/quests.js';

const book = W.book;
const chapters = JSON.parse(readFileSync(new URL('../../data/chapters.json', import.meta.url), 'utf8'));
const locks = chapterLocks(chapters, W.data.map);
const main = book.order.map(id => book.quests[id]).filter(q => q.kind === 'main');
const ctxOf = (ws, level = 10) => ({ playerId: 'p1', level, flags: flagsFor(ws, 'p1') });

test('no closed road says "will send for you" or leaves the player without a next step', () => {
  for (const ch of chapters.chapters) assert.ok(!/send for you|when the time comes/i.test(ch.closed || ''), `${ch.id}: a dead-end line`);
  // walk the story: at every point before the end, the next step names a quest and who / where
  const ws = createWorldState();
  for (const q of main) {
    const line = QS.storyStep(book, ws, ctxOf(ws));
    assert.ok(line.includes(q.title), `before ${q.id}: "${line}"`);
    QS.accept(book, ws, q.id, ctxOf(ws));
    assert.ok(QS.storyStep(book, ws, ctxOf(ws)).startsWith(q.title), 'on the quest: its step');
    ws.quests[q.id].step = q.steps.length;
    const ready = QS.storyStep(book, ws, ctxOf(ws));
    assert.match(ready, /hand it in to/, ready);
    for (const h of q.helpers || []) assert.ok(ready.includes(QS.npcCall(book.npcs[h])), `${q.id}: the hand-in line names ${h}`);
    ws.quests[q.id].done = true;
  }
  assert.equal(QS.storyStep(book, ws, ctxOf(ws)), '', 'the story is done');
});

test('every closed chapter has someone at its edge who offers the quest that opens it (or its giver stands there)', () => {
  for (const ch of chapters.chapters.filter(c => c.opensAfter)) {
    const q = book.quests[ch.opensAfter];
    // the land open while this chapter is still closed: everything before it in the story
    const done = main.slice(0, main.findIndex(m => m.id === q.id));
    const ws = { quests: Object.fromEntries(done.map(m => [m.id, { done: true }])) };
    const open = locks.openSet(ws);
    const people = [q.giver, ...(q.helpers || [])].map(id => book.npcs[id]);
    for (const n of people) assert.equal(locks.lockedAt(open, ...n.at), null, `${n.id} stands in open land for ${q.id}`);
    // within 150 m of the chapter's nearest area there is someone to ask — the River Road too (owner #248: the Fisher at
    // Lark Bridge gives the bell quest at the edge of town; it used to send you back into Larkford)
    if (ch.n <= 1) continue;
    const areas = W.data.map.areas.filter(a => ch.areas.includes(a.id));
    const near = people.some(n => areas.some(a => Math.hypot(n.at[0] - a.at[0], n.at[1] - a.at[1]) - a.radius < 150));
    assert.ok(near, `${ch.id}: someone near it offers "${q.title}"`);
  }
});

test('a helper offers the quest, passes the giver\'s word on, and takes the hand-in with the reward', () => {
  const ws = createWorldState();
  for (const id of ['silent_bell', 'tracks_by_the_river', 'the_ford_road']) ws.quests[id] = { step: 9, data: {}, done: true, rewarded: {} };
  const ctx = ctxOf(ws);
  const talk = QS.talkTo(book, ws, 'gate_warden', ctx);
  assert.ok(talk.options.some(o => o.id === 'offer:the_hollow_choir'), 'the Gate Warden offers the Hollow Choir');
  const offer = QS.choose(book, W.rules || null, ws, 'gate_warden', 'offer:the_hollow_choir', ctx);
  assert.match(offer.lines[0], /left word with me/);
  QS.choose(book, null, ws, 'gate_warden', 'accept:the_hollow_choir', ctx);
  assert.equal(QS.questStatus(book, ws, 'the_hollow_choir', ctx), 'active');
  ws.quests.the_hollow_choir.step = book.quests.the_hollow_choir.steps.length;
  assert.ok(QS.talkTo(book, ws, 'oldhill_sister', ctx).options.some(o => o.id === 'turnin:the_hollow_choir'), 'the Shrine Sister takes it in');
  const r = QS.choose(book, null, ws, 'oldhill_sister', 'turnin:the_hollow_choir', ctx);
  assert.ok(ws.quests.the_hollow_choir.done, 'handed in at the helper: done');
  assert.match(r.lines[0], /send word/);
  // and the next step is offered right there too
  assert.ok(QS.talkTo(book, ws, 'oldhill_sister', ctx).options.some(o => o.id === 'offer:through_the_gate'));
});
