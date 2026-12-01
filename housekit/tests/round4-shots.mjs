// House Kit pictures: named views of the page on desktop (+ phone with --phone), GPU chromium. Round 4 (front yards,
// signs, markets) and the roads / roofs round (2026-11-30: road ends, junctions, roof joins, the City tab, walls' gates). node housekit/tests/round4-shots.mjs --tag before [--only street,village-market] [--base http://localhost:8401]
// Writes housekit/shots/<tag>-<view>-<desktop|phone>.png and prints page errors.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'r4'), only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
// [name, query, camera { pos, target } | null]
const VIEWS = [
  ['street', 'mode=street', null],
  ['street-close', 'mode=street', { pos: [-12, 5, -2], target: [0, 1.5, 3] }],
  ['village', 'mode=village&culture=timber-village&seed=1', null],
  ['village-close', 'mode=village&culture=timber-village&seed=1', { pos: [4, 6, -3], target: [10, 1.5, 8] }],
  ['village-stone', 'mode=village&culture=stone-town&seed=2', null],
  ['village-market', 'mode=village&culture=market-town&seed=1', null],
  ['market', 'mode=market', null],
  ['market-close', 'mode=market', { pos: [6, 3.5, -9], target: [2, 1.5, -6] }],
  ['market-shops', 'mode=market', { pos: [-2, 4, -4], target: [4, 2, 8] }],
  ['sign', 'mode=one&kind=house', { pos: [-7, 4.2, -9], target: [0, 2.6, -3] }],
  ['sign-street', 'mode=one&kind=house', { pos: [-9, 3.6, -5.4], target: [0, 3.2, -4.2] }],
  // roads / roofs round
  ['market-top', 'mode=market&culture=market-town&seed=1', { pos: [0, 95, -2], target: [0, 0, 6] }],
  ['market-way', 'mode=market&culture=market-town&seed=1', { pos: [9, 9, -13], target: [0, 0, -11] }],
  ['market-lane-t', 'mode=market&culture=market-town&seed=1', { pos: [-24, 11, -4], target: [-34, 0, -14] }],
  ['market-roofs', 'mode=market&culture=market-town&seed=1', { pos: [-2, 22, -4], target: [-16, 6, 16] }],
  ['street-roofs', 'mode=street&culture=stone-town', { pos: [-6, 16, -16], target: [2, 6, 8] }],
  ['street-top', 'mode=street', { pos: [0, 80, -1], target: [0, 0, 0] }],
  ['village-top', 'mode=village&culture=timber-village&seed=1', { pos: [8, 90, -1], target: [8, 0, 10] }],
  ['city', 'mode=city&culture=market-town&csize=8&cdens=0.6&cbiome=temperate_deciduous', null],
  ['city-top', 'mode=city&culture=market-town&csize=8&cdens=0.6&cbiome=temperate_deciduous', { pos: [0, 260, -1], target: [0, 0, 0] }],
  ['city-close', 'mode=city&culture=market-town&csize=8&cdens=0.8&cbiome=temperate_deciduous', { pos: [-30, 18, -30], target: [-10, 2, -5] }],
  ['city-desert', 'mode=city&culture=vale-town&csize=4&cdens=0.5&cbiome=desert_xeric', null],
  ['city-taiga', 'mode=city&culture=forest-hold&csize=4&cdens=0.4&cbiome=boreal_taiga', null],
  ['walls', 'mode=walls&wstyle=town&wsize=village&wseed=3', null],
  ['walls-gate', 'mode=walls&wstyle=town&wsize=village&wseed=3', { pos: [-30, 14, -16], target: [-50, 1, 0] }],
  ['walls-bailey', 'mode=walls&wstyle=town&wsize=village&wseed=3', { pos: [22, 18, 12], target: [8, 2, 24] }],
  ['walls-plan', 'mode=walls&wstyle=town&wsize=village&wseed=3&wplan=1', null],
];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const sizes = process.argv.includes('--phone') ? [['desktop', 1280, 720], ['phone', 360, 640]] : [['desktop', 1280, 720]];
let bad = 0;
for (const [dev, w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: dev === 'phone', isMobile: dev === 'phone' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  for (const [name, q, cam] of VIEWS) {
    if (only && !only.includes(name)) continue;
    if (dev === 'phone' && cam) continue;
    await page.goto(`${base}/housekit/?${q}`);
    await page.waitForFunction(() => window.__hk?.ready, null, { timeout: 180000 });
    if (q.includes('kind=house')) await page.evaluate(() => window.__hk.set({ trade: 'baker', seed: 11 }));
    await page.waitForTimeout(q.includes('mode=city') ? 6000 : 1500);
    if (q.includes('mode=city')) await page.waitForFunction(() => !window.__hk.state.ctrees || window.__hk.city?.decor, null, { timeout: 180000 }).catch(() => {});
    if (cam) await page.evaluate(c => { const { camera, controls } = window.__hk; camera.position.set(...c.pos); controls.target.set(...c.target); controls.update(); }, cam);
    await page.waitForTimeout(1200);
    const f = `${out}${tag}-${name}-${dev}.png`;
    await page.screenshot({ path: f, timeout: 120000 });
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    console.log(dev, name, JSON.stringify(await page.evaluate(() => ({ ...window.__hk.stats(), ...(window.__hk.city ? { city: window.__hk.city } : {}) }))), scroll ? '!! sideways scroll' : '', f);
    if (scroll) bad++;
  }
  if (errors.length) { console.log(dev, 'errors:', [...new Set(errors)].join(' | ')); bad++; }
  await ctx.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
