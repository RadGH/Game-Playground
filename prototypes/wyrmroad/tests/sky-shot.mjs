// Ossmara's sky fire caught mid-pass (gold over Halvenhold, green over the siege): node prototypes/wyrmroad/tests/sky-shot.mjs
//   → tests/shots/render/desktop-skyfire-{gold,green}-{a,b}.png (a: her body over the street breathing; b: the lane burning)
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [name, q] of [['skyfire-gold', 'ch=halvenhold&n=2&skip=9&sky=2.5'], ['skyfire-green', 'ch=siege&n=2&skip=9&sky=2.5']]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => console.log('ERR', e.message)); page.on('console', m => { if (m.type() === 'error') console.log('ERR', m.text()); });
  await page.goto('http://192.168.1.34:8401/prototypes/wyrmroad/tests/render-demo.html?' + q);
  await page.waitForFunction(() => window.demo?.ready, null, { timeout: 120000 });
  await page.waitForFunction(() => window.demo.skyAt, null, { timeout: 30000 });
  for (let i = 0; i < 9; i++) {
    await page.waitForTimeout(250);
    const sx = await page.evaluate(() => { const f = window.demo.view.fx.acts.flyer?.obj; return f && f.visible ? window.demo.view.project(f.position.x, f.position.y, f.position.z).x : null; });
    if (sx != null && sx > 300 && sx < 1000) { await page.screenshot({ path: `/home/radgh/claude/playground/prototypes/wyrmroad/tests/shots/render/desktop-${name}-a.png` }); console.log(name, 'caught at', Math.round(sx)); break; }
  }
  await page.waitForTimeout(500); await page.screenshot({ path: `/home/radgh/claude/playground/prototypes/wyrmroad/tests/shots/render/desktop-${name}-b.png` });
  await page.close();
}
await browser.close();
