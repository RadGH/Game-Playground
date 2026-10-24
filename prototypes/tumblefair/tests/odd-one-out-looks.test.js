// Odd One Out, round 12: the odd picture must LOOK different on a phone. The owner's phone showed a 5x5 grid of bees
// that all looked the same (a mirrored bee is the same bee: the Font Awesome bee is drawn from the front). This draws
// the normal picture and the odd one of every generated grid the way the view does (js/games/odd-one-out/view.js
// cellPic: the picture fills 8.8 of a 10 box, CSS turn / scale / mirror about the centre) at the size a 402 px wide
// phone draws that grid, and requires them to differ by at least a quarter of the picture's ink.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { raster, diffShare } from '../js/shared/svg-raster.js';
import { makePuzzles, BASES, KINDS, PAIRS, alike } from '../js/games/odd-one-out/sim.js';
import { ICONS } from '../js/games/odd-one-out/icons.js';

const MIN = 0.25;
/** Picture size in CSS px on a 402 px phone (board 356 px inside its frame, 5 px gaps, 3 px cell border, picture 86%). */
export const picPx = n => Math.round(((356 - 5 * (n - 1)) / n - 6) * 0.86);
const draw = (key, n, o = {}) => { const [w, h, d] = ICONS[key]; return raster(d, w, h, { size: picPx(n), ...o }); };
const oddOpts = P => P.k === 'turn' ? { turn: P.v * P.r } : P.k === 'small' ? { scale: P.v } : P.k === 'flip' ? { flipX: true } : {};
const diffOf = P => diffShare(draw(P.b, P.n), draw(P.x || P.b, P.n, oddOpts(P)));

test('the rasterizer sees a picture and sees a mirror image (sanity)', () => {
  const cat = draw('solid/cat', 5); assert.ok(cat.reduce((a, b) => a + b, 0) > 200, 'the cat has ink');
  assert.equal(diffShare(cat, draw('solid/cat', 5)), 0);
  assert.ok(diffShare(cat, draw('solid/cat', 5, { flipX: true })) > 0.3, 'a mirrored cat is a different picture');
  assert.ok(diffShare(draw('solid/bee', 5), draw('solid/bee', 5, { flipX: true })) < 0.05, 'a mirrored bee is the same bee');
});

test('every generated grid: the odd picture differs from the rest in a way the phone draws (seeds x difficulties)', () => {
  const seen = new Map();
  for (const d of ['easy', 'normal', 'hard']) for (let seed = 1; seed <= 30; seed++) for (const P of makePuzzles(makeRng(seed), d, 40)) {
    const key = [P.b, P.x, P.k, P.v, P.r, P.n].join('|');
    if (seen.has(key)) continue;
    const share = diffOf(P); seen.set(key, share);
    assert.ok(share >= MIN, `${d} seed ${seed}: ${P.k} ${P.v ?? ''} of ${P.b}${P.x ? ' -> ' + P.x : ''} on a ${P.n}x${P.n} differs by only ${(share * 100).toFixed(0)}%`);
  }
  assert.ok(seen.size > 300, 'covered many different grids');
});

test('the TOO_ALIKE table (alike()) is exactly what the drawing says: everything it allows passes, at the biggest grid each difficulty reaches', () => {
  const biggest = { easy: 5, normal: 6, hard: 7 };
  for (const [d, kinds] of Object.entries(KINDS)) for (const [k, v] of kinds) for (const b of BASES) {
    if (k === 'swap') continue;
    if (alike(b, k, v)) continue;
    for (const r of k === 'turn' ? [1, -1] : [1]) {
      const P = { n: biggest[d], b: 'solid/' + b, x: k === 'style' ? 'regular/' + b : undefined, k, v, r };
      const share = diffOf(P);
      assert.ok(share >= MIN, `${d}: ${k} ${v ?? ''} of ${b} is allowed but differs by only ${(share * 100).toFixed(0)}%`);
    }
  }
  for (const [a, b] of PAIRS) for (const n of [5, 7]) {
    assert.ok(diffOf({ n, b: 'solid/' + a, x: 'solid/' + b, k: 'swap' }) >= MIN, `${a} among ${b}`);
    assert.ok(diffOf({ n, b: 'solid/' + b, x: 'solid/' + a, k: 'swap' }) >= MIN, `${b} among ${a}`);
  }
});
