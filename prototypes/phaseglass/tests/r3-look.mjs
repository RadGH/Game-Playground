// Phaseglass R3 in a real browser, a phone (390 × 844, real touches) then a desktop (1280 × 800, mouse + keys). It
// starts from a save with chapters 1-3 solved (tests/r2-look.mjs plays those from a first visit) and checks what R3
// adds: Open Water on the title, the map of chapter 4, the passage into it (the water parts into two colours), Two
// Waters solved by real drags, Either Or by a real tap, every chapter 4 level solved in the page, touch feedback and
// its setting, the ending (a part per chapter, the ring, its card, Watch again, skip), Open Water (its tray, a real
// drag and tap, lights, glass, the four waters, the fold, Save picture, the setup kept over a reload), Calm with
// Reduce motion, frame times, 0 console errors, no browser popup. Pictures + report.json in shots/r3/.
//   node prototypes/phaseglass/tests/r3-look.mjs [--phone | --desktop] [--base http://localhost:8401]
// One browser at a time (tools/browser-guard.cjs holds the machine-wide lock through the Playwright hook).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r3'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const BASE = arg('--base') || 'http://localhost:8401';
const only = process.argv.includes('--phone') ? ['phone'] : process.argv.includes('--desktop') ? ['desktop'] : ['phone', 'desktop'];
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
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 1, acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g/.test(m.text())) errors.push(m.text().slice(0, 300)); });
    page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 400)));
    page.on('dialog', d => { errors.push('BROWSER POPUP ' + d.message()); d.dismiss(); });
    const cdp = await ctx.newCDPSession(page);
    const shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.jpg`), type: 'jpeg', quality: 86 });
    const eye = () => page.evaluate(() => window.gameEye.state());
    const mode = m => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 20000 });
    const press = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
    const pressTo = async (sel, m) => {
      await press(sel);
      const ok = await page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 5000 }).then(() => true, () => false);
      if (!ok) { run.retries = (run.retries || 0) + 1; console.log('  (the press on', sel, 'did not land: pressing again)'); await press(sel); }
      await mode(m);
    };
    const drag = async (from, to, steps = 24) => {
      if (phone) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from[0], y: from[1], id: 1 }] });
        for (let k = 1; k <= steps; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from[0] + (to[0] - from[0]) * k / steps, y: from[1] + (to[1] - from[1]) * k / steps, id: 1 }] }); await page.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(from[0], from[1]); await page.mouse.down();
        for (let k = 1; k <= steps; k++) { await page.mouse.move(from[0] + (to[0] - from[0]) * k / steps, from[1] + (to[1] - from[1]) * k / steps); await page.waitForTimeout(16); }
        await page.mouse.up();
      }
      await page.waitForTimeout(120);
    };
    const tapAt = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await page.waitForTimeout(150); };
    // bring light i onto its listed answer with real drags (a slow finger moves a light by less than itself, so it may take a few)
    // The game does not pay back the slack before a drag starts (12 px for a finger, 6 for a mouse), so the finger
    // travels that much further than the light must: in even 6.5 px steps (quick enough to be one to one) the drag
    // starts at the second step on a phone (13 px gone) and at the first with a mouse (6.5 px).
    const dragToAnswer = async i => {
      for (let k = 0; k < 4; k++) {
        const s = await eye(), l = s.sources[i], a = s.answer[i], d = Math.hypot(a.sx - l.sx, a.sy - l.sy);
        if (d < 3) return true;
        const ux = (a.sx - l.sx) / d, uy = (a.sy - l.sy) / d, len = d + (phone ? 13 : 6.5), pts = [];
        for (let p = 6.5; p < len; p += 6.5) pts.push(p); pts.push(len);
        const at = p => [l.sx + ux * p, l.sy + uy * p];
        if (phone) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: l.sx, y: l.sy, id: 1 }] });
          for (const p of pts) { const [x, y] = at(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(12); }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else { await page.mouse.move(l.sx, l.sy); await page.mouse.down(); for (const p of pts) { await page.mouse.move(...at(p)); await page.waitForTimeout(12); } await page.mouse.up(); }
        await page.waitForTimeout(150);
      }
      const s = await eye(); return Math.hypot(s.sources[i].sx - s.answer[i].sx, s.sources[i].sy - s.answer[i].sy) < 7;
    };
    // put every light on the level's listed answer through the game's own play object (the road the drags take)
    const answer = () => page.evaluate(() => { const P = window.gameEye.app.play; P.level.answer.forEach((a, i) => { if (!a) return; if (a.x != null) { P.grab(i); P.moveTo(i, a.x, a.y); } for (let k = 0; k < 3 && a.tone != null && P.state.sources[i].tone !== a.tone; k++) P.flip(i); for (let k = 0; k < 3 && a.pitch != null && P.state.sources[i].pitch !== a.pitch; k++) P.flip(i); }); });
    const solvedWithin = ms => page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: ms }).then(() => true, () => false);
    const frames = (ms = 3000) => page.evaluate(ms => new Promise(done => { const d = []; let last = 0; const t0 = performance.now(); const f = t => { if (last) d.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else { d.sort((a, b) => a - b); done({ n: d.length, median: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d[d.length - 1].toFixed(1) }); } }; requestAnimationFrame(f); }), ms);
    const onScreen = sel => page.evaluate(([sel, W, H]) => [...document.querySelectorAll(sel)].filter(b => b.offsetParent).every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= W + 0.5 && r.top >= 0 && r.bottom <= H + 0.5; }), [sel, W, H]);
    const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth);

    await page.goto(`${BASE}/prototypes/phaseglass/?t=${Date.now()}`);
    await page.waitForFunction(() => window.gameEye?.app.levels, null, { timeout: 60000 });
    await page.evaluate(() => { const A = window.gameEye.app; localStorage.clear(); A.save.warned = true; for (const l of A.levels) if (l.chapter !== 'colours') { A.save.solved[l.id] = { at: 1, moves: 6, seconds: 40 }; A.save.seen[l.chapter] = true; } A.persist(); });
    await page.reload(); await mode('title'); await page.waitForTimeout(1200);

    // ---- the title: Open Water is there (chapter 1 is finished), and the game goes on at chapter 4
    await shot('01-title');
    const t = await page.evaluate(() => ({ free: !!document.querySelector('.pg-title [data-act="free"]'), play: document.querySelector('[data-act="play"]').innerText }));
    check(t.free && t.play.includes('Colours') && t.play.includes('Two Waters'), 'the title offers Open Water and continues at Colours · Two Waters', JSON.stringify(t));
    check(await onScreen('.pg-title button') && await noSideScroll(), 'every title button is thumb-sized and on the screen; no sideways scroll');
    check((await eye()).mood === 'colours', 'the title wears the colours of chapter 4');

    // ---- the map of chapter 4
    await pressTo('.pg-title [data-act="levels"]', 'levels'); await page.waitForTimeout(1800); await shot('02-map-colours');
    let s = await eye();
    const map = await page.evaluate(() => { const n = [...document.querySelectorAll('.pg-node')], r = n.map(b => b.querySelector('.pg-node-pic').getBoundingClientRect()), c = r.map(q => [q.left + q.width / 2, q.top + q.height / 2]); let near = 1e9; c.forEach((p, i) => c.forEach((q, j) => { if (j > i) near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1])); })); const all = n.map(b => b.getBoundingClientRect()); return { n: n.length, open: n.filter(b => b.classList.contains('is-open')).length, near: Math.round(near), l: Math.min(...all.map(q => q.left)), r: Math.max(...all.map(q => q.right)), head: document.querySelector('[data-map-head]').innerText, duo: window.gameEye.state().duo, toneN: window.gameEye.app.view.uniforms.uToneN.value.toArray() }; });
    check(s.page === 3 && s.mood === 'colours' && map.n === 7 && map.open === 2 && /chapter 4/i.test(map.head) && map.head.includes('Colours'), 'the map opens on chapter 4, Colours: seven levels, two open', JSON.stringify(map));
    check(map.near > 72 && map.l >= 0 && map.r <= W + 0.5 && await noSideScroll(), 'its seven buttons stand apart and on the screen', `${map.near} px`);
    check(map.duo > 0.9 && map.toneN[0] > 0 && map.toneN[1] > 0, 'the map\'s own water is two colours of light', JSON.stringify(map.toneN));
    await page.evaluate(() => window.gameEye.app.act('page', { page: 4 })); await page.waitForFunction(() => window.gameEye.state().page === 4); await page.waitForTimeout(900); await shot('03-map-still-to-come');
    check(await page.evaluate(() => document.querySelectorAll('.pg-later').length === 1 && document.querySelector('.pg-later').innerText.includes('Drift') && !document.querySelector('[data-act="ending"]')), 'the last page: Drift still to come, and no ending to watch yet');
    await page.evaluate(() => window.gameEye.app.act('page', { page: 3 })); await page.waitForFunction(() => window.gameEye.state().page === 3); await page.waitForTimeout(900);

    // ---- the passage into chapter 4: the water folds three ways and parts into two colours
    await pressTo('.pg-node[data-level="two-waters"]', 'passage'); await page.waitForTimeout(900);
    let ps = await page.evaluate(() => { const A = window.gameEye.app, u = A.view.uniforms; return { fold: u.uFold.value.w, n: u.uFold.value.z, duo: u.uDuo.value, toneN: u.uToneN.value.toArray(), mood: A.view.mood, voice: A.audio.chapter, card: !document.querySelector('[data-pass]').hidden }; });
    check(ps.fold > 0 && ps.n === 3 && ps.toneN[0] === 2 && ps.toneN[1] === 2 && ps.mood === 'colours' && ps.voice === 'colours' && !ps.card, 'the passage: the water starts to fold three ways, four lights in two families, the sound moves to the new chapter', JSON.stringify(ps));
    await page.waitForFunction(() => !document.querySelector('[data-pass]').hidden, null, { timeout: 8000 }); await page.waitForTimeout(1000); await shot('04-passage-colours');
    ps = await page.evaluate(() => ({ duo: window.gameEye.app.view.uniforms.uDuo.value, text: document.querySelector('[data-pass]').innerText }));
    check(ps.duo > 0.9 && /chapter 4/i.test(ps.text) && ps.text.includes('Colours'), 'then the card: Chapter 4, Colours, over water of two colours', JSON.stringify(ps));
    run.frames.passage = await frames(2000);
    await pressTo('[data-act="enter"]', 'play'); await page.waitForTimeout(1400);

    // ---- Two Waters, by real drags
    s = await eye(); await shot('05-two-waters');
    check(s.level === 'two-waters' && !s.solved && s.duo > 0.9 && s.targets.map(t => t.tone).join() === '0,1' && s.sources.map(x => x.tone).join() === '0,1,0,1', 'Two Waters starts unsolved: a rose bud and a blue bud, two lights of each colour', JSON.stringify(s.targets));
    check((await page.locator('[data-line]').innerText()).includes('Rose ripples only meet rose'), 'the level says the rule in one line');
    check(await page.evaluate(() => { const p = [...document.querySelectorAll('[data-pips] .pg-pip')]; return p.length === 2 && p[0].classList.contains('is-rose') && p[1].classList.contains('is-blue'); }), 'the pips wear their buds\' colours');
    const rose0 = s.targets[0].I;
    const okB = await dragToAnswer(3); await page.waitForTimeout(500);
    s = await eye();
    check(okB && Math.abs(s.targets[0].I - rose0) < 0.011 && s.targets[1].ok && !s.solved, 'the blue light is dragged into place: the blue bud opens, and the rose water has not changed', `rose ${rose0} → ${s.targets[0].I}`);
    const okA = await dragToAnswer(2);
    check(okA && await solvedWithin(6000), 'then the rose light: both buds open, solved');
    s = await eye(); run.haptics = s.haptics;
    check(s.haptics.kind === 'vibrate' && s.haptics.count >= 3 && s.haptics.last === 'solved', 'touch feedback fired on the grabs, the fills and the solve', JSON.stringify(s.haptics));
    await page.waitForTimeout(2600); await shot('06-two-waters-solved');
    check(s.burst > 0.2 || (await eye()).burst > 0.2, 'the solve folds into a mandala (Vivid)');
    run.frames.solveBurst = await frames(2000);

    // ---- the rest of the chapter, each solved in the page; Either Or by a real tap
    for (const id of ['shared-stone', 'white-bud', 'short-water', 'either-or', 'two-tunings', 'prism']) {
      await pressTo('[data-act="advance"]', 'play'); await page.waitForTimeout(900);
      s = await eye();
      check(s.level === id && !s.solved && s.targets.some(x => !x.ok) && s.mood === 'colours', `${id} starts unsolved`);
      if (id === 'white-bud') { await shot('07-white-bud'); check(await page.evaluate(() => document.querySelector('[data-pips] .pg-pip').classList.contains('is-white')), 'a white bud has a white pip'); }
      if (id === 'either-or') {
        await shot('08-either-or');
        check((await page.locator('[data-line]').innerText()).includes('change its colour') && s.sources[3].hues.join() === '0,1', 'Either Or says what a tap does');
        const n0 = s.haptics.count;
        await tapAt(s.sources[3].sx, s.sources[3].sy);
        const ok = await solvedWithin(5000); s = await eye();
        check(ok && s.sources[3].tone === 1 && s.haptics.count > n0, 'one real tap changes the light from rose to blue, and that solves it', JSON.stringify({ tone: s.sources[3].tone }));
        continue;
      }
      if (id === 'two-tunings') check(s.beatHz > 0, 'Two Tunings: the rose water beats');
      if (id === 'prism') { await page.waitForTimeout(1200); run.frames.prism = await frames(3000); await shot('09-prism'); }
      await answer();
      check(await solvedWithin(id === 'two-tunings' ? 14000 : 5000), `${id} solves in the page`);
    }
    await page.waitForTimeout(3000); await shot('10-prism-solved');
    run.frames.prismBurst = await frames(2500);
    check(await page.evaluate(() => document.querySelector('[data-next]').innerText.includes('Finish')) && await onScreen('.pg-solved button'), 'the last level offers Finish');

    // ---- the ending
    await pressTo('[data-act="advance"]', 'ending'); await page.waitForTimeout(2600);
    s = await eye(); await shot('11-ending-first-light');
    check(s.ending.part === 0 && s.mood === 'first-light' && s.ending.opened >= 2 && !s.ending.ready && await page.evaluate(() => document.querySelector('[data-end]').hidden && !document.querySelector('.pg-ending').innerText.trim()), 'Finish starts the ending: no words, chapter 1\'s water, its buds waking one by one', JSON.stringify(s.ending));
    run.frames.ending = await frames(3000);
    const seen = [s.mood]; let opened = s.ending.opened, mono = true;
    for (const [at, name] of [[8.6, '12-ending-looking-glasses'], [16.5, '13-ending-slow-tides'], [22.6, '14-ending-colours'], [29.4, '15-ending-ring']]) {
      await page.waitForFunction(a => window.gameEye.state().ending?.age >= a, at, { timeout: 30000 });
      s = await eye(); seen.push(s.mood); mono = mono && s.ending.opened >= opened; opened = s.ending.opened; await shot(name);
    }
    check(seen.join() === 'first-light,looking-glasses,slow-tides,colours,ending' && mono, 'a part for each chapter in turn, in its own colours, then the ring', seen.join(' → '));
    const ring = await page.evaluate(() => { const sc = window.gameEye.app.view.uniforms; return { targets: sc.uTgCount.value, fills: [...sc.uTg.value].slice(0, sc.uTgCount.value).map(v => Math.round(v.w)), solve: sc.uSolve.value, burst: window.gameEye.app.view.burst }; });
    check(ring.targets === 5 && ring.fills.join() === '1,1,1,1,0' && ring.solve > 0 && ring.burst > 0.1 && opened === 33, 'the ring: five buds, four open and gold, the one still to come shut; the water blooms five ways', JSON.stringify(ring));
    await page.waitForFunction(() => window.gameEye.state().ending?.ready, null, { timeout: 12000 }); await page.waitForTimeout(1600); await shot('16-ending-card');
    const card = await page.evaluate(() => { const c = document.querySelector('[data-end]'), r = c.getBoundingClientRect(); return { text: c.innerText, done: c.querySelectorAll('.is-done').length, later: c.querySelectorAll('.is-later').length, top: r.top, bottom: r.bottom, seen: window.gameEye.app.save.seen.ending === true, fits: c.scrollHeight <= c.clientHeight + 1 }; });
    check(card.done === 4 && card.later === 1 && card.text.includes('Drift') && card.text.includes('Still to come') && card.text.includes('29 of 29') && card.seen, 'then its card: four chapters done, Drift still to come, 29 of 29 levels', JSON.stringify({ done: card.done, later: card.later }));
    check(card.top >= 0 && card.bottom <= H && card.fits && await onScreen('[data-end] button') && await noSideScroll(), 'the card fits the screen; its buttons are thumb-sized', JSON.stringify({ top: card.top, bottom: card.bottom }));
    await press('[data-act="ending"]'); await page.waitForFunction(() => window.gameEye.state().ending && !window.gameEye.state().ending.ready && window.gameEye.state().ending.age < 3, null, { timeout: 6000 }).catch(() => {});
    check((await eye()).ending.ready === false, 'Watch again starts it over');
    await page.waitForTimeout(900); await tapAt(W / 2, H / 2); await page.waitForTimeout(700);
    check((await eye()).ending.ready === true && await page.evaluate(() => !document.querySelector('[data-end]').hidden), 'a tap brings the card at once');
    await page.evaluate(() => window.gameEye.app.go('levels', 4)); await page.waitForTimeout(900);
    check(await page.evaluate(() => !!document.querySelector('.pg-laters [data-act="ending"]')), 'the last page of the map now offers the ending again');
    await shot('17-map-watch-the-ending');
    await page.evaluate(() => window.gameEye.app.act('ending')); await mode('ending'); await page.evaluate(() => window.gameEye.app.act('ending-skip')); await page.waitForTimeout(600);

    // ---- Open Water
    await pressTo('[data-end] [data-act="free"]', 'free'); await page.waitForTimeout(1500); await shot('18-open-water');
    s = await eye();
    const tray = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-tray] button')].map(x => x.getBoundingClientRect()); return { n: b.length, minH: Math.min(...b.map(r => r.height)), minW: Math.min(...b.map(r => r.width)), l: Math.min(...b.map(r => r.left)), r: Math.max(...b.map(r => r.right)), bottom: Math.max(...b.map(r => r.bottom)), clipped: [...document.querySelectorAll('[data-tray] b')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent), overlap: b.some((p, i) => b.some((q, j) => j > i && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1)) }; });
    check(s.free && s.targets.length === 0 && s.sources.length === 3 && s.sources.every(x => x.move === 'free'), 'Open Water: three free lights, nothing to solve', JSON.stringify(s.free));
    check(tray.n === 6 && tray.minH >= 44 && tray.minW >= 44 && tray.l >= 0 && tray.r <= W + 0.5 && tray.bottom <= H + 0.5 && !tray.overlap && tray.clipped.length === 0 && await noSideScroll(), 'its tray: six tools, thumb-sized, on the screen, nothing cut off', JSON.stringify(tray));
    const l0 = s.sources[0];
    await drag([l0.sx, l0.sy], [l0.sx + 60, l0.sy - 70], 10); s = await eye();
    check(Math.hypot(s.sources[0].sx - l0.sx, s.sources[0].sy - l0.sy) > 40, 'a real drag moves a light');
    await tapAt(s.sources[0].sx, s.sources[0].sy); s = await eye();
    check(s.sources[0].flip === true && !s.solved, 'a tap turns it (and nothing is ever "solved")');
    await press('[data-act="free-lights"]'); await page.waitForTimeout(300); s = await eye();
    check(s.free.n === 4 && s.sources.length === 4 && s.sources[0].flip === true, 'Lights adds a light; the others stay as they were');
    await press('[data-act="free-glass"]'); await press('[data-act="free-glass"]'); await page.waitForTimeout(400); s = await eye();
    const em = await page.evaluate(() => window.gameEye.app.play.scene().emitters.length);
    check(s.free.glass === 'corner' && em === 16 && !!(await page.evaluate(() => window.gameEye.app.play.scene().kal)), 'Glass: a corner of mirrors holds sixteen lights and images', String(em));
    for (let k = 0; k < 3; k++) { await press('[data-act="free-mood"]'); await page.waitForTimeout(250); }
    await page.waitForTimeout(1500); s = await eye();
    check(s.free.mood === 'colours' && s.free.tap === 'colour' && s.duo > 0.8 && s.sources.map(x => x.tone).join() === '0,1,0,1' && s.mood === 'colours', 'Water: the fourth press is Colours — the lights take the two colours by turns and a tap now changes a colour', JSON.stringify(s.free));
    const tone0 = s.sources[1].tone; await tapAt(s.sources[1].sx, s.sources[1].sy); s = await eye();
    check(s.sources[1].tone !== tone0, 'a tap changes that light\'s colour');
    await press('[data-act="free-fold"]'); await page.waitForTimeout(2200); s = await eye(); await shot('19-open-water-fold');
    check(s.free.fold === true && s.burst > 0.2 && await page.evaluate(() => document.querySelector('[data-act="free-fold"]').getAttribute('aria-pressed') === 'true'), 'Fold: the water folds into a mandala and stays there', String(s.burst));
    run.frames.openWater = await frames(3000);
    await press('[data-tray] [data-act="picture"]'); await page.waitForFunction(() => !!document.querySelector('.pg-pic img'), null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(500);
    const pic = await page.evaluate(async () => { const img = document.querySelector('.pg-pic img'); if (!img) return null; await img.decode(); const a = document.querySelector('[data-pic="save"]'); return { w: img.naturalWidth, h: img.naturalHeight, name: a.getAttribute('download'), alt: img.alt }; });
    check(!!pic && pic.w === 1080 && pic.h === 1350 && pic.name === 'phaseglass-open-water.png', 'Save picture works there too: 1080 × 1350, phaseglass-open-water.png', JSON.stringify(pic));
    await shot('20-open-water-picture');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    if (!phone) {
      await page.keyboard.press('KeyH'); await page.waitForTimeout(250);
      check((await eye()).free.tools === true && await page.evaluate(() => !!document.activeElement?.closest?.('[data-tray]')), 'H moves the keys into the tray');
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      check((await eye()).free.tools === false && (await eye()).windows === 0, 'Esc gives them back to the water');
      const a = (await eye()).sources[(await eye()).picked]; await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(350); await page.keyboard.up('ArrowLeft');
      const b = (await eye()).sources[(await eye()).picked]; check(b.x < a.x - 0.3, 'the arrow keys move the picked light');
    }
    await page.reload(); await mode('title'); await press('.pg-title [data-act="free"]'); await mode('free'); await page.waitForTimeout(1200); s = await eye();
    check(s.free.glass === 'corner' && s.free.n === 4 && s.free.mood === 'colours' && s.free.fold === true, 'after a reload Open Water is as it was left', JSON.stringify(s.free));

    // ---- the setting for touch feedback
    await page.evaluate(() => window.gameEye.app.act('settings')); await page.waitForTimeout(500);
    const set = await page.evaluate(() => { const h = [...document.querySelectorAll('.pg-set h3')].map(x => x.textContent); return { h, fits: (() => { const b = document.querySelector('.uk-win-body'); return !b || b.scrollHeight <= b.clientHeight + 1 || getComputedStyle(b).overflowY !== 'visible'; })() }; });
    check(set.h.includes('Vibration') && set.fits, 'Settings has a Vibration switch', set.h.join(' · ')); await shot('21-settings');
    await press('[data-set="buzz"][data-v="false"]'); await page.waitForTimeout(200); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    s = await eye(); const c0 = s.haptics.count; await tapAt(s.sources[0].sx, s.sources[0].sy); s = await eye();
    check(s.haptics.count === c0, 'switched off, a tap gives no buzz');
    await page.evaluate(() => window.gameEye.app.setSetting('buzz', true));

    // ---- Calm with Reduce motion in chapter 4; then Wild
    await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'calm'); A.setSetting('motion', true); A.start('white-bud'); });
    await mode('play'); await page.waitForTimeout(1600); await shot('22-colours-calm-reduced');
    const calm = await page.evaluate(() => { const A = window.gameEye.app, u = A.view.uniforms; return { fx: u.uFx.value, duo: u.uDuo.value, burst: A.view.burst, motion: A.view.motion }; });
    check(calm.fx === 0 && calm.duo > 0.9 && calm.burst === 0 && calm.motion < 0.5, 'Calm + Reduce motion in chapter 4: two colours still, no trails, the water nearly still', JSON.stringify(calm));
    run.frames.calm = await frames(2000);
    await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'wild'); A.setSetting('motion', false); A.start('prism'); });
    await page.waitForTimeout(3500); await shot('23-prism-wild'); run.frames.prismWild = await frames(2500);
    await answer(); await solvedWithin(5000); await page.waitForTimeout(3200); await shot('24-prism-wild-solved');
    await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'vivid'); A.go('title'); });

    run.quality = (await eye()).quality; run.lag = await page.evaluate(() => window.gameEye.app.lag.summary());
    run.gpu = await page.evaluate(() => { const gl = window.gameEye.app.view.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'hidden'; });
    run.errors = errors.slice(0, 10);
    check(!run.retries, 'every press landed the first time', String(run.retries || 0));
    check(errors.length === 0, '0 console errors, no browser popup', errors.slice(0, 3).join(' | '));
    console.log('  frames', JSON.stringify(run.frames), '| quality', run.quality, '|', run.gpu);
  } catch (e) { failed++; console.log('  FAIL the run stopped:', String(e.stack || e).slice(0, 600)); }
  finally { await browser.close(); }
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} check(s) FAILED` : '\nall checks passed');
process.exit(failed ? 1 : 0);
