// Screens for tools/walk-screens.mjs (every screen, desktop + phone). The game puts `app` on window, so the walk
// unlocks every station service and parks the ship by the station the same way tests/game.spec.js does.
// Escape closes the top panel the way a player does (and un-pauses the game); removing panels by hand leaves it paused
const toFly = async page => {
  for (let i = 0; i < 6; i++) {
    if (await page.evaluate(() => !document.querySelector('#panels').children.length && !document.querySelector('.wn-modal, .cr-modal'))) break;
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  }
  await page.waitForFunction(() => ['fly', 'docked'].includes(window.gameEye.state().mode), null, { timeout: 8000 });
};
const viaMenu = (name, label, wait) => ({
  name,
  open: async page => { await page.click('#btn-menu'); await page.locator('#panels button', { hasText: label }).first().click(); if (wait) await page.waitForSelector(wait, { timeout: 8000 }); },
  close: toFly,
});
const holdTab = tab => ({
  name: 'hold-' + tab.toLowerCase(),
  open: async page => { await page.evaluate(() => app.openHold()); await page.waitForSelector('.panel-full .tabs button'); await page.locator('.panel-full .tabs button', { hasText: tab }).click(); },
  close: toFly,
});
const shop = (id, label) => ({
  name: 'station-' + id,
  // a station only has some services; one this station lacks is skipped
  open: async page => { const b = page.locator('#panels button', { hasText: new RegExp('^' + label + '$') }); if (await b.count()) await b.first().click(); },
});

export default {
  path: 'prototypes/voidwright/',
  ignoreErrors: [/api\/(report|inbox)/],
  ready: async page => { await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 30000 }); },
  screens: [
    { name: 'title' },
    { name: 'new-game', open: p => p.getByRole('button', { name: 'New game' }).click() },
    { name: 'fly', open: async page => {
      await page.getByRole('button', { name: 'Launch' }).click();
      await page.waitForFunction(() => window.gameEye.state().mode === 'fly');
      await page.evaluate(() => { const G = app.G; for (const k of ['market', 'outfitter', 'shipyard', 'refinery', 'repair', 'crew', 'insurance', 'drones', 'lab', 'salvage', 'bounty', 'blackmarket', 'build', 'galaxy']) G.unlocked[k] = true; G.credits = 50000; });
    } },
    { name: 'menu', open: p => p.click('#btn-menu'), close: toFly },
    viaMenu('goals', 'Goals'),
    viaMenu('settings', 'Settings'),
    viaMenu('controls', 'Controls'),
    { ...viaMenu('report-bug', 'Report a bug'), close: async page => { await page.getByRole('button', { name: 'Cancel' }).click(); await toFly(page); } },
    viaMenu('whats-new', "What's new", '.wn-modal'),
    holdTab('Parts'), holdTab('Cargo'), holdTab('Drones'), holdTab('Ships'), holdTab('Factions'), holdTab('Finds'),
    { name: 'local-map', open: p => p.keyboard.press('n'), close: toFly },
    { name: 'star-map', open: p => p.keyboard.press('m'), close: toFly },
    { name: 'build', open: async page => {
      await page.evaluate(() => { app.P.lastHit = -99; app.w.combatT = -99; });
      await page.keyboard.press('b'); await page.waitForFunction(() => window.gameEye.state().mode === 'build');
    }, close: async page => { await page.getByRole('button', { name: 'Cancel' }).click(); await page.waitForFunction(() => window.gameEye.state().mode === 'fly'); } },
    { name: 'docked', open: async page => {
      await page.evaluate(() => { const st = app.w.stations[0]; app.P.x = st.x + st.r + 150; app.P.y = st.y; app.P.vx = app.P.vy = 0; app.P.grace = 0; });
      await page.waitForTimeout(300); await page.keyboard.press('e');
      await page.waitForFunction(() => window.gameEye.state().mode === 'docked');
    } },
    shop('market', 'Market'), shop('outfitter', 'Outfitter'), shop('shipyard', 'Shipyard'), shop('refinery', 'Refinery'),
    shop('repair', 'Repairs'), shop('crew', 'Crew hall'), shop('insurance', 'Insurance'), shop('drones', 'Drone shop'),
    shop('lab', 'Research lab'), shop('salvage', 'Salvage yard'), shop('bounty', 'Bounty board'),
    { name: 'undocked', open: async page => { await page.getByRole('button', { name: 'Undock' }).click(); await page.waitForFunction(() => window.gameEye.state().mode === 'fly'); } },
  ],
};
