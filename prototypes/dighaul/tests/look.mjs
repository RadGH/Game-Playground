// Dig and Haul in a browser: desktop, phone and WebKit (iPhone 13). The title, a new claim, driving with the real
// keys / the touch stick, the first seam, building the first line with real clicks, drags and taps (belt run, lift,
// belt to the intake), lumps riding home, a piece's card, HQ and a bought upgrade, the map, the menu, Settings,
// Graphics, How to play, a controller, save and reload. One browser at a time (the machine-wide lock in
// tools/browser-guard.cjs). Pictures + report.json in shots/<tag>/.
//   node prototypes/dighaul/tests/look.mjs [--base http://localhost:8401] [--only phone|desktop|webkit] [--out r0]
import { chromium, webkit, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', arg('--out', 'r0')); mkdirSync(OUT, { recursive: true });
const report = { checks: [], errors: [] }; let failed = 0;
const check = (ok, what) => { report.checks.push({ ok: !!ok, what }); if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', what); };
const eye = page => page.evaluate(() => window.gameEye.state());
const W = 44, G = 8;
for (const tag of (arg('--only') ? [arg('--only')] : ['desktop', 'phone', 'webkit'])) {
  const phone = tag !== 'desktop', wk = tag === 'webkit', browser = await (wk ? webkit : chromium).launch();
  try {
    const ctx = await browser.newContext(wk ? { ...devices['iPhone 13'] } : { viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
    ctx.setDefaultTimeout(120000);
    const page = await ctx.newPage(), shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.jpg`), type: 'jpeg', quality: 86 });
    page.on('pageerror', e => report.errors.push(`${tag}: ${String(e.stack || e).slice(0, 500)}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|rgs|api|fonts/i.test(m.text())) report.errors.push(`${tag}: ${m.text().slice(0, 400)}`); });
    await page.addInitScript(() => { localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); if (!localStorage.getItem('dighaul.settings')) localStorage.setItem('dighaul.settings', JSON.stringify({ sound: 'off', quality: 'high', told: {} })); });
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/dighaul/`, { timeout: 120000, waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 180000 });
    await page.waitForTimeout(1200); await shot('01-title');
    check(await page.evaluate(() => !!document.querySelector('[data-act="newgame"]')), `${tag}: the title offers a new claim`);
    await page.evaluate(() => { localStorage.removeItem('dighaul.game'); window.gameEye.app.act('newgame', { seed: 3 }); });
    await page.waitForFunction(() => window.gameEye.state().mode === 'play'); await page.waitForTimeout(1500); await shot('02-surface');
    const across = await page.evaluate(() => innerWidth / window.gameEye.app.view.cam.zoom), down = await page.evaluate(() => innerHeight / window.gameEye.app.view.cam.zoom);
    check(phone ? across >= 7 && across <= 9.5 && down >= 12 : across <= 24, `${tag}: big tiles: ${across.toFixed(1)} across, ${down.toFixed(1)} down`);
    const tile = (x, y) => page.evaluate(([x, y]) => window.gameEye.app.view.project(x + 0.5, y + 0.5), [x, y]);
    const tap = async (x, y) => { const [px, py] = await tile(x, y); if (phone) await page.touchscreen.tap(px, py); else await page.mouse.click(px, py); await page.waitForTimeout(160); };
    // drive down with the real control
    const before = await eye(page);
    if (phone && !wk) { const cdp = await ctx.newCDPSession(page), box = await page.locator('[data-stick]').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] }); for (let k = 1; k <= 5; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx, y: cy + k * 9, id: 1 }] }); await page.waitForTimeout(30); } await page.waitForTimeout(1100); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else if (wk) await page.evaluate(() => window.gameEye.app.advance(1.2, 0, 1));
    else { await page.keyboard.down('KeyS'); await page.waitForTimeout(1100); await page.keyboard.up('KeyS'); }
    await page.waitForTimeout(500);
    let s = await eye(page); check(s.dug > before.dug && s.machine.y > before.machine.y, `${tag}: ${wk ? 'driving down' : phone ? 'the stick held down' : 'S held'} drilled ${s.dug} tiles (${s.depth} m)`);
    // to the first seam (row G+3), then along it
    await page.evaluate(() => { const A = window.gameEye.app, m = A.sim.S.m; const hold = (ix, iy, until) => { A.sim.setInput(ix, iy); for (let n = 0; n < 600 && !until(); n++) A.advance(1 / 30, ix, iy); A.sim.setInput(0, 0); }; if (m.y > 11) A.sim.act('recall'); hold(0, 1, () => m.y >= 11 && m.mode === 'idle'); A.advance(0.3); hold(-1, 0, () => m.x <= 16 && m.mode === 'idle'); A.advance(1); });
    await page.waitForTimeout(700); s = await eye(page);
    check(s.lumps >= 8 && s.delivered === 0, `${tag}: the seam is drilled: ${s.lumps} lumps lie on the floor, none count yet`); await shot('03-seam');
    check(await page.evaluate(() => !('bag' in window.gameEye.app.sim.S.m) && !document.body.innerText.toLowerCase().includes('bag')), `${tag}: no bag anywhere on screen or in the machine`);
    // build the first line with the real controls
    await page.click('[data-act="build"]'); await page.waitForTimeout(400);
    check(await page.evaluate(() => !document.querySelector('[data-tray]').hidden && document.querySelectorAll('.dh-item').length >= 8), `${tag}: Build opens the tray with its pieces`);
    await page.click('[data-tool="belt"]'); await page.waitForTimeout(250);
    const row = G + 3;
    if (wk) { for (const x of [16, 17, 18]) await tap(x, row); }
    else { const a = await tile(16, row), b = await tile(18, row);
      if (phone) { const cdp = await ctx.newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a[0], y: a[1], id: 2 }] }); for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a[0] + (b[0] - a[0]) * k / 8, y: a[1], id: 2 }] }); await page.waitForTimeout(40); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(b[0], b[1], { steps: 8 }); await page.mouse.up(); } }
    await page.waitForTimeout(300);
    check(await page.evaluate(r => [16, 17, 18].every(x => { const o = window.gameEye.app.sim.S.objs.get(r * 44 + x); return o && o.id === 1 && o.dir === 1; }), row), `${tag}: a ${wk ? 'row of taps' : 'drag'} laid a belt run to the right`);
    await shot('04-build-belt');
    if (phone) { await page.evaluate(() => { const v = window.gameEye.app.view; v.pan(-2.6 * v.cam.zoom, 2 * v.cam.zoom); }); await page.waitForTimeout(300); }   // (a player drags the picture across with Move or two fingers)
    await page.click('[data-tool="lift"]'); await page.waitForTimeout(250);
    for (let y = row; y >= G - 1; y--) await tap(19, y);
    await page.click('[data-tool="belt"]'); await page.waitForTimeout(200); await tap(20, G - 1);
    await page.click('[data-tool="rail"]'); await page.waitForTimeout(200); for (let y = row; y >= G - 1; y--) await tap(19, y);
    s = await eye(page); check(s.lifts === 1 && s.pieces >= 9, `${tag}: taps placed a lift up the shaft and a belt to the intake (${s.pieces} pieces)`);
    // a refused place says why
    await page.click('[data-tool="belt"]'); await tap(17, row + 1);
    check(await page.evaluate(() => /rock|drill/i.test(document.querySelector('[data-ghosttip]').textContent)), `${tag}: a place in rock is refused with the reason`);
    await shot('05-build-line');
    await page.click('.dh-done'); await page.waitForTimeout(600);
    await page.evaluate(() => window.gameEye.app.advance(4)); await page.waitForTimeout(900); await shot('06-riding');
    await page.evaluate(() => window.gameEye.app.advance(40)); await page.waitForTimeout(500);
    s = await eye(page); check(s.delivered >= 10, `${tag}: the line brought ${s.delivered} lumps home (${s.credits} credits)`);
    // tap a piece: its card
    await tap(19, row - 1); await page.waitForTimeout(300);
    check(await page.evaluate(() => { const c = document.querySelector('[data-card]'); return !c.hidden && /Bucket lift/.test(c.textContent) && /Take down/.test(c.textContent); }), `${tag}: a ${phone ? 'tap' : 'click'} on the lift opens its card`);
    await shot('07-card'); await page.evaluate(() => window.gameEye.app.act('inspectClose'));
    // HQ: every tab, a bought upgrade through the real button
    await page.evaluate(() => { const A = window.gameEye.app, h = A.sim.S.hq; h.credits += 600; h.stock.copper = (h.stock.copper || 0) + 30; h.stock.coal = 14; h.got.coal = 14; });
    await page.click('[data-act="hq"]'); await page.waitForSelector('.dh-hq .dh-row'); await page.waitForTimeout(400); await shot('08-hq');
    for (const t of ['machine', 'rig', 'range', 'stock']) {
      await page.click(`.dh-hq [data-tab="${t}"]`); await page.waitForTimeout(300);
      const m = await page.evaluate(() => { const rows = [...document.querySelectorAll('.dh-hq .dh-row')]; return { n: rows.length, minH: Math.min(...rows.map(r => r.getBoundingClientRect().height)), wide: document.documentElement.scrollWidth > innerWidth + 1, clipped: rows.filter(r => { const b = r.querySelector('.dh-buy'); return b && (b.getBoundingClientRect().width < 44 || b.getBoundingClientRect().height < 40); }).length }; });
      check(m.n >= 3 && m.minH >= 56 && !m.wide && !m.clipped, `${tag}: HQ ${t}: ${m.n} rows, none squashed (smallest ${Math.round(m.minH)} px), no sideways scroll`);
      await shot(`09-hq-${t}`);
    }
    await page.click('.dh-hq [data-tab="machine"]'); await page.waitForTimeout(200);
    await page.click('[data-up="drill"]'); await page.waitForTimeout(400);
    check(await page.evaluate(() => window.gameEye.app.sim.K.lv('drill') === 1), `${tag}: Buy bought the drill motor`);
    await page.click('.dh-hq [data-tab="hq"]'); await page.waitForTimeout(200); await page.click('[data-hqup]'); await page.waitForTimeout(500);
    check((await eye(page)).hq === 2, `${tag}: Build raised HQ to its second stage`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.evaluate(() => window.gameEye.app.sim.act('recall')); await page.waitForTimeout(5600); await shot('10-hq-stage2');
    for (const [act, sel, name] of [['map', '.dh-map canvas', '11-map'], ['menu', '.dh-mrows', '12-menu'], ['settings', '.dh-seg', '13-settings'], ['graphics', '[data-preset]', '14-graphics'], ['help', '.dh-helplist', '15-help']]) {
      await page.evaluate(a => window.gameEye.app.act(a), act); await page.waitForSelector(sel); await page.waitForTimeout(350); await shot(name);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${tag}: ${act} fits the width`);
      if (act === 'graphics') { await page.click('[data-g="glow"][data-v="false"]'); await page.waitForTimeout(250); check(await page.evaluate(() => window.gameEye.app.settings.quality === 'custom' && window.gameEye.app.view.gfx.glow === false), `${tag}: a Graphics switch turns the glow off and the preset to Custom`); await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('frameTime', true); A.setSetting('quality', 'high'); }); await page.waitForTimeout(900); check(await page.evaluate(() => /ms usual/.test(document.querySelector('[data-ft]').textContent)), `${tag}: the frame-time readout shows`); await page.evaluate(() => window.gameEye.app.setSetting('frameTime', false)); }
      for (let i = 0; i < 4 && await page.evaluate(() => !!document.querySelector('.uk-shade, .uk-win')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); }
    }
    // a controller: Y opens Build, B backs out
    if (!phone) {
      await page.evaluate(() => { const pad = { index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; window.__pad = pad; navigator.getGamepads = () => [pad]; });
      await page.evaluate(() => { window.__pad.buttons[3] = { pressed: true, value: 1 }; }); await page.waitForTimeout(250); await page.evaluate(() => { window.__pad.buttons[3] = { pressed: false, value: 0 }; }); await page.waitForTimeout(250);
      check((await eye(page)).build === 'on', `${tag}: a controller's Y opens Build`);
      await page.evaluate(() => { window.__pad.buttons[1] = { pressed: true, value: 1 }; }); await page.waitForTimeout(250); await page.evaluate(() => { window.__pad.buttons[1] = { pressed: false, value: 0 }; navigator.getGamepads = () => []; }); await page.waitForTimeout(250);
      check((await eye(page)).build === null, `${tag}: and B closes it`);
    }
    // frames
    const ft = await page.evaluate(() => { const f = window.gameEye.app.frames.slice(-200).sort((a, b) => a - b); return { mid: f[f.length >> 1], p95: f[Math.floor(f.length * 0.95)] }; });
    report[`${tag}-frame`] = ft; console.log(`     ${tag}: frame ${ft.mid.toFixed(1)} ms usual, ${ft.p95.toFixed(1)} ms slow`);
    // save, reload, carry on
    const was = await eye(page); await page.evaluate(() => window.gameEye.app.act('title')); await page.waitForTimeout(400); await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 }); await page.waitForTimeout(700);
    check(await page.evaluate(() => !document.querySelector('[data-act="continue"]').hidden && /lumps home/.test(document.querySelector('[data-save]').textContent)), `${tag}: after a reload the title offers Carry on, with the claim's numbers`);
    await shot('16-title-saved');
    await page.click('[data-act="continue"]'); await page.waitForTimeout(700); const now = await eye(page);
    check(now.delivered === was.delivered && now.pieces === was.pieces && now.hq === was.hq && now.credits === was.credits, `${tag}: the same claim came back (${now.delivered} home, ${now.pieces} pieces, stage ${now.hq})`);
  } catch (e) { report.errors.push(`${tag}: ${String(e.stack || e).slice(0, 600)}`); console.log('FAIL', tag, String(e).slice(0, 300)); failed++; }
  finally { await browser.close(); }
}
check(report.errors.length === 0, `no errors on the page (${report.errors.length})`); for (const e of report.errors) console.log('   ', e);
writeFileSync(join(OUT, `report-look${arg('--only') ? `-${arg('--only')}` : ''}.json`), JSON.stringify(report, null, 1));
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
void W;
