// Every Railbloom screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-12-22).
//   node tools/walk-screens.mjs railbloom --strict      (or WALK=1 tools/prepublish-check.sh railbloom)
const mode = (page, m, ms = 120000) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: ms });
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg, .rgs-signin')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };
const tapOr = async (page, ctx, sel) => { const l = page.locator(sel).first(); if (ctx?.phone) await l.tap(); else await l.click(); };
const act = (page, a) => page.evaluate(k => window.gameEye.app.act(k), a);
const drag = async (page, from, to) => {
  const cdp = await page.context().newCDPSession(page), pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(...from) });
  for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(from[0] + (to[0] - from[0]) * k / 8, from[1] + (to[1] - from[1]) * k / 8) }); await page.waitForTimeout(30); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
};

export default {
  path: 'prototypes/railbloom/',
  strict: true,
  budgetSec: 600,
  ignoreErrors: [/api\/(report|inbox|cloud|auth)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/, /toNonIndexed/],
  ready: async page => { await page.evaluate(() => localStorage.clear()); await page.reload(); await mode(page, 'title'); await page.waitForTimeout(1200); },
  screens: [
    { name: 'title', live: true, input: async (page, ctx) => { await tapOr(page, ctx, '[data-t=settings]'); await page.waitForTimeout(400); }, close: esc },
    { name: 'whats-new', open: async page => { await esc(page); await page.locator('[data-t=news]').click(); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async page => { await esc(page); await page.locator('[data-t=credits]').click(); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(600); await page.evaluate(() => document.querySelectorAll('.cr-modal li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'settings', open: async page => { await esc(page); await page.locator('[data-t=settings]').click(); await page.waitForSelector('.rb-seg'); }, input: ['click:[data-s=daynight][data-v=day]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'new-region', open: async (page, ctx) => { await esc(page); await tapOr(page, ctx, '[data-t=new]'); await page.waitForSelector('.rb-kinds'); await page.waitForTimeout(800); },
      input: ['click:[data-kind=coast]', 'wait:600'],
      close: async (page, ctx) => { await page.locator('[data-kind=valley]').click(); await tapOr(page, ctx, '[data-start]'); await mode(page, 'play'); await page.waitForTimeout(2000); } },
    { name: 'play', live: true, input: ['KeyW:900', 'wait:300'],
      inputPhone: async page => { await page.evaluate(() => window.gameEye.app.tools.set(null)); const b = page.viewportSize(); await drag(page, [b.width / 2, b.height * 0.4], [b.width / 2, b.height * 0.55]); } },
    { name: 'land', open: async page => { await page.evaluate(() => window.gameEye.app.hud.setGroup('land')); await page.waitForTimeout(500); }, live: true, input: ['KeyD:600', 'wait:300'], inputPhone: false, phoneReason: 'land tool: the tile card is the next screen' },
    { name: 'parcel', open: async page => { await page.evaluate(() => { const a = window.gameEye.app; a.openParcel(a.mirror.world.parcels.find(p => p.trait === 'plain' || p.trait === 'farm').id); }); await page.waitForSelector('[data-buy]'); },
      area: '.uk-win', close: async page => { await page.locator('[data-buy]').click(); await page.waitForTimeout(500); await esc(page); } },
    { name: 'services', open: async page => { await page.evaluate(() => window.gameEye.app.hud.setGroup('services')); await page.waitForTimeout(400); }, live: true, input: ['KeyA:600'], inputPhone: false, phoneReason: 'tool rows are tapped in later screens' },
    { name: 'roads', open: async page => { await page.evaluate(() => window.gameEye.app.hud.setGroup('roads')); await page.waitForTimeout(400); }, live: true, input: ['KeyS:600'], inputPhone: false, phoneReason: 'drawing is checked by the rail screen' },
    { name: 'rail', open: async page => { await page.evaluate(() => window.gameEye.app.hud.setGroup('rail')); await page.waitForTimeout(400); }, live: true, input: ['KeyW:600'], inputPhone: false, phoneReason: 'track drag covered by the browser probe' },
    { name: 'zones', open: async page => { await page.evaluate(() => window.gameEye.app.hud.setGroup('zones')); await page.waitForTimeout(400); }, live: true, input: ['KeyD:600'], inputPhone: false, phoneReason: 'as rail' },
    // Take the wheel: the mission board, the city car (heading-up: W drives up the screen), the rescue helicopter
    { name: 'drive-board', open: async page => { await page.evaluate(() => window.gameEye.app.hud.setGroup(null)); await act(page, 'drive'); await page.waitForSelector('.uk-win'); await page.waitForTimeout(400); }, close: esc },
    { name: 'drive-car', open: async page => { await page.evaluate(() => window.gameEye.app.drive.start({ free: 'car' })); await page.waitForTimeout(1500); }, live: true, input: ['KeyW:900', 'wait:300'],
      inputPhone: async page => { const b = page.viewportSize(); await drag(page, [b.width * 0.22, b.height * 0.82], [b.width * 0.22, b.height * 0.7]); },
      close: async page => { await page.evaluate(() => window.gameEye.app.drive.exit()); await page.waitForTimeout(500); } },
    { name: 'drive-heli', open: async page => { await page.evaluate(() => window.gameEye.app.drive.start({ free: 'heli' })); await page.waitForTimeout(1500); }, live: true, input: ['KeyW:900', 'wait:300'],
      inputPhone: async page => { const b = page.viewportSize(); await drag(page, [b.width * 0.22, b.height * 0.82], [b.width * 0.3, b.height * 0.72]); },
      close: async page => { await page.evaluate(() => window.gameEye.app.drive.exit()); await page.waitForTimeout(500); } },
    { name: 'menu', open: async page => { await page.evaluate(() => window.gameEye.app.hud.setGroup(null)); await act(page, 'menu'); await page.waitForSelector('.rb-menu-list'); }, close: esc },
    { name: 'town', open: async page => { await act(page, 'town'); await page.waitForSelector('.uk-win'); }, close: esc },
    { name: 'budget', open: async page => { await act(page, 'budget'); await page.waitForSelector('.uk-win .rb-kv'); }, close: esc },
    { name: 'views', open: async page => { await act(page, 'views'); await page.waitForSelector('.rb-views'); }, input: ['click:[data-view=lv]', 'wait:400'], area: '.uk-win', close: async page => { await page.locator('[data-view=none]').click(); await esc(page); } },
    { name: 'views-power', open: async page => { await act(page, 'views'); await page.waitForSelector('.rb-views'); await page.locator('[data-view=power]').click(); await page.waitForTimeout(400); }, close: async page => { await page.locator('[data-view=none]').click(); await esc(page); } },
    // R7: the "Towns linked" card (two towns founded by command, then the card the sim's 'linked' event opens)
    { name: 'linked', open: async page => { await esc(page); await page.evaluate(async () => {
        const a = window.gameEye.app, M = a.mirror, { placeCheck } = await import(new URL('js/sim/build.js', location.href).href);
        for (const p of M.world.parcels.filter(p => p.trait === 'plain' || p.trait === 'farm')) {
          if (M.towns.length >= 2) break;
          if (M.parcels[p.id].owner && M.parcels[p.id].town >= 0) continue;
          if (!M.parcels[p.id].owner && !(await a.host.command({ type: 'buy', parcel: p.id })).ok) continue;
          await new Promise(r => setTimeout(r, 250));
          if (M.parcels[p.id].town >= 0) continue;
          let done = false;
          for (let z = p.pz * 32 + 6; z < p.pz * 32 + 26 && !done; z += 2) for (let x = p.px * 32 + 6; x < p.px * 32 + 26 && !done; x += 2) if (placeCheck(M, a.pid, { id: 'townhall', x, z, rot: 0 }).ok) done = (await a.host.command({ type: 'place', id: 'townhall', x, z, rot: 0 })).ok;
          await new Promise(r => setTimeout(r, 250));
        }
        await new Promise(r => setTimeout(r, 600));
        if (M.towns.length < 2) throw new Error('walk: could not found two towns: ' + M.towns.length + ', land ' + M.parcels.filter(q => q.owner).length + ', money ' + M.money(a.pid));
        a.linkCard({ kind: 'linked', a: 0, b: 1, mode: 'rail', reach: [[2715, 3102], [331, 3499]], opened: [null, 'Medium density'], grant: 100000 });
      }); await page.waitForSelector('.rb-link-head'); }, close: esc },
    // R9: the card a new age opens with (as the sim's 'age' event would), and the Land view's map key
    { name: 'age-card', open: async page => { await esc(page); await page.evaluate(() => window.gameEye.app.ageCard({ kind: 'age', age: 2, by: 'research' })); await page.waitForSelector('.rb-age-head'); }, close: esc },
    { name: 'ages', open: async page => { await act(page, 'ages'); await page.waitForSelector('.uk-win .rb-road'); }, close: esc },
    { name: 'lines', open: async page => { await page.evaluate(() => window.gameEye.app.rail.lines()); await page.waitForSelector('.uk-win .rb-note, .uk-win .rb-list'); }, close: esc },
    { name: 'council', open: async page => { await act(page, 'council'); await page.waitForSelector('.rb-adv'); }, input: ['click:[data-adv=rosa]', 'wait:300'], area: '.uk-win', close: esc },
    { name: 'citywire', open: async page => { await act(page, 'feed'); await page.waitForSelector('.uk-win'); }, close: esc },
    { name: 'report', open: async page => { await act(page, 'menu'); await page.locator('[data-m=bug]').click(); await page.waitForSelector('.uk-win textarea'); }, close: esc },
    { name: 'lag', open: async page => { await act(page, 'menu'); await page.locator('[data-m=lag]').click(); await page.waitForSelector('.uk-win canvas'); }, close: esc },
  ],
};
