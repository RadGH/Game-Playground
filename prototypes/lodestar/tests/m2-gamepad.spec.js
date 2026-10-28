// M2: the controller alone — A, B and the d-pad — gets from the title to a game, to every machine on the desk, into
// the ☰ menu and back (game standards §1: controller everywhere, menus included). Fake standard pad.
import { test, expect } from '@playwright/test';
import { watchErrors, installFakePad, padPress, PAD, eye, URL_GAME } from './m2-helpers.js';

const focusInfo = page => page.evaluate(() => {
  const f = document.querySelector('.pad-focus');
  if (!f) return null;
  return { machine: f.closest('[data-machine]')?.dataset.machine || (f.classList.contains('menu-btn') ? 'menu' : null), label: (f.getAttribute('aria-label') || f.textContent || '').trim().slice(0, 40), modal: f.closest('.modal')?.getAttribute('aria-label') || null, handle: f.classList.contains('handle') };
});
// machines that have something to press, on the screen as it is now
const machinesWithControls = page => page.evaluate(() => {
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; };
  const out = new Set();
  for (const el of document.querySelectorAll('.desk button:not([data-nopad]), .desk [data-pad]')) if (vis(el)) out.add(el.closest('[data-machine]')?.dataset.machine || (el.classList.contains('menu-btn') ? 'menu' : null));
  out.delete(null); return [...out].sort();
});
async function pressUntil(page, button, pred, max = 20) {
  for (let i = 0; i < max; i++) { const f = await focusInfo(page); if (f && pred(f)) return f; await padPress(page, button, 40); }
  const f = await focusInfo(page); if (f && pred(f)) return f;
  throw new Error(`never reached the target (last focus ${JSON.stringify(await focusInfo(page))})`);
}

