// Girderfall R5: a look at Act 2 in play, phone and desktop — one site from each chapter as the player first sees it, and
// the Goliath folding over (four cutters: the near legs low, the far ones high). One browser at a time.
//   node prototypes/girderfall/tests/r5-act2-look.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r5'); mkdirSync(OUT, { recursive: true });
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const SITES = ['old-square', 'ship-launch', 'fly-junction', 'mine-pit', 'down-twins', 'night-strip'];
let failed = 0; const errors = [];
const browser = await chromium.launch();
try {
  for (const tag of ['phone', 'desktop']) {
    const phone = tag === 'phone', ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2 });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(`${tag}: ${String(e).slice(0, 300)}`));
    await page.addInitScript(() => localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'));
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/girderfall/`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
    await page.evaluate(() => { const A = window.gameEye.app; A.saves.write = () => {}; A.save.settings.replay = false; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });
    for (const id of SITES) {
      await page.evaluate(id => window.gameEye.app.startJob(id, { brief: false }), id);
      await page.waitForFunction(id => { const s = window.gameEye.state(); return s.job === id && !s.loading; }, id, { timeout: 60000 });
      await page.waitForTimeout(2200);
      await page.screenshot({ path: join(OUT, `act2-${tag}-${id}.jpg`), type: 'jpeg', quality: 78 });
    }
    // the Goliath folds over
    await page.evaluate(() => window.gameEye.app.startJob('ship-goliath', { brief: false }));
    await page.waitForFunction(() => { const s = window.gameEye.state(); return s.job === 'ship-goliath' && !s.loading; }, null, { timeout: 60000 }); await page.waitForTimeout(1500);
    await page.evaluate(() => { const A = window.gameEye.app; for (const l of [...A.view.pieces.values()].filter(p => p.tag === 'leg')) { const s = Math.sign(l.pos[2]), y = s > 0 ? 5 : 22; A.job.kit.take('cutter'); A.link.act({ type: 'place', tool: 'cutter', piece: l.id, at: [l.pos[0], y, s * (9 - 7.5 * y / 30)] }); } A.link.act({ type: 'detonate' }); A.job.acted = true; A.job.goes = 1; });
    for (const [i, w] of [[0, 1400], [1, 1400], [2, 2500]]) { await page.waitForTimeout(w); await page.screenshot({ path: join(OUT, `act2-${tag}-goliath-${i}.jpg`), type: 'jpeg', quality: 78 }); }
    await page.waitForFunction(() => !!window.gameEye.app.job?.result, null, { timeout: 40000 }).catch(() => {});
    const won = await page.evaluate(() => window.gameEye.app.job.result?.won);
    if (!won) failed++; console.log(won ? 'ok  ' : 'FAIL', `${tag}: the Goliath folds over and the job is won by four cutters in the browser`);
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(errors.length ? `FAIL page errors: ${errors.join(' | ')}` : 'ok   no page errors'); if (errors.length) failed++;
process.exit(failed ? 1 : 0);
