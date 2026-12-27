// Every Dig and Haul screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-26).
//   node tools/walk-screens.mjs dighaul --strict      (or WALK=1 tools/prepublish-check.sh dighaul)
const mode = (page, m) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 60000 });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const act = (page, a, d) => page.evaluate(([a, d]) => window.gameEye.app.act(a, d || {}), [a, d]);
/** A claim that has got somewhere: the first seam drilled, a line built, lumps home, stock for upgrades. */
const play = async page => {
  await esc(page);
  if ((await page.evaluate(() => window.gameEye.state().mode)) !== 'play') { await page.evaluate(() => { localStorage.removeItem('dighaul.game'); window.gameEye.app.act('newgame', { seed: 3 }); }); await mode(page, 'play'); }
  await page.evaluate(() => { const A = window.gameEye.app, sim = A.sim, S = sim.S, m = S.m, W = 44; if (S.stats.dug > 5) return;
    const hold = (ix, iy, until) => { for (let n = 0; n < 600 && !until(); n++) A.advance(1 / 30, ix, iy); };
    hold(0, 1, () => m.y >= 11 && m.mode === 'idle'); hold(-1, 0, () => m.x <= 16 && m.mode === 'idle');
    for (let x = 16; x < 19; x++) sim.act('place', 'belt', 11 * W + x, 1); for (let y = 11; y >= 7; y--) { sim.act('place', 'lift', y * W + 19, 1); sim.act('place', 'rail', y * W + 19); } sim.act('place', 'belt', 7 * W + 20, 1);
    A.advance(30); S.hq.credits += 700; S.hq.stock.copper = 40; S.hq.stock.coal = 20; S.hq.got.coal = 20; });
  await page.evaluate(() => { const A = window.gameEye.app; if (A.build.on) A.act('build'); A.act('inspectClose'); }); await page.waitForTimeout(500);
};
// a real touch on the stick drives the machine
const stick = async page => {
  const cdp = await page.context().newCDPSession(page), b = await page.locator('[data-stick]').boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
  for (let k = 1; k <= 6; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + k * 8, y: cy, id: 1 }] }); await page.waitForTimeout(40); }
  await page.waitForTimeout(600); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
};
const hq = tab => ({ name: `hq-${tab}`, open: async page => { await play(page); await act(page, 'hq', { tab }); await page.waitForSelector('.dh-hq .dh-row'); await page.waitForTimeout(300); }, close: esc });

export default {
  path: 'prototypes/dighaul/',
  strict: true,
  budgetSec: 600,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /games\.radgh\.com/, /fonts\.g/],
  ready: async page => { await page.evaluate(() => { localStorage.clear(); localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); localStorage.setItem('dighaul.settings', JSON.stringify({ sound: 'off', told: { lumps: 1, rubble: 1, slowhead: 1, noclimb: 1, firsthome: 1, heads: 1, gravel: 1 } })); }); await page.reload(); await mode(page, 'title'); await page.waitForTimeout(1500); },
  screens: [
    { name: 'title', live: true, input: async page => { await page.locator('.dh-title [data-act="settings"]').click(); await page.waitForTimeout(400); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await act(page, 'settings'); await page.waitForSelector('.dh-seg'); }, input: ['click:[data-set="shake"][data-v="false"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.setSetting('shake', true)); await esc(page); } },
    { name: 'graphics', open: async page => { await esc(page); await act(page, 'graphics'); await page.waitForSelector('[data-preset]'); }, input: ['click:[data-g="glow"][data-v="false"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.setSetting('quality', 'auto')); await esc(page); } },
    { name: 'help', open: async page => { await esc(page); await act(page, 'help'); await page.waitForSelector('.dh-helplist'); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await act(page, 'news'); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await act(page, 'credits'); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(600); await page.evaluate(() => document.querySelectorAll('.cr-modal li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'play', open: play, live: true, input: ['KeyD:900', 'wait:300'], inputPhone: stick },
    { name: 'build', open: async page => { await play(page); await act(page, 'build'); await page.waitForSelector('.dh-item'); await act(page, 'tool', { key: 'belt' }); await page.waitForTimeout(300); }, live: true, input: ['KeyR', 'wait:200', 'click:[data-tool="chute"]', 'wait:300'], inputPhone: async page => { await page.locator('[data-tool="chute"]').tap(); await page.waitForTimeout(300); }, close: async page => { await page.evaluate(() => { const A = window.gameEye.app; if (A.build.on) A.act('build'); }); } },
    { name: 'piece-card', open: async page => { await play(page); await page.evaluate(() => { const A = window.gameEye.app; A.hud.inspect(10 * 44 + 19); }); await page.waitForSelector('[data-card]:not([hidden])'); }, input: false, inputPhone: false, phoneReason: 'a card of facts and its switches: tested by the look script', close: async page => { await act(page, 'inspectClose'); } },
    hq('hq'), hq('machine'), hq('rig'), hq('range'), hq('stock'),
    { name: 'map', open: async page => { await play(page); await act(page, 'map'); await page.waitForSelector('.dh-map canvas'); }, close: esc },
    { name: 'menu', open: async page => { await play(page); await act(page, 'menu'); await page.waitForSelector('.dh-mrows'); }, close: esc },
    { name: 'report', open: async page => { await act(page, 'report'); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    { name: 'lag-report', open: async page => { await act(page, 'lag'); await page.waitForSelector('.uk-lag-graph'); }, close: esc },
  ],
};
