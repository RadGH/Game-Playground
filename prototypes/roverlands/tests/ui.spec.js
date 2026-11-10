// Roverlands screens in a real browser, on the screens' own stand-in page (js/client/ui/dev.html: the real UI, a flat
// painted stand-in for the 3D game) served by a real Roverlands server this spec starts on port 8556:
// title, solo play + HUD + minimap, the ☰ menu (How to drive, Settings), the map (pan, pin), the ! report form, the
// rating card, the look editor (Knockabout's builder on a Chibi 2.5 body), hosting a room, the lobby (QR, invite link,
// host options), a second browser joining by invite link and by the Find a game list, vote-kick, spectating, the d-pad
// moving the focus ring — at desktop AND phone sizes, with zero console errors. Screenshots: tests/shots/.
// Run (from the playground root, never two suites at once on this VM):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/ui.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8556, ROOT = `http://127.0.0.1:${PORT}/`, PAGE = ROOT + 'prototypes/roverlands/js/client/ui/dev.html';
const SHOTS = join(GAME, 'tests/shots');
test.use({ launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 120_000 });

let proc, dir;
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dir = mkdtempSync(join(tmpdir(), 'roverlands-ui-'));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', dir, '--build', 'uitest'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 100 && !out.includes('roverlands uitest on'); i++) await new Promise(r => setTimeout(r, 80));
});
test.afterAll(() => { proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

const PHONE = { viewport: { width: 402, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const DESK = { viewport: { width: 1280, height: 800 } };
async function open(browser, ctxOpts, url = PAGE) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.rlui && ['title', 'lobby', 'game', 'loading'].includes(window.rlui.screen), null, { timeout: 30_000 });
  return { ctx, page, errors };
}
const shot = (page, name) => page.screenshot({ path: join(SHOTS, name + '.png') });
const ui = (page, fn = s => s) => page.evaluate(`(${fn})(window.rlui.state())`);
/** No two visible things on top of each other (HUD boxes, corner buttons, minimap). */
async function noOverlap(page, sels) {
  const boxes = await page.evaluate(sels => sels.map(s => { const e = document.querySelector(s); if (!e || e.hidden || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); return r.width && r.height ? { s, l: r.left, t: r.top, r: r.right, b: r.bottom } : null; }).filter(Boolean), sels);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    const hit = a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
    expect(hit, `${a.s} overlaps ${b.s}`).toBe(false);
  }
  return boxes;
}
const HUD_PARTS = ['.rl-flagbox', '.rl-gold', '.rl-speed', '.rl-minimap', '.rl-menu-btn', '.rl-seathint'];

for (const [label, opts] of [['desktop', DESK], ['phone', PHONE]]) {
  test(`${label}: title, solo drive with HUD + minimap, menu, settings, how to drive, map + pin, report, rating`, async ({ browser }) => {
    const { ctx, page, errors } = await open(browser, opts);
    await expect(page.locator('.rl-logo')).toBeVisible();
    await expect(page.locator('[data-host]')).toBeVisible();               // a Roverlands server sent this page: online play offered
    await page.waitForTimeout(400);
    await shot(page, `${label}-title`);
    // the name sticks
    await page.fill('#rl-name', 'Tester'); await page.locator('#rl-name').blur();
    expect((await page.evaluate(() => window.rlui.me().name))).toBe('Tester');
    // the solo chips: County first and on by default, then Flag Run and Sandbox
    expect(await page.locator('[data-solomode]').evaluateAll(b => b.map(x => [x.dataset.solomode, x.textContent, x.classList.contains('on')]))).toEqual([['county', 'County', true], ['flag', 'Flag Run', false], ['sandbox', 'Sandbox', false]]);
    // County solo: a new player's profile — 200 gold on the HUD, in its own row under the top bar
    await page.evaluate(() => { localStorage.removeItem('roverlands.profile'); localStorage.removeItem('roverlands.soloMode'); });
    await page.click('[data-solo]');
    await expect.poll(() => ui(page, s => s.screen)).toBe('game');
    expect(await ui(page, s => [s.room.mode, s.gold, s.flag])).toEqual(['county', 200, null]);
    await expect(page.locator('.rl-gold')).toHaveText('200');
    await expect(page.locator('.rl-flagline')).toHaveText('Wayfare County');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('roverlands.profile')).owned.vehicles)).toEqual(['trail_jeep']);
    await page.waitForTimeout(3800);                                         // the start banner goes away
    await noOverlap(page, HUD_PARTS);
    await shot(page, `${label}-county`);
    // the room changes gold; the HUD follows (a solo buy goes through the page's own room)
    await page.evaluate(() => window.rlui.net.send({ t: 'buy', item: 'hat:beanie' }));
    await expect(page.locator('.rl-gold')).toHaveText('175');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('roverlands.profile')).gold)).toBe(175);
    await page.click('.rl-menu-btn'); await page.click('[data-m=leave]');
    await expect.poll(() => ui(page, s => s.screen)).toBe('title');
    // Flag Run solo in one tap after picking its chip (remembered)
    await page.click('[data-solomode=flag]');
    await page.click('[data-solo]');
    await expect.poll(() => ui(page, s => s.screen)).toBe('game');
    expect(await ui(page, s => [s.room.code, s.room.phase, s.flag.state])).toEqual(['SOLO', 'play', 'site']);
    await page.waitForTimeout(900);
    await expect(page.locator('.rl-flagline')).toContainText('The flag is at');
    await expect(page.locator('.rl-speed')).toBeVisible();
    if (label === 'phone') { await expect(page.locator('.rl-t-gas')).toBeVisible(); await expect(page.locator('.rl-t-use')).toHaveText('ENTER'); }
    await page.waitForTimeout(2200);                                         // the start banner goes away
    await noOverlap(page, HUD_PARTS);
    await shot(page, `${label}-game`);
    // touch state reaches the game the way js/game/input.js reads it
    if (label === 'phone') {
      const st = await page.evaluate(async () => { const b = document.querySelector('.rl-t-use'); const r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: r.x + 5, clientY: r.y + 5 })); const s1 = window.rlui.touchState(); const s2 = window.rlui.touchState(); return [s1.use, s1.active, s2.use]; });
      expect(st).toEqual([true, true, false]);
    }
    // ☰ menu -> How to drive -> back -> Settings
    await page.click('.rl-menu-btn');
    await expect(page.locator('.rl-menu')).toBeVisible();
    expect(await page.evaluate(() => window.rlui.blocking())).toBe(true);
    await shot(page, `${label}-menu`);
    await page.click('[data-m=howto]');
    await expect(page.locator('.rl-controls')).toBeVisible();
    await shot(page, `${label}-howto`);
    await page.keyboard.press('Escape');
    await expect(page.locator('.rl-controls')).toHaveCount(0);
    await page.click('.rl-menu-btn'); await page.click('[data-m=settings]');
    await page.click('[data-q=high]'); await page.click('[data-inv="1"]');
    expect(await page.evaluate(() => [window.rlui.settings().quality, window.rlui.settings().invertY])).toEqual(['high', true]);
    await shot(page, `${label}-settings`);
    await page.click('.rl-modal [data-back]');
    // the map: open, place a pin (it comes back from the room), close
    await page.click('.rl-menu-btn'); await page.click('[data-m=map]');
    await expect(page.locator('.rl-mapscreen')).toBeVisible();
    await page.click('[data-pinmode]');
    const cv = await page.locator('.rl-mapcv').boundingBox();
    await page.mouse.click(cv.x + cv.width * 0.6, cv.y + cv.height * 0.55);
    await expect.poll(() => page.evaluate(() => Object.keys(window.rlui.net.last.pins).length)).toBe(1);
    // the keyboard pans the map and Enter pins the middle
    const pin1 = await page.evaluate(() => JSON.stringify(Object.values(window.rlui.net.last.pins)[0]));
    await page.keyboard.down('KeyD'); await page.waitForTimeout(300); await page.keyboard.up('KeyD');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => JSON.stringify(Object.values(window.rlui.net.last.pins)[0]))).not.toBe(pin1);
    await page.waitForTimeout(200);
    await shot(page, `${label}-map`);
    await page.keyboard.press('Escape');
    await expect(page.locator('.rl-mapscreen')).toHaveCount(0);
    // no floating ! button: the report form opens from the ☰ menu, with a picture, and closes again
    await expect(page.locator('.rl-report-btn')).toHaveCount(0);
    await page.click('.rl-menu-btn'); await page.click('[data-m=report]');
    await expect(page.locator('.rl-report textarea')).toBeVisible();
    await shot(page, `${label}-report`);
    await page.click('.rl-report [data-back]');
    // ... and by keyboard alone: Escape opens the ☰ menu, the arrows walk it to Report a bug, Enter opens the form
    await page.keyboard.press('Escape');
    await expect(page.locator('.rl-menumodal')).toBeVisible();
    // (the menu may be laid out in columns, so step toward the item with whichever arrow points at it)
    for (let i = 0; i < 16; i++) {
      const key = await page.evaluate(() => {
        const f = document.querySelector('.nav-focus'), t = document.querySelector('[data-m=report]');
        if (!f || f === t) return null;
        const a = f.getBoundingClientRect(), b = t.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top;
        return Math.abs(dy) > a.height / 2 ? (dy > 0 ? 'ArrowDown' : 'ArrowUp') : (dx > 0 ? 'ArrowRight' : 'ArrowLeft');
      });
      if (!key) break;
      await page.keyboard.press(key); await page.waitForTimeout(60);
    }
    expect(await page.evaluate(() => document.querySelector('.nav-focus')?.dataset.m)).toBe('report');
    await page.keyboard.press('Enter');
    await expect(page.locator('.rl-report textarea')).toBeVisible();
    await page.click('.rl-report [data-back]');
    // the rating card after a minute of driving; reasons, send -> the history
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.rlui.vehicleLeft('trail_jeep', 30))).toBe(false);
    expect(await page.evaluate(() => window.rlui.vehicleLeft('trail_jeep', 75))).toBe(true);
    expect(await page.evaluate(() => window.rlui.vehicleLeft('trail_jeep', 75))).toBe(false);   // once per vehicle
    await page.click('.rl-rate [data-up="0"]');
    await page.click('.rl-rate [data-r=floaty]');
    await shot(page, `${label}-rating`);
    await page.click('.rl-rate [data-send]');
    await expect(page.locator('.rl-rate')).toContainText('Thanks');
    // leave to the title; My runs lists the rating
    await page.click('.rl-menu-btn'); await page.click('[data-m=leave]');
    await expect.poll(() => ui(page, s => s.screen)).toBe('title');
    await page.click('[data-history]');
    await expect(page.locator('.rl-history')).toContainText('Trail Jeep');
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
    await ctx.close();
  });
}

