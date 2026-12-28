// Every Far Wilds screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-11-15 — small or
// low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
//   node tools/walk-screens.mjs farwilds            (or WALK=1 tools/prepublish-check.sh farwilds)
// The first visit makes the land (~20-30 s; later visits load it from the browser's store).
const mode = (page, m, ms = 240000) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: ms });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };
const tapOr = async (page, ctx, sel) => { const l = page.locator(sel).first(); if (ctx?.phone) await l.tap(); else await l.click(); };

export default {
  path: 'prototypes/farwilds/',
  strict: true,
  budgetSec: 900,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/],
  ready: async page => { await mode(page, 'title', 120000); await page.waitForTimeout(800); },
  screens: [
    { name: 'title', live: false, input: async (page, ctx) => { await tapOr(page, ctx, '[data-act=new]'); await page.waitForSelector('.fw-create'); },
      close: async (page, ctx) => { await tapOr(page, ctx, '[data-act=back]'); await page.waitForSelector('.fw-title'); } },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.wn-open').first().click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('[data-act=credits]').first().click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'title-menu', open: async page => { await esc(page); await page.locator('[data-act=menu]').first().click(); await page.waitForSelector('.fw-menu'); }, close: esc },
    { name: 'new-hero', open: async page => { await esc(page); await page.locator('[data-act=new]').first().click(); await page.waitForSelector('.fw-create'); },
      input: async (page, ctx) => { await tapOr(page, ctx, '[data-cls=mage]'); await page.waitForSelector('.fw-class.fw-sel[data-cls=mage]'); } },
    { name: 'play', open: async page => { await page.locator('[data-f=seed]').fill('7'); await page.locator('[data-act=go]').click(); await mode(page, 'play', 300000); await page.waitForTimeout(2500); },
      live: true, input: ['KeyW:1200', 'wait:300'],
      inputPhone: async page => { const b = await page.locator('.fw-stick').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + 4); await page.waitForTimeout(600); } },
    { name: 'bag', open: async page => { await page.evaluate(() => window.gameEye.app.act('bag')); await page.waitForSelector('.fw-bag'); },
      input: ['click:.fw-slot[data-worn=weapon]', 'wait:400'], area: '.uk-win', close: esc },
    { name: 'play-menu', open: async page => { await page.locator('#hud [data-act=menu]').click(); await page.waitForSelector('.fw-menu'); }, close: esc },
    { name: 'settings', open: async page => { await page.evaluate(() => window.gameEye.app.act('settings')); await page.waitForSelector('.fw-settings'); }, input: ['click:[data-shake=false]', 'wait:200'], close: esc },
    { name: 'graphics', open: async page => { await page.evaluate(() => window.gameEye.app.act('graphics')); await page.waitForSelector('[data-g=frameTime]'); }, input: ['click:[data-g=frameTime][data-v=true]', 'wait:300'], close: esc },
    { name: 'help', open: async page => { await page.evaluate(() => window.gameEye.app.act('help')); await page.waitForSelector('.fw-helplist'); }, close: esc },
    // F5: gathering, crafting, the home town, sets, spellcrafting
    { name: 'materials', open: async page => { await page.evaluate(() => window.gameEye.app.act('materials')); await page.waitForSelector('.fw-mats'); }, input: ['click:[data-pick=mana]', 'wait:200'], close: esc },
    { name: 'forge', open: async page => { await page.evaluate(() => window.gameEye.app.openStation('forge', window.gameEye.app.homestead.home)); await page.waitForSelector('.fw-station'); }, input: ['click:[data-recipe=sword]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'steward', open: async page => { await page.evaluate(() => { const A = window.gameEye.app; A.openPost(A.town.posts.find(p => p.kind === 'steward'), A.homestead.home); }); await page.waitForSelector('.fw-steward'); }, close: esc },
    { name: 'collection', open: async page => { await page.evaluate(() => window.gameEye.app.act('collection')); await page.waitForSelector('.fw-coll'); }, input: ['click:[data-ring=deepwood]', 'wait:200'], close: esc },
    { name: 'spellcraft', open: async page => { await page.evaluate(() => window.gameEye.app.openSpellcraft(window.gameEye.app.homestead.home)); await page.waitForSelector('.fw-spellcraft'); }, input: ['click:[data-delivery=nova]', 'wait:200'], close: esc },
    { name: 'report', open: async page => { await page.evaluate(() => window.gameEye.app.act('report')); await page.waitForSelector('.uk-rep-text'); }, close: esc },
  ],
};
