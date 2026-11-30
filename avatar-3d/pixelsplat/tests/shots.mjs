// Pictures of the Pixel Splats page: each mode at two turns of the knight (lamp fixed), and live splats with the lamp
// in two places (the highlight should move), desktop + phone. node avatar-3d/pixelsplat/tests/shots.mjs [--phone]
//   → avatar-3d/pixelsplat/shots/<device>-<name>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const phone = process.argv.includes('--phone');
const OUT = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 760 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const tag = phone ? 'phone' : 'desktop';
const go = async (qs, name) => {
  await page.goto(`http://localhost:8401/avatar-3d/pixelsplat/?spin=0&orbit=0&${qs}`);
  await page.waitForFunction(() => window.pixelSplat?.ready, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}${tag}-${name}.png` });
  console.log(name, await page.locator('#status').textContent());
};
const only = process.argv.includes('--count-test');
if (only) { for (const c of [60000, 120000, 240000]) await go(`mode=live&yaw=0.4&light=0.8&count=${c}`, `count-${c}`); console.log('errors', errors.length); await browser.close(); process.exit(0); }
for (const mode of ['live', 'baked', 'filter', 'smooth']) for (const yaw of [0.4, 1.4]) await go(`mode=${mode}&yaw=${yaw}&light=0.8`, `${mode}-yaw${yaw}`);
await go('mode=live&yaw=0.4&light=-0.9', 'live-lamp-left');
await go('mode=live&yaw=0.4&light=1.9', 'live-lamp-right');
await go('mode=live&yaw=0.4&light=0.8&poster=1', 'live-palette');
await go('mode=live&yaw=0.4&light=0.8&model=wraith-knight', 'live-wraith');
console.log('errors', errors.length, errors.slice(0, 5));
await browser.close();
