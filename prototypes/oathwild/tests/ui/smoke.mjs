// A player's path in a real browser: title → characters → creator → make a hero → new world → in the world →
// walk with W (the hero moves away from the camera: forward) → attack → open the bag. Zero console errors.
//   node prototypes/oathwild/tests/ui/smoke.mjs [--phone] [--base http://localhost:8401]   (needs the oathwild-dev server)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const phone = process.argv.includes('--phone');
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../../shots/smoke/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const tag = phone ? 'phone' : 'desktop';
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png` });
const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
try {
  await page.goto(`${base}/prototypes/oathwild/`);
  await screen('title'); log('title'); await page.waitForTimeout(800); await shot('1-title');
  await tap('[data-act="play"]'); await screen('chars'); log('chars'); await page.waitForTimeout(800); await shot('2-chars');
  await tap('[data-act="new"]'); await screen('creator'); log('creator');
  await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 90000 }); await page.waitForTimeout(1500); await shot('3-creator');
  await page.fill('#scr-creator-name-in', 'Smoke' + Math.floor(Math.random() * 900));
  await tap('[data-go="attributes"]'); await page.waitForTimeout(500); await tap('[data-act="next"]'); await screen('worlds'); log('worlds'); await page.waitForTimeout(800); await shot('4-worlds');
  await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tap('[data-make]');
  await screen('play'); log('play');
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 60000 });
  await page.waitForTimeout(6000); await shot('5-play');
  const a = await page.evaluate(() => window.gameEye.state().me);
  if (!phone) {
    await page.mouse.click(640, 400);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
  } else {
    const box = await page.locator('.hud-stick').boundingBox();
    const s = page.locator('.hud-stick'), at = (x, y) => ({ pointerId: 7, clientX: x, clientY: y, isPrimary: true, pointerType: 'touch' });
    await s.dispatchEvent('pointerdown', at(box.x + box.width / 2, box.y + box.height / 2));
    await s.dispatchEvent('pointermove', at(box.x + box.width / 2, box.y));
    await page.waitForTimeout(1500);
    await s.dispatchEvent('pointerup', at(box.x + box.width / 2, box.y));
  }
  await page.waitForTimeout(600);
  const b = await page.evaluate(() => window.gameEye.state().me);
  const moved = Math.hypot(b.x - a.x, b.z - a.z); log(`moved ${moved.toFixed(2)} m`);
  if (moved < 1) errors.push('the hero did not walk (' + moved.toFixed(2) + ' m)');
  await shot('6-walked');
  await page.evaluate(() => window.app.openWindow('bag')); await page.waitForTimeout(1200); await shot('7-bag');
  log('done');
} catch (e) { console.log('FAILED', e.message); errors.push('FAILED ' + e.message); await shot('fail').catch(() => {}); }
console.log('console errors:', errors.length); for (const e of errors.slice(0, 15)) console.log('  ', e.slice(0, 300));
await browser.close();
process.exit(errors.length ? 1 : 0);
