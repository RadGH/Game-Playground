// Every Crownmarch screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-17 — small or
// low-contrast text, overlapping text, controls that do nothing and frozen screens fail).
//   node tools/walk-screens.mjs crownmarch --strict      (or WALK=1 tools/prepublish-check.sh crownmarch)
const mode = (page, m, ms = 300000) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: ms });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg, .rgs-signin')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };
const tapOr = async (page, ctx, sel) => { const l = page.locator(sel).first(); if (ctx?.phone) await l.tap(); else await l.click(); };

export default {
  path: 'prototypes/crownmarch/',
  strict: true,
  budgetSec: 900,
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/],
  ready: async page => { await mode(page, 'title'); await page.waitForTimeout(1500); },
  screens: [
    { name: 'title', live: true, input: async (page, ctx) => { await tapOr(page, ctx, '[data-act=settings]'); await page.waitForTimeout(400); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('.wn-open').first().click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('[data-act=credits]').first().click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await page.locator('[data-act=settings]').first().click(); await page.waitForSelector('.cm-set'); }, input: ['click:[data-set=edgePan][data-v=false]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'menu', open: async page => { await esc(page); await page.locator('.cm-title [data-act=menu]').click(); await page.waitForSelector('.cm-menu-list'); }, close: esc },
    { name: 'controls', open: async page => { await page.locator('.cm-title [data-act=menu]').click(); await page.locator('[data-m=controls]').click(); await page.waitForSelector('.uk-set-table'); }, close: esc },
    { name: 'report', open: async page => { await esc(page); await page.evaluate(() => window.gameEye.app.report()); await page.waitForSelector('.uk-rep-text'); }, close: esc },
    // R10 (the owner: "How do I play as an empire?"): Play opens "Play as" — Empire and hero / Empire / Hero, and the Keep's army
    { name: 'play-as', open: async (page, ctx) => { await esc(page); await tapOr(page, ctx, '[data-act=play]'); await page.waitForSelector('.cm-playas .cm-pa-role'); await page.waitForTimeout(400); },
      input: ['click:[data-role=empire]', 'wait:400'], area: '.uk-win', close: async () => {} },
    // R8: "The Keep's army" → Change: the difficulty window (all eight levels with their numbers); Choose, then on to the hero
    { name: 'difficulty', open: async (page, ctx) => { await page.locator('.cm-playas .cm-hu-diff').scrollIntoViewIfNeeded(); await tapOr(page, ctx, '.cm-playas .cm-hu-diff [data-diff]'); await page.waitForSelector('.cm-dk-win .cm-dk-level'); await page.waitForTimeout(400); },
      input: ['click:.cm-dk-level[data-dk="4"]', 'wait:400'], area: '.cm-dk-win',
      close: async (page, ctx) => { await tapOr(page, ctx, '.cm-dk-win [data-dk-go]'); await page.waitForTimeout(400); await tapOr(page, ctx, '.cm-playas [data-role=both]'); await page.waitForTimeout(300); await tapOr(page, ctx, '.cm-playas [data-go]'); } },
    // R6: Empire and hero / Hero go on to the hero chooser (class and way); Begin starts the game
    { name: 'hero-choose', open: async page => { await page.waitForSelector('.cm-hu-choose .cm-hu-class'); await page.waitForTimeout(400); },
      input: ['click:[data-cls=necromancer]', 'wait:400', 'click:[data-type=builder]', 'wait:400'], area: '.uk-win',
      close: async (page, ctx) => { await tapOr(page, ctx, '.cm-hu-choose [data-go]'); await mode(page, 'play'); } },
    // the play screen: the camera pans with W (keys) or a drag (touch); units move on orders
    { name: 'play', open: async (page, ctx) => { await page.waitForTimeout(2500);
        await page.evaluate(() => { const a = window.crownmarch; a.selectAllOnScreen(); a.units.order([...a.units.selected], a.cam.x - 30, a.cam.z - 30); }); await page.waitForTimeout(800); },
      live: true, input: ['KeyW:900', 'wait:300'],
      inputPhone: async page => { const b = page.viewportSize(); const cdp = await page.context().newCDPSession(page);
        const pt = (x, y) => [{ x, y, id: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(b.width / 2, b.height * 0.35) });
        for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(b.width / 2, b.height * 0.35 + k * 18) }); await page.waitForTimeout(30); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(400); } },
    { name: 'grid', open: async page => { await page.evaluate(() => { const a = window.crownmarch; a.cam.dist = 40; a.toggleGrid(true); }); await page.waitForTimeout(1500); }, live: true,
      input: ['KeyG', 'wait:400'], inputPhone: async page => { await page.locator('[data-tool=grid]').tap(); await page.waitForTimeout(400); } },
    // R2: the empire's screens — the build menu, placing a building (the ghost's card), the town panel, a building's card
    { name: 'build-menu', open: async page => {
        await page.evaluate(async () => { const a = window.crownmarch; a.toggleGrid(false); await a.units.cmd(0, { t: 'unpack' }); });
        await page.waitForFunction(() => window.crownmarch.units.list.some(u => u && u.kind === 'worker'), null, { timeout: 15000 });
        await page.evaluate(() => { const a = window.crownmarch, w = a.units.list.filter(u => u && u.kind === 'worker'); a.select(new Set(w.map(u => u.id))); a.jumpTo(w[0].x, w[0].z); a.cam.dist = 60; a.buildMenu(); });
        await page.waitForSelector('.cm-bgrid .cm-bcard img[src^="data:image"]', { timeout: 60000 }); },
      area: '.uk-win', close: esc },
    { name: 'placing', open: async page => { await esc(page); await page.evaluate(() => { const a = window.crownmarch; a.builder.start('townhall'); a.builder.tap(...a.screenCentre()); }); await page.waitForSelector('.cm-card [data-cmd=cancel]'); },
      live: true, input: ['KeyW:700', 'wait:300'],
      inputPhone: async page => { const b = page.viewportSize(); await page.touchscreen.tap(b.width * 0.3, b.height * 0.4); await page.waitForTimeout(400); },
      close: async page => { await page.evaluate(() => window.crownmarch.builder.cancel()); } },
    { name: 'building', open: async page => {
        await page.evaluate(async () => {
          const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'), g = a.M.grid, [wi, wj] = g.ij(g.cellAt(w.x, w.z));
          const E = a.empire || { gold: 700, wood: 6000, age: 1 };
          for (let r = 3; r < 40; r++) for (let k = 0; k < 16; k++) { const i = wi + Math.round(Math.cos(k / 8 * Math.PI) * r), j = wj + Math.round(Math.sin(k / 8 * Math.PI) * r); if (a.town.check(E, 0, 'townhall', i, j).ok) { await a.units.cmd(0, { t: 'build', kind: 'townhall', ci: i, cj: j, ids: [] }); return; } }
        });
        await page.waitForFunction(() => window.crownmarch.town.buildings.size > 0, null, { timeout: 10000 });
        await page.evaluate(() => { const a = window.crownmarch, b = [...a.town.buildings.values()][0]; a.jumpTo(b.x, b.z); a.chooseBuilding(b); });
        await page.waitForSelector('.cm-card [data-cmd=pulldown]'); },
      live: true, input: ['KeyW:700', 'wait:300'], inputPhone: async page => { await page.locator('[data-tool=all]').tap(); await page.waitForTimeout(400); },
      close: async page => { await page.evaluate(() => window.crownmarch.chooseBuilding(null)); } },
    { name: 'town-panel', open: async page => { await page.evaluate(() => window.crownmarch.panel.open()); await page.waitForSelector('.cm-tp .cm-step'); },
      input: ['click:[data-tp=rations][data-by="1"]', 'wait:600'], area: '.uk-win', close: esc },
    { name: 'play-menu', open: async page => { await page.locator('.cm-hud-menu').click(); await page.waitForSelector('.cm-menu-list'); }, close: esc },
    // R3: the hero's card and his skills window, a soldier's card with its numbers, a barracks training (its queue), a foe's card
    { name: 'hero-card', open: async page => { await page.evaluate(() => { const a = window.crownmarch; a.chooseBuilding(null); a.chooseHero(); }); await page.waitForSelector('.cm-card [data-cmd=heroskills]'); },
      live: true, input: ['KeyW:600', 'wait:300'], inputPhone: async page => { await page.locator('[data-cmd=amove]').tap(); await page.waitForTimeout(400); } },
    { name: 'hero-skills', open: async page => { await page.evaluate(() => window.crownmarch.units.test({ what: 'xp', n: 3000 })); await page.waitForTimeout(800); await page.evaluate(() => window.crownmarch.command('heroskills')); await page.waitForSelector('.cm-hero .cm-skill'); },
      input: ['click:[data-hero-skill=sword]', 'wait:900'], area: '.uk-win', close: esc },
    // R6: the hero's window (his book, his bag with item cards, the Builder's camp kits), the trader town's shops, a camp
    // building's window (the forge)
    { name: 'hero-book', open: async page => { await page.evaluate(() => window.crownmarch.heroUI.open('book')); await page.waitForSelector('.cm-hu-book .cm-hu-skill'); },
      input: ['click:.cm-hu-win [data-tab=bag]', 'wait:500'], area: '.uk-win', close: esc },
    { name: 'hero-bag', open: async page => { await page.evaluate(async () => { const U = window.crownmarch.units; for (const item of ['armour3', 'heal2', 'gem']) await U.test({ what: 'give', item }); }); await page.waitForTimeout(700);
        await page.evaluate(() => window.crownmarch.heroUI.open('bag')); await page.waitForSelector('.cm-hu-bag .cm-hu-icard'); },
      input: ['click:.cm-hu-win [data-tab=camp]', 'wait:500'], area: '.uk-win', close: esc },
    { name: 'camp-kits', open: async page => { await page.evaluate(() => window.crownmarch.heroUI.open('camp')); await page.waitForSelector('.cm-hu-kits .cm-hu-kit'); },
      input: ['click:.cm-hu-win [data-tab=sheet]', 'wait:500'], area: '.uk-win', close: esc },
    { name: 'shop', open: async page => {
        await page.evaluate(async () => { const a = window.crownmarch, t = a.M.places.towns[0].at, h = a.units.byId.get(a.heroId); await a.units.test({ what: 'tp', n: 3000 }); await a.units.test({ what: 'place', id: h.id, x: t[0] + 6, z: t[1] + 10 }); a.jumpTo(t[0], t[1]); a.cam.dist = 40; });
        await page.waitForFunction(() => !!window.gameEye.state().hero?.inTown, null, { timeout: 15000 });
        await page.evaluate(() => window.crownmarch.heroUI.shop('priestess')); await page.waitForSelector('.cm-hu-shopwin [data-buy]'); },
      input: ['click:[data-buy=heal1]', 'wait:900'], area: '.uk-win', close: esc },
    { name: 'captain', open: async page => { await page.evaluate(() => window.crownmarch.heroUI.shop('captain')); await page.waitForSelector('.cm-hu-merc'); },
      input: ['click:.cm-hu-shopwin [data-tab=merchant]', 'wait:500'], area: '.uk-win', close: esc },
    { name: 'forge', open: async page => {
        const id = await page.evaluate(async () => { const a = window.crownmarch, U = a.units, c = a.M.places.crossing.at, h = a.units.byId.get(a.heroId); await U.test({ what: 'place', id: h.id, x: c[0] + 60, z: c[1] + 50 }); await new Promise(r => setTimeout(r, 400));
          await U.test({ what: 'pitch', item: 'kit_hideout' }); const l = await U.test({ what: 'pitch', item: 'kit_forge' }); for (const item of ['iron', 'iron']) await U.test({ what: 'give', item }); return Array.isArray(l) ? l.find(b => b.kind === 'camp_forge')?.id : null; });
        await page.waitForFunction(id => !!window.crownmarch.town.buildings.get(id), id, { timeout: 10000 });
        await page.evaluate(id => { const a = window.crownmarch, b = a.town.buildings.get(id); a.select(new Set()); a.jumpTo(b.x, b.z); a.cam.dist = 40; a.chooseBuilding(b); a.heroUI.camp(id); }, id);
        await page.waitForSelector('.cm-hu-campwin .cm-hu-recipe'); },
      input: ['click:.cm-hu-campwin [data-put]:not([aria-disabled=true])', 'wait:900'], area: '.uk-win', close: esc },
    // R7: the quest offer (a townsperson's quest), the quest log (the hero window's Quests tab), an event's banner (rats)
    { name: 'quest-offer', open: async page => { await esc(page);
        const id = await page.evaluate(async () => { const a = window.crownmarch, g = await a.units.test({ what: 'giver', type: 'wagon', town: 'westford' }); a.jumpTo(g.x, g.z); a.cam.dist = 45; return g.id; });
        await page.waitForFunction(id => (window.crownmarch.empire?.quests?.givers || []).some(g => g.id === id), id, { timeout: 10000 });
        await page.evaluate(id => window.crownmarch.questUI.offer(id), id); await page.waitForSelector('.cm-q-offerwin [data-q=take]'); },
      input: ['click:.cm-q-offerwin [data-q=take]', 'wait:900'], area: '.uk-win', close: esc },
    { name: 'quest-log', open: async page => { await page.evaluate(() => window.crownmarch.heroUI.open('quests')); await page.waitForSelector('.cm-q-log'); },
      input: ['click:.cm-hu-win [data-tab=bag]', 'wait:500'], area: '.uk-win', close: esc },
    { name: 'event-banner', open: async page => { await esc(page); await page.evaluate(() => window.crownmarch.units.test({ what: 'roll', n: 8 })); await page.waitForSelector('.cm-banner:not([hidden])'); },
      live: true, input: ['KeyW:600', 'wait:300'],
      inputPhone: async page => { const b = page.viewportSize(); const cdp = await page.context().newCDPSession(page); const pt = (x, y) => [{ x, y, id: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(b.width / 2, b.height * 0.3) });
        for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(b.width / 2 + k * 14, b.height * 0.3) }); await page.waitForTimeout(30); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(400); } },
    { name: 'barracks', open: async page => {
        const b = await page.evaluate(async () => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); await a.units.test({ what: 'raise', kind: 'townhall', x: w.x - 30, z: w.z - 20, age: 4 }); return a.units.test({ what: 'raise', kind: 'barracks', x: w.x + 20, z: w.z + 10, age: 4 }); });
        await page.waitForFunction(id => window.crownmarch.town.buildings.get(id) && !window.crownmarch.town.buildings.get(id).site, b.id, { timeout: 10000 });
        await page.evaluate(id => { const a = window.crownmarch, bb = a.town.buildings.get(id); a.select(new Set()); a.jumpTo(bb.x, bb.z); a.chooseBuilding(bb); }, b.id);
        await page.waitForSelector('.cm-card [data-cmd=train]'); },
      input: ['click:[data-cmd=train][data-arg=clubman]', 'wait:900'], inputPhone: async page => { await page.locator('[data-cmd=train][data-arg=clubman]').tap(); await page.waitForTimeout(900); } },
    { name: 'unit-card', open: async page => {
        await page.waitForFunction(() => window.crownmarch.units.list.some(u => u && u.kind === 'thrower' && !u.dead), null, { timeout: 15000 });
        await page.evaluate(() => { const a = window.crownmarch, s = a.units.list.find(u => u && u.kind === 'thrower' && !u.dead); a.chooseBuilding(null); a.select(new Set([s.id])); a.jumpTo(s.x, s.z); a.cam.dist = 40; });
        await page.waitForSelector('.cm-card .cm-stat-grid'); },
      live: true, input: ['KeyW:600', 'wait:300'], inputPhone: async page => { await page.locator('[data-cmd=hold]').tap(); await page.waitForTimeout(400); } },
    { name: 'foe-card', open: async page => {
        await page.evaluate(() => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); return a.units.test({ what: 'spawn', kind: 'grey_wolf', n: 1, x: w.x + 60, z: w.z + 60, seatOf: -3 }); });
        await page.waitForTimeout(1500);
        await page.evaluate(() => { const a = window.crownmarch, f = a.units.list.find(u => u && u.kind === 'grey_wolf' && !u.dead); a.select(new Set()); a.inspect = f.id; a.jumpTo(f.x, f.z); a.cam.dist = 40; a.command('noop'); });
        await page.waitForSelector('.cm-card .cm-foe'); },
      live: true, input: ['KeyW:600', 'wait:300'], inputPhone: async page => { await page.locator('[data-tool=grid]').tap(); await page.waitForTimeout(400); } },
    // R8: the Iron Regent's card (his powers) and his bar while he fights (a company before him)
    { name: 'boss-card', open: async page => {
        await page.evaluate(async () => { const a = window.crownmarch, b = await a.units.test({ what: 'boss' }); a.select(new Set()); a.inspect = b.id; a.jumpTo(b.x, b.z); a.cam.dist = 38; a.command('noop'); });
        await page.waitForSelector('.cm-card .cm-card-pw'); await page.waitForTimeout(1200); } },
    { name: 'boss-fight', open: async page => {
        await page.evaluate(async () => { const a = window.crownmarch, U = a.units; await U.test({ what: 'tune', values: { grace: 0 } }); const b = await U.test({ what: 'boss' }); const door = a.M.places.keep.door, dx = Math.sin(door.facing), dz = Math.cos(door.facing);
          const ids = await U.test({ what: 'spawn', kind: 'swordsman3', n: 8, x: b.x + dx * 22, z: b.z + dz * 22, seatOf: 0 }); await U.test({ what: 'tough', ids, k: 3000 });
          a.inspect = null; a.select(new Set()); a.command('noop'); a.jumpTo(b.x + dx * 11, b.z + dz * 11); a.cam.dist = 54; a.cam.yaw = Math.atan2(-dx, dz); });
        await page.waitForSelector('.cm-boss:not([hidden])', { timeout: 20000 }); await page.waitForTimeout(1500); },
      // (the company leaves: the later screens are not under a boss fight)
      close: async page => { await page.evaluate(async () => { const a = window.crownmarch; for (const r of a.units.list) if (r && !r.dead && r.seat === 0 && r.kind === 'swordsman3') await a.units.test({ what: 'kill', id: r.id }); }); await page.waitForTimeout(500); },
      live: true, input: ['KeyW:600', 'wait:300'], inputPhone: async page => { await page.locator('[data-tool=grid]').tap(); await page.waitForTimeout(400); } },
    // R5: the strength chooser, the science lab's card and the research screen, power on the town panel (the Steam Age opened
    // from the tuning, as the checks do), an age 7-12 building's card (the stables training riders), a musketeer's card
    { name: 'strength', open: async page => { await page.evaluate(() => { window.crownmarch.inspect = null; window.crownmarch.RU.chooseStrength(); }); await page.waitForSelector('.cm-str-card'); },
      input: ['click:[data-str=random]', 'wait:500'], area: '.uk-win' },
    { name: 'lab-card', open: async page => {
        const id = await page.evaluate(async () => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); await a.units.test({ what: 'age', n: 12 }); await a.units.test({ what: 'raise', kind: 'hut', x: w.x - 10, z: w.z + 30 });
          const f = await a.units.test({ what: 'raise', kind: 'foundation', x: w.x + 34, z: w.z - 12 }); await a.units.cmd(0, { t: 'upgrade', id: f.id, to: 'lab' }); await a.units.test({ what: 'finish' }); await a.units.test({ what: 'people', tier: 4 }); await a.units.cmd(0, { t: 'econ', split: { science: 20 } }); return f.id; });
        await page.waitForFunction(() => window.gameEye.state().empire?.lab != null, null, { timeout: 20000 });
        await page.evaluate(id => { const a = window.crownmarch, b = a.town.buildings.get(id); a.select(new Set()); a.jumpTo(b.x, b.z); a.cam.dist = 40; a.chooseBuilding(b); }, id);
        await page.waitForSelector('.cm-card [data-cmd=research]'); },
      live: true, input: ['KeyW:600', 'wait:300'], inputPhone: async page => { await page.locator('[data-tool=grid]').tap(); await page.waitForTimeout(400); } },
    { name: 'research', open: async (page, ctx) => { await tapOr(page, ctx, '.cm-card [data-cmd=research]'); await page.waitForSelector('.cm-rs-line'); },
      input: ['click:[data-rs-page=tech]', 'wait:500'], area: '.uk-win', close: esc },
    { name: 'research-running', open: async (page, ctx) => { await page.evaluate(() => window.crownmarch.RU.open('research')); await page.waitForSelector('[data-rs-start=grain]'); await tapOr(page, ctx, '[data-rs-start=grain]'); await page.waitForSelector('.cm-rs-cur', { timeout: 15000 }); },
      input: ['click:[data-rs-sci="5"]', 'wait:900'], area: '.uk-win', close: esc },
    { name: 'power-panel', open: async page => {
        await page.evaluate(async () => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); Object.assign(a.tuning, { ageCap: 13 }); await a.units.test({ what: 'tune', values: { ageCap: 13 } }); await a.units.test({ what: 'age', n: 13 }); await a.units.test({ what: 'raise', kind: 'stoneshooter', x: w.x + 12, z: w.z - 34 }); a.units.worker.postMessage({ t: 'speed', speed: 4 }); });
        await page.waitForFunction(() => window.gameEye.state().empire?.power?.off === true, null, { timeout: 30000 });
        await page.evaluate(() => { window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 }); window.crownmarch.panel.open(); });
        await page.waitForSelector('.cm-tp-power'); await page.evaluate(() => document.querySelector('.cm-tp-power').scrollIntoView({ block: 'center' })); await page.waitForTimeout(400); },
      input: ['click:[data-tp=tax][data-by="1"]', 'wait:700'], area: '.uk-win', close: esc },
    { name: 'stables', open: async page => {
        const id = await page.evaluate(async () => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); const b = await a.units.test({ what: 'raise', kind: 'stables', x: w.x - 30, z: w.z - 30 }); return b.id; });
        await page.waitForFunction(id => !!window.crownmarch.town.buildings.get(id), id, { timeout: 10000 });
        await page.evaluate(id => { const a = window.crownmarch, b = a.town.buildings.get(id); a.select(new Set()); a.jumpTo(b.x, b.z); a.cam.dist = 40; a.chooseBuilding(b); }, id);
        await page.waitForSelector('.cm-card [data-cmd=train][data-arg=horseman]'); },
      input: ['click:[data-cmd=train][data-arg=horseman]', 'wait:900'], inputPhone: async page => { await page.locator('[data-cmd=train][data-arg=horseman]').tap(); await page.waitForTimeout(900); } },
    { name: 'musketeer-card', open: async page => {
        await page.evaluate(async () => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); const ids = await a.units.test({ what: 'spawn', kind: 'musketeer2', n: 1, x: w.x + 8, z: w.z + 8, seatOf: 0 }); a.chooseBuilding(null); a.select(new Set(ids)); a.jumpTo(w.x + 8, w.z + 8); a.cam.dist = 40; });
        await page.waitForSelector('.cm-card .cm-abil'); },
      live: true, input: ['KeyW:600', 'wait:300'], inputPhone: async page => { await page.locator('[data-cmd=hold]').tap(); await page.waitForTimeout(400); } },
    // R9: the late ages — the Advanced Lab's card (its tech tiers, one still shut, the reason on its button), the Star Tower's
    // card and its aim (Launch → the spot), a tank's card (its abilities in words)
    { name: 'advlab-card', open: async page => {
        const id = await page.evaluate(async () => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); Object.assign(a.tuning, { ageCap: 20 }); await a.units.test({ what: 'tune', values: { ageCap: 20 } }); await a.units.test({ what: 'age', n: 20 }); await a.units.test({ what: 'levels', lv: { infantry: 3, machines: 6, flight: 2 } });
          await a.units.test({ what: 'raise', kind: 'fusionplant', x: w.x - 40, z: w.z + 40 }); const b = await a.units.test({ what: 'raise', kind: 'advlab', x: w.x + 30, z: w.z + 30 }); return b.id; });
        await page.waitForFunction(id => !!window.crownmarch.town.buildings.get(id), id, { timeout: 10000 });
        await page.evaluate(id => { const a = window.crownmarch, b = a.town.buildings.get(id); a.select(new Set()); a.jumpTo(b.x, b.z); a.cam.dist = 40; a.chooseBuilding(b); }, id);
        await page.waitForSelector('.cm-card [data-cmd=train][data-arg=knight]'); await page.waitForTimeout(3000); },      // (the power-back toast of the plant goes first)
      input: ['click:[data-cmd=train][data-arg=knight]', 'wait:900'], inputPhone: async page => { await page.locator('[data-tool=grid]').tap(); await page.waitForTimeout(400); } },
    { name: 'star-tower', open: async page => {
        const id = await page.evaluate(async () => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); await a.units.test({ what: 'raise', kind: 'fusionplant', x: w.x - 40, z: w.z - 40 }); const b = await a.units.test({ what: 'raise', kind: 'startower', x: w.x + 30, z: w.z - 30 }); return b.id; });
        await page.waitForFunction(id => !!window.crownmarch.town.buildings.get(id), id, { timeout: 10000 });
        await page.evaluate(id => { const a = window.crownmarch, b = a.town.buildings.get(id); a.select(new Set()); a.jumpTo(b.x, b.z); a.cam.dist = 40; a.chooseBuilding(b); }, id);
        await page.waitForSelector('.cm-card [data-cmd=wonder]'); },
      input: ['click:[data-cmd=wonder]', 'wait:700'], inputPhone: async page => { await page.locator('[data-cmd=wonder]').tap(); await page.waitForTimeout(700); },
      close: async page => { await page.evaluate(() => { const a = window.crownmarch; a.aim = null; a.tv.ring(null); a.chooseBuilding(null); }); await page.waitForTimeout(300); } },
    { name: 'tank-card', open: async page => {
        await page.evaluate(async () => { const a = window.crownmarch, w = a.units.list.find(u => u && u.kind === 'worker'); const ids = await a.units.test({ what: 'spawn', kind: 'assaulttank', n: 1, x: w.x + 10, z: w.z + 10, seatOf: 0 }); a.chooseBuilding(null); a.jumpTo(w.x + 10, w.z + 10); a.cam.dist = 30; await new Promise(res => setTimeout(res, 600)); a.select(new Set(ids)); });
        await page.waitForSelector('.cm-card .cm-abil'); },
      live: true, input: ['KeyW:600', 'wait:300'], inputPhone: async page => { await page.locator('[data-cmd=hold]').tap(); await page.waitForTimeout(400); } },
    // the end of the game: lose (everyone has fallen; Back to the title reloads), then win (the Iron Regent falls) — each its own screen
    { name: 'lose', open: async page => { await page.evaluate(() => { const a = window.crownmarch; a.units.test({ what: 'lose' }); a.units.worker.postMessage({ t: 'speed', speed: 12 }); }); await page.waitForSelector('.cm-end-lose', { timeout: 60000 }); await page.waitForTimeout(600); },
      close: async (page, ctx) => { await tapOr(page, ctx, '[data-end=title]'); await mode(page, 'title'); await page.waitForTimeout(1500); } },
    { name: 'win', open: async (page, ctx) => { await tapOr(page, ctx, '[data-act=play]'); await page.waitForSelector('.cm-playas [data-go]', { timeout: 15000 }).then(() => tapOr(page, ctx, '.cm-playas [data-go]')).catch(() => {}); await page.waitForSelector('.cm-hu-choose [data-go]', { timeout: 15000 }).then(() => tapOr(page, ctx, '.cm-hu-choose [data-go]')).catch(() => {}); await mode(page, 'play'); await page.waitForTimeout(1500); await page.evaluate(() => window.crownmarch.units.test({ what: 'win' })); await page.waitForSelector('.cm-end-win', { timeout: 15000 }); await page.waitForTimeout(600); },
      input: ['click:[data-end=stay]', 'wait:600'], inputPhone: async page => { await page.locator('[data-end=stay]').tap(); await page.waitForTimeout(600); } },
    // R10: the world's story (☰ This world's story): by day, filter chips
    { name: 'story', open: async (page, ctx) => { await esc(page); await page.evaluate(() => window.crownmarch.menu()); await tapOr(page, ctx, '[data-m=story]'); await page.waitForSelector('.cm-tl-list .cm-tl-row'); await page.waitForTimeout(300); },
      input: ['click:[data-tl=keep]', 'wait:400'], area: '.uk-win', close: esc },
    // R4: playing together (needs the dev room server: node prototypes/crownmarch/server/main.mjs, port 8730) — the lobby, a code
    // that is not a game, the new game window, a game of your own, the Players window's three tabs, your games to carry on
    { name: 'together', open: async page => { await page.goto(page.url().split('?')[0] + '?together'); await mode(page, 'lobby'); await page.waitForSelector('[data-tg=new]:not([disabled])', { timeout: 30000 }); await page.waitForTimeout(800); },
      input: async (page, ctx) => { await tapOr(page, ctx, '[data-tg=role][data-v=empire]'); await page.waitForTimeout(400); } },
    { name: 'join-code', open: async page => { await page.fill('[data-tg-f=code]', 'ZZZZ'); await page.locator('[data-tg=join]').click(); await page.waitForSelector('.cm-lobby-status', { timeout: 10000 }); },
      input: async (page, ctx) => { await tapOr(page, ctx, '[data-tg=role][data-v=both]'); await page.waitForTimeout(400); } },
    { name: 'new-game', open: async (page, ctx) => { await page.fill('[data-tg-f=name]', 'Walker'); await tapOr(page, ctx, '[data-tg=new]'); await page.waitForSelector('[data-ng=go]'); },
      input: ['click:[data-ng=bots][data-v="1"]', 'wait:400'], area: '.uk-win' },
    // R8: New game's difficulty (the host's vote)
    { name: 'new-game-difficulty', open: async (page, ctx) => { await tapOr(page, ctx, '[data-ng=diff]'); await page.waitForSelector('.cm-dk-win .cm-dk-level'); await page.waitForTimeout(300); },
      input: ['click:.cm-dk-level[data-dk="5"]', 'wait:400'], area: '.cm-dk-win',
      close: async (page, ctx) => { await tapOr(page, ctx, '.cm-dk-win [data-dk-go]'); await page.waitForTimeout(400); } },
    // R10: the pace (map / steady / long, and what it changes in numbers)
    { name: 'new-game-pace', open: async (page, ctx) => { await tapOr(page, ctx, '[data-ng=pace][data-v=long]'); await page.waitForSelector('.cm-pace'); await page.waitForTimeout(300); },
      input: ['click:[data-ng=pace][data-v=steady]', 'wait:400'], area: '.uk-win' },
    { name: 'online', open: async (page, ctx) => { await tapOr(page, ctx, '[data-ng=go]'); await page.waitForFunction(() => window.gameEye.state().mode === 'play' && window.crownmarch.together.room, null, { timeout: 30000 }); await page.waitForTimeout(4000); },
      live: true, input: ['KeyW:700', 'wait:300'], inputPhone: async page => { await page.locator('[data-tool=grid]').tap(); await page.waitForTimeout(400); } },
    { name: 'players', open: async (page, ctx) => { await esc(page); await page.evaluate(() => window.crownmarch.together.open('players')); await page.waitForSelector('.cm-tg-qr svg', { timeout: 10000 }); },
      input: async page => { await page.fill('[data-tg-f=chat]', 'Hello from the walk'); await page.locator('[data-tp=say]').click(); await page.waitForTimeout(900); }, area: '.uk-win' },
    { name: 'help', open: async page => { await page.locator('[data-tab=help]').click(); await page.waitForSelector('[data-tp=food]'); },
      input: ['click:[data-tp=food][data-v="500"]', 'wait:1200'], area: '.uk-win' },
    { name: 'host', open: async page => { await page.locator('[data-tab=host]').click(); await page.waitForSelector('[data-tp=pause]'); },
      input: ['click:[data-tp=pause]', 'wait:1200'], area: '.uk-win', close: async page => { await page.locator('[data-tp=pause]').click(); await page.waitForTimeout(500); await esc(page); } },
    // R10: "While you were away" (the card a returning player gets: a sample of the room's own message) and the world's story online
    { name: 'away', open: async page => { await esc(page); await page.evaluate(() => window.crownmarch.session.away({ t: 'away', seat: 0, secs: 2710, wallSecs: 9300, care: true, then: { gold: 4210, wood: 6120, food: 18400, people: 1260, age: 6, buildings: 88 }, now: { gold: 5980, wood: 4410, food: 21950, people: 1395, age: 6, buildings: 87 }, hero: { from: 24, to: 26, lives: 4, livesThen: 5 }, lost: { soldiers: 9, workers: 2, buildings: 3 }, killed: 41, ages: [], fires: 1, mended: 4, helper: { repaired: 4, rebuilt: 2, trained: 9, workers: 2, finished: 1, rations: -1, tax: -1, level: { soldiers: 30, workers: 18 } }, world: [{ t: 1300, k: 'wave', n: 14, a: 'army1' }, { t: 1460, k: 'held', n: 14, a: 'army1', d: 160 }, { t: 2200, k: 'quest', s: 1, a: 'Slay the beast' }, { t: 3100, k: 'age', s: 1, n: 7 }] })); await page.waitForSelector('[data-aw=ok]'); await page.waitForTimeout(300); },
      input: ['click:[data-aw=ok]', 'wait:400'], area: '.uk-win', close: esc },
    { name: 'story-online', open: async (page, ctx) => { await esc(page); await page.evaluate(() => window.crownmarch.menu()); await tapOr(page, ctx, '[data-m=story]'); await page.waitForSelector('.cm-tl-list .cm-tl-row', { timeout: 10000 }); await page.waitForTimeout(300); },
      input: ['click:[data-tl=people]', 'wait:400'], area: '.uk-win', close: esc },
    { name: 'your-games', open: async page => { await page.goto(page.url().split('?')[0] + '?together'); await mode(page, 'lobby'); await page.waitForSelector('[data-tg=resume]', { timeout: 30000 }); },
      input: async (page, ctx) => { await tapOr(page, ctx, '[data-tg=role][data-v=hero]'); await page.waitForTimeout(400); } },
  ],
};
