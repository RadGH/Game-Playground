// Every Tower City screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-26).
//   node tools/walk-screens.mjs towercity --strict      (or WALK=1 tools/prepublish-check.sh towercity)
const mode = (page, m) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 60000 });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const act = (page, a, d) => page.evaluate(([a, d]) => window.gameEye.app.act(a, d || {}), [a, d]);
const play = async page => { await esc(page); await page.evaluate(() => window.gameEye.app.startRun({ level: 'plain', mode: 'free', seed: 38 })); await mode(page, 'play'); await page.evaluate(() => window.gameEye.app.advance(40)); await page.waitForTimeout(900); };
// a real touch drag up the picture looks down the tower
const dragUp = async page => {
  const cdp = await page.context().newCDPSession(page), pt = y => [{ x: 160, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(520) });
  for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(520 - 24 * k) }); await page.waitForTimeout(30); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(400);
};

export default {
  path: 'prototypes/towercity/',
  strict: true,
  budgetSec: 600,
  ignoreErrors: [/api\/(report|inbox|boards)/, /Failed to load resource/, /games\.radgh\.com/, /fonts\.g/],
  ready: async page => { await page.evaluate(() => { localStorage.clear(); localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); localStorage.setItem('towercity.save', JSON.stringify({ helped: true })); }); await page.reload(); await mode(page, 'title'); await page.waitForTimeout(1500); },
  screens: [
    { name: 'title', live: true, input: async page => { await page.locator('.ll-title [data-act="settings"]').click(); await page.waitForTimeout(400); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await page.locator('.ll-title [data-act="settings"]').click(); await page.waitForSelector('.ll-seg'); }, input: ['click:[data-set="shake"][data-v="false"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.setSetting('shake', true)); await esc(page); } },
    { name: 'graphics', open: async page => { await esc(page); await act(page, 'settings'); await page.locator('[data-gfx]').click(); await page.waitForSelector('[data-preset]'); }, input: ['click:[data-g="clouds"][data-v="false"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.setSetting('quality', 'auto')); await esc(page); } },
    { name: 'help', open: async page => { await esc(page); await page.locator('.ll-title [data-act="help"]').click(); await page.waitForSelector('.ll-helplist'); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.ll-title [data-act="news"]').click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('.ll-title [data-act="credits"]').click(); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(600); await page.evaluate(() => document.querySelectorAll('.cr-modal li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'levels', open: async page => { await esc(page); await page.locator('.ll-title [data-act="levels"]').click(); await mode(page, 'levels'); await page.waitForTimeout(500); }, input: false, inputPhone: false, phoneReason: 'a list: its buttons are pressed by the next screens' },
    { name: 'play', open: play, live: true, input: ['KeyQ', 'wait:300', 'Space', 'wait:600'], inputPhone: dragUp },
    { name: 'stress', open: async page => { await act(page, 'stress'); await page.waitForTimeout(400); }, live: true, input: ['KeyX', 'wait:300', 'KeyX', 'wait:300'], inputPhone: async page => { await page.locator('[data-act="stress"]').tap(); await page.waitForTimeout(300); } },
    { name: 'menu', open: async page => { await act(page, 'stress'); await act(page, 'menu'); await page.waitForSelector('.ll-rows'); }, close: esc },
    { name: 'report', open: async page => { await act(page, 'report'); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    { name: 'lag-report', open: async page => { await act(page, 'lag'); await page.waitForSelector('.uk-lag-graph'); }, close: esc },
    { name: 'result', open: async page => { await page.evaluate(() => { const A = window.gameEye.app; A.sim.act('finish'); A.advance(12); }); await page.waitForSelector('[data-result]:not([hidden])', { timeout: 30000 }); await page.waitForTimeout(1500); }, live: true, input: false, inputPhone: false, phoneReason: 'buttons that leave the screen: pressed by the browser check (tests/look.mjs)' },
    { name: 'board', open: async page => { await act(page, 'title'); await page.waitForTimeout(600); await act(page, 'board', { board: 'plain-walk1' }); await page.waitForSelector('.ll-board'); await page.waitForTimeout(1500); }, close: esc },
  ],
};
