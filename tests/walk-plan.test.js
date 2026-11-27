// node --test tests/walk-plan.test.js — which screens a publish walks (tools/walk-plan.mjs; owner 2026-11-27: the full
// walk on every publish was slow for rules-only changes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFor } from '../tools/walk-plan.mjs';

const cfg = { screens: [{ name: 'title' }, { name: 'play-classes' }, { name: 'play-loot' }, { name: 'arena-board' }], files: { 'js/client/arena-ui.js': ['arena-board'] } };

test('rules, data, server, docs and tests only: no walk', () => {
  assert.match(planFor(['js/rules/gear-power.js', 'data/loot-tables.json', 'server/arena.js', 'README.md', 'tests/rules/x.test.mjs'], cfg), /^skip/);
});
test('a window file walks only its screens; a walk-file `files` entry claims a file', () => {
  assert.equal(planFor(['js/client/ui/win-classes.js', 'js/rules/a.js'], cfg), 'screens play-classes');
  assert.equal(planFor(['js/client/arena-ui.js', 'css/loot.css'], cfg), 'screens arena-board,play-loot');
});
test('the page shell, rendering, an unclaimed page file or the walk file itself: everything', () => {
  for (const f of ['index.html', 'js/client/main.js', 'js/client/render/arena-draw.js', 'js/client/ui/win-nothing.js', 'tests/walk.mjs']) assert.match(planFor([f], cfg), /^all /, f);
  assert.match(planFor(['js/client/ui/win-classes.js'], null), /^all /);
});
