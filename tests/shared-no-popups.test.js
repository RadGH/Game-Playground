// game-lint checks each game's own folder, so a browser popup inside shared/ reached every game unseen: the cloud-save
// conflict was a bare confirm() until 2026-11-16 and cost the owner a day of Voidwright. Lessons rule 8.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
const dir = new URL('../shared/', import.meta.url);
test('no shared helper opens a browser alert / confirm / prompt', () => {
  const bad = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '');
      if (/(?<![\w.$])(?:window\.)?(alert|confirm|prompt)\s*\(/.test(code) && !/lint-ok/.test(line)) bad.push(`${f}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(bad, []);
});
