// Every Crownmarch screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-17 — small or
// low-contrast text, overlapping text, controls that do nothing and frozen screens fail).
//   node tools/walk-screens.mjs crownmarch --strict      (or WALK=1 tools/prepublish-check.sh crownmarch)
const mode = (page, m, ms = 300000) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: ms });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg, .rgs-signin')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };
const tapOr = async (page, ctx, sel) => { const l = page.locator(sel).first(); if (ctx?.phone) await l.tap(); else await l.click(); };

export default {
  path: 'prototypes/crownmarch/',
  strict: true,
  budgetSec: 900,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/],
  ready: async page => { await mode(page, 'title'); await page.waitForTimeout(1500); },
  screens: [
    { name: 'title', live: true, input: async (page, ctx) => { await tapOr(page, ctx, '[data-act=settings]'); await page.waitForTimeout(400); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.wn-open').first().click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('[data-act=credits]').first().click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await page.locator('[data-act=settings]').first().click(); await page.waitForSelector('.cm-set'); }, input: ['click:[data-set=edgePan][data-v=false]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'menu', open: async page => { await esc(page); await page.locator('.cm-title [data-act=menu]').click(); await page.waitForSelector('.cm-menu-list'); }, close: esc },
    { name: 'controls', open: async page => { await page.locator('.cm-title [data-act=menu]').click(); await page.locator('[data-m=controls]').click(); await page.waitForSelector('.uk-set-table'); }, close: esc },
    { name: 'report', open: async page => { await esc(page); await page.evaluate(() => window.gameEye.app.report()); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    // the play screen: the camera pans with W (keys) or a drag (touch); units move on orders
    { name: 'play', open: async (page, ctx) => { await esc(page); await tapOr(page, ctx, '[data-act=play]'); await mode(page, 'play'); await page.waitForTimeout(2500);
        await page.evaluate(() => { const a = window.crownmarch; a.selectAllOnScreen(); a.units.order([...a.units.selected], a.cam.x - 30, a.cam.z - 30); }); await page.waitForTimeout(800); },
      live: true, input: ['KeyW:900', 'wait:300'],
      inputPhone: async page => { const b = page.viewportSize(); const cdp = await page.context().newCDPSession(page);
        const pt = (x, y) => [{ x, y, id: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(b.width / 2, b.height * 0.35) });
        for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(b.width / 2, b.height * 0.35 + k * 18) }); await page.waitForTimeout(30); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(400); } },
    { name: 'grid', open: async page => { await page.evaluate(() => { const a = window.crownmarch; a.cam.dist = 40; a.toggleGrid(true); }); await page.waitForTimeout(1500); }, live: true,
      input: ['KeyG', 'wait:400'], inputPhone: async page => { await page.locator('[data-tool=grid]').tap(); await page.waitForTimeout(400); } },
    { name: 'play-menu', open: async page => { await page.locator('.cm-hud-menu').click(); await page.waitForSelector('.cm-menu-list'); }, close: esc },
  ],
};
