// R10: the two new City Kit Ages kinds on the kit's own review page — four ages × six seeds each.
//   node prototypes/railbloom/tests/r10-models.mjs        → shots/r10/model-<kind>.png
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r10'); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
const errors = []; page.on('pageerror', e => errors.push(String(e).slice(0, 300))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
for (const kind of (process.argv[2] ? [process.argv[2]] : ['water_works', 'fire_hq'])) {
  await page.goto(`http://localhost:8401/citykit/?view=ages&agmode=kind&agkind=${kind}&t=${Date.now()}`);
  await page.waitForTimeout(3500);
  await page.screenshot({ path: join(OUT, `model-${kind}.png`) });
}
console.log('errors', errors.length, errors.slice(0, 4));
await browser.close();
