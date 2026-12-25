// A quick look at Cairnhollow in a real browser (one browser at a time: tools/browser-guard.cjs holds the lock).
//   node prototypes/cairnhollow/tests/peek.mjs [--phone] [--play] [--do "js in the page"] [--wait 3] [--shots 1] [--every 2] [--name look] [--steps 0]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'peek'); mkdirSync(OUT, { recursive: true });
const arg = (n, d = null) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d), has = n => process.argv.includes(n);
const phone = has('--phone'), W = phone ? 390 : 1280, H = phone ? 844 : 800, name = arg('--name', 'look');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 1 });
const page = await ctx.newPage(); const errors = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 400)}`); });
page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 800)));
await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/cairnhollow/${arg('--query', '')}`);
try {
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 60000 });
  if (has('--play')) { await page.evaluate(async () => { const A = window.gameEye.app; await A.newValley({ seed: 4242, name: 'Testhold' }); A.play(); }); }
  if (arg('--do')) await page.evaluate(arg('--do'));
  const n = Number(arg('--shots', 1)), every = Number(arg('--every', 1.5));
  await page.waitForTimeout(Number(arg('--wait', 2)) * 1000);
  for (let i = 0; i < n; i++) { await page.screenshot({ path: join(OUT, `${name}${phone ? '-phone' : ''}${n > 1 ? '-' + i : ''}.png`) }); if (i < n - 1) await page.waitForTimeout(every * 1000); }
  if (arg('--after')) console.log('after:', JSON.stringify(await page.evaluate(arg('--after'))).slice(0, 2000));
  console.log(JSON.stringify(await page.evaluate(() => ({ ...window.gameEye.state(), bodies: window.gameEye.app.people?.stats(), info: window.gameEye.app.view.renderer.info.render }))));
} catch (e) { console.log('FAILED', String(e).slice(0, 300)); await page.screenshot({ path: join(OUT, `${name}-failed.png`) }).catch(() => {}); }
console.log(errors.length ? errors.slice(0, 14).join('\n') : 'no console errors');
await browser.close();
