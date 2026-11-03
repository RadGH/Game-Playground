import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceToSample } from '../../tools/chibi25-measure.mjs';

test('clipping samples advance to their actual clip time in bounded actor updates', () => {
  const steps = [];
  advanceToSample({ update: dt => steps.push(dt) }, 0.437);
  assert.ok(steps.length > 1);
  assert.ok(steps.every(dt => dt > 0 && dt <= 0.08));
  assert.ok(Math.abs(steps.reduce((sum, dt) => sum + dt, 0) - 0.437) < 1e-10);
});
