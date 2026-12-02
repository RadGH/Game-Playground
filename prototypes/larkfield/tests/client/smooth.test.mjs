// Steady pixels (PLAN §5.3 day-one test; lessons "camera jitter" rule d). A farmer is simulated at 30 Hz and drawn
// between the last two steps; the camera follows the DRAWN position with 1 − exp(−k·dt), snaps to whole cells and the
// screen pass slides by the leftover. For walk, jog and drive speeds at 30 / 60 / 144 Hz and jittery frame times, a still
// point in the world must move across the screen in steps that change by at most 1 device pixel from frame to frame
// (scaled by the frame's length when frames are uneven). The same run with the slide turned off must FAIL — so the test
// really catches the 1, 1, 2, 1, 2-cell judder Splat Town had.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basis, pixelLayout, cellMetres, createFollow, createZoom, snapSlide, screenOfWorld, worldRayOfScreen, rayPlaneY, ease } from '../../js/client/render/view-maths.js';

const B = basis(50);
const rng = s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)) >>> 0) / 4294967296;

/** Screen x/y (device px) of a still world point, exactly as the GPU shows it: its texel in the (low + 2) picture, slid. */
function screenPx(P, snap, lay, slide = true) {
  const sub = slide ? snap.sub : [0, 0];
  const r = (P[0] * B.R[0] + P[1] * B.R[1] + P[2] * B.R[2]) / snap.cell, u = (P[0] * B.U[0] + P[1] * B.U[1] + P[2] * B.U[2]) / snap.cell;
  const tx = Math.floor(r - snap.sr + lay.lowW / 2 + 1), ty = Math.floor(u - snap.su + lay.lowH / 2 + 1);
  return [(tx + 0.5 - 1 - sub[0]) * lay.pix, (ty + 0.5 - 1 - sub[1]) * lay.pix];
}

function run({ speed, hz, jitter = 0, slide = true, seconds = 6, lay = pixelLayout({ cssW: 390, cssH: 844, dpr: 3 }) }) {
  const R = rng(hz * 977 + speed * 13);
  const cell = cellMetres(18, lay, 50);
  const dir = [Math.SQRT1_2, 0, -Math.SQRT1_2];                 // north-east: both screen axes move
  const follow = createFollow({ lookAhead: 2.5, k: 4 });
  let prev = [0, 0, 0], cur = [0, 0, 0], acc = 0;
  const STEP = 1 / 30, P = [3.21, 0, -7.77];
  const out = [];
  let t = 0;
  while (t < seconds) {
    const dt = jitter ? (1 / hz) * (1 - jitter + R() * 2 * jitter) : 1 / hz;
    t += dt; acc += dt;
    while (acc >= STEP) { acc -= STEP; prev = cur; cur = cur.map((c, i) => c + dir[i] * speed * STEP); }
    const a = acc / STEP, drawn = prev.map((c, i) => c + (cur[i] - c) * a);
    const tgt = follow.step(dt, drawn, dir.map(d => d * speed));
    const snap = snapSlide(tgt, B, cell);
    out.push({ dt, t, px: screenPx(P, snap, lay, slide) });
  }
  return out;
}

/** The worst frame-to-frame change of a still point's screen step, after the camera has settled (first 2.5 s skipped). */
function worst(frames) {
  let w = 0;
  for (let i = 2; i < frames.length; i++) {
    if (frames[i].t < 2.5) continue;
    for (const k of [0, 1]) {
      const d1 = frames[i].px[k] - frames[i - 1].px[k], d0 = frames[i - 1].px[k] - frames[i - 2].px[k];
      const expect = d0 * frames[i].dt / frames[i - 1].dt;    // uneven frames: a step in proportion to the frame's length
      w = Math.max(w, Math.abs(d1 - expect));
    }
  }
  return w;
}

const SPEEDS = { walk: 2.2, jog: 5, drive: 20 };
for (const [name, speed] of Object.entries(SPEEDS)) {
  for (const hz of [30, 60, 144]) {
    test(`steady: ${name} at ${hz} Hz — a still point's step changes ≤ 1 px a frame`, () => {
      const w = worst(run({ speed, hz }));
      assert.ok(w <= 1.0001, `${name} ${hz} Hz: ${w.toFixed(3)} px`);
    });
  }
  test(`steady: ${name} with jittery frames (60 Hz ± 40 %)`, () => {
    const w = worst(run({ speed, hz: 60, jitter: 0.4 }));
    assert.ok(w <= 1.0001, `${name} jitter: ${w.toFixed(3)} px`);
  });
}

