// Owner reports 2026-12-05 in a real page, desktop + phone, on this tree's world server (own port 8691, throw-away saves):
//   #268 the creator and the wardrobe keep the turned view while a face detail is picked; Pause / Play holds the idle;
//   #265 a waiting level shows the up-arrow beside "Level N" (a tap opens the level-up window), no chat line per kill;
//   #264 a new chapter's card waits while the talk window is open and shows once it is closed;
//   #269 the action bar and spellbook pictures sit in a frame.
// Zero page errors. Screenshots shots/reports-1205/.
//   node prototypes/oathwild/tests/ui/reports-1205.mjs [--base http://localhost:8401] [--only desktop|phone]
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null), PORT = 8691;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'reports-1205'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-reports-1205'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const fails = [];
const check = (ok, what) => { log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };

const browser = await chromium.launch();
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  if (only && only !== tag) continue;
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  const shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.png`), timeout: 120000 });
  const click = async sel => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); if (phone) await l.tap(); else await l.click(); };
  /** Turn the hero on a preview canvas by dragging across it (the canvas's own pointer handlers). */
  async function turn(canvasSel) {
    const box = await page.locator(canvasSel).first().boundingBox();
    const y = box.y + box.height * 0.55, x0 = box.x + box.width * 0.35;
    await page.evaluate(([sel, x0, y]) => {
      const c = document.querySelector(sel), ev = (t, x) => c.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 7, bubbles: true, pointerType: 'touch', isPrimary: true }));
      ev('pointerdown', x0); for (let i = 1; i <= 10; i++) ev('pointermove', x0 + i * 12); ev('pointerup', x0 + 120);
    }, [canvasSel, x0, y]);
    await page.waitForTimeout(400);
  }
  /** Pick a face detail the way a player does: the first row's "next" arrow, else its first colour swatch. */
  async function pickFaceDetail(root) {
    const step = page.locator(`${root} [data-row] [data-step="1"]`).first();
    if (await step.count()) { if (phone) await step.tap(); else await step.click(); return 'arrow'; }
    await click(`${root} [data-row] [data-swatch]`); return 'swatch';
  }
  try {
    await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });

    // ---- #268 the creator
    await page.evaluate(() => window.app.go('creator', { from: 'title' }));
    await page.waitForFunction(() => window.app.screen?.preview?.ready, null, { timeout: 120000 });
    await click('.scr-creator-tabs [data-tab="face"]');
    await page.waitForTimeout(1200);                       // the camera eases in on the face
    await turn('.scr-creator-canvas');
    const c0 = await page.evaluate(() => window.app.screen.preview.view);
    const how = await pickFaceDetail('.scr-creator');
    await page.waitForTimeout(900);
    const c1 = await page.evaluate(() => window.app.screen.preview.view);
    check(Math.abs(c0.yaw) > 0.3 && Math.abs(c1.yaw - c0.yaw) < 0.02 && c1.focus === 'face', `#268 creator: turned to ${c0.yaw.toFixed(2)}, picked a face detail (${how}), still ${c1.yaw.toFixed(2)}`);
    await pickFaceDetail('.scr-creator'); await page.waitForTimeout(500);
    const c2 = await page.evaluate(() => window.app.screen.preview.view);
    check(Math.abs(c2.yaw - c0.yaw) < 0.02, `#268 creator: a second pick keeps it too (${c2.yaw.toFixed(2)})`);
    await click('.scr-creator [data-act="pause"]');
    const paused = await page.evaluate(() => ({ p: window.app.screen.preview.paused, pressed: document.querySelector('.scr-creator [data-act="pause"]').getAttribute('aria-pressed'), text: document.querySelector('.scr-creator [data-act="pause"]').textContent.trim() }));
    check(paused.p === true && paused.pressed === 'true' && /Play/.test(paused.text), `#268 creator Pause holds the idle: ${JSON.stringify(paused)}`);
    await shot('1-creator-turned-paused');
    await click('.scr-creator [data-act="pause"]');
    check(await page.evaluate(() => window.app.screen.preview.paused === false), '#268 creator Play moves again');

    // ---- into a world (a fresh hero, the way the tests make one)
    await page.evaluate(async () => {
      const app = window.app;
      const c = (await app.net.request({ t: 'charNew', name: 'Report Checker', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'female' } }, 'chars')).made;
      const w = (await app.net.request({ t: 'worldNew', name: 'Reports', public: false }, 'worlds')).made;
      app.net.world = w; app.net.char = c;
      const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
      app.go('play', { enter: e });
    });
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
    await page.waitForTimeout(1500);
    // the arrival card (chapter I) shows and goes by itself
    await page.waitForFunction(() => !document.querySelector('.ow-chap'), null, { timeout: 20000, polling: 250 }).catch(() => {});

    // ---- #269 the bar frame
    const frame = await page.evaluate(() => { const p = document.querySelector('.hud-slot > .ik-picture'); if (!p) return null; const r = p.getBoundingClientRect(), s = p.closest('.hud-slot').getBoundingClientRect(); return { w: Math.round(r.width), slot: Math.round(s.width), shadow: getComputedStyle(p).boxShadow }; });
    check(!!frame && /rgb/.test(frame.shadow) && frame.w <= frame.slot - 8, `#269 the bar's painted picture sits in a frame: ${JSON.stringify(frame)}`);
    await page.locator('.hud-slots').screenshot({ path: join(OUT, `${tag}-2-bar.png`) });

    // ---- #265 a waiting level: the up-arrow
    check(await page.evaluate(() => document.querySelector('.hud-me-up')?.hidden === true), '#265 no arrow while nothing waits');
    await page.evaluate(() => window.app.net.send({ t: 'devXp', levels: 1 }));
    await page.waitForFunction(() => (window.app.me?.pending || 0) > 0, null, { timeout: 15000 });
    await page.waitForTimeout(500);
    const arrow = await page.evaluate(() => { const b = document.querySelector('.hud-me-up'), r = b?.getBoundingClientRect(), lv = document.querySelector('.hud-me-level').getBoundingClientRect(); return b && { hidden: b.hidden, w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.left - lv.right) }; });
    check(arrow && !arrow.hidden && arrow.w > 10 && arrow.right >= -4 && arrow.right < 20, `#265 the up-arrow shows beside "Level N": ${JSON.stringify(arrow)}`);
    await page.locator('.hud-me').screenshot({ path: join(OUT, `${tag}-3-level-arrow.png`) });
    await click('.hud-me-up');
    const lw = await page.waitForFunction(() => document.querySelector('.ow-win[data-win="levelup"], .ow-levelup, [data-id="levelup"]') || window.app.screen?.view === 'x', null, { timeout: 8000 }).then(() => true).catch(() => false);
    const lwOpen = lw || await page.evaluate(async () => !!(await import('./js/client/ui/kit.js')).findWin('levelup'));
    check(lwOpen, '#265 a tap on the arrow opens the level-up window');
    await page.keyboard.press('Escape'); await page.evaluate(async () => (await import('./js/client/ui/kit.js')).closeAll());
    await page.waitForTimeout(500);

    // ---- #264 the chapter card waits for the talk window
    const smith = await page.evaluate(() => window.app.W.book.npcs.smith_ulla.at);
    await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), [smith[0], smith[1] + 1.6]);
    await page.waitForTimeout(2500);
    await page.evaluate(() => window.app.act('talk', { npc: 'smith_ulla' }));
    await page.waitForSelector('.ow-talk', { timeout: 30000 });
    await page.evaluate(() => window.app.net.send({ t: 'devQuest', id: 'silent_bell' }));     // opens chapter II, The River Road
    await page.waitForFunction(() => window.app.ws?.quests?.silent_bell?.done, null, { timeout: 15000 });
    await page.waitForTimeout(3000);
    const during = await page.evaluate(async () => ({ card: !!document.querySelector('.ow-chap'), busy: (await import('./js/client/ui/chapter-card.js')).chapterBusy() }));
    check(!during.card && during.busy, `#264 no chapter card over the open talk window: ${JSON.stringify(during)}`);
    await shot('4-talk-no-card');
    await page.evaluate(async () => (await import('./js/client/ui/kit.js')).closeAll());
    const shown = await page.waitForFunction(() => document.querySelector('.ow-chap[data-chapter="river_road"]'), null, { timeout: 8000 }).then(() => true).catch(() => false);
    check(shown, '#264 the River Road card shows once the talk window is closed');
    const kicker = await page.evaluate(() => document.querySelector('.ow-chap .ow-chap-kicker')?.textContent || '');
    check(/new chapter/i.test(kicker), `#264 it says a new chapter opens: "${kicker}"`);
    await page.waitForTimeout(1200);
    await shot('5-card-after-talk');
    await page.waitForFunction(() => !document.querySelector('.ow-chap'), null, { timeout: 20000, polling: 250 }).catch(() => {});

    // ---- #268 the wardrobe
    await page.evaluate(() => window.app.openWindow('wardrobe'));
    await page.waitForFunction(async () => { const w = (await import('./js/client/ui/kit.js')).findWin('wardrobe'); return w?.preview?.()?.ready; }, null, { timeout: 60000, polling: 500 });
    await click('.ow-wardrobe [data-wd-tab="face"]');
    await page.waitForTimeout(1200);
    await turn('.ow-wd-canvas');
    const wv = () => page.evaluate(async () => (await import('./js/client/ui/kit.js')).findWin('wardrobe').preview().view);
    const w0 = await wv();
    await pickFaceDetail('.ow-wardrobe');
    await page.waitForTimeout(900);
    const w1 = await wv();
    check(Math.abs(w0.yaw) > 0.3 && Math.abs(w1.yaw - w0.yaw) < 0.02, `#268 wardrobe: turned to ${w0.yaw.toFixed(2)}, picked a face detail, still ${w1.yaw.toFixed(2)}`);
    await click('.ow-wardrobe [data-wd="pause"]');
    const wp = await page.evaluate(async () => (await import('./js/client/ui/kit.js')).findWin('wardrobe').preview().paused);
    check(wp === true, '#268 wardrobe Pause holds the idle');
    await shot('6-wardrobe-turned-paused');
    await click('.ow-wardrobe [data-wd="undo"]');
    await page.evaluate(async () => (await import('./js/client/ui/kit.js')).closeAll());
    await page.waitForTimeout(500);

    // ---- #269 the spellbook
    await page.evaluate(() => window.app.openWindow('spellbook'));
    await page.waitForSelector('.sb-slot .ik-picture, .sb-spell .ik-picture', { timeout: 20000 });
    await page.waitForTimeout(600);
    await shot('7-spellbook');
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(sideways <= 1, `no sideways scroll (${sideways})`);
  } catch (e) {
    check(false, `${tag}: ${e.message.split('\n')[0]}`);
    await shot('fail').catch(() => {});
  }
  check(errors.length === 0, `${tag}: page errors ${errors.length}${errors.length ? ' — ' + errors.slice(0, 4).join(' | ') : ''}`);
  await ctx.close();
}
await browser.close();
server.kill();
log(fails.length ? `${fails.length} FAILED` : 'all passed');
process.exit(fails.length ? 1 : 0);
