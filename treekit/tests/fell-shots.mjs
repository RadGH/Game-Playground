// Tree Kit — V2 felling pictures and frame cost on the review page's Felling view, desktop + phone:
//   • a strip of a grown oak being felled (notch from the front, back cut from behind: it falls toward the camera side)
//   • a strip of the jeep snapping a sapling at 40 km/h, and the jeep stopped dead by a grown oak at 60 km/h
//   • frame times while a tree falls (the start of a fall must not freeze a frame), console errors
//   node treekit/tests/fell-shots.mjs [--base http://localhost:8401]   → test-results/treekit/fell/   (takes the heavy-job lock)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const out = fileURLToPath(new URL('../../test-results/treekit/fell/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], report = {};

/** Frames at times (s) after `start` runs; returns jpeg buffers. Also the frame times over the whole run. */
async function film(page, start, times) {
  await page.evaluate(() => { window.__ft = []; let last = performance.now(); const f = t => { window.__ft.push(t - last); last = t; if (window.__ft.length < 2000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await page.evaluate(start);
  const t0 = Date.now(), shots = [];
  for (const t of times) {
    const wait = t * 1000 - (Date.now() - t0); if (wait > 0) await page.waitForTimeout(wait);
    shots.push(await page.screenshot({ type: 'jpeg', quality: 80, clip: await page.locator('#stage').boundingBox() }));
  }
  const ft = await page.evaluate(() => window.__ft.slice(1));
  ft.sort((a, b) => a - b);
  return { shots, frames: { n: ft.length, median: +ft[ft.length >> 1].toFixed(1), p95: +ft[Math.floor(ft.length * 0.95)].toFixed(1), worst: +ft[ft.length - 1].toFixed(1) } };
}
/** Side-by-side strip of jpeg buffers (drawn in the page's own canvas). */
async function strip(page, bufs, w, h, file, labels) {
  const urls = bufs.map(b => 'data:image/jpeg;base64,' + b.toString('base64'));
  const data = await page.evaluate(async ({ urls, w, h, labels }) => {
    const k = Math.min(1, 520 / w), cw = Math.round(w * k), ch = Math.round(h * k);
    const c = document.createElement('canvas'); c.width = cw * urls.length; c.height = ch; const g = c.getContext('2d');
    for (let i = 0; i < urls.length; i++) {
      const im = new Image(); im.src = urls[i]; await im.decode(); g.drawImage(im, i * cw, 0, cw, ch);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(i * cw + 6, 6, 70, 22); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(labels[i], i * cw + 12, 22);
    }
    return c.toDataURL('image/jpeg', 0.85);
  }, { urls, w, h, labels });
  writeFileSync(out + file, Buffer.from(data.split(',')[1], 'base64'));
}

for (const [dev, ctx] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  const page = await (await browser.newContext(ctx)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 200)}`); });
  let stageBox = null;
  const open = async (q, look) => {
    await page.goto(`${base}/treekit/?mode=fell&live=0&${q}`);
    await page.waitForFunction(() => window.__tk?.ready, null, { timeout: 300000 });
    await page.waitForTimeout(1200);
    if (look) await page.evaluate(l => window.__tk.look(l[0], l[1]), look);
    stageBox = await page.locator('#stage').boundingBox();
  };
  // 1) a grown oak felled: notch from the front (+z), back cut from behind → falls toward +z
  await open('tree=oak&size=grown', dev === 'phone' ? [[40, 9, 14], [0, 6, 6]] : [[34, 8, 12], [0, 7, 6]]);
  const times = [0.05, 1.2, 2.2, 3.0, 3.6, 4.2, 5.5, 7.5];
  const fall = await film(page, () => window.__tk.fell.fellNow('front'), times);
  await strip(page, fall.shots, stageBox.width, stageBox.height, `fall-strip-${dev}.jpg`, times.map(t => t.toFixed(1) + ' s'));
  const info = await page.evaluate(() => { const I = window.__tk.fell.info(); return { standing: I.standing, record: I.record, startMs: I.startMs, fxMs: I.fxMs, max: I.max }; });
  report[dev + ' fall'] = { ...fall.frames, startMs: +info.startMs.toFixed(2), record: info.record && { state: info.record.state, lie: info.record.lie, fall: +info.record.fall.toFixed(2) }, swings: info.max };
  await page.screenshot({ path: `${out}after-fall-${dev}.jpg`, type: 'jpeg', quality: 85 });
  // close look at the stump and the trunk lying beside it
  await page.evaluate(() => window.__tk.look([6, 3.2, -5], [0, 0.6, 4]));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}stump-${dev}.jpg`, type: 'jpeg', quality: 85 });
  // 2) the jeep snaps a sapling at 40 km/h
  await page.evaluate(() => window.__tk.fell.set({ flSize: 'sapling', flId: 'oak', flSpeed: 40 }));
  await page.waitForFunction(() => window.__tk?.ready && window.__tk.fell.info()?.standing);
  await page.evaluate(() => window.__tk.look([14, 4, -16], [0, 1, -6]));
  await page.waitForTimeout(500);
  const tc = [0.1, 2.4, 2.9, 3.2, 3.6, 4.4];
  const snap = await film(page, () => window.__tk.fell.drive({ kmh: 40 }), tc);
  await strip(page, snap.shots, stageBox.width, stageBox.height, `car-sapling-strip-${dev}.jpg`, tc.map(t => t.toFixed(1) + ' s'));
  report[dev + ' car → sapling'] = { ...snap.frames, ...(await page.evaluate(() => { const I = window.__tk.fell.info(); return { broken: I.impact?.broken, needed: Math.round(I.needed), energyLeft: Math.round(I.impact?.energyLeft || 0), standing: I.standing }; })) };
  // 3) the jeep into a grown oak at 60 km/h: stops dead
  await page.evaluate(() => window.__tk.fell.set({ flSize: 'grown', flId: 'oak', flSpeed: 60 }));
  await page.waitForFunction(() => window.__tk?.ready && window.__tk.fell.info()?.standing);
  await page.evaluate(() => window.__tk.look([18, 5, -18], [0, 3, -5]));
  const stop = await film(page, () => window.__tk.fell.drive({ kmh: 60 }), [3.0]);
  writeFileSync(`${out}car-oak-${dev}.jpg`, stop.shots[0]);
  report[dev + ' car → grown oak'] = await page.evaluate(() => { const I = window.__tk.fell.info(); return { broken: I.impact?.broken, needed: Math.round(I.needed), standing: I.standing }; });
  await page.context().close();
}
await browser.close();
report.errors = errors;
writeFileSync(out + 'report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
