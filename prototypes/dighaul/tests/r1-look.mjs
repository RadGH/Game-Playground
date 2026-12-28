// Dig and Haul R1 in a browser: the owner's reports #337-#342 with real taps on a phone-sized page (Chromium touch
// through CDP, so two fingers at once) and real keys on a desktop.
//   Phone: Build open AND the stick drives (it sits above the bar); one finger holds the stick while another taps a
//   tile to place; Lay as I drive lays ladders down a shaft; Ladder sits right after the bucket lift; a drag across
//   left-running belts with the bar on "right" turns them right, free; the info button opens a piece's card;
//   pictures of the flush platform crossing and a belt feeding a lift's side.
//   Desktop: keys drive with the bar open, L lays, I opens the card.
// One browser at a time (tools/browser-guard.cjs). Pictures + report in shots/r1/.
//   node prototypes/dighaul/tests/r1-look.mjs [--base http://localhost:8401] [--only phone|desktop]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r1'); mkdirSync(OUT, { recursive: true });
const report = { checks: [], errors: [] }; let failed = 0;
const check = (ok, what) => { report.checks.push({ ok: !!ok, what }); if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', what); };
const eye = page => page.evaluate(() => window.gameEye.state());
const W = 44, G = 8;

for (const tag of (arg('--only') ? [arg('--only')] : ['phone', 'desktop'])) {
  const phone = tag === 'phone', browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
    ctx.setDefaultTimeout(120000);
    const page = await ctx.newPage(), shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.jpg`), type: 'jpeg', quality: 86 });
    page.on('pageerror', e => report.errors.push(`${tag}: ${String(e.stack || e).slice(0, 500)}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|rgs|api|fonts/i.test(m.text())) report.errors.push(`${tag}: ${m.text().slice(0, 400)}`); });
    await page.addInitScript(() => { localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); localStorage.setItem('dighaul.settings', JSON.stringify({ sound: 'off', quality: 'high', told: { lumps: 1, rubble: 1, firsthome: 1, noclimb: 1 } })); localStorage.removeItem('dighaul.game'); });
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/dighaul/`, { timeout: 120000, waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 180000 });
    await page.evaluate(() => window.gameEye.app.act('newgame', { seed: 3 }));
    await page.waitForFunction(() => window.gameEye.state().mode === 'play'); await page.waitForTimeout(1200);
    await page.evaluate(() => { const S = window.gameEye.app.sim.S; S.hq.credits = 2000; });
    const tile = (x, y) => page.evaluate(([x, y]) => window.gameEye.app.view.project(x + 0.5, y + 0.5), [x, y]);
    const cdp = phone ? await ctx.newCDPSession(page) : null;
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });

    // ---- the bar opens and the machine still drives (#337)
    if (phone) await page.tap('[data-act="build"]'); else await page.click('[data-act="build"]');
    await page.waitForTimeout(400);
    const order = await page.evaluate(() => [...document.querySelectorAll('.dh-item')].map(b => b.dataset.tool));
    check(order.indexOf('rail') === order.indexOf('lift') + 1, `${tag}: Ladder is right after the bucket lift (${order.join(', ')}) (#339)`);
    const names = await page.evaluate(() => [...document.querySelectorAll('.dh-item b')].map(b => b.textContent));
    check(names.includes('Ladder') && names.includes('Platform') && !names.some(n => /climbing|deck/i.test(n)), `${tag}: the pieces are called Ladder and Platform (#339, #341)`);
    if (phone) await page.tap('[data-tool="rail"]'); else await page.click('[data-tool="rail"]');
    await page.waitForTimeout(250);
    const lay = await page.evaluate(() => { const b = document.querySelector('[data-laybtn]'); return !!b && !b.hidden; });
    check(lay, `${tag}: Lay as I drive is offered for the ladder`);
    if (phone) await page.tap('[data-laybtn]'); else await page.keyboard.press('KeyL');
    await page.waitForTimeout(250);
    check((await eye(page)).lay === 'rail:1', `${tag}: ${phone ? 'tapping it' : 'L'} switches it on`);
    const before = await eye(page);
    if (phone) {
      const geo = await page.evaluate(() => { const s = document.querySelector('[data-stick]').getBoundingClientRect(), t = document.querySelector('[data-tray]').getBoundingClientRect(); return { vis: !document.querySelector('[data-stick]').hidden && s.width > 60, above: s.bottom <= t.top + 1, cx: s.left + s.width / 2, cy: s.top + s.height / 2 }; });
      check(geo.vis && geo.above, `${tag}: the stick shows with the build bar open, just above it`);
      // one finger holds the stick down, a second finger taps a tile beside the shaft: it places while the machine digs
      await touch('touchStart', [[geo.cx, geo.cy, 1]]); for (let k = 1; k <= 5; k++) { await touch('touchMove', [[geo.cx, geo.cy + k * 9, 1]]); await page.waitForTimeout(30); }
      await page.waitForTimeout(700);
      const mid = await eye(page), [tx, ty] = await tile(before.machine.x - 1, G - 1);
      await touch('touchStart', [[geo.cx, geo.cy + 45, 1], [tx, ty, 2]]); await page.waitForTimeout(60); await touch('touchMove', [[geo.cx, geo.cy + 45, 1]]);   // (CDP: a point missing from the list has lifted; touchEnd would lift both)
      await page.waitForTimeout(1800); await shot('01-build-and-drive');
      const after = await eye(page), held = await page.evaluate(() => ({ ...window.gameEye.app.input.stick, drilling: window.gameEye.app.sim.S.m.drilling, mode: window.gameEye.app.sim.S.m.mode }));
      check(held.y === 1, `${tag}: the stick is still held after the other finger's tap (${JSON.stringify(held)})`);
      await touch('touchEnd', []); await page.waitForTimeout(300);
      check(after.machine.y > mid.machine.y && mid.machine.y > before.machine.y, `${tag}: with the bar open the stick drove the machine down (${before.machine.y} → ${mid.machine.y} → ${after.machine.y})`);
      const placed = await page.evaluate(([x, y]) => [y - 2, y - 1, y, y + 1].filter(r => window.gameEye.app.sim.S.back[r * 44 + x] & 1), [before.machine.x - 1, G - 1]);
      check(placed.length === 1, `${tag}: a second finger's tap placed a ladder beside the shaft (row ${placed}) while the first held the stick`);
    } else {
      await page.keyboard.down('KeyS'); await page.waitForTimeout(1600); await page.keyboard.up('KeyS'); await page.waitForTimeout(400); await shot('01-build-and-drive');
      const after = await eye(page); check(after.machine.y > before.machine.y + 1, `${tag}: S drove down with the bar open (${before.machine.y} → ${after.machine.y})`);
      const [px, py] = await tile(before.machine.x - 1, G - 1); await page.mouse.click(px, py); await page.waitForTimeout(200);
      check(await page.evaluate(([x, y]) => (window.gameEye.app.sim.S.back[y * 44 + x] & 1) === 1, [before.machine.x - 1, G - 1]), `${tag}: a click placed a ladder with the bar open`);
    }
    const s1 = await eye(page);
    const laid = await page.evaluate(([x, y0, y1]) => { let n = 0; for (let y = y0; y <= y1; y++) if (window.gameEye.app.sim.S.back[y * 44 + x] & 1) n++; return n; }, [before.machine.x, before.machine.y + 1, s1.machine.y]);
    check(laid >= s1.machine.y - before.machine.y, `${tag}: Lay as I drive put a ladder in every tile of the shaft it dug (${laid})`);
    await page.evaluate(() => window.gameEye.app.advance(4, 0, -1)); await page.waitForTimeout(300);
    check((await eye(page)).machine.y <= G, `${tag}: and the machine climbed straight back up it`);
    if (!phone) { await page.keyboard.press('KeyL'); await page.waitForTimeout(150); check((await eye(page)).lay === null, `${tag}: L switches it off again`); }
    else { await page.tap('[data-laybtn]'); await page.waitForTimeout(150); }

    // ---- a drag across left-running belts with the bar on right turns them right, free (#338)
    await page.evaluate(() => { const A = window.gameEye.app, S = A.sim.S, m = S.m; m.x = m.fx = 10; m.y = m.fy = 7; for (let x = 8; x <= 13; x++) A.sim.act('place', 'belt', 7 * 44 + x, -1); A.view.follow(); });
    await page.waitForTimeout(500);
    if (phone) await page.tap('[data-tool="belt"]'); else await page.click('[data-tool="belt"]');
    await page.waitForTimeout(200);
    const flipTo = async want => { for (let i = 0; i < 2 && (await page.evaluate(() => window.gameEye.app.build.dir)) !== want; i++) { if (phone) await page.tap('[data-flipbtn]'); else await page.keyboard.press('KeyR'); await page.waitForTimeout(150); } };
    await flipTo(1);
    const cr = (await eye(page)).credits, a = await tile(13, 7), b = await tile(8, 7);
    if (phone) { await touch('touchStart', [[a[0], a[1], 3]]); for (let k = 1; k <= 10; k++) { await touch('touchMove', [[a[0] + (b[0] - a[0]) * k / 10, a[1], 3]]); await page.waitForTimeout(40); } await touch('touchEnd', []); }
    else { await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(b[0], b[1], { steps: 10 }); await page.mouse.up(); }
    await page.waitForTimeout(300);
    const dirs = await page.evaluate(() => [8, 9, 10, 11, 12, 13].map(x => window.gameEye.app.sim.S.objs.get(7 * 44 + x)?.dir));
    const st = await eye(page), label = await page.evaluate(() => document.querySelector('[data-fliplabel]').textContent);
    check(dirs.every(d => d === 1) && st.dir === 1 && /right/.test(label), `${tag}: dragging leftwards over them turned every belt right (${dirs.join(' ')}) and the bar still says "${label}" (#338)`);
    check(st.credits === cr, `${tag}: turning them cost nothing (${cr} → ${st.credits})`);
    await shot('02-belts-turned');

    // ---- the info button (#341)
    await page.evaluate(() => { const it = document.querySelector('[data-info="deck"]'); it.scrollIntoView({ inline: 'center' }); });
    await page.waitForTimeout(200);
    if (phone) await page.tap('[data-info="deck"]'); else await page.click('[data-info="deck"]');
    await page.waitForTimeout(400);
    const card = await page.evaluate(() => { const c = document.querySelector('[data-card]'), r = c.getBoundingClientRect(), t = document.querySelector('[data-tray]').getBoundingClientRect(); return { vis: !c.hidden, text: c.textContent, clear: r.bottom <= t.top + 1 && r.top >= 0, rows: c.querySelectorAll('.dh-stats dt').length, tool: window.gameEye.app.build.tool }; });
    check(card.vis && /Platform/.test(card.text) && /How it joins up/.test(card.text) && card.rows >= 4, `${tag}: the info button opens the platform's card: what it does, ${card.rows} numbers, how it joins up`);
    check(card.clear, `${tag}: the card sits clear above the build bar`);
    check(card.tool === 'belt', `${tag}: looking at the card did not pick the piece`);
    await shot('03-info-platform');
    if (phone) await page.tap('[data-act="infoPick"]'); else await page.click('[data-act="infoPick"]');
    await page.waitForTimeout(250);
    check((await eye(page)).build === 'deck', `${tag}: the card's Pick button picks the platform`);
    if (!phone) { await page.keyboard.press('KeyI'); await page.waitForTimeout(250); check(await page.evaluate(() => /Platform/.test(document.querySelector('[data-card]').textContent) && !document.querySelector('[data-card]').hidden), `${tag}: I opens the picked piece's card`); await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
    await page.evaluate(() => window.gameEye.app.act('info', { key: 'lift', from: 'button' })); await page.waitForTimeout(300); await shot('04-info-lift');
    await page.evaluate(() => window.gameEye.app.act('inspectClose')); await page.waitForTimeout(200);

    // ---- pictures: the flush platform crossing (#340) and a belt feeding a lift's side (#342)
    await page.evaluate(() => {
      const A = window.gameEye.app, sim = A.sim, S = sim.S, c = (x, y) => y * 44 + x;
      const clear = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = c(x, y); if (S.tile[k]) sim.breakTile(k, 'test'); S.seen[k] = 1; } for (let sy = y0 * 3; sy < (y1 + 1) * 3; sy++) for (let sx = x0 * 3; sx < (x1 + 1) * 3; sx++) if (S.lk[sy * 132 + sx]) { S.lk[sy * 132 + sx] = 0; S.lumps--; } };
      window.__clear = clear;
      clear(13, 8, 13, 16); for (let y = 8; y <= 16; y++) sim.act('place', 'rail', c(13, y));
      sim.act('place', 'deck', c(13, 8));
      const m = S.m; m.x = m.fx = 11; m.y = m.fy = 7; A.build.tool = null; A.act('build'); A.view.follow(); window.__flew = false;
    });
    await page.evaluate(() => { const A = window.gameEye.app; for (let n = 0; n < 40; n++) { A.advance(1 / 30, 1, 0); window.__flew ||= A.sim.S.m.thrust; } }); await page.waitForTimeout(700);
    const cross = await eye(page), flew = await page.evaluate(() => window.__flew); check(cross.machine.y === 7 && cross.machine.x >= 14 && !flew && await page.evaluate(() => window.gameEye.app.sim.S.piece[8 * 44 + 13] === 5), `${tag}: the machine drove over the platform at ground level (now at ${cross.machine.x}, ${cross.machine.y})`);
    await page.evaluate(() => { const A = window.gameEye.app, m = A.sim.S.m; m.x = m.fx = 13; m.y = m.fy = 7; A.view.follow(); }); await page.waitForTimeout(800);
    check((await eye(page)).machine.y === 7, `${tag}: standing on the platform over the shaft, it does not fall`);
    await shot('05-platform-crossing');
    await page.evaluate(() => {
      const A = window.gameEye.app, sim = A.sim, S = sim.S, c = (x, y) => y * 44 + x;
      window.__clear(25, 9, 34, 19);
      for (let y = 19; y >= 11; y--) sim.act('place', 'lift', c(31, y), 1); for (let x = 32; x <= 34; x++) sim.act('place', 'belt', c(x, 11), 1);
      for (let x = 26; x <= 30; x++) sim.act('place', 'belt', c(x, 15), 1);
      const m = S.m; m.x = m.fx = 26; m.y = m.fy = 15; A.view.cam.free = true; A.view.cam.x = 29.5; A.view.cam.y = 15;
      for (let n = 0; n < 8; n++) sim.spawn((14 * 3 + (n & 1)) * 132 + (26 + (n >> 1)) * 3 + 1, sim.D.lumpId.copper);
      A.advance(2);
    });
    await page.waitForTimeout(800); await shot('06-belt-feeds-lift-side');
    const fed = await page.evaluate(() => window.gameEye.app.sim.S.lifts.find(l => l.boot === 19 * 44 + 31).b.reduce((n, b) => n + b.length, 0));
    await page.evaluate(() => window.gameEye.app.advance(8)); const left = await page.evaluate(() => { let n = 0; const S = window.gameEye.app.sim.S; for (let sy = 12 * 3; sy < 16 * 3; sy++) for (let sx = 26 * 3; sx < 31 * 3; sx++) if (S.lk[sy * 132 + sx]) n++; return n; });
    check(fed > 0 && left === 0, `${tag}: the belt against the lift's side fed it (${fed} riding up after 2 s, ${left} left on the belt after 10 s)`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${tag}: no sideways scroll`);
  } catch (e) { report.errors.push(`${tag}: ${String(e.stack || e).slice(0, 600)}`); console.log('FAIL', tag, String(e).slice(0, 300)); failed++; }
  finally { await browser.close(); }
}
check(report.errors.length === 0, `no errors on the page (${report.errors.length})`); for (const e of report.errors) console.log('   ', e);
writeFileSync(join(OUT, `report-r1${arg('--only') ? `-${arg('--only')}` : ''}.json`), JSON.stringify(report, null, 1));
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
void W;
