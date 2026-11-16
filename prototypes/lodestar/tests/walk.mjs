// Screens for tools/walk-screens.mjs: every Lodestar screen on a desktop and a phone.
// Title (hatch) and its windows, the bunker desk, the phone's drawer pages, every drawer machine (unlocked through
// gameEye, the same debug event the deliveries use), the ☰ menu and its windows, quit and continue.
const closeModals = async page => {
  for (let i = 0; i < 4 && await page.evaluate(() => !!document.querySelector('.modal')); i++) {
    const x = page.locator('.modal [data-close], .modal .wn-x').last();
    if (await x.count()) await x.click(); else await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
};
const fromTitle = (name, act, wait) => ({ name, open: async page => { await page.click(`.title [data-act=${act}]`); await page.waitForSelector(wait); }, settle: 400, close: closeModals });
const fromMenu = (name, act, wait) => ({ name, open: async page => { await page.click('.menu-btn'); await page.waitForSelector('.menu-modal'); await page.click(`.menu-modal [data-act=${act}]`); await page.waitForSelector(wait); }, settle: 400, close: closeModals });
// a drawer machine: on a phone the bay lives on the MORE page
const drawer = (id, group, settle = 600) => ({
  name: `drawer-${id}`, settle,
  open: async (page, ctx) => {
    if (ctx.phone) await page.click('.handle[data-page=more]');
    await page.click(`.bay-tab[data-group=${group}]`);
    await page.click(`.bay-slot[data-slot="${id}"]`);
    await page.waitForFunction(i => window.gameEye.state().drawer === i, id);
  },
  close: async page => { await page.click('.drawer-close'); },
});
const MACHINES = [['ledger', 'front'], ['town', 'front'], ['garrison', 'front'], ['calculator', 'logistics'], ['dispatch', 'logistics'],
  ['gauge', 'arcane'], ['spellboard', 'arcane'], ['orrery', 'space'], ['orbital-scope', 'space'], ['channel', 'space']];

export default {
  path: 'prototypes/lodestar/',
  ready: async page => { await page.waitForSelector('.title [data-act=new]', { timeout: 60000 }); },
  screens: [
    { name: 'title', settle: 600 },
    fromTitle('whats-new', 'news', '.wn-modal .wn-entry'),
    fromTitle('settings', 'settings', '.settings-modal'),
    { name: 'new-game', open: async page => { await page.click('.title [data-act=new]'); await page.waitForSelector('.newgame-modal'); } },
    { name: 'desk', open: async page => {
      await page.click('[data-knob=ng-size] .knob-detent[data-detent="0"]');
      await page.fill('#ng-seed', '4242');
      await page.click('[data-act=start]');
      await page.waitForFunction(() => window.gameEye?.state().screen === 'game' && window.gameEye.state().tick > 25, null, { timeout: 60000 });
      // what a game in progress shows: every drawer machine delivered
      await page.evaluate(ids => { for (const id of ids) window.gameEye.act('unlock', id); }, MACHINES.map(m => m[0]));
      await page.waitForFunction(n => window.gameEye.state().machines.length >= n, 9 + MACHINES.length, { timeout: 20000 });
    }, settle: 2500 },
    // the phone's drawer pages (desktop shows them all at once)
    ...['dials', 'time', 'log', 'more', 'tools'].map(p => ({ name: `page-${p}`, open: async (page, ctx) => { if (ctx.phone) await page.click(`.handle[data-page=${p}]`); }, settle: 300 })),
    ...MACHINES.map(([id, group]) => drawer(id, group)),
    { name: 'ledger-stores', open: async (page, ctx) => { await drawer('ledger', 'front').open(page, ctx); await page.click('.lg-tab[data-tab=stores]'); }, settle: 400, close: page => page.click('.drawer-close') },
    { name: 'ledger-inspect', open: async (page, ctx) => { await drawer('ledger', 'front').open(page, ctx); await page.click('.lg-tab[data-tab=inspect]'); }, settle: 400, close: page => page.click('.drawer-close') },
    { name: 'menu', open: async page => { await page.click('.menu-btn'); await page.waitForSelector('.menu-modal'); }, close: closeModals },
    fromMenu('menu-whats-new', 'news', '.wn-modal .wn-entry'),
    fromMenu('menu-settings', 'settings', '.settings-modal'),
    { name: 'quit-to-title', open: async page => {
      await page.click('.menu-btn'); await page.waitForSelector('.menu-modal'); await page.click('.menu-modal [data-act=quit]');
      await page.waitForFunction(() => window.gameEye.state().screen === 'title');
    }, settle: 800 },
    { name: 'continue', open: async page => {
      await page.click('.title [data-act=continue]');
      await page.waitForFunction(() => window.gameEye?.state().screen === 'game' && window.gameEye.state().tick > 25, null, { timeout: 60000 });
    }, settle: 1500 },
  ],
};
