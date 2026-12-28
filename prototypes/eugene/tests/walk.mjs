// Every Eugene Drive screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-27).
//   node tools/walk-screens.mjs eugene --strict      (or WALK=1 tools/prepublish-check.sh eugene)
const mode = (page, m) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 240000 });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const act = (page, a) => page.evaluate(x => window.gameEye.app.act(x), a);
const play = async page => { await esc(page); await act(page, 'play'); await mode(page, 'play'); await page.waitForTimeout(800); };
// a real touch on the stick walks the traveller
const stick = async page => {
  const cdp = await page.context().newCDPSession(page), b = await page.locator('.uk-stick').first().boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
  for (let k = 1; k <= 6; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx, y: cy - k * 8, id: 1 }] }); await page.waitForTimeout(40); }
  await page.waitForTimeout(800); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
};

export default {
  path: 'prototypes/eugene/',
  strict: true,
  budgetSec: 900,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /games\.radgh\.com/, /fonts\.g/],
  ready: async page => { await page.evaluate(() => { localStorage.clear(); localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); }); await page.reload(); await mode(page, 'title'); await page.waitForTimeout(1500); },
  screens: [
    { name: 'title', live: true, input: async page => { await page.locator('.eu-title [data-act="settings"]').click(); await page.waitForTimeout(400); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await act(page, 'settings'); await page.waitForSelector('.eu-seg'); }, input: ['click:[data-time="0.78"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.settings.set('time', 0.45)); await esc(page); } },
    { name: 'graphics', open: async page => { await esc(page); await act(page, 'graphics'); await page.waitForSelector('[data-preset]'); }, input: ['click:[data-g="trees"][data-v="false"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.settings.set('preset', 'auto')); await esc(page); } },
    { name: 'help', open: async page => { await esc(page); await act(page, 'help'); await page.waitForSelector('.eu-help'); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await act(page, 'news'); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await act(page, 'credits'); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(600); await page.evaluate(() => document.querySelectorAll('.cr-modal li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'roadmap', open: async page => { await esc(page); await act(page, 'roadmap'); await page.waitForSelector('.eu-rm-item'); }, input: ['click:[data-c="landmark"]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'play', open: play, live: true, input: ['KeyW:900', 'wait:300'], inputPhone: stick },
    { name: 'driving', open: async page => { await play(page); await page.evaluate(() => { const A = window.gameEye.app; if (!A.car.seated) A.car.session.enter(A.car.vehicles[0], 0); }); await page.waitForTimeout(800); }, live: true, input: ['KeyW:1200', 'wait:300'], inputPhone: false, phoneReason: 'the Drive Kit touch layout is the kit\'s own (tested in drivekit/tools/look.mjs); the look script drives on a phone', close: async page => { await page.evaluate(() => { const A = window.gameEye.app; if (A.car.seated) A.car.session.exit(true); }); } },
    { name: 'map', open: async page => { await play(page); await act(page, 'map'); await page.waitForSelector('.eu-map canvas'); }, close: esc },
    { name: 'menu', open: async page => { await play(page); await act(page, 'menu'); await page.waitForSelector('.eu-mrows'); }, close: esc },
    { name: 'report', open: async page => { await act(page, 'report'); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    { name: 'lag-report', open: async page => { await act(page, 'lag'); await page.waitForSelector('.uk-lag-graph'); }, close: esc },
  ],
};
