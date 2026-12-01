// Crowd Kit — browser look: the review page (desktop + phone) and the Fauna Kit "In a biome" view with a herd, sampled
// for a while (closest two animals, any animal inside a trunk), zero console errors. LOOK at the pictures.
//   node crowdkit/tests/look.mjs [--base http://localhost:8401] [--only review|biome] [--biome temperate_deciduous]
//   → crowdkit/shots/*.png (not committed)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', ''), biome = arg('biome', 'temperate_deciduous');
const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], report = {};
const DEV = { desktop: { viewport: { width: 1400, height: 820 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } };

async function open(dev) {
  const page = await (await browser.newContext(DEV[dev])).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text()}`); });
  return page;
}

if (!only || only === 'review') for (const dev of ['desktop', 'phone']) {
  const page = await open(dev);
  for (const demo of ['herd', 'crossing', 'doorway', 'party', 'birds', 'birds-v']) {
    await page.goto(`${base}/crowdkit/?demo=${demo.split('-')[0]}`);
    await page.waitForFunction(() => window.__ck?.ready, null, { timeout: 60000 });
    if (demo === 'party') await page.evaluate(() => window.__ck.walk([[18, 18], [-14, 16], [-10, -12]]));
    if (demo === 'herd') await page.evaluate(() => setTimeout(() => window.__ck.scare(), 3500));
    if (demo === 'birds-v') await page.getByRole('radio', { name: 'V formation' }).click();
    await page.waitForTimeout(demo === 'herd' ? 5000 : 4000);
    await page.screenshot({ path: `${out}review-${dev}-${demo}.png` });
    const r = await page.evaluate(() => ({ stats: window.__ck.stats(), titled: document.querySelectorAll('[title]').length, wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    report[`review-${dev}-${demo}`] = r;
  }
}

if (!only || only === 'biome') {
  const page = await open('desktop');
  await page.goto(`${base}/faunakit/?view=biome&biome=${biome}`);
  await page.waitForFunction(() => window.__fk?.ready && window.__fk.stats().beasts > 0, null, { timeout: 180000 });
  let worst = Infinity, inTrunk = 0;
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(1000);
    const s = await page.evaluate(() => window.__fk.stats().crowd);
    if (s.minGap != null) worst = Math.min(worst, s.minGap); inTrunk += s.inTrunk;
  }
  // look at the herd from close by (high enough not to scare it)
  // (the view's own camera: pick the animal in the "Living here" list — it finds the side clear of trunks)
  const kind = await page.evaluate(() => window.__fk.stats().crowd.kinds[0]);
  await page.getByText(new RegExp('^' + kind.replace('_', ' '), 'i')).first().click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}biome-${biome}.png` });
  const stats = await page.evaluate(() => window.__fk.stats());
  report[`biome-${biome}`] = { beasts: stats.beasts, herds: stats.crowd.herds, obstacles: stats.crowd.obstacles, closestGap: Math.round(worst * 100) / 100, inTrunkSamples: inTrunk, stepMs: stats.crowd.stepMs };
}
console.log(JSON.stringify(report, null, 1));
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();
process.exit(errors.length ? 1 : 0);
