// One look at the tech page's dragon: summon it, take pictures during its first pass (warning, fire) and after.
//   node prototypes/fellhost/tools/dragon-look.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = new URL('../shots/tech/', import.meta.url); mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('console', m => m.type() === 'error' && errors.push(m.text())); page.on('pageerror', e => errors.push(String(e)));
await page.goto('http://localhost:8401/prototypes/fellhost/tech.html?n=600&q=desktop');
await page.waitForFunction(() => window.techEye?.ready, null, { timeout: 240000 });
await page.evaluate(() => { window.techEye.view('wide'); document.querySelector('#panel').classList.add('folded'); });
await page.evaluate(() => window.techEye.summonDragon());
const seen = new Set();
for (let k = 0; k < 120 && seen.size < 3; k++) {
  await page.waitForTimeout(250);
  const d = await page.evaluate(() => window.techEye.dragon());
  if (!d) continue;
  for (const st of ['warn', 'breathe', 'circle']) if (d.state === st && !seen.has(st) && (st !== 'circle' || seen.size)) {
    seen.add(st); await page.screenshot({ path: fileURLToPath(new URL(`dragon-${st}.png`, OUT)) }); console.log(st, JSON.stringify(d));
  }
}
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await b.close();
