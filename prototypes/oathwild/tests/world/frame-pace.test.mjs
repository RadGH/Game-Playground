// node --test prototypes/oathwild/tests/world/frame-pace.test.mjs
// P1 2026-12-05 ("my whole machine got kicked into overdrive … even on Low"): the frame-rate limit, the pixel ratio,
// the starting tier from the chip's name + a measured bench, and the automatic step down / up (js/client/render/frame-pace.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capFor, createPacer, pixelRatioFor, gpuHint, tierFromBench, createTierWatch, ladderDown, upCostFrom, FPS_DEFAULT, FPS_CHOICES, BACKGROUND_FPS } from '../../js/client/render/frame-pace.js';

/** drawn frames a second when rAF fires at `hz` for `sec` seconds with a limit of `fps` (jitter ± j ms) */
function drawnRate(hz, fps, sec = 10, j = 0) {
  const p = createPacer({ fps }); let n = 0, t = 0, seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  while (t < sec * 1000) { if (p.due(t + (rnd() - 0.5) * 2 * j)) n++; t += 1000 / hz; }
  return Math.round(n / sec);
}

test('the limit holds on high-refresh screens, averaging the chosen rate', () => {
  for (const hz of [60, 75, 120, 144, 165, 240]) {
    for (const fps of [30, 60, 120]) {
      const want = Math.min(hz, fps), got = drawnRate(hz, fps, 10, 0.6);
      assert.ok(Math.abs(got - want) <= want * 0.04 + 1, `${hz} Hz at a ${fps} limit drew ${got}/s (want ~${want})`);
    }
  }
});
test('Unlimited draws every screen refresh; a limit at or above the screen rate never skips', () => {
  assert.equal(drawnRate(144, 0), 144);
  assert.equal(drawnRate(60, 60, 10, 1.5), 60);       // jittery 60 Hz callbacks at a 60 limit: none dropped
  assert.equal(drawnRate(120, 120, 10, 1), 120);
});
test('after a long gap the schedule starts again (no burst of catch-up frames)', () => {
  const p = createPacer({ fps: 30 });
  let t = 0; for (let i = 0; i < 60; i++) { p.due(t); t += 1000 / 144; }
  t += 2000;                                              // a hidden tab / a stall
  let drawn = 0; for (let i = 0; i < 10; i++) { if (p.due(t)) drawn++; t += 1000 / 144; }
  assert.ok(drawn <= 2, `drew ${drawn} of 10 callbacks right after the gap`);
});
test('capFor: hidden, unfocused and covered lower the rate; the player limit is the ceiling', () => {
  assert.equal(capFor({}), FPS_DEFAULT);
  assert.equal(capFor({ setting: 0 }), 0);
  assert.equal(capFor({ setting: 0, covered: true }), BACKGROUND_FPS.covered);
  assert.equal(capFor({ setting: 120, focused: false }), BACKGROUND_FPS.unfocused);
  assert.equal(capFor({ setting: 30, covered: true }), 30);
  assert.equal(capFor({ setting: 60, hidden: true, covered: true }), BACKGROUND_FPS.hidden);
  assert.deepEqual(FPS_CHOICES, [30, 60, 120, 0]);
});
test('pixel ratio: desktop Low / Medium capped at 1 on sharp screens, High at 1.5; phones keep their numbers', () => {
  assert.equal(pixelRatioFor({ quality: 'medium', dpr: 2 }), 1);
  assert.equal(pixelRatioFor({ quality: 'medium', dpr: 1.25 }), 1);
  assert.equal(pixelRatioFor({ quality: 'low', dpr: 1 }), 0.75);
  assert.equal(pixelRatioFor({ quality: 'high', dpr: 2 }), 1.5);
  assert.equal(pixelRatioFor({ quality: 'high', dpr: 1 }), 1);
  // phones: exactly what view.js drew before (min(dpr, tier × 1.4))
  assert.equal(pixelRatioFor({ quality: 'low', dpr: 3, touch: true }), 1.05);
  assert.equal(pixelRatioFor({ quality: 'medium', dpr: 2, touch: true }), 1.4);
  // an explicit render scale is a share of the screen's real pixels
  assert.equal(pixelRatioFor({ quality: 'medium', dpr: 2, scale: 50 }), 1);
  assert.equal(pixelRatioFor({ quality: 'high', dpr: 1, scale: 70 }), 0.7);
  assert.equal(pixelRatioFor({ quality: 'low', dpr: 1, autoScale: 0.75 }), 0.563);
  assert.equal(pixelRatioFor({ quality: 'low', dpr: 1, scale: 25 }), 0.5);   // never under half
});
test('gpuHint starts low: only strong cards get High, a GTX 1070 starts on Medium, built-in graphics on Low', () => {
  assert.equal(gpuHint('ANGLE (NVIDIA, NVIDIA GeForce RTX 3080 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)').tier, 'high');
  assert.equal(gpuHint('ANGLE (NVIDIA, NVIDIA GeForce GTX 1070 Direct3D11 vs_5_0 ps_5_0, D3D11)').tier, 'medium');
  assert.equal(gpuHint('ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 Direct3D11)').tier, 'medium');
  assert.equal(gpuHint('ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11)').tier, 'low');
  assert.equal(gpuHint('ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)').tier, 'low');
  assert.equal(gpuHint('ANGLE (AMD, AMD Radeon RX 7800 XT Direct3D11)').tier, 'high');
  assert.equal(gpuHint('Google SwiftShader').tier, 'low');
  assert.equal(gpuHint('Apple GPU', { touch: true }).tier, 'low');
  assert.equal(gpuHint('Apple GPU', { touch: true, cores: 8, bigScreen: true }).tier, 'medium');
});
test('tierFromBench: the reference chip (RTX 3080 Ti) gets High; ~3x slower (a GTX 1070) Low; a big screen costs more', () => {
  assert.equal(tierFromBench({ benchMs: 5.5, hint: 'high' }).tier, 'high');
  const r = tierFromBench({ benchMs: 16.5, hint: 'medium' });
  assert.equal(r.tier, 'low', JSON.stringify(r.predicted));
  assert.ok(r.predicted.medium > 14 && r.predicted.medium < 16.5, 'Medium on a 1070-class chip ~15.6 ms after P3b (P3 ~18, P2 ~23, was ~29): fits a 60-a-second frame, still over the 14 ms budget: the watch may step up');
  assert.equal(tierFromBench({ benchMs: 6.6, hint: 'medium' }).tier, 'high');            // a little slower than the reference: High fits (9.4 ms since P3)
  assert.equal(tierFromBench({ benchMs: 8.5, hint: 'medium' }).tier, 'high');            // ~1.5x slower: High fits since P3 (12.1 ms; was Medium)
  assert.equal(tierFromBench({ benchMs: 11, hint: 'medium' }).tier, 'medium');           // 2x slower: Medium (12 ms), High would be 15.6
  assert.equal(tierFromBench({ benchMs: 6.6, hint: 'medium', pixels: 3840 * 2160 }).tier, 'medium');   // the same chip at 4K: a step lower (Medium 13.7 ms since P3b; was Low)
  assert.equal(tierFromBench({ benchMs: 60, hint: 'medium' }).tier, 'low');
  // the bench lifts the hint at most one step; no bench = a step under the hint
  assert.equal(tierFromBench({ benchMs: 2, hint: 'low' }).tier, 'medium');
  assert.equal(tierFromBench({ benchMs: null, hint: 'high' }).tier, 'medium');
});
test('upCostFrom: Medium costs ~1.7x Low, High ~1.5x Medium (measured), nothing above High', () => {
  assert.ok(Math.abs(upCostFrom('low') - 1.68) < 0.05);    // P3b: Medium 5.2 / Low 3.1 (P3 1.94, P2 2.2, before 2.49)
  assert.ok(Math.abs(upCostFrom('medium') - 1.5) < 0.05);   // High 7.8 / Medium 5.2 (P3 1.3, P2 1.35)
  assert.equal(upCostFrom('high'), Infinity);
});
test('the ladder: High → Medium → Low → Low at 75% (desktop, Auto scale only)', () => {
  assert.deepEqual(ladderDown({ quality: 'high' }), { quality: 'medium', autoScale: 1 });
  assert.deepEqual(ladderDown({ quality: 'low' }), { quality: 'low', autoScale: 0.75 });
  assert.equal(ladderDown({ quality: 'low', autoScale: 0.75 }), null);
  assert.equal(ladderDown({ quality: 'low', touch: true }), null);
  assert.equal(ladderDown({ quality: 'low', scale: 85 }), null);
});
/** feed a watch `sec` seconds of frames at `ms` each (GPU `gpu` ms) */
function feed(w, from, sec, ms, gpu = null, cap = 60) { let t = from; while (t < from + sec) { w.sample(ms, gpu, cap, t); t += ms / 1000; } return t; }
test('the watch steps down when frames stay slow, not while it settles, and again after a fresh settle', () => {
  const w = createTierWatch();
  let t = feed(w, 0, 7, 40);
  assert.equal(w.decide(t), null, 'still settling');
  t = feed(w, t, 8, 40);
  assert.equal(w.decide(t), 'down');
  w.changed(t, 'down');
  assert.equal(w.decide(t + 1), null);
  t = feed(w, t, 15, 17);                                  // smooth now
  assert.equal(w.decide(t), null);
});
test('the watch steps down when the GPU is busy most of the frame even at the limit', () => {
  const w = createTierWatch();
  const t = feed(w, 0, 16, 16.7, 15.5);
  assert.equal(w.decide(t), 'down');
});
test('the watch steps up once, only with a GPU timer, only with lots of room, never after a step down', () => {
  const quiet = createTierWatch();
  let t = feed(quiet, 0, 30, 16.7, 2.5);
  assert.equal(quiet.decide(t), 'up');
  quiet.changed(t, 'up');
  t = feed(quiet, t, 30, 16.7, 2.5);
  assert.equal(quiet.decide(t), null, 'only once');
  const blind = createTierWatch();
  t = feed(blind, 0, 30, 16.7, null);
  assert.equal(blind.decide(t), null, 'no GPU timer: never up');
  const busy = createTierWatch();
  t = feed(busy, 0, 30, 16.7, 6);
  assert.equal(busy.decide(t), null, '6 ms × 2.5 = 15 ms would not fit: stays');
  const nearTop = createTierWatch();
  t = feed(nearTop, 0, 30, 16.7, 2.5);
  assert.equal(nearTop.decide(t, Infinity), null, 'already High: never up');
  const down = createTierWatch();
  t = feed(down, 0, 16, 40); assert.equal(down.decide(t), 'down'); down.changed(t, 'down');
  t = feed(down, t, 30, 16.7, 2);
  assert.equal(down.decide(t), null, 'never up after a step down');
});
