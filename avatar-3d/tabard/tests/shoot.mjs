// Screenshot helper for Tabard: node avatar-3d/tabard/tests/shoot.mjs "<query>" <out.png> [width height] [extra wait ms]
import { chromium } from 'playwright';
const [query = 'tab=dress', out = 'shot.png', w = '1280', h = '800', extra = '1500'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
page.on('console', m => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', e => logs.push('pageerror: ' + e.message));
await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?${query}`);
await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 }).catch(e => logs.push('not ready: ' + e.message));
await page.waitForTimeout(+extra);
await page.screenshot({ path: out });
const info = await page.evaluate(() => ({ tab: window.__tabard?.tab, errors: window.__tabard?.errors, stats: window.__tabard?.stats?.() }));
console.log(JSON.stringify(info));
console.log(logs.join('\n'));
await browser.close();
