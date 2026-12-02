// Every Larkfield screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-11-15 — small or
// low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
//   node tools/walk-screens.mjs larkfield            (or WALK=1 tools/prepublish-check.sh larkfield)
// A line for every screen as it lands (PLAN §9): helper C adds the round-1 screens (title, farms, creator, names,
// loading, menu, backpack, journal, summary, settings, shop, talk…) rendering from tests/fixtures/mock-state.json;
// the lead adds the play screens with `input: [...]`, `inputPhone` and `live: true`.
const screen = (page, name, ms = 60000) => page.waitForFunction(n => window.larkfield?.screen() === n, name, { timeout: ms });
// helper C: a screen rendered from the mock snapshot through js/client/ui/preview.js (no app.js needed)
const ui = (name, opts = {}, wait = name, ms = 30000) => async page => { await esc(page); await page.evaluate(async ([n, o]) => { const m = await import(new URL('js/client/ui/preview.js', location.href).href); await m.preview(n, o); }, [name, opts]); await page.waitForFunction(n => window.larkfield?.screen?.() === n, wait, { timeout: ms }); await page.waitForTimeout(300); };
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
    { name: 'ui-hud', open: ui('play', {}, 'play'), input: async page => { await page.evaluate(() => window.larkfield.ui.feed({ type: 's', t: 1, ack: 1, d: { me: { purse: 1360, energy: 20 } } })); await page.waitForTimeout(400); } },
    { name: 'ui-menu', open: ui('menu') },
    { name: 'ui-backpack', open: ui('backpack'), input: ['click:.lf-bag-grid .lf-bag-slot', 'wait:300'], area: '.lf-win' },
    { name: 'ui-backpack-tools', open: ui('backpack', { tab: 'tools' }, 'backpack') },
    { name: 'ui-journal-today', open: ui('journal', { tab: 'today' }, 'journal') },
    { name: 'ui-journal-letters', open: ui('journal', { tab: 'letters' }, 'journal'), input: ['click:.lf-jr-mailrow', 'wait:300'], area: '.lf-win' },
    { name: 'ui-journal-requests', open: ui('journal', { tab: 'requests' }, 'journal') },
    { name: 'ui-journal-calendar', open: ui('journal', { tab: 'calendar' }, 'journal'), input: ['click:.lf-cal-day', 'wait:300'], area: '.lf-win' },
    { name: 'ui-journal-prices', open: ui('journal', { tab: 'prices' }, 'journal') },
    { name: 'ui-journal-log', open: ui('journal', { tab: 'log' }, 'journal') },
    { name: 'ui-summary', open: ui('summary'), input: ['click:.lf-win-body', 'wait:300'], area: '.lf-win' },
    { name: 'ui-settings', open: ui('settings'), input: ['click:.lf-set-tog', 'wait:300'], area: '.lf-win' },
    { name: 'ui-report', open: ui('report') },
    { name: 'ui-credits', open: async page => { await ui('menu')(page); await page.locator('[data-go="credits"]').click(); await page.waitForSelector('.cr-modal'); }, close: esc },
    { name: 'ui-shop', open: ui('shop'), input: ['click:.lf-shop-pick', 'wait:300'], area: '.lf-win' },
    { name: 'ui-shop-sell', open: ui('shop', { tab: 'sell' }, 'shop'), input: ['click:.lf-shop-pick', 'wait:300'], area: '.lf-win' },
    { name: 'ui-shop-orders', open: ui('shop', { tab: 'orders' }, 'shop') },
    { name: 'ui-shop-compare', open: async page => { await ui('shop')(page); for (const b of await page.locator('.lf-shop-cmp').all()) await b.click(); await page.locator('[data-show-cmp]').click(); await page.waitForSelector('.lf-shop-cmpt'); } },
    { name: 'ui-bin', open: ui('bin') },
    { name: 'ui-talk', open: ui('talk'), input: ['click:.lf-talk', 'wait:300', 'click:.lf-talk', 'wait:400'], area: '.lf-talk' },
    { name: 'ui-talk-chat', open: async page => { await ui('talk', { chat: true }, 'talk')(page); await page.locator('.lf-talk').click(); await page.waitForSelector('[data-choice]'); } },
    { name: 'ui-gift', open: async page => { await ui('talk')(page); for (let i = 0; i < 4 && !(await page.locator('[data-choice="gift"]').count()); i++) { await page.locator('.lf-talk').click(); await page.waitForTimeout(250); } await page.locator('[data-choice="gift"]').click(); await page.waitForSelector('.lf-bag'); } },
    { name: 'ui-tv', open: ui('tv'), input: ['click:[data-more]', 'wait:300'], area: '.lf-tv' },
    { name: 'ui-radio', open: ui('radio') },
    { name: 'ui-icons', open: ui('icons') },
    // round 2 (helper C)
    { name: 'ui-skills', open: ui('skills') },
    { name: 'ui-people', open: ui('people'), input: ['click:.lf-ppl-row', 'wait:300'], area: '.lf-win' },
    { name: 'ui-people-all', open: ui('people', { tab: 'all' }, 'people') },
    { name: 'ui-animals', open: ui('animals'), input: ['click:.lf-ani-row', 'wait:300'], area: '.lf-win' },
    { name: 'ui-animals-barn', open: ui('animals', { tab: 'b:barn_1' }, 'animals'), input: ['click:[data-doors]', 'wait:300'], area: '.lf-win' },
    { name: 'ui-animals-pets', open: ui('animals', { tab: 'pets' }, 'animals') },
    { name: 'ui-journal-notes', open: ui('journal', { tab: 'notes' }, 'journal') },
    { name: 'ui-journal-collection', open: ui('journal', { tab: 'collection' }, 'journal'), input: ['click:.lf-jr-cell', 'wait:300'], area: '.lf-win' },
    { name: 'ui-journal-farm', open: ui('journal', { tab: 'farm' }, 'journal') },
    { name: 'ui-woodpile', open: ui('woodpile') },
    { name: 'ui-cook', open: ui('cook'), input: ['click:[data-cook]', 'wait:300'], area: '.lf-win' },
    { name: 'ui-fish-aim', open: ui('fish-aim', {}, 'play') },
    { name: 'ui-fish-reel', open: ui('fish-reel', {}, 'play') },
    { name: 'ui-fish-done', open: ui('fish-done', {}, 'play') },
    { name: 'ui-map', open: ui('map', {}, 'map', 60000), input: async page => { await page.waitForSelector('.lf-map-stage', { timeout: 60000 }); await page.locator('.lf-map-pin.is-shop, .lf-map-pin.is-buyer').first().click(); await page.waitForTimeout(300); }, area: '.lf-win' },
    { name: 'ui-map-person', open: async page => { await ui('map', { person: 'agnes' }, 'map', 60000)(page); await page.waitForSelector('.lf-map-stage', { timeout: 60000 }); } },
    { name: 'ui-perk', open: ui('perk'), input: ['click:[data-pick]', 'wait:500'], close: esc },
  ],
};
