// game-lint's sound-wake rule (lessons rule 139): a game that makes its own sound context must hand it to
// shared/audio-wake.js, or an iPhone loses the sound when the player switches apps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ownContexts } from '../tools/game-lint.mjs';

const found = code => { const d = mkdtempSync(join(tmpdir(), 'lint-sound-')); try { mkdirSync(join(d, 'js')); writeFileSync(join(d, 'js', 'a.js'), code); return ownContexts(d).length; } finally { rmSync(d, { recursive: true, force: true }); } };

test('a sound context of its own is found, however it is written', () => {
  assert.equal(found('const ctx = new AudioContext();'), 1);
  assert.equal(found('ctx ||= new (window.AudioContext || window.webkitAudioContext)();'), 1);
  assert.equal(found('const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;\nctx = new AC();'), 1);
});
test('one that uses the helper, an offline one, a mere mention and a reviewed exception are fine', () => {
  assert.equal(found("import { keepAudioAwake } from '../../../shared/audio-wake.js';\nconst ctx = new AudioContext();"), 0);
  assert.equal(found('const o = new OfflineAudioContext(1, 44100, 44100);'), 0);
  assert.equal(found('if (!(window.AudioContext || window.webkitAudioContext)) return;'), 0);
  assert.equal(found('// iPhone: new AudioContext() takes over the sound'), 0);
  assert.equal(found('const ctx = new AudioContext(); // lint-ok: a one-shot test page'), 0);
});
