// Biome Styles — the pure maths the shaders mirror (js/shared-style/maths.js): palette match, ordered dither, cel bands, snapping.
//   node --test biome-styles/tests/maths.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PALETTES, paletteList, hexToRgb, srgbToOklab, nearestColour, BAYER4, bayer4, ditherQuantise, bandLevel, snapNdc, snapAxis, lowRes, paletteLab, GLSL_BAND, GLSL_BAYER, GLSL_SNAP, GLSL_OKLAB } from '../js/shared-style/maths.js';

test('palettes: the sizes they say, valid colours, no repeats', () => {
  assert.equal(PALETTES.vale32.colours.length, 32);
  assert.equal(PALETTES.dusk16.colours.length, 16);
  assert.equal(PALETTES.moss4.colours.length, 4);
  for (const { id } of paletteList()) {
    const c = PALETTES[id].colours;
    for (const h of c) assert.match(h, /^#[0-9a-f]{6}$/);
    assert.equal(new Set(c).size, c.length, `${id} repeats a colour`);
  }
});

test('nearest colour: a palette colour maps to itself, and the match is by look (OKLab), not raw RGB', () => {
  for (const { id } of paletteList()) PALETTES[id].colours.forEach((h, i) => assert.equal(nearestColour(hexToRgb(h), PALETTES[id].colours), i));
  // white goes to the palette's lightest, black to its darkest
  const v = PALETTES.vale32.colours;
  assert.equal(v[nearestColour([1, 1, 1], v)], '#f2efe6');
  assert.equal(v[nearestColour([0, 0, 0], v)], '#0f0d14');
  // a mid green lands on a green, never on a grey of the same brightness
  const g = v[nearestColour([0.35, 0.55, 0.2], v)];
  const [r, gg, b] = hexToRgb(g); assert.ok(gg > r && gg > b, `green matched ${g}`);
  // the OKLab of white is L≈1, a≈b≈0
  const w = srgbToOklab([1, 1, 1]); assert.ok(Math.abs(w[0] - 1) < 1e-3 && Math.abs(w[1]) < 1e-3 && Math.abs(w[2]) < 1e-3);
  // the shader's palette padding repeats the last colour (so a short palette never matches black padding)
  const lab = paletteLab('moss4'); assert.equal(lab.length, 32); assert.deepEqual(lab[31], lab[3]);
});

test('ordered dither: 16 distinct thresholds centred on 0, and a 4×4 tile averages to the true value', () => {
  assert.equal(new Set(BAYER4).size, 16);
  let s = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) s += bayer4(x, y);
  assert.ok(Math.abs(s) < 1e-9);
  assert.equal(bayer4(5, 6), bayer4(1, 2), 'the pattern repeats every 4 pixels (fixed to the grid: it never swims)');
  for (const v of [0.1, 0.33, 0.5, 0.71, 0.9]) for (const L of [2, 4, 32]) {
    let a = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) a += ditherQuantise(v, L, bayer4(x, y));
    assert.ok(Math.abs(a / 16 - v) <= 1 / (L - 1) / 8 + 1e-9, `v ${v} at ${L} levels averages ${a / 16}`);
  }
  assert.equal(ditherQuantise(0.5, 2, 0), 1); assert.equal(ditherQuantise(0, 32), 0); assert.equal(ditherQuantise(1, 32), 1);
});

test('cel bands: flat steps, never down as light rises, hard edges at soft 0', () => {
  for (const n of [2, 3, 4]) {
    const seen = new Set(); let prev = -1;
    for (let l = -0.2; l <= 1.3; l += 0.001) {
      const b = bandLevel(l, n, 0);
      assert.ok(b >= prev - 1e-12, 'monotonic'); prev = b; seen.add(b.toFixed(6));
      assert.ok(b >= 0 && b <= 1);
    }
    assert.equal(seen.size, n, `${n} bands give ${n} levels`);
  }
  // soft edges only blend near the step; the middle of a band is flat
  // three bands: shade below 0.25, the middle band 0.25-0.75, full light above
  assert.equal(bandLevel(0.4, 3, 0.06), 0.5); assert.equal(bandLevel(0.6, 3, 0.06), 0.5);
  assert.equal(bandLevel(0.1, 3, 0.06), 0); assert.equal(bandLevel(0.9, 3, 0.06), 1);
  const e = bandLevel(0.25, 3, 0.06); assert.ok(e > 0 && e < 0.5, 'a soft edge blends right at the step');
});

test('PS1 snapping: on the grid, within half a pixel, and the same grid every frame', () => {
  for (const res of [240, 320]) for (let x = -1; x <= 1; x += 0.0137) {
    const s = snapNdc(x, res), cells = s * res / 2;
    assert.ok(Math.abs(cells - Math.round(cells)) < 1e-9, 'whole pixels');
    assert.ok(Math.abs(s - x) <= 1 / res + 1e-12, 'within half a pixel');
    assert.equal(snapNdc(s, res), s, 'snapping twice changes nothing');
  }
});

test('pixel camera: snapped to whole cells (a still scene keeps its pixels while you pan)', () => {
  const cell = 0.173;
  for (let v = -40; v < 40; v += 0.731) {
    const s = snapAxis(v, cell);
    assert.ok(Math.abs(s / cell - Math.round(s / cell)) < 1e-9);
    assert.ok(Math.abs(s - v) <= cell / 2 + 1e-9);
  }
  // panning by less than half a cell does not move the picture at all
  assert.equal(snapAxis(10 * cell + 0.01, cell), snapAxis(10 * cell - 0.01, cell));
  assert.deepEqual(lowRes(1280, 760, 4), [320, 190]);
  assert.deepEqual(lowRes(1281, 761, 4), [321, 191], 'rounds up: the small picture always covers the screen');
});

test('every pure function has its shader twin', () => {
  assert.match(GLSL_BAND, /float bsBand\(float l, float bands, float soft\)/);
  assert.match(GLSL_BAYER, /float bsBayer4\(vec2 p\)/);
  for (const b of BAYER4) assert.ok(GLSL_BAYER.includes(`v = ${b}.0;`));
  assert.match(GLSL_SNAP, /vec4 bsSnapClip\(vec4 p, vec2 res\)/);
  assert.match(GLSL_OKLAB, /0\.4122214708/);
});
