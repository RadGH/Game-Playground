// Before / after pictures for the K2 rebuild: every vehicle, trailer and attachment from a 3/4 view and from Larkfield's
// own camera (looking north, pitched 50° down), one PNG each, then a contact sheet per view.
//   node vehiclekit/tests/rebuild-shots.mjs <before|after> [--base http://localhost:8401] [--only id,id]
//   → vehiclekit/shots/rebuild/<label>/<id>_tq.png, <id>_game.png
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const label = process.argv[2] || 'after';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const ALL = ['bicycle', 'hatchback', 'pickup', 'jeep', 'boxtruck', 'tractor_red', 'tractor_cab', 'trailer', 'livestock_trailer', 'tiller', 'wide_tiller', 'seeder', 'waterer', 'harvester', 'mower', 'log_grapple', 'snow_plough'];
const only = arg('only', '') ? arg('only').split(',') : ALL;
const out = fileURLToPath(new URL(`../shots/rebuild/${label}/`, import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 900, height: 640 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
for (const id of only) for (const [view, qs] of [['tq', ''], ['game', '&cam=game']]) {
  await page.goto(`${base}/vehiclekit/?v=${id}&turn=0&spin=0${qs}`);
  await page.waitForFunction(() => window.__vk?.ready, null, { timeout: 60000 });
  await page.waitForTimeout(900);
  await page.locator('#stage canvas').screenshot({ path: `${out}${id}_${view}.png` });
}
console.log('shots', label, only.length * 2, 'errors', errors.length, errors.slice(0, 5));
await browser.close();
