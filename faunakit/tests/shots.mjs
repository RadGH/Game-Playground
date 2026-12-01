// Pictures of the Fauna Kit page (desktop + phone), with zero console errors (lessons rule 37) and the phone layout
// checks (nothing wider than the screen, no title= tooltips: rules 9 and 11). LOOK at them.
//   node faunakit/tests/shots.mjs [--base http://localhost:8401] [--jobs "name~view=birds&mode=perch;…"] [--devices desktop,phone] [--wait 2500]
//   → faunakit/shots/<device>-<name>.png  (*.png are not committed)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), devs = arg('devices', 'desktop,phone').split(','), wait = +arg('wait', '2500');
const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const DEFAULT = 'birds~view=birds;birds-flock~view=birds&mode=flock;critters~view=critters;biome~view=biome&biome=riparian;matrix~view=matrix;camels~view=camels&mode=walk;gaits~view=gaits';
const jobs = arg('jobs', DEFAULT).split(';').map(j => j.split('~'));
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], report = {};
for (const [dev, ctx] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const page = await (await browser.newContext(ctx)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text()}`); });
  for (const [name, qs] of jobs) {
    const t0 = Date.now();
    await page.goto(`${base}/faunakit/?${qs}`);
    await page.waitForFunction(() => window.__fk?.ready, null, { timeout: 180000 });
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${out}${dev}-${name}.png`, fullPage: name === 'matrix' && dev === 'phone' ? false : false });
    const r = await page.evaluate(() => {
      const wide = [...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > innerWidth + 1 && getComputedStyle(e).position !== 'absolute' && !e.closest('.fk-table-wrap') && !e.closest('.fk-bar'); }).map(e => e.className || e.tagName).slice(0, 5);
      return { stats: window.__fk.stats(), fps: window.__fk.fps, wide, titled: document.querySelectorAll('[title]').length, docW: document.documentElement.scrollWidth };
    });
    report[`${dev}-${name}`] = { ms: Date.now() - t0, fps: r.fps, ...r.stats, wide: r.wide.length ? r.wide : undefined, titled: r.titled || undefined, docW: r.docW > (ctx.viewport.width + 1) ? r.docW : undefined };
  }
}
console.log(JSON.stringify(report, null, 1));
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();
process.exit(errors.length ? 1 : 0);
