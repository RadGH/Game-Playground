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
    // expansion (sim/mercs.js, sim/colony.js): the Mercenaries board + details, founding an outpost, its screen, the maps
    { name: 'mercs-board', open: async page => {
      await page.evaluate(async () => {
        const M = await import(new URL('js/sim/mercs.js', location.href).href);
        const { buildPremade } = await import(new URL('js/sim/shipgen.js', location.href).href);
        const { gridToJSON } = await import(new URL('js/sim/grid.js', location.href).href);
        const G = app.G; G.unlocked.mercs = G.unlocked.colonies = true; G.credits = 500000;
        const st = app.w.stations[0]; if (!st.services.includes('mercs')) st.services.push('mercs');
        const b = buildPremade('wasp'); G.hangar.push({ design: 'wasp', cls: b.cls, name: 'Wasp', grid: gridToJSON(b.grid), crew: 0 });
        const b2 = buildPremade('bastion'); G.hangar.push({ design: 'bastion', cls: b2.cls, name: 'Bastion', grid: gridToJSON(b2.grid), crew: 0 });
        const offer = M.mercsForHire(G, app.galaxy.systems[G.system]);
        M.hire(G, offer[0]); M.assign(G, G.mercs[0].id, G.hangar[0]);
        M.hire(G, offer[1]);
        app.P.x = st.x + st.r + 150; app.P.y = st.y; app.P.vx = app.P.vy = 0; app.P.grace = 0; app.w.combatT = -99;
      });
      await page.waitForTimeout(300); await page.keyboard.press('e');
      await page.waitForFunction(() => window.gameEye.state().mode === 'docked');
      await page.locator('#panels button', { hasText: /^Mercenaries$/ }).first().click();
      await page.locator('.mc-card button', { hasText: /ship/ }).first().click();
    } },
    { name: 'mercs-details', open: async page => { await page.locator('.mc-row button', { hasText: 'View details' }).first().click(); await page.waitForSelector('.mc-modal'); }, close: toFly },
    { name: 'wing-flying', open: async page => { await page.waitForTimeout(800); await page.evaluate(() => { app.cam.zoomMul = 0.6; }); await page.waitForTimeout(600); } },
    { name: 'outpost-found', open: async page => {
      await page.evaluate(() => {
        const G = app.G; const p = app.w.planets[0]; app.P.x = p.x; app.P.y = p.y; app.P.vx = app.P.vy = 0;
        for (const m of ['ferrite', 'carbon', 'quartz', 'titanium', 'cobalt', 'diamond', 'iridium', 'helium3', 'starglass', 'rock']) G.cargo[m] = 400;
        app.P.stats.cargo = 1e5;
      });
      await page.waitForTimeout(300); await page.keyboard.press('e'); await page.waitForSelector('.co-found');
    }, close: async page => { await page.locator('.co-found button', { hasText: 'Found outpost' }).click(); await toFly(page); } },
    { name: 'outpost', open: async page => {
      await page.evaluate(async () => {
        const C = await import(new URL('js/sim/colony.js', location.href).href);
        const G = app.G; const c = G.colonies[0];
        for (const k of ['ore', 'lab', 'factory', 'trade', 'turrets']) C.buildModule(G, c, k);
        C.buildModule(G, c, 'ore'); G.playTime += 5400; C.refreshOutpost(app, c);
        c.raid.at = G.playTime + 150; c.raid.warned = true;
        const st = app.w.stations.find(s => s.colony === c.id);
        app.P.x = st.x + st.r + 150; app.P.y = st.y; app.P.vx = app.P.vy = 0; app.w.combatT = -99;
      });
      await page.waitForTimeout(300); await page.keyboard.press('e');
      await page.waitForSelector('.co-store');
    }, close: toFly },
    { name: 'local-map-outpost', open: p => p.keyboard.press('n'), close: toFly },
    { name: 'star-map-outpost', open: p => p.keyboard.press('m'), close: toFly },
  ],
};
