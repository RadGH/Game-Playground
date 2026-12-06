// node --test prototypes/oathwild/tests/world/knife-fan.test.mjs
// Report #271 (owner 2026-12-05: "Fan of Knives should actually create knives that shoot outward"): the spell is drawn
// as a ring of real thrown knives (js/client/render/knife-fan.js) that fly out to the spell's TRUE radius — where the
// server's damage ends — tumbling, and shrink away there. Checked as data and pure flight maths (no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { knifeFlight, spokes } from '../../js/client/render/knife-flight.js';

const VIS = JSON.parse(readFileSync(new URL('../../data/spell-visuals.json', import.meta.url), 'utf8'));
const SPELLS = JSON.parse(readFileSync(new URL('../../data/spells.json', import.meta.url), 'utf8'));
const src = p => readFileSync(new URL('../../js/client/render/' + p, import.meta.url), 'utf8');

test('Fan of Knives throws 8-12 knives, quickly, tumbling, big enough to see', () => {
  const k = VIS.knifeFans.fan_of_knives;
  assert.ok(k.knives >= 8 && k.knives <= 12, `knives ${k.knives}`);
  assert.ok(k.seconds >= 0.15 && k.seconds <= 0.45, `flight ${k.seconds} s`);
  assert.ok(k.spin >= 10, 'they spin');
  assert.ok(k.size >= 1.2, 'drawn bigger than a real knife (lessons rule 80)');
});

test('each knife flies straight out to the true radius, then shrinks away there', () => {
  const R = (SPELLS.fan_of_knives || SPELLS.spells?.fan_of_knives).radius;
  const o = { radius: R, seconds: VIS.knifeFans.fan_of_knives.seconds };
  let last = -1;
  for (let t = 0; t <= o.seconds; t += 0.02) { const f = knifeFlight(t, o); assert.ok(f.d >= last && f.d <= R + 1e-9); last = f.d; }
  assert.ok(Math.abs(knifeFlight(o.seconds, o).d - R) < 1e-6, 'reaches the radius at the end of its flight');
  assert.ok(knifeFlight(o.seconds + 0.06, o).size < 1 && knifeFlight(o.seconds + 0.06, o).d === R, 'shrinks at the rim, never past it');
  assert.ok(knifeFlight(o.seconds + 0.2, o).gone, 'and is gone');
});

test('the spokes cover the whole circle evenly', () => {
  const s = spokes(12, 0.3);
  assert.equal(s.length, 12);
  for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i] - s[i - 1] - Math.PI / 6) < 1e-9);
});

test('wired: fx makes one pooled knife fan, the spell look throws it for knife spells, nothing compiled mid-fight', () => {
  const fx = src('fx.js'), look = src('spell-look.js'), kf = src('knife-fan.js');
  assert.match(fx, /createKnifeFan\(scene/);
  assert.match(fx, /knives\.update\(dt\)/);
  assert.match(look, /fx\.knifeFans\?\.\[spell\]/);
  assert.match(look, /fx\.knives\.fan\(/);
  assert.match(kf, /new THREE\.InstancedMesh\(knifeGeometry\(\)/, 'one instanced draw for every knife');
  assert.match(kf, /setMatrixAt\(0, zero\)/, 'a zero-size copy keeps the shader compiled from load (lessons rule 29)');
  assert.doesNotMatch(kf, /\.dispose\(\)|new THREE\.PointLight/, 'pooled: no materials freed, no lights');
});
