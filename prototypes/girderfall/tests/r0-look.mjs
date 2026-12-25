// Girderfall round 0 in a real browser: a phone (390 x 844, real touches) then a desktop (1280 x 800, mouse, keys, a
// mocked controller). It plays the first job the way a new player meets it (job card, the guided steps, a tool, taps
// on the walls, a fuse, Detonate, the replay, the stars), opens every window, ties and winches a rope in the sandbox,
// swings the crane, takes the pictures of the big collapses, measures frame times (plain and with the processor slowed
// four times), and fails on any console error or browser popup. Pictures + report.json in shots/r0/.
//   node prototypes/girderfall/tests/r0-look.mjs [--phone | --desktop] [--base http://localhost:8401] [--only flow,windows,rope,crane,shots,frames]
// One browser at a time (tools/browser-guard.cjs holds the machine-wide lock through the Playwright hook).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r0'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const BASE = arg('--base') || 'http://localhost:8401', URL0 = `${BASE}/prototypes/girderfall/`;
const tags = process.argv.includes('--phone') ? ['phone'] : process.argv.includes('--desktop') ? ['desktop'] : ['phone', 'desktop'];
const only = (arg('--only') || 'flow,windows,rope,crane,shots,frames').split(',');
const old = existsSync(join(OUT, 'report.json')) ? JSON.parse(readFileSync(join(OUT, 'report.json'), 'utf8')) : { runs: {} };
const report = { when: new Date().toISOString(), runs: { ...old.runs } };
let failed = 0;

