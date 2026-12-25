// Every Cairnhollow screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-25).
//   node tools/walk-screens.mjs cairnhollow --strict      (or WALK=1 tools/prepublish-check.sh cairnhollow)
const mode = (page, m) => page.waitForFunction(x => window.gameEye?.state().mode === x && !window.gameEye.state().loading, m, { timeout: 90000 });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const A = (page, js) => page.evaluate(js);
const play = async page => { await A(page, async () => { const a = window.gameEye.app; await a.newValley({ seed: 4242, name: 'Walkhold' }); a.play(); a.settings.autopause = true; }); await mode(page, 'play'); await page.waitForTimeout(1500); };
// a real touch drag across the picture pans the view
const dragView = async page => {
  const cdp = await page.context().newCDPSession(page), pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(200, 420) });
  for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(200 - 14 * k, 420 + 6 * k) }); await page.waitForTimeout(30); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(400);
};

export default {
  path: 'prototypes/cairnhollow/',
  strict: true,
  budgetSec: 900,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /games\.radgh\.com/, /fonts\.g/, /AudioContext/],
  ready: async page => { await page.evaluate(() => localStorage.clear()); await page.reload(); await mode(page, 'title'); await page.waitForTimeout(1500); },
  screens: [
    { name: 'title', live: true, input: false, inputPhone: false, phoneReason: 'a menu: its buttons open the next screens' },
    { name: 'whats-new', open: async page => { await page.locator('[data-t="news"]').click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('[data-t="credits"]').click(); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(600); await page.evaluate(() => document.querySelectorAll('.cr-modal li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await page.locator('[data-t="settings"]').click(); await page.waitForSelector('.ch-set'); }, input: ['click:[data-k="bubbles"][data-v="false"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => { window.gameEye.app.settings.bubbles = true; }); await esc(page); } },
    { name: 'how-to-play', open: async page => { await esc(page); await page.locator('[data-t="help"]').click(); await page.waitForSelector('.uk-win'); }, close: esc },
    { name: 'new-settlement', open: async page => { await esc(page); await page.locator('[data-t="new"]').click(); await page.waitForSelector('.ch-races'); await page.waitForTimeout(800); }, input: ['click:[data-reroll]', 'wait:300'], inputPhone: async page => { await page.locator('[data-reroll]').tap(); await page.waitForTimeout(300); } },
    { name: 'play', open: async page => { await play(page); }, live: true, input: ['KeyW:500', 'wait:200'], inputPhone: dragView },
    { name: 'dig-drawer', open: async page => { await page.locator('[data-bar="dig"]').click(); await page.waitForSelector('.ch-drawer:not([hidden])'); }, live: true, input: ['click:[data-tool="dig"]', 'wait:300'], inputPhone: async page => { await page.locator('[data-tool="dig"]').tap(); await page.waitForTimeout(300); } },
    { name: 'dig-box', open: async page => { await A(page, () => { const a = window.gameEye.app; a.tools.set(a.tools.TOOLS.dig); a.setLevel(5); }); await page.waitForTimeout(400); const box = await page.locator('#view').boundingBox(); await page.mouse.move(box.width * 0.45, box.height * 0.3); await page.mouse.down(); await page.mouse.move(box.width * 0.6, box.height * 0.38, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(400); }, live: true, input: false, inputPhone: false, phoneReason: 'the confirm bar is pressed by the browser check (tests/r0-look.mjs)', close: async page => { await A(page, () => window.gameEye.app.tools.set(null)); } },
    { name: 'rooms-drawer', open: async page => { await page.locator('[data-bar="rooms"]').click(); await page.waitForSelector('[data-tool^="room:"]'); }, live: true, input: false, inputPhone: false, phoneReason: 'a list of room tools', close: async page => { await page.locator('[data-closedrawer]').click(); } },
    { name: 'build-drawer', open: async page => { await page.locator('[data-bar="build"]').click(); await page.waitForSelector('[data-tool^="place:"]'); }, live: true, input: false, inputPhone: false, phoneReason: 'a list of building tools', close: async page => { await page.locator('[data-closedrawer]').click(); } },
    { name: 'person-card', open: async page => { await A(page, () => { const a = window.gameEye.app; a.inspect.open({ kind: 'person', id: a.mirror.citizens()[0].id }); }); await page.waitForSelector('.ch-inspect:not([hidden]) .ch-card-head'); await page.waitForTimeout(1200); }, live: true, input: false, inputPhone: false, phoneReason: 'a card: its buttons are pressed by the browser check' },
    { name: 'tile-card', open: async page => { await A(page, () => { const a = window.gameEye.app; a.inspect.open({ kind: 'tile', cell: a.mirror.g.spots.wagon - 1600 }); }); await page.waitForTimeout(600); }, live: true, input: false, inputPhone: false, phoneReason: 'a card', close: async page => { await A(page, () => window.gameEye.app.inspect.close()); } },
    { name: 'people', open: async page => { await page.locator('[data-bar="people"]').click(); await page.waitForSelector('.uk-win .ch-list-row'); }, close: esc },
    { name: 'defend', open: async page => { await esc(page); await page.locator('[data-bar="defend"]').click(); await page.waitForSelector('.uk-win [data-gates]'); }, close: esc },
    { name: 'town', open: async page => { await esc(page); await page.locator('[data-bar="town"]').click(); await page.waitForSelector('.uk-win .ch-tabs-body'); }, close: esc },
    { name: 'story', open: async page => { await esc(page); await A(page, async () => { await window.gameEye.app.host.command({ type: 'story', ev: 'migrants' }); }); await page.waitForSelector('.ch-story', { timeout: 10000 }); await page.waitForTimeout(600); }, input: false, inputPhone: false, phoneReason: 'a choice: pressed by the browser check', close: async page => { await page.locator('[data-choice="all"]').click(); await page.waitForTimeout(400); } },
    { name: 'market', open: async page => { await esc(page); await A(page, async () => { await window.gameEye.app.host.command({ type: 'caravan' }); }); await page.waitForTimeout(400); await A(page, () => window.gameEye.app.gw.market()); await page.waitForSelector('.ch-market'); }, close: esc },
    { name: 'monuments', open: async page => { await esc(page); await A(page, async () => { await window.gameEye.app.host.command({ type: 'monumentDemo' }); await window.gameEye.app.host.command({ type: 'masterwork' }); }); await page.waitForTimeout(600); await A(page, () => { for (const c of window.gameEye.app.mirror.cards) window.gameEye.app.host.command({ type: 'choose', card: c.id, choice: 'ok' }); }); await page.waitForTimeout(400); await esc(page); await A(page, () => window.gameEye.app.gw.monuments()); await page.waitForSelector('.ch-mon-kinds'); }, close: esc },
    { name: 'treasures', open: async page => { await esc(page); await A(page, () => window.gameEye.app.gw.town('treasures')); await page.waitForSelector('[data-art]'); }, close: esc },
    { name: 'artefact', open: async page => { await esc(page); await A(page, () => window.gameEye.app.gw.artefact(window.gameEye.app.mirror.arts[0].id)); await page.waitForSelector('.ch-art'); }, close: esc },
    { name: 'ladder', open: async page => { await esc(page); await A(page, () => window.gameEye.app.gw.town('stores')); await page.waitForSelector('.ch-ladder'); }, close: esc },
    { name: 'region', open: async page => { await esc(page); await A(page, () => window.gameEye.app.gw.town('region')); await page.waitForSelector('.ch-region-map'); }, close: esc },
    { name: 'chronicle', open: async page => { await esc(page); await A(page, () => window.gameEye.app.gw.town('chronicle')); await page.waitForSelector('.ch-page'); }, close: esc },
    { name: 'menu', open: async page => { await esc(page); await page.locator('[data-menu]').click(); await page.waitForSelector('[data-m="report"]'); }, close: esc },
    { name: 'report', open: async page => { await esc(page); await page.locator('[data-menu]').click(); await page.locator('[data-m="report"]').click(); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    { name: 'lag-report', open: async page => { await esc(page); await page.locator('[data-menu]').click(); await page.locator('[data-m="lag"]').click(); await page.waitForSelector('.uk-lag-graph'); }, close: esc },
  ],
};
