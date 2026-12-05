// The dressing room's Pause / Play (owner #268 add-on, 2026-12-05): desktop + phone, the button is on the stage, a tap
// holds every character's pose (their bones stop moving), a second tap plays again; zero page errors.
// Pictures shots/pause/<desktop|phone>-paused.png.   node avatar-3d/tabard/tests/pause-check.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../shots/pause/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const browser = await chromium.launch();
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/avatar-3d/tabard/`);
  await page.waitForFunction(() => window.__tabard?.ready && window.__tabard?.actors?.length && document.querySelector('#loading.done'), null, { timeout: 180000 });
  await page.waitForTimeout(1500);
  // a bone's world position over half a second: moves while playing, still while paused
  const motion = () => page.evaluate(() => new Promise(res => {
    const a = window.__tabard.actors[0]; let bone = null; (a.group || a.root).traverse(o => { if (!bone && o.isBone && /hand|arm|spine/i.test(o.name)) bone = o; });
    const p0 = bone.getWorldPosition(bone.position.clone()); setTimeout(() => { const p1 = bone.getWorldPosition(bone.position.clone()); res(p0.distanceTo(p1)); }, 500);
  }));
  const b = page.locator('#stage-pause');
  check(await b.isVisible(), `${tag}: the Pause button is on the stage`);
  const box = await b.boundingBox();
  check(box && box.height >= 40 && box.width >= 60, `${tag}: thumb-sized (${Math.round(box?.width)}×${Math.round(box?.height)})`);
  const moving = await motion();
  if (phone) await b.tap(); else await b.click();
  await page.waitForTimeout(200);
  const still = await motion();
  check(moving > 0.0005 && still < 1e-6 && (await b.textContent()).trim() === 'Play', `${tag}: paused (moved ${moving.toFixed(4)} m before, ${still.toFixed(6)} m after; button says Play)`);
  await page.screenshot({ path: `${OUT}${tag}-paused.png` });
  if (phone) await b.tap(); else await b.click();
  await page.waitForTimeout(200);
  check(await motion() > 0.0005 && (await b.textContent()).trim() === 'Pause', `${tag}: plays again`);
  check(errors.length === 0, `${tag}: page errors ${errors.length} ${errors.slice(0, 3).join(' | ')}`);
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `${fails.length} FAILED` : 'all passed');
process.exit(fails.length ? 1 : 0);