for (const tag of tags) {
  const phone = tag === 'phone', W = phone ? 390 : 1280, H = phone ? 844 : 800;
  console.log(`\n== ${tag}`);
  const run = report.runs[tag] = { ...(report.runs[tag] || {}), when: new Date().toISOString(), checks: 0, frames: { ...(report.runs[tag]?.frames || {}) } };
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
    const shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.jpg`), type: 'jpeg', quality: 82 });
    const eye = () => page.evaluate(() => window.gameEye.state());
    const wait = ms => page.waitForTimeout(ms);
    const until = (fn, a, ms = 30000) => page.waitForFunction(fn, a, { timeout: ms });
    const mode = m => until(x => window.gameEye?.state().mode === x && !window.gameEye.state().loading, m, 45000);
    const press = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
    const tapAt = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await wait(250); };
    const noSideScroll = async where => check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.body.scrollWidth <= innerWidth + 1), `no sideways scroll (${where})`);
    const closeAll = async () => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.uk-shade, .wn-modal, .cr-modal, .gdlg')); i++) { await page.keyboard.press('Escape'); await wait(250); } };
    const unlock = () => page.evaluate(() => { const A = window.gameEye.app; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });
    const start = async (id, opts = {}) => { await page.evaluate(([id, o]) => window.gameEye.app.startJob(id, { brief: false, ...o }), [id, opts]); await until(([id]) => { const s = window.gameEye.state(); return s.job === id && !s.loading && (s.mode === 'play' || s.mode === 'sandbox'); }, [id]); await wait(700); };
    /** Where a part is on screen (a point on it that the HUD does not cover), found by asking the picture what is there. */
    const partPoint = (test, face = null) => page.evaluate(([src, face]) => {
      const A = window.gameEye.app, v = A.view, f = new Function('p', `return (${src})(p)`), r = A.screens.reserve();
      for (const p of v.pieces.values()) {
        if (!f(p)) continue;
        for (const off of [[0, 0, 0], [0, 0.4, 0], [0, -0.4, 0], [0.5, 0, 0], [-0.5, 0, 0], [0, 0, 0.5], [0, 0, -0.5]]) {
          const [x, y, front] = v.project([p.pos[0] + off[0], p.pos[1] + off[1], p.pos[2] + off[2]]);
          if (!front || x < 12 || x > innerWidth - 60 || y < r.top + 6 || y > innerHeight - r.bottom - 6) continue;
          const hit = v.pick(x, y); if (hit && hit.piece === p.id && document.elementFromPoint(x, y) === document.getElementById('view')) return { x, y, id: p.id };
        }
      }
      return null;
    }, [test.toString(), face]);
    const frameStats = async secs => {
      await page.evaluate(() => { window.gameEye.app.frames.length = 0; });
      await wait(secs * 1000);
      return page.evaluate(() => { const A = window.gameEye.app, f = A.frames.slice(2).sort((a, b) => a - b), at = q => Math.round(f[Math.min(f.length - 1, Math.floor(f.length * q))] * 10) / 10; return { n: f.length, median: at(0.5), p95: at(0.95), p99: at(0.99), worst: at(1), over34: f.filter(x => x > 34).length, simMs: Math.round(A.simMs * 10) / 10, quality: A.view.quality }; });
    };
    const hold = async (sel, ms) => { const b = await page.locator(sel).first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; if (phone) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 5 }] }); await wait(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await page.mouse.move(x, y); await page.mouse.down(); await wait(ms); await page.mouse.up(); } await wait(200); };

    await page.goto(URL0); await page.evaluate(() => localStorage.clear()); await page.reload();
    await mode('title'); await wait(1800);

    if (only.includes('flow')) {
      // ---- the title
      await shot('01-title');
      await noSideScroll('title');
      check(await page.evaluate(() => [...document.querySelectorAll('.gf-title button')].every(b => { const r = b.getBoundingClientRect(); return r.height >= 44 && r.right <= innerWidth && r.bottom <= innerHeight; })), 'title buttons are 44 px tall or more and on screen');
      let s = await eye();
      check(s.quality && s.fx.pieces > 20, 'a site turns behind the title', `${s.fx.pieces} parts, quality ${s.quality}`);
      // ---- the first job: card, guided steps, a tool, taps on walls
      await press('[data-act="play"]'); await mode('play'); await wait(900);
      check(await page.locator('[data-brief]').isVisible(), 'the job card opens first');
      await shot('02-job-card');
      await press('[data-act="begin"]'); await wait(500);
      check(/Charge/.test(await page.locator('[data-coach]').innerText()), 'guided step 1 names the tool');
      await press('[data-tool="charge"]'); await wait(300);
      check((await eye()).tool === 'charge' && /wall/.test(await page.locator('[data-coach]').innerText()), 'the tool is picked and step 2 shows');
      await shot('03-tool-picked');
      const spots = [p => p.tag === 'wall' && p.pos[1] < 1.6 && p.pos[2] > 1.9, p => p.tag === 'wall' && p.pos[1] < 1.6 && p.pos[0] > 2.3, p => p.tag === 'wall' && p.pos[1] < 1.6 && p.pos[0] < -2.3, p => p.tag === 'wall' && p.pos[1] < 1.6 && p.pos[2] < -1.9];
      // a tap on each wall; a real drag turns the view to reach the walls at the back
      const dragView = async () => { const y = H * 0.3; if (phone) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y, id: 3 }] }); for (let k = 1; k <= 12; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 60 + k * 22, y, id: 3 }] }); await wait(20); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await page.mouse.move(200, y); await page.mouse.down(); for (let k = 1; k <= 12; k++) { await page.mouse.move(200 + k * 22, y); await wait(20); } await page.mouse.up(); } await wait(900); };
      const done = new Set(); let dragOk = true;
      for (let round = 0; round < 6 && done.size < 4; round++) {
        for (const [i, sp] of spots.entries()) { if (done.has(i)) continue; const pt = await partPoint(sp); if (!pt) continue; const before = (await eye()).charges.length; await tapAt(pt.x, pt.y); await wait(250); if ((await eye()).charges.length > before) done.add(i); }
        if (done.size < 4) { const yaw0 = await page.evaluate(() => window.gameEye.app.view.cam.tYaw), n0 = (await eye()).charges.length; await dragView(); dragOk = dragOk && Math.abs(await page.evaluate(() => window.gameEye.app.view.cam.tYaw) - yaw0) > 0.8 && (await eye()).charges.length === n0; }
      }
      check(dragOk, 'a drag turns the view and places nothing');
      s = await eye();
      check(s.charges.length === 4 && s.spent === 600, 'four taps on four walls stick four charges and take their price', `${s.charges.length} charges, $${s.spent} spent`);
      check(/Detonate/.test(await page.locator('[data-coach]').innerText()), 'step 3 points at Detonate');
      // a fuse: tap a charge's tag, lengthen it
      const tagSel = `.gf-mark.charge[data-id="${s.charges[0].id}"]`;
      await page.evaluate(() => window.gameEye.app.act('tool', { tool: '' })); await wait(200);
      await press(tagSel); await wait(300);
      check(await page.locator('[data-ctx]').isVisible(), 'tapping a charge tag opens its bar');
      await press('[data-act="fuse"][data-d="0.5"]'); await press('[data-act="fuse"][data-d="0.5"]'); await wait(300);
      s = await eye();
      check(s.charges.find(c => c.id === s.sel?.id)?.delay === 1, 'the fuse is 1 second after two presses', JSON.stringify(s.charges.map(c => c.delay)));
      await shot('04-charges-placed');
      await noSideScroll('play');
      // ---- detonate
      await press('[data-act="detonate"]');
      await wait(450); await shot('05-blast');
      await wait(900); await shot('06-collapse');
      // (if a wall is still up, the last charge goes on it: what a player would do)
      const over = () => page.evaluate(() => window.gameEye.state().replaying || !!window.gameEye.state().result);
      for (let t = 0; t < 14 && !(await over()); t++) await wait(1000);
      if (!(await over())) { await press('[data-tool="charge"]'); const pt = await partPoint(p => p.tag === 'wall' && p.kind === 'part'); if (pt) { await tapAt(pt.x, pt.y); await press('[data-act="detonate"]'); } }
      await until(() => window.gameEye.state().replaying || window.gameEye.state().result, null, 40000);
      s = await eye();
      check(s.sim.fractures > 3 && s.sim.shatters > 0, 'walls broke up and windows shattered', `${s.sim.fractures} parts broken, ${s.sim.shatters} panes, ${s.sim.breaks} joints`);
      check((s.sounds.boom || 0) >= 4 && (s.sounds.crumble || 0) > 0 && (s.sounds.glass || 0) > 0, 'blasts, crumbling and glass were heard', JSON.stringify(s.sounds));
      if (s.replaying) { await wait(1500); await shot('07-replay'); check(await page.locator('[data-replay]').isVisible(), 'the slow-motion replay plays after the job'); await press('[data-act="replay-skip"]'); await wait(600); }
      s = await eye();
      check(s.result?.won && s.result.stars >= 1, 'the cottage is down: the job is won', JSON.stringify(s.result));
      check(await page.locator('[data-result]').isVisible() && s.stars.cottage >= 1, 'the result card shows and the stars are saved');
      await wait(1300); await shot('08-result');
      check(await page.evaluate(() => { const c = document.querySelector('[data-result]').getBoundingClientRect(); return c.left >= 0 && c.right <= innerWidth && c.bottom <= innerHeight && c.top >= 0; }), 'the result card fits the screen');
      await press('[data-result] [data-act="replay"]'); await wait(1200);
      check((await eye()).replaying, 'Replay on the card plays it again');
      await tapAt(W / 2, H / 2); await wait(500);
      check(!(await eye()).replaying, 'a tap ends the replay');
      await press('[data-result] [data-act="next"]'); await mode('play'); await wait(800);
      check((await eye()).job === 'chimney', 'Next job opens the second job');
      await shot('09-job-two');
      await press('[data-brief] [data-act="begin"]'); await wait(300);
      // ---- jobs list
      await page.evaluate(() => window.gameEye.app.act('jobs')); await mode('jobs'); await wait(500);
      await shot('10-jobs');
      await noSideScroll('jobs');
      check(await page.evaluate(() => { const c = [...document.querySelectorAll('.gf-jobcard')]; return c.length === window.gameEye.app.jobs.length && c[0].querySelector('.gf-stars') && c[2].disabled && /Finish job/.test(c[2].innerText); }), 'the list shows every job, stars on the first, the third locked with its reason');
      check(await page.evaluate(() => { const l = document.querySelector('[data-joblist]'); l.scrollTop = 99999; const last = l.lastElementChild.getBoundingClientRect(); return last.bottom <= innerHeight + 1; }), 'the list scrolls to its last job');
    }

    if (only.includes('windows')) {
      await page.evaluate(() => window.gameEye.app.go('title')); await mode('title'); await wait(500);
      for (const [act, sel, name] of [['settings', '.gf-seg', '11-settings'], ['help', '.gf-helplist', '12-help'], ['news', '.wn-modal', '13-whats-new'], ['credits', '.cr-modal', '14-credits']]) {
        await press(`.gf-title [data-act="${act}"]`); await page.waitForSelector(sel, { timeout: 8000 }); await wait(500); await shot(name);
        await noSideScroll(act); await closeAll();
      }
      await press('.gf-title [data-act="settings"]'); await page.waitForSelector('.gf-seg');
      await press('[data-set="quality"][data-v="low"]'); await wait(600);
      check((await eye()).quality === 'low', 'Picture quality Low is used at once');
      await press('[data-set="quality"][data-v="auto"]'); await press('[data-set="shake"][data-v="false"]'); await wait(300);
      check(await page.evaluate(() => window.gameEye.app.view.shakeOn === false), 'Camera shake Off reaches the camera');
      await press('[data-set="shake"][data-v="true"]'); await closeAll();
      await page.reload(); await mode('title');
      check(await page.evaluate(() => window.gameEye.app.save.settings.quality === 'auto' && window.gameEye.app.save.settings.shake === true), 'settings are kept on this device');
      await unlock(); await start('office');
      await press('[data-act="menu"]'); await page.waitForSelector('.gf-rows'); await wait(300); await shot('15-menu');
      check(await page.evaluate(() => ['report', 'lag', 'restart', 'jobs', 'settings', 'news', 'credits', 'help', 'title'].every(a => document.querySelector(`.gf-rows [data-act="${a}"]`))), 'the menu has Report a bug, Send a lag report and the rest');
      await page.evaluate(() => window.gameEye.app.act('report')); await page.waitForSelector('.uk-rep-text'); await wait(300); await shot('16-report'); await closeAll();
      await page.evaluate(() => window.gameEye.app.act('lag')); await page.waitForSelector('.uk-lag-graph'); await wait(300); await shot('17-lag-report'); await closeAll();
    }

    if (only.includes('rope')) {
      // ---- sandbox: tie a rope from the top of the office to the ground, winch it, cut it
      await unlock(); await start('office', { sandbox: true });
      await press('[data-tool="rope"]'); await wait(300);
      const top = await partPoint(p => p.tag === 'beam' && p.pos[1] > 15 && p.pos[2] > 3.5);
      check(!!top, 'a top beam can be reached on screen');
      await tapAt(top.x, top.y);
      // a spot of bare ground on screen, clear of the HUD, a good way from the building
      const ground = await page.evaluate(() => { const A = window.gameEye.app, v = A.view, r = A.screens.reserve(); for (let y = innerHeight - r.bottom - 20; y > r.top + 40; y -= 24) for (const x of [innerWidth * 0.3, innerWidth * 0.5, innerWidth * 0.7, innerWidth * 0.15]) { const hit = v.pick(x, y); if (hit && !hit.piece && Math.hypot(hit.at[0], hit.at[2]) > 14 && document.elementFromPoint(x, y) === document.getElementById('view')) return { x, y }; } return null; });
      check(!!ground, 'bare ground can be reached on screen');
      const gx = ground.x, gy = ground.y;
      if (!phone) { await page.mouse.move(gx, gy); await wait(200); await shot('18-rope-tying'); }
      await tapAt(gx, gy); await wait(500);
      let s = await eye();
      check(s.ropes.filter(r => r.placed).length === 1 && s.sel?.kind === 'rope', 'two taps tie a rope and pick it', `${s.ropes.length} rope(s)`);
      const len0 = s.ropes.find(r => r.placed).len;
      await hold('[data-act="winch"][data-dir="-1"]', 2600);
      s = await eye(); const r1 = s.ropes.find(r => r.placed);
      check(r1 && r1.len < len0 - 1.5 && r1.winch === 0, 'holding Pull in winds the rope in, letting go stops it', `${len0} m -> ${r1?.len} m`);
      check((s.sounds.motor || 0) >= 1, 'the winch motor is heard');
      await hold('[data-act="winch"][data-dir="-1"]', 5200); await wait(400);
      s = await eye();
      check(s.sim.shatters > 0 || s.sim.bends > 0 || s.ropes.find(r => r.placed)?.tension > 100000, 'the winch pulls on the building (glass cracks, steel bends or the rope is tight)', `${s.sim.shatters} panes, ${s.sim.bends} bends, tension ${s.ropes.find(r => r.placed)?.tension}`);
      await shot('19-rope-winched');
      check(await page.evaluate(() => [...document.querySelectorAll('.gf-low button, .gf-top button, .gf-side button')].every(b => { const r = b.getBoundingClientRect(); return r.width === 0 || (r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5); })), 'every HUD button is on screen (five tools, the rope bar, Detonate)');
      await press('[data-act="cut"]'); await wait(500);
      s = await eye();
      check(s.ropes.filter(r => r.placed).length === 0 && (s.sounds.snap || 0) >= 1, 'Cut cuts the rope with a snap');
      // sandbox: site list
      await page.evaluate(() => window.gameEye.app.act('sites')); await page.waitForSelector('[data-site]'); await wait(300); await shot('20-sandbox-sites'); await closeAll();
    }

    if (only.includes('crane')) {
      await unlock(); await start('depot');
      const tagBox = await page.locator('.gf-mark.crane').first().boundingBox();
      check(!!tagBox && tagBox.width >= 44 && tagBox.height >= 44, 'the crane has a tag of 44 px or more');
      await press('.gf-mark.crane'); await wait(300);
      check(await page.locator('[data-ctx] [data-act="crane"]').first().isVisible(), 'tapping the crane opens Swing / Raise / Lower / Drop');
      await shot('21-crane-picked');
      const a0 = (await eye()).cranes[0].angle;
      await hold('[data-act="crane"][data-slew="1"]', 2400);
      let s = await eye();
      check(Math.abs(s.cranes[0].angle - a0) > 0.5 && s.spent > 20, 'holding Swing turns the crane and costs crane time', `turned ${Math.round((s.cranes[0].angle - a0) * 100) / 100} rad, $${Math.round(s.spent)} spent`);
      await hold('[data-act="crane"][data-slew="-1"]', 2600); await wait(300); await shot('22-crane-swing');
      if (!phone) { // keys steer the picked crane too
        const a1 = (await eye()).cranes[0].angle; await page.keyboard.down('KeyA'); await wait(1200); await page.keyboard.up('KeyA'); await wait(300);
        check(Math.abs((await eye()).cranes[0].angle - a1) > 0.2, 'A / D swing the picked crane');
      }
      await press('[data-act="drop"]'); await wait(700);
      check((await eye()).cranes[0].dropped, 'Drop ball lets the ball go');
    }

    if (only.includes('shots')) {
      // ---- pictures of the big moments (the solutions the node test plays, set off through the page)
      await unlock();
      const blow = async (id, plan, { waits = [0.6, 2.2, 4.5], yaw = null, zoom = 1, slow = false } = {}) => {
        await start(id);
        if (yaw != null) await page.evaluate(([y, z]) => { const v = window.gameEye.app.view; v.cam.tYaw = y; v.zoom(z); }, [yaw, zoom]); await wait(900);
        await page.evaluate(src => { const A = window.gameEye.app, P = [...A.view.pieces.values()]; const place = (tool, p, at) => A.link.act({ type: 'place', tool, piece: p.id, at: at || [...p.pos] }); new Function('A', 'P', 'place', src)(A, P, place); if (!A.job.acted) A.link.act({ type: 'detonate' }); A.job.acted = true; }, plan);
        let t = 0; for (const [i, w] of waits.entries()) { await wait((w - t) * 1000); t = w; await shot(`3${i}-${id}`); }
      };
      await blow('office', `for (const p of P.filter(p => p.tag === 'column' && p.pos[1] < 2 && p.pos[0] < 3).slice(0, 8)) place('cutter', p);`, { waits: [0.5, 2.6, 5] });
      await blow('stacks', `const f = P.filter(p => p.bid === 's1' && p.pos[1] < 1.3).sort((a, b) => b.pos[0] - a.pos[0]); place('charge', f[0]);`, { waits: [1.6, 3.4, 5.6] });
      await blow('pair', `for (const p of P.filter(p => p.bid === 'tall' && p.tag === 'column' && p.pos[1] < 2 && p.pos[0] > -9)) place('cutter', p);`, { waits: [2.2, 4.2, 6.5] });
      await blow('tower', `for (const p of P.filter(p => p.bid === 'meridian' && p.tag === 'column' && p.pos[1] < 2 && p.pos[2] > -1).slice(0, 6)) place('cutter', p); for (const p of P.filter(p => p.bid === 'meridian' && p.tag === 'column' && p.pos[1] > 3.3 && p.pos[1] < 5 && p.pos[2] > 3).slice(0, 3)) place('cutter', p);`, { waits: [0.8, 3.6, 6.5] });
      await blow('swing', `const r = A.view.extras.ropes.find(r => Math.min(r.a[0], r.b[0]) < -12); A.link.act({ type: 'cut', id: r.id }); A.job.acted = true;`, { waits: [1.2, 2.6, 4.4] });
      await blow('mill', `const f = P.filter(p => p.bid === 'millstack' && p.pos[1] < 1.3).sort((a, b) => a.pos[0] - b.pos[0]); place('charge', f[0]); const w = P.filter(p => p.bid === 'mill' && p.tag === 'wall' && p.pos[1] < 1.6); for (const p of [w.find(p => p.pos[2] < -4 && p.pos[0] < -6), w.find(p => p.pos[2] > 4 && p.pos[0] < -6), w.find(p => p.pos[0] < -11.5), w.find(p => p.pos[0] > -1.5)].filter(Boolean)) place('charge', p); const fl = P.filter(p => p.bid === 'mill' && p.tag === 'floor' && p.pos[1] < 3.5); place('blast', fl[Math.floor(fl.length / 2)]);`, { waits: [0.6, 2.6, 4.6] });
      await blow('neighbour', `for (const p of P.filter(p => p.bid === 'tower' && p.tag === 'column' && p.pos[1] < 2 && p.pos[0] < 0)) place('cutter', p);`, { waits: [2, 4, 6] });
    }

    if (only.includes('frames')) {
      // ---- frame times at this size: at rest, in the biggest collapse, and the same with the processor slowed 4x
      await unlock();
      const collapse = async label => {
        await start('tower'); await wait(600);
        const rest = await frameStats(3);
        await page.evaluate(() => { const A = window.gameEye.app, P = [...A.view.pieces.values()]; for (const p of P.filter(p => p.bid === 'meridian' && p.tag === 'column' && p.pos[1] < 2 && p.pos[2] > -1).slice(0, 6)) A.link.act({ type: 'place', tool: 'cutter', piece: p.id, at: [...p.pos] }); A.link.act({ type: 'detonate' }); A.job.acted = true; });
        const fall = await frameStats(8);
        run.frames[label] = { rest, collapse: fall };
        console.log(`  frames (${label})  at rest: median ${rest.median} ms, 95% ${rest.p95}, worst ${rest.worst} | in the collapse of the 12-storey tower: median ${fall.median} ms, 95% ${fall.p95}, 99% ${fall.p99}, worst ${fall.worst}, ${fall.over34} of ${fall.n} over 34 ms; physics ${fall.simMs} ms a step; quality ${fall.quality}`);
        return fall;
      };
      const plain = await collapse('plain');
      check(plain.median <= 20, 'the collapse runs at about 60 frames a second', `median ${plain.median} ms`);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const slow = await collapse('cpu4x');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      check(slow.median <= 40, 'with the processor slowed four times it still draws 25 or more frames a second', `median ${slow.median} ms, quality ${slow.quality}`);
      // the slowing above reaches the page's own thread only, not the physics worker. To see what a processor four times slower
      // does to the physics, run it on the page (?main=1) with the same slowing: the world runs slower, the count below says by how much
      await page.goto(URL0 + '?main=1'); await mode('title'); await wait(800);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const onPage = await collapse('cpu4x-physics-on-page');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      console.log(`  with the physics on the page and the processor slowed 4x: a physics step takes ${onPage.simMs} ms (16.7 ms is real time), frames: median ${onPage.median} ms`);
      await page.goto(URL0); await mode('title'); await wait(500);
    }

    if (!phone && only.includes('flow')) {
      // ---- keys and a controller on the first job
      await page.evaluate(() => { const A = window.gameEye.app; A.startJob('cottage', { brief: false }); }); await until(() => window.gameEye.state().job === 'cottage' && !window.gameEye.state().loading); await wait(700);
      await page.keyboard.press('Digit1'); await wait(200);
      check((await eye()).tool === 'charge', 'the 1 key picks the Charge');
      check(await page.evaluate(() => document.body.dataset.device === 'keys' && !!document.querySelector('.gf-tool kbd')), 'key hints show on the tools while keys are in use');
      const pt = await partPoint(p => p.tag === 'wall' && p.pos[1] < 1.6 && p.pos[2] > 1.9);
      await page.mouse.move(pt.x, pt.y); await wait(200); await page.mouse.click(pt.x, pt.y); await wait(400);
      check((await eye()).charges.length === 1, 'a click places it');
      await page.keyboard.press('Space'); await wait(1200);
      check((await eye()).sim.fractures > 0, 'Space detonates');
      // a controller: the left stick moves a pointer, A presses what is under it
      await page.evaluate(() => { const A = window.gameEye.app; A.startJob('cottage', { brief: false }); }); await until(() => window.gameEye.state().job === 'cottage' && !window.gameEye.state().loading && window.gameEye.state().sim?.fractures === 0); await wait(700);
      await page.evaluate(() => { const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; window.fakePad = pad; navigator.getGamepads = () => [pad]; });
      const tb = await page.locator('[data-tool="charge"]').boundingBox();
      await page.evaluate(([x, y]) => { const c = window.gameEye.app.input.cursor; c.x = x; c.y = y; window.fakePad.axes[0] = 0.3; }, [tb.x + tb.width / 2 - 20, tb.y + tb.height / 2]); await wait(200);
      await page.evaluate(() => { window.fakePad.axes[0] = 0; window.fakePad.buttons[0].pressed = true; }); await wait(150); await page.evaluate(() => { window.fakePad.buttons[0].pressed = false; }); await wait(250);
      check((await eye()).tool === 'charge' && (await eye()).device === 'pad', 'controller: A on the Charge button picks it');
      const pt2 = await partPoint(p => p.tag === 'wall' && p.pos[1] < 1.6 && p.pos[2] > 1.9);
      await page.evaluate(([x, y]) => { const c = window.gameEye.app.input.cursor; c.x = x; c.y = y; window.fakePad.buttons[0].pressed = true; }, [pt2.x, pt2.y]); await wait(150); await page.evaluate(() => { window.fakePad.buttons[0].pressed = false; }); await wait(400);
      check((await eye()).charges.length === 1, 'controller: A on a wall places the charge');
      await shot('40-controller');
      await page.evaluate(() => { window.fakePad.buttons[2].pressed = true; }); await wait(150); await page.evaluate(() => { window.fakePad.buttons[2].pressed = false; }); await wait(1000);
      check((await eye()).sim.fractures > 0, 'controller: X detonates');
      await page.evaluate(() => { navigator.getGamepads = () => []; });
    }

    check(errors.length === 0, 'no console errors, no browser popups', errors.slice(0, 4).join(' | '));
    run.errors = errors;
  } catch (e) { check(false, 'the run finished', String(e.stack || e).slice(0, 500)); }
  await browser.close();
}
report.failed = failed;
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(failed ? `\n${failed} check(s) FAILED` : '\nall checks passed');
process.exit(failed ? 1 : 0);
