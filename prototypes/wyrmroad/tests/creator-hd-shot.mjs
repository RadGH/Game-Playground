// The hero creator in High detail: Tabard hero with its face + hair layers, changed through the creator's own rows.
//   node prototypes/wyrmroad/tests/creator-hd-shot.mjs <out-prefix>   (desktop + phone, Face and Hair tabs)
import { chromium } from 'playwright';
import { chooseModels } from './models-choice.mjs';
const out = process.argv[2] || 'creator-hd-';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
for (const [label, vp, mobile] of [['desktop', { width: 1280, height: 800 }, false], ['phone', { width: 402, height: 780 }, true]]) {
  const ctx = await b.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile });
  await chooseModels(ctx, 'hd');
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(label + ': ' + e.message));
  await page.goto('http://localhost:8401/prototypes/wyrmroad/');
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title' && window.gameEye.state().view === 'ready', null, { timeout: 120000 });
  await page.locator('[data-act="new"]').click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'creator');
  await page.waitForTimeout(6000);                       // the Tabard hero builds
  await page.screenshot({ path: `${out}${label}-class.png` });
  await page.locator('[data-tab="face"]').click(); await page.waitForTimeout(600);
  // mark0 / mark1, paint, lips, eyePaint, age: Tabard O16a
  for (const row of ['eyes', 'brows', 'facialHair', 'mark0', 'mark1', 'paint', 'lips', 'eyePaint', 'age']) { await page.locator(`[data-row="${row}"] [data-step="1"]`).click(); await page.waitForTimeout(900); }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}${label}-face.png` });
  await page.locator('[data-tab="hair"]').click(); await page.waitForTimeout(600);
  for (let i = 0; i < 3; i++) { await page.locator('[data-row="hair"] [data-step="1"]').click(); await page.waitForTimeout(900); }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}${label}-hair.png` });
  await ctx.close();
}
await b.close();
console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no page errors');
