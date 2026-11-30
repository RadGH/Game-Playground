// The "Use it in another game" example (example.html, only js/kit.js) on desktop and a phone at every quality: zero
// console errors, draw calls / triangles as counted by the browser, nothing wider than the screen.
//   node treekit/tests/example-shots.mjs [--base http://localhost:8401] [--tag example]  → treekit/shots/<tag>-<device>-<q>.png
// Run it under `flock /tmp/oathwild-browser.lock` on the VM (one browser at a time).
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'example');
const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [], report = {};
for (const [dev, ctx] of [['desktop', { viewport: { width: 1280, height: 760 } }], ['phone', { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  for (const q of dev === 'phone' ? ['low'] : ['high', 'medium', 'low']) {
    // a fresh page per shot: a software-drawn 200-tree wood keeps the old page too busy to navigate away from
    const context = await browser.newContext(ctx), page = await context.newPage();
    page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text()}`); });
    await page.goto(`${base}/treekit/example.html?q=${q}`, { timeout: 180000, waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__tkx?.ready, null, { timeout: 300000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}${tag}-${dev}-${q}.png`, timeout: 240000 });
    report[`${dev}-${q}`] = await page.evaluate(() => {
      const s = window.__tkx.stats();
      const wide = [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className || e.tagName).slice(0, 4);
      return { calls: s.calls, triangles: s.triangles, forest: s.forest, wide, titled: document.querySelectorAll('[title]').length };
    });
    await context.close();
  }
}
console.log(JSON.stringify(report, null, 1));
console.log('errors', errors.length, errors.slice(0, 6));
await browser.close();
const bad = errors.length || Object.values(report).some(r => r.wide.length || r.titled);
process.exit(bad ? 1 : 0);
