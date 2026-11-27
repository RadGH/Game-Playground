// The Look setting's data and its stand-in tuning (render/look-presets.js, render/look.js) — plain node, no browser.
// node --test prototypes/oathwild/tests/world/look-presets.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOOK_PRESETS, LOOK_IDS, LOOK_KNOBS, LOOK_EFFECTS, resolveLook, customFrom } from '../../js/client/render/look-presets.js';
import { createLook } from '../../js/client/render/look.js';

const tuningFile = JSON.parse(readFileSync(new URL('../../data/tuning.json', import.meta.url)));
const tuning = Object.fromEntries(Object.entries(tuningFile).filter(([k]) => k !== '_doc').map(([k, v]) => [k, v.value]));

test('five presets, Classic first; every knob reads a real Look tuning number', () => {
  assert.deepEqual(LOOK_IDS, ['classic', 'vivid', 'cinematic', 'moody', 'custom']);
  for (const K of Object.values(LOOK_KNOBS)) assert.equal(typeof tuning[K.of], 'number', `${K.of} is a tuning number`);
  for (const id of LOOK_IDS) for (const k of Object.keys(LOOK_EFFECTS)) assert.ok(k in LOOK_PRESETS[id].fx, `${id} sets ${k}`);
});

test('Classic is today: the stand-in tuning gives back exactly the same numbers', () => {
  const look = createLook({ settings: { look: { id: 'classic' } } });
  const t = look.tuning(tuning);
  for (const [k, v] of Object.entries(tuning)) assert.equal(t[k], v, k);
  const none = createLook({ settings: {} }).tuning(tuning);
  for (const [k, v] of Object.entries(tuning)) assert.equal(none[k], v, `${k} (no setting)`);
});

test('a preset moves the Look numbers by its factors, and only those', () => {
  const look = createLook({ settings: { look: { id: 'moody' } } });
  const t = look.tuning(tuning);
  assert.ok(Math.abs(t.lookExposure - tuning.lookExposure * LOOK_PRESETS.moody.exposure) < 1e-9);
  assert.ok(t.lookCool > tuning.lookCool && t.lookSaturation < tuning.lookSaturation, 'moody: cooler shade, quieter colour');
  assert.equal(t.cameraHeight, tuning.cameraHeight, 'not a Look number: untouched');
  // switching is a number change on the same object (nothing rebuilt)
  look.set({ id: 'vivid' });
  assert.ok(t.lookSaturation > tuning.lookSaturation, 'the same stand-in now reads Vivid');
  look.set({ id: 'classic' });
  assert.equal(t.lookSaturation, tuning.lookSaturation);
});

test('no preset washes out by its numbers (rule 75: no big lift, bloom stays below 0.15)', () => {
  for (const id of LOOK_IDS) {
    const t = createLook({ settings: { look: { id } } }).tuning(tuning);
    assert.ok(t.lookBloom <= 0.15 + 1e-9, `${id} bloom ${t.lookBloom}`);
    assert.ok(t.lookLift <= tuning.lookLift + 1e-9, `${id} lifts the blacks`);
    assert.ok(t.lookExposure <= 1.06, `${id} exposure ${t.lookExposure}`);
  }
});

test('Custom: starts from the look you had, keeps its sliders in range, and the Settings value round-trips JSON', () => {
  const c = customFrom('cinematic');
  assert.equal(c.warm, LOOK_PRESETS.cinematic.warm);
  const r = resolveLook({ id: 'custom', custom: { ...c, exposure: 9, fx: { ...c.fx, rays: -3 } } });
  assert.equal(r.exposure, LOOK_KNOBS.exposure.max, 'clamped');
  assert.equal(r.fx.rays, 0, 'clamped');
  const saved = JSON.parse(JSON.stringify({ look: { id: 'custom', custom: c } }));
  assert.deepEqual(resolveLook(saved.look).warm, LOOK_PRESETS.cinematic.warm);
  assert.equal(resolveLook({ id: 'nonsense' }).id, 'classic');
});
