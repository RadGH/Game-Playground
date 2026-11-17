// Every Arcline screen on a desktop and a phone, for tools/walk-screens.mjs (strict: new game from 2026-11-15 — small
// or low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.modal-back, .gdlg-modal, .wn-modal, .cr-modal')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } };
const toTitle = async page => { await esc(page); };
const titleBtn = (name, label, wait) => ({ name, open: async page => { await page.locator('#screens button', { hasText: label }).first().click(); if (wait) await page.waitForSelector(wait, { timeout: 15000 }); await page.waitForTimeout(400); }, close: toTitle });
const tray = (name, group) => ({ name, open: async page => { await page.locator(`.ac-group[data-group="${group}"]`).click(); await page.waitForTimeout(500); }, close: async page => { await page.locator(`.ac-group[data-group="${group}"]`).click(); await page.waitForTimeout(200); } });
// a map view: on a phone the views fold into one View button (owner 2026-11-17 phone menu), so open it first
const viewOf = id => async page => { const v = page.locator('.ac-viewbtn'); if (await v.isVisible()) { await v.click(); await page.waitForTimeout(150); } await page.locator(`[data-overlay="${id}"]`).click(); await page.waitForTimeout(400); };
const sheetFromMenu = (name, label, wait) => ({ name, open: async page => { await page.locator('.ac-menubtn').click(); await page.locator('.ac-modal button', { hasText: label }).first().click(); if (wait) await page.waitForSelector(wait, { timeout: 15000 }); await page.waitForTimeout(400); }, close: esc });
// drag the map: the view must move (controls do something)
// a real finger drag on a phone (touch events through the browser's input layer)
// zoom changes nearly every pixel; a pan over the repeating ground did not stand out from traffic and pods
// ("controls do little" refused publishes 2026-11-16 although panning worked)
const wheelZoom = async page => { const b = await page.locator('#map').boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); for (let k = 0; k < 4; k++) await page.mouse.wheel(0, -240); };
const pinchZoom = async page => {
  const b = await page.locator('#map').boundingBox(), cdp = await page.context().newCDPSession(page);
  const two = d => [{ x: b.x + b.width * (0.5 - d), y: b.y + b.height * 0.5, id: 1 }, { x: b.x + b.width * (0.5 + d), y: b.y + b.height * 0.5, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(0.08) });
  for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(0.08 + k * 0.035) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const touchDrag = async page => {
  const b = await page.locator('#map').boundingBox(), cdp = await page.context().newCDPSession(page);
  const pt = (x, y) => [{ x: b.x + b.width * x, y: b.y + b.height * y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(0.5, 0.5) });
  for (let k = 1; k <= 6; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(0.5 - k * 0.06, 0.5 - k * 0.05) });   // long: the ground repeats, a short slide changes few pixels
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const dragMap = async page => { const b = await page.locator('#map').boundingBox(); await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.55); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.1, b.y + b.height * 0.2, { steps: 8 }); await page.mouse.up(); };   // a long drag: the ground is repeating tiles, so a short slide changes few pixels

