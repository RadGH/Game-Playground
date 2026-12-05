// Quests that finish early, like Diablo (owner #267, 2026-12-05: "I already defeated the bandit chief and have the quest
// to defeat him again. Quests like this should behave like Diablo: you can do them any time and they auto-complete
// early."). The world keeps a history of kills (by monster and camp), places reached and quest items picked up — for the
// world and per hero — and a step that starts counts what was done before it (js/world/quests.js history / remember /
// early / looseObjects). Packs ("kill 6 wolves") still count from the step on.
//   node --test prototypes/oathwild/tests/world/early-quests.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { W } from './setup.mjs';
import { createWorldState, completeQuest, clearCamp, flagsFor, toJSON, fromJSON } from '../../js/rules/world-state.js';
import * as QS from '../../js/world/quests.js';

const book = W.book;
const ctx = (ws, id = 'a', level = 10) => ({ playerId: id, level, flags: flagsFor(ws, id) });
const done = (ws, ...ids) => { for (const id of ids) completeQuest(ws, id); };

test('#267 the Bandit Chief killed before the quest: taking The Ford Road counts him and moves on to the ledger', () => {
  const ws = createWorldState({ seed: 7 });
  done(ws, 'silent_bell', 'tracks_by_the_river');
  QS.notify(book, ws, { t: 'death', def: 'bandit_chief', camp: 'bandit_camp', by: ['a'] });
  const h = QS.history(ws);
  assert.equal(h.kills.bandit_chief, 1);
  assert.equal(h.camps['bandit_camp:bandit_chief'], 1);
  assert.equal(h.heroes.a.kills.bandit_chief, 1, 'per hero too');
  assert.equal(ws.quests.the_ford_road, undefined, 'nothing was started by the kill');
  const r = QS.accept(book, ws, 'the_ford_road', ctx(ws));
  assert.ok(r.ok, r.why);
  assert.ok(r.events.some(e => e.t === 'quest-early' && e.step === 'chief'), JSON.stringify(r.events));
  assert.equal(ws.quests.the_ford_road.step, 1, 'on the ledger step');
  assert.equal(QS.questStatus(book, ws, 'the_ford_road', ctx(ws)), 'active');
});

test('#267 the ledger picked up before the quest asked for it: the quest is ready to hand in at once', () => {
  const ws = createWorldState({ seed: 8 });
  done(ws, 'silent_bell', 'tracks_by_the_river');
  // before the quest is taken the ledger lies about as a loose quest item; picking it up is remembered
  assert.ok(QS.looseObjects(book, ws).some(o => o.object === 'bandit_ledger'));
  QS.notify(book, ws, { t: 'take', object: 'bandit_ledger', player: 'b' });
  assert.ok(!QS.looseObjects(book, ws).some(o => o.object === 'bandit_ledger'), 'taken: no longer lying about');
  assert.deepEqual(QS.history(ws).heroes.b.took, ['bandit_ledger']);
  QS.notify(book, ws, { t: 'death', def: 'bandit_chief', camp: 'bandit_camp', by: ['b'] });
  const r = QS.accept(book, ws, 'the_ford_road', ctx(ws));
  assert.ok(r.ok);
  assert.equal(QS.questStatus(book, ws, 'the_ford_road', ctx(ws)), 'ready');
  assert.ok(r.events.some(e => e.t === 'quest-ready'));
});

test('#267 a place visited before: the reach step finishes as it starts; a collect step counts the items already found', () => {
  const ws = createWorldState({ seed: 9 });
  done(ws, 'silent_bell');
  const bank = book.places.riverbank;
  QS.notify(book, ws, { t: 'reach', at: [bank.at[0] + 1, bank.at[1]], player: 'a' });
  QS.notify(book, ws, { t: 'reach', at: [bank.at[0] + 500, bank.at[1]], player: 'a' });   // far off: nothing
  assert.deepEqual(QS.history(ws).places, ['riverbank']);
  // two of the miller's three sacks picked up first
  QS.notify(book, ws, { t: 'take', object: 'tansy_sack_1', player: 'a' });
  QS.notify(book, ws, { t: 'take', object: 'tansy_sack_3', player: 'a' });
  const t = QS.accept(book, ws, 'tracks_by_the_river', ctx(ws));
  assert.ok(t.ok);
  assert.equal(ws.quests.tracks_by_the_river.step, 1, 'the riverbank was already reached: on to the satchel');
  const m = QS.accept(book, ws, 'the_millers_sacks', ctx(ws));
  assert.ok(m.ok);
  assert.equal(QS.progressText(book, ws, 'the_millers_sacks'), '2/3');
  assert.ok(m.events.some(e => e.t === 'quest-count' && e.early));
  QS.notify(book, ws, { t: 'take', object: 'tansy_sack_2', player: 'a' });
  assert.equal(ws.quests.the_millers_sacks.step, 1, 'the third sack finishes the step');
});

test('#267 a camp cleared before the history began still counts its named foe; packs never count early', () => {
  const ws = createWorldState({ seed: 10 });
  done(ws, 'silent_bell', 'tracks_by_the_river');
  clearCamp(ws, 'bandit_camp', 100);                               // an older world: the camp was cleared, no history
  assert.ok(QS.accept(book, ws, 'the_ford_road', ctx(ws)).ok);
  assert.equal(ws.quests.the_ford_road.step, 1);
  // "kill 6 wolves": wolves killed before the quest don't count (or every hunting quest would start finished)
  for (let i = 0; i < 9; i++) QS.notify(book, ws, { t: 'death', def: 'vale_wolf', by: ['a'] });
  assert.equal(QS.history(ws).kills.vale_wolf, 9);
  assert.ok(QS.accept(book, ws, 'wolves_at_the_fold', ctx(ws, 'a', 1)).ok);
  assert.equal(QS.progressText(book, ws, 'wolves_at_the_fold'), 'Vale Wolves: 0/6');
  assert.equal(QS.earlyTarget({ count: 6 }), false);
  assert.equal(QS.earlyTarget({ count: 6, early: true }), true);
  // a foe that fell with no hero near is not anyone's deed
  QS.notify(book, ws, { t: 'death', def: 'rook_varrow', by: [] });
  assert.equal(QS.history(ws).kills.rook_varrow, undefined);
});

test('#267 the history survives a world save and load', () => {
  const ws = createWorldState({ seed: 11 });
  QS.notify(book, ws, { t: 'death', def: 'bandit_chief', camp: 'bandit_camp', by: ['a'] });
  QS.notify(book, ws, { t: 'take', object: 'bandit_ledger', player: 'a' });
  const back = fromJSON(toJSON(ws));
  assert.deepEqual(back.history, ws.history);
  done(back, 'silent_bell', 'tracks_by_the_river');
  assert.ok(QS.accept(book, back, 'the_ford_road', ctx(back)).ok);
  assert.equal(QS.questStatus(book, back, 'the_ford_road', ctx(back)), 'ready');
});
