// node avatar-3d/tabard/anim-test/medium/bake.mjs   — writes chibi-src.json next to it (dev server 8401 must be up)
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('pageerror', e.message)); page.on('console', m => { if (m.type() === 'error') console.log('console', m.text()); });
  await page.goto('http://localhost:8401/avatar-3d/tabard/anim-test/medium/bake.html');
  await page.waitForFunction(() => window.__bake, null, { timeout: 120000 });
  const data = await page.evaluate(() => window.__bake);
  writeFileSync(new URL('./chibi-src.json', import.meta.url), JSON.stringify(data));
  console.log(Object.keys(data.clips).map(k => k + ' ' + data.clips[k].frames.length).join('\n'));
  console.log(JSON.stringify(data.rigs.twohand.names), JSON.stringify(data.rigs.twohand.hold));
} finally { await browser.close(); }
