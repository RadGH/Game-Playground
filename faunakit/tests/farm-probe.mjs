// Dump the Farm view's farm-day animals after a while (debug aid): node faunakit/tests/farm-probe.mjs [query] [seconds]
import { chromium } from 'playwright';
const qs = process.argv[2] || 'view=farm&mode=day&time=morning', secs = +(process.argv[3] || 20);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
page.on('pageerror', e => console.log('ERR', e.message));
await page.goto('http://localhost:8401/faunakit/?' + qs);
await page.waitForFunction(() => window.__fk?.ready, null, { timeout: 120000 });
for (let i = 0; i < secs / 5; i++) {
  await page.waitForTimeout(5000);
  console.log(await page.evaluate(() => window.__fk.farm ? window.__fk.farm.animals.map(a => `${a.id}:${a.state[0]}${a.pose[0]} ${a.x.toFixed(1)},${a.z.toFixed(1)}`).join(' ') : JSON.stringify(window.__fk.valley || {})));
}
await browser.close();
