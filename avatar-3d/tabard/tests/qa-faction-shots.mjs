// Tabard F6 faction armour (2026-12-03): line-ups of the six factions in their own coloured armour, from game distance
// (the Factions tab's own camera, ~8 m) and nearer, front and back, per armour type; plus the tab on a phone.
//   node avatar-3d/tabard/tests/qa-faction-shots.mjs [outDir] [types] [port]      (dev server 8401)
// Out: <outDir>/<type>_front.png, <type>_back.png, <type>_near.png, page_factions_phone.png
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/faction-armour', types = 'plate,mail,leather,cloth', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch();
const errs = [];
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
async function open(page, type, view) {
  await page.goto(`${PAGE}?tab=factions&fset=faction:${type}&fview=${view}&fclip=idle${process.env.WIP ? '&wip=1' : ''}`);
  await page.waitForFunction(() => window.__tabard?.ready && (window.__tabard.factionActors || []).length === 6, null, { timeout: 180000 });
  await page.waitForTimeout(1500);
}
const page = await browser.newPage({ viewport: { width: 1400, height: 640 } });
page.on('pageerror', e => errs.push(e.message));
for (const type of types.split(',')) {
  for (const view of ['front', 'back']) {
    await open(page, type, view);
    await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.waitForTimeout(600);
    await page.evaluate(() => { const v = window.__tabard.view; v.controls.target.set(0, 0.95, 0); v.camera.position.set(0, 1.8, 9.5); v.controls.update(); });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${type}_${view}.png` });
    if (view === 'front') {
      await page.evaluate(() => { const v = window.__tabard.view; v.controls.target.set(0, 1.05, 0); v.camera.position.set(0, 1.3, 4.6); v.controls.update(); });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${out}/${type}_near.png` });
    }
  }
  console.log('faction armour', type);
}
const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
phone.on('pageerror', e => errs.push(e.message));
await open(phone, types.split(',')[0], 'front');
await phone.screenshot({ path: `${out}/page_factions_phone.png` });
const sideways = await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
console.log('shots in', out, sideways ? 'SIDEWAYS SCROLL on phone' : 'phone fits', errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
