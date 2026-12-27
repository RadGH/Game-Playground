// Mine Town in a browser, phone and desktop: the title, a new mine, digging and carrying with real keys / the touch
// stick, building, the town window's tabs, the map, the menu and the Graphics window. One browser at a time (the
// machine-wide lock in tools/browser-guard.cjs). Pictures + report.json in shots/<tag>/.
//   node prototypes/minetown/tests/look.mjs [--base http://localhost:8401] [--only phone|desktop|webkit] [--out r0] [--quick]
import { chromium, webkit, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', arg('--out', 'r0')); mkdirSync(OUT, { recursive: true });
const report = { checks: [], errors: [] }; let failed = 0;
const check = (ok, what) => { report.checks.push({ ok: !!ok, what }); if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', what); };
const eye = page => page.evaluate(() => window.gameEye.state());
const quick = process.argv.includes('--quick');
const shot2 = (page, n) => page.screenshot({ path: join(OUT, `desktop-${n}.jpg`), type: 'jpeg', quality: 84 });
for (const tag of (arg('--only') ? [arg('--only')] : ['phone', 'desktop'])) {
  const phone = tag !== 'desktop', wk = tag === 'webkit', browser = await (wk ? webkit : chromium).launch();
  try {
    const ctx = await browser.newContext(wk ? { ...devices['iPhone 13'] } : { viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
    ctx.setDefaultTimeout(150000);
    const page = await ctx.newPage(), shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.jpg`), type: 'jpeg', quality: 84 });
    page.on('pageerror', e => report.errors.push(`${tag}: ${String(e.stack || e).slice(0, 500)}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|rgs|api|fonts/i.test(m.text())) report.errors.push(`${tag}: ${m.text().slice(0, 400)}`); });
    await page.addInitScript(() => { localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); if (!localStorage.getItem('minetown.settings')) localStorage.setItem('minetown.settings', JSON.stringify({ sound: 'off', quality: 'high', told: {} })); });
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/minetown/`, { timeout: 120000, waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 180000 });
    await page.waitForTimeout(1500); await shot('title');
    check(await page.evaluate(() => !!document.querySelector('[data-act="newgame"]')), `${tag}: the title offers a new mine`);
    await page.evaluate(() => { localStorage.removeItem('minetown.game'); window.gameEye.app.act('newgame'); });
    await page.waitForFunction(() => window.gameEye.state().mode === 'play'); await page.waitForTimeout(1200); await shot('yard');
    // dig down with the real control
    const before = await eye(page);
    if (phone) { const cdp = await ctx.newCDPSession(page).catch(() => null), box = await page.locator('[data-stick]').boundingBox();
      if (cdp && box) { const cx = box.x + box.width / 2, cy = box.y + box.height / 2; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] }); for (let k = 1; k <= 5; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx, y: cy + k * 9, id: 1 }] }); await page.waitForTimeout(30); } await page.waitForTimeout(3200); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { await page.evaluate(() => window.gameEye.app.advance(3, 0, 1)); } }
    else { await page.keyboard.down('KeyS'); await page.waitForTimeout(3200); await page.keyboard.up('KeyS'); }
    await page.waitForTimeout(400);
    let s = await eye(page); check(s.dug > before.dug && s.miner.y > before.miner.y, `${tag}: ${phone ? 'the stick held down' : 'S held'} dug down (${s.dug} tiles, ${s.depth} m)`);
    await shot('dig');
    if (!quick) {
      // a real little mine, played at speed: a shaft with ladders, a side heading with props, a torch
      await page.evaluate(() => { const A = window.gameEye.app, S = A.sim, K = S.K, W = 144; A.advance(6, 0, 1); A.advance(4, 1, 0); A.advance(3, -1, 0); A.advance(4, 0, 1); A.advance(3, 1, 0);
        const st = S.S, m = st.miner; st.town.coins += 400; const x0 = 68; for (let y = 16; y < 30; y++) if (st.tile[y * W + x0] === 0) S.act('place', 'ladder', y * W + x0);
        for (let y = 17; y < 30; y++) for (let x = 60; x < 80; x++) { const c = y * W + x; if (st.tile[c] === 0 && st.tile[c - W] !== 0 && (x % 4 === 0)) S.act('place', 'prop', c); if (st.tile[c] === 0 && x % 6 === 2) S.act('place', 'torch', c); } void m; void K; });
      await page.waitForTimeout(1500); await shot('workings');
      s = await eye(page); check(s.dug > 15, `${tag}: workings dug (${s.dug} tiles), ${s.miner.bag} in the bag`);
      // build mode: the tray, a ghost, a placed ladder by a real tap / click
      await page.click('[data-act="build"]'); await page.waitForTimeout(500);
      check(await page.evaluate(() => !document.querySelector('[data-tray]').hidden && document.querySelectorAll('.mt-item').length >= 3), `${tag}: Build opens the tray with its pieces`);
      await page.click('[data-tool="ladder"]'); await page.waitForTimeout(300);
      const spot = await page.evaluate(() => { const A = window.gameEye.app, st = A.sim.S, W = 144, mc = A.sim.minerCell(); for (const c of [mc, mc - 1, mc + 1, mc - W]) if (st.tile[c] === 0 && !(st.back[c] & 1)) { const p = A.view.project((c % W) + 0.5, ((c / W) | 0) + 0.5); return { c, x: p[0], y: p[1] }; } return null; });
      if (spot) { if (phone) await page.touchscreen.tap(spot.x, spot.y); else await page.mouse.click(spot.x, spot.y); await page.waitForTimeout(400); check(await page.evaluate(c => (window.gameEye.app.sim.S.back[c] & 1) === 1, spot.c), `${tag}: a ${phone ? 'tap' : 'click'} placed a ladder`); }
      await shot('build');
      await page.click('[data-cat="haul"]'); await page.waitForTimeout(300); await shot('build-haul');
      await page.click('.mt-done'); await page.waitForTimeout(300);
      // tap a rock tile: its card
      const rock = await page.evaluate(() => { const A = window.gameEye.app, st = A.sim.S, W = 144, mc = A.sim.minerCell(); for (let d = 3; d < 7; d++) { const c = mc + d; if (st.tile[c] && st.seen[c]) { const p = A.view.project((c % W) + 0.5, ((c / W) | 0) + 0.5); return { x: p[0], y: p[1] }; } } return null; });
      if (rock) { if (phone) await page.touchscreen.tap(rock.x, rock.y); else await page.mouse.click(rock.x, rock.y); await page.waitForTimeout(400); check(await page.evaluate(() => !document.querySelector('[data-card]').hidden), `${tag}: a tap on rock opens its card`); await shot('card'); await page.evaluate(() => window.gameEye.app.act('inspectClose')); }
      // the town window, every tab, with a mine that has got somewhere
      await page.evaluate(() => { const A = window.gameEye.app, t = A.sim.S.town; for (const k of ['stone', 'clay', 'coal', 'copper', 'iron', 'brick', 'copperbar']) A.sim.K.stockAdd(k, 40); t.coins += 600; for (const k of ['carpenter', 'winchmaker', 'kiln', 'cottages', 'smelter']) A.sim.act('project', k); });
      for (const tab of ['orders', 'projects', 'works', 'outfit', 'yard']) { await page.evaluate(t => window.gameEye.app.act('town', { tab: t }), tab); await page.waitForTimeout(700); await shot(`town-${tab}`);
        const fit = await page.evaluate(() => { const rows = [...document.querySelectorAll('.uk-win .mt-row:not(.mt-built)')]; return { n: rows.length, squashed: rows.filter(r => r.getBoundingClientRect().height < 40).length, wide: document.documentElement.scrollWidth <= innerWidth + 1 }; });
        check(fit.n > 0 && fit.squashed === 0 && fit.wide, `${tag}: Town, ${tab}: ${fit.n} rows, none squashed, no sideways scroll`); }
      await page.evaluate(() => window.gameEye.app.windows.closeAll()); await page.waitForTimeout(300);
      await shot('town-grown');
      await page.evaluate(() => window.gameEye.app.act('map')); await page.waitForTimeout(600); await shot('map'); await page.evaluate(() => window.gameEye.app.windows.closeAll());
      await page.evaluate(() => window.gameEye.app.act('menu')); await page.waitForTimeout(400); await shot('menu');
      check(await page.evaluate(() => ['report', 'lag', 'help', 'settings', 'news', 'credits', 'export'].every(a => document.querySelector(`.mt-mrow[data-act="${a}"]`))), `${tag}: the menu has every row`);
      await page.evaluate(() => { window.gameEye.app.windows.closeAll(); window.gameEye.app.act('graphics'); }); await page.waitForTimeout(400); await shot('graphics');
      await page.evaluate(() => { window.gameEye.app.windows.closeAll(); window.gameEye.app.act('help'); }); await page.waitForTimeout(500); await shot('help');
      await page.evaluate(() => window.gameEye.app.windows.closeAll());
      // an era gate: the banner shows once no window is open
      await page.evaluate(() => { const A = window.gameEye.app, t = A.sim.S.town; for (const k of ['brick', 'copperbar', 'stone', 'coal']) A.sim.K.stockAdd(k, 80); t.coins += 900; A.sim.act('project', 'smelter'); A.sim.act('project', 'steamworks'); });
      await page.waitForSelector('.mt-banner', { timeout: 8000 }).catch(() => {}); check(await page.evaluate(() => /Steam Years/.test(document.querySelector('.mt-banner')?.textContent || '') && window.gameEye.state().era === 2), `${tag}: the Steam works opens the Steam Years with a banner`); await shot('era-banner');
      if (!phone) {   // a controller: the left stick walks, Y opens Build, B closes it
        await page.evaluate(() => { const pad = { index: 0, axes: [1, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; window.__pad = pad; navigator.getGamepads = () => [pad]; const A = window.gameEye.app, S = A.sim.S; S.miner.x = 68.5; S.miner.y = 16; S.miner.vy = 0; });
        const x0 = (await eye(page)).miner.x; await page.waitForTimeout(700); const x1 = (await eye(page)).miner.x;
        await page.evaluate(() => { window.__pad.axes[0] = 0; window.__pad.buttons[3] = { pressed: true, value: 1 }; }); await page.waitForTimeout(300); const b1 = (await eye(page)).build;
        await page.evaluate(() => { window.__pad.buttons[3] = { pressed: false, value: 0 }; window.__pad.buttons[1] = { pressed: true, value: 1 }; }); await page.waitForTimeout(300); const b2 = (await eye(page)).build;
        await page.evaluate(() => { navigator.getGamepads = () => []; });
        check(x1 > x0 + 0.8 && b1 === 'on' && b2 === null, `${tag}: a controller walks the miner (${x0} to ${x1}), Y opens Build, B closes it`);
      }
      // it saved, and the save loads
      await page.evaluate(() => window.gameEye.app.saveGame()); const dug = (await eye(page)).dug;
      await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 180000 }); await page.waitForTimeout(800); await shot('title-save');
      check(await page.evaluate(() => !document.querySelector('[data-act="continue"]').hidden), `${tag}: after a reload the title offers Carry on`);
      await page.click('[data-act="continue"]'); await page.waitForTimeout(800); check((await eye(page)).dug === dug, `${tag}: the saved mine came back (${dug} tiles dug)`);
    }
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${tag}: no sideways scroll`);
  } finally { await browser.close(); }
}
// the first loop a new player walks, with keys and the mouse only: dig to the coal, ladders, climb out, the depot, an order
if (!quick && !arg('--only') || arg('--only') === 'desktop' && !quick) {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } }); ctx.setDefaultTimeout(120000);
    const page = await ctx.newPage(), hold = async (k, ms) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); await page.waitForTimeout(120); };
    page.on('pageerror', e => report.errors.push(`loop: ${String(e.stack || e).slice(0, 500)}`));
    await page.addInitScript(() => { localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); localStorage.removeItem('minetown.game'); localStorage.setItem('minetown.settings', JSON.stringify({ sound: 'off', quality: 'medium' })); });
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/minetown/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title'); await page.evaluate(() => window.gameEye.app.act('newgame', { seed: 7 })); await page.waitForTimeout(700);
    for (let i = 0; i < 12 && (await eye(page)).miner.y < 20; i++) await hold('KeyS', 450);   // down four tiles, to the coal that shows from the surface
    const y1 = (await eye(page)).miner.y; await hold('KeyD', 6500);       // along the coal that shows from the surface
    let s = await eye(page); check(s.miner.bag >= 4, `loop: dug down to ${y1} and along to x ${s.miner.x}: ${s.miner.bag} lumps in the bag (${s.dug} tiles dug)`);
    for (let i = 0; i < 60 && (await eye(page)).miner.x > 68.95; i++) await hold('KeyA', 110);   // back to the foot of the shaft
    await page.keyboard.press('KeyB'); await page.waitForTimeout(300); await page.click('[data-tool="ladder"]'); await page.waitForTimeout(200);
    for (let y = 16; y <= 19; y++) { const p = await page.evaluate(yy => window.gameEye.app.view.project(68.5, yy + 0.5), y); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(120); }
    await shot2(page, 'loop-ladders'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    check((await eye(page)).build === null, 'loop: Esc twice leaves Build');
    await hold('KeyW', 2600); s = await eye(page); check(s.miner.y <= 16.01, `loop: climbed the ladders to the surface (y ${s.miner.y})`);
    await hold('KeyD', 1600); s = await eye(page); check(s.delivered >= 4 && s.miner.bag === 0, `loop: walked into the depot: ${s.delivered} lumps delivered`);
    await page.keyboard.press('KeyT'); await page.waitForSelector('.mt-town .mt-row'); await page.waitForTimeout(400);
    const c0 = s.coins; await page.locator('.mt-town .mt-go:not([disabled])').first().click().catch(() => {}); await page.waitForTimeout(500); s = await eye(page);
    check(s.coins > c0, `loop: an order delivered with a click (${c0} to ${s.coins} coins)`); await shot2(page, 'loop-order');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400); check((await eye(page)).goal === 'carpenter', `loop: the goal moves on to the Carpenter's shed (${(await eye(page)).goal})`);
  } finally { await browser.close(); }
}
check(report.errors.length === 0, `no page errors (${report.errors.length})${report.errors.length ? `: ${report.errors.slice(0, 4).join(' | ')}` : ''}`);
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `${failed} failed` : 'all ok', '->', OUT);
process.exit(failed ? 1 : 0);
