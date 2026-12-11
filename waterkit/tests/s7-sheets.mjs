// Water Kit S7 (2026-12-11) — CONTACT SHEETS of every style in every shader look, near and far, desktop and phone: what
// the owner looks at to say which styles look right. One row per style (grouped by kind, labelled), eight pictures a
// row: Realistic / Cartoon / Pixel / Clear, each near (the kind's own view) and far (the same water from ~3.5× as far).
//   node waterkit/tests/s7-sheets.mjs [--base http://localhost:8401] [--devices desktop,phone] [--quality high]
//   → waterkit/shots/s7/tiles/<device>-<style>-<look>-<near|far>.jpg, sheet-<device>.html + sheet-<device>.jpg
// Zero console errors, no shader built after the page showed. Takes the machine-wide heavy-job lock (one browser).
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), devs = arg('devices', 'desktop,phone').split(',');
const OUT = fileURLToPath(new URL('../shots/s7/', import.meta.url)); mkdirSync(OUT + 'tiles', { recursive: true });
const LOOKS = [['realistic', 'Realistic'], ['cartoon', 'Cartoon'], ['pixel', 'Pixel'], ['clear', 'Clear']];
const KIND_LABEL = { river: 'Rivers', lake: 'Lakes', pond: 'Ponds', sea: 'Seas and coasts', puddle: 'Puddles' };
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
const DEV = { desktop: { viewport: { width: 1400, height: 820 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } };
for (const dev of devs) {
  const ctx = await browser.newContext(DEV[dev]), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 300)}`); });
  await page.goto(`${base}/waterkit/?quality=${arg('quality', dev === 'phone' ? 'medium' : 'high')}&sound=0`);
  await page.waitForFunction(() => window.__wk?.ready, null, { timeout: 180000 });
  await page.addStyleTag({ content: '#readout, #loading, .wk-hint, #hint { display: none !important; }' });
  await page.waitForTimeout(1000);
  const p0 = await page.evaluate(() => window.__wk.stats().programs);
  // every style once, in its first kind
  const styles = await page.evaluate(() => { const seen = new Set(), out = []; for (const b of document.querySelectorAll('#styles button')) { if (seen.has(b.dataset.style)) continue; seen.add(b.dataset.style); out.push({ kind: b.dataset.kind, id: b.dataset.style, label: b.textContent.trim() }); } return out; });
  const canvas = page.locator('#stage canvas');
  const rows = [];
  for (const s of styles) {
    await page.evaluate(s => window.__wk.set({ styles: { [s.kind]: s.id } }), s);
    const row = { ...s, tiles: [] };
    for (const [look] of LOOKS) {
      await page.evaluate(look => window.__wk.set({ look, scope: 'all' }), look);
      for (const how of ['near', 'far']) {
        await page.evaluate(([k, how]) => window.__wk.frame(k, how), [s.kind, how]);
        await page.waitForTimeout(how === 'near' ? 450 : 350);
        const f = `tiles/${dev}-${s.id}-${look}-${how}.jpg`;
        await canvas.screenshot({ path: OUT + f, type: 'jpeg', quality: 80 });
        row.tiles.push(f);
      }
    }
    rows.push(row);
    console.log(dev, s.kind, s.id);
  }
  const late = (await page.evaluate(() => window.__wk.stats().programs)) - p0;
  if (late > 0) errors.push(`${dev}: ${late} shaders built after the page showed`);
  await ctx.close();
  // the sheet: a plain page of the tiles, labelled, then one picture of it
  const tw = dev === 'phone' ? 150 : 230, th = dev === 'phone' ? 170 : 135;
  let html = `<!doctype html><meta charset="utf-8"><title>Water Kit styles (${dev})</title><style>
    body { margin: 0; padding: 18px; background: #24303d; color: #f1ead8; font: 14px/1.3 system-ui, sans-serif; }
    h1 { font-size: 22px; margin: 0 0 4px; } p { margin: 0 0 14px; color: #c9c2ad; }
    table { border-collapse: collapse; } th { font-size: 13px; color: #e9d9a8; padding: 4px; text-align: center; }
    td { padding: 3px; vertical-align: middle; } td.l { width: 190px; padding-right: 10px; }
    td.l b { display: block; font-size: 15px; } td.l span { color: #b9c4cf; font-size: 12px; }
    tr.k td { padding: 14px 0 4px; font-size: 17px; color: #9fd6cf; font-weight: 600; border-bottom: 1px solid #4a5a6a; }
    img { width: ${tw}px; height: ${th}px; object-fit: cover; display: block; border-radius: 4px; }
    .ice { color: #bfe3f0; font-weight: 600; }
  </style><h1>Water Kit — every style, every shader look, near and far (${dev === 'phone' ? 'phone, Medium' : 'desktop, High'})</h1>
  <p>${rows.length} styles × 4 looks × near / far. Near = the kind's own view on the review page; far = the same water from about 3.5× as far. New in S7: frozen styles (marked ice).</p>
  <table><tr><th></th>${LOOKS.map(([, L]) => `<th colspan="2">${L}<br><small>near · far</small></th>`).join('')}</tr>`;
  let kind = null;
  for (const r of rows) {
    if (r.kind !== kind) { kind = r.kind; html += `<tr class="k"><td colspan="9">${KIND_LABEL[kind]}</td></tr>`; }
    const ice = /frozen|ice/i.test(r.id);
    html += `<tr><td class="l"><b>${r.label}</b><span>${r.id}${ice ? ' · <em class="ice">ice</em>' : ''}</span></td>${r.tiles.map(t => `<td><img src="${t}"></td>`).join('')}</tr>`;
  }
  html += '</table>';
  writeFileSync(`${OUT}sheet-${dev}.html`, html);
  const sp = await (await browser.newContext({ viewport: { width: 240 + 8 * (tw + 6), height: 600 } })).newPage();
  await sp.goto(`${base}/waterkit/shots/s7/sheet-${dev}.html`);
  await sp.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth));
  await sp.screenshot({ path: `${OUT}sheet-${dev}.jpg`, type: 'jpeg', quality: 82, fullPage: true });
  await sp.context().close();
}
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();
process.exit(errors.length ? 1 : 0);
