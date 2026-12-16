// T5 (tools overhaul): Sound Lab scenes and waveforms.   node --test sfx/tests/scenes.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCENES, peaksOf, sourceWord } from '../js/scenes.js';

const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url)));
const byId = new Map(catalog.sounds.map(s => [s.id, s]));

test('every scene uses real sounds: loops under it, one-shots on top, in time order, inside its length', () => {
  assert.ok(SCENES.length >= 3);
  for (const sc of SCENES) {
    assert.ok(sc.label && sc.about && sc.length > 2, sc.id);
    for (const b of sc.beds) assert.ok(byId.get(b)?.loop, `${sc.id}: bed ${b} is not a loop`);
    let t0 = 0;
    for (const [t, id, pan = 0] of sc.hits) {
      assert.ok(byId.has(id), `${sc.id}: unknown ${id}`); assert.ok(!byId.get(id).loop, `${sc.id}: ${id} loops`);
      assert.ok(t >= t0 && t < sc.length, `${sc.id}: ${id} at ${t}`); assert.ok(Math.abs(pan) <= 1); t0 = t;
    }
  }
});
test('waveform peaks: min / max per slice, silence stays flat', () => {
  const s = new Float32Array(1000); for (let i = 0; i < 1000; i++) s[i] = i < 500 ? Math.sin(i / 3) * 0.5 : 0;
  const { min, max } = peaksOf(s, 10);
  assert.equal(min.length, 10);
  assert.ok(max[0] > 0.45 && min[0] < -0.45);
  assert.equal(max[9], 0); assert.equal(min[9], 0);
  assert.equal(peaksOf(new Float32Array(0), 4).max.length, 4);
});
test('source tags read as words', () => {
  assert.equal(sourceWord('library'), 'Recording'); assert.equal(sourceWord('synth'), 'Synth'); assert.equal(sourceWord('retro'), 'Retro');
});
