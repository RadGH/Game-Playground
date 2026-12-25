// Girderfall R5 items 6 + 8 in a browser: a frame sequence of a high-rise falling (the glass breaking in a wave, the
// floor plates breaking up), on a phone. Run against the stable server (8400: before) and dev (8401: after).
// One browser at a time (tools/browser-guard.cjs holds the lock).
//   node prototypes/girderfall/tests/r5-glass-look.mjs --tag after [--base http://localhost:8401] [--job sky-harbour]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r5'); mkdirSync(OUT, { recursive: true });
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const tag = arg('--tag', 'after'), id = arg('--job', 'sky-harbour'), axis = Number(arg('--axis', 0));
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
  await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/girderfall/`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
  await page.evaluate(() => { const A = window.gameEye.app; A.saves.write = () => {}; A.save.settings.replay = false; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });
  await page.evaluate(id => window.gameEye.app.startJob(id, { brief: false }), id);
  await page.waitForFunction(id => { const s = window.gameEye.state(); return s.job === id && !s.loading; }, id, { timeout: 60000 });
  await page.waitForTimeout(1500);
  // fell every tower on the site the way the test plans do: cutters / charges on the columns of one side, a charge on the core
  await page.evaluate(axis => {
    const A = window.gameEye.app, P = [...A.view.pieces.values()], place = (tool, p) => A.link.act({ type: 'place', tool, piece: p.id, at: [...p.pos] });
    for (const bid of new Set(P.filter(p => p.kind === 'part').map(p => p.bid))) {
      const mine = P.filter(p => p.bid === bid && p.kind === 'part'), xs = mine.map(p => p.pos[axis]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
      for (const c of mine.filter(p => p.tag === 'column' && p.pos[1] < 3.4 && p.pos[axis] > mid)) place(c.m === 'steel' ? 'cutter' : 'charge', c);
      const core = mine.find(p => p.tag === 'core' && p.pos[1] < 3.4); if (core) place('charge', core);
    }
    A.link.act({ type: 'detonate' }); A.job.acted = true;
  }, axis);
  const t0 = Date.now(), sh = () => page.evaluate(() => window.gameEye.state().sim?.shatters || 0);
  // wait for the fall to start (glass past the blast's own), then a frame every 0.3 s
  let k = 0, last = 0;
  while (Date.now() - t0 < 40000) { const n = await sh(); if (n > last + 30 && Date.now() - t0 > 1500) break; last = Math.max(last, n); await page.waitForTimeout(150); }
  const seq = [];
  for (let i = 0; i < 24; i++) { const n = await sh(); seq.push(n); await page.screenshot({ path: join(OUT, `glass-${tag}-${id}-${String(k++).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 70 }); await page.waitForTimeout(300); }
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const v = window.gameEye.app.view; v.cam.tDist *= 0.6; v.cam.tTarget.y = 2; });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(OUT, `slabs-${tag}-${id}.jpg`), type: 'jpeg', quality: 80 });
  console.log(tag, id, 'panes broken at each frame:', seq.join(' '), errors.length ? `ERRORS ${errors.join(' | ')}` : 'no page errors');
} finally { await browser.close(); }
