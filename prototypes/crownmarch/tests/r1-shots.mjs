#!/usr/bin/env node
// R1 in a real browser, desktop and phone: the title over the live March, play, choosing units (all on screen), a move
// order with its marker and slots, the march under way, the grid overlay, the corner map, the camera turned and zoomed
// out, the Keep, zero console errors. Pictures in tests/shots/r1/. Takes the machine-wide heavy lock (browser-guard).
//   node prototypes/crownmarch/tests/r1-shots.mjs [--base http://localhost:8401] [--only desktop|phone]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null);
const OUT = join(HERE, 'shots', 'r1'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false }, { id: 'phone', w: 390, h: 780, mobile: true }].filter(v => !ONLY || v.id === ONLY);
const report = {};
const browser = await chromium.launch();
try {
  for (const V of VIEWS) {
    const ctx = await browser.newContext({ viewport: { width: V.w, height: V.h }, isMobile: V.mobile, hasTouch: V.mobile, deviceScaleFactor: V.mobile ? 2 : 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('page: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|games\.radgh/.test(m.text())) errors.push(m.text()); });
    const shot = name => page.screenshot({ path: join(OUT, `${V.id}-${name}.png`) });
    const t0 = Date.now();
    await page.goto(`${BASE}/prototypes/crownmarch/`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 240000 });
    const loadSecs = (Date.now() - t0) / 1000;
    await page.waitForTimeout(2500); await shot('01-title');
    await page.locator('[data-act=play]').first().click();
    await page.waitForFunction(() => window.gameEye.state().mode === 'play');
    await page.waitForTimeout(1500); await shot('02-play');
    // choose everyone on screen, send them toward Westford (north-west of the Crossing), watch the marker and the march
    await page.evaluate(() => window.crownmarch.selectAllOnScreen());
    await page.waitForTimeout(400); await shot('03-chosen');
    const target = await page.evaluate(() => { const a = window.crownmarch; return a.screenOf([a.cam.x - 40, a.cam.z + 20]); });
    if (V.mobile) await page.touchscreen.tap(target[0], target[1]); else await page.mouse.click(target[0], target[1], { button: 'right' });
    await page.waitForTimeout(700); await shot('04-order');
    await page.waitForTimeout(6000); await shot('05-marching');
    // grid + zoomed in on the group
    await page.evaluate(() => { const a = window.crownmarch; a.centreOnSelection(); a.cam.dist = 34; a.toggleGrid(true); });
    await page.waitForTimeout(1800); await shot('06-grid-close');
    await page.evaluate(() => { const a = window.crownmarch; a.toggleGrid(false); a.cam.dist = 300; a.cam.yaw = 1.2; });
    await page.waitForTimeout(1800); await shot('07-zoomed-out-turned');
    // the Black Keep from its causeway
    await page.evaluate(() => { const a = window.crownmarch, K = a.M.places.keep; a.jumpTo(K.at[0] + 40, K.at[1] + 40); a.cam.dist = 190; a.cam.yaw = -0.7; });
    await page.waitForTimeout(2500); await shot('08-keep');
    // a bridge and the river
    await page.evaluate(() => { const a = window.crownmarch, b = a.M.places.bridges[1]; a.jumpTo(b.at[0], b.at[1]); a.cam.dist = 80; a.cam.yaw = 0.4; });
    await page.waitForTimeout(2500); await shot('09-bridge');
    // a trader town
    await page.evaluate(() => { const a = window.crownmarch, t = a.M.places.towns[1]; a.jumpTo(t.at[0], t.at[1]); a.cam.dist = 110; a.cam.yaw = -1.6; });
    await page.waitForTimeout(2500); await shot('10-town');
    // the menu
    await page.locator('.cm-hud-menu').click(); await page.waitForTimeout(500); await shot('11-menu');
    await page.keyboard.press('Escape');
    const stats = await page.evaluate(() => window.gameEye.stats());
    report[V.id] = { loadSecs, errors, stats: { units: stats.units, near: stats.near, mid: stats.mid, far: stats.far, draws: stats.draws, triangles: stats.triangles } };
    await ctx.close();
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
if (Object.values(report).some(r => r.errors.length)) process.exitCode = 1;
