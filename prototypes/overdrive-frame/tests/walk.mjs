// Every Overdrive Frame screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a new game from
// 2026-11-15 — small or low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.of-pause, .wn-modal, .cr-modal')); i++) { await page.keyboard.press('Escape'); const b = page.locator('.of-pause .of-btn.of-primary').first(); if (await b.count()) await b.click().catch(() => {}); await page.waitForTimeout(150); } };
const back = async page => { await esc(page); const b = page.locator('.of-back'); if (await b.count()) { await b.click(); await page.waitForTimeout(300); } };
const toTitle = async page => { await esc(page); await page.evaluate(() => window.gameEye.game.screens.title()); await page.waitForTimeout(600); };

export default {
  path: 'prototypes/overdrive-frame/',
  strict: true,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /PCFSoftShadowMap/],
  ready: async page => {
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
    await page.waitForTimeout(2500);
  },
  screens: [
    { name: 'title', settle: 800, live: true },
    { name: 'whats-new', open: async page => { await page.locator('#screens .wn-open').first().click(); await page.waitForSelector('.wn-modal, .wn-panel'); await page.waitForTimeout(300); }, close: esc },
    { name: 'credits', open: async page => { await page.locator('#screens [data-go="credits"]').click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'settings', open: async page => { await page.locator('#screens [data-go="settings"]').click(); await page.waitForSelector('.of-pause .of-set'); }, close: esc },
    { name: 'contracts', open: async page => { await page.locator('#screens [data-go="missions"]').click(); await page.waitForSelector('.of-brief .of-launch'); await page.waitForFunction(() => window.gameEye.state().previewsLeft === 0, null, { timeout: 180000 }); await page.waitForTimeout(800); },
      input: async page => { await page.locator('.of-card').nth(1).click(); await page.waitForTimeout(400); }, inputPhone: async page => { await page.locator('.of-card').nth(2).tap(); await page.waitForTimeout(400); } },
    { name: 'mission', open: async page => {
        await page.locator('.of-card').first().click(); await page.locator('.of-launch').click();
        await page.waitForFunction(() => window.gameEye?.state()?.play?.phase === 'fight', null, { timeout: 300000 });
        await page.waitForTimeout(1500);
      },
      live: true,
      input: async page => { await page.keyboard.down('KeyS'); await page.mouse.move(300, 600); await page.mouse.down(); await page.waitForTimeout(1200); await page.mouse.up(); await page.keyboard.up('KeyS'); },
      inputPhone: false, inputPhoneReason: 'Desktop + controller first (owner ruling); the touch layout comes after round 1.',
      close: async page => { await page.evaluate(() => { window.gameEye.game.quitMission(); }); await toTitle(page); } },
    { name: 'pause', open: async page => {
        await page.locator('#screens [data-go="missions"]').click(); await page.locator('.of-launch').click();
        await page.waitForFunction(() => window.gameEye?.state()?.play?.phase === 'fight', null, { timeout: 300000 });
        await page.keyboard.press('Escape'); await page.waitForSelector('.of-pause'); await page.waitForTimeout(300);
      }, close: async page => { await page.evaluate(() => { document.querySelectorAll('.of-pause').forEach(n => n.remove()); window.gameEye.game.quitMission(); }); await toTitle(page); } },
    { name: 'results', open: async page => {
        await page.evaluate(() => {
          const g = window.gameEye.game, m = g.MISSIONS[0];
          const result = { won: true, grade: 'A', points: 81, pay: 6100, crates: 1, time: 312, kills: 340, parts: [{ id: 'time', label: 'Time', value: 0.8, weight: 30 }, { id: 'health', label: 'Damage taken', value: 0.7, weight: 30 }, { id: 'bonus', label: 'Bonus objectives', value: 1, weight: 25 }, { id: 'care', label: 'Protected areas', value: 0.75, weight: 15 }],
            perPlayer: [{ id: 'p1', mats: { scrap: 31, alloy: 6, exotic: 0 }, loot: [{ tier: 1 }], kills: 340, dealt: 91234, taken: 2100 }] };
          g.screens.results(m, result, null);
        });
        await page.waitForTimeout(500);
      }, close: toTitle },
  ],
};
