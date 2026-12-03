// Pictures of the Vehicle Kit page — every vehicle, trailer and attachment (side view AND top-down: the game's camera),
// the line-up, paint / mud / sockets / "In the world" — desktop + phone, zero console errors, no sideways scroll, no
// title= tooltips. LOOK at them.
//   node vehiclekit/tests/shots.mjs [--base http://localhost:8401] [--only id,id] [--devices desktop,phone]
//   → test-results/vehiclekit/<device>-<name>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), devs = arg('devices', 'desktop,phone').split(',');
const out = fileURLToPath(new URL('../../test-results/vehiclekit/', import.meta.url)); mkdirSync(out, { recursive: true });
const ALL = ['bicycle', 'hatchback', 'pickup', 'jeep', 'boxtruck', 'tractor_red', 'tractor_cab', 'trailer', 'livestock_trailer', 'tiller', 'wide_tiller', 'seeder', 'waterer', 'harvester', 'mower', 'log_grapple', 'snow_plough'];
const only = arg('only', '') ? arg('only').split(',') : ALL;
const jobs = [];
for (const v of only) { jobs.push([`${v}`, `v=${v}&turn=0&spin=0`]); jobs.push([`${v}-top`, `v=${v}&top=1&turn=0&spin=0`]); }
if (!arg('only', '')) {
  jobs.push(['lineup', 'mode=lineup&spin=0'], ['lineup-top', 'mode=lineup&top=1&spin=0'], ['pickup-sockets', 'v=pickup&sockets=1&turn=0&spin=0'],
    ['tractor-sockets', 'v=tractor_red&sockets=1&turn=0&spin=0'], ['pickup-mud-red', 'v=pickup&paint=red&mud=1&turn=0&spin=0'], ['pickup-pixel', 'v=pickup&pixel=1&turn=0&spin=0'],
    ['lineup-pixel-top', 'mode=lineup&top=1&pixel=1&spin=0'], ['bicycle-sockets', 'v=bicycle&sockets=1&turn=0&spin=0']);
}
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], report = {};
for (const [dev, ctx] of [['desktop', { viewport: { width: 1400, height: 860 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const page = await (await browser.newContext(ctx)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text()}`); });
  const mine = dev === 'phone' ? jobs.filter(([n]) => ['pickup', 'tractor_red-top', 'lineup', 'pickup-pixel', 'bicycle'].includes(n) || only !== ALL) : jobs;
  for (const [name, qs] of mine) {
    await page.goto(`${base}/vehiclekit/?${qs}`);
    await page.waitForFunction(() => window.__vk?.ready, null, { timeout: 60000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}${dev}-${name}.png`, fullPage: dev === 'phone' && name === 'pickup' });
    const r = await page.evaluate(() => ({ stats: window.__vk.stats(), titled: document.querySelectorAll('[title]').length, docW: document.documentElement.scrollWidth }));
    report[`${dev}-${name}`] = { textured: r.stats.every(s => s.textured), tris: r.stats.reduce((n, s) => n + s.tris, 0), draws: r.stats.reduce((n, s) => n + s.draws, 0), wide: r.docW > ctx.viewport.width + 1 ? r.docW : undefined, titled: r.titled || undefined };
  }
}
console.log(JSON.stringify(report));
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();
