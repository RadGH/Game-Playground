// Girderfall R4 in a real browser at phone size (390 x 844, real touches) against a LOCAL rgs-api (the real server code
// on a throwaway Postgres): Bus Depot won with charges; the replay played again at 2x ends exactly where the run ended;
// the name asked once (a rude one refused); the run on the board with its replay; the Leaderboard window (your row
// highlighted, the verified mark, Verified only, a job that changed since); Watch plays your run over a fresh site.
//   start the API first (see README "Tests"), then:
//   node prototypes/girderfall/tests/r4-look.mjs [--api http://localhost:8609/api] [--base http://localhost:8401]
// Pictures in shots/r4/, report in shots/r4/report.json. One browser at a time (tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r4'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const API = arg('--api') || 'http://localhost:8609/api', URL0 = `${arg('--base') || 'http://localhost:8401'}/prototypes/girderfall/`;
const report = { when: new Date().toISOString(), checks: [] }; let failed = 0;
const check = (ok, what, extra = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${extra ? '  ' + extra : ''}`); report.checks.push({ ok: !!ok, what, extra }); if (!ok) failed++; return ok; };

// ---- the board before the player arrives: two guests, one signed-in player, one run on an older version of the job
const post = (p, body, token) => fetch(API + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }).then(r => r.json());
const stamp = Date.now().toString(36);
const signup = await post('/auth/signup', { username: `Crane${stamp}`.slice(0, 20), password: 'look test password 1' });
const tok = signup.session?.access_token;
await post('/boards/girderfall/mach-depot', { name: 'x', score: { stars: 3, spent: 1650 } }, tok);
await post('/boards/girderfall/mach-depot', { player: `d:lookguest1${stamp}aaaaaa`, name: 'Brick Betty', score: { stars: 3, spent: 1800 } });
await post('/boards/girderfall/mach-depot', { player: `d:lookguest2${stamp}aaaaaa`, name: 'Old Version Olly', score: { stars: 2, spent: 2100 }, hash: 'deadbeefdeadbeef', replay: Buffer.from('not a real replay').toString('base64') });

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(api => { localStorage.setItem('rgs.api', api); }, API);
  const page = await ctx.newPage(), errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 400)));
  page.on('dialog', d => { errors.push('BROWSER POPUP ' + d.message()); d.dismiss(); });
  const shot = n => page.screenshot({ path: join(OUT, `phone-${n}.jpg`), type: 'jpeg', quality: 80 });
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
  /** Every piece's drawn pose now. */
  const drawn = () => page.evaluate(() => [...window.gameEye.app.view.pieces.values()].map(p => [p.id, ...p.pos, ...p.q]));

  await page.goto(URL0);
  await until(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, 45000);
  await page.evaluate(() => { const A = window.gameEye.app; A.saves.write = () => {}; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; A.save.settings.replay = false; });

  // ---- Bus Depot by charges (Charge, Whole floor, one tap, Detonate)
  await page.evaluate(() => window.gameEye.app.startJob('mach-depot'));
  await until(() => { const s = window.gameEye.state(); return s.job === 'mach-depot' && !s.loading; }); await wait(1200);
  check(await page.locator('[data-brief] [data-act="board"]').count() === 1, 'the job card has a Leaderboard button');
  await shot('01-card'); await noSideScroll('the job card');
  await press('[data-act="begin"]'); await wait(800);
  await press('[data-tool="charge"]'); await press('[data-mode="floor"]'); await wait(300);
  const p = await partPoint(p => p.bid === 'depot' && p.tag === 'column' && p.pos[1] < 2);
  check(!!p, 'a ground-floor column is on screen');
  await page.touchscreen.tap(p.x, p.y); await wait(600);
  await press('[data-act="detonate"]');
  await until(() => window.gameEye.state().result, null, 60000); await wait(500);
  const s1 = await eye(); check(s1.result?.won, `won: ${s1.result?.stars} stars for $${s1.result?.spent}`);

  // ---- the name, asked once: a rude one is refused, then a good one
  await until(() => !!document.querySelector('.gf-bname-win input'), null, 20000);
  await shot('02-name');
  await page.locator('.gf-bname-win input').fill('shitbag'); await press('.gf-bname-win [type="submit"]');
  await until(() => /friendlier/.test(document.querySelector('.gf-berr')?.textContent || ''), null, 10000);
  check(true, 'a rude name is refused with a plain message'); await shot('03-name-refused');
  await page.locator('.gf-bname-win input').fill('Demo Wrecker'); await press('.gf-bname-win [type="submit"]');
  await until(() => [...document.querySelectorAll('.uk-toast, [class*="toast"]')].some(t => /On the leaderboard/.test(t.textContent)), null, 20000);
  check(true, 'the run went up: "On the leaderboard" toast'); await shot('04-sent');

  // ---- the replay again, at 2x, to its end: it stands exactly where the run stood
  await wait(1500);
  const before = new Map((await drawn()).map(r => [r[0], r]));
  await press('[data-result] [data-act="replay"]'); await wait(300);
  await press('[data-act="replay-speed"]');
  check((await eye()).replay?.speed === 2, 'the replay runs at 2x');
  await wait(1800); await shot('05-replay-2x');
  await until(() => !window.gameEye.state().replaying, null, 60000); await wait(300);
  let worst = 0, missing = 0;
  for (const r of await drawn()) { const b = before.get(r[0]); if (!b) { missing++; continue; } worst = Math.max(worst, Math.hypot(r[1] - b[1], r[2] - b[2], r[3] - b[3])); }
  check(worst < 0.02 && missing === 0 && before.size === (await drawn()).length, `the replay ends where the run ended (worst ${worst.toFixed(3)} m, ${missing} missing, ${before.size} pieces)`);

  // ---- the Leaderboard window from the result card
  await press('[data-result] [data-act="board"]');
  await until(() => document.querySelectorAll('.gf-brow').length >= 3, null, 15000); await wait(400);
  const rows = await page.$$eval('.gf-brow', els => els.map(e => ({ text: e.textContent.replace(/\s+/g, ' ').trim(), mine: e.classList.contains('mine'), ver: !!e.querySelector('.gf-bver'), watch: !!e.querySelector('.gf-bwatch'), changed: !!e.querySelector('.gf-bchanged') })));
  check(rows[0].ver && /^#1/.test(rows[0].text), 'the signed-in player is #1 with the verified mark', rows[0].text);
  const mine = rows.find(r => r.mine); check(!!mine && /Demo Wrecker/.test(mine.text) && /You/.test(mine.text) && mine.watch, 'your row is highlighted, with Watch', mine?.text);
  check(rows.some(r => /Old Version Olly/.test(r.text) && r.changed && !r.watch), 'a run on an older version of the job says "Job changed since"');
  await shot('06-board'); await noSideScroll('the leaderboard');
  await press('[data-verified="1"]');
  await until(() => document.querySelector('[data-verified="1"]')?.getAttribute('aria-pressed') === 'true' && document.querySelectorAll('.gf-brow').length >= 1 && ![...document.querySelectorAll('.gf-brow')].some(r => /Brick Betty/.test(r.textContent)), null, 15000); await wait(300);
  const vrows = await page.$$eval('.gf-brow', els => els.map(e => ({ text: e.textContent.replace(/\s+/g, ' ').trim(), ver: !!e.querySelector('.gf-bver'), mine: e.classList.contains('mine') })));
  check(vrows.filter(r => !r.mine).every(r => r.ver) && vrows.some(r => r.ver), `Verified only shows verified runs (${vrows.length} rows, yours kept below when not verified)`);
  await shot('07-verified-only');
  await press('[data-verified="0"]'); await until(() => document.querySelectorAll('.gf-brow').length >= 3, null, 15000);

  // ---- Watch your run from the board: a fresh site, the downloaded replay
  await press('.gf-brow.mine .gf-bwatch');
  await until(() => window.gameEye.state().replaying, null, 30000); await wait(2500);
  check((await eye()).replaying && !(await page.locator('.uk-win').count()), 'Watch plays the run (the window closed)');
  await shot('08-watch');
  await until(() => !window.gameEye.state().replaying, null, 60000); await wait(500);
  check(await page.locator('[data-result] [data-act="play-job"]').count() === 1 && /Demo Wrecker/.test(await page.locator('[data-result]').textContent()), 'the watch card names the player and offers Play this job');
  await shot('09-watch-card'); await noSideScroll('the watch card');

  // ---- the jobs list opens the board too
  await page.evaluate(() => window.gameEye.app.act('jobs', { all: 1 }));
  await wait(600); check(await page.locator('[data-screen="jobs"] [data-act="board"]').count() === 1, 'the Jobs list has a Leaderboards button');
  await press('[data-screen="jobs"] [data-act="board"]'); await until(() => !!document.querySelector('.gf-board'), null, 10000); await wait(1200);
  await shot('10-board-from-jobs');
  check(!errors.length, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (e) {
  check(false, 'the run finished', String(e).slice(0, 400));
  try { const pg = browser.contexts()[0].pages()[0]; await pg.screenshot({ path: join(OUT, 'phone-failed.jpg'), type: 'jpeg', quality: 70 }); console.log(await pg.evaluate(() => [...document.querySelectorAll('.gf-brow, .gf-bfilter button, .gf-bempty')].map(e => e.textContent.replace(/\s+/g, ' ') + ' ' + (e.getAttribute('aria-pressed') || '')).join(' / '))); } catch { /* closed */ }
}
await browser.close();
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
