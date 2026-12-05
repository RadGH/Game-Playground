// A second battle reuses the first one's bakes: prepare time, every troop type marked cached, the field still drawn
// (soldiers visible after the old army was disposed), no errors.   node prototypes/fellhost/tools/cache-check.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('console', m => m.type() === 'error' && errors.push(m.text())); page.on('pageerror', e => errors.push(String(e)));
const t0 = Date.now();
await page.goto('http://localhost:8401/prototypes/fellhost/tech.html?n=600&q=desktop&fly=0');
await page.waitForFunction(() => window.techEye?.ready, null, { timeout: 240000 });
console.log('first ready', Date.now() - t0, 'ms');
const r = await page.evaluate(() => window.techEye.rebuildArmy());
console.log('second prepare', JSON.stringify(r));
await page.evaluate(() => window.techEye.view('battle')); await page.waitForTimeout(1500);
const s = await page.evaluate(() => window.techEye.measure(4));
console.log('drawn after rebuild: near/mid/far', s.near, s.mid, s.far, 'fps', Math.round(s.fps), 'cpu ms', s.cpuMs.toFixed(1), 'near ms', s.nearMs.toFixed(2));
await page.screenshot({ path: fileURLToPath(new URL('../shots/tech/after-rebuild.png', import.meta.url)) });
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await b.close();
