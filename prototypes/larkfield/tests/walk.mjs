// Every Larkfield screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-11-15 — small or
// low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
//   node tools/walk-screens.mjs larkfield            (or WALK=1 tools/prepublish-check.sh larkfield)
// A line for every screen as it lands (PLAN §9): helper C adds the round-1 screens (title, farms, creator, names,
// loading, menu, backpack, journal, summary, settings, shop, talk…) rendering from tests/fixtures/mock-state.json;
// the lead adds the play screens with `input: [...]`, `inputPhone` and `live: true`.
const screen = (page, name, ms = 60000) => page.waitForFunction(n => window.larkfield?.screen() === n, name, { timeout: ms });
// helper C: a screen rendered from the mock snapshot through js/client/ui/preview.js (no app.js needed)
const ui = (name, ms = 30000) => async page => { await esc(page); await page.evaluate(async n => { const m = await import(new URL('js/client/ui/preview.js', location.href).href); await m.preview(n); }, name); await page.waitForFunction(n => window.larkfield?.screen?.() === n, name, { timeout: ms }); await page.waitForTimeout(250); };
const esc = async page => { for (let i = 0; i < 4 && await page.evaluate(() => !!document.querySelector('.wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };

export default {
  path: 'prototypes/larkfield/',
  strict: true,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/],
  ready: async page => { await screen(page, 'title'); await page.waitForTimeout(500); },
  screens: [
    { name: 'title', input: async (page, ctx) => { const b = page.locator('.wn-open').first(); if (ctx?.phone) await b.tap(); else await b.click(); await page.waitForTimeout(400); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.wn-open').first().click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'ui-title', open: ui('title') },
    { name: 'ui-farms', open: ui('farms') },
    { name: 'ui-creator', open: ui('creator'), input: ['click:.lf-cre-val', 'wait:300'], area: '.lf-cre-panel' },
    { name: 'ui-naming', open: ui('naming') },
    { name: 'ui-loading', open: ui('loading') },
    // the HUD over the mock farm (no world drawn yet: the lead's play screen adds input/live with the renderer)
    { name: 'ui-hud', open: ui('play'), input: async page => { await page.evaluate(() => window.larkfield.ui.feed({ type: 's', t: 1, ack: 1, d: { me: { purse: 1360, energy: 20 } } })); await page.waitForTimeout(400); } },
  ],
};
