// A quick look at every screen, headless (not a test: it saves pictures to read). Usage:
//   node prototypes/knockabout/tests/look-client.mjs <baseUrl> <outDir> [desktop|phone|both]
import { chromium } from 'playwright';
const [base = 'http://127.0.0.1:8474', out = '/tmp/ka-look', which = 'both'] = process.argv.slice(2);
const url = base + '/prototypes/knockabout/index.html';
const fs = await import('node:fs'); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function run(name, viewport, touch) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.knockabout?.screen === 'title', null, { timeout: 60000 });
  await page.waitForTimeout(4000);
  const shot = async n => page.screenshot({ path: `${out}/${name}-${n}.png` });
  await shot('1-title');
  if (touch) await page.tap('[data-play]'); else await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  if (touch) await page.tap('[data-touchjoin]');
  await page.click('[data-addcpu="1"]').catch(() => {});
  await page.waitForTimeout(400);
  await shot('2-lobby');
  await page.click('[data-look="0"]');
  await page.waitForTimeout(3500);
  await shot('3-builder');
  await page.click('[data-preset][data-d="1"]'); await page.waitForTimeout(400);
  await page.click('[data-preset][data-d="1"]'); await page.waitForTimeout(2500);
  await shot('4-builder-preset');
  await page.click('[data-tab="face"]'); await page.waitForTimeout(800);
  await shot('5-builder-face');
  await page.click('[data-done]'); await page.waitForTimeout(500);
  await page.click('[data-next]'); await page.waitForTimeout(2500);
  await shot('6-setup');
  const arena = process.env.ARENA || 'saw-pit';
  await page.click(`[data-arena="${arena}"]`); await page.waitForTimeout(300);
  await page.click('[data-fight]');
  await page.waitForFunction(() => window.knockabout?.session, null, { timeout: 60000 });
  await page.waitForTimeout(3000); await shot('7-match');
  // hold right + punch a bit
  if (!touch) { await page.keyboard.down('KeyD'); await page.waitForTimeout(800); await page.keyboard.up('KeyD'); for (let i = 0; i < 4; i++) { await page.keyboard.press('KeyQ'); await page.waitForTimeout(150); } }
  await page.waitForTimeout(3000); await shot('8-match-later');
  const info = await page.evaluate(() => ({ sim: document.body.dataset.sim, phase: window.knockabout.session?.frame().b.phase, fighters: window.knockabout.session?.frame().b.fighters.length }));
  fs.writeFileSync(`${out}/${name}-info.json`, JSON.stringify({ info, errs }, null, 1));
  await ctx.close();
}
if (which !== 'phone') await run('desk', { width: 1280, height: 720 }, false);
if (which === 'both' || which === 'phone') await run('phone', { width: 393, height: 852 }, true);
if (which === 'land') await run('land', { width: 852, height: 393 }, true);
await browser.close();
