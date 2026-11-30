// Pictures of a spear carried through the run loop (6 moments, side view), to look at the grip by eye.
//   node avatar-3d/tabard/tests/qa-pole-shots.mjs   → test-results/tabard-pole/run-<n>.png   (dev server 8401)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const out = fileURLToPath(new URL('../../../test-results/tabard-pole/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 700, height: 800 } });
await page.goto('http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=male&set=bare&clip=run');
await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
await page.evaluate(async () => { window.dispatchEvent(new Event('resize')); await window.__tabard.actors[0].equip('mainhand', 'fal:guard-spear'); });
for (let n = 0; n < 6; n++) { await page.waitForTimeout(130); await page.screenshot({ path: `${out}run-${n}.png` }); }
await browser.close();
console.log('pictures in', out);
