// Girderfall R1 stage 5: the skyscrapers' glass and crowns, and the sandbox's Skyscraper Yard, on a phone and a desktop.
// One browser at a time (tools/browser-guard.cjs holds the lock).
//   node prototypes/girderfall/tests/r1-sky.mjs [--base http://localhost:8401]
// Pictures in shots/r1/sky-<tag>-<site>-<view>.jpg.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r1'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const URL0 = `${arg('--base') || 'http://localhost:8401'}/prototypes/girderfall/`;
let failed = 0;
for (const tag of ['phone', 'desktop']) {
  const phone = tag === 'phone', browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 1 });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
    await page.goto(URL0);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
    await page.evaluate(() => { const A = window.gameEye.app; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });
    for (const [id, sandbox] of [['sky-fall', false], ['sky-sisters', false], ['sb-towers', true]]) {
      await page.evaluate(([id, sandbox]) => window.gameEye.app.startJob(id, { brief: false, sandbox }), [id, sandbox]);
      await page.waitForFunction(id => { const s = window.gameEye.state(); return s.job === id && !s.loading; }, id, { timeout: 60000 });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: join(OUT, `sky-${tag}-${id}-far.jpg`), type: 'jpeg', quality: 84 });
      // closer: half way up the tallest tower
      await page.evaluate(() => { const v = window.gameEye.app.view; v.cam.tDist *= 0.45; v.cam.tTarget.y *= 1.1; });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: join(OUT, `sky-${tag}-${id}-near.jpg`), type: 'jpeg', quality: 84 });
      const st = await page.evaluate(() => window.gameEye.state());
      console.log(tag, id, 'frame', st.frameMs, 'draws', st.draws, 'tris', st.tris, 'panes', st.fx?.panes);
    }
    if (errors.length) { failed++; console.log('ERRORS', errors); }
  } finally { await browser.close(); }
}
process.exit(failed ? 1 : 0);
