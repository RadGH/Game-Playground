// Screens for tools/walk-screens.mjs (every screen, desktop + phone). Ported from tests/browser-screens.mjs.
export default {
  path: 'prototypes/rogueloot/',
  base: 'http://localhost:8581',
  ready: async page => { await page.waitForSelector('.create .nm, .hero', { timeout: 30000 }); },
  screens: [
    { name: 'title' },
    { name: 'town', open: async page => {
      if (await page.$('.create .nm')) { await page.fill('.create .nm', 'Walker'); await page.click('[data-make]'); }
      await page.waitForSelector('.hero.on'); await page.click('#solo');
      await page.waitForFunction(() => window.gameEye?.state().me?.bodyReady, null, { timeout: 40000 });
      for (const m of await page.$$('.modal.welcome [data-close]')) await m.click();
    } },
    { name: 'sheet', open: p => p.keyboard.press('KeyI'), close: p => p.keyboard.press('KeyI') },
    { name: 'skills', open: p => p.keyboard.press('KeyK'), close: p => p.keyboard.press('KeyK') },
    { name: 'map', open: p => p.keyboard.press('KeyM'), close: async p => { await p.keyboard.press('Escape'); await p.keyboard.press('KeyM'); } },
  ],
};
