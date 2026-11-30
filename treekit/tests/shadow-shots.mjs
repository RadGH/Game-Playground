// Round 4 (2026-11-30, owner: "the shadows are a bit too strong … too many shadows even at the tops of the trees"):
// the same trees under the same suns, before and after a shadow change, on a real graphics card.
//   node treekit/tests/shadow-shots.mjs [--base http://localhost:8401] [--tag after] [--trees oak,maple] [--lod 0] [--forest 1] [--example 1]
//   → treekit/shots/round4-<tag>-<tree>-<sun>.png, round4-<tag>-forest-<sun>.png, round4-<tag>-example.png
// Suns: "high" = the page's usual afternoon sun behind the camera's shoulder; "side" = a lower sun from the left, so
// the lit and shaded halves of each crown show side by side.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'look'), lod = +arg('lod', '0');
const trees = arg('trees', 'oak,maple,beech,apple,pine,spruce,willow').split(',');
const SUNS = { high: [70, 110, 45], side: [-110, 55, 30] };
const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async url => {
  const page = await (await browser.newContext({ viewport: { width: 1100, height: 760 } })).newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { timeout: 180000 });
  return page;
};
const page = await open(`${base}/treekit/?mode=one&live=0&wind=calm&lod=${lod}`);
await page.waitForFunction(() => window.__tk?.ready, null, { timeout: 300000 });
const stage = page.locator('#stage');
for (const id of trees) {
  await page.evaluate(([id, lod]) => window.__tk.show(id, lod), [id, lod]);
  for (const [s, off] of Object.entries(SUNS)) {
    await page.evaluate(off => window.__tk.sunAt(off), off);
    await page.waitForTimeout(700);
    await stage.screenshot({ path: `${out}round4-${tag}-${id}-${s}.png` });
  }
  console.log(id, 'done');
}
if (arg('forest', '1') === '1') {
  await page.evaluate(() => window.__tk.mode('forest'));
  await page.waitForFunction(() => window.__tk?.ready && !document.querySelector('#loading:not(.gone)'), null, { timeout: 300000 });
  await page.evaluate(() => window.__tk.look([-14, 9, 52], [0, 12, 6]));
  for (const [s, off] of Object.entries(SUNS)) {
    await page.evaluate(off => window.__tk.sunAt(off), off);
    await page.waitForTimeout(1200);
    await stage.screenshot({ path: `${out}round4-${tag}-forest-${s}.png` });
  }
}
if (arg('example', '1') === '1') {
  const ex = await open(`${base}/treekit/example.html?q=high`);
  await ex.waitForFunction(() => window.__tkx?.ready, null, { timeout: 300000 });
  await ex.waitForTimeout(1500);
  await ex.screenshot({ path: `${out}round4-${tag}-example.png` });
}
console.log('errors', errors.length, errors.slice(0, 6));
await browser.close();
process.exit(errors.length ? 1 : 0);
