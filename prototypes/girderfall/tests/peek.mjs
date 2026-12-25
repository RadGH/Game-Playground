// A quick look at Girderfall in a real browser (one browser at a time: tools/browser-guard.cjs holds the lock).
//   node prototypes/girderfall/tests/peek.mjs [--phone] [--job office] [--sandbox] [--quality high] [--do "js run in the page"] [--wait 4] [--shots 3] [--every 1.5] [--name look]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'peek'); mkdirSync(OUT, { recursive: true });
const arg = (n, d = null) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d), has = n => process.argv.includes(n);
const phone = has('--phone'), W = phone ? 390 : 1280, H = phone ? 844 : 800, name = arg('--name', 'look');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 1 });
const page = await ctx.newPage(); const errors = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 400)}`); });
page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 600)));
await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/girderfall/${arg('--query', '')}`);
try {
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 40000 });
  if (arg('--quality')) await page.evaluate(q => window.gameEye.app.setSetting('quality', q), arg('--quality'));
  if (arg('--job')) { await page.evaluate(([id, sb]) => { const A = window.gameEye.app; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; return A.startJob(id, { sandbox: sb, brief: false }); }, [arg('--job'), has('--sandbox')]); await page.waitForFunction(() => !window.gameEye.state().loading, null, { timeout: 30000 }); }
  await page.waitForTimeout(1200);
  if (arg('--do')) await page.evaluate(arg('--do'));
  const n = Number(arg('--shots', 1)), every = Number(arg('--every', 1.5));
  await page.waitForTimeout(Number(arg('--wait', 1)) * 1000);
  for (let i = 0; i < n; i++) { await page.screenshot({ path: join(OUT, `${name}${phone ? '-phone' : ''}${n > 1 ? '-' + i : ''}.png`) }); if (i < n - 1) await page.waitForTimeout(every * 1000); }
  const s = await page.evaluate(() => window.gameEye.state());
  console.log(JSON.stringify({ mode: s.mode, job: s.job, simMs: s.simMs, frameMs: s.frameMs, quality: s.quality, fx: s.fx, draws: s.draws, tris: s.tris, sim: s.sim, stats: s.stats, result: s.result, spent: s.spent }));
} catch (e) { console.log('FAILED', String(e).slice(0, 300)); await page.screenshot({ path: join(OUT, `${name}-failed.png`) }).catch(() => {}); }
console.log(errors.length ? errors.slice(0, 12).join('\n') : 'no console errors');
await browser.close();
