// Chimneylight round 0 in a real browser: a phone (390 x 844, real touches) then a desktop (1280 x 800, keys, a
// mocked controller). It plays the first village the way a new player meets it (the three lessons, real taps on the
// gift buttons whenever the aim line meets a chimney), reads the village card and the save, opens every window,
// looks at the later villages and at midnight, measures frame times, and fails on any console error or browser
// popup. Pictures + report.json in shots/r0/.
//   node prototypes/chimneylight/tests/r0-look.mjs [--phone | --desktop] [--base http://localhost:8401]
// One browser at a time (tools/browser-guard.cjs holds the machine-wide lock through the Playwright hook).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r0'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const BASE = arg('--base') || 'http://localhost:8401';
const URL0 = `${BASE}/prototypes/chimneylight/`;
const only = process.argv.includes('--phone') ? ['phone'] : process.argv.includes('--desktop') ? ['desktop'] : ['phone', 'desktop'];
const QUICK = process.argv.includes('--quick');          // pictures only: skip the full first village
const old = existsSync(join(OUT, 'report.json')) ? JSON.parse(readFileSync(join(OUT, 'report.json'), 'utf8')) : { runs: {} };
const report = { when: new Date().toISOString(), runs: { ...old.runs } };
let failed = 0;

for (const tag of only) {
  const phone = tag === 'phone', W = phone ? 390 : 1280, H = phone ? 844 : 800;
  console.log(`\n== ${tag}`);
  const run = report.runs[tag] = { when: new Date().toISOString(), frames: {}, checks: 0 };
  const check = (ok, what, extra = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${extra ? '  ' + extra : ''}`); run.checks++; if (!ok) failed++; return ok; };
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
    page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 400)));
    page.on('dialog', d => { errors.push('BROWSER POPUP ' + d.message()); d.dismiss(); });
    const cdp = await ctx.newCDPSession(page);
    const shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.png`) });
    const eye = () => page.evaluate(() => window.gameEye.state());
    const mode = m => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 30000 });
    const press = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
    const noSideScroll = async where => check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.body.scrollWidth <= innerWidth + 1), `no sideways scroll (${where})`);
    const closeAll = async () => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
    const dropGift = async colour => { if (phone) await page.locator(`[data-gift="${colour}"]`).tap({ timeout: 2000 }).catch(() => {}); else await page.keyboard.press({ red: 'Digit1', green: 'Digit2', gold: 'Digit3' }[colour]); };
    /** Play like a careful player: whenever the aim line ends in a waiting chimney, drop what it wants. */
    const pilot = async (until, maxMs = 120000) => {
      const t0 = Date.now(); let last = -1, s = null;
      while (Date.now() - t0 < maxMs) {
        s = await eye();
        if (s.mode !== 'play' || s.done || until(s)) return s;
        if (s.aim && s.aim.i !== last && s.aim.dx >= -3.6 && s.aim.dx <= 2.2) { last = s.aim.i; await dropGift(s.aim.want || 'red'); }
        await page.waitForTimeout(10);
      }
      return s;
    };
    /** Fly the village in the page with the game's own pilot for some seconds of game time (to reach a later sight fast). */
    const fastForward = secs => page.evaluate(async secs => {
      const [{ createBot }, { step }] = await Promise.all([import(new URL('js/rules/bot.js', location.href)), import(new URL('js/rules/sim.js', location.href))]);
      const A = window.gameEye.app, bot = createBot();
      for (let k = 0; k < secs * 60 && !A.run.done; k++) { step(A.run, bot(A.run, A.tuning), A.tuning); for (const e of A.run.events) if (e.type !== 'done') A.scene.handle(e, A.run, A.tuning); }
    }, secs);
    const frameStats = async secs => {
      await page.evaluate(() => { window.gameEye.app.frames.length = 0; });
      await page.waitForTimeout(secs * 1000);
      return page.evaluate(() => { const f = window.gameEye.app.frames.slice(2).sort((a, b) => a - b), at = q => Math.round(f[Math.min(f.length - 1, Math.floor(f.length * q))] * 10) / 10; return { n: f.length, median: at(0.5), p95: at(0.95), p99: at(0.99), worst: at(1), over25: f.filter(x => x > 25).length }; });
    };
    /** Cost of one frame's work (a step of the rules + the whole picture), measured apart from the screen's refresh. */
    const workCost = () => page.evaluate(async () => {
      const { step } = await import(new URL('js/rules/sim.js', location.href));
      const A = window.gameEye.app, t0 = performance.now(), N = 240;
      for (let k = 0; k < N; k++) { if (!A.run.done) step(A.run, { move: 0, dy: 0, drop: k % 40 === 0 ? 'red' : null }, A.tuning); A.scene.draw({ run: A.run, T: A.tuning, time: performance.now() / 1000, dt: 1 / 60, alpha: 1, aim: true, colour: 'red', fx: {} }); }
      return Math.round((performance.now() - t0) / N * 100) / 100;
    });

    // ---- the title
    await page.goto(URL0); await page.evaluate(() => localStorage.clear()); await page.reload();
    await mode('title'); await page.waitForTimeout(1500);
    await shot('01-title');
    await noSideScroll('title');
    check((await eye()).scale >= 2, 'the picture is scaled by whole pixels', `x${(await eye()).scale}, ${(await eye()).size.join(' x ')} game pixels`);
    check(await page.evaluate(() => { const c = document.getElementById('view'); return getComputedStyle(c).imageRendering === 'pixelated' && c.width * window.gameEye.app.scene.scale >= innerWidth; }), 'crisp pixels, canvas covers the screen');
    for (const sel of ['.cl-title [data-act="play"]', '.cl-title [data-act="map"]', '.cl-title [data-act="settings"]', '.cl-title [data-act="news"]', '.cl-title [data-act="credits"]', '.cl-title [data-act="mute"]']) {
      const b = await page.locator(sel).boundingBox(); check(b && b.height >= 44 && b.width >= 44 && b.x >= 0 && b.x + b.width <= W && b.y + b.height <= H, `title button ${sel.split('"')[1]} is 44 px or more and on screen`);
    }

    // ---- What's new, Credits, Settings from the title
    await press('.cl-title [data-act="news"]'); await page.waitForSelector('.wn-modal'); await page.waitForTimeout(400); await shot('02-whats-new');
    check(await page.evaluate(() => /first night/i.test(document.querySelector('.wn-modal').textContent)), "What's new lists the first night"); await closeAll();
    await press('.cl-title [data-act="credits"]'); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(500); await shot('03-credits');
    check(await page.evaluate(() => /Jersey 15/i.test(document.querySelector('.cr-modal').textContent)), 'Credits name the font'); await closeAll();
    await press('.cl-title [data-act="settings"]'); await page.waitForSelector('.cl-seg'); await page.waitForTimeout(300); await shot('04-settings');
    await press('[data-set="music"][data-v="1"]'); await page.waitForTimeout(150);
    check(await page.evaluate(() => JSON.parse(localStorage.getItem('playground:chimneylight:v1:save')).settings.music === 1), 'a setting is saved at once');
    await press('[data-set="music"][data-v="2"]'); await closeAll();

    if (!QUICK) {
      // ---- the first village, as a new player
      await press('.cl-title [data-act="play"]'); await mode('play'); await page.waitForTimeout(700);
      let s = await eye();
      check(s.village === 'pinewick' && s.lesson === 'fly', 'Play starts the first village with the first lesson', `lesson ${s.lesson}`);
      check(s.tune === 'jingle', 'the village tune is asked for', String(s.tune));
      await shot('05-lesson-fly');
      const h0 = s.h;
      if (phone) {                                                            // a real drag of the thumb: up, then down
        const pt = (x, y) => [{ x, y, id: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(200, 520) });
        for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(200, 520 - 8 * k) }); await page.waitForTimeout(25); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else { await page.keyboard.down('KeyW'); await page.waitForTimeout(450); await page.keyboard.up('KeyW'); }
      await page.waitForTimeout(350); s = await eye();
      check(s.h > h0 + 20, phone ? 'a thumb drag up lifts the sleigh' : 'W lifts the sleigh', `${h0} -> ${s.h}`);
      if (phone) { const pt = (x, y) => [{ x, y, id: 1 }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(200, 400) }); for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(200, 400 + 6 * k) }); await page.waitForTimeout(25); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { await page.keyboard.down('ArrowDown'); await page.waitForTimeout(350); await page.keyboard.up('ArrowDown'); }
      await page.waitForTimeout(300);
      check((await eye()).h < s.h - 10, phone ? 'a drag down lowers it' : 'the down arrow lowers it');
      check((await eye()).gifts === 0 && (await eye()).misses === 0, 'a drag drops nothing');
      await page.waitForFunction(() => window.gameEye.state().lesson === 'drop', null, { timeout: 15000 });
      await page.waitForFunction(() => window.gameEye.state().timeScale < 0.6, null, { timeout: 15000 }).catch(() => {});
      s = await eye(); check(s.lesson === 'drop' && s.timeScale < 0.7, 'the second lesson slows time at the first chimney', `time x${s.timeScale}`);
      await shot('06-lesson-drop');
      s = await pilot(x => x.lit >= 1, 30000);
      check(s.lit >= 1 && s.score > 0, 'a real tap on a gift button puts a gift down the chimney', `lit ${s.lit}, score ${s.score}`);
      await page.waitForTimeout(250); await shot('07-first-gift');
      s = await pilot(x => x.lit >= 6, 60000); await shot('08-play');
      check(s.combo >= 3, 'gifts in a row build a streak', `streak ${s.combo}`);
      check(await page.evaluate(() => !document.querySelector('[data-streak]').hidden && /x\d streak/.test(document.querySelector('[data-streak]').textContent)), 'the streak shows under the HUD');
      const hud = await page.evaluate(() => [...document.querySelectorAll('.cl-hud > *')].map(n => { const r = n.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; }));
      check(hud.every((r, i) => r[0] >= 0 && r[1] <= W && (i === 0 || r[0] >= hud[i - 1][1] - 1)), 'HUD pieces sit side by side inside the screen', JSON.stringify(hud.map(r => r.slice(0, 2))));
      // the menu pauses
      await press('[data-act="menu"]'); await page.waitForSelector('.cl-rows'); await page.waitForTimeout(300);
      const x1 = (await eye()).x; await page.waitForTimeout(500); check((await eye()).x === x1, 'the menu pauses the flight'); await shot('09-menu');
      check(await page.evaluate(() => { const t = document.querySelector('.cl-rows').textContent; return /Report a bug/.test(t) && /Send a lag report/.test(t) && /What's new/.test(t) && /Credits/.test(t) && /Settings/.test(t); }), 'the menu has Report a bug, Send a lag report, What\'s new, Credits, Settings');
      await press('.cl-rows [data-act="report"]'); await page.waitForSelector('.uk-rep-text'); await page.waitForTimeout(300); await shot('10-report'); await closeAll();
      await page.evaluate(() => window.gameEye.app.act('lag')); await page.waitForSelector('.uk-lag-graph'); await page.waitForTimeout(300); await shot('11-lag-report'); await closeAll();
      check((await eye()).mode === 'play', 'back to the flight');
      await page.waitForFunction(() => window.gameEye.state().lesson === 'match' || window.gameEye.state().done, null, { timeout: 5000 }).catch(() => {});
      s = await pilot(x => x.lesson === 'match', 90000); if (s.lesson === 'match') { await page.waitForTimeout(200); await shot('12-lesson-match'); }
      check(s.lesson === 'match', 'the third lesson shows at the first house that asks for a colour');
      s = await pilot(() => false, 90000);
      await mode('result'); await page.waitForTimeout(1600); await shot('13-village-card');
      const save = await page.evaluate(() => JSON.parse(localStorage.getItem('playground:chimneylight:v1:save')));
      check(save.villages.pinewick?.stars >= 2 && save.lesson === true, 'the village card: stars saved, lessons done', `stars ${save.villages.pinewick?.stars}, score ${save.villages.pinewick?.score}`);
      const snd = (await eye()).sounds; check(snd.deliver + (snd.perfect || 0) >= 10 && snd.drop >= 10 && snd.fanfare === 1, 'sounds were played for drops, gifts and the card', JSON.stringify(snd));
      await noSideScroll('village card');
      await press('.cl-result [data-act="next"]'); await mode('play'); await page.waitForTimeout(600);
      s = await eye(); check(s.village === 'frostmill' && !s.lesson, 'Next village flies on, without lessons');
    } else {
      await page.evaluate(() => { const A = window.gameEye.app; A.save.lesson = true; A.save.villages.pinewick = { stars: 3, score: 6000, plays: 1 }; A.persist(); A.start('frostmill'); });
      await mode('play');
    }

    // ---- frame times (the second village, flying)
    await fastForward(8); await page.waitForTimeout(1500);
    run.frames.play = await frameStats(6);
    run.frames.workMs = await workCost();
    check(run.frames.play.median <= 17.5 && run.frames.play.p95 <= 21, 'smooth: frames arrive every 1/60 s', JSON.stringify(run.frames.play));
    check(run.frames.workMs < 4, 'one frame of work is a small part of 16.7 ms', `${run.frames.workMs} ms`);
    if (phone) { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); run.frames.slowCpu = await frameStats(5); run.frames.slowCpuWorkMs = await workCost(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      check(run.frames.slowCpu.median <= 17.5, 'still 60 a second with the processor four times slower', JSON.stringify(run.frames.slowCpu) + ` work ${run.frames.slowCpuWorkMs} ms`); }
    await shot('14-frostmill');

    // ---- a bump (fly low into a roof): shake, bells lost, a safe moment
    const b0 = await page.evaluate(() => { const A = window.gameEye.app; A.run.bells = 5; A.run.sleigh.safe = 0; A.run.sleigh.th = A.tuning.minH; return A.run.bumps; });
    await page.waitForFunction(n => { const A = window.gameEye.app; A.run.sleigh.th = A.tuning.minH; return A.run.bumps > n; }, b0, { timeout: 25000 }).catch(() => {});
    let s2 = await eye(); check(s2.bumps > b0 && s2.safe && s2.combo === 0, 'flying into a roof is a bump', `bumps ${s2.bumps}`); await shot('15-bump');

    // ---- the map
    await page.evaluate(() => { const A = window.gameEye.app; for (const [i, v] of A.book.villages.entries()) if (i < 5) A.save.villages[v.id] = { stars: 3 - (i % 2), score: 6000 + i * 2100, plays: 1 }; A.persist(); A.go('map'); });
    await mode('map'); await page.waitForTimeout(700); await shot('16-villages'); await noSideScroll('villages');
    check(await page.evaluate(() => document.querySelectorAll('.cl-node:not([disabled])').length === 6), 'six villages open on the map once each one before has a star');

    // ---- later villages: owls and smoke, wind and the spire
    for (const [id, secs, name] of [['candlerow', 22, '17-candlerow'], ['bakershill', 30, '18-bakershill'], ['galewood', 34, '19-galewood']]) {
      await page.evaluate(v => window.gameEye.app.start(v), id); await mode('play'); await fastForward(secs); await page.waitForTimeout(1600); await shot(name);
    }
    // a controller (mocked): the stick flies, B drops a red gift, the buttons show B A Y
    if (!phone) {
      await page.evaluate(() => { const pad = { connected: true, axes: [0, -1, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) }; window.__pad = pad; navigator.getGamepads = () => [pad]; });
      const hh = (await eye()).h; await page.waitForTimeout(400);
      await page.evaluate(() => { window.__pad.axes[1] = 0; window.__pad.buttons[1].pressed = true; }); await page.waitForTimeout(120);
      const sp = await eye(); await page.evaluate(() => { window.__pad.buttons[1].pressed = false; });
      check(sp.device === 'pad' && sp.h > hh + 10, 'controller: the stick flies', `${hh} -> ${sp.h}`);
      check(await page.evaluate(() => document.querySelector('[data-hint="red"]').textContent === 'B' && document.querySelector('[data-gift="red"]').getAttribute('aria-pressed') === 'true'), 'controller: B drops red and the buttons show B A Y');
      await shot('20-controller'); await page.evaluate(() => { navigator.getGamepads = () => []; });
    }

    // ---- the last village and midnight
    await page.evaluate(() => window.gameEye.app.start('bellhaven')); await mode('play');
    const len = (await eye()).length; await fastForward(40); await page.waitForTimeout(1600); await shot('21-bellhaven');
    await fastForward((len - (await eye()).x) / 54 - 4);
    await mode('ending');
    await page.waitForFunction(() => window.gameEye.state().ending?.tolls >= 5, null, { timeout: 20000 }); await shot('22-midnight-bells');
    await page.waitForFunction(() => window.gameEye.state().ending?.t >= 12.5, null, { timeout: 30000 }); await shot('23-fireworks');
    let e = await eye(); check(e.ending.tolls === 12, 'the clock strikes twelve', `strokes ${e.ending.tolls}`); check(e.tune === 'silent', 'the quiet carol follows', String(e.tune));
    await page.waitForFunction(() => window.gameEye.state().ending?.t >= 14.2, null, { timeout: 30000 }); await shot('24-over-the-moon');
    await page.waitForSelector('[data-end]:not([hidden])', { timeout: 20000 }); await page.waitForTimeout(1500); await shot('25-midnight-card');
    check(await page.evaluate(() => /Merry Christmas/.test(document.querySelector('[data-end]').textContent) && JSON.parse(localStorage.getItem('playground:chimneylight:v1:save')).ended === true), 'the card after midnight, and it is remembered');
    run.frames.ending = await frameStats(4);
    check(run.frames.ending.median <= 17.5, 'fireworks stay smooth', JSON.stringify(run.frames.ending));
    await noSideScroll('midnight');
    await press('[data-end] [data-act="map"]'); await mode('map'); await page.waitForTimeout(500);
    check(await page.evaluate(() => !!document.querySelector('.cl-node-end')), 'Midnight can be watched again from the map');

    // ---- other sizes: a small phone, a phone on its side
    if (phone) {
      await page.setViewportSize({ width: 360, height: 640 }); await page.waitForTimeout(600); await shot('26-small-phone-map'); await noSideScroll('360 x 640 map');
      check(await page.evaluate(() => { const l = document.querySelector('.cl-map-list'); return l.scrollHeight > l.clientHeight ? getComputedStyle(l).overflowY === 'auto' : true; }), 'the map scrolls when it is taller than the phone');
      await page.evaluate(() => window.gameEye.app.go('title')); await page.waitForTimeout(500); await shot('27-small-phone-title'); await noSideScroll('360 x 640 title');
      check(await page.evaluate(() => [...document.querySelectorAll('.cl-title button')].every(b => { const r = b.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; })), 'every title button fits a 360 x 640 phone');
      await page.setViewportSize({ width: 844, height: 390 }); await page.evaluate(() => window.gameEye.app.start('candlerow')); await mode('play'); await fastForward(15); await page.waitForTimeout(1600); await shot('28-phone-sideways');
      check(await page.evaluate(() => [...document.querySelectorAll('.cl-gift')].every(b => { const r = b.getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight && r.width >= 44; })), 'gift buttons fit a phone on its side');
      await page.setViewportSize({ width: W, height: H });
    }
    check(errors.length === 0, 'no console errors, no browser popups', errors.slice(0, 4).join(' | '));
    run.errors = errors;
  } catch (err) { failed++; console.log('  FAIL (stopped)', String(err.stack || err).slice(0, 700)); run.crash = String(err).slice(0, 300); }
  finally { await browser.close(); }
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
