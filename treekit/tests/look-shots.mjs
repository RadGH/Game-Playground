// Close-up pictures of every species (or a few) at each detail level, the view only (no side panel), for an honest
// look before and after a change (lessons rule 74: LOOK at every species, High / Medium / Low).
//   node treekit/tests/look-shots.mjs [--base http://localhost:8401] [--tag after] [--trees oak,pine] [--lods 0,1,2] [--gallery 1] [--atlas 1]
//   → treekit/shots/<tag>-<tree>-<lod>.png (+ <tag>-gallery-<lod>.png with --gallery 1: every species side by side)
// Run it under `flock /tmp/oathwild-browser.lock` on the VM (one browser at a time).
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'look'), lods = arg('lods', '1').split(',').map(Number);
const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1300, height: 780 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${base}/treekit/?mode=one&live=0&lod=${lods[0]}`);
await page.waitForFunction(() => window.__tk?.ready, null, { timeout: 300000 });
const all = await page.evaluate(() => Object.keys(window.__tk.species || {}));
const trees = arg('trees', '') ? arg('trees', '').split(',') : all;
const stage = page.locator('#stage');
if (arg('atlas', '0') === '1') {   // the painted tuft picture itself
  const url = await page.evaluate(async () => (await import('./js/tufts.js')).tuftAtlas().canvas.toDataURL('image/png'));
  (await import('node:fs')).writeFileSync(`${out}${tag}-atlas.png`, Buffer.from(url.split(',')[1], 'base64'));
}
for (const id of trees) for (const lod of lods) {
  await page.evaluate(([id, lod]) => window.__tk.show(id, lod), [id, lod]);
  await page.waitForTimeout(900);
  await stage.screenshot({ path: `${out}${tag}-${id}-${lod}.png`, timeout: 240000 });
  const tris = await page.evaluate(() => window.__tk.view?.tris);
  console.log(id, 'lod', lod, 'triangles', tris);
}
if (arg('gallery', '0') === '1') for (const lod of lods) {
  await page.goto(`${base}/treekit/?mode=gallery&set=all&live=0&lod=${lod}`);
  await page.waitForFunction(() => window.__tk?.ready, null, { timeout: 300000 });
  await page.waitForTimeout(1500);
  await stage.screenshot({ path: `${out}${tag}-gallery-${lod}.png`, timeout: 240000 });
}
console.log('errors', errors.length, errors.slice(0, 6));
await browser.close();
process.exit(errors.length ? 1 : 0);