test('look editor: Knockabout\'s builder on a Chibi 2.5 body; a change is kept', async ({ browser }) => {
  for (const [label, opts] of [['desktop', DESK], ['phone', PHONE]]) {
    const { ctx, page, errors } = await open(browser, opts);
    const before = await page.evaluate(() => JSON.stringify(window.rlui.me().look));
    await page.click('[data-look]');
    await expect(page.locator('.rl-looked .bsheet')).toBeVisible();
    await page.waitForTimeout(2500);                                         // the body builds
    await page.click('.rl-looked [data-wear=hat][data-d="1"]');
    await page.waitForTimeout(800);
    await shot(page, `${label}-look`);
    await page.click('.rl-looked [data-done]');
    await expect(page.locator('.rl-looked')).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify(window.rlui.me().look))).not.toBe(before);
    expect(errors).toEqual([]);
    await ctx.close();
  }
});

test('online: host, lobby (QR, options), invite link joins at once, Find a game, vote-kick, start, spectate', async ({ browser }) => {
  const A = await open(browser, DESK);
  await A.page.evaluate(() => localStorage.setItem('roverlands.me', JSON.stringify({ name: 'Hosty', look: { race: 'elf', seed: 5, v: 1 } })));
  await A.page.reload(); await A.page.waitForFunction(() => window.rlui?.screen === 'title');
  await A.page.click('[data-host]');
  await A.page.click('[data-mode=flag]'); await A.page.click('[data-pub="1"]');
  await shot(A.page, 'desktop-host');
  await A.page.click('[data-go]');
  await expect.poll(() => ui(A.page, s => s.screen), { timeout: 15_000 }).toBe('lobby');
  const code = await ui(A.page, s => s.room.code);
  expect(code).toMatch(/^[A-Z]{4}$/);
  await expect(A.page.locator('.rl-qr svg')).toBeVisible();
  await expect(A.page.locator('.rl-link')).toContainText(`?code=${code}`);
  // B: a phone opening the invite link (never been here: name first, one tap)
  const B = await open(browser, PHONE, PAGE + '?code=' + code);
  await expect(B.page.locator('[data-go]')).toBeVisible();
  await B.page.fill('#rl-iname', 'Phoney');
  await B.page.click('[data-go]');
  await expect.poll(() => ui(B.page, s => s.screen), { timeout: 15_000 }).toBe('lobby');
  await expect(A.page.locator('.rl-prow')).toHaveCount(2);
  await expect(B.page.locator('.rl-wait')).toBeVisible();                    // not the host: waits, options read-only
  await expect(B.page.locator('[data-opt]')).toHaveCount(0);
  // C: desktop, through Find a game
  const C = await open(browser, DESK);
  await C.page.click('[data-find]');
  await expect(C.page.locator(`.rl-roomrow [data-code=${code}]`)).toBeVisible({ timeout: 8000 });
  await shot(C.page, 'desktop-find');
  await C.page.click(`.rl-roomrow [data-code=${code}]`);
  await expect.poll(() => ui(C.page, s => s.screen), { timeout: 15_000 }).toBe('lobby');
  await expect(A.page.locator('.rl-prow')).toHaveCount(3);
  // host changes the flag site: everyone sees it
  await A.page.locator('[data-opt=flagId]').nth(1).click();
  await expect.poll(() => ui(B.page, s => s.room && window.rlui.net.room.flagPick !== 'random')).toBe(true);
  await A.page.waitForTimeout(300);
  await shot(A.page, 'desktop-lobby');
  await shot(B.page, 'phone-lobby');
  // B and A vote C out (2 of the 2 others)
  const cPid = await ui(C.page, s => s.room.you);
  await B.page.click(`[data-vote="${cPid}"]`);
  await expect(A.page.locator('.rl-prow')).toHaveCount(3);
  await A.page.click(`[data-kick="${cPid}"]`);
  await expect(C.page.locator('.rl-modal h2')).toContainText('Removed', { timeout: 8000 });
  await expect(A.page.locator('.rl-prow')).toHaveCount(2);
  // the d-pad / arrows move the focus ring in the lobby
  const f1 = await A.page.evaluate(() => document.querySelector('.nav-focus')?.textContent);
  await A.page.keyboard.press('ArrowUp'); await A.page.waitForTimeout(80);
  const f2 = await A.page.evaluate(() => document.querySelector('.nav-focus')?.textContent);
  expect(f2).not.toBe(f1);
  // start: both drive
  await A.page.click('[data-start]');
  await expect.poll(() => ui(A.page, s => s.screen), { timeout: 15_000 }).toBe('game');
  await expect.poll(() => ui(B.page, s => s.screen), { timeout: 15_000 }).toBe('game');
  await B.page.waitForTimeout(2600);
  await noOverlap(B.page, HUD_PARTS);
  await shot(B.page, 'phone-online-game');
  // D watches
  const D = await open(browser, DESK);
  await D.page.click('[data-spectate]');
  await D.page.fill('.rl-codein', code); await D.page.click('.rl-modal [data-go]');
  await expect.poll(() => ui(D.page, s => s.screen), { timeout: 15_000 }).toBe('game');
  await expect(D.page.locator('.rl-spectate')).toBeVisible();
  await D.page.click('.rl-spectate [data-sp="1"]');
  await shot(D.page, 'desktop-spectate');
  expect(await ui(A.page, s => s.room.players.filter(p => p.spec).length)).toBe(1);
  for (const X of [A, B, C, D]) { expect(X.errors).toEqual([]); await X.ctx.close(); }
});

