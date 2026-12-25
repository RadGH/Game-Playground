// Girderfall R2 in a real browser at phone size (390 x 844, real touches): the new Customs House (its job card says
// both ways are open; the site), and a Machine Yard job won with charges only (Bus Depot: Charge, Whole floor, one tap
// on a column, Fire) — no machine driven. One browser at a time (tools/browser-guard.cjs holds the lock).
//   node prototypes/girderfall/tests/r2-look.mjs [--base http://localhost:8401]
// Pictures in shots/r2/, report in shots/r2/report.json.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r2'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const URL0 = `${arg('--base') || 'http://localhost:8401'}/prototypes/girderfall/`;
const report = { when: new Date().toISOString(), checks: [] }; let failed = 0;
const check = (ok, what, extra = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${extra ? '  ' + extra : ''}`); report.checks.push({ ok: !!ok, what, extra }); if (!ok) failed++; return ok; };

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const page = await ctx.newPage(), errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 400)));
  page.on('dialog', d => { errors.push('BROWSER POPUP ' + d.message()); d.dismiss(); });
  const shot = n => page.screenshot({ path: join(OUT, `phone-${n}.jpg`), type: 'jpeg', quality: 84 });
  const eye = () => page.evaluate(() => window.gameEye.state());
  const wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms = 30000) => page.waitForFunction(fn, a, { timeout: ms });
  const press = sel => page.locator(sel).first().tap();
  const partPoint = test => page.evaluate(src => {
    const A = window.gameEye.app, v = A.view, f = new Function('p', `return (${src})(p)`), r = A.screens.reserve();
    for (const p of v.pieces.values()) {
      if (!f(p)) continue;
      for (const off of [[0, 0, 0], [0, 0.4, 0], [0, -0.4, 0], [0, 0.8, 0]]) {
        const [x, y, front] = v.project([p.pos[0] + off[0], p.pos[1] + off[1], p.pos[2] + off[2]]);
        if (!front || x < 12 || x > innerWidth - 60 || y < r.top + 6 || y > innerHeight - r.bottom - 6) continue;
        const hit = v.pick(x, y); if (hit && hit.piece === p.id && document.elementFromPoint(x, y) === document.getElementById('view')) return { x, y, id: p.id };
      }
    }
    return null;
  }, test.toString());
  const noSideScroll = async where => check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `no sideways scroll (${where})`);

  await page.goto(URL0);
  await until(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, 45000);
  await page.evaluate(() => { const A = window.gameEye.app; A.saves.write = () => {}; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });

  // ---- the Customs House: its card, then the site
  await page.evaluate(() => window.gameEye.app.startJob('dock-shed'));
  await until(() => { const s = window.gameEye.state(); return s.job === 'dock-shed' && !s.loading; }); await wait(1500);
  const brief = await page.locator('[data-brief]').textContent();
  check(/The Customs House/.test(brief) && /Docklands · job 1 of/.test(brief), 'the card names the Customs House, first in Docklands', brief.slice(0, 70));
  check(/Two ways to do it: drive the excavator in, or use the (charges and cutters|cutters and charges) in the kit instead/.test(brief), 'the card says both ways are open');
  await shot('customs-card'); await noSideScroll('the job card');
  await press('[data-act="begin"]'); await wait(2500);
  const s0 = await eye();
  check(s0.mode === 'play' && s0.stats?.customs?.standing > 0.99 && s0.stats?.clock?.standing > 0.99, 'the Customs House and its clock tower stand');
  await shot('customs-site');
  await page.evaluate(() => { const v = window.gameEye.app.view; v.cam.tDist *= 0.62; v.cam.dist = v.cam.tDist; }); await wait(1600);
  await shot('customs-close');

  // ---- a Machine Yard job won with charges only
  await page.evaluate(() => window.gameEye.app.startJob('mach-depot', { brief: false }));
  await until(() => { const s = window.gameEye.state(); return s.job === 'mach-depot' && !s.loading && s.mode === 'play'; }); await wait(1200);
  await press('[data-tool="charge"]'); await press('[data-mode="floor"]'); await wait(300);
  const p = await partPoint(p => p.bid === 'depot' && p.tag === 'column' && p.pos[1] < 2);
  check(!!p, 'a ground-floor column of the depot is on screen');
  if (p) {
    await page.touchscreen.tap(p.x, p.y); await wait(600);
    const s1 = await eye(); check(s1.charges.length >= 8, `one tap: a charge on every column of the floor (${s1.charges.length})`);
    await shot('depot-charges');
    await press('[data-act="detonate"]'); await wait(2200); await shot('depot-blast');
    await until(() => window.gameEye.state().replaying || window.gameEye.state().result, null, 45000);
    if ((await eye()).replaying) { await wait(2500); await shot('depot-replay'); await press('[data-act="replay-skip"]'); }
    await until(() => window.gameEye.state().result, null, 45000); await wait(800);
    const s2 = await eye(), ran = await page.evaluate(() => Object.values(window.gameEye.app.job.vehicleRan || {}).reduce((n, x) => n + x, 0));
    check(s2.result?.won && s2.result.stars >= 2, `won with charges: ${s2.result?.stars} stars for $${s2.result?.spent}`);
    check(!ran, 'no machine was driven');
    await shot('depot-result'); await noSideScroll('the result card');
  }
  check(!errors.length, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (e) { check(false, 'the run finished', String(e).slice(0, 300)); }
await browser.close();
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
