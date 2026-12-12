// Farhaul — a quick browser probe (H1b part 2): title → New world → play, console errors, a few actions, shots.
//   node prototypes/farhaul/tools/probe.mjs [--phone] [--seed 4242] [--steps title,new,play,...] [--out dir]
// Takes the machine's heavy-job lock through the Playwright guard (tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const phone = args.includes('--phone');
const seed = opt('seed') || '4242';
const out = opt('out') || 'test-results/farhaul/probe';
const steps = (opt('steps') || 'title,new,play').split(',');
mkdirSync(out, { recursive: true });
const tag = phone ? 'phone' : 'desktop';

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); if (process.env.LOG) console.log('[console]', m.type(), m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
const shot = async name => { await page.screenshot({ path: `${out}/${tag}-${name}.png` }); console.log('shot', name); };
const state = () => page.evaluate(() => window.gameEye?.state());
const t0 = Date.now();
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);

try {
  await page.goto('http://localhost:8401/prototypes/farhaul/' + (opt('q') || ''), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  log('title');
  if (steps.includes('title')) { await page.waitForTimeout(800); await shot('title'); }
  if (steps.includes('new')) {
    await page.locator('[data-act=new]').first().click();
    await page.waitForSelector('.fa-new');
    await page.locator('.fa-new input').fill(seed);
    await shot('new-world');
  }
  if (steps.includes('play')) {
    if (!steps.includes('new')) await page.locator('[data-act=continue]').first().click();
    else await page.locator('[data-act=start]').click();
    await page.waitForFunction(() => window.gameEye?.state().mode === 'play' || window.gameEye?.state().mode === 'boot-failed', null, { timeout: 400000, polling: 1000 });
    log('mode', (await state()).mode);
    await page.waitForTimeout(2000);
    await shot('play');
    console.log(JSON.stringify(await state()));
  }
  if (process.env.HOLD) await page.waitForTimeout(+process.env.HOLD);
} catch (e) {
  console.log('FAILED', e.message);
  await shot('failed').catch(() => {});
}
console.log('errors', errors.length);
for (const e of errors.slice(0, 20)) console.log(' -', e.slice(0, 600));
await browser.close();
