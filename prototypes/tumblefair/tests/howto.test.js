// Expansion 1 M3 "Learn by doing": every minigame has one short goal line and one short controls line (js/games/howto.js),
// the controls line names only controls the game really shows, and an arena game names every one of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../js/games/index.js';
import { GAMES as METAS } from '../js/games/metas.js';
import { HOWTO } from '../js/games/howto.js';
import { howtoProblems, parseCtl, tokensOf, textLength, fallbackHowto, LIMITS } from '../js/games/howto-kit.js';

test('every minigame has a goal line and a controls line, within the limits, naming only its own controls', () => {
  const bad = [];
  for (const [id, g] of Object.entries(GAMES)) for (const p of howtoProblems(g.meta, HOWTO[id])) bad.push(`${id}: ${p}`);
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('no row for a game that does not exist; the browser metas carry the same controls the check used', () => {
  for (const id of Object.keys(HOWTO)) assert.ok(GAMES[id], `howto.js has a row for unknown game ${id}`);
  for (const id of Object.keys(GAMES)) assert.deepEqual(METAS[id]?.meta.controls, GAMES[id].meta.controls, `${id}: metas.js is stale (node tools/build-metas.mjs)`);
});

test('goal lines are sentences; controls lines are picture + words segments', () => {
  for (const [id, row] of Object.entries(HOWTO)) {
    assert.match(row.goal, /[.!?]$/, `${id}: the goal line ends a sentence`);
    for (const s of parseCtl(row.ctl)) { assert.ok(s.tok, `${id}: "${s.text}" has no control picture`); assert.ok(s.text.length >= 2, `${id}: a control with no words`); }
    assert.ok(!/\b(muster|ember|veil)\b/i.test(row.goal + ' ' + row.ctl), `${id}: banned word`);
  }
});

test('the grammar: tokens, lengths and the checks themselves', () => {
  assert.deepEqual(parseCtl('[stick] walk · [A] grab a bomb'), [{ tok: 'stick', text: 'walk' }, { tok: 'A', text: 'grab a bomb' }]);
  assert.deepEqual(tokensOf('[tap] one · [drag] two'), ['tap', 'drag']);
  assert.equal(textLength('[stick] walk · [A] grab'), 'walk · grab'.length);
  const arena = { kind: 'arena', controls: { stick: true, a: 'Throw' } };
  assert.deepEqual(howtoProblems(arena, { goal: 'Win.', ctl: '[stick] move · [A] throw' }), []);
  assert.ok(howtoProblems(arena, { goal: 'Win.', ctl: '[stick] move' }).some(p => /A button/.test(p)), 'an arena game must mention its A button');
  assert.ok(howtoProblems(arena, { goal: 'Win.', ctl: '[stick] move · [A] throw · [B] dash' }).some(p => /no B button/.test(p)), 'no B on this game');
  assert.ok(howtoProblems({ kind: 'ui' }, { goal: 'Win.', ctl: '[stick] move' }).some(p => /no stick/.test(p)), 'a screen game has no stick');
  assert.ok(howtoProblems({ kind: 'ui' }, { goal: 'x'.repeat(LIMITS.goal + 1), ctl: '[tap] go' }).some(p => /goal line/.test(p)));
  assert.ok(howtoProblems({ kind: 'ui' }, { goal: 'Win.', ctl: '[tap] ' + 'x'.repeat(LIMITS.ctl + 1) }).some(p => /controls line/.test(p)));
  assert.ok(howtoProblems({ kind: 'arena', controls: { stick: false, a: 'Pull' } }, { goal: 'Win.', ctl: '[A] pull' }).length === 0, 'a stick-less arena game');
  // a new game with no row yet still gets a valid line from its meta
  for (const g of Object.values(GAMES)) assert.deepEqual(howtoProblems(g.meta, fallbackHowto(g.meta)).filter(p => !/goal line is/.test(p)), [], g.meta.id);
});
