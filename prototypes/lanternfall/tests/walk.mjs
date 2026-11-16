// Screens for tools/walk-screens.mjs: every Lanternfall screen on a desktop and a phone.
// The router (window.lanternfall.router) owns every DOM screen; the game world is a WebGL2 canvas under it.
const MODALS = '.wn-modal, .lf-modal';
const anyOpen = page => page.evaluate(() => window.lanternfall.router.isOpen());
const closeModals = async page => {
  for (let i = 0; i < 4 && await page.evaluate(() => !!document.querySelector('.wn-modal')); i++) { await page.locator('.wn-modal [data-close]').first().click(); await page.waitForTimeout(150); }
};
const back = async page => { await closeModals(page); await page.evaluate(() => window.lanternfall.router.back()); await page.waitForTimeout(200); };
const clickText = async (page, text, scope = '#screens') => {
  const b = page.locator(`${scope} button:visible`, { hasText: text }).first();
  await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(300);
};
const fromTitle = (name, label, wait) => ({ name, open: async page => { await clickText(page, label, '.lf-mainmenu'); if (wait) await page.waitForSelector(wait); }, close: back });
// in the game: the ☰ button opens the pause menu (works on a phone, which has no Esc key)
const pause = async page => { if (!await anyOpen(page)) await page.click('.lf-menu-btn'); await page.waitForSelector('.lf-pause'); };
const fromPause = (name, label, wait, settle) => ({ name, settle, open: async page => { await pause(page); await clickText(page, label, '.lf-pause'); if (wait) await page.waitForSelector(wait + ':visible'); await page.waitForFunction(l => window.lanternfall.router.top() !== 'pause' || l === "What's new", label); }, close: async page => { await closeModals(page); await page.evaluate(() => window.lanternfall.router.closeAll()); } });

export default {
  path: 'prototypes/lanternfall/',
  ready: async page => { await page.waitForFunction(() => window.lanternfall?.ready && window.lanternfall.router?.top?.() === 'title', null, { timeout: 90000 }); },
  screens: [
    // first launch: the "Desktop recommended" card (phones) and the "Before you start" card
    { name: 'first-launch', settle: 500, close: async page => {
      for (const t of ['Continue anyway', 'Done']) { const b = page.locator('.lf-modal button:visible', { hasText: t }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(250); } }
    } },
    { name: 'title', settle: 600 },
    { name: 'whats-new', open: async page => { await clickText(page, "What's new", '.lf-mainmenu'); await page.waitForSelector('.wn-modal .wn-entry'); }, close: closeModals },
    fromTitle('modes', 'Modes', '.lf-frame'),
    fromTitle('settings', 'Settings', '.lf-frame'),
    fromTitle('credits', 'Credits', '.lf-credits'),
    { ...fromTitle('new-slots', 'New Game', '.lf-slots .lf-slot'), close: undefined },
    { name: 'class-select', open: async page => { await page.locator('.lf-slot').first().click(); await page.waitForSelector('.lf-classgrid'); }, settle: 900 },
    { name: 'new-game', open: async page => { await clickText(page, 'Choose'); await page.waitForSelector('input[name=lf-diff]'); } },
    { name: 'guild-hall', open: async page => {
      await clickText(page, 'Begin the descent');
      await page.waitForFunction(() => window.lanternfall.game && !window.lanternfall.game.titleScreen && !window.lanternfall.router.isOpen(), null, { timeout: 30000 });
    }, settle: 1500 },
    { name: 'pause', open: pause, close: async page => { await page.evaluate(() => window.lanternfall.router.closeAll()); } },
    fromPause('pause-whats-new', "What's new", '.wn-modal .wn-entry'),
    fromPause('pause-credits', 'Credits', '.lf-credits'),
    fromPause('status', 'Status panel', '.lf-frame'),
    fromPause('controls', 'Controls', '.lf-table'),
    fromPause('pause-settings', 'Settings', '.lf-frame'),
    fromPause('inventory', 'Satchel', '.lf-frame', 600),
    fromPause('character', 'Character', '.lf-frame'),
    fromPause('skills', 'Skills', '.lf-frame'),
    fromPause('wick-builder', 'Wick builder', '.lf-frame', 600),
    fromPause('ledger', 'Ledger', '.lf-frame'),
    fromPause('journal', 'Journal', '.lf-frame'),
    { name: 'map', open: async page => { await pause(page); await clickText(page, 'Map', '.lf-pause'); }, settle: 600, close: async page => { await page.evaluate(() => window.lanternfall.router.closeAll()); } },
    { name: 'rekindle-ask', open: async page => { await pause(page); await clickText(page, 'Rekindle', '.lf-pause'); await page.waitForSelector('.lf-modal'); }, close: async page => { await page.locator('.lf-modal button', { hasText: 'Cancel' }).click(); await page.evaluate(() => window.lanternfall.router.closeAll()); } },
    { name: 'death', open: async page => {
      await page.evaluate(() => { const g = window.lanternfall.game; g.bus.emit('player.die', { source: 'a fall' }); });
      await page.waitForFunction(() => window.lanternfall.router.top() === 'death', null, { timeout: 15000 });
    }, settle: 600 },
    { name: 'respawn', open: async page => {
      await page.locator('#screens button:visible').first().click();
      await page.waitForFunction(() => !window.lanternfall.router.isOpen() && !window.lanternfall.game.player.dead, null, { timeout: 20000 });
    }, settle: 1000 },
    { name: 'quit-ask', open: async page => { await page.evaluate(() => window.lanternfall.save()); /* as resting at the lamp-post does, so Load has a slot */ await pause(page); await clickText(page, 'quit to title', '.lf-pause'); await page.waitForSelector('.lf-modal'); } },
    { name: 'back-at-title', open: async page => {
      await page.locator('.lf-modal button', { hasText: 'Quit' }).click();
      await page.waitForFunction(() => window.lanternfall.router.top() === 'title', null, { timeout: 30000 });
    }, settle: 800 },
    fromTitle('load', 'Load', '.lf-slots .lf-slot'),
  ],
};
