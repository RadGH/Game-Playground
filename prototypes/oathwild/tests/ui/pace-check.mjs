// Frame pacing in the real game (P1 2026-12-05, "runs cooler"): desktop + phone-sized page, a world server of its own.
// Counts the frames the game really draws (view.render calls) over 3 s for: the default limit (60), Settings → Graphics
// → 30 a second (clicked in the real Settings window, which also shows the Frame rate limit + Render scale rows),
// a full window over the world (the bag: 30), the window losing focus (20), back to Unlimited; Render scale 50 % halves
// the drawing size live; zero page errors. Screenshot of the Graphics tab → shots/perf/<device>-settings-graphics.png
//   node prototypes/oathwild/tests/ui/pace-check.mjs [--base http://localhost:8401] [--only desktop|phone]
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null), PORT = 8697;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'perf'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-pace-check'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start')), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };

const browser = await chromium.launch();
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  if (only && only !== tag) continue;
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = (await app.net.request({ t: 'charNew', name: 'Pace Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars')).made;
    const w = (await app.net.request({ t: 'worldNew', name: 'Pace', public: false }, 'worlds')).made;
    app.net.world = w; app.net.char = c;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
  await page.evaluate(() => { for (const id of Object.keys(window.app.W.book.quests)) window.app.net.send({ t: 'devQuest', id }); });
  await page.waitForTimeout(3000);
  await page.evaluate(() => { window.app.closeAll(); document.querySelectorAll('.ow-chap').forEach(n => n.remove()); });
  // drawn frames a second: view.render calls over 3 s
  const rate = () => page.evaluate(async () => {
    const v = window.app.view, orig = v.render; let n = 0;
    v.render = function () { n++; return orig.apply(this, arguments); };
    await new Promise(r => setTimeout(r, 3000));
    v.render = orig; return Math.round(n / 3);
  });
  const screenHz = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }));
  console.log(`${tag}: this browser refreshes ${screenHz} times a second; settings ${JSON.stringify(await page.evaluate(() => ({ fpsCap: window.app.settings.fpsCap, renderScale: window.app.settings.renderScale, quality: window.app.settings.quality, bench: window.app.settings.bench || null })))}`);
  const r60 = await rate();
  check(r60 >= Math.min(screenHz, 60) * 0.85 && r60 <= 62, `${tag}: default limit draws ~${Math.min(screenHz, 60)} a second (${r60})`);
  // Settings → Graphics: the rows are there; pick 30 a second
  await page.evaluate(() => window.app.openWindow('settings', { tab: 'graphics' }));
  await page.waitForSelector('[data-fps="30"]', { timeout: 20000 });
  const rows = await page.evaluate(() => ({ fps: document.querySelectorAll('[data-fps]').length, scale: document.querySelectorAll('[data-scale]').length, on60: !!document.querySelector('[data-fps="60"].ow-set-on'), onAuto: !!document.querySelector('[data-scale="auto"].ow-set-on') }));
  check(rows.fps === 4 && rows.scale === 5 && rows.on60 && rows.onAuto, `${tag}: Graphics tab shows Frame rate limit (4) + Render scale (5), 60 and Auto picked ${JSON.stringify(rows)}`);
  await page.screenshot({ path: join(OUT, `${tag}-settings-graphics.png`) });
  await page.click('[data-fps="30"]');
  const rCovered = await rate();                          // (the settings window still covers the world)
  check(rCovered >= 24 && rCovered <= 32, `${tag}: with the settings window open, 30 a second (${rCovered})`);
  // Render scale 50 %: the drawing buffer halves (no reload)
  const before = await page.evaluate(() => window.app.view.renderer.getContext().drawingBufferWidth);
  await page.click('[data-scale="50"]');
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ w: window.app.view.renderer.getContext().drawingBufferWidth, dpr: devicePixelRatio, css: innerWidth }));
  check(Math.abs(after.w - after.css * after.dpr * 0.5) <= 2, `${tag}: Render scale 50% draws ${after.w} px wide (was ${before}, screen ${after.css * after.dpr})`);
  await page.click('[data-scale="auto"]');
  await page.evaluate(() => window.app.closeAll());
  await page.waitForTimeout(400);
  const r30 = await rate();
  check(r30 >= 25 && r30 <= 32, `${tag}: limit 30 draws ~30 a second (${r30})`);
  // a full window over the world (the bag) at Unlimited: 30 a second
  await page.evaluate(() => { window.app.settings.fpsCap = 0; window.app.saveSettings(); });
  const rFree = await rate();
  check(rFree >= screenHz * 0.85, `${tag}: Unlimited draws every refresh (${rFree} of ${screenHz})`);
  await page.evaluate(() => window.app.openWindow('bag'));
  await page.waitForTimeout(600);
  const covered = await page.evaluate(() => window.app.pace.covered());
  const rBag = await rate();
  if (covered) check(rBag >= 24 && rBag <= 32, `${tag}: under the bag window 30 a second (${rBag})`);
  else console.log(`${tag}: the bag is a see-through window here (no shade): ${rBag} a second`);
  await page.evaluate(() => window.app.closeAll());
  // the window loses focus: 20 a second
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  const rBlur = await rate();
  check(rBlur >= 16 && rBlur <= 22, `${tag}: window not focused, 20 a second (${rBlur})`);
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await page.evaluate(() => { window.app.settings.fpsCap = 60; window.app.saveSettings(); });
  check(errors.length === 0, `${tag}: 0 page errors${errors.length ? ' — ' + errors.slice(0, 4).join(' | ') : ''}`);
  await ctx.close();
}
await browser.close();
server.kill();
console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
