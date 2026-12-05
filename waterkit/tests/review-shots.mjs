// Water Kit review page in a real browser: desktop (1400×820) and phone (390×844). Every view, every style (desktop),
// rain on and off, still and flowing, each quality; zero console errors, nothing wider than the screen, no browser
// tooltips, no shader built after the page showed (a style switch is uniforms only), frame time per view (frames not
// capped at 60, so the numbers mean something). LOOK at the pictures.
//   node waterkit/tests/review-shots.mjs [--base http://localhost:8401] [--devices desktop,phone] [--styles 0]
//   → waterkit/shots/<device>-<what>.png + waterkit/shots/frames/review.json
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), devs = arg('devices', 'desktop,phone').split(','), doStyles = arg('styles', '1') !== '0';
const OUT = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(OUT + 'frames', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const errors = [], report = {};
const VIEWS = ['overview', 'lake', 'river', 'ford', 'sea', 'pond', 'puddles'];
const frames = page => page.evaluate(() => new Promise(res => {
  const ms = []; let last = performance.now(); const end = last + 3000;
  const loop = now => { ms.push(now - last); last = now; if (now < end) requestAnimationFrame(loop); else { ms.sort((a, b) => a - b); res({ median: +ms[Math.floor(ms.length / 2)].toFixed(2), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(2) }); } };
  requestAnimationFrame(loop);
}));
for (const [dev, cfg] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const ctx = await browser.newContext(cfg), page = await ctx.newPage(), R = report[dev] = { views: {}, styles: {} };
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 300)}`); });
  await page.goto(`${base}/waterkit/`);
  await page.waitForFunction(() => window.__wk?.ready, null, { timeout: 180000 });
  await page.waitForTimeout(1200);
  const p0 = await page.evaluate(() => window.__wk.stats().programs);
  const names0 = await page.evaluate(() => window.__wk.renderer.info.programs.map(p => p.name + '|' + p.cacheKey));
  for (const v of VIEWS) {
    await page.evaluate(v => window.__wk.set({ view: v }), v);
    await page.waitForTimeout(700);
    R.views[v] = await frames(page);
    await page.screenshot({ path: `${OUT}${dev}-${v}.png` });
  }
  // rain on the river and the lake, then still water
  await page.evaluate(() => window.__wk.set({ rain: 'heavy', view: 'river' })); await page.waitForTimeout(2500);
  R.rain = await frames(page); await page.screenshot({ path: `${OUT}${dev}-river-rain.png` });
  await page.evaluate(() => window.__wk.set({ view: 'lake' })); await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}${dev}-lake-rain.png` });
  await page.evaluate(() => window.__wk.set({ rain: 'off', flow: false, view: 'ford' })); await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}${dev}-ford-still.png` });
  await page.evaluate(() => window.__wk.set({ flow: true }));
  // a splash: tap the middle of the pond view
  await page.evaluate(() => window.__wk.set({ view: 'pond' })); await page.waitForTimeout(400);
  const box = await page.locator('#stage canvas').boundingBox();
  if (dev === 'phone') await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(180); await page.screenshot({ path: `${OUT}${dev}-splash.png` });
  R.splashes = await page.evaluate(() => window.__wk.view.stats().splashes);
  if (!R.splashes) errors.push(`${dev}: a tap on the pond threw no splash`);
  // the four shader styles: a picture of the river, the lake and the sea each, and the frame time per style
  R.looks = {};
  for (const look of ['realistic', 'cartoon', 'pixel', 'clear']) {
    R.looks[look] = {};
    for (const v of ['river', 'lake', 'sea', 'overview']) {
      await page.evaluate(([look, v]) => window.__wk.set({ look, view: v }), [look, v]); await page.waitForTimeout(600);
      R.looks[look][v] = await frames(page);
      if (v !== 'overview') await page.screenshot({ path: `${OUT}${dev}-look-${look}-${v}.png` });
    }
  }
  await page.evaluate(() => window.__wk.set({ look: 'realistic' }));
  // waves: rolling on the lake; the mirror (desktop High only — a phone falls back to the sky colour)
  await page.evaluate(() => window.__wk.set({ waves: 'rolling', view: 'lake' })); await page.waitForTimeout(800);
  R.rolling = await frames(page); await page.screenshot({ path: `${OUT}${dev}-waves-rolling.png` });
  await page.evaluate(() => window.__wk.set({ waves: 'style', reflections: 'mirror', view: 'lake' })); await page.waitForTimeout(800);
  R.mirror = await frames(page); await page.screenshot({ path: `${OUT}${dev}-mirror-lake.png` });
  await page.evaluate(() => window.__wk.set({ view: 'pond' })); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}${dev}-mirror-pond.png` });
  await page.evaluate(() => window.__wk.set({ reflections: 'sky' }));
  if (dev === 'desktop' && doStyles) {
    const all = await page.evaluate(() => [...document.querySelectorAll('#styles button')].map(b => [b.dataset.kind, b.dataset.style]));
    const seen = new Set();
    for (const [k, s] of all) {
      if (seen.has(s)) continue; seen.add(s);
      await page.evaluate(([k, s]) => window.__wk.set({ styles: { [k]: s } }), [k, s]);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${OUT}style-${k}-${s}.png` });
      R.styles[s] = await page.evaluate(() => window.__wk.stats());
    }
  }
  R.newPrograms = (await page.evaluate(() => window.__wk.stats().programs)) - p0;
  if (R.newPrograms > 0) {
    const late = await page.evaluate(n0 => window.__wk.renderer.info.programs.map(p => p.name + '|' + p.cacheKey).filter(k => !n0.includes(k)).map(k => k.slice(0, 120)), names0);
    errors.push(`${dev}: ${R.newPrograms} shaders built after the page showed: ${late.join(' ; ')}`);
  }
  for (const ql of ['low', 'medium', 'high']) {
    await page.evaluate(ql => window.__wk.set({ quality: ql, view: 'river' }), ql); await page.waitForTimeout(800);
    R['q-' + ql] = await frames(page);
    await page.screenshot({ path: `${OUT}${dev}-quality-${ql}.png` });
  }
  const lay = await page.evaluate(() => ({ docW: document.documentElement.scrollWidth, titled: document.querySelectorAll('[title]').length }));
  if (lay.docW > cfg.viewport.width + 1) errors.push(`${dev}: page ${lay.docW} px wide`);
  if (lay.titled) errors.push(`${dev}: ${lay.titled} browser tooltips`);
  if (dev === 'phone') { await page.evaluate(() => document.querySelector('#styles').scrollIntoView()); await page.screenshot({ path: `${OUT}phone-panel.png` }); }
  await ctx.close();
}
report.errors = errors;
writeFileSync(OUT + 'frames/review.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify(Object.fromEntries(Object.entries(report).filter(([k]) => k !== 'errors').map(([d, r]) => [d, { views: r.views, looks: r.looks, rolling: r.rolling, mirror: r.mirror, rain: r.rain, low: r['q-low'], medium: r['q-medium'], high: r['q-high'], newPrograms: r.newPrograms }])), null, 1));
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();
process.exit(errors.length ? 1 : 0);
