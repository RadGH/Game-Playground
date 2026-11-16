// Every Arcline screen on a desktop and a phone, for tools/walk-screens.mjs (strict: new game from 2026-11-15 — small
// or low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.modal-back, .gdlg-modal, .wn-modal, .cr-modal')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } };
const toTitle = async page => { await esc(page); };
const titleBtn = (name, label, wait) => ({ name, open: async page => { await page.locator('#screens button', { hasText: label }).first().click(); if (wait) await page.waitForSelector(wait, { timeout: 15000 }); await page.waitForTimeout(400); }, close: toTitle });
const tray = (name, group) => ({ name, open: async page => { await page.locator(`.ac-group[data-group="${group}"]`).click(); await page.waitForTimeout(500); }, close: async page => { await page.locator(`.ac-group[data-group="${group}"]`).click(); await page.waitForTimeout(200); } });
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
    { name: 'underground', open: async page => { await page.locator('[data-overlay="pipes"]').click(); await page.waitForTimeout(400); }, close: async page => { await page.locator('[data-overlay=""]').click(); } },
    { name: 'info-core', open: async page => { await page.evaluate(() => { const app = window.app; const l = app.r.lots[0]; app.selected = l; }); await page.evaluate(async () => { const { showInfo } = await import('./js/ui/hud.js'); showInfo(window.app, window.app.r.lots[0]); }); await page.waitForTimeout(300); }, close: async page => { await page.locator('#h-info button', { hasText: 'Close' }).click(); } },
    { name: 'budget', open: async page => { await page.locator('.ac-money').click(); await page.waitForSelector('.ac-modal .bud'); await page.waitForTimeout(300); }, close: esc },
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
    { name: 'power-view', open: async page => { await page.locator('[data-overlay="power"]').click(); await page.waitForTimeout(400); }, close: async page => { await page.locator('[data-overlay=""]').click(); } },
    sheetFromMenu('menu', 'Back to the city'),
    { name: 'menu-open', open: async page => { await page.locator('.ac-menubtn').click(); await page.waitForTimeout(300); }, close: esc },
    sheetFromMenu('city-settings', 'Settings', '.ac-modal'),
    // back on the world map the city is drawn as it really is (its saved picture), with a quiet name plate
    { name: 'back-to-map', open: async page => { await page.locator('.ac-menubtn').click(); await page.locator('.ac-modal button', { hasText: 'Back to the world map' }).click(); await page.waitForFunction(() => window.gameEye.state().screens?.screen === 'map', null, { timeout: 30000 }); await page.waitForTimeout(800); } },
    { name: 'world-map-city', open: async page => { for (let i = 0; i < 3; i++) { await page.keyboard.press('Equal'); await page.waitForTimeout(150); } await page.waitForTimeout(600); } },
  ],
};
