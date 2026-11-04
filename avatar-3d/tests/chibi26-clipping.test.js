import test from 'node:test';
import assert from 'node:assert/strict';
// registers the three.js loader itself (the measuring tool imports three), so plain `npm run test:unit` runs it
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
const { advanceToSample } = await import('../../tools/chibi25-measure.mjs');

test('clipping samples advance to their actual clip time in bounded actor updates', () => {
  const steps = [];
  advanceToSample({ update: dt => steps.push(dt) }, 0.437);
  assert.ok(steps.length > 1);
  assert.ok(steps.every(dt => dt > 0 && dt <= 0.08));
  assert.ok(Math.abs(steps.reduce((sum, dt) => sum + dt, 0) - 0.437) < 1e-10);
});
