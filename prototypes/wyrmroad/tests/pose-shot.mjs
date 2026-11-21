// One pose sheet (tests/render/poses.html) as a picture:
//   node prototypes/wyrmroad/tests/pose-shot.mjs <name> '<query>'   → tests/shots/render/poses-<name>.png
import { chromium } from 'playwright';
const [name, query] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
page.on('pageerror', e => console.log('ERR', e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text()); });
await page.goto(`http://192.168.1.34:8401/prototypes/wyrmroad/tests/render/poses.html?${query}`);
await page.waitForFunction(() => window.posesReady, null, { timeout: 180000 });
await page.screenshot({ path: `${new URL('./shots/render/', import.meta.url).pathname}poses-${name}.png`, fullPage: true });
await browser.close();
