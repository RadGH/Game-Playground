// Pictures of the creator's four steps (Look, Class + tree, Background, Attributes) on a desktop and a phone, and
// a check that Next walks them in that order. node prototypes/oathwild/tests/ui/creator-shots.mjs [--phone]
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const phone = process.argv.includes('--phone');
const OUT = fileURLToPath(new URL('../../shots/creator/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const tag = phone ? 'phone' : 'desktop';
const tap = async s => { const l = page.locator(s).first(); if (phone) await l.tap(); else await l.click(); };
const step = () => page.evaluate(() => window.gameEye.state().step);
await page.goto('http://localhost:8401/prototypes/oathwild/');
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
await tap('[data-act="play"]'); await page.waitForFunction(() => window.gameEye.state().screen === 'chars');
await tap('[data-act="new"]'); await page.waitForFunction(() => window.gameEye.state().view === 'ready' && window.gameEye.state().screen === 'creator', null, { timeout: 90000 });
await page.waitForTimeout(1500);
const order = [];
for (const s of ['look', 'class', 'background', 'attributes']) {
  order.push(await step());
  if (s === 'class') { await tap('[data-cls="mage"]'); await page.waitForTimeout(1500); await tap('.cls-node >> nth=3'); await page.waitForTimeout(500); }
  await page.screenshot({ path: `${OUT}${tag}-${s}.png` });
  if (s === 'class') { await page.evaluate(() => document.querySelector('.scr-creator-main').scrollTo(0, 1e5)); await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}${tag}-${s}-tree.png` }); }
  if (s !== 'attributes') { await tap('[data-act="next"]'); await page.waitForTimeout(700); }
}
console.log('order', order.join(' → '));
if (order.join() !== 'look,class,background,attributes') errors.push('steps out of order: ' + order);
console.log('errors', errors.length, errors.slice(0, 5));
await browser.close();
process.exit(errors.length ? 1 : 0);
