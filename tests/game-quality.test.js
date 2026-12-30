// Every game passes the source checks (docs/lessons-from-games.md Part 4; owner 2026-11-11):
//  - tools/game-lint.mjs finds nothing (browser popups and tooltips, JSON import attributes, long decimals,
//    blocked file names, "muster", banned names in data, a path starting with /, a missing What's new),
//  - tools/game-reach.mjs finds no module that no page, worker or server loads, except the reviewed ones in
//    tools/reach-baseline.json, and that list has no stale entry,
//  - every QA-passed game has a screen walk (tests/walk.mjs, run by tools/walk-screens.mjs at publish),
//  - every game README opens with a status block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { join, basename } from 'node:path';
import { lintGame, allGames } from '../tools/game-lint.mjs';
import { reach, baseline } from '../tools/game-reach.mjs';

// Only games that have had their QA pass (tools/qa-passed.json). Owner 2026-11-11: no sweep of every game; each one
// gets its pass the next time it is worked on, then joins the list (the note at the top of its README says so).
const passed = JSON.parse(readFileSync(new URL('../tools/qa-passed.json', import.meta.url), 'utf8')).games;
const games = allGames().filter(g => passed.includes(basename(g)));

for (const g of games) {
  const name = basename(g);
  test(`${name}: game-lint is clean`, () => {
    // (sound-wake, 2026-12-30: older games get it the next time they are published; tools/prepublish-check.sh refuses them until then)
    const found = lintGame(g).filter(f => f.rule !== 'sound-wake');
    assert.deepEqual(found.map(f => `${f.file}:${f.line} [${f.rule}] ${f.text}`), []);
  });
  test(`${name}: every module is loaded by a page, worker or the server`, () => {
    const r = reach(g), ok = baseline()[name] || {};
    assert.deepEqual(r.unreached.filter(f => !ok[f]), [], 'not connected: wire it up, delete it, or add it to tools/reach-baseline.json with the reason');
    const stale = Object.keys(ok).filter(f => !r.unreached.includes(f));
    assert.deepEqual(stale, [], 'tools/reach-baseline.json lists modules that are now loaded or gone: remove them');
  });
  test(`${name}: README opens with a status block`, () => {
    const readme = join(realpathSync(g), 'README.md');
    assert.ok(existsSync(readme), 'no README.md');
    const head = readFileSync(readme, 'utf8').split('\n').slice(0, 25).join('\n');
    for (const field of ['Status', 'Play', 'Next', 'Parked']) assert.match(head, new RegExp(`\\*\\*${field}[^*]*\\*\\*`), `status block is missing **${field}**`);
  });
}

test('every QA-passed game has a screen walk (tests/walk.mjs)', () => {
  const missing = passed.filter(n => !existsSync(join('prototypes', n, 'tests', 'walk.mjs')));
  assert.deepEqual(missing, []);
});

test('the reach baseline names no module that is now loaded or gone', () => {
  const base = baseline(), stale = [];
  for (const [name, files] of Object.entries(base)) {
    if (name.startsWith('_')) continue;
    const r = reach(join('prototypes', name));
    for (const f of Object.keys(files)) if (!r.unreached.includes(f)) stale.push(`${name}/${f}`);
  }
  assert.deepEqual(stale, []);
});
