// Planet Kit — trees while flying slowly (M7c, owner 2026-12-09: "trees still glitch as soon as i start flying even slow …
// they flicker and move when i'm 50ft in the air"). A slow straight flight (12 m/s, the camera's own pace low over the
// trees) at 5, 15, 50 and 250 m over the ground, 10 s each, counting per frame (js/near.js probe):
//   double  trees drawn by two tiers at once outside a 0.8 s handover          (bound: 0)
//   gap     trees of chunks the per-tree tiers own that neither draws (a hole)  (bound: 0)
//   blinks  drawn ↔ not drawn changes per tree per second                       (bound: 0.002)
//   moves   a tree's drawn position changing between frames (real or impostor)  (bound: 0)
//   swaps   tier changes per tree per second (real ↔ impostor ↔ far)            (reported; handovers as you fly)
// Exits 1 when a bound fails. A frame strip per height: test-results/planetkit/m7c/<tag>-<device>-<h>m-strip.png.
//   node planetkit/tools/treefly.mjs <tag> [desk | phone | webkit]
import { chromium, webkit, devices } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const tag = process.argv[2] || 'now', dev = process.argv[3] || 'desk';
const out = 'test-results/planetkit/m7c/'; mkdirSync(out, { recursive: true });
const browser = dev === 'webkit' ? await webkit.launch() : await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctxOpts = dev === 'webkit' ? { ...devices['iPhone 13'] } : dev === 'phone' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } };
const page = await (await browser.newContext(ctxOpts)).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/WebGL|GPU|favicon/.test(m.text())) errs.push(m.text().slice(0, 200)); });
await page.goto('http://localhost:8401/planetkit/' + (process.env.Q || ''));
await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 300000 });
await page.evaluate(() => { document.getElementById('panel')?.classList.add('closed'); window.planetEye.ship({ sunMoves: false }); });
const res = { tag, dev, runs: [], errors: errs };
// nearest tree when real trees and their pictures swap: Low 50 m, otherwise 80 m (it was 10–40 m: the owner's glitch)
const BOUND = { double: 0, gap: 0, blinks: 0.002, moves: 0 };
const SWAP_MIN = dev === 'desk' ? 80 : 50;
let fail = [];
for (const h of [5, 15, 50, 250]) {
  // start over the launch site, flying north-east at h metres over the ground
  await page.evaluate(alt => { const d = window.planetEye.shipPos(); window.planetEye.view({ dir: d, alt, pitch: alt < 30 ? -0.08 : -0.3, heading: 0.8, hour: window.planetEye.hourFor(d), cover: 0.1 }); }, h);
  await page.evaluate(() => window.planetEye.settle(90000)); await page.waitForTimeout(5000);
  await page.evaluate(() => window.planetEye.treeLod({ reset: true, on: true }));
  const fly = page.evaluate(([alt, secs]) => new Promise(res => {
    const E = window.planetEye, t0 = performance.now(), st = E.state(), R = 600000, hd = st.heading;
    const p0 = E.shipPos ? null : null; void p0;
    const start = st.cam.map(v => v / Math.hypot(...st.cam));
    // east / north at the start
    let e = [start[2], 0, -start[0]]; const el = Math.hypot(...e); e = e.map(v => v / el);
    const nn = [start[1] * e[2] - start[2] * e[1], start[2] * e[0] - start[0] * e[2], start[0] * e[1] - start[1] * e[0]];
    const fwd = nn.map((v, i) => v * Math.cos(hd) + e[i] * Math.sin(hd));
    const step = () => {
      const t = (performance.now() - t0) / 1000; if (t > secs) return res();
      const k = 12 * t / R, d = start.map((v, i) => v + fwd[i] * k), l = Math.hypot(...d);
      E.view({ dir: d.map(v => v / l), alt });
      requestAnimationFrame(step);
    };
    step();
  }), [h, 10]);
  const shots = [];
  for (let k = 0; k < 8; k++) { await page.waitForTimeout(1150); const p = `${out}${tag}-${dev}-${h}m-${k}.png`; await page.screenshot({ path: p }); shots.push(p); }
  await fly;
  const p = await page.evaluate(() => window.planetEye.treeLod({ on: false }));
  const m = await page.evaluate(() => window.planetEye.measure(1));
  const run = { h, trees: p.treesPerFrame, double: p.doublePerFrame, gap: p.gapTreesPerFrame, blinks: p.blinksPerTreePerSec, moves: p.treeMoves, maxMoveM: p.maxMoveM, swaps: p.switchesPerTreePerSec, chunkSwaps: p.chunkSwaps, nearestSwapM: p.nearestSwapM, crossfade: p.crossfadePerFrame, farOverNear: p.clumpsOverTreesPerFrame, ms: +m.workMs.toFixed(2) };
  res.runs.push(run); console.log(JSON.stringify(run));
  for (const [k, b] of Object.entries(BOUND)) if (run[k] > b) fail.push(`${h} m: ${k} ${run[k]} > ${b}`);
  if (run.nearestSwapM != null && run.nearestSwapM < SWAP_MIN) fail.push(`${h} m: trees swapped ${run.nearestSwapM} m away (< ${SWAP_MIN})`);
  const imgs = shots.map(s => 'data:image/png;base64,' + readFileSync(s).toString('base64'));
  const strip = await browser.newPage({ viewport: { width: dev === 'desk' ? 2400 : 1600, height: 400 } });
  await strip.setContent(`<body style="margin:0;background:#0b0f14;display:flex;gap:4px;padding:4px;font:600 13px system-ui;color:#eee">${imgs.map((s, i) => `<figure style="margin:0;flex:1;position:relative"><img src="${s}" style="width:100%;display:block"><figcaption style="position:absolute;left:4px;top:4px;text-shadow:0 1px 3px #000">${h} m · ${((i + 1) * 1.15).toFixed(1)} s</figcaption></figure>`).join('')}</body>`);
  await strip.waitForTimeout(300); await strip.screenshot({ path: `${out}${tag}-${dev}-${h}m-strip.png`, fullPage: true }); await strip.close();
}
// the owner's own flight: in the ship on the pad, lift off for 3 s, then the engine at a third for 8 s (chase camera)
{
  await page.evaluate(() => { const E = window.planetEye; E.ship({ mode: 'ship', reset: true, hour: E.hourFor(E.shipPos()) }); });
  await page.evaluate(() => window.planetEye.settle(90000)); await page.waitForTimeout(5000);
  await page.evaluate(() => window.planetEye.treeLod({ reset: true, on: true }));
  await page.evaluate(() => window.planetEye.ship({ controls: { liftHeld: 1 } }));
  const shots = [];
  for (let k = 0; k < 9; k++) {
    if (k === 3) await page.evaluate(() => window.planetEye.ship({ controls: { liftHeld: 0, throttle: 0.33 } }));
    await page.waitForTimeout(1200); const p2 = `${out}${tag}-${dev}-ship-${k}.png`; await page.screenshot({ path: p2 }); shots.push(p2);
  }
  await page.evaluate(() => window.planetEye.ship({ controls: { liftHeld: 0, throttle: 0 } }));
  const p = await page.evaluate(() => window.planetEye.treeLod({ on: false }));
  const run = { h: 'ship', trees: p.treesPerFrame, double: p.doublePerFrame, gap: p.gapTreesPerFrame, blinks: p.blinksPerTreePerSec, moves: p.treeMoves, maxMoveM: p.maxMoveM, swaps: p.switchesPerTreePerSec, chunkSwaps: p.chunkSwaps, nearestSwapM: p.nearestSwapM, crossfade: p.crossfadePerFrame, farOverNear: p.clumpsOverTreesPerFrame };
  res.runs.push(run); console.log(JSON.stringify(run));
  for (const [k, b] of Object.entries(BOUND)) if (run[k] > b) fail.push(`ship: ${k} ${run[k]} > ${b}`);
  if (run.nearestSwapM != null && run.nearestSwapM < SWAP_MIN) fail.push(`ship: trees swapped ${run.nearestSwapM} m away (< ${SWAP_MIN})`);
  const imgs = shots.map(s2 => 'data:image/png;base64,' + readFileSync(s2).toString('base64'));
  const strip = await browser.newPage({ viewport: { width: dev === 'desk' ? 2400 : 1600, height: 400 } });
  await strip.setContent(`<body style="margin:0;background:#0b0f14;display:flex;gap:4px;padding:4px;font:600 13px system-ui;color:#eee">${imgs.map((s2, i) => `<figure style="margin:0;flex:1;position:relative"><img src="${s2}" style="width:100%;display:block"><figcaption style="position:absolute;left:4px;top:4px;text-shadow:0 1px 3px #000">ship · ${((i + 1) * 1.2).toFixed(1)} s</figcaption></figure>`).join('')}</body>`);
  await strip.waitForTimeout(300); await strip.screenshot({ path: `${out}${tag}-${dev}-ship-strip.png`, fullPage: true }); await strip.close();
}
if (errs.length) fail.push('errors: ' + errs.slice(0, 3).join(' | '));
res.fail = fail;
writeFileSync(`${out}${tag}-${dev}.json`, JSON.stringify(res, null, 1));
console.log(fail.length ? 'FAIL ' + fail.join('; ') : 'ok');
await browser.close();
process.exit(fail.length ? 1 : 0);
