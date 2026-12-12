// Every Farhaul screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-11-15 — small or
// low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
//   node tools/walk-screens.mjs farhaul            (or WALK=1 tools/prepublish-check.sh farhaul)
// The first visit makes the realm (32 km, ~10-30 s; later visits load it from the browser's store).
const mode = (page, m, ms = 240000) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: ms });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };
const tapOr = async (page, ctx, sel) => { const l = page.locator(sel).first(); if (ctx?.phone) await l.tap(); else await l.click(); };

export default {
  path: 'prototypes/farhaul/',
  strict: true,
  budgetSec: 900,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/],
  ready: async page => { await mode(page, 'title', 120000); await page.waitForTimeout(800); },
  screens: [
    { name: 'title', live: false, input: async (page, ctx) => { await tapOr(page, ctx, '[data-act=new]'); await page.waitForSelector('.fa-new'); },
      close: async (page, ctx) => { await tapOr(page, ctx, '[data-act=back]'); await page.waitForSelector('.fa-title'); } },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.wn-open').first().click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('[data-act=credits]').first().click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'title-menu', open: async page => { await esc(page); await page.locator('[data-act=menu]').first().click(); await page.waitForSelector('.fa-menu-list'); }, close: esc },
    { name: 'new-world', open: async page => { await esc(page); await page.locator('[data-act=new]').first().click(); await page.waitForSelector('.fa-new'); },
      input: async (page, ctx) => { await tapOr(page, ctx, '[data-act=drop]'); await page.waitForSelector('.fa-opt.on[data-act=drop]'); } },
    { name: 'play', open: async page => { await page.locator('.fa-new input').fill('4242'); await page.locator('[data-act=start]').click(); await mode(page, 'play', 300000); await page.waitForTimeout(2500); },
      live: true, input: ['KeyW:1200', 'wait:300'],
      inputPhone: async page => { const b = await page.locator('.uk-stick').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + 4); await page.waitForTimeout(600); } },
    { name: 'bag', open: async page => { await page.evaluate(() => window.gameEye.app.bag.open()); await page.waitForSelector('.fa-grid'); },
      input: ['click:.fa-belt-slot[data-belt=pick]', 'wait:400'], area: '.uk-win', close: esc },
    { name: 'map', open: async page => { await page.evaluate(() => window.gameEye.app.toggleMap()); await page.waitForTimeout(1500); }, live: false,   // the map is still until you move it
      input: ['KeyW:600', 'wait:300'], inputPhone: false,   // the full map is Realm Kit's (its own drag / pinch, checked in its own tests)
      close: async page => { await page.evaluate(() => window.gameEye.app.toggleMap()); await page.waitForTimeout(300); } },
    { name: 'play-menu', open: async page => { await page.locator('#hud [data-act=menu]').click(); await page.waitForSelector('.fa-menu-list'); }, close: esc },
    { name: 'report', open: async page => { await page.locator('#hud [data-act=menu]').click(); await page.waitForSelector('.fa-menu-list'); await page.locator('[data-m=report]').click(); await page.waitForSelector('.uk-rep-text'); }, close: esc },
  ],
};
