// Quick look at one page view from chosen cameras (GPU chromium): node housekit/tests/look.mjs "<query>" out.png [px,py,pz,tx,ty,tz]…
// e.g. node housekit/tests/look.mjs "mode=market" shots/x.png -10,6,-14,0,1.5,0   (several cameras → out-1.png, out-2.png…)
import { chromium } from 'playwright';
const [q, out, ...cams] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(`http://localhost:8401/housekit/?${q}`);
await page.waitForFunction(() => window.__hk?.ready, null, { timeout: 180000 });
await page.waitForTimeout(1500);
const list = cams.length ? cams : [null];
for (let i = 0; i < list.length; i++) {
  if (list[i]) await page.evaluate(c => { const { camera, controls } = window.__hk; camera.position.set(c[0], c[1], c[2]); controls.target.set(c[3], c[4], c[5]); controls.update(); }, list[i].split(',').map(Number));
  await page.waitForTimeout(600);
  const f = list.length > 1 ? out.replace(/\.png$/, `-${i + 1}.png`) : out;
  await page.screenshot({ path: f, clip: { x: 0, y: 115, width: 920, height: 605 } });
  console.log(f);
}
if (errors.length) console.log('errors:', errors.join(' | '));
await browser.close();
