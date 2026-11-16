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
// the ship screens deck (round 4): its own top-bar button, a tile per screen
const viaDeck = (name, id, wait) => ({
  name,
  open: async page => { await page.click('#btn-nav'); await page.click(`.nav-tile[data-nav=${id}]`); if (wait) await page.waitForSelector(wait, { timeout: 8000 }); },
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

// expansion screens: nothing hostile around, and a long safe launch
const safe = () => { for (const b of app.w.bodies) if (b.team === 'hostile' && b.kind === 'ship') b.dead = true; app.w.shots.length = 0; app.P.grace = app.w.t + 600; app.w.combatT = -99; };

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
      await page.evaluate(() => { const G = app.G; for (const k of ['market', 'outfitter', 'shipyard', 'refinery', 'repair', 'crew', 'insurance', 'drones', 'lab', 'salvage', 'bounty', 'missions', 'blackmarket', 'build', 'galaxy', 'workshop', 'mercs', 'colonies']) G.unlocked[k] = true; for (const m of ['rock', 'ferrite', 'carbon', 'quartz']) G.cargo[m] = 40; G.credits = 50000; });
    } },
    { name: 'menu', open: p => p.click('#btn-menu'), close: toFly },
    { name: 'nav-deck', open: p => p.click('#btn-nav'), close: toFly },
    // the deck from inside a ship screen: the hold's "Screens" button, Cargo lit
    { name: 'nav-deck-in-hold', open: async page => { await page.click('#btn-nav'); await page.click('.nav-tile[data-nav=cargo]'); await page.waitForSelector('.panel-full .nav-head-btn'); await page.click('.panel-full .nav-head-btn'); await page.waitForSelector('.nav-tile.on'); }, close: toFly },
    viaDeck('goals', 'goals'),
    viaMenu('settings', 'Settings'),
    viaMenu('controls', 'Controls'),
    { ...viaMenu('report-bug', 'Report a bug'), close: async page => { await page.getByRole('button', { name: 'Cancel' }).click(); await toFly(page); } },
    viaMenu('whats-new', "What's new", '.wn-modal'),
    holdTab('Parts'), holdTab('Cargo'), holdTab('Drones'), holdTab('Ships'), holdTab('Factions'), holdTab('Finds'),
    // report #53: the drone picker with drones flying, one stored, and a swap waiting
    { name: 'hold-drone-picker', open: async page => {
      await page.evaluate(async () => {
        const S = await import(new URL('js/sim/state.js', location.href).href);
        const G = app.G; app.P.stats.droneCap = 2;
        for (const [k, r] of [['dart', 'common'], ['miner', 'rare'], ['excavator', 'epic']]) G.droneItems.push(S.makeDroneItem(k, r));
        G.ship.drones = G.droneItems.slice(0, 2).map(d => d.uid);
        app.openHold('drones');
      });
      await page.waitForSelector('.drone-picker'); await page.locator('.drone-picker button', { hasText: 'Swap in' }).first().click();
    }, close: toFly },
    // report #62: the rarity reel mid-spin (crafting, drone building and sealed caches all use it)
    { name: 'rarity-reel', open: async page => {
      await page.evaluate(async () => {
        const R = await import(new URL('js/ui/reel.js', location.href).href);
        const C = await import(new URL('js/sim/craft.js', location.href).href);
        const M = await import(new URL('js/core/math.js', location.href).href);
        R.spinReel({ odds: C.craftOdds(3, 2), result: 'epic', label: 'Overcharged Pulse Laser', names: ['Pulse Laser', 'Gatling', 'Reactor', 'Thruster', 'Shield bubble'], r: M.rng(4), heading: 'Crafting Pulse Laser' });
      });
      await page.waitForSelector('.reel-shade'); await page.waitForTimeout(900);
    }, close: async page => {
      // a real tap in the shade's corner: clicking the locator aims at the middle, where the reel is still spinning, and
      // Playwright waited for it to hold still (30 s time-outs in the 2026-11-16 publishes). Any tap on the shade closes it.
      await page.mouse.click(6, 6); await page.waitForSelector('.reel-shade', { state: 'detached' }); } },
    viaDeck('upgrades', 'upgrades'),
    { name: 'local-map', open: p => p.keyboard.press('n'), close: toFly },
    { name: 'star-map', open: p => p.keyboard.press('m'), close: toFly },
    { name: 'build', open: async page => {
      await page.evaluate(() => { app.P.lastHit = -99; app.w.combatT = -99; });
      await page.keyboard.press('b'); await page.waitForFunction(() => window.gameEye.state().mode === 'build');
    } },
    { name: 'build-weapons', open: p => p.evaluate(() => app.buildUI.tab('weapon')) },
    { name: 'build-drones', open: p => p.evaluate(() => app.buildUI.tab('drone')), close: async page => { await page.getByRole('button', { name: 'Cancel' }).click(); await page.waitForFunction(() => window.gameEye.state().mode === 'fly'); } },
    { name: 'docked', open: async page => {
      await page.evaluate(() => { const st = app.w.stations[0]; app.P.x = st.x + st.r + 150; app.P.y = st.y; app.P.vx = app.P.vy = 0; app.P.grace = 0; });
      await page.waitForTimeout(300); await page.keyboard.press('e');
      await page.waitForFunction(() => window.gameEye.state().mode === 'docked');
    } },
    shop('market', 'Market'), shop('outfitter', 'Outfitter'), 
    // the Bridge shelf (report #61: better bridges raise the CPU / power part limits)
    { name: 'outfitter-bridges', open: p => p.locator('.st-sub button', { hasText: 'Bridge' }).click() },
    shop('shipyard', 'Shipyard'), shop('refinery', 'Refinery'),
    shop('repair', 'Repairs'), shop('crew', 'Crew hall'), shop('insurance', 'Insurance'), shop('drones', 'Drone shop'),
    shop('lab', 'Research lab'), shop('salvage', 'Salvage yard'),
    // buying a wreck lot shows what it gave and where it went (report #45); skipped where the station has no yard
    { name: 'salvage-bought', open: async page => { const b = page.locator('#panels button', { hasText: /^Buy and strip it/ }); if (await b.count()) await b.first().click(); } },
    shop('missions', 'Missions'), shop('workshop', 'Workshop'),
    { name: 'workshop-drones', open: p => p.locator('.st-sub button', { hasText: 'Build drones' }).click() },
    { name: 'workshop-caches', open: async p => { await p.evaluate(() => { app.G.caches.push({ tier: 1 }); }); await p.locator('.st-sub button', { hasText: 'Re-roll a bonus' }).click(); await p.locator('.st-sub button', { hasText: 'Sealed caches' }).click(); } },
    // reports #67/#68: a part's Tier 1 / 2 / 3 (1×1 / 2×2 / 4×4) switch in the workshop
    { name: 'workshop-sizes', open: async p => {
      await p.evaluate(() => { for (const m of ['titanium', 'cobalt', 'diamond', 'iridium', 'helium3']) app.G.cargo[m] = 60; });
      await p.locator('.st-sub button', { hasText: 'Craft parts' }).click(); await p.locator('.st-sub button', { hasText: 'Engines' }).click();
      await p.locator('.ws-size', { hasText: '2×2' }).first().click(); await p.waitForSelector('.ws-size.on');
    } },
    { name: 'undocked', open: async page => { await page.getByRole('button', { name: 'Undock' }).click(); await page.waitForFunction(() => window.gameEye.state().mode === 'fly'); } },
    // the on-board Fabricator (☰ deck) makes up to 2×2: the 4×4 says why on its card
    { name: 'fabricator-onboard', open: async page => {
      await page.evaluate(() => { app.P.stats.fab = 2; app.w.combatT = -99; });
      await page.click('#btn-nav'); await page.click('.nav-tile[data-nav=fab]'); await page.waitForSelector('.ws-sizes');
      await page.locator('.ws-size', { hasText: '4×4' }).first().click(); await page.waitForSelector('.ws-why');
    }, close: toFly },
    // expansion (sim/mercs.js, sim/colony.js): the Mercenaries board + details, founding an outpost, its screen, the maps
    // (each step clears hostiles first and gives a long safe-launch, so a roaming pack cannot end the walk)
    { name: 'mercs-board', open: async page => {
      await page.evaluate(safe);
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
    // Parts hold > Ships in space (owner 2026-11-13): the mercs hired above, the pilot picker open on a hangar ship
    { name: 'hold-ships-pilots', open: async page => {
      await page.evaluate(() => { app.w.combatT = -99; app.openHold('ships'); });
      await page.waitForSelector('.sh-card');
      await page.locator('.sh-cards .sh-card button', { hasText: /pilot/ }).first().click();
      await page.waitForSelector('.sh-pilot');
    }, close: toFly },
    { name: 'wing-flying', open: async page => { await page.waitForTimeout(800); await page.evaluate(() => { app.cam.zoomMul = 0.6; }); await page.waitForTimeout(600); } },
    { name: 'outpost-found', open: async page => {
      await page.evaluate(safe);
      await page.evaluate(() => {
        const G = app.G; const w = app.w;
        // a spot over a planet that is not in docking range of a station (the Dock prompt comes first)
        let best = null;
        for (const p of w.planets) for (let a = 0; a < 6.28; a += 0.5) {
          const x = p.x + Math.cos(a) * p.r * 0.6, y = p.y + Math.sin(a) * p.r * 0.6;
          const d = Math.min(...w.stations.map(s => Math.hypot(s.x - x, s.y - y) - s.r));
          if (!best || d > best.d) best = { x, y, d };
        }
        app.P.x = best.x; app.P.y = best.y; app.P.vx = app.P.vy = 0;
        for (const m of ['ferrite', 'carbon', 'quartz', 'titanium', 'cobalt', 'diamond', 'iridium', 'helium3', 'starglass', 'rock']) G.cargo[m] = 400;
        app.P.stats.cargo = 1e5;
      });
      await page.waitForTimeout(300); await page.keyboard.press('e'); await page.waitForSelector('.co-found');
    }, close: async page => { await page.locator('.co-found button', { hasText: 'Found outpost' }).click(); await toFly(page); } },
    { name: 'outpost', open: async page => {
      await page.evaluate(safe);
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
    // encounters / outposts / missions / galaxy events (sim/encounters.js, sim/missions.js, sim/events.js, ui/missions.js)
    { name: 'missions-board', open: async page => {
      // start from plain flight even if an earlier step left a panel or a pause behind
      await toFly(page).catch(() => {}); await page.evaluate(() => { if (!document.querySelector('#panels').children.length && app.mode !== 'fly') app.mode = 'fly'; });
      await page.evaluate(safe);
      await page.evaluate(() => { const st = app.w.stations[0]; app.G.unlocked.missions = true; app.P.x = st.x + st.r + 150; app.P.y = st.y; app.P.vx = app.P.vy = 0; app.w.combatT = -99; });
      await page.waitForTimeout(300); await page.keyboard.press('e');
      await page.waitForFunction(() => window.gameEye.state().mode === 'docked');
      await page.locator('#panels button', { hasText: /^Missions$/ }).first().click();
      await page.locator('.ms-card button', { hasText: 'Accept' }).first().click();
      await page.locator('.ms-card button', { hasText: 'Accept' }).first().click();
    } },
    { name: 'missions-hud', open: async page => {
      await page.getByRole('button', { name: 'Undock' }).click(); await page.waitForFunction(() => window.gameEye.state().mode === 'fly');
      await page.evaluate(safe); await page.waitForSelector('#mission-hud .ms-line');
    } },
    viaDeck('goals-jobs', 'goals'),
    { name: 'space-outpost', open: async page => {
      await page.evaluate(safe);
      await page.evaluate(async () => {
        const E = await import(new URL('js/sim/encounters.js', location.href).href);
        const P = app.P; const e = E.spawnEncounter(app.w, 'outpost', P.x + 900, P.y + 900, { timed: true, type: 'scrap' });
        const st = e.ships[0]; P.x = st.x + st.r + 120; P.y = st.y; P.vx = P.vy = 0; app.w.combatT = -99;
      });
      await page.waitForTimeout(300); await page.keyboard.press('e');
      await page.waitForFunction(() => window.gameEye.state().mode === 'docked');
      await page.locator('#panels button', { hasText: /^Missions$/ }).first().click();
    }, close: async page => { await page.getByRole('button', { name: 'Undock' }).click(); await page.waitForFunction(() => window.gameEye.state().mode === 'fly'); } },
    { name: 'merchant', open: async page => {
      await page.evaluate(safe);
      await page.evaluate(async () => {
        const E = await import(new URL('js/sim/encounters.js', location.href).href);
        const P = app.P; const st = app.w.stations[0]; const a = Math.atan2(P.y - st.y, P.x - st.x);
        const e = E.spawnEncounter(app.w, 'merchant', st.x + Math.cos(a) * 9000, st.y + Math.sin(a) * 9000, { timed: true });   // well clear of every station's dock prompt
        const s = e.ships[0]; s.route = [{ x: s.x, y: s.y }]; P.x = s.x + s.r + 90; P.y = s.y; P.vx = P.vy = 0; s.vx = s.vy = 0;
      });
      await page.waitForTimeout(200); await page.keyboard.press('e'); await page.waitForSelector('.panel-full .st-tabs');
    } },
    { name: 'merchant-sell', open: async page => { await page.locator('.panel-full .st-tabs button', { hasText: 'Sell parts' }).click(); }, close: toFly },
    { name: 'encounters-fly', open: async page => {
      await page.evaluate(safe);
      await page.evaluate(async () => {
        const E = await import(new URL('js/sim/encounters.js', location.href).href);
        const P = app.P; const x = P.x + 6000, y = P.y - 6000;
        E.spawnEncounter(app.w, 'rift', x, y, { timed: true }); E.spawnEncounter(app.w, 'ion', x + 1400, y + 300, { timed: true });
        const r = E.spawnEncounter(app.w, 'ruin', x - 1500, y + 900, { timed: true });
        P.x = x - 700; P.y = y + 500; P.vx = P.vy = 0; app.cam.zoomMul = 0.45; void r;
      });
      await page.waitForTimeout(1200);
    }, close: async page => { await page.evaluate(() => { app.cam.zoomMul = 1; }); } },
    { name: 'local-map-encounters', open: p => p.keyboard.press('n'), close: toFly },
    { name: 'star-map-events', open: async page => {
      await page.evaluate(async () => {
        const Ev = await import(new URL('js/sim/events.js', location.href).href);
        const G = app.G; G.seenSystems = app.galaxy.systems.map(s => s.id);
        for (let t = G.playTime; t < G.playTime + 40000; t += 300) if (Ev.activeEvents(app.galaxy, t).length >= 2) { G.playTime = t; break; }
      });
      await page.keyboard.press('m');
    }, close: toFly },
  ],
};
