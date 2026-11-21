// One still from tests/render/look.html (scenery and props up close):
//   node prototypes/wyrmroad/tests/look-shot.mjs <name> '<query>' [width height]   → tests/shots/render/look-<name>.png
import { chromium } from 'playwright';
const [name, query, w = 1280, h = 800] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('pageerror', e => console.log('ERR', e.message)); page.on('console', m => { if (m.type() === 'error') console.log('ERR', m.text()); });
await page.goto(`http://192.168.1.34:8401/prototypes/wyrmroad/tests/render/look.html?${query}`);
await page.waitForFunction(() => window.look?.ready, null, { timeout: 120000 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${new URL('./shots/render/', import.meta.url).pathname}look-${name}.png` });
await browser.close();
