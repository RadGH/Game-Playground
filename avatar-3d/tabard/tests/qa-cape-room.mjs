// The dressing room's Cape cloth card (F4 2026-12-03): New / New, crowd grid / Old, Standing / Run a circle /
// Run, stop, turn, and the wind — desktop + phone, a cape on, each switch tried, zero page errors; screenshots
// shots/cape-cloth/room_<desktop|phone>.png (running a circle, new cloth).
//   node avatar-3d/tabard/tests/qa-cape-room.mjs [port]
import { chromium } from 'playwright';
const port = process.argv[2] || '8401';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
for (const [name, vp] of [['desktop', { width: 1366, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=male&set=nightjar&open=cape`);   // the Cape cloth section opened (F13)
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.evaluate(async () => { const a = window.__tabard.actors[0]; await a.equip('back', 'cape_wanderer'); });
  const pick = async (box, label) => { await page.locator(`#${box} button`, { hasText: label }).first().click(); await page.waitForTimeout(300); };
  for (const l of ['New, crowd grid', 'Old', 'New']) await pick('d-cloth', l);
  const grid = await page.evaluate(() => window.__tabard.actors[0].debugCloths()[0].grid.join('x'));
  await pick('d-wind', 'Windy'); await pick('d-roam', 'Run, stop, turn'); await page.waitForTimeout(1500);
  await pick('d-roam', 'Run a circle'); await page.waitForTimeout(2200);
  const moved = await page.evaluate(() => window.__tabard.actors[0].group.position.length());
  await page.locator('#d-cloth').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `avatar-3d/tabard/shots/cape-cloth/room_${name}.png` });
  await pick('d-roam', 'Standing');
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  console.log(name, 'grid', grid, 'moved', moved.toFixed(2), 'm', sideways ? 'SIDEWAYS SCROLL' : '', errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors');
  if (errs.length || sideways || grid !== '12x16' || moved < 1) bad++;
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