test.describe('gamepad, desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('title → new game → every machine → ☰ → back with A / B / d-pad only', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await installFakePad(page);
    await page.goto(URL_GAME);
    await page.waitForSelector('.title [data-act=new]');
    await padPress(page, PAD.DOWN);
    await pressUntil(page, PAD.UP, f => /NEW GAME/.test(f.label));
    await padPress(page, PAD.A);
    await page.waitForSelector('.newgame-modal');
    await pressUntil(page, PAD.DOWN, f => /OPEN THE HATCH/.test(f.label));
    await padPress(page, PAD.A);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'game', null, { timeout: 30000 });
    await page.waitForTimeout(800);
    const want = await machinesWithControls(page);
    expect(want).toEqual(expect.arrayContaining(['alarms', 'bay', 'filter', 'klaxon', 'menu', 'range', 'scope', 'teletype', 'timedial', 'toolbank']));
    // walk to every machine with the d-pad only, steering toward it (the way a player would)
    const seen = new Set();
    await padPress(page, PAD.DOWN, 40);
    async function steerTo(m) {
      for (let i = 0; i < 30; i++) {
        const f = await focusInfo(page); if (f?.machine) seen.add(f.machine);
        if (f?.machine === m) return true;
        const d = await page.evaluate(id => {
          const cur = document.querySelector('.pad-focus').getBoundingClientRect();
          const sel = id === 'menu' ? '.menu-btn' : `[data-machine="${id}"] button:not([data-nopad]), [data-machine="${id}"] [data-pad]`;
          const t = [...document.querySelectorAll(sel)].map(e => e.getBoundingClientRect()).filter(r => r.width > 2)[0];
          const dx = (t.left + t.right) / 2 - (cur.left + cur.right) / 2, dy = (t.top + t.bottom) / 2 - (cur.top + cur.bottom) / 2;
          return Math.abs(dx) > Math.abs(dy) ? [dx > 0 ? 15 : 14, dy > 0 ? 13 : 12] : [dy > 0 ? 13 : 12, dx > 0 ? 15 : 14];
        }, m);
        const before = JSON.stringify(await focusInfo(page));
        await padPress(page, d[0], 40);
        if (JSON.stringify(await focusInfo(page)) === before) await padPress(page, d[1], 40);
      }
      const f = await focusInfo(page); if (f?.machine) seen.add(f.machine);
      return f?.machine === m;
    }
    for (const m of want) await steerTo(m);
    expect([...seen].sort()).toEqual(want);
    // the amber focus lamp lights over the machine holding the highlight
    expect(await page.$$eval('.machine.pad-machine', els => els.length)).toBe(1);
    // to the ☰ key in the corner and in
    expect(await steerTo('menu'), 'the d-pad reaches the ☰ key').toBe(true);
    await padPress(page, PAD.A);
    await page.waitForSelector('.menu-modal');
    await padPress(page, PAD.DOWN);
    expect((await focusInfo(page)).modal).toBe('COMMAND MENU');
    await padPress(page, PAD.B);
    await expect(page.locator('.menu-modal')).toHaveCount(0);
    expect((await eye(page)).screen).toBe('game');
    // B on the desk with a drawer open closes the drawer
    await page.click('.bay-slot[data-slot=ledger]');
    expect((await eye(page)).drawer).toBe('ledger');
    await padPress(page, PAD.B);
    expect((await eye(page)).drawer).toBe(null);
    // Start opens the menu too, Start again closes it
    await padPress(page, PAD.START); await page.waitForSelector('.menu-modal');
    await padPress(page, PAD.START); await expect(page.locator('.menu-modal')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('left stick moves the light pen, right stick pans with up = north, A with a WALL up draws a blueprint', async ({ page }) => {
    const errors = watchErrors(page);
    await installFakePad(page);
    const { startGame } = await import('./m2-helpers.js');
    await startGame(page);
    const s0 = await eye(page);
    await page.evaluate(() => { window.__pad.axes = [0.9, 0, 0, 0]; });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.__pad.axes = [0, 0, 0, 0]; });
    await page.waitForTimeout(80);
    const s1 = await eye(page);
    expect(s1.pen.src).toBe('pad'); expect(s1.pen.x).toBeGreaterThan(s0.view.cx + 5);
    await page.evaluate(() => { window.__pad.axes = [0, 0, 0, -0.9]; });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.__pad.axes = [0, 0, 0, 0]; });
    const s2 = await eye(page);
    expect(s2.view.cy).toBeLessThan(s1.view.cy - 5); expect(Math.abs(s2.view.cx - s1.view.cx)).toBeLessThan(0.01);
    await page.keyboard.press('2');
    expect((await eye(page)).tool).toBe('wall');
    await page.evaluate(() => { const b = window.__pad.buttons[0]; b.pressed = true; window.__pad.axes = [0.8, 0.4, 0, 0]; });
    await page.waitForTimeout(350);
    const drawing = await page.evaluate(() => window.gameEye.state());
    await page.evaluate(() => { window.__pad.axes = [0, 0, 0, 0]; window.__pad.buttons[0].pressed = false; });
    await page.waitForTimeout(200);
    // the stand-in world has no wall crews: the blueprint is refused in plain words on the teletype
    await page.evaluate(() => window.gameEye.act('flush'));
    await expect(page.locator('.tty-line').last()).toContainText(/wall/i);
    expect(drawing.tool).toBe('wall');
    expect(errors).toEqual([]);
  });
});

test.describe('gamepad, phone', () => {
  test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test('the d-pad reaches every drawer handle, A opens each page, and up from a handle lands in that page\'s machine', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await installFakePad(page);
    const { startGame } = await import('./m2-helpers.js');
    await startGame(page);
    const pages = { tools: 'toolbank', dials: ['range', 'filter'], time: ['timedial', 'klaxon'], log: 'teletype', more: 'bay' };
    const order = Object.keys(pages).map(p => p.toUpperCase());
    async function toHandle(label) {
      await pressUntil(page, PAD.DOWN, f => f.handle, 14);
      for (let i = 0; i < 8; i++) {
        const f = await focusInfo(page); if (f.label === label) return;
        await padPress(page, order.indexOf(f.label) < order.indexOf(label) ? PAD.RIGHT : PAD.LEFT, 40);
      }
      throw new Error(`no handle ${label}`);
    }
    await padPress(page, PAD.DOWN);
    for (const [pg, mach] of Object.entries(pages)) {
      await toHandle(pg.toUpperCase());
      await padPress(page, PAD.A);
      expect((await eye(page)).page).toBe(pg);
      await padPress(page, PAD.UP);
      const f = await focusInfo(page);
      expect([].concat(mach)).toContain(f.machine);
    }
    expect(errors).toEqual([]);
  });
});