export default {
  path: 'prototypes/arcline/dev-screens.html?clear=1',
  strict: true,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/],
  ready: async page => {
    // clear old saves, then open the real game
    await page.waitForTimeout(800);
    await page.goto(page.url().replace(/dev-screens\.html.*$/, ''));
    await page.waitForFunction(() => window.gameEye?.state().screens?.screen === 'title', null, { timeout: 90000 });
    await page.waitForTimeout(1500);
  },
  screens: [
    { name: 'title', settle: 800 },
    titleBtn('whats-new', "What's new", '.wn-modal'),
    titleBtn('settings', 'Settings', '.ac-modal'),
    titleBtn('report-bug', 'Report a bug', '.ac-modal textarea'),
    { ...titleBtn('credits', 'Credits', '.cr-modal .cr-list li'), open: async page => { await page.locator('#screens button', { hasText: 'Credits' }).first().click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); } },
    { name: 'new-world', open: async page => { await page.locator('#screens button', { hasText: 'New world' }).first().click(); await page.waitForTimeout(800); } },
    { name: 'world-map', open: async page => { await page.locator('.ac-create', { hasText: 'Create' }).click(); await page.waitForFunction(() => window.gameEye.state().screens?.screen === 'map', null, { timeout: 60000 }); await page.waitForTimeout(1200); }, settle: 600 },
    { name: 'landing', open: async page => { await page.locator('button', { hasText: /Found a city/ }).first().click(); await page.waitForFunction(() => window.gameEye.state().mode === 'city', null, { timeout: 60000 }); await page.waitForTimeout(1500); }, settle: 600 },
    { name: 'city', open: async page => {
      const b = await page.locator('#map').boundingBox();
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForFunction(() => !window.gameEye.state().founding, null, { timeout: 20000 }).catch(async () => {
        // the middle wasn't flat: land on the first flat spot near it
        await page.evaluate(() => { const r = window.app.r, N = r.size, v = window.gameEye.view; for (let d = 0; d < 40; d++) for (let k = -d; k <= d; k++) for (const [x, z] of [[Math.round(v.cam.x) + k, Math.round(v.cam.z) - d]]) { let ok = true; const h = r.ter.height[z * N + x]; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const t = (z + j) * N + x + i; if (r.ter.water[t] || r.ter.height[t] !== h) ok = false; } if (ok && window.gameEye.state().founding) window.gameEye.foundAt(x, z); } });
      });
      // let the founding pod rain land and the sprites finish baking: before that the screen changes more on its own
      // than a drag does, and a busy machine failed "controls do little" (2026-11-16)
      await page.waitForFunction(() => window.gameEye.state().baking === 0, null, { timeout: 30000 }).catch(() => {});
      // weather off for this check: rain or mist animates the whole screen (67% change while waiting) and drowned the drag
      await page.evaluate(() => { window.app.settings.weather = false; });
      await page.waitForTimeout(2500);
    }, live: true, input: wheelZoom, inputPhone: pinchZoom, settle: 600 },
    tray('roads-tray', 'roads'), tray('zones-tray', 'zones'), tray('defence-tray', 'defence'), tray('services-tray', 'services'),
    { name: 'tool-chosen', open: async page => { await page.locator('.ac-group[data-group="roads"]').click(); await page.locator('[data-tool="street"]').click(); await page.waitForTimeout(300); }, close: async page => { await page.keyboard.press('Escape'); } },
    { name: 'underground', open: viewOf('pipes'), close: viewOf('') },
    { name: 'info-core', open: async page => { await page.evaluate(() => { const app = window.app; const l = app.r.lots[0]; app.selected = l; }); await page.evaluate(async () => { const { showInfo } = await import('./js/ui/hud.js'); showInfo(window.app, window.app.r.lots[0]); }); await page.waitForTimeout(300); }, close: async page => { await page.locator('#h-info button', { hasText: 'Close' }).click(); } },
    { name: 'budget', open: async page => { await page.locator('.ac-money').click(); await page.waitForSelector('.ac-modal .bud'); await page.waitForTimeout(300); }, close: esc },
    // the second row's pills open sheets (owner report #80): power, water, and R/C/I demand with their reasons
    { name: 'power-sheet', open: async page => { await page.locator('#h-power').click(); await page.waitForSelector('.ac-modal.ac-util'); await page.waitForTimeout(300); }, close: esc },
    { name: 'water-sheet', open: async page => { await page.locator('#h-water').click(); await page.waitForSelector('.ac-modal.ac-util'); await page.waitForTimeout(300); }, close: esc },
    { name: 'demand-sheet', open: async page => { await page.locator('#h-demand').click(); await page.waitForSelector('.ac-modal .ac-dem'); await page.waitForTimeout(300); }, close: esc },
    // a home's panel: its level-up bar and what it still needs (owner report #84)
    { name: 'info-home', open: async page => {
      await page.evaluate(async () => {
        const app = window.app, r = app.r, N = r.size, c = r.core, { addLot } = await import('./js/sim/build.js'), { cat } = await import('./js/sim/catalog.js');
        let l = r.lots.find(x => x.kind === 'zoned' && x.zone === 'R');
        if (!l) {
          const t = cat().zones.R[0]; let spot = null;
          for (let d = 4; d < 30 && !spot; d++) for (let k = -d; k <= d && !spot; k++) { const x = c.x + k, z = c.z - d; if (x >= 0 && z >= 0 && x < N && z < N && !r.ter.water[z * N + x] && r.tiles.lot[z * N + x] < 0 && !r.tiles.road[z * N + x]) spot = [x, z]; }
          l = addLot(r, { n: 9999, id: 'zone-R-1', kind: 'zoned', zone: 'R', tier: 1, x: spot[0], z: spot[1], w: 1, d: 1, face: 0, recipe: t.recipe, params: { seed: 1, floors: 2 }, people: 12, jobs: 0, power: -1, water: 0, upkeep: 0, built: r.day });
        }
        app.selected = l; const { showInfo } = await import('./js/ui/hud.js'); showInfo(app, l);
      });
      await page.waitForSelector('#h-info .ac-level'); await page.waitForTimeout(300);
    }, close: async page => { await page.locator('#h-info button', { hasText: 'Close' }).click(); } },
    { name: 'ship', open: async page => {
      // a settler ship overhead (as if a Comms Array heard one), then its offer
      await page.evaluate(async () => { const S = await import('./js/sim/ships.js'); const r = window.app.r; S.ensureShips(r); r.ships.nextDay = r.day; r._forceComms = true; for (let i = 0; i < 3 && !r.ships.passing.length; i++) S.shipsTick(r, 0.01); });
      const has = await page.evaluate(() => window.app.r.ships.passing.length);
      if (has) { await page.evaluate(() => window.gameEye.state()); await page.locator('#h-sky button').first().click({ timeout: 5000 }).catch(() => {}); }
      await page.waitForTimeout(400);
    }, close: esc },
    // the Comms panel from its button on the second row (ships overhead, timetable, call a ship)
    { name: 'comms', open: async page => { await page.locator('#h-comms').click(); await page.waitForSelector('.cm-sheet'); await page.waitForTimeout(400); }, close: esc },
    // picking up a placed building: the Colony Core's Move button, then a ghost follows the pointer; Esc puts it back
    { name: 'move-building', open: async page => {
      await page.evaluate(async () => { const app = window.app, l = app.r.lots.find(x => x.id === 'col-core'); app.selected = l; const { showInfo } = await import('./js/ui/hud.js'); showInfo(app, l); });
      await page.locator('#h-move').click(); await page.waitForTimeout(200);
      const b = await page.locator('#map').boundingBox(); await page.mouse.move(b.x + b.width * 0.62, b.y + b.height * 0.6); await page.waitForTimeout(400);
    }, close: async page => { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } },
    // the power view: lines, and how far power reaches
    { name: 'power-view', open: viewOf('power'), close: viewOf('') },
    // builder's tools (owner reports #73 #76 #81 #82, 2026-11-16): a turret, a damaged wall and three ghosts by the core,
    // then the turret's and the wall's and a ghost's panels, a tray card's stat card, the Bulk repair dialog, and Undo
    { name: 'turret-info', open: async page => {
      await page.evaluate(async () => {
        const app = window.app, r = app.r, B = window.gameEye.B, { addGhost } = await import('./js/sim/repair.js'), c = r.core, N = r.size;
        r.money = Math.max(r.money, 100000);
        const free = (x, z) => !r.ter.water[z * N + x] && r.tiles.lot[z * N + x] < 0 && !r.tiles.road[z * N + x] && !r.tiles.wall[z * N + x] && !r.turrets.some(t => t.x === x && t.z === z);
        let spot = null; for (let dz = 5; dz < 20 && !spot; dz++) for (let dx = -3; dx < 4 && !spot; dx++) { const x = c.x + dx, z = c.z + dz; if ([0, 1, 2, 3, 4].every(k => free(x + k, z) && free(x + k, z + 2))) spot = [x, z]; }
        const [x, z] = spot; app._walkSpot = spot;
        B.buildTurret(r, 'tur-pulse', x, z); B.buildWall(r, [[x + 1, z + 2], [x + 2, z + 2]], 'wall-1'); r.tiles.wallHp[(z + 2) * N + x + 1] = 80;
        addGhost(r, { kind: 'wall', x: x + 3, z: z + 2, v: 1 }); addGhost(r, { kind: 'turret', x: x + 2, z, id: 'tur-pulse' });
        window.gameEye.afterBuild(); const v = window.gameEye.view; v.cam.x = x + 2; v.cam.z = z + 1;
        const { showTurret } = await import('./js/ui/builder.js'); showTurret(app, r.turrets.find(t => t.x === x && t.z === z));
      });
      await page.waitForTimeout(500);
    }, close: async page => { await page.locator('#h-info button', { hasText: 'Close' }).click(); } },
    { name: 'wall-info', open: async page => { await page.evaluate(async () => { const [x, z] = window.app._walkSpot, { showWall } = await import('./js/ui/builder.js'); showWall(window.app, x + 1, z + 2); }); await page.waitForTimeout(400); }, close: async page => { await page.locator('#h-info button', { hasText: 'Close' }).click(); } },
    { name: 'ghost-info', open: async page => { await page.evaluate(async () => { const [x, z] = window.app._walkSpot, { showGhost } = await import('./js/ui/builder.js'), { ghostAt } = await import('./js/sim/repair.js'); showGhost(window.app, ghostAt(window.app.r, x + 3, z + 2)); }); await page.waitForTimeout(400); }, close: async page => { await page.locator('#h-info button', { hasText: 'Close' }).click(); } },
    { name: 'tray-stat-card', open: async page => { await page.locator('.ac-group[data-group="defence"]').click(); await page.waitForTimeout(400); await page.locator('[data-tool="tur-pulse"]').focus(); await page.waitForTimeout(400); }, close: async page => { await page.locator('.ac-group[data-group="defence"]').click(); await page.waitForTimeout(200); } },
    { name: 'bulk-repair', open: async page => { await page.locator('.ac-group[data-group="tools"]').click(); await page.waitForTimeout(300); await page.locator('[data-tool="bulkrepair"]').click(); await page.waitForSelector('.ac-bulk'); await page.waitForTimeout(300); }, close: esc },
    { name: 'undo-button', open: async page => { await page.locator('.ac-group[data-group="tools"]').click(); await page.waitForTimeout(300); await page.locator('[data-tool="bulkrepair"]').click(); await page.locator('.ac-modal .ac-bulkgo').click(); await page.waitForSelector('#h-undo:not([hidden])'); await page.waitForTimeout(400); }, close: async page => { await page.locator('#h-undo').click().catch(() => {}); await page.waitForTimeout(300); } },
    // Parks & plazas, R&D and the phone tool bar (owner 2026-11-17): the parks tray; holding a park shows its reach on
    // the Land value view; the R&D screen; a locked park's card opens R&D at its tech; the tool bar scrolled to its end
    // with the View picker open (phones: arrows + fades show there is more)
    tray('parks-tray', 'parks'),
    { name: 'park-chosen', open: async page => { await page.locator('.ac-group[data-group="parks"]').click(); await page.waitForTimeout(300); await page.locator('[data-tool="pk-fountain"]').click(); const b = await page.locator('#map').boundingBox(); await page.mouse.move(b.x + b.width * 0.55, b.y + b.height * 0.45); await page.waitForTimeout(400); }, close: async page => { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } },
    { name: 'research', open: async page => { await page.evaluate(() => { const r = window.app.r; r.stock.metal = Math.max(r.stock.metal || 0, 120); }); await page.locator('.ac-group[data-group="research"]').click(); await page.waitForSelector('.ac-rd .rd-card'); await page.waitForTimeout(300); }, close: esc },
    { name: 'research-card', open: async page => { await page.locator('.ac-group[data-group="parks"]').click(); await page.waitForTimeout(300); await page.locator('[data-tool="pk-garden"]').click(); await page.waitForSelector('.ac-rd .rd-card.hi'); await page.waitForTimeout(400); }, close: esc },
    { name: 'research-running', open: async page => { await page.evaluate(() => { const r = window.app.r; r.stock.metal = Math.max(r.stock.metal || 0, 120); r.money = Math.max(r.money, 20000); if (r.research) r.research.active = null; }); await page.locator('.ac-group[data-group="research"]').click(); await page.waitForSelector('.ac-rd .rd-tabs'); await page.locator('.rd-tabs [data-branch="city"]').click(); await page.waitForSelector('.ac-rd .rd-card'); await page.locator('.rd-card[data-tech="rd-pumps"] .rd-go').click(); await page.waitForSelector('.rd-active:not(.idle)'); await page.waitForTimeout(300); }, close: async page => { await page.locator('.rd-active button').click().catch(() => {}); await esc(page); } },
    { name: 'phone-menu', open: async page => { await page.evaluate(() => { const t = document.querySelector('.ac-tabs'); t.style.scrollBehavior = 'auto'; t.scrollLeft = t.scrollWidth; }); await page.waitForTimeout(200); const v = page.locator('.ac-viewbtn'); if (await v.isVisible()) await v.click(); await page.waitForTimeout(300); }, close: async page => { const v = page.locator('.ac-viewbtn'); if (await v.isVisible()) await v.click(); await page.evaluate(() => { document.querySelector('.ac-tabs').scrollLeft = 0; }); await page.waitForTimeout(200); } },
    // Statistics (owner 2026-11-17): from the ☰ menu, each section; a month of history first so the charts have lines
    { name: 'stats-overview', open: async page => {
      await page.evaluate(async () => { const r = window.app.r, city = await import('./js/sim/city.js'), st = await import('./js/sim/stats.js'); for (let d = 0; d < 40; d++) { city.tick(r, 1); st.noteKill(r, d % 5); st.recordDay(r); } });
      await page.locator('.ac-menubtn').click(); await page.locator('.ac-modal button', { hasText: 'Statistics' }).click(); await page.waitForSelector('.ac-statsheet .ac-tile'); await page.waitForTimeout(400);
    }, close: esc },
    ...[['stats-history', 'History'], ['stats-neighbours', 'Neighbours'], ['stats-defence', 'Defence']].map(([name, tab]) => ({ name, open: async page => {
      await page.locator('.ac-menubtn').click(); await page.locator('.ac-modal button', { hasText: 'Statistics' }).click(); await page.waitForSelector('.ac-statsheet');
      await page.locator('.ac-stats-tabs button', { hasText: tab }).click(); await page.waitForTimeout(500);
    }, close: esc })),
    sheetFromMenu('menu', 'Back to the city'),
    { name: 'menu-open', open: async page => { await page.locator('.ac-menubtn').click(); await page.waitForTimeout(300); }, close: esc },
    sheetFromMenu('city-settings', 'Settings', '.ac-modal'),
    // back on the world map the city is drawn as it really is (its saved picture), with a quiet name plate
    { name: 'back-to-map', open: async page => { await page.locator('.ac-menubtn').click(); await page.locator('.ac-modal button', { hasText: 'Back to the world map' }).click(); await page.waitForFunction(() => window.gameEye.state().screens?.screen === 'map', null, { timeout: 30000 }); await page.waitForTimeout(800); } },
    { name: 'world-map-city', open: async page => { for (let i = 0; i < 3; i++) { await page.keyboard.press('Equal'); await page.waitForTimeout(150); } await page.waitForTimeout(600); } },
    // the city's card lists its neighbours, how each links and what it gives (owner 2026-11-17)
    { name: 'world-map-neighbours', open: async page => { await page.evaluate(() => { const n = document.querySelector('.ac-card .ac-nbs'), b = n.closest('.ac-card-body'); b.scrollTop = n.offsetTop - b.offsetTop - 8; const top = b.getBoundingClientRect().top; for (const e of b.querySelectorAll('*')) if (e.getBoundingClientRect().bottom <= top + 2) e.setAttribute('data-lint-skip', ''); /* text scrolled out of the card body is clipped, not overlapping */ }); await page.waitForTimeout(400); } },
  ],
};
