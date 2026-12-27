// Every Mine Town screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-26).
//   node tools/walk-screens.mjs minetown --strict      (or WALK=1 tools/prepublish-check.sh minetown)
const mode = (page, m) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 60000 });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const act = (page, a, d) => page.evaluate(([a, d]) => window.gameEye.app.act(a, d || {}), [a, d]);
/** A mine that has got somewhere: some workings, goods in the yard, the first works built. */
const play = async page => {
  await esc(page);
  if ((await page.evaluate(() => window.gameEye.state().mode)) !== 'play') { await page.evaluate(() => { localStorage.removeItem('minetown.game'); window.gameEye.app.act('newgame'); }); await mode(page, 'play'); }
  await page.evaluate(() => { const A = window.gameEye.app; if (A.sim.S.stats.dug > 10) return; A.advance(4, 0, 1); A.advance(3, 1, 0); const K = A.sim.K, t = A.sim.S.town; for (const k of ['stone', 'clay', 'coal', 'copper', 'brick']) K.stockAdd(k, 40); t.coins += 500; for (const k of ['carpenter', 'winchmaker', 'kiln']) A.sim.act('project', k); });
  await page.evaluate(() => { const A = window.gameEye.app; if (A.build.on) A.act('build'); A.act('inspectClose'); }); await page.waitForTimeout(600);
};
// a real touch on the stick walks the miner
const stick = async page => {
  const cdp = await page.context().newCDPSession(page), b = await page.locator('[data-stick]').boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
  for (let k = 1; k <= 6; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - k * 8, y: cy, id: 1 }] }); await page.waitForTimeout(40); }
  await page.waitForTimeout(500); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
};
const town = tab => ({ name: `town-${tab}`, open: async page => { await play(page); await act(page, 'town', { tab }); await page.waitForSelector('.mt-town .mt-row, .mt-town .mt-empty'); await page.waitForTimeout(300); }, close: esc });

export default {
  path: 'prototypes/minetown/',
  strict: true,
  budgetSec: 600,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /games\.radgh\.com/, /fonts\.g/],
  ready: async page => { await page.evaluate(() => { localStorage.clear(); localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); localStorage.setItem('minetown.settings', JSON.stringify({ sound: 'off', told: { creak: 1, cavein: 1, knock: 1, bagfull: 1, wreck: 1, ladders: 1, gasnear: 1, waternear: 1, lavanear: 1 } })); }); await page.reload(); await mode(page, 'title'); await page.waitForTimeout(1500); },
  screens: [
    { name: 'title', live: true, input: async page => { await page.locator('.mt-title [data-act="settings"]').click(); await page.waitForTimeout(400); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await act(page, 'settings'); await page.waitForSelector('.mt-seg'); }, input: ['click:[data-set="shake"][data-v="false"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.setSetting('shake', true)); await esc(page); } },
    { name: 'graphics', open: async page => { await esc(page); await act(page, 'graphics'); await page.waitForSelector('[data-preset]'); }, input: ['click:[data-g="glow"][data-v="false"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.setSetting('quality', 'auto')); await esc(page); } },
    { name: 'help', open: async page => { await esc(page); await act(page, 'help'); await page.waitForSelector('.mt-helplist'); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await act(page, 'news'); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await act(page, 'credits'); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(600); await page.evaluate(() => document.querySelectorAll('.cr-modal li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'play', open: play, live: true, input: ['KeyA', 'wait:500', 'KeyD', 'wait:500'], inputPhone: stick },
    { name: 'build', open: async page => { await play(page); await act(page, 'build'); await page.waitForSelector('.mt-item'); await act(page, 'tool', { key: 'ladder' }); await page.waitForTimeout(300); }, live: true, input: ['KeyR', 'wait:200', 'click:[data-cat="haul"]', 'wait:300'], inputPhone: async page => { await page.locator('[data-cat="haul"]').tap(); await page.waitForTimeout(300); }, close: async page => { await page.evaluate(() => { const A = window.gameEye.app; if (A.build.on) A.act('build'); }); } },
    { name: 'tile-card', open: async page => { await play(page); await page.evaluate(() => { const A = window.gameEye.app; A.hud.inspect(A.sim.minerCell() + 144 * 2); }); await page.waitForSelector('[data-card]:not([hidden])'); }, input: false, inputPhone: false, phoneReason: 'a card of facts: its one button closes it', close: async page => { await act(page, 'inspectClose'); } },
    town('orders'), town('projects'), town('works'), town('outfit'), town('yard'),
    { name: 'map', open: async page => { await play(page); await act(page, 'map'); await page.waitForSelector('.mt-map canvas'); }, close: esc },
    { name: 'menu', open: async page => { await play(page); await act(page, 'menu'); await page.waitForSelector('.mt-mrows'); }, close: esc },
    { name: 'report', open: async page => { await act(page, 'report'); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    { name: 'lag-report', open: async page => { await act(page, 'lag'); await page.waitForSelector('.uk-lag-graph'); }, close: esc },
  ],
};
