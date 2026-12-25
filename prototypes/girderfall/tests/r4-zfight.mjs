// R4 (#330): the site slab seen steeply from high up on every Skyline job and the other big sites, phone size.
//   node prototypes/girderfall/tests/r4-zfight.mjs   -> shots/r4/zfight-<job>-<n>.jpg
import { chromium } from 'playwright';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r4');
const JOBS = (process.argv[2] || 'sky-harbour,sky-sisters,sky-needle,sky-crown,sky-fall,power-off,stad-stand').split(',');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
await page.goto('http://localhost:8401/prototypes/girderfall/');
await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 60000 });
for (const id of JOBS) {
  await page.evaluate(id => { const A = window.gameEye.app; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; return A.startJob(id, { brief: false }); }, id);
  await page.waitForFunction(() => !window.gameEye.state().loading, null, { timeout: 60000 });
  // steep, from far up, then sweep the camera (the flicker showed while it moved)
  for (const [n, pitch, far] of [[0, 1.42, 1], [1, 1.25, 0.7], [2, 1.05, 0.45]]) {
    await page.evaluate(([p, f]) => { const c = window.gameEye.app.view.cam; c.tPitch = p; c.tDist = c.max * f; c.tTarget.set(0, 2, 0); c.auto = 0.25; }, [pitch, far]);
    await page.waitForTimeout(1600);
    await page.screenshot({ path: join(OUT, `zfight-${id}-${n}.jpg`), type: 'jpeg', quality: 60 });
  }
  await page.evaluate(() => { window.gameEye.app.view.cam.auto = 0; });
}
console.log(errors.length ? errors.join('\n') : 'no errors');
await browser.close();
