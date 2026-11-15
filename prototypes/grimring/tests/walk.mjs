// Screens for tools/walk-screens.mjs: every Grimring screen on a desktop and a phone.
const toTitle = async page => {
  for (let i = 0; i < 4 && await page.evaluate(() => !!document.querySelector('.modal-back, .gdlg-modal, .wn-modal, .cr-modal')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
};
const fromTitle = (name, label, wait) => ({ name, open: async page => { await page.locator('#title-extra button', { hasText: label }).click(); if (wait) await page.waitForSelector(wait); await page.waitForTimeout(250); }, close: toTitle });
const startFight = async page => {
  await page.locator('#pick-go').click();
  await page.waitForFunction(() => window.gameEye.state().phase === 'fight', null, { timeout: 60000 });
};
const viaMenu = (name, label, wait) => ({
  name,
  open: async page => { await page.click('#btn-menu'); await page.locator('.gr-modal button', { hasText: label }).first().click(); if (wait) await page.waitForSelector(wait, { timeout: 8000 }); await page.waitForTimeout(250); },
  close: async page => { for (let i = 0; i < 4 && await page.evaluate(() => !!document.querySelector('.modal-back, .gdlg-modal, .wn-modal, .cr-modal')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } },
});

export default {
  path: 'prototypes/grimring/',
  ignoreErrors: [/api\/(report|inbox)/, /PCFSoftShadowMap/],
  ready: async page => { await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && window.gameEye.state().cast.length === 2, null, { timeout: 60000 }); },
  screens: [
    { name: 'title', settle: 600 },
    fromTitle('controls', 'Controls', '.gr-modal'),
    fromTitle('settings', 'Settings', '.gr-modal'),
    fromTitle('report-bug', 'Report a bug', '.gr-modal textarea'),
    fromTitle('whats-new', "What's new", '.wn-modal'),
    { ...fromTitle('credits', 'Credits', '.cr-modal .cr-list li'), open: async page => { await page.locator('#title-extra button', { hasText: 'Credits' }).click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); } },
    { name: 'pick-gauntlet', open: async page => { await page.getByRole('button', { name: /Gauntlet/ }).click(); await page.waitForFunction(() => window.gameEye.state().cast.length === 1, null, { timeout: 60000 }); }, settle: 700 },
    { name: 'pick-ogre', open: async page => { await page.locator('.card[data-model="ogre"]').click(); await page.waitForFunction(() => window.gameEye.state().cast[0] === 'ogre', null, { timeout: 60000 }); }, settle: 600 },
    { name: 'gauntlet-fight', open: startFight, settle: 1200 },
    viaMenu('fight-menu', 'Back to the fight'),
    { name: 'paused', open: page => page.click('#btn-menu'), close: async page => { await page.keyboard.press('Escape'); } },
    viaMenu('fight-controls', 'Controls', '.gr-modal .keys'),
    { name: 'boons', open: async page => {
      await page.evaluate(() => { for (const f of app.F.fighters) if (f.team === 1) f.hp = 1; });
      await page.keyboard.down('Space'); await page.evaluate(() => { const F = app.F; const me = F.fighters[0]; const foe = F.fighters[1]; me.x = foe.x; me.z = foe.z + 1.2; me.face = Math.PI; });
      await page.waitForFunction(() => window.gameEye.state().mode === 'boons' || window.gameEye.state().fight?.over, null, { timeout: 30000 }).catch(() => {});
      await page.keyboard.up('Space');
      await page.evaluate(() => { if (app.F && !app.F.over) { for (const f of app.F.fighters) if (f.team === 1) { f.hp = 0; f.state = 'dead'; } } });
      await page.waitForFunction(() => window.gameEye.state().mode === 'boons', null, { timeout: 30000 });
    }, settle: 500 },
    { name: 'round-2', open: async page => { await page.locator('.boon').first().click(); await page.waitForFunction(() => window.gameEye.state().phase === 'fight', null, { timeout: 60000 }); }, settle: 800 },
    { name: 'result-gauntlet', open: async page => {
      await page.evaluate(() => { const me = app.F.fighters[0]; me.hp = 0; me.state = 'dead'; });
      await page.waitForFunction(() => window.gameEye.state().mode === 'result', null, { timeout: 30000 });
    }, settle: 400 },
    { name: 'pick-duel', open: async page => { await page.locator('#result-card button', { hasText: 'Title' }).click(); await page.getByRole('button', { name: /Duel/ }).click(); await page.locator('.slot').nth(2).click(); await page.locator('.card[data-model="cultist"]').click(); await page.waitForFunction(() => window.gameEye.state().cast.length === 3, null, { timeout: 60000 }); }, settle: 700 },
    { name: 'duel-fight', open: startFight, settle: 1500 },
    { name: 'result-duel', open: async page => {
      await page.evaluate(() => { for (const f of app.F.fighters) if (f.team === 1) { f.hp = 0; f.state = 'dead'; } });
      await page.waitForFunction(() => window.gameEye.state().mode === 'result', null, { timeout: 30000 });
    }, settle: 400 },
    { name: 'watch-fight', open: async page => { await page.locator('#result-card button', { hasText: 'Title' }).click(); await page.getByRole('button', { name: /Watch a fight/ }).click(); await page.waitForFunction(() => window.gameEye.state().cast.length >= 2, null, { timeout: 60000 }); await startFight(page); }, settle: 2500 },
  ],
};
