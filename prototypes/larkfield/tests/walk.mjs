// Every Larkfield screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-11-15 — small or
// low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
//   node tools/walk-screens.mjs larkfield            (or WALK=1 tools/prepublish-check.sh larkfield)
// A line for every screen as it lands (PLAN §9): helper C adds the round-1 screens (title, farms, creator, names,
// loading, menu, backpack, journal, summary, settings, shop, talk…) rendering from tests/fixtures/mock-state.json;
// the lead adds the play screens with `input: [...]`, `inputPhone` and `live: true`.
const screen = (page, name, ms = 60000) => page.waitForFunction(n => window.larkfield?.screen() === n, name, { timeout: ms });
const esc = async page => { for (let i = 0; i < 4 && await page.evaluate(() => !!document.querySelector('.wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };

export default {
  path: 'prototypes/larkfield/',
  strict: true,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/],
  ready: async page => { await screen(page, 'title'); await page.waitForTimeout(500); },
  screens: [
    { name: 'title', input: async (page, ctx) => { const b = page.locator('.wn-open').first(); if (ctx?.phone) await b.tap(); else await b.click(); await page.waitForTimeout(400); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.wn-open').first().click(); await page.waitForSelector('.wn-modal'); }, close: esc },
  ],
};
