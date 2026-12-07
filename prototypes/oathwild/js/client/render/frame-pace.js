// Frame pacing and the automatic graphics tier (P1 2026-12-05 — a friend on a GTX 1070: "when I got into the game it
// was set to Medium graphics, my whole machine got kicked into overdrive. Even on Low my computer was all 'whurrrr'").
// Pure: no DOM, no three.js — tests/rules/frame-pace.test.mjs drives every rule here.
//
//   FPS_CHOICES / SCALE_CHOICES      the Settings → Graphics rows (Frame rate limit, Render scale)
//   capFor({ setting, hidden, focused, covered })   the frame rate to draw at right now (0 = as fast as the screen)
//   createPacer()                    pacer.due(t) on every requestAnimationFrame: true = draw this one (a 144 Hz screen
//                                    with a 60 limit draws every 2nd-3rd callback, 60 a second on average)
//   pixelRatioFor({ quality, dpr, touch, scale, autoScale })   the renderer's pixel ratio
//   gpuHint(renderer name, device)   a starting tier from the graphics chip's name alone
//   tierFromBench({ benchMs, pixels, hint })   the highest tier the measured chip runs at about half load at 60 fps
//   createTierWatch(opts)            in play: steps an automatic pick DOWN when frames stay slow, and once UP when the
//                                    graphics chip has lots of room (only with a GPU timer, only at a loading screen)

export const TIERS = ['low', 'medium', 'high'];
/** Frame rate limit: 0 = Unlimited (as fast as the screen refreshes). */
export const FPS_CHOICES = [30, 60, 120, 0];
export const FPS_DEFAULT = 60;
/** Render scale: 'auto' = the quality's own sharpness; a number = that share of the screen's real pixels. */
export const SCALE_CHOICES = ['auto', 100, 85, 70, 50];

/** Rates while the game is not the thing being looked at (the world keeps running underneath: it is multiplayer). */
export const BACKGROUND_FPS = { hidden: 5, unfocused: 20, covered: 30 };

/** The frame rate to draw at now. `setting` = the player's limit (0 = unlimited). → 0 (no limit) or frames a second. */
export function capFor({ setting = FPS_DEFAULT, hidden = false, focused = true, covered = false } = {}) {
  let fps = Number(setting) > 0 ? Number(setting) : 0;
  const lower = cap => { fps = fps ? Math.min(fps, cap) : cap; };
  if (hidden) lower(BACKGROUND_FPS.hidden);
  if (!focused) lower(BACKGROUND_FPS.unfocused);
  if (covered) lower(BACKGROUND_FPS.covered);
  return fps;
}

/**
 * Skips requestAnimationFrame callbacks so the drawing keeps to `fps` on average. Keeps a schedule (next due time
 * advances by exactly one interval per drawn frame) so a 144 Hz screen at a 60 limit averages 60, not 48 or 72; a
 * callback up to half a screen refresh early counts as on time; after a long gap (a stall, a hidden tab) it starts
 * the schedule again instead of drawing a burst.
 */
export function createPacer({ fps = FPS_DEFAULT } = {}) {
  let next = null, lastT = null, period = 1000 / 60, target = fps;
  return {
    get fps() { return target; },
    /** the screen's own refresh interval as seen so far (ms) */
    get period() { return period; },
    set(f) { if (f !== target) { target = f; next = null; } },
    due(t) {
      if (lastT != null) { const d = t - lastT; if (d > 2 && d < 60) period += (d - period) * 0.1; }
      lastT = t;
      if (!(target > 0)) { next = null; return true; }
      const iv = 1000 / target;
      if (iv <= period * 1.05) { next = null; return true; }    // the limit is at or above the screen's rate
      if (next == null || t - next > iv * 2) { next = t + iv; return true; }
      if (t + period * 0.5 < next) return false;
      next += iv;
      return true;
    },
  };
}

/** Desktop pixel ratio caps per tier (a 150 % / 200 % desktop screen multiplies the pixels drawn 2.25-4×). */
export const DESKTOP_PIXEL = { low: { cap: 1, mul: 0.75 }, medium: { cap: 1, mul: 1 }, high: { cap: 1.5, mul: 1 } };
/** Phones keep the pixel numbers they had (their budget was measured with them): tier × 1.4 on a sharp screen. */
export const PHONE_PIXEL = { low: 0.75, medium: 1, high: 1.5 };

/**
 * The renderer's pixel ratio. `scale` 'auto' = the tier's own (desktop: capped at 1 on Low / Medium, 1.5 on High;
 * phones as before); a number 50-100 = that share of the screen's real pixels (100 = every pixel, the sharpest).
 * `autoScale` (≤ 1) = an automatic step-down's extra cut, only with 'auto'. Never under 0.5.
 */