// iPhone reports #2-#5 (2026-10-25): taps raised the selection loupe / copy menu (#3); the gunner's stick did nothing
// (#2/#4: a seat that does not steer has no stick, the whole screen aims); the SEAT button sat mid-screen (#5) and a
// tipped vehicle needs a FLIP button. Every seat's buttons stay in the bottom-right corner, clear of the play area.
test('phone controls: no selection or callout, no stick where it does nothing, buttons in the corner, FLIP', async ({ browser }) => {
  for (const vp of [{ width: 402, height: 684 }, { width: 844, height: 390 }]) {
    const { ctx, page, errors } = await open(browser, { ...PHONE, viewport: vp });
    await page.click('[data-solomode=flag]');
    await page.click('[data-solo]');
    await expect.poll(() => ui(page, s => s.screen)).toBe('game');
    const css = await page.evaluate(() => {
      const b = document.querySelector('.rl-t-gas'), cs = getComputedStyle(b), bs = getComputedStyle(document.body);
      const ev = new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [], changedTouches: [] });
      b.dispatchEvent(ev);
      return { sel: cs.webkitUserSelect || cs.userSelect, callout: bs.webkitTouchCallout ?? 'none', bodySel: bs.webkitUserSelect || bs.userSelect, cancelled: ev.defaultPrevented };
    });
    expect(css).toEqual({ sel: 'none', callout: 'none', bodySel: 'none', cancelled: true });
    for (const mode of ['drive', 'gunner', 'passenger', 'foot']) {
      const r = await page.evaluate(m => {
        window.rlui.touch.mode(m); window.rlui.touch.hitchable(false); window.rlui.touch.flippable(m === 'drive');
        const vis = el => el && getComputedStyle(el).display !== 'none' && !el.hidden;
        const btns = [...document.querySelectorAll('.rl-tbtn')].filter(vis).map(b => { const r = b.getBoundingClientRect(); return { k: b.dataset.k, cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width }; });
        const look = document.querySelector('.rl-tlook').getBoundingClientRect();
        return { btns, stick: vis(document.querySelector('.rl-tzone')), lookW: look.width, W: innerWidth, H: innerHeight };
      }, mode);
      const steers = mode === 'drive' || mode === 'foot';
      expect(r.stick, `${mode}: stick`).toBe(steers);
      if (!steers) expect(r.lookW, `${mode}: the whole screen aims`).toBeGreaterThanOrEqual(r.W - 1);
      if (mode === 'drive') expect(r.btns.map(b => b.k)).toContain('flip');
      for (const b of r.btns) {
        expect(b.cx, `${vp.width}x${vp.height} ${mode} ${b.k} is right of the middle`).toBeGreaterThan(r.W * 0.5);
        expect(b.cy, `${vp.width}x${vp.height} ${mode} ${b.k} is in the bottom part`).toBeGreaterThan(r.H * 0.45);
        expect(b.w).toBeGreaterThanOrEqual(44);
      }
    }
    // FLIP is a one-press button the game reads like HITCH
    await page.evaluate(() => window.rlui.touch.mode('drive'));
    const st = await page.evaluate(() => { const b = document.querySelector('.rl-t-flip'); const r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 9, clientX: r.x + 5, clientY: r.y + 5 })); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9 })); return [window.rlui.touchState().flip, window.rlui.touchState().flip]; });
    expect(st).toEqual([true, false]);
    await page.evaluate(() => window.rlui.touch.flippable(false));
    await expect(page.locator('.rl-t-flip')).toBeHidden();
    await shot(page, `phone-controls-${vp.width}`);
    expect(errors).toEqual([]);
    await ctx.close();
  }
});
