// Every blur on the face canvas goes through soft() (or blurs ONE finished picture with drawImage). A canvas filter is
// applied draw call by draw call through a layer the size of the clip — the whole 1024² face — so a loop of blurred
// strips (the hairline band, 61 of them) cost ~750 ms per body and froze Oathwild each time a townsperson got their body
// (lag reports #157/#164/#168, 2026-11-27). Measured: 61 blurred strips 754 ms, the same on a small layer blurred once 13 ms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('face.js: every canvas blur draws exactly one finished picture', () => {
  const src = readFileSync(new URL('../js/face.js', import.meta.url), 'utf8');
  const lines = src.split('\n');
  const bad = [];
  lines.forEach((l, i) => {
    if (!/\.filter\s*=\s*`blur/.test(l)) return;
    // the blur, the one drawImage and the restore sit on one line: g.save(); g.filter = …; g.drawImage(…); g.restore();
    if (!/\.filter\s*=\s*`blur\([^`]*\)`;\s*\w+\.drawImage\([^;]*\);\s*\w+\.restore\(\)/.test(l)) bad.push(`face.js:${i + 1}: ${l.trim()}`);
  });
  assert.deepEqual(bad, [], 'a blur filter left on for more than one drawImage (use soft())');
  assert.ok(lines.some(l => /function soft\(/.test(l)), 'soft() helper missing');
});
