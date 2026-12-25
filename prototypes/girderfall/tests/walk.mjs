// Every Girderfall screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-24).
//   node tools/walk-screens.mjs girderfall --strict      (or WALK=1 tools/prepublish-check.sh girderfall)
const mode = (page, m) => page.waitForFunction(x => window.gameEye?.state().mode === x && !window.gameEye.state().loading, m, { timeout: 60000 });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const act = (page, a, d) => page.evaluate(([a, d]) => window.gameEye.app.act(a, d || {}), [a, d]);
const start = async (page, id, o = {}) => { await page.evaluate(([id, o]) => { const A = window.gameEye.app; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; return A.startJob(id, o); }, [id, o]); await page.waitForFunction(id => { const s = window.gameEye.state(); return s.job === id && !s.loading; }, id, { timeout: 60000 }); await page.waitForTimeout(900); };
// a real touch drag across the picture turns the view
const dragView = async page => {
  const cdp = await page.context().newCDPSession(page), pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(80, 300) });
  for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(80 + 22 * k, 300) }); await page.waitForTimeout(30); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(400);
};

export default {
  path: 'prototypes/girderfall/',
  strict: true,
  budgetSec: 600,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /games\.radgh\.com/, /fonts\.g/],
  ready: async page => { await page.evaluate(() => localStorage.clear()); await page.reload(); await mode(page, 'title'); await page.waitForTimeout(1200); },
  screens: [
    { name: 'title', live: true, input: async page => { await page.locator('.gf-title [data-act="settings"]').click(); await page.waitForTimeout(400); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await page.locator('.gf-title [data-act="settings"]').click(); await page.waitForSelector('.gf-seg'); }, input: ['click:[data-set="shake"][data-v="false"]', 'wait:300'], area: '.uk-win', close: async page => { await page.evaluate(() => window.gameEye.app.setSetting('shake', true)); await esc(page); } },
    { name: 'help', open: async page => { await esc(page); await page.locator('.gf-title [data-act="help"]').click(); await page.waitForSelector('.gf-helplist'); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.gf-title [data-act="news"]').click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('.gf-title [data-act="credits"]').click(); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(600); await page.evaluate(() => document.querySelectorAll('.cr-modal li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'jobs', open: async page => { await esc(page); await page.locator('.gf-title [data-act="jobs"]').click(); await mode(page, 'jobs'); await page.waitForTimeout(500); }, input: false, inputPhone: false, phoneReason: 'a list: its buttons are pressed by the next screen' },
    { name: 'job-card', open: async page => { await page.locator('.gf-jobcard[data-job="cottage"]').click(); await mode(page, 'play'); await page.waitForTimeout(900); }, live: true, input: false, inputPhone: false, phoneReason: 'one button: pressed by the next screen' },
    { name: 'play', open: async page => { await page.locator('[data-brief] [data-act="begin"]').click(); await page.waitForTimeout(500); }, live: true, input: ['Digit1', 'wait:300'], inputPhone: dragView },
    { name: 'tool-picked', open: async page => { await act(page, 'tool', { tool: '' }); await act(page, 'tool', { tool: 'charge' }); await page.waitForTimeout(300); }, live: true, input: ['KeyQ:500', 'wait:200'], inputPhone: dragView },
    { name: 'charge-picked', open: async page => { await page.evaluate(async () => { const A = window.gameEye.app, p = [...A.view.pieces.values()].find(p => p.tag === 'wall' && p.pos[1] < 1.6); A.job.kit.take('charge'); const r = await A.link.act({ type: 'place', tool: 'charge', piece: p.id, at: [...p.pos] }); A.view.setExtras(r.extras); A.act('tool', { tool: '' }); A.act('pick', { kind: 'charge', id: r.result }); }); await page.waitForSelector('[data-ctx]:not([hidden])'); await page.waitForTimeout(400); }, live: true, input: ['click:[data-act="fuse"][data-d="0.5"]', 'wait:300'], inputPhone: async page => { await page.locator('[data-act="fuse"][data-d="0.5"]').tap(); await page.waitForTimeout(300); } },
    { name: 'menu', open: async page => { await act(page, 'menu'); await page.waitForSelector('.gf-rows'); }, close: esc },
    { name: 'report', open: async page => { await act(page, 'report'); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    { name: 'lag-report', open: async page => { await act(page, 'lag'); await page.waitForSelector('.uk-lag-graph'); }, close: esc },
    { name: 'blast', open: async page => { await act(page, 'detonate'); await page.waitForTimeout(700); }, live: true, input: ['KeyE:400', 'wait:200'], inputPhone: dragView },
    { name: 'crane', open: async page => { await start(page, 'depot', { brief: false }); await page.locator('.gf-mark.crane').click(); await page.waitForSelector('[data-ctx]:not([hidden])'); await page.waitForTimeout(300); }, live: true, input: ['KeyA:700', 'wait:300'], inputPhone: dragView },
    { name: 'rope', open: async page => { await start(page, 'swing', { brief: false }); await page.locator('.gf-mark.rope').first().click(); await page.waitForSelector('[data-ctx]:not([hidden])'); await page.waitForTimeout(300); }, live: true, input: ['KeyQ:400', 'wait:200'], inputPhone: dragView },
    { name: 'result', open: async page => { await start(page, 'chimney', { brief: false }); await page.evaluate(() => { const A = window.gameEye.app; A.save.settings.replay = false; const p = [...A.view.pieces.values()].filter(p => p.pos[1] < 1.3).sort((a, b) => b.pos[0] - a.pos[0])[0]; A.job.kit.take('charge'); A.link.act({ type: 'place', tool: 'charge', piece: p.id, at: [...p.pos] }).then(r => { A.view.setExtras(r.extras); A.act('detonate', { from: 'key' }); }); }); await page.waitForSelector('[data-result]:not([hidden])', { timeout: 45000 }); await page.waitForTimeout(1600); }, live: true, input: false, inputPhone: false, phoneReason: 'buttons that leave the screen: pressed by the browser check (tests/r0-look.mjs)' },
    { name: 'replay', open: async page => { await page.locator('[data-result] [data-act="replay"]').click(); await page.waitForSelector('[data-replay]:not([hidden])'); await page.waitForTimeout(1500); }, live: true, input: false, inputPhone: false, phoneReason: 'a moving picture: a tap anywhere ends it (the browser check does)', close: async page => { await act(page, 'replay-skip'); await page.waitForTimeout(400); } },
    { name: 'sandbox', open: async page => { await page.evaluate(() => window.gameEye.app.act('sandbox', { site: 'office' })); await page.waitForFunction(() => window.gameEye.state().sandbox === 'office' && !window.gameEye.state().loading, null, { timeout: 60000 }); await page.waitForTimeout(900); }, live: true, input: ['Digit2', 'wait:300'], inputPhone: dragView },
    { name: 'sandbox-sites', open: async page => { await act(page, 'sites'); await page.waitForSelector('[data-site]'); }, close: esc },
  ],
};