export function pixelRatioFor({ quality = 'medium', dpr = 1, touch = false, scale = 'auto', autoScale = 1 } = {}) {
  const q = TIERS.includes(quality) ? quality : 'medium';
  dpr = dpr > 0 ? dpr : 1;
  let pr;
  if (scale !== 'auto' && Number(scale) > 0) pr = dpr * Math.min(100, Math.max(25, Number(scale))) / 100;
  else if (touch) pr = Math.min(dpr, PHONE_PIXEL[q] * (dpr > 1 ? 1.4 : 1)) * autoScale;
  else pr = Math.min(dpr, DESKTOP_PIXEL[q].cap) * DESKTOP_PIXEL[q].mul * autoScale;
  return Math.max(0.5, Math.round(pr * 1000) / 1000);
}

/**
 * A starting tier from the graphics chip's name (WEBGL_debug_renderer_info) and the device. Starts LOW and steps up:
 * an unknown desktop chip is Medium, only chips known to be strong are High; software drawing is Low; phones as before.
 * → { tier, why }
 */
export function gpuHint(name = '', { touch = false, cores = 4, bigScreen = false } = {}) {
  const g = String(name || '');
  if (/swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(g)) return { tier: 'low', why: 'software drawing' };
  if (touch) {
    if (/apple/i.test(g) && cores >= 6 && bigScreen) return { tier: 'medium', why: 'recent iPad' };
    if (/adreno \(tm\) [7-9]\d\d|mali-g7[1-9]|mali-g[89]\d|immortalis|xclipse/i.test(g) && bigScreen) return { tier: 'medium', why: 'strong tablet' };
    return { tier: 'low', why: 'phone' };
  }
  // strong: RTX 3060 and up (and every 40 / 50 series), Radeon RX 6700+ / 7000 / 9000, Apple M Pro / Max / Ultra
  if (/rtx\s*(30[6-9]0|40\d0|50\d0)|rtx\s*a[4-6]000|radeon rx\s*(6[7-9]\d0|7\d{3}|9\d{3})|apple m\d (pro|max|ultra)/i.test(g)) return { tier: 'high', why: 'strong graphics card' };
  if (/intel|uhd|iris|hd graphics|mali|adreno|vega \d|radeon\(tm\) graphics|radeon graphics/i.test(g)) return { tier: 'low', why: 'built-in graphics' };
  return { tier: 'medium', why: 'graphics card' };   // GTX 10 / 16 series, RTX 20, older Radeons, plain Apple M, unknown
}

/**
 * What each tier's frame costs on the reference chip (this PC's RTX 3080 Ti, 1920×1080 at pixel ratio 1, the busiest of
 * Larkford / the Vale / a fight; tests/ui/perf-desktop.mjs, README "Runs cooler"), and the reference chip's bench time
 * (render/gpu-bench.js). `pixelShare` = the part of a frame that grows with the pixels drawn (from the 3× pixel runs).
 */
// P2 2026-12-05 (Tabard far LOD): Medium 8.7 -> 7.7, High 11.7 -> 10.4 ms in Larkford (median of the clean runs); Low unchanged
// P3 2026-12-06 (Tree Kit forest LOD, README "Lighter forests"): stable vs now, two runs each, Larkford — Low 3.1 -> 2.7,
// Medium 7.4 -> 5.3-6.2 (townsfolk in view vary), High 9.5 -> 7.1; tierMs scaled by the same factors
// P3b 2026-12-06: Medium 6.0 → 5.2 (Larkford 4.5 median, 5.5 at the busiest of three runs: shadow map every 2nd frame,
// far people culled out of view, the near-detail budget)
export const BENCH_REF = { benchMs: 5.5, tierMs: { low: 3.1, medium: 5.2, high: 7.8 }, pixelShare: 0.4 };
/** Aim: the busiest outdoor place at most ~85 % of a 60-a-second frame on the chip (room left for fights and spells). */
export const BENCH_BUDGET_MS = 14;

/**
 * The tier the measured chip runs within the budget. benchMs = render/gpu-bench.js's time on this chip (null = no
 * measurement); pixels = the screen's drawn pixels at the tier (width × height × pixel ratio²); hint = gpuHint's tier
 * (the bench may lift an unknown chip one step, never more than one step over the hint).
 * → { tier, predicted: { low, medium, high } ms }
 */
