// The pixel pass's decisions (PLAN §5.3, js/client/render/view-maths.js + data/palettes.json): every cell the same size
// on every device, ~216 cells across the short side, the slide maths, the world-tied dither, the night twins and the
// reserved light colours, and the brightness guard (rule 87).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pixelLayout, slideUv, ditherIndex, nightPalette, hexRgb, safeColour, mixHex } from '../../js/client/render/view-maths.js';
import { PALETTES } from '../../../../biome-styles/js/shared-style/maths.js';

const PAL = JSON.parse(readFileSync(new URL('../../data/palettes.json', import.meta.url), 'utf8'));
const DEVICES = [[390, 844, 3], [844, 390, 3], [360, 780, 2], [414, 896, 2], [1366, 768, 1], [1920, 1080, 1], [2560, 1440, 1], [768, 1024, 2]];

test('pixel layout: whole cells, ~216 across the short side, covers the screen', () => {
  for (const [w, h, d] of DEVICES) {
    const L = pixelLayout({ cssW: w, cssH: h, dpr: d, cellsShort: 216 });
    const devW = Math.round(w * d), devH = Math.round(h * d);
    assert.ok(Number.isInteger(L.pix) && L.pix >= 2, `${w}×${h}: pix ${L.pix}`);
    assert.equal(L.devW, L.lowW * L.pix); assert.equal(L.devH, L.lowH * L.pix);
    assert.ok(L.devW >= devW && L.devW - devW < L.pix, 'covers, hangs < 1 cell');
    assert.ok(L.devH >= devH && L.devH - devH < L.pix);
    const short = Math.min(L.lowW, L.lowH);
    assert.ok(short >= 216 * 0.8 && short <= 216 * 1.34, `${w}×${h}@${d}: ${short} cells`);
  }
});

test('Settings Chunky / Normal / Fine change the cell count, never below 2 device pixels', () => {
  const a = pixelLayout({ cssW: 390, cssH: 844, dpr: 3, cellsShort: 180 }), b = pixelLayout({ cssW: 390, cssH: 844, dpr: 3, cellsShort: 270 });
  assert.ok(a.pix > b.pix);
  assert.equal(pixelLayout({ cssW: 390, cssH: 844, dpr: 1, cellsShort: 270 }).pix, 2);
});

test('slide: no leftover samples the picture inside its margin; a full cell moves exactly one texel', () => {
  const low = 200;
  assert.equal(slideUv(0, low, 0), 1 / 202);
  assert.equal(slideUv(1, low, 0), 201 / 202);
  assert.ok(Math.abs((slideUv(0.5, low, 0.5) - slideUv(0.5, low, -0.5)) * 202 - 1) < 1e-9);
  // the leftover never leaves the one-cell margin
  for (const s of [-0.5, 0.5]) { assert.ok(slideUv(0, low, s) >= 0); assert.ok(slideUv(1, low, s) <= 1); }
});

test('dither is tied to the world: stepping the camera one cell steps the pattern with it', () => {
  for (let sr = -9; sr < 9; sr++) for (let tx = 0; tx < 12; tx++) {
    assert.deepEqual(ditherIndex(tx, 5, sr, 3), ditherIndex(tx - 1, 5, sr + 1, 3));
    assert.deepEqual(ditherIndex(4, tx, 2, sr), ditherIndex(4, tx + 1, 2, sr - 1));
  }
});

test('palettes.json: day = Vale 32 in order, 32 night twins, 4 reserved lights the world never gets', () => {
  assert.deepEqual(PAL.day.colours, PALETTES.vale32.colours);
  assert.equal(PAL.night.colours.length, 32);
  for (const h of PAL.night.colours) assert.match(h, /^#[0-9a-f]{6}$/);
  const R = PAL.reserved, res = [R.lamp, R.window, R.moon, R.lightning];
  assert.deepEqual(res.map(h => h.toLowerCase()), ['#ffbe6e', '#ffd890', '#dfe8ff', '#f8fbff']);
  for (const h of res) { assert.ok(!PAL.day.colours.includes(h)); assert.ok(!PAL.night.colours.includes(h)); }
  assert.ok(R.threshold > 1.5, 'lit surfaces (≈ 1.2 at noon) never reach a reserved colour');
});

test('night twins slide with one number; night is darker and cooler', () => {
  const d = nightPalette(PAL.day.colours, PAL.night.colours, 0), n = nightPalette(PAL.day.colours, PAL.night.colours, 1);
  assert.deepEqual(d, PAL.day.colours.map(hexRgb));
  assert.deepEqual(n, PAL.night.colours.map(hexRgb));
  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const lit = PAL.day.colours.map((h, i) => [hexRgb(h), hexRgb(PAL.night.colours[i])]);
  assert.ok(lit.filter(([a, b]) => lum(b) <= lum(a) + 0.03).length >= 30, 'night twins are not brighter');
  assert.ok(lit.filter(([, b]) => b[2] >= b[0]).length >= 22, 'mostly blue-leaning');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
});

test('brightness guard: NaN and infinity become numbers, capped at 6', () => {
  assert.deepEqual(safeColour([NaN, 0.5, 0.5]), [0, 0.5, 0.5]);
  const c = safeColour([Infinity, Infinity, Infinity]);
  assert.ok(c.every(Number.isFinite));
  assert.ok(Math.abs(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] - 6) < 1e-9);
});
