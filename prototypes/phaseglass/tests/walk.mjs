// Every Phaseglass screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-23).
//   node tools/walk-screens.mjs phaseglass --strict      (or WALK=1 tools/prepublish-check.sh phaseglass)
const mode = (page, m) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 60000 });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const act = (page, a, d) => page.evaluate(([a, d]) => window.gameEye.app.act(a, d || {}), [a, d]);
const go = (page, m) => page.evaluate(m => { const A = window.gameEye.app; A.windows.closeAll(); A.go(m); }, m);
// a real touch drag of the picked light (the browser's own touch road)
const dragLight = async page => {
  const s = await page.evaluate(() => window.gameEye.state()), l = s.sources.find(x => x.move !== 'fixed');
  const cdp = await page.context().newCDPSession(page), pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(l.sx, l.sy) });
  for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(l.sx + 6 * k, l.sy - 5 * k) }); await page.waitForTimeout(30); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
};

export default {
  path: 'prototypes/phaseglass/',
  strict: true,
  budgetSec: 560,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /games\.radgh\.com/, /fonts\.g/],
  ready: async page => { await page.evaluate(() => localStorage.clear()); await page.reload(); await mode(page, 'warn'); await page.waitForTimeout(800); },
  screens: [
    { name: 'first-visit', live: true, input: false, inputPhone: false, phoneReason: 'two buttons: pressed by the next screen', close: async page => { await page.locator('[data-act="warn-full"]').click(); await mode(page, 'title'); await page.waitForTimeout(800); } },
    { name: 'title', live: true, input: async page => { await page.locator('[data-act="settings"]').click(); await page.waitForTimeout(400); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.pg-title [data-act="news"]').click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('.pg-title [data-act="credits"]').click(); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(600); await page.evaluate(() => document.querySelectorAll('.cr-modal li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await page.locator('.pg-title [data-act="settings"]').click(); await page.waitForSelector('.pg-seg'); }, input: ['click:[data-set="visuals"][data-v="wild"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.setSetting('visuals', 'vivid')); await esc(page); } },
    { name: 'levels', open: async page => { await esc(page); await go(page, 'levels'); await page.waitForTimeout(500); }, live: true, input: false, inputPhone: false, phoneReason: 'a list: its buttons are pressed by the next screen' },
    { name: 'play', open: async page => { await page.locator('.pg-node[data-level="two-stones"]').click(); await mode(page, 'play'); await page.waitForTimeout(900); }, live: true, input: ['ArrowLeft:500', 'wait:300'], inputPhone: dragLight },
    { name: 'menu', open: async page => { await act(page, 'menu'); await page.waitForSelector('.pg-rows'); }, close: esc },
    { name: 'report', open: async page => { await act(page, 'report'); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    { name: 'lag-report', open: async page => { await act(page, 'lag'); await page.waitForSelector('.uk-lag-graph'); }, close: esc },
    { name: 'hint', open: async page => { await act(page, 'hint'); await page.waitForTimeout(600); }, live: true, input: ['ArrowRight:400', 'wait:200'], inputPhone: dragLight },
    { name: 'solved', open: async page => { await page.evaluate(() => { const P = window.gameEye.app.play, h = P.showHint(); if (h) P.moveTo(h.i, h.x, h.y); }); await page.waitForSelector('[data-solved]:not([hidden])', { timeout: 8000 }); await page.waitForTimeout(900); }, live: true, input: false, inputPhone: false, phoneReason: 'Next is pressed by the browser check (tests/r0-look.mjs)' },
    { name: 'mirror-level', open: async page => { await page.evaluate(() => { const A = window.gameEye.app; for (const l of A.levels) A.save.solved[l.id] ||= { at: 1, moves: 9, seconds: 70 }; A.start('first-chord'); }); await page.waitForTimeout(900); }, live: true, input: ['Space', 'wait:300'], inputPhone: dragLight },
    { name: 'passage', open: async page => { await page.evaluate(() => { const A = window.gameEye.app; A.save.seen = {}; A.start('corner'); }); await mode(page, 'passage'); await page.waitForSelector('[data-pass]:not([hidden])', { timeout: 9000 }); await page.waitForTimeout(1300); }, live: true, input: false, inputPhone: false, phoneReason: 'one button: pressed by the next screen' },
    { name: 'glass-level', open: async page => { await page.locator('[data-act="enter"]').click(); await mode(page, 'play'); await page.waitForTimeout(900); }, live: true, input: ['ArrowLeft:400', 'wait:300'], inputPhone: dragLight },
    { name: 'hint-offered', open: async page => { await page.evaluate(() => { window.gameEye.app.play.seconds = 999; }); await page.waitForSelector('[data-hintbtn]:not([hidden])', { timeout: 4000 }); await page.waitForTimeout(1000); }, live: true, input: ['click:[data-hintbtn]', 'wait:400'], inputPhone: async page => { await page.locator('[data-hintbtn]').tap(); await page.waitForTimeout(400); } },
    { name: 'map-glasses', open: async page => { await esc(page); await page.evaluate(() => window.gameEye.app.go('levels', 1)); await page.waitForTimeout(1400); }, live: true, input: false, inputPhone: false, phoneReason: 'a map: its buttons are pressed by other screens' },
    { name: 'map-tides', open: async page => { await page.locator('[data-act="page-next"]').click(); await page.waitForFunction(() => window.gameEye.state().page === 2, null, { timeout: 5000 }); await page.waitForTimeout(1400); }, live: true, input: false, inputPhone: false, phoneReason: 'a map: its buttons are pressed by other screens' },
    { name: 'map-later', open: async page => { await page.locator('[data-act="page-next"]').click(); await page.waitForFunction(() => window.gameEye.state().page === 3, null, { timeout: 5000 }); await page.waitForTimeout(900); }, live: true, input: false, inputPhone: false, phoneReason: 'a list of what is to come: nothing to press' },
    { name: 'tides-passage', open: async page => { await page.evaluate(() => { const A = window.gameEye.app; A.save.seen = { 'first-light': true, 'looking-glasses': true }; A.start('out-of-tune'); }); await mode(page, 'passage'); await page.waitForSelector('[data-pass]:not([hidden])', { timeout: 9000 }); await page.waitForTimeout(1300); }, live: true, input: false, inputPhone: false, phoneReason: 'one button: pressed by the next screen' },
    { name: 'tide-level', open: async page => { await page.locator('[data-act="enter"]').click(); await mode(page, 'play'); await page.waitForTimeout(900); }, live: true, input: ['Space', 'wait:300'], inputPhone: async page => { const l = (await page.evaluate(() => window.gameEye.state())).sources[1]; await page.touchscreen.tap(l.sx, l.sy); await page.waitForTimeout(300); } },
    { name: 'tide-solved', open: async page => { await page.evaluate(() => { const A = window.gameEye.app; A.start('out-of-tune'); const P = A.play; while (P.state.sources[1].pitch !== 0) P.flip(1); }); await page.waitForSelector('[data-solved]:not([hidden])', { timeout: 8000 }); await page.waitForTimeout(900); }, live: true, input: false, inputPhone: false, phoneReason: 'Save picture is pressed by the next screen' },
    { name: 'save-picture', open: async page => { await page.locator('[data-act="picture"]').click(); await page.waitForSelector('.pg-picture img', { timeout: 8000 }); await page.waitForTimeout(700); }, area: '.uk-win', close: esc },
    { name: 'chapter-complete', open: async page => { await page.evaluate(() => { const A = window.gameEye.app; A.go('chapter', A.book.chapters[0]); }); await page.waitForTimeout(600); }, live: true, input: false, inputPhone: false, phoneReason: 'two buttons back to lists already walked' },
  ],
};
