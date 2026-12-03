// node avatar-3d/tabard/tools/anim-bake.mjs [kit,kit…]   — samples Chibi 2.6's clips per weapon kit (tools/anim-bake.html)
// and writes avatar-3d/tabard/data/anims/chibi-<kit>.json. Dev server 8401 must be up. Takes the machine-wide browser lock.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const kits = process.argv[2] || '';
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('pageerror', e.message)); page.on('console', m => { if (m.type() === 'error') console.log('console', m.text()); });
  await page.goto('http://localhost:8401/avatar-3d/tabard/tools/anim-bake.html' + (kits ? '?kits=' + kits : ''));
  await page.waitForFunction(() => window.__bake, null, { timeout: 300000 });
  const data = await page.evaluate(() => window.__bake);
  for (const [k, f] of Object.entries(data)) {
    const s = JSON.stringify(f);
    writeFileSync(new URL(`../data/anims/chibi-${k}.json`, import.meta.url), s);
    console.log(k.padEnd(10), (s.length / 1024).toFixed(0).padStart(5) + ' KB', Object.entries(f.clips).map(([c, v]) => `${c}${v.once ? '' : '~'}${v.handsFree ? '*' : ''}`).join(' '));
  }
} finally { await browser.close(); }