export function tierFromBench({ benchMs = null, pixels = 1920 * 1080, hint = 'medium', ref = BENCH_REF, budget = BENCH_BUDGET_MS } = {}) {
  if (!(benchMs > 0)) return { tier: hint === 'high' ? 'medium' : hint, predicted: null };   // no measurement: start a step lower
  const speed = benchMs / ref.benchMs;                                   // 3 = three times slower than the reference
  const px = (1 - ref.pixelShare) + ref.pixelShare * (pixels / (1920 * 1080));
  const predicted = Object.fromEntries(TIERS.map(t => [t, Math.round(ref.tierMs[t] * speed * px * 100) / 100]));
  let tier = 'low';
  for (const t of TIERS) if (predicted[t] <= budget) tier = t;
  const cap = Math.min(TIERS.length - 1, TIERS.indexOf(hint) + 1);
  if (TIERS.indexOf(tier) > cap) tier = TIERS[cap];
  return { tier, predicted };
}

/** How much more the next tier up costs than `quality` (BENCH_REF ratios); Infinity at the top. */
export function upCostFrom(quality, ref = BENCH_REF) {
  const i = TIERS.indexOf(quality);
  return i < 0 || i >= TIERS.length - 1 ? Infinity : ref.tierMs[TIERS[i + 1]] / ref.tierMs[quality];
}

/** The step-down ladder: High → Medium → Low → Low at 75 % pixels (desktop, Render scale Auto only). */
export function ladderDown({ quality, autoScale = 1, touch = false, scale = 'auto' }) {
  if (quality === 'high') return { quality: 'medium', autoScale };
  if (quality === 'medium') return { quality: 'low', autoScale };
  if (!touch && scale === 'auto' && autoScale > 0.75) return { quality: 'low', autoScale: 0.75 };
  return null;
}

/**
 * Watches the frames of an AUTOMATIC graphics pick (the player's own pick is never changed).
 *   watch.sample(dtMs, gpuMs|null, capFps)   every drawn frame; capFps = the limit drawn at (0 = none)
 *   watch.decide(nowS, upCost) → 'down' | 'up' | null (upCost: upCostFrom(the tier now)); watch.changed(nowS) after acting on it (starts a new settle time)
 * Down: frames slower than the limit allows (median interval > 1.25× the limit's and over 22 ms — under ~45 a second)
 * for a 6 s window after 8 s to settle, or the graphics chip busy over 85 % of the limit's frame. Repeats down the
 * ladder with a fresh settle each time.
 * Up (once a session, never after a step down, only with a GPU timer): the next tier's frame — this one's GPU time × upCost
 * (≈ what the next tier costs: Medium ≈ 2.2× Low, High ≈ 1.35× Medium on BENCH_REF) — would still fit in 75 % of the
 * limit's frame, over 20 s (p90).
 */
export function createTierWatch({ settle = 8, window = 6, upWindow = 20, upShare = 0.75, downShare = 0.85, upCost = 2.5 } = {}) {
  let since = null, frames = [], gpus = [], upDone = false, downed = false, lastCap = FPS_DEFAULT;
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const p90 = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length * 0.9)]; };
  return {
    sample(dtMs, gpuMs = null, capFps = FPS_DEFAULT, nowS = 0) {
      if (since == null) since = nowS;
      if (nowS - since < settle) return;
      lastCap = capFps;
      frames.push([nowS, dtMs]);
      if (gpuMs != null && Number.isFinite(gpuMs)) gpus.push([nowS, gpuMs]);
      const keep = nowS - Math.max(window, upWindow);
      while (frames.length && frames[0][0] < keep) frames.shift();
      while (gpus.length && gpus[0][0] < keep) gpus.shift();
    },
    decide(nowS, cost = upCost) {
      if (since == null || nowS - since < settle + window) return null;
      const capMs = 1000 / (lastCap > 0 ? lastCap : 60);
      const recent = frames.filter(f => f[0] >= nowS - window).map(f => f[1]);
      const recentGpu = gpus.filter(f => f[0] >= nowS - window).map(f => f[1]);
      if (recent.length >= 20) {
        const m = med(recent);
        if (m > Math.max(capMs * 1.25, 22)) return 'down';
        if (recentGpu.length >= 20 && med(recentGpu) > capMs * downShare) return 'down';
      }
      if (!upDone && !downed && nowS - since >= settle + upWindow) {
        const g = gpus.filter(f => f[0] >= nowS - upWindow).map(f => f[1]);
        if (g.length >= 60 && p90(g) * cost < capMs * upShare) return 'up';
      }
      return null;
    },
    changed(nowS, dir) { since = nowS; frames = []; gpus = []; if (dir === 'down') downed = true; if (dir === 'up') upDone = true; },
    get state() { return { since, frames: frames.length, gpus: gpus.length, upDone, downed }; },
  };
}
