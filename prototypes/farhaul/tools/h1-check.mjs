// Farhaul — H1b part 2 browser checks (desktop 1366 × 860, phone 390 × 664), one browser profile per device so the made
// realm and the save stay between runs. Shots go to prototypes/farhaul/shots/h1/ (--shots) or test-results/farhaul/h1/.
//   node prototypes/farhaul/tools/h1-check.mjs [--phone] [--fresh] [--shots] [--only a,b] [--eval "<expr>"]
// Takes the machine's heavy-job lock through the Playwright guard (tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const has = k => args.includes('--' + k);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop';
const only = opt('only') ? opt('only').split(',') : null;
const want = k => !only || only.includes(k);
const outDir = has('shots') ? 'prototypes/farhaul/shots/h1' : 'test-results/farhaul/h1';
const profile = `test-results/farhaul/profile-${tag}`;
if (has('fresh')) rmSync(profile, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const ctx = await chromium.launchPersistentContext(profile, phone
  ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true }
  : { viewport: { width: 1366, height: 860 }, acceptDownloads: true });
const page = ctx.pages()[0] || await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
const t0 = Date.now();
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };
const shot = async name => { await page.screenshot({ path: `${outDir}/${tag}-${name}.png` }); log('shot', name); };
const S = () => page.evaluate(() => window.gameEye.state());
const ev = (f, a) => page.evaluate(f, a);
const wait = ms => page.waitForTimeout(ms);
const tap = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
const key = async (k, ms = 0) => { await page.keyboard.down(k); if (ms) await wait(ms); await page.keyboard.up(k); };
const esc = async () => { for (let i = 0; i < 5 && await ev(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await wait(250); } };

try {
  await page.goto('http://localhost:8401/prototypes/farhaul/' + (opt('q') || ''));
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await wait(900);
  const saved = await ev(() => !!document.querySelector('[data-act=continue]'));
  if (want('title')) await shot('title');
  if (!saved) {
    await tap('[data-act=new]'); await page.waitForSelector('.fa-new');
    await page.locator('.fa-new input').fill(opt('seed') || '4242');
    if (want('title')) await shot('new-world');
    await tap('[data-act=start]');
  } else await tap('[data-act=continue]');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play' || window.gameEye?.state().mode === 'failed', null, { timeout: 500000, polling: 1000 });
  log('play', JSON.stringify(await S()));
  check('1 reaches play with 0 errors', (await S()).mode === 'play' && !errors.length, errors.slice(0, 3).join(' | '));
  await wait(1500);
  if (opt('eval')) console.log(JSON.stringify(await ev(e => (0, eval)(e), opt('eval')), null, 1));
  if (want('play')) await shot('play');
} catch (e) {
  log('FAILED', e.message);
  await shot('failed').catch(() => {});
}
// (the numbered checks are added below this line as the round goes)
const more = opt('steps');
if (more) {
  const mod = await import(new URL(more, import.meta.url));
  await mod.default({ page, S, ev, wait, tap, key, esc, shot, check, log, phone, errors });
}
console.log('\nerrors', errors.length); for (const e of errors.slice(0, 15)) console.log(' -', e.slice(0, 500));
writeFileSync(`test-results/farhaul/h1-${tag}.json`, JSON.stringify({ results, errors }, null, 1));
await ctx.close();
