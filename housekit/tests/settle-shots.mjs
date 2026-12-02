// House Kit — a look at the Settlements tab (2026-12-01): every preset from above on desktop, one lot close up, and the
// farming village on a phone. Uses the dev server (8401). Pictures: test-results/housekit/settle-*.png
//   node housekit/tests/settle-shots.mjs [preset…]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.HK_BASE || 'http://localhost:8401/housekit/';
const OUT = new URL('../../test-results/housekit/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const presets = process.argv.slice(2).length ? process.argv.slice(2) : ['farming-village', 'farmstead', 'market-town', 'frontier-outpost'];
const shots = [
  ...presets.map(p => ({ name: `settle-${p}`, q: `mode=settle&preset=${p}`, vp: { width: 1366, height: 860 } })),
  { name: 'settle-lot-fuel', q: 'mode=settle&preset=farming-village&lot=fuel-station', vp: { width: 1366, height: 860 } },
  { name: 'settle-lot-farmhouse', q: 'mode=settle&preset=farmstead&lot=farmhouse', vp: { width: 1366, height: 860 } },
  { name: 'settle-phone', q: 'mode=settle&preset=farming-village', vp: { width: 390, height: 844 }, mobile: true },
];
const browser = await chromium.launch();
const errors = [];
try {
  for (const s of shots) {
    const ctx = await browser.newContext({ viewport: s.vp, deviceScaleFactor: 1, isMobile: !!s.mobile, hasTouch: !!s.mobile });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${s.name}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${s.name}: ${m.text()}`); });
    await page.goto(BASE + '?' + s.q);
    await page.waitForFunction(() => window.__hk?.ready && window.__hk.settle.plan(), null, { timeout: 60000 });
    await page.waitForTimeout(1200);
    const info = await page.evaluate(() => { const c = window.__hk.settle.checks(); return { ok: c.ok, issues: c.issues.slice(0, 5), scroll: document.documentElement.scrollWidth - innerWidth, check: document.getElementById('scheck').textContent }; });
    console.log(s.name, JSON.stringify(info));
    await page.screenshot({ path: fileURLToPath(new URL(s.name + '.png', OUT)) });
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors');
