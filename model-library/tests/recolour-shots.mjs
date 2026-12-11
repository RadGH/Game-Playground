// Model Library Recolours view in a real browser: a few named variants next to their base, desktop + phone, 0 errors,
// no sideways scroll. node model-library/tests/recolour-shots.mjs [--base http://localhost:8401]
// Pictures: test-results/recolour/
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../../test-results/recolour/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const browser = await chromium.launch();
try {
  for (const dev of ['desktop', 'phone']) {
    const ctx = await browser.newContext(dev === 'phone' ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
    const list = dev === 'phone' ? ['rime-wolf', 'moss-zombie'] : ['dusk-wyrm', 'rime-wolf', 'snow-bear', 'frost-goblin', 'moss-zombie', 'gilded-skeleton'];
    for (const id of list) {
      await page.goto(`${base}/model-library/?view=recolours&variant=${id}`);
      await page.waitForFunction(id => { const s = window.modelLibrary?.state()?.recolours; return s?.current === id && s.loaded === 2; }, id, { timeout: 120000 }).catch(() => {});
      const st = await page.evaluate(() => window.modelLibrary.state().recolours);
      check(st?.loaded === 2, `${dev} ${id}: base + variant drawn`);
      const rule = await page.evaluate(() => [...document.querySelectorAll('#rc-info td')].find(td => td.textContent === "Painter's rule")?.nextSibling?.textContent);
      check(/passes/.test(rule || ''), `${dev} ${id}: painter's rule ${rule}`);
      await page.waitForTimeout(1200);
      await page.locator('#rc-stage').screenshot({ path: `${OUT}${dev}-${id}.png` });
    }
    await page.screenshot({ path: `${OUT}${dev}-page.png`, fullPage: dev === 'phone' });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(wide <= 1, `${dev}: no sideways scroll (${wide})`);
    check(errors.length === 0, `${dev}: 0 errors ${errors.slice(0, 5).join(' | ')}`);
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(fails.length ? `${fails.length} failed` : 'all passed');
process.exit(fails.length ? 1 : 0);
