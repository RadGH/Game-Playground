// Tree Kit S7 (2026-12-11) — CONTACT SHEETS of every species, near and far, desktop and phone: the owner looks at these to
// say which trees look right. Near = One tree at its game detail (Medium, the page's own framing, a person for scale);
// far = the same tree at Low detail (what a game draws far off) from ~5 tree-heights away.
//   node treekit/tests/s7-sheets.mjs [--base http://localhost:8401] [--devices desktop,phone]
//   → treekit/shots/s7/tiles/<device>-<id>-<near|far>.jpg, sheet-<device>.html + sheet-<device>.jpg
// Zero console errors. Takes the machine-wide heavy-job lock (one browser).
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), devs = arg('devices', 'desktop,phone').split(',');
const OUT = fileURLToPath(new URL('../shots/s7/', import.meta.url)); mkdirSync(OUT + 'tiles', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
const DEV = { desktop: { viewport: { width: 1400, height: 820 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } };
// --resheet: only take the sheet pictures again from the saved sheet-<device>.html
if (process.argv.includes('--resheet')) { for (const dev of devs) await shootSheet(dev, dev === 'phone' ? 130 : 200, 5); await browser.close(); process.exit(0); }
for (const dev of devs) {
  const ctx = await browser.newContext(DEV[dev]), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 300)}`); });
  await page.goto(`${base}/treekit/?mode=one&tree=oak&live=0`);
  await page.waitForFunction(() => window.__tk?.ready, null, { timeout: 300000 });
  await page.addStyleTag({ content: '#hint, #hud, #pinbar { display: none !important; }' });
  const list = await page.evaluate(() => Object.entries(window.__tk.species).map(([id, s]) => ({ id, label: s.label, form: s.form })));
  const canvas = page.locator('#stage canvas');
  const cells = [];
  for (const s of list) {
    await page.evaluate(id => window.__tk.show(id, 1), s.id);
    await page.waitForTimeout(700);
    const near = `tiles/${dev}-${s.id}-near.jpg`;
    await canvas.screenshot({ path: OUT + near, type: 'jpeg', quality: 80 });
    await page.evaluate(id => window.__tk.show(id, 2), s.id);
    const h0 = await page.evaluate(() => window.__tk.stats().height || 10), h = Math.max(7, h0);    // (a bush: from at least ~25 m)
    await page.evaluate(h => window.__tk.look([h * 3.6, h * 1.4, h * 3.6], [0, h * 0.45, 0]), h);
    await page.waitForTimeout(500);
    const far = `tiles/${dev}-${s.id}-far.jpg`;
    await canvas.screenshot({ path: OUT + far, type: 'jpeg', quality: 80 });
    cells.push({ ...s, h: h0, near, far });
    console.log(dev, s.id);
  }
  await ctx.close();
  const tw = dev === 'phone' ? 130 : 200, th = dev === 'phone' ? 170 : 150, per = 5;
  let html = `<!doctype html><meta charset="utf-8"><title>Tree Kit species (${dev})</title><style>
    body { margin: 0; padding: 18px; background: #24303d; color: #f1ead8; font: 14px/1.3 system-ui, sans-serif; }
    h1 { font-size: 22px; margin: 0 0 4px; } p { margin: 0 0 14px; color: #c9c2ad; }
    .g { display: grid; grid-template-columns: repeat(${per}, ${tw * 2 + 14}px); gap: 12px; }
    .c { background: #2f3d4c; border-radius: 8px; padding: 6px; } .c b { display: block; font-size: 14px; } .c span { color: #b9c4cf; font-size: 12px; }
    .p { display: flex; gap: 4px; margin-top: 4px; } img { width: ${tw}px; height: ${th}px; object-fit: cover; border-radius: 4px; display: block; }
    .new { color: #e9d9a8; font-weight: 600; }
  </style><h1>Tree Kit — every species, near and far (${dev})</h1>
  <p>${cells.length} species. Left: near, Medium detail, a person beside the trunk for scale. Right: far, Low detail, from about 5 tree-heights away (bushes from ~25 m). New in S7: Krummholz.</p><div class="g">`;
  for (const c of cells) html += `<div class="c"><b>${c.label}${c.id === 'krummholz' ? ' <span class="new">new</span>' : ''}</b><span>${c.id} · ${c.form} · ${c.h.toFixed(1)} m</span><div class="p"><img src="${c.near}"><img src="${c.far}"></div></div>`;
  html += '</div>';
  writeFileSync(`${OUT}sheet-${dev}.html`, html);
  await shootSheet(dev, tw, per);
}
async function shootSheet(dev, tw, per) {
  const sp = await (await browser.newContext({ viewport: { width: 40 + per * (tw * 2 + 26), height: 600 } })).newPage();
  await sp.goto(`${base}/treekit/shots/s7/sheet-${dev}.html`);
  await sp.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth));
  await sp.screenshot({ path: `${OUT}sheet-${dev}.jpg`, type: 'jpeg', quality: 82, fullPage: true });
  await sp.context().close();
}
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();
process.exit(errors.length ? 1 : 0);
