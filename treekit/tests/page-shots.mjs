// Pictures of the Tree Kit page in every view, desktop and phone, with zero console errors (lessons rule 37), and the
// phone layout check (one scroller, nothing wider than the screen: rule 11).
//   node treekit/tests/page-shots.mjs [--base http://localhost:8670] [--tag page] [--only one,gallery,forest] [--devices desktop,phone] [--live 0]   → test-results/treekit/<tag>-*.png
// Run it under `flock /tmp/oathwild-browser.lock` on the VM (one browser at a time).
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8670'), tag = arg('tag', 'page'), only = arg('only', ''), devs = arg('devices', 'desktop,phone'), live = arg('live', '');
const out = fileURLToPath(new URL('../../test-results/treekit/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const report = {};
for (const [dev, ctx] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.split(',').includes(dev)) continue;
  const page = await (await browser.newContext(ctx)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text()}`); });
  for (const [mode, extra] of [['one', '&tree=oak'], ['one', '&tree=ancient_oak'], ['gallery', ''], ['forest', '&wind=storm']]) {
    if (only && !only.split(',').includes(mode)) continue;
    await page.goto(`${base}/treekit/?mode=${mode}${extra}${live ? '&live=' + live : ''}`);
    await page.waitForFunction(() => window.__tk?.ready, null, { timeout: 300000 });
    await page.waitForTimeout(mode === 'forest' ? 2500 : 1200);
    const name = `${tag}-${dev}-${mode}${extra.replace(/[&=]/g, '-')}`;
    await page.screenshot({ path: `${out}${name}.png`, fullPage: dev === 'phone', timeout: 240000 });
    const r = await page.evaluate(() => {
      const wide = [...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > innerWidth + 1 && getComputedStyle(e).position !== 'absolute'; }).map(e => e.className || e.tagName).slice(0, 5);
      const scrollers = [...document.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2; }).map(e => e.className || e.tagName);
      return { stats: window.__tk.stats(), wide, scrollers, titled: document.querySelectorAll('[title]').length };
    });
    report[name] = { calls: r.stats.calls, triangles: r.stats.triangles, height: r.stats.height, wide: r.wide, scrollers: r.scrollers, titled: r.titled };
  }
}
console.log(JSON.stringify(report, null, 1));
console.log('errors', errors.length, errors.slice(0, 6));
await browser.close();
process.exit(errors.length ? 1 : 0);
