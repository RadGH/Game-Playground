// A quick look at Phaseglass in a real browser while building (not a test): opens the page with every level solved up
// to a point, runs the steps given, and saves pictures to shots/peek/.
//   node prototypes/phaseglass/tests/peek.mjs phone|desktop "<js>::<shot name>::<wait ms>" ...
// Each step's js runs in the page (window.gameEye.app is `A`). One browser at a time (tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'peek'); mkdirSync(OUT, { recursive: true });
const phone = process.argv[2] !== 'desktop', steps = process.argv.slice(3);
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 1 });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' && !/api\/|fonts\.g|games\.radgh/.test(m.text())) console.log('ERR', m.text().slice(0, 300)); });
  page.on('pageerror', e => console.log('PAGE', String(e.stack || e).slice(0, 500)));
  await page.goto(`http://localhost:8401/prototypes/phaseglass/?t=${Date.now()}`);
  await page.waitForFunction(() => window.gameEye?.app.levels);
  await page.evaluate(() => { const A = window.gameEye.app; A.save.warned = true; for (const l of A.levels) { A.save.solved[l.id] = { at: 1, moves: 5, seconds: 30 }; A.save.seen[l.chapter] = true; } A.persist(); A.go('title'); });
  for (const s of steps) {
    const [js, name, wait] = s.split('::');
    const r = await page.evaluate(js => { const A = window.gameEye.app; return (0, eval)(`(A => { ${js} })`)(A); }, js);
    if (r !== undefined) console.log(name, JSON.stringify(r));
    await page.waitForTimeout(Number(wait) || 1200);
    if (name) await page.screenshot({ path: join(OUT, `${phone ? 'phone' : 'desktop'}-${name}.jpg`), type: 'jpeg', quality: 85 });
  }
} finally { await browser.close(); }
