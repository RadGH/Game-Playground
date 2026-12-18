#!/usr/bin/env node
// R2 dev probe: the game page with a bot building your town (?bot=instant&speed=N), shots of the town at a few
// spots, console errors. Not a test (tests/r2-shots.mjs is the round's look).
//   node prototypes/crownmarch/tools/r2-probe.mjs <out-prefix> [w h] [--secs 40]
import { chromium } from 'playwright';
const args = process.argv.slice(2), out = args[0], W = +(args[1] || 1366), H = +(args[2] || 820);
const flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: W < 700, hasTouch: W < 700, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('page: ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/willReadFrequently/.test(m.text()))) errors.push(m.type() + ': ' + m.text().slice(0, 300)); });
await page.goto(`http://localhost:8401/prototypes/crownmarch/?play=1&bot=${flag('--bot', 'instant')}&speed=${flag('--speed', 6)}`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 240000 });
await page.waitForTimeout(+flag('--secs', 40) * 1000);
const hall = await page.evaluate(() => { const a = window.crownmarch; const h = [...a.town.buildings.values()].find(b => b.kind === 'townhall' || b.kind === 'stonehall'); return h ? [h.x, h.z] : null; });
console.log('hall', hall, JSON.stringify(await page.evaluate(() => ({ s: window.gameEye.state().empire, st: window.gameEye.stats().town, b: window.gameEye.state().buildings }))).slice(0, 500));
const views = (flag('--views', '') ? JSON.parse(flag('--views')) : [['play', 0, 0, 70, -0.55], ['close', 6, 10, 34, -0.3], ['wide', 0, 0, 150, -0.8], ['gate', 60, 0, 40, -1.4]]);
for (const [name, dx, dz, dist, yaw, pitch] of views) {
  if (!hall) break;
  await page.evaluate(([x, z, d, y, p]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = d; a.cam.yaw = y; a.cam.pitchDeg = p ?? null; }, [hall[0] + dx, hall[1] + dz, dist, yaw, pitch]);
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${out}-${name}.png` });
}
console.log(errors.slice(0, 20).join('\n'));
await browser.close();
