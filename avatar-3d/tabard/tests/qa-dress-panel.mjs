// Dressing panel (F13 2026-12-03): sections that open, material / weapon-kind filters, find by name, the Show switches —
// desktop and phone screenshots in shots/dress-panel/. Also fails loudly on page errors or sideways scrolling.
//   node avatar-3d/tabard/tests/qa-dress-panel.mjs        (dev server 8401; takes the browser lock)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/dress-panel/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&set=highmoor';
const SHOTS = [
  ['desktop_closed', { width: 1366, height: 860 }, ''],
  ['desktop_head_open', { width: 1366, height: 860 }, '&open=head,mainhand'],
  ['desktop_plate', { width: 1366, height: 860 }, '&mat=plate&open=outfit,chest'],
  ['desktop_find', { width: 1366, height: 860 }, '&q=nightjar'],
  ['desktop_visor_up', { width: 1366, height: 860 }, '&face=1&open=head'],
  ['desktop_no_helm_cape', { width: 1366, height: 860 }, '&helm=0&cape=0'],
  ['desktop_show', { width: 1366, height: 860 }, '&face=1'],
  ['phone_show', { width: 390, height: 844 }, '&helm=0'],
  ['phone_closed', { width: 390, height: 844 }, ''],
  ['phone_head_open', { width: 390, height: 844 }, '&open=head'],
  ['phone_leather', { width: 390, height: 844 }, '&mat=leather&open=outfit'],
  ['phone_hands', { width: 390, height: 844 }, '&open=mainhand'],
];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=d3d11'] });
let bad = 0;
for (const [name, vp, extra] of SHOTS) {
  const phone = vp.width < 600;
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + extra);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.waitForTimeout(900);
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const target = /show/.test(name) ? '.tb-show' : '.tb-gear';   // the Show card, else the Gear card
  await page.evaluate(t => document.querySelector(t).closest('.tb-card').scrollIntoView({ block: 'start' }), target);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}${name}.png` });
  const T = await page.evaluate(() => ({ errors: window.__tabard.errors, display: window.__tabard.actors[0]?.display }));
  const all = [...errors, ...T.errors];
  if (all.length || sideways > 0) bad++;
  console.log(name, sideways > 0 ? `SIDEWAYS ${sideways}px` : 'fits', all.length ? `ERRORS ${all.join(' | ')}` : 'no errors', JSON.stringify(T.display));
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
