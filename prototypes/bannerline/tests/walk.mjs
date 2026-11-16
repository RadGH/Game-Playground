// Screens for tools/walk-screens.mjs: every Bannerline screen on a desktop and a phone.
// Line War (title -> modes -> lobby -> match, the four town panels, pause, results), the online room
// (?net=channel keeps it on this machine), the campaign and Hunters vs Farmers.
const shared = '.wn-modal, .cr-modal';
const closeShared = async page => {
  for (let i = 0; i < 4 && await page.evaluate(s => !!document.querySelector(s), shared); i++) {
    await page.locator('.wn-modal [data-close], .cr-modal [data-close]').first().click(); await page.waitForTimeout(150);
  }
};
const screenIs = (page, id) => page.waitForFunction(i => { const el = document.getElementById(i); return el && !el.hidden; }, id, { timeout: 30000 });
const toTitle = async page => { await page.evaluate(() => window.bannerline.showTitle()); };

export default {
  path: 'prototypes/bannerline/?net=channel&seed=7',
  ignoreErrors: [/PCFSoftShadowMap/, /api\/(report|inbox)/],
  ready: async page => {
    await page.waitForFunction(() => !document.getElementById('boot') && window.bannerline?.titleScreen?.visible, null, { timeout: 90000 });
    await page.evaluate(() => { try { localStorage.setItem('bannerline.onboarded.v1', '1'); } catch { /* private window */ } });
  },
  screens: [
    { name: 'title', settle: 800 },
    { name: 'whats-new', open: async page => { await page.locator('#title-extra button', { hasText: "What's new" }).click(); await page.waitForSelector('.wn-modal'); }, close: closeShared },
    { name: 'credits', open: async page => {
      await page.locator('#title-extra button', { hasText: 'Credits' }).click(); await page.waitForSelector('.cr-modal .cr-list li');
      await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', '')));
    }, close: closeShared },
    { name: 'join-code', open: async page => { await page.click('[data-act="join"]'); await screenIs(page, 'screen-netjoin'); },
      close: async page => { await page.click('#screen-netjoin [data-act="back"]'); await screenIs(page, 'screen-title'); await page.waitForTimeout(300); } },
    { name: 'modes', open: async page => { await page.click('[data-act="play"]'); await screenIs(page, 'screen-modes'); }, settle: 600 },
    { name: 'lobby', open: async page => { await page.click('.md-card.ready[data-mode="linewar"]'); await screenIs(page, 'screen-lobby'); await page.waitForTimeout(400); await page.keyboard.press('Enter'); await page.waitForSelector('.lb-slot.local'); }, settle: 500 },
    { name: 'match', open: async page => {
      await page.keyboard.press('Enter');
      await screenIs(page, 'screen-match'); await page.waitForSelector('.controlbar');
      await page.waitForFunction(() => (window.bannerline.state?.()?.tick || 0) > 40, null, { timeout: 60000 });
      await page.evaluate(() => window.bannerline.fastForward(20 * 150));   // some gold, sends and fighting on the field
    }, settle: 1500 },
    { name: 'barracks', open: async page => { await page.keyboard.press('KeyB'); await page.waitForSelector('.tp-barracks:not([hidden])'); }, close: page => page.keyboard.press('Escape') },
    { name: 'outfitter', open: async page => { await page.keyboard.press('KeyO'); await page.waitForSelector('.tp-shop'); }, close: page => page.keyboard.press('Escape') },
    { name: 'drill-yard', open: async page => { await page.keyboard.press('KeyU'); await page.waitForTimeout(300); }, close: page => page.keyboard.press('Escape') },
    { name: 'sanctum', open: async page => { await page.keyboard.press('KeyP'); await page.waitForTimeout(300); }, close: page => page.keyboard.press('Escape') },
    { name: 'paused', open: async page => {   // Esc closes an open town panel first, so press until the menu shows
      for (let i = 0; i < 4 && !(await page.isVisible('.pause-menu')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
      await page.waitForSelector('.pause-menu:not([hidden])', { timeout: 5000 });
    } },
    { name: 'pause-news', open: async page => { await page.click('.pause-menu [data-act="news"]'); await page.waitForSelector('.wn-modal'); }, close: closeShared },
    { name: 'pause-credits', open: async page => { await page.click('.pause-menu [data-act="credits"]'); await page.waitForSelector('.cr-modal .cr-list li');
      await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: closeShared },
    { name: 'results', open: async page => { await page.click('.pause-menu [data-act="surrender"]'); await screenIs(page, 'screen-results'); }, settle: 800 },
    { name: 'full-match', open: async page => {
      await page.click('#screen-results [data-act="rematch"]'); await screenIs(page, 'screen-match');
      await page.waitForFunction(() => (window.bannerline.state?.()?.tick || 0) > 5, null, { timeout: 60000 });
      await page.evaluate(() => window.bannerline.fastForward(20 * 60 * 8));   // mid-game: bigger armies, levels, items
    }, settle: 1500 },
    { name: 'result-late', open: async page => { await page.evaluate(() => window.bannerline.fastForward(20 * 60 * 33)); await screenIs(page, 'screen-results'); }, settle: 800,
      close: async page => { await page.click('#screen-results [data-act="title"]'); await screenIs(page, 'screen-title'); await page.waitForTimeout(300); } },
    { name: 'spectate', open: async page => {
      await page.evaluate(() => window.bannerline.watch({ mode: '2v2' })); await screenIs(page, 'screen-match');
      await page.waitForFunction(() => (window.bannerline.state?.()?.tick || 0) > 5, null, { timeout: 60000 });
      await page.evaluate(() => window.bannerline.fastForward(20 * 60 * 5));
    }, settle: 1500, close: async page => { await toTitle(page); await screenIs(page, 'screen-title'); await page.waitForTimeout(300); } },
    { name: 'online-room', open: async page => { await page.click('[data-act="host"]'); await screenIs(page, 'screen-modes'); await page.waitForTimeout(400); await page.click('.md-card.ready[data-mode="linewar"]'); await screenIs(page, 'screen-netroom'); }, settle: 800,
      close: async page => { await toTitle(page); await screenIs(page, 'screen-title'); await page.waitForTimeout(300); } },
    { name: 'campaign', open: async page => { await page.click('[data-act="campaign"]'); await screenIs(page, 'screen-campaign'); await page.waitForSelector('.campaign'); }, settle: 600 },
    { name: 'campaign-mission', open: async page => {
      await page.keyboard.press('Enter'); await screenIs(page, 'screen-match'); await page.waitForSelector('.cp-overlay');
    }, settle: 1500, close: async page => { await toTitle(page); await screenIs(page, 'screen-title'); await page.waitForTimeout(300); } },
    { name: 'hvf-setup', open: async page => { await page.click('[data-act="play"]'); await screenIs(page, 'screen-modes'); await page.waitForTimeout(400); await page.click('.md-card.ready[data-mode="hvf"]'); await page.waitForSelector('.hvf-setup'); }, settle: 600 },
    { name: 'hvf-match', open: async page => {
      await page.click('.hvf-setup [data-act="start"]');
      await page.waitForFunction(() => (window.hvf?.state?.()?.tick || 0) > 60, null, { timeout: 90000 });
    }, settle: 1500 },
  ],
};
