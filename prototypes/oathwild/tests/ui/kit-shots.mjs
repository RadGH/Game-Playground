// Pictures of the scenery kit gallery (tools/kit-gallery.html), a group at a time, close enough to judge each piece.
//   node prototypes/oathwild/tests/ui/kit-shots.mjs [--groups building,camp,…] [--per 6]
// Writes test-results/oathwild-look/kit-<group>.png. One browser at a time (flock /tmp/oathwild-browser.lock …).
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const groups = arg('groups', 'building,camp,shrine,ruin,barrow,loot,clutter,prop,wall,travel,rock,plant,tree').split(',');
const out = fileURLToPath(new URL('../../../../test-results/oathwild-look/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
page.on('pageerror', e => console.log('page error', e.message));
for (const g of groups) {
  await page.goto(`${base}/prototypes/oathwild/tools/kit-gallery.html?group=${g}&per=${arg('per', 6)}`);
  await page.waitForFunction(() => window.gallery?.ready, null, { timeout: 60000 });
  const n = await page.evaluate(() => window.gallery.rows.length);
  if (!n) continue;
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}kit-${g}.png` });
  console.log(g, n);
}
await browser.close();
