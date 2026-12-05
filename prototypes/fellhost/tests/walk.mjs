// Every Fellhost screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-11-15 — small
// or low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
//   node tools/walk-screens.mjs fellhost           (or WALK=1 tools/prepublish-check.sh fellhost)
const mode = (page, m, ms = 240000) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: ms });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };
const tapOr = async (page, ctx, sel) => { const l = page.locator(sel).first(); if (ctx?.phone) await l.tap(); else await l.click(); };
const toMap = async page => { await esc(page); if (await page.evaluate(() => window.gameEye.state().mode !== 'map')) { await page.evaluate(() => window.gameEye.app.toMap()); await mode(page, 'map'); } await page.waitForTimeout(800); };

export default {
  path: 'prototypes/fellhost/',
  strict: true,
  budgetSec: 2400,      // two battles a device, each baking its troop types (~10-20 s)
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/, /WebSocket connection to/],
  ready: async page => { await mode(page, 'title', 180000); await page.waitForTimeout(1500); },
  screens: [
    { name: 'title', live: true, input: async (page, ctx) => { await tapOr(page, ctx, '.wn-open'); await page.waitForTimeout(400); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.wn-open').first().click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('[data-act=credits]').first().click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'menu', open: async page => { await esc(page); await page.locator('[data-act=menu]').first().click(); await page.waitForSelector('.fh-menu-list'); }, close: esc },
    { name: 'settings', open: async page => { await page.evaluate(() => window.gameEye.app.screens.settings()); await page.waitForSelector('.fh-set'); }, input: ['click:.fh-set [data-act=shake]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'controls', open: async page => { await page.evaluate(() => window.gameEye.app.screens.controls()); await page.waitForSelector('.uk-set-table'); }, input: ['click:.uk-tab[data-tab=map]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'report', open: async page => { await page.evaluate(() => window.gameEye.app.report()); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    { name: 'create', open: async page => { await esc(page); await page.locator('[data-act=new]').first().click(); await mode(page, 'create'); await page.waitForTimeout(6000); },
      input: async (page, ctx) => { await tapOr(page, ctx, '[data-cls=warrior]'); await page.waitForTimeout(600); } },
    { name: 'map', open: async page => { await page.locator('[data-act=begin]').first().click(); await mode(page, 'map'); await page.waitForTimeout(2000); }, live: true,
      input: ['KeyW:1200', 'wait:300'], inputPhone: async (page, ctx) => { await page.touchscreen.tap(ctx.w / 2, ctx.h * 0.3); await page.waitForTimeout(1500); } },
    { name: 'company', open: async page => { await toMap(page); await page.evaluate(() => window.gameEye.app.screens.companyWin()); await page.waitForSelector('.fh-roster'); }, close: esc },
    { name: 'town-troops', open: async page => { await toMap(page); await page.evaluate(() => { const a = window.gameEye.app; a.enterTown(a.map.towns[0].id); }); await page.waitForSelector('.fh-tree'); },
      input: ['click:[data-hire="1"]', 'wait:300'], area: '.uk-win' },
    { name: 'town-gear', open: async page => { await page.locator('.uk-tab[data-tab=gear]').click(); await page.waitForTimeout(300); } },
    { name: 'town-company', open: async page => { await page.locator('.uk-tab[data-tab=company]').click(); await page.waitForTimeout(300); } },
    { name: 'town-spoils', open: async page => { await page.locator('.uk-tab[data-tab=spoils]').click(); await page.waitForTimeout(300); }, close: esc },
    { name: 'camp', open: async page => { await toMap(page); await page.evaluate(() => window.gameEye.app.toggleCamp()); await page.waitForSelector('.fh-camp-rest'); }, close: async page => { await esc(page); await page.evaluate(() => window.gameEye.app.breakCamp()); } },
    { name: 'encounter', open: async page => { await toMap(page); await page.evaluate(() => { const a = window.gameEye.app; a.meet(a.world.parties[0].id, false); }); await page.waitForSelector('.fh-vs'); } },
    { name: 'battle', open: async page => { await page.locator('[data-act=fight]').click(); await mode(page, 'battle', 300000); await page.waitForTimeout(2500); }, live: true,
      input: ['KeyW:900', 'Digit1', 'wait:400'], inputPhone: async page => { await page.locator('.uk-tb[data-a=ab0]').tap(); await page.waitForTimeout(500); } },
    { name: 'battle-menu', open: async page => { await page.locator('#hud [data-act=menu]').click(); await page.waitForSelector('.fh-menu-list'); }, close: esc },
    // M2: the dragon met on the map, and his battle (boss bar floating over the field)
    { name: 'dragon-meet', open: async page => { await esc(page); await page.evaluate(() => window.gameEye.app.toMap()); await mode(page, 'map'); await page.evaluate(() => window.gameEye.app.dragonMeet('lair')); await page.waitForSelector('.fh-dragon-win'); } },
    { name: 'dragon-battle', open: async page => { await page.locator('.fh-dragon-win [data-act=fight]').click(); await mode(page, 'battle', 300000); await page.waitForTimeout(2500); }, live: true,
      input: ['KeyW:900', 'Digit1', 'wait:400'], inputPhone: async page => { await page.locator('.uk-tb[data-a=ab0]').tap(); await page.waitForTimeout(500); } },
    { name: 'results', open: async page => { await esc(page); await page.evaluate(() => window.gameEye.battle().leave()); await mode(page, 'results', 30000); await page.waitForTimeout(500); },
      close: async page => { await page.locator('[data-act=go]').click(); await mode(page, 'map'); } },
    // playing with friends: the room browser (the game server need not run: it shows "waiting for the server")
    { name: 'online', open: async page => { await esc(page); await page.evaluate(() => window.gameEye.app.online.open()); await mode(page, 'online'); await page.waitForTimeout(600); },
      input: ['click:[data-pub="1"]', 'wait:300'], close: async page => { await page.evaluate(() => window.gameEye.app.toTitle()); await mode(page, 'title'); } },
  ],
};
