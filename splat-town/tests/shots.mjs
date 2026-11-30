// Pictures of Splat Town: the town at a few times of day and pixel sizes, desktop + phone, and a short walk (click the
// ground, wait) to check the hero moves and the villagers wander. node splat-town/tests/shots.mjs [--phone] [--quick]
//   → splat-town/shots/<device>-<name>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const phone = process.argv.includes('--phone'), quick = process.argv.includes('--quick');
const OUT = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 760 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
const tag = phone ? 'phone' : 'desktop';
const go = async (qs, name) => {
  const t0 = Date.now();
  await page.goto(`http://localhost:8401/splat-town/?${qs}`);
  await page.waitForFunction(() => window.splatTown?.ready, null, { timeout: 240000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}${tag}-${name}.png` });
  const info = await page.evaluate(() => ({ splats: window.splatTown.world.stats, people: window.splatTown.actors.map(a => a.splat.count) }));
  console.log(name, `${((Date.now() - t0) / 1000).toFixed(1)}s`, JSON.stringify(info), (await page.locator('#stats').textContent()));
};
await go('hour=15', 'day');
// walk: click up-left of the hero, wait, picture
const vp = page.viewportSize();
await page.mouse.click(vp.width * 0.3, vp.height * 0.35);
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}${tag}-walk.png` });
console.log('hero at', JSON.stringify(await page.evaluate(() => { const a = window.splatTown.actors[0]; return [a.x.toFixed(1), a.z.toFixed(1), a.clip]; })));
// "Draw with": the same spot as 3D models, pixelated and smooth (they load on first use)
const models = async (draw, hour, name) => {
  await page.goto(`http://localhost:8401/splat-town/?hour=${hour}&draw=${draw}`);
  await page.waitForFunction(d => window.splatTown?.ready && window.splatTown.drawing === d, draw, { timeout: 240000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}${tag}-${name}.png` });
  console.log(name, await page.locator('#stats').textContent());
};
await models('pixel', 15, 'models-pixel');
await models('smooth', 15, 'models-smooth');
if (process.argv.includes('--models-night')) await models('smooth', 23, 'models-night');
if (!quick) {
  await go('hour=19.2', 'dusk');
  await go('hour=23', 'night');
  await go('hour=10&pix=3&zoom=near', 'near-3px');
  await go('hour=13&pix=6&zoom=far', 'far-6px');
}
console.log('errors', errors.length, errors.slice(0, 8));
await browser.close();
