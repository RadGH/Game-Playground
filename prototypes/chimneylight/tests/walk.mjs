// Every Chimneylight screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-24).
//   node tools/walk-screens.mjs chimneylight --strict      (or WALK=1 tools/prepublish-check.sh chimneylight)
const mode = (page, m) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 60000 });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const act = (page, a, d) => page.evaluate(([a, d]) => window.gameEye.app.act(a, d || {}), [a, d]);
// a real touch drag up the screen (the browser's own touch road)
const dragUp = async page => {
  const cdp = await page.context().newCDPSession(page), pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(200, 520) });
  for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(200, 520 - 9 * k) }); await page.waitForTimeout(30); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
};

export default {
  path: 'prototypes/chimneylight/',
  strict: true,
  budgetSec: 420,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /games\.radgh\.com/, /fonts\.g/],
  ready: async page => { await page.evaluate(() => localStorage.clear()); await page.reload(); await mode(page, 'title'); await page.waitForTimeout(900); },
  screens: [
    { name: 'title', live: true, input: async page => { await page.locator('.cl-title [data-act="settings"]').click(); await page.waitForTimeout(400); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.cl-title [data-act="news"]').click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('.cl-title [data-act="credits"]').click(); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(600); await page.evaluate(() => document.querySelectorAll('.cr-modal li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await page.locator('.cl-title [data-act="settings"]').click(); await page.waitForSelector('.cl-seg'); }, input: ['click:[data-set="aim"][data-v="0"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.setSetting('aim', true)); await esc(page); } },
    { name: 'villages', open: async page => { await esc(page); await act(page, 'map'); await mode(page, 'map'); await page.waitForTimeout(500); }, live: true, input: false, inputPhone: false, phoneReason: 'a list: its buttons are pressed by the next screen' },
    { name: 'play', open: async page => { await page.locator('.cl-node[data-village="pinewick"]').click(); await mode(page, 'play'); await page.waitForTimeout(900); }, live: true, input: ['KeyW:500', 'wait:300'], inputPhone: dragUp },
    { name: 'menu', open: async page => { await act(page, 'menu'); await page.waitForSelector('.cl-rows'); }, close: esc },
    { name: 'report', open: async page => { await act(page, 'report'); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    { name: 'lag-report', open: async page => { await act(page, 'lag'); await page.waitForSelector('.uk-lag-graph'); }, close: esc },
    { name: 'windy-town', open: async page => { await page.evaluate(() => { const A = window.gameEye.app; for (const v of A.book.villages) A.save.villages[v.id] = { stars: 2, score: 5000, plays: 1 }; A.save.lesson = true; A.start('galewood'); }); await page.waitForTimeout(1200); }, live: true, input: ['KeyS:400', 'Digit2', 'wait:300'], inputPhone: dragUp },
    { name: 'village-card', open: async page => { await page.evaluate(() => { const A = window.gameEye.app; A.start('frostmill'); A.run.right = 15; A.run.score = 7300; A.run.sleigh.x = A.plan.length - 2; }); await mode(page, 'result'); await page.waitForTimeout(1600); }, live: true, input: false, inputPhone: false, phoneReason: 'buttons that leave the screen: pressed by other screens' },
    { name: 'midnight', open: async page => { await page.evaluate(() => { const A = window.gameEye.app; A.save.ended = true; A.act('ending'); }); await mode(page, 'ending'); await page.waitForTimeout(3500); }, live: true, input: false, inputPhone: false, phoneReason: 'a moving picture: a tap anywhere skips to its card (the next screen)' },
    { name: 'midnight-card', open: async page => { await act(page, 'ending-skip'); await page.waitForSelector('[data-end]:not([hidden])', { timeout: 5000 }); await page.waitForTimeout(1400); }, live: true, input: false, inputPhone: false, phoneReason: 'two buttons to screens already walked', close: async page => { await act(page, 'title'); } },
  ],
};
