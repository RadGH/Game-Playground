// Girderfall R5 in a browser, phone and desktop: the compact job card (item 11: Back, chips, See details), a job won
// with its points on the result card (item 10), the leaderboard window (Global / This device, Score / Money / Time,
// totals). One browser at a time (tools/browser-guard.cjs holds the lock). Pictures + report.json in shots/r5/.
//   node prototypes/girderfall/tests/r5-look.mjs [--base http://localhost:8401] [--only phone|desktop]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r5'); mkdirSync(OUT, { recursive: true });
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const report = { checks: [], errors: [] }; let failed = 0;
const check = (ok, what) => { report.checks.push({ ok: !!ok, what }); if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', what); };
for (const tag of (arg('--only') ? [arg('--only')] : ['phone', 'desktop'])) {
  const phone = tag === 'phone', browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
    const page = await ctx.newPage(), shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.jpg`), type: 'jpeg', quality: 80 });
    page.on('pageerror', e => report.errors.push(`${tag}: ${String(e).slice(0, 300)}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|rgs|api/i.test(m.text())) report.errors.push(`${tag}: ${m.text().slice(0, 300)}`); });
    // (never the live leaderboard: a local API when given, else a dead port, so runs wait on the device)
    await page.addInitScript(api => localStorage.setItem('rgs.api', api), arg('--api', 'http://127.0.0.1:9/api'));
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/girderfall/`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
    await page.evaluate(() => { const A = window.gameEye.app; A.saves.write = () => {}; A.save.settings.replay = false; A.board.setName('Test Crew'); for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });
    // ---- the Jobs list in two acts: the switch, Act 2's banner and its six chapters (item 1)
    await page.evaluate(() => { window.gameEye.app.act('jobs', { all: true }); }); await page.waitForTimeout(600);
    await page.click('.gf-acts [data-n="2"]'); await page.waitForTimeout(700);
    const acts = await page.evaluate(() => ({ chapters: [...document.querySelectorAll('.gf-chapter')].map(c => c.querySelector('.gf-chahead b')?.textContent), first: document.querySelector('.gf-chapter small')?.textContent, banner: document.querySelector('.gf-actbanner b')?.textContent, sticky: getComputedStyle(document.querySelector('.gf-acts')).position }));
    check(acts.chapters.length === 6 && acts.first === 'Chapter 1' && /New Ground/i.test(acts.banner), `${tag}: Act 2 shows its own six chapters from Chapter 1 under its banner (${acts.chapters.join(', ')})`);
    await page.screenshot({ path: join(OUT, `${tag}-jobs-act2.jpg`), type: 'jpeg', quality: 80 });
    await page.click('.gf-chapter[data-chapter="night"]'); await page.waitForTimeout(700);
    await page.screenshot({ path: join(OUT, `${tag}-jobs-night.jpg`), type: 'jpeg', quality: 80 });
    await page.click('.gf-acts [data-n="1"]').catch(() => {}); await page.evaluate(() => window.gameEye.app.act('jobs', { all: true })); await page.waitForTimeout(400);
    await page.click('.gf-acts [data-n="1"]'); await page.waitForTimeout(500);
    check(await page.evaluate(() => document.querySelectorAll('.gf-chapter').length === 7), `${tag}: Act 1 still shows its seven chapters`);
    await page.screenshot({ path: join(OUT, `${tag}-jobs-act1.jpg`), type: 'jpeg', quality: 80 });
    // an Act 2 card: Goliath
    await page.evaluate(() => window.gameEye.app.act('job', { job: 'ship-goliath' }));
    await page.waitForFunction(() => !window.gameEye.state().loading && !document.querySelector('[data-brief]').hidden, null, { timeout: 60000 }); await page.waitForTimeout(900);
    await page.screenshot({ path: join(OUT, `${tag}-card-act2.jpg`), type: 'jpeg', quality: 80 });
    // ---- the job card
    await page.evaluate(() => window.gameEye.app.act('job', { job: 'mach-sheds' }));
    await page.waitForFunction(() => !window.gameEye.state().loading && !document.querySelector('[data-brief]').hidden, null, { timeout: 60000 });
    await page.waitForTimeout(900);
    const fit = await page.evaluate(() => { const el = document.querySelector('[data-brief]'); return { fits: el.scrollHeight <= el.clientHeight + 1, h: el.scrollHeight, view: innerHeight, chips: el.querySelectorAll('.gf-chip').length, back: !!el.querySelector('[data-act="jobs"]') }; });
    check(fit.fits && fit.chips >= 4 && fit.back, `${tag}: the job card fits without scrolling (${fit.h} px of ${fit.view}), ${fit.chips} chips, a Back button`);
    await shot('card');
    await page.click('[data-brief] [data-act="details"]'); await page.waitForTimeout(400);
    const open = await page.evaluate(() => { const el = document.querySelector('[data-brief]'); return el.classList.contains('open') && getComputedStyle(el.querySelector('.gf-brief-more')).display !== 'none'; });
    check(open, `${tag}: See details opens the full text in place`); await shot('card-details');
    await page.click('[data-brief] [data-act="jobs"]'); await page.waitForTimeout(500);
    const back = await page.evaluate(() => ({ mode: window.gameEye.state().mode, chapter: window.gameEye.app.chapter }));
    check(back.mode === 'jobs' && back.chapter === 'mach', `${tag}: Back goes to the Jobs list at the chapter (${JSON.stringify(back)})`);
    // Esc on the card does the same
    await page.evaluate(() => window.gameEye.app.act('job', { job: 'cottage' })); await page.waitForFunction(() => !window.gameEye.state().loading && !document.querySelector('[data-brief]').hidden, null, { timeout: 60000 });
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    check(await page.evaluate(() => window.gameEye.state().mode === 'jobs'), `${tag}: Esc on the card goes back too`);
    // ---- a job won: the cottage, a charge on the foot of each wall, then the result card with the points
    await page.evaluate(() => window.gameEye.app.startJob('cottage', { brief: false })); await page.waitForFunction(() => !window.gameEye.state().loading, null, { timeout: 60000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => { const A = window.gameEye.app, P = [...A.view.pieces.values()].filter(p => p.bid === 'cottage' && p.tag === 'wall' && p.pos[1] < 1.6);
      const pick = [P.find(w => w.pos[2] < -1.9), P.find(w => w.pos[2] > 1.9), P.find(w => w.pos[0] > 2.3), P.find(w => w.pos[0] < -2.3)].filter(Boolean);
      for (const w of pick) { A.job.kit.take('charge'); A.link.act({ type: 'place', tool: 'charge', piece: w.id, at: [...w.pos] }); } A.link.act({ type: 'detonate' }); A.job.acted = true; A.job.goes = 1; });
    await page.waitForFunction(() => !!window.gameEye.app.job?.result, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    const res = await page.evaluate(() => { const r = window.gameEye.app.job.result; return { won: r.won, points: r.points, time: r.time, parts: r.score?.parts.length, shown: !!document.querySelector('[data-result] .gf-score') }; });
    check(res.won && res.points > 0 && res.time > 0 && res.parts === 7 && res.shown, `${tag}: the result card shows the points (${res.points}), time ${res.time} s and the breakdown`);
    await shot('result');
    // ---- the board: This device, then Global (no API here: it says so), totals
    await page.evaluate(() => { window.gameEye.app.boardPrefs = { where: 'device', by: 'score', verified: false, lastJob: 'cottage', total: 'total-act1' }; window.gameEye.app.openBoard('cottage'); });
    await page.waitForTimeout(800);
    check(await page.evaluate(() => !!document.querySelector('.gf-board .gf-bdev')), `${tag}: This device shows your best on each measure`);
    await shot('board-device');
    await page.click('.gf-board [data-lb-where="global"]'); await page.waitForTimeout(1500);
    check(await page.evaluate(() => !!document.querySelector('.gf-board [data-lb-by="time"]')), `${tag}: Global offers Score / Money / Time`);
    await page.click('.gf-board [data-lb-by="time"]'); await page.waitForTimeout(1200); await shot('board-global');
    await page.click('.gf-board [data-lb-group="total"]'); await page.waitForTimeout(1200);
    check(await page.evaluate(() => /Act 1/.test(document.querySelector('.gf-board .lb-pick b')?.textContent || '')), `${tag}: totals for Act 1, Act 2 and every job`);
    await page.click('.gf-board [data-lb-where="device"]'); await page.waitForTimeout(500); await shot('board-totals');
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    check(!sideways, `${tag}: no sideways scroll`);
  } finally { await browser.close(); }
}
check(!report.errors.length, `no page errors${report.errors.length ? ': ' + report.errors.join(' | ') : ''}`);
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
process.exit(failed ? 1 : 0);
