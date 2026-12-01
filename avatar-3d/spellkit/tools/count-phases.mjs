// Spell Lab: cast each named visual (manual clock) and count the effects it starts by phase — proves an emitter really
// shoots its children and an area really drops its pieces, without a screenshot.
//   node avatar-3d/spellkit/tools/count-phases.mjs <id>[@seconds] …   (dev server on 8401)
import { chromium } from 'playwright';
const URL_ = process.env.LAB_URL || 'http://localhost:8401/avatar-3d/spellkit/index.html?bare=1';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(URL_);
await page.waitForFunction(() => window.__lab?.ready, null, { timeout: 120000 });
for (const a of process.argv.slice(2)) {
  const [id, s = '6'] = a.split('@');
  const out = await page.evaluate(async ([id, sec]) => {
    const L = window.__lab; L.manual(true); L.kit.clear();
    const seen = new Set(), by = {};
    L.begin(id);
    let peak = 0;
    for (let k = 0; k < sec * 60; k++) {
      await new Promise(r => setTimeout(r));
      L.advance(1 / 60);
      for (const fx of L.kit.effects) if (!seen.has(fx)) { seen.add(fx); by[fx.phase] = (by[fx.phase] || 0) + 1; }
      peak = Math.max(peak, L.kit.liveParticles());
    }
    L.advance(12);
    return { by, peak, after: L.kit.stats().effects, stolen: L.kit.stats().stolen };
  }, [id, Number(s)]);
  console.log(id, JSON.stringify(out));
}
if (errors.length) console.log('errors', errors);
await browser.close();
