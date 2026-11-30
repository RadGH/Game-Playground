// A picture of tools/tree-gallery.html (every species, a person for scale) at each detail level.
//   node prototypes/oathwild/tests/ui/tree-gallery-shot.mjs [--tag after]   → test-results/oathwild-trees/<tag>-gallery-<lod>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const tag = arg('tag', 'gallery');
const out = fileURLToPath(new URL('../../../../test-results/oathwild-trees/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 700 } })).newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
for (const lod of [0, 1, 2]) {
  await page.goto(`http://localhost:8401/prototypes/oathwild/tools/tree-gallery.html?lod=${lod}`);
  await page.waitForFunction(() => window.treeGallery?.ready, null, { timeout: 60000 }); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}${tag}-gallery-${lod}.png` });
  console.log('lod', lod, JSON.stringify(await page.evaluate(() => window.treeGallery.stats)));
}
console.log('errors', errors.length, errors.slice(0, 4));
await browser.close();
