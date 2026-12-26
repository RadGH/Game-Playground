// Tower City in a browser, phone and desktop: the title, the levels, a Daily run built up, the stress view and a part
// card, the menu, the Graphics window, the result card and the leaderboard window. One browser at a time (the
// machine-wide lock in tools/browser-guard.cjs). Pictures + report.json in shots/<tag>/.
//   node prototypes/towercity/tests/look.mjs [--base http://localhost:8401] [--only phone|desktop] [--out r0] [--level plain]
//   [--api http://127.0.0.1:8609/api]   (never the live API: a dead port by default, so runs wait on the device)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', arg('--out', 'r0')); mkdirSync(OUT, { recursive: true });
const report = { checks: [], errors: [] }; let failed = 0;
const check = (ok, what) => { report.checks.push({ ok: !!ok, what }); if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', what); };
const eye = page => page.evaluate(() => window.gameEye.state());
for (const tag of (arg('--only') ? [arg('--only')] : ['phone', 'desktop'])) {
  const phone = tag === 'phone', browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
    ctx.setDefaultTimeout(150000);                                      // (screenshots on a busy machine can take a while)
    const page = await ctx.newPage(), shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.jpg`), type: 'jpeg', quality: 82 });
    page.on('pageerror', e => report.errors.push(`${tag}: ${String(e).slice(0, 400)}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|rgs|api|fonts/i.test(m.text())) report.errors.push(`${tag}: ${m.text().slice(0, 400)}`); });
    await page.addInitScript(api => { localStorage.setItem('rgs.api', api); localStorage.setItem('towercity.save', JSON.stringify({ helped: true, settings: { sound: 'off', quality: 'high' } })); localStorage.setItem('rgs.board.name', 'Test Crew'); }, arg('--api', 'http://127.0.0.1:9/api'));
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/towercity/`, { timeout: 120000, waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 180000 });
    await page.waitForTimeout(2500);
    await shot('title');
    check((await eye(page)).top > 20, `${tag}: the title shows a tower that built itself (${(await eye(page)).top} m)`);
    await page.evaluate(() => window.gameEye.app.act('levels')); await page.waitForTimeout(1200); await shot('levels');
    check(await page.evaluate(() => document.querySelectorAll('.ll-lcard').length === 6), `${tag}: six level cards`);
    // (a manual drop first, on a run of its own; then a run the builder plays: the Flat Plain on free seed 38 stands tall)
    await page.evaluate(() => window.gameEye.app.startRun({ level: 'plain', mode: 'free', seed: 5 }));
    await page.waitForFunction(() => window.gameEye.state().hook.phase === 'ready', null, { timeout: 120000 });
    if (phone) await page.tap('#view', { position: { x: 195, y: 420 } }); else await page.keyboard.press('Space');
    await page.waitForTimeout(1500);
    check((await eye(page)).log >= 1, `${tag}: ${phone ? 'a tap' : 'Space'} dropped the piece`);
    await page.evaluate(([lv, seed]) => window.gameEye.app.startRun(seed ? { level: lv || 'plain', mode: 'seed', seedKey: seed } : { level: lv || 'plain', mode: 'free', seed: 38 }), [arg('--level', null), arg('--seed', null)]);
    await page.waitForTimeout(2600); await shot('play-start');
    await page.evaluate(() => window.gameEye.app.advance(90)); await page.waitForTimeout(1800); await shot('play-mid');
    let s = await eye(page); check(s.placed >= 6, `${tag}: built up (${s.placed} pieces standing, ${s.top} m)`);
    // stress overlay + a part card
    await page.click('[data-act="stress"]'); await page.waitForTimeout(600);
    const pt = await page.evaluate(() => { const A = window.gameEye.app, ps = A.sim.cityPieces(); const p = ps.sort((a, b) => b.pose.y - a.pose.y)[Math.min(2, ps.length - 1)]; return A.view.project(p.pose.x, p.pose.y); });
    if (phone) await page.tap('#view', { position: { x: pt[0], y: pt[1] } }); else await page.mouse.click(pt[0], pt[1]);
    await page.waitForTimeout(700); await shot('stress');
    check(await page.evaluate(() => !document.querySelector('[data-part]').hidden), `${tag}: a tap on a part in the stress view opens its card`);
    await page.click('[data-act="part-close"]').catch(() => {}); await page.click('[data-act="stress"]'); await page.waitForTimeout(300);
    await page.evaluate(() => window.gameEye.app.advance(120)); await page.waitForTimeout(1800); await shot('play-tall');
    // look down and back up
    await page.mouse.move(phone ? 195 : 683, 400);
    if (phone) { const cdp = await ctx.newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 600 }] }); for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: 600 - k * 30 }] }); await page.waitForTimeout(25); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(40); }
    await page.waitForTimeout(1200); await shot('looked-down');
    check(await page.evaluate(() => !document.querySelector('[data-act="top"]').hidden), `${tag}: looking down shows Back to the top`);
    if (!(await eye(page)).result) { await page.click('[data-act="top"]'); await page.waitForTimeout(1000); }
    // menu, graphics (and on: when the run is over the card is shown below them)
    await page.evaluate(() => window.gameEye.app.act('menu')); await page.waitForTimeout(500); await shot('menu');
    await page.evaluate(() => { window.gameEye.app.windows.closeAll(); window.gameEye.app.act('settings'); }); await page.waitForTimeout(300);
    await page.click('[data-gfx]'); await page.waitForTimeout(500); await shot('graphics');
    await page.evaluate(() => window.gameEye.app.windows.closeAll());
    // to the end
    await page.evaluate(() => { const A = window.gameEye.app; A.advance(500); if (!A.sim.result) { A.sim.act('finish'); A.advance(12); } });
    await page.waitForFunction(() => !document.querySelector('[data-result]').hidden, null, { timeout: 120000 }); await page.waitForTimeout(1500);
    await shot('result');
    s = await eye(page); check(!!s.result, `${tag}: the run ended with a result (${s.result?.height} m, ${s.result?.points} points, ${s.result?.reason})`);
    const fits = await page.evaluate(() => { const c = document.querySelector('.ll-rcard').getBoundingClientRect(); return c.height <= innerHeight; }); check(fits, `${tag}: the result card fits the screen`);
    if (arg('--seed', null)) { await page.waitForFunction(() => /#\d/.test(document.querySelector('[data-rboard]')?.textContent || ''), null, { timeout: 60000 }).catch(() => {}); const line = await page.evaluate(() => document.querySelector('[data-rboard]')?.textContent || ''); check(/#\d/.test(line), `${tag}: the run went on the leaderboard (${line.trim().slice(0, 80)})`); await shot('result-board'); }
    await page.evaluate(() => window.gameEye.app.act('board', { board: window.gameEye.app.run?.board || window.gameEye.app.daily.key })); await page.waitForTimeout(2000); await shot('board');
    await page.evaluate(() => window.gameEye.app.windows.closeAll());
    await page.evaluate(() => window.gameEye.app.act('help')); await page.waitForTimeout(400); await shot('help');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); check(wide, `${tag}: no sideways scroll`);
  } finally { await browser.close(); }
}
check(report.errors.length === 0, `no page errors (${report.errors.length})${report.errors.length ? `: ${report.errors.slice(0, 3).join(' | ')}` : ''}`);
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `${failed} failed` : 'all ok', '->', OUT);
process.exit(failed ? 1 : 0);
