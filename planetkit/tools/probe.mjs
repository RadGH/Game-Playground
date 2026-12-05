// Planet Kit — one quick look: load the page, wait for the first view, take a picture, print any errors.
//   node planetkit/tools/probe.mjs [--alt 300000] [--pitch -0.3] [--phone] [--hour 16.5] [--out name]
//   or several: --views "350000:-0.5,2:-0.05:18.6" (height:pitch[:hour[:cloud cover]])
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const out = fileURLToPath(new URL('../../test-results/planetkit/', import.meta.url)); mkdirSync(out, { recursive: true });
const phone = process.argv.includes('--phone');
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text().slice(0, 1500)); });
const q = arg('quality', ''), extra = arg('extra', '');
await page.goto(`http://localhost:8401/planetkit/?${q ? 'quality=' + q : ''}${extra ? '&' + extra : ''}`);
try { await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 120000 }); } catch (e) { errors.push('not ready: ' + e.message); }
if (arg('tune')) console.log('tune', JSON.stringify(await page.evaluate(o => window.planetEye.tune(o), JSON.parse(arg('tune')))));
if (arg('ship')) console.log('ship', JSON.stringify(await page.evaluate(o => window.planetEye.ship(o), JSON.parse(arg('ship')))));
if (arg('click')) { await page.click('#' + arg('click')).catch(e => errors.push('click: ' + e.message)); }
const views = (arg('views', '') || `${arg('alt', '')}:${arg('pitch', '')}`).split(',').filter(v => v !== ':');
let k = 0;
for (const v of views.length ? views : [':']) {
  const [alt, pitch, hr, cv] = v.split(':');
  if (alt || pitch || hr || cv) await page.evaluate(o => window.planetEye?.view(o), { ...(alt ? { alt: Number(alt) } : {}), ...(pitch ? { pitch: Number(pitch) } : {}), ...(hr || arg('hour') ? { hour: Number(hr || arg('hour')) } : {}), ...(cv ? { cover: Number(cv) } : {}) });
  await page.evaluate(() => window.planetEye?.settle(60000));
  await page.waitForTimeout(800);
  const f = `${out}${arg('out', 'probe')}${views.length > 1 ? '-' + k++ : ''}.png`;
  await page.screenshot({ path: f });
  console.log(f, JSON.stringify(await page.evaluate(() => { const s = window.planetEye?.state(); return s && { alt: Math.round(s.alt), drawn: s.drawn, tris: s.tris, calls: s.calls, level: s.level, ms: +s.workMs.toFixed(1), settled: s.settled }; })));
  if (process.argv.includes('--measure')) console.log('measure', JSON.stringify(await page.evaluate(() => window.planetEye.measure(3))));
  if (process.argv.includes('--debug')) console.log(JSON.stringify(await page.evaluate(() => window.planetEye.debug())));
}
console.log(errors.length ? errors.join('\n') : 'no errors');
await browser.close();
