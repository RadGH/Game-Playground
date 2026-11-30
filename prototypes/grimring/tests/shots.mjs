// Screenshots of the main screens on a desktop and a phone, for looking at by eye:
//   node prototypes/grimring/tests/shots.mjs [--base http://localhost:8401] [--only desktop|phone]
// Pictures land in test-results/grimring/.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), only = flag('--only');
const OUT = fileURLToPath(new URL('../../../test-results/grimring/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const views = [{ id: 'desktop', w: 1280, h: 800 }, { id: 'phone', w: 390, h: 844, mobile: true }].filter(v => !only || v.id === only);
for (const v of views) {
  const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, isMobile: !!v.mobile, hasTouch: !!v.mobile, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
  await page.goto(`${BASE}/prototypes/grimring/`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && window.gameEye.state().cast.length === 2, null, { timeout: 60000 });
  await page.waitForTimeout(1200); await page.screenshot({ path: `${OUT}${v.id}-title.png` });
  await page.getByRole('button', { name: /Gauntlet/ }).click();
  await page.waitForFunction(() => window.gameEye.state().cast.length === 1, null, { timeout: 60000 }); await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}${v.id}-pick.png` });
  await page.locator('#pick-back').click(); await page.getByRole('button', { name: /Duel/ }).click();
  await page.locator('.slot').nth(2).click(); await page.locator('.card[data-model="ogre"]').click();
  await page.waitForFunction(() => window.gameEye.state().cast.length === 3, null, { timeout: 60000 }); await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}${v.id}-duel.png` });
  await page.locator('#pick-go').click();
  await page.waitForFunction(() => window.gameEye.state().phase === 'fight', null, { timeout: 60000 });
  await page.keyboard.down('KeyW'); await page.waitForTimeout(900); await page.keyboard.up('KeyW');
  await page.keyboard.down('Space'); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}${v.id}-fight.png` });
  await page.keyboard.up('Space');
  console.log(v.id, JSON.stringify(await page.evaluate(() => window.gameEye.state().fight.fighters.map(f => [f.model, f.hp, f.state, f.clip]))), errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors');
  await ctx.close();
}
await browser.close();
