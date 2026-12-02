// Biome Styles — the weather (2026-12-01, Biome Kit weather): ONE seed (broadleaf wood, planting 1) in clear and in a
// storm, in the plain look and in Pixel Art, on desktop and a phone; then the other kinds once each. Checks that every
// part of the scene reads the same conditions (the trees' wetness = the ground's, the trees' snow = the ground's, the
// wind = the kind's, the light dims and the fog closes in), that changing the weather builds no new shader programs
// (numbers only), zero console errors, nothing wider than the phone. Pictures → shots/weather-*.png (not committed).
//   node biome-styles/tests/weather-shots.mjs [--base http://localhost:8401] [--devices desktop,phone] [--kinds …]
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const devs = arg('devices', 'desktop,phone').split(',');
const kinds = arg('kinds', 'cloudy,rain,fog,snow,heatwave,drought,windy').split(',');
const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ timeout: 0, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const ready = page => page.waitForFunction(() => window.__bs?.ready, null, { timeout: 240000 });
const SOAK = { storm: { wet: 1 }, rain: { wet: 0.8 }, snow: { snowCover: 1 }, drought: { dryness: 1 }, heatwave: { dryness: 0.85 }, clear: { wet: 0, snowCover: 0, dryness: 0.2 } };
async function weather(page, kind) {
  await page.evaluate(([k, g]) => window.__bs.set({ weather: k, weatherNow: true, ground: { wet: 0, snowCover: 0, dryness: 0, ...(g || {}) } }), [kind, SOAK[kind]]);
  await ready(page);
  await page.waitForTimeout(kind === 'storm' ? 1600 : 900);
  return page.evaluate(() => window.__bs.weather());
}
for (const [dev, cfg] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const page = await (await browser.newContext(cfg)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 400)}`); });
  await page.goto(`${base}/biome-styles/?style=plain&biome=temperate_deciduous&seed=1&view=walk&creatures=0`);
  await ready(page); await page.waitForTimeout(2500);
  for (const style of ['plain', 'pixel']) {
    await page.evaluate(s => window.__bs.set({ style: s }), style); await ready(page);
    const clear = await weather(page, 'clear');
    await page.screenshot({ path: `${out}weather-${dev}-${style}-clear.png` });
    const progs0 = await page.evaluate(() => window.__bs.programs());
    const storm = await weather(page, 'storm');
    await page.screenshot({ path: `${out}weather-${dev}-${style}-storm.png` });
    console.log(dev, style, 'clear', JSON.stringify(clear), '\n   storm', JSON.stringify(storm));
    // one scene, one weather: the trees, the ground and the wind all read the same numbers
    check(Math.abs(storm.treeWet - storm.wet) < 0.02, `${dev} ${style}: trees wet ${storm.treeWet} vs ground ${storm.wet}`);
    check(storm.windTarget === 1.35, `${dev} ${style}: storm wind ${storm.windTarget}`);
    check(storm.sun < clear.sun * 0.6 && storm.hemi < clear.hemi + 0.01, `${dev} ${style}: storm light ${storm.sun} / ${storm.hemi} vs clear ${clear.sun} / ${clear.hemi}`);
    check(storm.fogFar < clear.fogFar * 0.7, `${dev} ${style}: fog ${storm.fogFar} vs ${clear.fogFar}`);
    // (pixel art's flat view hides the Tree Kit's wet sheet; the Biome Kit ground draws the puddles there)
    check(storm.fx.rainDrops > 0 && (storm.fx.puddles || style === 'pixel') && storm.wet > 0.9, `${dev} ${style}: rain drawn ${JSON.stringify(storm.fx)}`);
    check(clear.fx.rainDrops === 0 && clear.treeWet < 0.01, `${dev} ${style}: clear has no rain`);
    const progs1 = await page.evaluate(() => window.__bs.programs());
    check(progs1 === progs0, `${dev} ${style}: the storm built ${progs1 - progs0} new shader programs (numbers only, please)`);
  }
  // the rest once each, plain look on desktop, pixel art on the phone
  const look = dev === 'phone' ? 'pixel' : 'plain';
  await page.evaluate(s => window.__bs.set({ style: s }), look); await ready(page);
  for (const k of kinds) {
    const w = await weather(page, k);
    await page.screenshot({ path: `${out}weather-${dev}-${look}-${k}.png` });
    console.log(dev, look, k, JSON.stringify(w));
    if (k === 'snow') check(w.snowCover > 0.9 && Math.abs(w.treeSnow - w.snowCover) < 0.02, `${dev} snow: ground ${w.snowCover} trees ${w.treeSnow}`);
    if (k === 'drought') check(w.dryness > 0.9 && Math.abs(w.treeDry - w.dryness) < 0.02, `${dev} drought: ground ${w.dryness} trees ${w.treeDry}`);
    if (k === 'fog') check(w.fogFar < 200, `${dev} fog far ${w.fogFar}`);
  }
  // a smooth change: clear → storm over a few seconds, no jump frame to frame
  await weather(page, 'clear');
  const steps = await page.evaluate(async () => {
    window.__bs.set({ weather: 'storm' }); const s = [];
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 150)); s.push(window.__bs.weather().rain); }
    return s;
  });
  let jump = 0; for (let i = 1; i < steps.length; i++) jump = Math.max(jump, steps[i] - steps[i - 1]);
  check(steps[0] < 0.2 && steps[steps.length - 1] > 0.95 && jump < 0.15, `${dev}: storm rolls in smoothly ${steps.map(v => v.toFixed(2)).join(',')}`);
  if (dev === 'phone') {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(wide <= 0, `phone: page ${wide}px wider than the screen`);
    await page.screenshot({ path: `${out}weather-phone-panel.png`, fullPage: true });
  }
  const titles = await page.evaluate(() => document.querySelectorAll('[title]').length);
  check(titles === 0, `${dev}: ${titles} title= tooltips`);
}
await browser.close();
if (errors.length) console.log('console errors:\n ' + errors.join('\n '));
if (fails.length) console.log('FAILED:\n ' + fails.join('\n '));
console.log(errors.length || fails.length ? 'weather shots: problems above' : 'weather shots: all good');
process.exit(errors.length || fails.length ? 1 : 0);
