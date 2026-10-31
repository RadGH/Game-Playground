// The soak's arithmetic and its promises. (createSoak itself is exercised through a real page in tests/game.spec.js.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { soakAsked, soakSummary } from '../js/client/soak.js';

test('?soak=1 means 20 minutes, ?mins= shortens it, anything else is a normal game', () => {
  assert.deepEqual(soakAsked('?soak=1'), { mins: 20 });
  assert.deepEqual(soakAsked('?soak=1&mins=0.5'), { mins: 0.5 });
  assert.equal(soakAsked(''), null); assert.equal(soakAsked('?soak=0'), null);
});

test('the summary shows a phone that starts fine and then slows down', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ minute: i + 1, fps: i < 6 ? 58 : 32, p95: i < 6 ? 20 : 40, draws: 120 + i, tris: 200000 + i, worst: 60 + i }));
  const s = soakSummary(rows);
  assert.equal(s.minutes, 12); assert.equal(s.fpsFirst, 58); assert.equal(s.fpsLast, 32); assert.equal(s.fpsLow, 32); assert.equal(s.p95High, 40); assert.equal(s.peakDraws, 131); assert.equal(s.worstFrame, 71);
  assert.deepEqual(soakSummary([]), { minutes: 0 });
});

test('the game never imports a file a blocker would eat, or JSON with import attributes', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  const files = walk(new URL('../js', import.meta.url).pathname);
  for (const f of files) {
    assert.ok(!/\/(beacon|analytics|track|tracker|ads?|telemetry|pixel)\.js$/.test(f), f);
    const src = fs.readFileSync(f, 'utf8');
    assert.ok(!/\swith\s*\{\s*type:/.test(src), `${f} uses import attributes`);
  }
});
