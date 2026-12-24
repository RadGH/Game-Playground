// Every level in data/levels.json: sound data, unsolved at the start, its listed answer works, a bot can finish it
// from the start with small moves, and it cannot be finished by doing nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate, stepCharges, canMove, canFlip, canTune } from '../js/rules/field.js';
import { flatten, levelProblems, startState, answerState, openLevels, nextUnsolved } from '../js/rules/levels.js';
import { solveAny, solveShare, need } from '../tools/solver.mjs';

const book = JSON.parse(readFileSync(new URL('../data/levels.json', import.meta.url), 'utf8'));
const levels = flatten(book);

test('the book: one full chapter of 6-8 levels, unique ids, numbered', () => {
  assert.ok(book.chapters[0].levels.length >= 6 && book.chapters[0].levels.length <= 8);
  assert.equal(new Set(levels.map(l => l.id)).size, levels.length);
  assert.deepEqual(levels.filter(l => l.chapter === book.chapters[0].id).map(l => l.no), levels.map((_, i) => i + 1).slice(0, book.chapters[0].levels.length));
  for (const l of levels) assert.equal(l.hint.length <= 60, true, `${l.id}: the hint is one short line`);
});

for (const lv of levels) {
  test(`${lv.id}: valid, unsolved at the start, answer works, bot finishes it, idling does not`, () => {
    assert.deepEqual(levelProblems(lv), []);
    // (where the water beats — chapter 3 — "solved" means every target content together for a second somewhere in the beat: tools/solver.mjs need)
    assert.ok(need(lv, startState(lv), undefined, { span: 0.25 }) > 0, 'something to do at the start');
    assert.equal(need(lv, answerState(lv)), 0, 'the listed answer solves it');
    assert.ok(lv.sources.some(s => canMove(s) || canFlip(s) || canTune(s) || (s.hues || []).length > 1), 'something to move, turn, tune or colour');
    const bot = solveAny(lv, startState(lv), { tries: 8 });
    assert.ok(bot.solved, 'the bot reaches a solved state from the start');
    // idle: the start state held for a minute never fills every target
    const charges = lv.targets.map(() => 0), idle = startState(lv); let solved = false;
    for (let t = 0; t < 1200 && !solved; t++) { idle.t = t * 0.05; solved = stepCharges(charges, evaluate(lv, idle), 0.05); }
    assert.equal(solved, false);
  });
}

test('difficulty grows: the first level is the easiest, the finale among the hardest', () => {
  const share = levels.map(l => solveShare(l, startState(l), { samples: 3000 }));
  assert.ok(share[0] > 0.2, `level 1 is forgiving (${share[0]})`);
  assert.ok(share[0] >= Math.max(...share.slice(1).filter((_, i) => !['turnabout', 'out-of-tune', 'either-or'].includes(levels[i + 1].id))), 'nothing after level 1 is easier, bar the tap-only teaching levels');
  const last = share[share.length - 1];
  assert.ok(last < 0.02 && last > 0.0005, `the finale is hard but fair (${last})`);
  assert.ok(share.every(s => s > 0.0005), 'no level is a needle in a haystack');
});

test('two levels are open at a time, so one can be skipped', () => {
  const ids = levels.map(l => l.id);
  assert.deepEqual([...openLevels(levels, [])], ids.slice(0, 2));
  assert.deepEqual([...openLevels(levels, [ids[0]])], ids.slice(0, 3));
  assert.deepEqual([...openLevels(levels, [ids[1]])], [ids[0], ids[1], ids[2]]);
  assert.equal(openLevels(levels, ids).size, ids.length);
  assert.equal(nextUnsolved(levels, [ids[0], ids[2]]).id, ids[1]);
  assert.equal(nextUnsolved(levels, ids).id, ids[ids.length - 1]);
});