test('without the slide the same run judders (the test can fail)', () => {
  const w = worst(run({ speed: 5, hz: 60, slide: false }));
  assert.ok(w >= 2, `snap only: ${w.toFixed(2)} px — expected whole-cell jumps`);
});

test('desktop and landscape phone are steady too', () => {
  for (const lay of [pixelLayout({ cssW: 1366, cssH: 768, dpr: 1 }), pixelLayout({ cssW: 844, cssH: 390, dpr: 3 })]) {
    const w = worst(run({ speed: 5, hz: 60, lay }));
    assert.ok(w <= 1.0001, `${lay.screenW}×${lay.screenH}: ${w.toFixed(3)} px`);
  }
});

test('the follow eases with 1 − exp(−k·dt): the same after one long frame or many short ones', () => {
  const a = createFollow({ lookAhead: 0, k: 4 }), b = createFollow({ lookAhead: 0, k: 4 });
  a.reset([0, 0, 0]); b.reset([0, 0, 0]);
  a.step(0.1, [10, 0, 0]);
  for (let i = 0; i < 10; i++) b.step(0.01, [10, 0, 0]);
  assert.ok(Math.abs(a.target[0] - b.target[0]) < 1e-9);
  assert.ok(Math.abs(a.target[0] - 10 * ease(4, 0.1)) < 1e-9);
});

test('look-ahead leans the way you go and settles back when you stop', () => {
  const f = createFollow({ lookAhead: 2.5, k: 4 });
  f.reset([0, 0, 0]);
  for (let i = 0; i < 300; i++) f.step(1 / 60, [0, 0, 0], [0, 0, -5]);
  assert.ok(f.ahead[1] < -2.3, `ahead ${f.ahead[1]}`);
  for (let i = 0; i < 600; i++) f.step(1 / 60, [0, 0, 0], [0, 0, 0]);
  assert.ok(Math.abs(f.ahead[1]) < 0.05);
});

test('zoom steps ease over ~0.35 s', () => {
  const z = createZoom(18);
  z.set(26);
  let t = 0; while (t < 0.35) { z.step(1 / 60); t += 1 / 60; }
  assert.ok(Math.abs(z.value - 26) / 8 < 0.05, `${z.value}`);
});

test('W is up the screen; picking is the inverse of placing', () => {
  const lay = pixelLayout({ cssW: 390, cssH: 844, dpr: 3 });
  const snap = snapSlide([4.3, 0, -2.1], B, cellMetres(18, lay, 50));
  const here = screenOfWorld([4.3, 0, -2.1], snap, B, lay), north = screenOfWorld([4.3, 0, -3.1], snap, B, lay), east = screenOfWorld([5.3, 0, -2.1], snap, B, lay);
  assert.ok(north[1] < here[1] && Math.abs(north[0] - here[0]) < 1e-6, 'north is up');
  assert.ok(east[0] > here[0], 'east is right');
  assert.ok(Math.abs(here[0] - 195) < 3 && Math.abs(here[1] - 422) < 3, `centre ${here}`);
  const g = rayPlaneY(worldRayOfScreen(120, 300, snap, B, lay), 0), back = screenOfWorld(g, snap, B, lay);
  assert.ok(Math.abs(back[0] - 120) < 1e-6 && Math.abs(back[1] - 300) < 1e-6, `round trip ${back}`);
});

test('every device sees the same ground on its short side', () => {
  for (const [w, h, d] of [[390, 844, 3], [844, 390, 3], [360, 780, 2], [1366, 768, 1], [1920, 1080, 1.25]]) {
    const lay = pixelLayout({ cssW: w, cssH: h, dpr: d }), cell = cellMetres(18, lay, 50);
    const shortM = lay.lowW <= lay.lowH ? lay.lowW * cell : lay.lowH * cell / Math.sin(50 * Math.PI / 180);
    assert.ok(Math.abs(shortM - 18) < 1e-9, `${w}×${h}: ${shortM}`);
  }
});
