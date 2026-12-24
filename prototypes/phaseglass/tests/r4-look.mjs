// Phaseglass R4 in a real browser, a phone (390 × 844, real touches) then a desktop (1280 × 800, mouse + keys). It
// starts from a save with chapters 1-4 solved but for Prism (tests/r2-look.mjs and r3-look.mjs play those) and checks
// what R4 adds: Prism solved and the chapter card chapter 4 now has, the passage into chapter 5 (the water wheels),
// Orbit by a real drag and a wait, Wanderer by dragging a circling light, every chapter 5 level solved in the page,
// Last Chord, the ending of the whole game (five parts, five open buds, its card), the spiral map and the last page
// (the whole water), Open Water in Drift's water, the trails each chapter meant, Calm with Reduce motion, frame
// times, 0 console errors, no browser popup. Pictures + report.json in shots/r4/.
//   node prototypes/phaseglass/tests/r4-look.mjs [--phone | --desktop] [--base http://localhost:8401]
// One browser at a time (tools/browser-guard.cjs holds the machine-wide lock through the Playwright hook).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r4'); mkdirSync(OUT, { recursive: true });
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
    const uni = () => page.evaluate(() => { const A = window.gameEye.app, u = A.view.uniforms; return { fold: u.uFold.value.w, foldN: u.uFold.value.z, foldRot: u.uFoldRot.value, flow: u.uFlow.value, duo: u.uDuo.value, paths: u.uPathCount.value, k: u.uK.value.x, em: [...u.uEm.value].slice(0, u.uEmCount.value).map(v => [+v.x.toFixed(3), +v.y.toFixed(3)]), tg: [...u.uTg.value].slice(0, u.uTgCount.value).map(v => [+v.x.toFixed(3), +v.y.toFixed(3), Math.round(v.w)]), mood: A.view.mood, voice: A.audio.chapter, burst: A.view.burst }; });
    // every light onto the level's listed answer through the game's own play object (place, turn, tune, colour)
    const answerAll = () => page.evaluate(() => { const P = window.gameEye.app.play; P.level.answer.forEach((a, i) => { if (!a) return; if (a.x != null) { P.grab(i); P.moveTo(i, a.x, a.y); } if (a.flip != null && P.state.sources[i].flip !== a.flip) P.flip(i); for (let k = 0; k < 3 && a.tone != null && P.state.sources[i].tone !== a.tone; k++) P.flip(i); for (let k = 0; k < 3 && a.pitch != null && P.state.sources[i].pitch !== a.pitch; k++) P.flip(i); }); });
    // a light that circles by itself, taken where it is and dragged until the MIDDLE of its path is on the answer
    const dragMiddle = async i => {
      for (let k = 0; k < 5; k++) {
        const s = await eye(), l = s.sources[i], a = s.answer[i], d = Math.hypot(a.sx - l.mx, a.sy - l.my);
        if (d < 3) return true;
        const ux = (a.sx - l.mx) / d, uy = (a.sy - l.my) / d, len = d + (phone ? 13 : 6.5), pts = [];
        for (let p = 6.5; p < len; p += 6.5) pts.push(p); pts.push(len);
        const at = p => [l.sx + ux * p, l.sy + uy * p];
        if (phone) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: l.sx, y: l.sy, id: 1 }] });
          for (const p of pts) { const [x, y] = at(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(12); }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else { await page.mouse.move(l.sx, l.sy); await page.mouse.down(); for (const p of pts) { await page.mouse.move(...at(p)); await page.waitForTimeout(12); } await page.mouse.up(); }
        await page.waitForTimeout(150);
      }
      const s = await eye(); return Math.hypot(s.sources[i].mx - s.answer[i].sx, s.sources[i].my - s.answer[i].sy) < 7;
    };

    await page.goto(`${BASE}/prototypes/phaseglass/?t=${Date.now()}`);
    await page.waitForFunction(() => window.gameEye?.app.levels, null, { timeout: 60000 });
    await page.evaluate(() => { const A = window.gameEye.app; localStorage.clear(); A.save.warned = true; for (const l of A.levels) if (l.chapter !== 'drift' && l.id !== 'prism') A.save.solved[l.id] = { at: 1, moves: 6, seconds: 40 }; for (const c of A.book.chapters) if (c.id !== 'drift') A.save.seen[c.id] = true; A.persist(); });
    await page.reload(); await mode('title'); await page.waitForTimeout(1200);
    let s = await eye();
    check(s.build === 'r4', 'the page is the R4 build');
    const programs0 = await page.evaluate(() => window.gameEye.app.view.renderer.info.programs.length);
    const t = await page.evaluate(() => document.querySelector('[data-act="play"]').innerText);
    check(t.includes('Colours') && t.includes('Prism'), 'the title continues at Colours · Prism', t.replace(/\n/g, ' '));

    // ---- Prism (made fairer in R4), then the chapter card chapter 4 now has
    await pressTo('.pg-title [data-act="play"]', 'play'); await page.waitForTimeout(1500); await shot('01-prism');
    s = await eye();
    check(s.level === 'prism' && !s.solved && s.targets.length === 4 && s.targets.some(x => !x.ok), 'Prism starts unsolved: three buds and a hollow');
    await answerAll();
    check(await solvedWithin(6000), 'Prism solves in the page');
    await page.waitForFunction(() => !document.querySelector('[data-solved]').hidden, null, { timeout: 8000 }); await page.waitForTimeout(600);
    check(await page.evaluate(() => document.querySelector('[data-next]').innerText.includes('Finish')), 'the last level of the chapter offers Finish');
    await pressTo('[data-act="advance"]', 'chapter'); await page.waitForTimeout(900); await shot('02-chapter-4-complete');
    const cc = await page.evaluate(() => { const c = document.querySelector('.pg-chapter .pg-card'), r = c.getBoundingClientRect(), thumbs = [...c.querySelectorAll('canvas')]; return { text: c.innerText, top: r.top, bottom: r.bottom, thumbs: thumbs.length, painted: thumbs.every(cv => { const d = cv.getContext('2d').getImageData(20, 20, 30, 30).data; let v = 0; for (let i = 0; i < d.length; i += 4) v += d[i] + d[i + 1] + d[i + 2]; return v > 2000; }), go: !!c.querySelector('[data-act="chapter-next"][data-chapter="drift"]') }; });
    check(/chapter complete/i.test(cc.text) && cc.text.includes('Colours') && cc.text.includes('7 of 7') && /Next comes\s+Drift/.test(cc.text) && !/later update/.test(cc.text) && cc.go, 'chapter 4 has its chapter card: Colours, 7 of 7, next comes Drift, Go on', cc.text.replace(/\n+/g, ' · ').slice(0, 160));
    check(cc.thumbs === 7 && cc.painted && cc.top >= 0 && cc.bottom <= H && await onScreen('.pg-chapter button') && await noSideScroll(), 'the card shows its seven solved waters and fits the screen', JSON.stringify({ top: Math.round(cc.top), bottom: Math.round(cc.bottom) }));
    check((await eye()).mode === 'chapter' && (await eye()).ending === null, 'no ending yet: the journey goes on');

    // ---- the passage into chapter 5: the water folds four ways and wheels
    await pressTo('[data-act="chapter-next"]', 'passage'); await page.waitForTimeout(1500);
    let p1 = await uni(); await page.waitForTimeout(1200); let p2 = await uni();
    check(p1.foldN === 4 && p1.fold > 0 && p2.foldRot > p1.foldRot && p1.mood === 'drift' && p1.voice === 'drift', 'the passage: the water folds four ways and wheels round; colours and sound move to Drift', JSON.stringify({ rot: [+p1.foldRot.toFixed(2), +p2.foldRot.toFixed(2)], mood: p1.mood }));
    await page.waitForFunction(() => !document.querySelector('[data-pass]').hidden, null, { timeout: 8000 }); await page.waitForTimeout(1200); await shot('03-passage-drift');
    const pc = await page.evaluate(() => document.querySelector('[data-pass]').innerText);
    check(/chapter 5/i.test(pc) && pc.includes('Drift') && (await uni()).flow > 0.8, 'then the card: Chapter 5, Drift, over water with the slow spiral in it', pc.replace(/\n+/g, ' · '));
    run.frames.passage = await frames(2500);
    await pressTo('[data-act="enter"]', 'play'); await page.waitForTimeout(1500);

    // ---- Orbit: one light circles by itself; the other is dragged by a real finger
    s = await eye(); const o1 = await uni(); await shot('04-orbit');
    check(s.level === 'orbit' && !s.solved && s.drifts && s.sources[0].drift === 'orbit' && s.sources[0].move === 'fixed' && o1.paths === 1, 'Orbit starts unsolved: a light on a dotted circle, a light to drag', JSON.stringify({ drift: s.sources.map(x => x.drift), paths: o1.paths }));
    check((await page.locator('[data-line]').innerText()).includes('One light circles'), 'the level says the idea in one line');
    await page.waitForTimeout(1500); const s2 = await eye();
    check(Math.hypot(s2.sources[0].sx - s.sources[0].sx, s2.sources[0].sy - s.sources[0].sy) > 8 && s2.sources[0].mx === s.sources[0].mx && s2.moves === s.moves, 'the light circles by itself (nobody touched it); the middle of its circle stays put', `${s.sources[0].sx},${s.sources[0].sy} → ${s2.sources[0].sx},${s2.sources[0].sy}`);
    run.frames.orbit = await frames(2500);
    const okO = await dragToAnswer(1);
    s = await eye();
    check(okO && (s.solved || s.waits), 'the free light is dragged onto its place by a real ' + (phone ? 'finger' : 'mouse') + ': now only waiting is left');
    check(await solvedWithin(15000), 'the buds open together as the light comes round: solved within one circle');
    s = await eye(); run.haptics = s.haptics;
    check(s.haptics.count >= 2 && s.haptics.last === 'solved', 'touch feedback fired on the grab, the fills and the solve', JSON.stringify(s.haptics));
    const tHold = s.t; await page.waitForTimeout(2600); s = await eye(); await shot('05-orbit-solved');
    check(s.t - tHold < 0.6 && (s.burst > 0.2 || (await eye()).burst > 0.2), 'solved, the water holds its breath (the light stops circling) and folds into a mandala', `clock moved ${(s.t - tHold).toFixed(2)} s`);
    run.frames.orbitBurst = await frames(2000);

    // ---- the rest of the chapter, each solved in the page
    for (const id of ['pendulum', 'driftwood', 'wanderer', 'swell', 'carousel', 'last-chord']) {
      await pressTo('[data-act="advance"]', 'play'); await page.waitForTimeout(1100);
      s = await eye();
      check(s.level === id && !s.solved && s.drifts && s.mood === (id === 'last-chord' ? 'last-chord' : 'drift'), `${id} starts unsolved, with something moving by itself`);
      if (id === 'pendulum') { const a = await uni(); await page.waitForTimeout(1300); const b = await uni(); check(a.em[0][1] === b.em[0][1] && a.em[0][0] !== b.em[0][0], 'Pendulum: its light swings from side to side', `${a.em[0]} → ${b.em[0]}`); await shot('06-pendulum'); }
      if (id === 'driftwood') { const a = await uni(); await page.waitForTimeout(1300); const b = await uni(); check(a.paths === 2 && JSON.stringify(a.tg.slice(0, 2)) !== JSON.stringify(b.tg.slice(0, 2)) && JSON.stringify(a.tg[2]) === JSON.stringify(b.tg[2]) && JSON.stringify(a.em) === JSON.stringify(b.em), 'Driftwood: two buds drift on their own paths; the hollow and the lights hold still', `${a.tg[0]} → ${b.tg[0]}`); await shot('07-driftwood'); }
      if (id === 'swell') { const a = await uni(); await page.waitForTimeout(1500); const b = await uni(); check(Math.abs(a.k - b.k) > 0.01 && a.paths === 0, 'Swell: the ripple spacing itself breathes', `${a.k.toFixed(3)} → ${b.k.toFixed(3)}`); await shot('08-swell'); }
      if (id === 'wanderer') {
        await shot('09-wanderer');
        check((await page.locator('[data-line]').innerText()).includes('middle of its circle'), 'Wanderer says what to drag');
        const ok = await dragMiddle(1); s = await eye();
        check(ok && (s.solved || s.waits), 'Wanderer: the circling light is taken where it is, and its whole circle dragged into place by a real ' + (phone ? 'finger' : 'mouse'), JSON.stringify({ mx: s.sources[1].mx, my: s.sources[1].my, ax: s.answer[1].sx, ay: s.answer[1].sy }));
        check(await solvedWithin(15000), 'wanderer solves in the page');
        continue;
      }
      if (id === 'carousel') { await page.waitForTimeout(1500); const a = await uni(); check(a.em.length === 6 && a.paths === 1, 'Carousel: a ring of six lights, all circling', String(a.em.length)); run.frames.carousel = await frames(3000); await shot('10-carousel'); }
      if (id === 'last-chord') {
        await page.waitForTimeout(1800); const a = await uni(); s = await eye();
        check(a.duo > 0.9 && a.flow > 0.9 && a.em.length === 10 && s.beatHz > 0 && s.sources.some(x => x.drift) && s.sources.some(x => x.flips), 'Last Chord: two colours, a mirror (ten lights and images), a light out of tune, a light to turn, a light that circles', JSON.stringify({ duo: +a.duo.toFixed(2), em: a.em.length, beatHz: s.beatHz }));
        run.frames.lastChord = await frames(3000); await shot('11-last-chord');
        const fl = s.sources.findIndex(x => x.flips), f0 = s.sources[fl].flip;
        await tapAt(s.sources[fl].sx, s.sources[fl].sy); s = await eye();
        check(s.sources[fl].flip !== f0, 'a real tap turns its rail light');
      }
      await answerAll();
      check(await solvedWithin(16000), `${id} solves in the page`);
      if (id === 'carousel') { await page.waitForTimeout(2600); await shot('10b-carousel-solved'); run.frames.carouselBurst = await frames(2500); }
    }
    await page.waitForTimeout(3000); await shot('12-last-chord-solved');
    run.frames.lastChordBurst = await frames(2500);
    check(await page.evaluate(() => document.querySelector('[data-next]').innerText.includes('Finish')) && await onScreen('.pg-solved button'), 'the last level of the game offers Finish');

    // ---- the ending of the whole game
    await pressTo('[data-act="advance"]', 'ending'); await page.waitForTimeout(2600);
    s = await eye(); await shot('13-ending-first-light');
    check(s.ending.part === 0 && s.mood === 'first-light' && !s.ending.ready, 'Finish starts the ending (no chapter card for the last chapter)', JSON.stringify(s.ending));
    const seen = [s.mood]; let opened = s.ending.opened, mono = true;
    for (const [at, name] of [[8.6, null], [14.6, null], [20.6, null], [27.5, '14-ending-drift'], [28.9, '14b-ending-drift-turning'], [35.4, '15-ending-ring']]) {
      await page.waitForFunction(a => window.gameEye.state().ending?.age >= a, at, { timeout: 30000 });
      s = await eye(); if (seen[seen.length - 1] !== s.mood) seen.push(s.mood); mono = mono && s.ending.opened >= opened; opened = s.ending.opened; if (name) await shot(name);
      if (at === 27.5) run.frames.ending = await frames(1200);
    }
    check(seen.join() === 'first-light,looking-glasses,slow-tides,colours,drift,ending' && mono, 'a part for each of the five chapters in turn, then the ring', seen.join(' → '));
    const ring = await page.evaluate(() => { const sc = window.gameEye.app.view.uniforms; return { targets: sc.uTgCount.value, fills: [...sc.uTg.value].slice(0, sc.uTgCount.value).map(v => Math.round(v.w)), solve: sc.uSolve.value, burst: window.gameEye.app.view.burst }; });
    check(ring.targets === 5 && ring.fills.join() === '1,1,1,1,1' && ring.solve > 0 && ring.burst > 0.1 && opened === 41, 'the ring: five buds, all open and gold, none shut; the water blooms five ways', JSON.stringify(ring) + ' opened ' + opened);
    await page.waitForFunction(() => window.gameEye.state().ending?.ready, null, { timeout: 12000 }); await page.waitForTimeout(1600); await shot('16-ending-card');
    const card = await page.evaluate(() => { const c = document.querySelector('[data-end]'), r = c.getBoundingClientRect(); return { text: c.innerText, done: c.querySelectorAll('.is-done').length, later: c.querySelectorAll('.is-later').length, top: r.top, bottom: r.bottom, fits: c.scrollHeight <= c.clientHeight + 1 }; });
    check(card.done === 5 && card.later === 0 && /the whole water/i.test(card.text) && !/still to come/i.test(card.text) && card.text.includes('36 of 36'), 'then its card: The whole water, five chapters done, 36 of 36, nothing still to come', JSON.stringify({ done: card.done, later: card.later }));
    check(card.top >= 0 && card.bottom <= H && card.fits && await onScreen('[data-end] button') && await noSideScroll(), 'the card fits the screen; its buttons are thumb-sized', JSON.stringify({ top: Math.round(card.top), bottom: Math.round(card.bottom) }));
    await press('[data-end] [data-act="ending"]'); await page.waitForFunction(() => window.gameEye.state().ending && !window.gameEye.state().ending.ready && window.gameEye.state().ending.age < 3, null, { timeout: 6000 }).catch(() => {});
    check((await eye()).ending.ready === false, 'Watch again starts it over');
    await page.waitForTimeout(900); await tapAt(W / 2, H / 2); await page.waitForTimeout(700);
    check((await eye()).ending.ready === true, 'a tap brings the card at once');

    // ---- the map: Drift's spiral, and the last page (the whole water)
    await pressTo('[data-end] [data-act="levels"]', 'levels'); await page.waitForTimeout(600);
    await page.evaluate(() => window.gameEye.app.go('levels', 4)); await page.waitForTimeout(1800); await shot('17-map-drift');
    const map = await page.evaluate(() => { const n = [...document.querySelectorAll('.pg-node')], c = n.map(b => { const q = b.querySelector('.pg-node-pic').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); let near = 1e9; c.forEach((p, i) => c.forEach((q, j) => { if (j > i) near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1])); })); const all = n.map(b => b.getBoundingClientRect()), names = [...document.querySelectorAll('.pg-node-name')].map(x => x.getBoundingClientRect()); let over = 0; names.forEach((a, i) => names.forEach((b, j) => { if (j > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) over++; })); return { n: n.length, solved: n.filter(b => b.classList.contains('is-solved')).length, near: Math.round(near), l: Math.min(...all.map(r => r.left)), r: Math.max(...all.map(r => r.right)), b: Math.max(...all.map(r => r.bottom)), pager: document.querySelector('[data-pager]').getBoundingClientRect().top, head: document.querySelector('[data-map-head]').innerText, over, c }; });
    check(map.n === 7 && map.solved === 7 && /chapter 5/i.test(map.head) && map.head.includes('Drift') && map.head.includes('7 of 7'), 'the map of chapter 5, Drift: seven levels on a spiral, all solved', map.head.replace(/\n+/g, ' · '));
    check(map.near > 72 && map.l >= 0 && map.r <= W + 0.5 && map.b <= map.pager + 1 && map.over === 0 && await onScreen('[data-pager] button') && await noSideScroll(), 'its seven buttons stand apart, on the screen, no name over another', `${map.near} px apart`);
    const m1 = await uni(); await page.waitForTimeout(1200); const m2 = await uni();
    const map2 = await page.evaluate(() => [...document.querySelectorAll('.pg-node')].map(b => { const q = b.querySelector('.pg-node-pic').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }));
    check(JSON.stringify(m1.em) !== JSON.stringify(m2.em) && JSON.stringify(m1.tg) === JSON.stringify(m2.tg) && JSON.stringify(map.c) === JSON.stringify(map2), 'the map\'s water circles; its buds and their buttons stand still');
    await press('[data-act="page-next"]'); await page.waitForFunction(() => window.gameEye.state().page === 5, null, { timeout: 5000 }); await page.waitForTimeout(1100); await shot('18-map-the-whole-water');
    const whole = await page.evaluate(() => { const rows = [...document.querySelectorAll('.pg-whole')], list = document.querySelector('.pg-wholes'), end = document.querySelector('.pg-wholes [data-act="ending"]'), er = end?.getBoundingClientRect(); return { rows: rows.length, done: rows.filter(r => r.classList.contains('is-done')).length, text: rows.map(r => r.innerText.replace(/\n+/g, ' ')).join(' | '), head: document.querySelector('[data-map-head]').innerText, scrolls: list.scrollHeight > list.clientHeight + 1, end: !!end, endBottom: er ? er.bottom : 0, pager: document.querySelector('[data-pager]').getBoundingClientRect().top, next: document.querySelector('[data-act="page-next"]').disabled }; });
    check(whole.rows === 5 && whole.done === 5 && /the whole water/i.test(whole.head) && whole.head.includes('36 of 36') && whole.text.includes('Drift') && whole.next, 'the last page: the whole water — five chapters, each with what is solved, 36 of 36', whole.text);
    check(whole.end && !whole.scrolls && whole.endBottom <= whole.pager && await onScreen('.pg-wholes button') && await noSideScroll(), 'Watch the ending is there, on the screen without scrolling; every row is thumb-sized');
    await press('.pg-whole[data-page="2"]'); await page.waitForFunction(() => window.gameEye.state().page === 2, null, { timeout: 5000 }).catch(() => {});
    check((await eye()).page === 2, 'a row is a way in: Slow Tides opens its page of the map');

    // ---- Open Water: Drift's water
    await page.evaluate(() => window.gameEye.app.act('free')); await mode('free'); await page.waitForTimeout(900);
    for (let k = 0; k < 6 && (await eye()).free.mood !== 'drift'; k++) { await press('[data-act="free-mood"]'); await page.waitForTimeout(300); }
    await page.waitForTimeout(1500); s = await eye();
    check(s.free.mood === 'drift' && s.mood === 'drift' && s.drifts && s.sources.every(x => x.drift === 'orbit') && s.flow > 0.8, 'Open Water has a fifth water, Drift: every light circles', JSON.stringify(s.free));
    await page.waitForTimeout(1200); const s3 = await eye();
    check(s3.sources.every((x, i) => Math.hypot(x.sx - s.sources[i].sx, x.sy - s.sources[i].sy) > 2 && x.mx === s.sources[i].mx), 'they move by themselves; nothing is "solved"');
    const l0 = s3.sources[0];
    await drag([l0.sx, l0.sy], [l0.sx + 50, l0.sy - 60], 10); s = await eye();
    check(Math.hypot(s.sources[0].mx - l0.mx, s.sources[0].my - l0.my) > 30, 'a real drag moves a circling light\'s whole circle');
    await press('[data-act="free-glass"]'); await press('[data-act="free-glass"]'); await page.waitForTimeout(500);
    const em = (await uni()).em.length;
    check((await eye()).free.glass === 'corner' && em <= 16 && em >= 8, 'in a corner of glass every circling light has its images', String(em));
    await press('[data-act="free-fold"]'); await page.waitForTimeout(2600); await shot('19-open-water-drift-fold');
    run.frames.openWaterDrift = await frames(3000);
    await press('[data-act="free-fold"]');

    // ---- the trails each chapter meant (three lines a comment had swallowed since R2)
    const trailOf = async (id, look) => { await page.evaluate(([id, look]) => { const A = window.gameEye.app; A.setSetting('visuals', look); A.start(id); }, [id, look]); await mode('play'); await page.waitForTimeout(3200); return (await eye()).trail; };      // (a chapter's look is eased in over about two seconds)
    const tr = { first: await trailOf('two-stones', 'vivid'), glass: await trailOf('corner', 'vivid'), colours: await trailOf('two-waters', 'vivid'), drift: await trailOf('orbit', 'vivid'), wild: await trailOf('two-stones', 'wild'), wildDuo: await trailOf('prism', 'wild') };
    check(tr.wild.hue > 0.05 && tr.wildDuo.hue < 0.005 && Math.abs(tr.wildDuo.spin - tr.colours.spin) < 0.02 && Math.abs(tr.wildDuo.mix - 0.92) < 0.01, 'Wild in two colours of light: strong trails, but they keep rose rose and blue blue (no drift toward swapped colours)', JSON.stringify(tr.wildDuo));
    await page.waitForTimeout(1200); await shot('20b-prism-wild');
    check(tr.first.rot > 0 && tr.glass.rot < 0, 'trails turn one way in First Light and the other way in Looking Glasses', `${tr.first.rot.toFixed(4)} / ${tr.glass.rot.toFixed(4)}`);
    check(tr.colours.spin > 0.1 && tr.first.spin < 0.02, 'in Colours every echo of the trails turns its colours round the wheel', String(tr.colours.spin.toFixed(2)));
    check(tr.drift.rot > tr.first.rot * 2.4, 'in Drift the trails swirl', `${tr.drift.rot.toFixed(4)} against ${tr.first.rot.toFixed(4)}`);
    check(Math.abs(tr.first.mix - 0.7) < 0.01 && Math.abs(tr.wild.mix - 0.92) < 0.01, 'Wild has stronger trails than Vivid', `${tr.first.mix} / ${tr.wild.mix}`);
    await page.waitForTimeout(1500); await shot('20-two-stones-wild');

    // ---- Calm with Reduce motion in chapter 5; then Wild
    await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'calm'); A.setSetting('motion', true); A.save.seen.drift = false; A.start('orbit'); });
    await mode('passage'); await page.waitForTimeout(1200);
    const cp = await uni();
    check(cp.fold === 0 && cp.foldRot === 0, 'with Reduce motion the passage neither folds nor wheels', JSON.stringify({ fold: cp.fold, rot: cp.foldRot }));
    await page.waitForFunction(() => !document.querySelector('[data-pass]').hidden, null, { timeout: 8000 }); await pressTo('[data-act="enter"]', 'play'); await page.waitForTimeout(1500);
    const c1 = await eye(); await page.waitForTimeout(1500); const c2 = await eye(); await shot('21-orbit-calm-reduced');
    const calm = await page.evaluate(() => { const A = window.gameEye.app, u = A.view.uniforms; return { fx: u.uFx.value, burst: A.view.burst, motion: A.view.motion }; });
    check(calm.fx === 0 && calm.motion < 0.5 && Math.hypot(c2.sources[0].sx - c1.sources[0].sx, c2.sources[0].sy - c1.sources[0].sy) > 8, 'Calm + Reduce motion in chapter 5: no trails, slow ripples — and the light still circles (it is the puzzle: one round in 12 s)', JSON.stringify(calm));
    await answerAll(); check(await solvedWithin(15000), 'it still solves');
    run.frames.calm = await frames(2000);
    await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'wild'); A.setSetting('motion', false); A.start('last-chord'); });
    await page.waitForTimeout(4000); await shot('22-last-chord-wild'); run.frames.lastChordWild = await frames(2500);
    await answerAll(); await solvedWithin(16000); await page.waitForTimeout(3200); await shot('23-last-chord-wild-solved');
    await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'wild'); A.start('carousel'); });
    await page.waitForTimeout(3500); await shot('24-carousel-wild'); run.frames.carouselWild = await frames(2500);
    await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'vivid'); A.go('title'); });
    await page.waitForTimeout(1200); await shot('25-title');
    const programs1 = await page.evaluate(() => window.gameEye.app.view.renderer.info.programs.length);
    check(programs1 === programs0, 'no shader was built after start-up: five chapters, the ending and Open Water run on the programs warmed at load (lessons rule 29)', `${programs0} → ${programs1}`);
    if (phone) {
      // ---- the smallest phones: 360 × 640 (lessons rule 11) and what an iPhone leaves with its bars showing, 390 × 664
      for (const [w, h] of [[360, 640], [390, 664]]) {
        await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500);
        const fits = async (name, sel) => { const r = await page.evaluate(([sel, w, h]) => { const b = [...document.querySelectorAll(sel)].filter(x => x.offsetParent && !x.disabled).map(x => x.getBoundingClientRect()); return { n: b.length, in: b.every(q => q.left >= -0.5 && q.right <= w + 0.5 && q.top >= -0.5 && q.bottom <= h + 0.5 && q.height >= 43.5), side: document.documentElement.scrollWidth <= innerWidth }; }, [sel, w, h]); check(r.n > 0 && r.in && r.side, `${w} × ${h}: ${name} — every button on the screen and thumb-sized, no sideways scroll`, JSON.stringify(r)); };
        await page.evaluate(() => window.gameEye.app.go('levels', 5)); await page.waitForTimeout(900); await fits('the whole water', '.pg-levels button'); if (h === 640) await shot('26-whole-water-360x640');
        await page.evaluate(() => window.gameEye.app.go('levels', 4)); await page.waitForTimeout(900); await fits('the map of Drift', '.pg-levels button');
        await page.evaluate(() => { const A = window.gameEye.app; A.go('chapter', A.book.chapters[3]); }); await page.waitForTimeout(600); await fits('the chapter card of Colours', '.pg-chapter button'); if (h === 640) await shot('27-chapter-card-360x640');
        await page.evaluate(() => { const A = window.gameEye.app; A.act('ending'); A.act('ending-skip'); }); await page.waitForTimeout(1300); await fits('the ending\'s card', '[data-end] button');
        const ec = await page.evaluate(() => { const c = document.querySelector('[data-end]'), r = c.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; });
        check(ec.top >= 0 && ec.bottom <= ec.h, `${w} × ${h}: the ending's card is whole on the screen`, JSON.stringify(ec)); if (h === 640) await shot('28-ending-card-360x640');
        await page.evaluate(() => { const A = window.gameEye.app; A.start('last-chord'); }); await page.waitForTimeout(900); await answerAll(); await solvedWithin(16000); await page.waitForFunction(() => !document.querySelector('[data-solved]').hidden, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(500); await fits('Last Chord solved', '.pg-hud[data-screen="play"] button');
        await page.evaluate(() => window.gameEye.app.go('title'));
      }
      await page.setViewportSize({ width: W, height: H });
    }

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
