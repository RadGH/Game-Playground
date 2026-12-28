// F4: one browser look at the Spell Coverage page (desktop 1366 × 860 + phone 390 × 844): it lists every spell, the
// filters work, one spell of every delivery plays its parts look with 0 errors, no sideways scroll. Pictures in
// avatar-3d/spellkit/shots/coverage/.   node avatar-3d/spellkit/tools/coverage-look.mjs
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const out = 'avatar-3d/spellkit/shots/coverage';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(detail).slice(0, 300)); };
const browser = await chromium.launch();
for (const dev of ['desktop', 'phone']) {
  const ctx = await browser.newContext(dev === 'phone' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\//.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.goto('http://localhost:8401/avatar-3d/spellkit/coverage/');
  await page.waitForFunction(() => window.__coverage?.ready, null, { timeout: 120000 });
  const n = await page.evaluate(() => document.querySelectorAll('.cv-spell').length);
  check(`${dev}: every spell listed`, n === 221, n);
  const pick = await page.evaluate(() => { const by = {}; for (const b of document.querySelectorAll('.cv-spell')) { const id = b.dataset.spell; const d = b.querySelector('.cv-p-delivery')?.textContent; if (d && !by[d]) by[d] = id; } return by; });
  check(`${dev}: every delivery has spells`, Object.keys(pick).length >= 13, Object.keys(pick));
  let k = 0;
  for (const [d, id] of Object.entries(pick)) {
    await page.locator(`.cv-spell[data-spell="${id}"]`).click();
    await page.waitForTimeout(1100);
    if (dev === 'desktop' || k < 4) await page.screenshot({ path: `${out}/${dev}-${String(++k).padStart(2, '0')}-${d.toLowerCase().replace(/\W+/g, '-')}.png` });
    await page.waitForTimeout(500);
  }
  const st = await page.evaluate(() => window.__coverage.state());
  check(`${dev}: each delivery played (one spell each)`, st.played >= Object.keys(pick).length && !st.errors.length, st);
  await page.locator('[data-only="close"]').click(); await page.waitForTimeout(200);
  const close = await page.evaluate(() => document.querySelectorAll('.cv-spell').length);
  check(`${dev}: the close-look filter lists the flagged spells`, close > 0 && close < 221, close);
  await page.screenshot({ path: `${out}/${dev}-close-looks.png`, fullPage: false });
  check(`${dev}: no sideways scroll`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  check(`${dev}: 0 console errors`, errors.length === 0, errors.slice(0, 4));
  await ctx.close();
}
writeFileSync(`${out}/report.json`, JSON.stringify(results, null, 1));
await browser.close();
console.log(`${results.filter(r => r.ok).length}/${results.length} passed`);
process.exit(results.every(r => r.ok) ? 0 : 1);
