// Every Deepmark screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-06 — small or
// low-contrast text, overlapping text, controls that do nothing and frozen screens fail).
//   node tools/walk-screens.mjs deepmark --strict      (or WALK=1 tools/prepublish-check.sh deepmark)
const mode = (page, m, ms = 180000) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: ms });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };
const tapOr = async (page, ctx, sel) => { const l = page.locator(sel).first(); if (ctx?.phone) await l.tap(); else await l.click(); };

export default {
  path: 'prototypes/deepmark/',
  strict: true,
  budgetSec: 900,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/],
  ready: async page => { await mode(page, 'title'); await page.waitForTimeout(800); },
  screens: [
    { name: 'title', input: async (page, ctx) => { await tapOr(page, ctx, '.wn-open'); await page.waitForTimeout(400); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.wn-open').first().click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('[data-act=credits]').first().click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'menu', open: async page => { await esc(page); await page.locator('[data-act=menu]').first().click(); await page.waitForSelector('.dm-menu-list'); }, close: esc },
    { name: 'settings', open: async page => { await page.locator('[data-m=settings]').click(); await page.waitForSelector('.dm-set'); }, input: ['click:[data-set=shake]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'controls', open: async page => { await page.locator('[data-act=menu]').first().click(); await page.locator('[data-m=controls]').click(); await page.waitForSelector('.uk-set-table'); }, close: esc },
    { name: 'report', open: async page => { await page.evaluate(() => window.gameEye.app.report()); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    { name: 'create', open: async page => { await esc(page); await page.locator('[data-act=new]').first().click(); await mode(page, 'create'); await page.waitForTimeout(3000); },
      live: true, input: async (page, ctx) => { await tapOr(page, ctx, '[data-cls=rogue]'); await page.waitForTimeout(600); } },
    { name: 'play', open: async page => { await page.locator('[data-act=go]').first().click(); await mode(page, 'play'); await page.waitForTimeout(3000); }, live: true,
      input: ['KeyW:1200', 'wait:300'], inputPhone: async page => { await page.evaluate(() => { window.gameEye.app.play.input.stick = { x: 0, z: 1 }; }); await page.waitForTimeout(1200); await page.evaluate(() => { window.gameEye.app.play.input.stick = null; }); } },
    { name: 'bag', open: async page => { await page.evaluate(() => window.gameEye.app.bag()); await page.waitForSelector('.dm-bag'); }, input: ['click:.dm-gslot:not(.dm-locked)', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'skills', open: async page => { await page.evaluate(() => window.gameEye.app.skills()); await page.waitForSelector('.dm-trees'); }, input: ['click:.dm-node', 'wait:300'], area: '.uk-win', close: esc },
    // round D3: the character sheet, the enchanter (both tabs), the strongbox
    { name: 'sheet', open: async page => { await page.evaluate(() => window.gameEye.app.sheet()); await page.waitForSelector('.dm-sheet'); }, input: ['click:[data-shgo=skills]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'enchanter', open: async page => { await page.evaluate(() => window.gameEye.app.crafts.enchanter('enchant')); await page.waitForSelector('.dm-ench'); }, input: ['click:.dm-enchwin [data-en]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'disenchant', open: async page => { await page.evaluate(() => window.gameEye.app.crafts.enchanter('disenchant')); await page.waitForSelector('.dm-ench'); }, area: '.uk-win', close: esc },
    { name: 'stash', open: async page => { await page.evaluate(() => window.gameEye.app.stash()); await page.waitForSelector('.dm-stash'); }, input: ['click:[data-mv]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'talk', open: async page => { await page.evaluate(() => { const a = window.gameEye.app; a.talk(a.play.npc); }); await page.waitForSelector('.dm-talk'); await page.waitForTimeout(1500); }, input: ['click:[data-rep]', 'wait:400'], area: '.uk-win', close: esc },
  ],
};
