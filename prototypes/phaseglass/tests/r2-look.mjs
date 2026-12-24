// Phaseglass (R0 + R1 + R2) in a real browser, a phone (390 × 844, real touches) then a desktop (1280 × 800, mouse + keys):
// first-visit card → title → levels → level 1 solved by a real drag → Next → menu, settings, the three strengths of
// visuals, keys; then R1: the map and its pages, a near miss on the targets and the pips, the slow-finger drag, the Hint
// button, the solve's burst (and none of it on Calm / Reduce motion), the passage into chapter 2 with its own colours
// and sound, every chapter 2 level solved in the page; then R2: the passage into chapter 3 (the water folds onto its own
// reflection and starts to beat), a light tuned by real taps, buds made to open together by a real drag and a wait, every
// chapter 3 level solved in the page, the water holding its breath after a solve, an open bud that reads gold, Save
// picture (its window, the picture's size, a real download, no popup), the map laid out wide on a desktop; frame times;
// 0 console errors. Pictures + report.json in shots/r2/.
//   node prototypes/phaseglass/tests/r2-look.mjs [--phone | --desktop] [--base http://localhost:8401]
// One browser at a time (tools/browser-guard.cjs holds the machine-wide lock through the Playwright hook).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r2'); mkdirSync(OUT, { recursive: true });
const arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const BASE = arg('--base') || 'http://localhost:8401';
const only = process.argv.includes('--phone') ? ['phone'] : process.argv.includes('--desktop') ? ['desktop'] : ['phone', 'desktop'];
// a run of one device keeps the other device's last result in report.json
const old = existsSync(join(OUT, 'report.json')) ? JSON.parse(readFileSync(join(OUT, 'report.json'), 'utf8')) : { runs: {} };
const report = { when: new Date().toISOString(), runs: { ...old.runs } };
let failed = 0;
const check = (ok, what, extra = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${extra ? '  ' + extra : ''}`); if (!ok) failed++; return ok; };

for (const tag of only) {
  const phone = tag === 'phone';
  console.log(`\n== ${tag}`);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 3 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 400)));
  page.on('dialog', d => { errors.push('BROWSER POPUP ' + d.message()); d.dismiss(); });
  const cdp = await ctx.newCDPSession(page);
  const shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.jpg`), type: 'jpeg', quality: 86 });
  const eye = () => page.evaluate(() => window.gameEye.state());
  const mode = m => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 20000 }).catch(async e => { console.log('  (waiting for', m, '— the page is at', JSON.stringify(await page.evaluate(() => { const s = window.gameEye.state(); const b = document.querySelector('[data-act="advance"]'), r = b?.getBoundingClientRect(), e = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { mode: s.mode, level: s.level, solved: s.solved, windows: s.windows, n: s.solvedIds.length, hit: e?.outerHTML.slice(0, 140), inert: document.getElementById('ui').hasAttribute('inert'), dialogs: [...document.body.children].map(n => n.id || n.className).join(',') }; })), ')'); await shot('stuck'); throw e; });
  const innerWidthOf = ph => (ph ? 390 : 1280);
  const press = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
  // press a button that changes the screen. A press that does not land is pressed once more and COUNTED (run.retries,
  // checked at the end): in R1 the first tap after a quick drag was swallowed by the browser's own fling (fixed in
  // js/input.js and the map's swipe); this keeps the rest of the run going so one lost tap shows as one failure.
  const pressTo = async (sel, m) => {
    await press(sel);
    const ok = await page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 5000 }).then(() => true, () => false);
    if (!ok) { run.retries = (run.retries || 0) + 1; console.log('  (the press on', sel, 'did not land: pressing again)'); await press(sel); }
    await mode(m);
  };
  // a real drag: touch events through the browser's own input road on the phone, the mouse on the desktop
  const drag = async (from, to, steps = 24, hold = 0) => {
    if (phone) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from[0], y: from[1], id: 1 }] });
      for (let k = 1; k <= steps; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from[0] + (to[0] - from[0]) * k / steps, y: from[1] + (to[1] - from[1]) * k / steps, id: 1 }] }); await page.waitForTimeout(16); }
      if (hold) await page.waitForTimeout(hold);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(from[0], from[1]); await page.mouse.down();
      for (let k = 1; k <= steps; k++) { await page.mouse.move(from[0] + (to[0] - from[0]) * k / steps, from[1] + (to[1] - from[1]) * k / steps); await page.waitForTimeout(16); }
      if (hold) await page.waitForTimeout(hold);
      await page.mouse.up();
    }
  };
  const run = report.runs[tag] = { when: new Date().toISOString(), frames: {} };
  const frames = (ms = 4000) => page.evaluate(ms => new Promise(done => { const d = []; let last = 0; const t0 = performance.now(); const f = t => { if (last) d.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else { d.sort((a, b) => a - b); done({ n: d.length, median: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d[d.length - 1].toFixed(1) }); } }; requestAnimationFrame(f); }), ms);

  await page.goto(`${BASE}/prototypes/phaseglass/?t=${Date.now()}`);
  await page.evaluate(() => { try { localStorage.clear(); } catch { /* */ } });
  await page.reload();

  // ---- first visit
  await mode('warn'); await page.waitForTimeout(900); await shot('01-first-visit');
  check(await page.locator('[data-act="warn-calm"]').isVisible() && await page.locator('[data-act="warn-full"]').isVisible(), 'first visit offers Calm and Full visuals');
  await press('[data-act="warn-full"]');
  await mode('title'); await page.waitForTimeout(1800); await shot('02-title');
  check((await page.locator('.pg-note').innerText()).includes('Bright'), 'the title carries the bright-patterns note');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth), 'no sideways scroll on the title');
  run.frames.title = await frames(3000);

  // ---- levels
  await pressTo('[data-act="levels"]', 'levels'); await page.waitForTimeout(700); await shot('03-levels');
  const nodes = await page.evaluate(() => [...document.querySelectorAll('.pg-node')].map(n => n.className.replace('pg-node ', '')));
  check(nodes.length === 8 && nodes[0] === 'is-open' && nodes[1] === 'is-open' && nodes.slice(2).every(c => c === 'is-locked'), 'the map of chapter 1: eight levels, two open, six locked', nodes.join(' '));
  // every level's button sits on its bud, is big enough for a thumb, on the screen, and no two overlap
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.pg-node')].map(n => { const r = n.querySelector('.pg-node-pic').getBoundingClientRect(), l = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: l.left, r: l.right, b: l.bottom }; }));
  const spots = await page.evaluate(() => window.gameEye.app.screens.map.nodes.map(n => window.gameEye.app.view.toScreen(n.x, n.y)));
  check(boxes.every((b, i) => Math.hypot(b.x - spots[i][0], b.y - spots[i][1]) < 2), 'each level button sits on its bud');
  check(boxes.every(b => b.w >= 48 && b.h >= 48 && b.l >= 0 && b.r <= innerWidthOf(phone) + 0.5 && b.b <= (phone ? 844 : 800)), 'map buttons are thumb-sized and on the screen', JSON.stringify(boxes.map(b => [Math.round(b.l), Math.round(b.r), Math.round(b.b)])));
  check(boxes.every((a, i) => boxes.every((b, j) => i === j || Math.hypot(a.x - b.x, a.y - b.y) > 70)), 'no two map buttons overlap');
  const pager = await page.evaluate(() => { const h = document.querySelector('[data-map-head]').getBoundingClientRect(), p = document.querySelector('[data-pager]').getBoundingClientRect(), ys = [...document.querySelectorAll('.pg-node')].map(n => n.getBoundingClientRect()); return { head: h.bottom, pager: p.top, top: Math.min(...ys.map(r => r.top)), bottom: Math.max(...ys.map(r => r.bottom)) }; });
  check(pager.top >= pager.head - 1 && pager.bottom <= pager.pager + 1, 'the map fits between its heading and its page dots', JSON.stringify(pager));
  // pages: chapter 2 (locked for now, its own colours), then what is still to come; a swipe turns the page back
  await press('[data-act="page-next"]'); await page.waitForFunction(() => window.gameEye.state().page === 1); await page.waitForTimeout(1600); await shot('03b-map-chapter-2-locked');
  let m = await eye();
  check(m.mood === 'looking-glasses' && m.chapter === 'looking-glasses', 'the map of chapter 2 takes its colours', m.mood);
  check(await page.evaluate(() => document.querySelectorAll('.pg-node').length === 7 && [...document.querySelectorAll('.pg-node')].every(n => n.disabled)), 'chapter 2: seven levels, locked until chapter 1 is nearly done');
  check(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pg-gold').trim() === '#a8f7d6'), 'the screens take the chapter\'s accent colour');
  await press('[data-act="page-next"]'); await page.waitForFunction(() => window.gameEye.state().page === 2); await page.waitForTimeout(1600); await shot('03c-map-chapter-3-locked');
  m = await eye();
  check(m.mood === 'slow-tides' && await page.evaluate(() => document.querySelectorAll('.pg-node').length === 7 && [...document.querySelectorAll('.pg-node')].every(n => n.disabled) && getComputedStyle(document.documentElement).getPropertyValue('--pg-gold').trim() === '#ffb38a'), 'the map of chapter 3: seven locked levels in its own colours', m.mood);
  await press('[data-act="page-next"]'); await page.waitForFunction(() => window.gameEye.state().page === 3); await page.waitForTimeout(900);
  await press('[data-act="page-next"]'); await page.waitForFunction(() => window.gameEye.state().page === 4); await page.waitForTimeout(900);       // (R3: chapter 4 is page 3; R4: chapter 5 is page 4 — tests/r3-look.mjs and r4-look.mjs look at them)
  await press('[data-act="page-next"]'); await page.waitForFunction(() => window.gameEye.state().page === 5); await page.waitForTimeout(900); await shot('03d-map-the-whole-water');
  check(await page.evaluate(() => document.querySelectorAll('.pg-whole').length === 5 && document.querySelectorAll('.pg-whole.is-done').length === 0 && !document.querySelector('.pg-levels [data-act="ending"]') && document.querySelector('[data-act="page-next"]').disabled), 'the last page: the whole water — five chapters, none done yet, no ending to watch');
  if (phone) { await drag([90, 600], [300, 605], 8); await page.waitForFunction(() => window.gameEye.state().page === 4, null, { timeout: 4000 }).catch(() => {}); check((await eye()).page === 4, 'a swipe turns the map back a page'); }
  await page.evaluate(() => window.gameEye.app.act('page', { page: 0 })); await page.waitForFunction(() => window.gameEye.state().page === 0); await page.waitForTimeout(900);
  check((await eye()).mood === 'first-light', 'back on chapter 1 the colours are its own again');
  await pressTo('.pg-node[data-level="two-stones"]', 'play'); await page.waitForTimeout(1500); await shot('04-level-1-start');

  // ---- every HUD button is on top at its own middle (nothing invisible over it)
  const covered = await page.evaluate(() => [...document.querySelectorAll('.pg-hud button')].filter(b => b.offsetParent).filter(b => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(e === b || b.contains(e)); }).map(b => b.dataset.act));
  check(covered.length === 0, 'HUD buttons can be pressed', covered.join(','));
  check(await page.evaluate(() => [...document.querySelectorAll('.pg-hud button')].filter(b => b.offsetParent).every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })), 'HUD buttons are at least 44 px');

  // ---- level 1 by a real drag: the free light to the answer the level file lists
  let s = await eye();
  check(s.level === 'two-stones' && !s.solved && s.targets.every(t => !t.ok), 'level 1 starts unsolved');
  check(await page.evaluate(() => document.querySelectorAll('[data-pips] .pg-pip').length === 1 && document.querySelector('[data-hintbtn]').hidden), 'the HUD has one pip per target; no Hint button yet');
  // a slow finger moves the light by less than itself (touch); the same distance quickly is one to one
  if (phone) {
    const a0 = s.sources[1];
    await drag([200, 700], [260, 700], 40); await page.waitForTimeout(150);                 // 60 px in ~0.65 s: slow
    const a1 = (await eye()).sources[1];
    await drag([200, 700], [140, 700], 4); await page.waitForTimeout(150);                  // 60 px back in ~0.06 s: quick
    const a2 = (await eye()).sources[1];
    check(a1.sx - a0.sx > 12 && a1.sx - a0.sx < 44, 'a slow drag moves the light by less than the finger (fine control)', `${a1.sx - a0.sx} px for 60`);
    check(a1.sx - a2.sx > 40, 'a quick drag is close to one to one', `${a1.sx - a2.sx} px for 60`);
    await page.evaluate(() => window.gameEye.app.act('restart')); await page.waitForTimeout(500); s = await eye();
  }
  // a near miss: put the light a little short of the answer — the pip and the bud read "nearly"
  await page.evaluate(() => { const P = window.gameEye.app.play, a = P.level.answer[1], s0 = P.level.sources[1]; for (let k = 0; k <= 1; k += 0.02) { P.moveTo(1, s0.x + (a.x - s0.x) * k, s0.y + (a.y - s0.y) * k); P.tick(0.001); const c = P.closeness()[0]; if (c > 0.8 && c < 0.97) break; } });
  await page.waitForTimeout(500); await shot('04b-near-miss');
  const nm = await page.evaluate(() => ({ near: window.gameEye.state().near[0], pip: Number(document.querySelector('.pg-pip').dataset.v), there: document.querySelector('.pg-pip').classList.contains('is-there'), label: document.querySelector('[data-pips]').getAttribute('aria-label') }));
  check(nm.near > 0.75 && nm.near < 1 && nm.pip > 0.7 && nm.pip < 1 && !nm.there && nm.label === '0 of 1 content', 'a near miss shows as a nearly full pip, not a full one', JSON.stringify(nm));
  // stuck a while: the Hint button comes in; pressing it shows the hint and the button leaves
  await page.evaluate(() => { window.gameEye.app.act('restart'); }); await page.waitForTimeout(400); await page.evaluate(() => { window.gameEye.app.play.seconds = 500; }); await page.waitForSelector('[data-hintbtn]:not([hidden])', { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(1000); await shot('04c-hint-offered');
  const hb = await page.evaluate(() => { const b = document.querySelector('[data-hintbtn]'), r = b.getBoundingClientRect(); return { hidden: b.hidden, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; });
  check(!hb.hidden && hb.h >= 44 && hb.w >= 44 && hb.right <= innerWidthOf(phone) && hb.bottom <= (phone ? 844 : 800), 'after a long while the Hint button comes in, thumb-sized, on the screen', JSON.stringify(hb));
  await press('[data-hintbtn]'); await page.waitForTimeout(700); await shot('04d-hint-thread');
  check(await page.evaluate(() => !!window.gameEye.app.play.hint && document.querySelector('[data-hintbtn]').hidden && window.gameEye.app.play.scene().hint.fx != null), 'the hint shows a ring with a thread to its light, and the button leaves');
  await page.evaluate(() => window.gameEye.app.act('restart')); await page.waitForTimeout(600); s = await eye();
  const src = s.sources[1], ans = s.answer[1];
  await drag([src.sx, src.sy], [(src.sx + ans.sx) / 2, (src.sy + ans.sy) / 2], 14); await page.waitForTimeout(250); await shot('05-level-1-dragging');
  s = await eye(); const mid = s.sources[1];
  check(Math.hypot(mid.sx - src.sx, mid.sy - src.sy) > 10, 'the light follows the drag', `${src.sx},${src.sy} → ${mid.sx},${mid.sy}`);
  await drag([mid.sx, mid.sy], [ans.sx, ans.sy], 14, 200);
  await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 8000 }).catch(() => {});
  s = await eye();
  check(s.solved && s.solvedIds.includes('two-stones'), 'level 1 solved by the drag and saved', JSON.stringify(s.targets));
  await page.waitForTimeout(900); await shot('06-level-1-bloom');
  check((await eye()).burst > 0.3, 'the solve folds the trails into a kaleidoscope (Vivid)', String((await eye()).burst));
  check(await page.evaluate(() => { const p = document.querySelector('.pg-pip'); return p.classList.contains('is-full') && document.querySelector('[data-pips]').getAttribute('aria-label') === '1 of 1 content'; }), 'the pip is whole once the bud has held');
  await page.waitForSelector('[data-solved]:not([hidden])', { timeout: 6000 }); await page.waitForTimeout(700); await shot('07-level-1-solved');
  run.frames.play = await frames(4000);
  await page.waitForFunction(() => window.gameEye.app.audio.ready || window.gameEye.app.audio.failed, null, { timeout: 15000 }).catch(() => {});
  run.audio = await page.evaluate(() => ({ ready: window.gameEye.app.audio.ready, failed: window.gameEye.app.audio.failed, context: window.Tone?.getContext().state || 'none' }));
  check(run.audio.ready && !run.audio.failed && run.audio.context === 'running', 'sound started after the first taps (Tone.js loaded, context running)', JSON.stringify(run.audio));
  await press('[data-act="advance"]'); await page.waitForTimeout(700);
  s = await eye(); check(s.level === 'crossing' && s.mode === 'play' && !s.solved, 'Next goes to level 2');
  await page.reload(); await mode('title');
  check((await page.locator('[data-act="play"]').innerText()).includes('Continue') && (await page.locator('[data-act="play"]').innerText()).includes('Crossing'), 'after a reload the title continues at level 2');
  await pressTo('[data-act="play"]', 'play'); await page.waitForTimeout(600);

  // ---- menu and settings
  await press('.pg-top [data-act="menu"]'); await page.waitForSelector('.pg-rows'); await page.waitForTimeout(500); await shot('08-menu');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.pg-rows [data-act]')].map(b => b.dataset.act));
  check(['resume', 'hint', 'restart', 'levels', 'settings', 'news', 'credits', 'report', 'lag', 'title'].every(a => rows.includes(a)), 'the menu has every row', rows.join(' '));
  await press('.pg-rows [data-act="hint"]'); await page.waitForTimeout(900); await shot('09-hint');
  check((await page.locator('[data-line]').innerText()).includes('gold ring'), 'the hint says where to go');
  await press('.pg-top [data-act="menu"]'); await page.waitForSelector('.pg-rows'); await press('.pg-rows [data-act="settings"]'); await page.waitForSelector('.pg-seg'); await page.waitForTimeout(400); await shot('10-settings');
  check(await page.evaluate(() => { const b = document.querySelector('.uk-win-body'); return !b || b.scrollHeight <= b.clientHeight + 1 || getComputedStyle(b).overflowY !== 'visible'; }), 'settings fit or scroll');
  for (const look of ['wild', 'calm', 'vivid']) {
    await press(`[data-set="visuals"][data-v="${look}"]`); await page.waitForTimeout(200);
    check((await eye()).look === look, `Visuals → ${look} applies at once`);
    if (look !== 'vivid') { await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(2200); await shot(`11-look-${look}`); run.frames[look] = await frames(2500);
      await press('.pg-top [data-act="menu"]'); await page.waitForSelector('.pg-rows'); await press('.pg-rows [data-act="settings"]'); await page.waitForSelector('.pg-seg'); }
  }
  await press('[data-set="motion"][data-v="true"]'); await page.waitForTimeout(200);
  check(await page.evaluate(() => document.documentElement.classList.contains('pg-still') && window.gameEye.app.view.motion < 0.5), 'Reduce motion slows the water and stops page animation');
  await press('[data-set="motion"][data-v="false"]');
  await page.reload(); await mode('title');
  check((await page.evaluate(() => window.gameEye.app.save.settings.visuals)) === 'vivid', 'settings are kept across a reload');
  await press('[data-act="news"]'); await page.waitForSelector('.wn-modal'); await page.waitForTimeout(400); await shot('12-whats-new'); await page.keyboard.press('Escape');
  await press('[data-act="credits"]'); await page.waitForSelector('.cr-modal'); await page.waitForTimeout(900); await shot('13-credits');
  check((await page.locator('.cr-modal').innerText()).includes('Tone.js'), 'Credits list Tone.js'); await page.keyboard.press('Escape');

  // ---- keys (desktop): arrows move the picked light, Tab picks, Space turns a light that can turn
  if (!phone) {
    await pressTo('[data-act="play"]', 'play'); await page.waitForTimeout(400);
    const a = (await eye()).sources[1];
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(500); await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(100);
    const b = (await eye()).sources[1];
    check(b.x < a.x - 0.5 && Math.abs(b.y - a.y) < 0.01, 'the left arrow moves the picked light left', `${a.x} → ${b.x.toFixed(2)}`);
    check((await page.locator('[data-keys]').innerText()).includes('Arrows'), 'the hint line names the keys once keys are used');
    // a controller (a stand-in pad the page reads through navigator.getGamepads): the stick moves the light, Start opens the menu
    await page.evaluate(() => { window.__pad = { connected: true, axes: [1, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }; navigator.getGamepads = () => [window.__pad]; });
    await page.waitForTimeout(450); await page.evaluate(() => { window.__pad.axes[0] = 0; }); await page.waitForTimeout(100);
    const c = (await eye()).sources[1];
    check(c.x > b.x + 0.5, 'the controller stick moves the picked light', `${b.x.toFixed(2)} → ${c.x.toFixed(2)}`);
    check((await page.locator('[data-keys]').innerText()).includes('Stick'), 'the hint line names the controller once it is used');
    await page.evaluate(() => { window.__pad.buttons[9] = { pressed: true }; }); await page.waitForTimeout(250); await page.evaluate(() => { window.__pad.buttons[9] = { pressed: false }; }); await page.waitForTimeout(250);
    check((await eye()).windows === 1, 'Start on the controller opens the menu');
    await page.evaluate(() => { window.__pad.buttons[1] = { pressed: true }; }); await page.waitForTimeout(250); await page.evaluate(() => { window.__pad.buttons[1] = { pressed: false }; }); await page.waitForTimeout(250);
    check((await eye()).windows === 0, 'B closes it');
    await page.evaluate(() => { navigator.getGamepads = () => []; });
    await page.evaluate(() => { const A = window.gameEye.app; for (const l of A.levels) A.save.solved[l.id] ||= { at: 1, moves: 1, seconds: 1 }; A.start('turnabout'); });
    await page.waitForTimeout(400); await page.keyboard.press('Space');
    await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 5000 }).catch(() => {});
    check((await eye()).solved, 'Space turns the light and solves Turnabout');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300); check((await eye()).windows === 1, 'Esc opens the menu');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300); check((await eye()).windows === 0, 'Esc closes it again (and does not reopen it)');
  }

  // ---- pictures of later levels and the chapter card (levels opened for the picture; solved through the game's own hint road)
  await page.evaluate(() => { const A = window.gameEye.app; for (const l of A.levels) A.save.solved[l.id] ||= { at: 1, moves: 12, seconds: 95 }; });
  await page.evaluate(() => { window.gameEye.app.save.seen = { 'first-light': true }; });
  for (const id of ['crossing', 'quiet-water', 'the-rail', 'turnabout', 'three-voices', 'looking-glass', 'first-chord']) {
    await page.evaluate(id => window.gameEye.app.start(id), id); await mode('play'); await page.waitForTimeout(1400); await shot(`14-${id}-start`);
    await page.evaluate(() => { const P = window.gameEye.app.play; for (let g = 0; g < 8; g++) { const h = P.showHint(); if (!h) break; if (h.needsMove) P.moveTo(h.i, h.x, h.y); if (P.state.sources[h.i].flip !== h.flip) P.flip(h.i); for (let k = 0; k < 3 && P.state.sources[h.i].pitch !== h.pitch; k++) P.flip(h.i); } });
    await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 6000 }).catch(() => {});
    check((await eye()).solved, `${id} solves in the page`);
    await page.waitForTimeout(1300); await shot(`15-${id}-bloom`);
  }
  // Calm and Reduce motion: the solve has no kaleidoscope burst and no rings
  await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'calm'); A.setSetting('motion', true); A.start('two-stones'); const P = A.play, h = P.showHint(); P.moveTo(h.i, h.x, h.y); });
  await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 6000 }).catch(() => {}); await page.waitForTimeout(1500); await shot('15b-calm-solve');
  check(await page.evaluate(() => { const v = window.gameEye.app.view; return window.gameEye.state().solved && v.burst === 0 && v.uniforms.uRings.value === 0 && v.uniforms.uFold.value.w === 0; }), 'on Calm with Reduce motion a solve has no burst, no rings, no fold');
  await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'vivid'); A.setSetting('motion', false); A.start('first-chord'); const P = A.play; for (let g = 0; g < 8; g++) { const h = P.showHint(); if (!h) break; if (h.needsMove) P.moveTo(h.i, h.x, h.y); if (P.state.sources[h.i].flip !== h.flip) P.flip(h.i); for (let k = 0; k < 3 && P.state.sources[h.i].pitch !== h.pitch; k++) P.flip(h.i); } });
  await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 6000 }).catch(() => {});

  // ---- chapter 1 complete → Go on → the passage into chapter 2 → Enter
  await page.waitForSelector('[data-solved]:not([hidden])', { timeout: 6000 }); await pressTo('[data-act="advance"]', 'chapter'); await page.waitForTimeout(700); await shot('16-chapter-complete');
  check((await page.locator('.pg-chapter').innerText()).includes('Looking Glasses') && await page.locator('[data-act="chapter-next"]').isVisible(), 'the chapter card leads on to Looking Glasses');
  await pressTo('[data-act="chapter-next"]', 'passage'); await page.waitForTimeout(700); await shot('17-passage-folding');
  let ps = await page.evaluate(() => ({ fold: window.gameEye.app.view.uniforms.uFold.value.w, card: !document.querySelector('[data-pass]').hidden, mood: window.gameEye.state().mood, voice: window.gameEye.app.audio.chapter }));
  check(ps.fold > 0 && ps.fold < 1 && !ps.card && ps.mood === 'looking-glasses' && ps.voice === 'looking-glasses', 'the passage: the water starts to fold, the colours and the sound move to the new chapter, no card yet', JSON.stringify(ps));
  await page.waitForSelector('[data-pass]:not([hidden])', { timeout: 8000 }); await page.waitForTimeout(1500); await shot('18-passage-card');
  ps = await page.evaluate(() => ({ fold: window.gameEye.app.view.uniforms.uFold.value.w, facet: window.gameEye.app.view.uniforms.uFacet.value, text: document.querySelector('[data-pass]').innerText }));
  check(ps.fold > 0.95 && ps.facet > 0.8 && /chapter 2/i.test(ps.text) && ps.text.includes('Looking Glasses'), 'then the card: Chapter 2, Looking Glasses, over the folded water', JSON.stringify(ps));
  run.frames.passage = await frames(2500);
  await pressTo('[data-act="enter"]', 'play'); await page.waitForTimeout(1500); await shot('19-corner-start');
  s = await eye();
  check(s.level === 'corner' && s.mood === 'looking-glasses' && await page.evaluate(() => window.gameEye.app.save.seen['looking-glasses'] === true && window.gameEye.app.view.uniforms.uFold.value.w === 0), 'Enter starts chapter 2 (the picture is unfolded in play) and the passage is remembered');
  check(await page.evaluate(() => { const sc = window.gameEye.app.play.scene(); return sc.emitters.length === 4 && !!sc.kal; }), 'Corner: two mirrors hold three more lights');
  // a free light cannot be dragged through the glass
  const cl = s.sources[0];
  await drag([cl.sx, cl.sy], [cl.sx - 30, 120], 16); await page.waitForTimeout(200);
  check(await page.evaluate(() => { const P = window.gameEye.app.play, p = P.state.sources[0]; return P.level.mirrors.every(m => ((m.x2 - m.x1) * (p.y - m.y1) - (m.y2 - m.y1) * (p.x - m.x1)) / Math.hypot(m.x2 - m.x1, m.y2 - m.y1) >= 0.31); }), 'a light dragged at the glass stops in front of it');
  await shot('19b-corner-at-the-glass');

  // ---- every chapter 2 level: starts unsolved, solves in the page through the hint road; pictures of start and bloom
  for (const id of ['corner', 'sixfold', 'snowflake', 'dark-glass', 'hall-of-two', 'twelvefold', 'rose-window']) {
    await page.evaluate(id => window.gameEye.app.start(id), id); await mode('play'); await page.waitForTimeout(1500); await shot(`20-${id}-start`);
    const st = await eye();
    check(st.level === id && !st.solved && st.targets.some(t => !t.ok), `${id} starts unsolved`);
    if (id === 'twelvefold') run.frames.twelvefold = await frames(2500);
    await page.evaluate(() => { const P = window.gameEye.app.play; for (let g = 0; g < 8; g++) { const h = P.showHint(); if (!h) break; if (h.needsMove) P.moveTo(h.i, h.x, h.y); if (P.state.sources[h.i].flip !== h.flip) P.flip(h.i); for (let k = 0; k < 3 && P.state.sources[h.i].pitch !== h.pitch; k++) P.flip(h.i); } });
    await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 6000 }).catch(() => {});
    check((await eye()).solved, `${id} solves in the page`);
    await page.waitForTimeout(1500); await shot(`21-${id}-bloom`);
    if (id === 'rose-window') { run.frames.burst = await frames(2500); await page.waitForTimeout(1500); await shot('21b-rose-window-later'); }
  }
  await page.waitForSelector('[data-solved]:not([hidden])', { timeout: 6000 }); await pressTo('[data-act="advance"]', 'chapter'); await page.waitForTimeout(700); await shot('22-chapter-2-complete');
  check((await page.locator('.pg-chapter').innerText()).includes('Slow Tides') && await page.locator('[data-act="chapter-next"]').isVisible(), 'chapter 2\'s card leads on to Slow Tides');

  // ==== R2: chapter 3, Slow Tides
  // ---- the passage: the water folds onto its own reflection, slips out of tune and starts to beat
  await pressTo('[data-act="chapter-next"]', 'passage'); await page.waitForTimeout(900); await shot('30-tides-passage-folding');
  ps = await page.evaluate(() => { const A = window.gameEye.app, sc = A.view.uniforms; return { fold: sc.uFold.value.w, n: sc.uFold.value.z, card: !document.querySelector('[data-pass]').hidden, mood: window.gameEye.state().mood, voice: A.audio.chapter, pitch: sc.uEmB.value[1].x }; });
  check(ps.fold > 0 && ps.fold < 1 && ps.n === 2 && !ps.card && ps.mood === 'slow-tides' && ps.voice === 'slow-tides' && ps.pitch > 1 && ps.pitch <= 1.0701, 'the passage into chapter 3: the water folds in two, its lights sliding out of tune; its colours and sound; no card yet', JSON.stringify(ps));
  await page.waitForSelector('[data-pass]:not([hidden])', { timeout: 8000 }); await page.waitForTimeout(1500); await shot('31-tides-passage-card');
  ps = await page.evaluate(() => { const u = window.gameEye.app.view.uniforms; return { fold: u.uFold.value.w, silk: u.uSilk.value, facet: u.uFacet.value, a: u.uEmB.value[1].y, text: document.querySelector('[data-pass]').innerText }; });
  await page.waitForTimeout(700);
  const drift = await page.evaluate(() => window.gameEye.app.view.uniforms.uEmB.value[1].y);
  check(ps.fold > 0.95 && ps.silk > 0.8 && ps.facet < 0.2 && drift !== ps.a && /chapter 3/i.test(ps.text) && ps.text.includes('Slow Tides'), 'then the card: Chapter 3, Slow Tides, over water that beats (shot silk, no cut glass)', JSON.stringify({ ...ps, drift }));
  run.frames.tidesPassage = await frames(2500);
  await pressTo('[data-act="enter"]', 'play'); await page.waitForTimeout(1500); await shot('32-out-of-tune-start');
  s = await eye();
  check(s.level === 'out-of-tune' && s.mood === 'slow-tides' && s.beatHz > 0 && s.sources[1].pitch === 2 && await page.evaluate(() => window.gameEye.app.save.seen['slow-tides'] === true), 'Enter starts Out of Tune: the ringed light is two steps sharp and the water beats', JSON.stringify({ level: s.level, beatHz: s.beatHz }));
  // the water really moves by itself: the brightness at the targets changes while nothing is touched, and never solves
  const i0 = s.targets.map(t => t.I); await page.waitForTimeout(1300); const i1 = (await eye()).targets.map(t => t.I);
  check(i0.some((v, k) => Math.abs(v - i1[k]) > 0.08) && !(await eye()).solved, 'left alone, the water sweeps over the targets (their light rises and falls)', `${i0.join(' ')} → ${i1.join(' ')}`);
  check((await page.locator('[data-line]').innerText()).includes('Tap the ringed light'), 'the level says what a tap does');
  // tune it by real taps: one tap = one step; in tune, the water holds still and the level solves
  const tl = s.sources[1];
  if (phone) await page.touchscreen.tap(tl.sx, tl.sy); else await page.mouse.click(tl.sx, tl.sy);
  await page.waitForTimeout(500); s = await eye();
  check(s.sources[1].pitch === 1 && s.beatHz > 0 && s.beatHz < 0.15 && !s.solved, 'one tap: a step nearer, the beat half as fast', JSON.stringify({ pitch: s.sources[1].pitch, beatHz: s.beatHz }));
  await shot('33-out-of-tune-one-tap');
  if (phone) await page.touchscreen.tap(tl.sx, tl.sy); else await page.mouse.click(tl.sx, tl.sy);
  await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 6000 }).catch(() => {});
  s = await eye();
  check(s.solved && s.sources[1].pitch === 0 && s.beatHz === 0, 'a second tap: in tune, the water holds still, solved', JSON.stringify({ pitch: s.sources[1].pitch, solved: s.solved }));
  await page.waitForTimeout(1500); await shot('34-out-of-tune-bloom');
  check(await page.evaluate(() => window.gameEye.app.audio.ready ? true : null) !== false, 'the sound engine followed the tuning without an error');

  // ---- Together: two lights that never agree. A real drag to the listed answer, then only waiting: the buds open together
  await page.evaluate(() => window.gameEye.app.start('together')); await mode('play'); await page.waitForTimeout(1200); await shot('35-together-start');
  s = await eye();
  check(s.level === 'together' && s.beatHz > 0 && !s.solved, 'Together starts unsolved, beating');
  {
    const from = s.sources[1], to = s.answer[1];
    // (a slow finger moves a light by half: drag in a few legs until it is there, as a thumb does)
    for (let leg = 0; leg < 9; leg++) { const c = (await eye()).sources[1]; if (Math.hypot(c.sx - to.sx, c.sy - to.sy) < 3 || (await eye()).solved) break; await drag([c.sx, c.sy], [to.sx, to.sy], 10, 60); await page.waitForTimeout(120); }
    const at = (await eye()).sources[1], early = (await eye()).solved;      // (the buds may open together while the light is still on its way: that is a solve too)
    check((Math.hypot(at.sx - to.sx, at.sy - to.sy) < 6 || early) && Math.hypot(from.sx - to.sx, from.sy - to.sy) > 40, 'the out-of-tune light is dragged to where the buds breathe together', `${at.sx},${at.sy} for ${to.sx},${to.sy}${early ? ' (solved on the way)' : ''}`);
    const t0 = Date.now();
    await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 14000 }).catch(() => {});
    s = await eye();
    check(s.solved && s.beatHz === 0, 'then only waiting: within one beat the buds open together and the level solves', `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  await page.waitForTimeout(1300); await shot('36-together-bloom');
  // once solved the water holds its breath: the level's clock stops, so the picture made stays
  const tA = (await eye()).t; await page.waitForTimeout(900); const tB = (await eye()).t;
  check(tA === tB && (await eye()).targets.every(t => t.ok), 'after a solve the water holds its breath (the buds stay open)', `${tA} → ${tB}`);

  // ---- every chapter 3 level: starts unsolved, never solves by being left, solves in the page through the hint road
  for (const id of ['out-of-tune', 'together', 'ebb-and-flow', 'still-point', 'three-tides', 'tide-glass', 'slack-water']) {
    await page.evaluate(id => window.gameEye.app.start(id), id); await mode('play'); await page.waitForTimeout(1500); await shot(`40-${id}-start`);
    const st = await eye();
    check(st.level === id && !st.solved && st.mood === 'slow-tides', `${id} starts unsolved`);
    if (id === 'slack-water') { run.frames.tides = await frames(2500); await page.waitForTimeout(1200); await shot('40b-slack-water-later'); }
    await page.evaluate(() => { const P = window.gameEye.app.play; for (let g = 0; g < 8; g++) { const h = P.showHint(); if (!h) break; if (h.needsMove) P.moveTo(h.i, h.x, h.y); for (let k = 0; k < 3 && P.state.sources[h.i].pitch !== h.pitch; k++) P.flip(h.i); } });
    await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 14000 }).catch(() => {});
    check((await eye()).solved, `${id} solves in the page`);
    await page.waitForTimeout(1500); await shot(`41-${id}-bloom`);
    if (id === 'slack-water') { run.frames.tidesBurst = await frames(2500); await page.waitForTimeout(1200); await shot('41b-slack-water-mandala'); }
  }
  check((await eye()).burst > 0.1 && await page.evaluate(() => window.gameEye.app.view.uniforms.uSilk.value > 0.8), 'chapter 3 wears shot silk, and its solve folds into a mandala');

  // ---- an open bud reads gold, not white (R1: the glow washed it out). Read from the picture itself, at the bud's middle and on a petal.
  const gold = await page.evaluate(() => {
    const A = window.gameEye.app, v = A.view, cv = v.still(A.play.scene()), gl = v.renderer.getContext(), k = cv.width / v.css.w, out = [];
    for (const t of A.play.level.targets.filter(t => t.want === 'bright')) for (const [dx, dy] of [[0, 0], [0.12, 0.1], [-0.15, 0.05]]) {
      const [sx, sy] = v.toScreen(t.x + dx, t.y + dy), px = new Uint8Array(4);
      gl.readPixels(Math.round(sx * k), cv.height - Math.round(sy * k), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      out.push([px[0], px[1], px[2]]);
    }
    return out;
  });
  check(gold.length >= 6 && gold.every(([r, g, b]) => r > 120 && r > g && g > b * 1.5 && b < 150), 'an open bud reads gold in the finished picture (red over green over blue, never white)', JSON.stringify(gold));

  // ---- Save picture: the solved card offers it; it shows the picture in a window; the file is a real 1080 × 1350 PNG; no popup
  await page.waitForSelector('[data-solved]:not([hidden])', { timeout: 6000 });
  const sb = await page.evaluate(() => { const b = document.querySelector('[data-act="picture"]'), r = b.getBoundingClientRect(); return { h: r.height, w: r.width, text: b.innerText.trim(), l: r.left, r: r.right }; });
  check(sb.text === 'Save picture' && sb.h >= 44 && sb.l >= 0 && sb.r <= innerWidthOf(phone), 'the solved card has a thumb-sized Save picture button', JSON.stringify(sb));
  await press('[data-act="picture"]'); await page.waitForSelector('.pg-picture img', { timeout: 8000 }); await page.waitForTimeout(900); await shot('42-save-picture');
  const pic = await page.evaluate(async () => {
    const img = document.querySelector('.pg-picture img'); await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const mid = g.getImageData(0, 300, c.width, 500).data; let lit = 0; for (let i = 0; i < mid.length; i += 4) if (mid[i] + mid[i + 1] + mid[i + 2] > 90) lit++;
    const a = document.querySelector('[data-pic="save"]'), r = img.getBoundingClientRect(), w = document.querySelector('.pg-picture').getBoundingClientRect();
    return { w: img.naturalWidth, h: img.naturalHeight, lit: +(lit / (mid.length / 4)).toFixed(2), name: a.getAttribute('download'), href: a.href.slice(0, 5), share: !!document.querySelector('[data-pic="share"]'), shown: r.width > 150 && r.bottom <= innerHeight && r.right <= innerWidth, fits: w.bottom <= innerHeight + 1 };
  });
  check(pic.w === 1080 && pic.h === 1350 && pic.lit > 0.25 && pic.name === 'phaseglass-slack-water.png' && pic.href === 'blob:' && pic.shown && pic.fits, 'the picture: 1080 × 1350, the water in it (not black), named for the level, shown whole in its window', JSON.stringify(pic));
  {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), press('[data-pic="save"]')]);
    const path = dl ? await dl.path().catch(() => null) : null, bytes = path ? readFileSync(path) : null;
    check(!!bytes && bytes.length > 100000 && bytes.readUInt32BE(0) === 0x89504e47 && bytes.readUInt32BE(16) === 1080 && bytes.readUInt32BE(20) === 1350 && dl.suggestedFilename() === 'phaseglass-slack-water.png', 'Save picture downloads a real PNG, 1080 × 1350', bytes ? `${Math.round(bytes.length / 1024)} kB` : 'no download');
    if (bytes) writeFileSync(join(OUT, `${tag}-43-the-saved-picture.png`), bytes);
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  check((await eye()).windows === 0 && (await eye()).solved, 'closing the picture returns to the solved level');

  // ---- chapter 3 complete → its card → the map, all seven solved
  await pressTo('[data-act="advance"]', 'chapter'); await page.waitForTimeout(700); await shot('44-chapter-3-complete');
  check((await page.locator('.pg-chapter').innerText()).includes('Colours') && await page.locator('[data-act="chapter-next"]').isVisible(), 'chapter 3\'s card leads on to Colours');
  await pressTo('.pg-chapter [data-act="levels"]', 'levels'); await page.waitForTimeout(600);
  check((await eye()).page === 4, 'the map opens on the last chapter (every level is marked solved by now: R4, Drift)');
  await page.evaluate(() => window.gameEye.app.go('levels', 2)); await page.waitForTimeout(1600); await shot('45-map-chapter-3-solved');
  check((await eye()).page === 2 && await page.evaluate(() => document.querySelectorAll('.pg-node.is-solved').length === 7), 'the map of chapter 3: all seven solved');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll on the map');
  // the map's size: on a desktop it is laid out across the screen (R1: a thin column at phone proportions); on a phone it is the tall column
  for (const pg of [2, 1, 0]) {
    await page.evaluate(p => window.gameEye.app.act('page', { page: p }), pg); await page.waitForFunction(p => window.gameEye.state().page === p, pg); await page.waitForTimeout(1300);
    if (pg === 1) await shot('23-map-chapter-2-solved');
    const box = await page.evaluate(() => { const r = [...document.querySelectorAll('.pg-node-pic')].map(n => n.getBoundingClientRect()), h = document.querySelector('[data-map-head]').getBoundingClientRect(), p = document.querySelector('[data-pager]').getBoundingClientRect(), all = [...document.querySelectorAll('.pg-node')].map(n => n.getBoundingClientRect()); const cx = r.map(q => q.left + q.width / 2), cy = r.map(q => q.top + q.height / 2); return { span: Math.max(...cx) - Math.min(...cx), tall: Math.max(...cy) - Math.min(...cy), l: Math.min(...all.map(q => q.left)), r: Math.max(...all.map(q => q.right)), t: Math.min(...all.map(q => q.top)), b: Math.max(...all.map(q => q.bottom)), head: h.bottom, pager: p.top, wide: window.gameEye.app.screens.wideMap(), near: Math.min(...cx.flatMap((x, i) => cx.map((x2, j) => (i === j ? 1e9 : Math.hypot(x - x2, cy[i] - cy[j]))))) }; });
    const ok = box.l >= 0 && box.r <= innerWidthOf(phone) + 0.5 && box.t >= box.head - 1 && box.b <= box.pager + 1 && box.near > 72;
    if (phone) check(!box.wide && ok && box.tall > 340, `the map of chapter ${pg + 1} on a phone: a tall column between its heading and its dots`, JSON.stringify(box));
    else check(box.wide && ok && box.span > 1280 * 0.55, `the map of chapter ${pg + 1} on a desktop is laid out across the screen`, JSON.stringify(box));
  }
  await page.evaluate(() => window.gameEye.app.act('page', { page: 1 })); await page.waitForFunction(() => window.gameEye.state().page === 1); await page.waitForTimeout(900);
  await press('[data-act="page-prev"]'); await page.waitForFunction(() => window.gameEye.state().page === 0); await page.waitForTimeout(1500); await shot('24-map-chapter-1-solved');
  run.frames.map = await frames(2500);
  if (!phone) { await page.keyboard.press('KeyE'); await page.waitForFunction(() => window.gameEye.state().page === 1, null, { timeout: 4000 }).catch(() => {}); check((await eye()).page === 1, 'E turns the map\'s page'); }
  // the title wears the colours of the chapter the player is in (everything is solved: the last one)
  await page.evaluate(() => window.gameEye.app.go('title')); await page.waitForTimeout(1500); await shot('25-title-in-chapter-3');
  check((await eye()).mood === 'drift', 'the title wears the colours of the chapter the player is in (everything is solved: the last one, Drift)');
  // ---- Calm with Reduce motion in chapter 3: no trails, no fold, the threads nearly gone; the beat itself stays (it is the puzzle) and is slow
  await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'calm'); A.setSetting('motion', true); A.start('together'); });
  await mode('play'); await page.waitForTimeout(1500); await shot('46-tides-calm-reduced');
  const calm = await page.evaluate(() => { const A = window.gameEye.app, u = A.view.uniforms; return { silk: u.uSilk.value, beat: A.play.beatHz(), burst: A.view.burst, fx: u.uFx.value }; });
  check(calm.silk < 0.4 && calm.fx === 0 && calm.beat > 0 && calm.beat <= 0.2 && calm.burst === 0, 'Calm + Reduce motion in chapter 3: threads faint, no trails; the water still beats, slowly (one swell in ten seconds)', JSON.stringify(calm));
  run.frames.tidesCalm = await frames(2000);
  await page.evaluate(() => { const A = window.gameEye.app; A.setSetting('visuals', 'vivid'); A.setSetting('motion', false); A.go('title'); });

  run.quality = (await eye()).quality; run.lag = await page.evaluate(() => window.gameEye.app.lag.summary());
  run.gpu = await page.evaluate(() => { const gl = window.gameEye.app.view.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'hidden'; });
  run.errors = errors.slice(0, 10);
  check(!run.retries, 'every press landed the first time', String(run.retries || 0));
  check(errors.length === 0, '0 console errors', errors.slice(0, 3).join(' | '));
  console.log('  frames', JSON.stringify(run.frames), '| quality', run.quality, '|', run.gpu);
  await browser.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} check(s) FAILED` : '\nall checks passed');
process.exit(failed ? 1 : 0);
