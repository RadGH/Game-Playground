// Phaseglass R0 in a real browser, a phone (390 × 844, real touches) then a desktop (1280 × 800, mouse + keys):
// first-visit card → title → levels → level 1 solved by a real drag → Next → menu, settings, the three strengths of
// visuals, keys; frame times; 0 console errors. Pictures + report.json in shots/r0/.
//   node prototypes/phaseglass/tests/r0-look.mjs [--phone | --desktop] [--base http://localhost:8401]
// One browser at a time (tools/browser-guard.cjs holds the machine-wide lock through the Playwright hook).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r0'); mkdirSync(OUT, { recursive: true });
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
  const mode = m => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: 60000 });
  const press = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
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
  const frames = (ms = 4000) => page.evaluate(ms => new Promise(done => { const d = []; let last = 0; const t0 = performance.now(); const f = t => { if (last) d.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else { d.sort((a, b) => a - b); done({ n: d.length, median: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d[d.length - 1].toFixed(1) }); } }; requestAnimationFrame(f); }), ms);
  const run = report.runs[tag] = { when: new Date().toISOString(), frames: {} };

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
  await press('[data-act="levels"]'); await mode('levels'); await page.waitForTimeout(700); await shot('03-levels');
  const nodes = await page.evaluate(() => [...document.querySelectorAll('.pg-node')].map(n => n.className.replace('pg-node ', '')));
  check(nodes.length === 8 && nodes[0] === 'is-open' && nodes[1] === 'is-open' && nodes.slice(2).every(c => c === 'is-locked'), 'eight levels: two open, six locked', nodes.join(' '));
  await press('.pg-node[data-level="two-stones"]'); await mode('play'); await page.waitForTimeout(1500); await shot('04-level-1-start');

  // ---- every HUD button is on top at its own middle (nothing invisible over it)
  const covered = await page.evaluate(() => [...document.querySelectorAll('.pg-hud button')].filter(b => b.offsetParent).filter(b => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(e === b || b.contains(e)); }).map(b => b.dataset.act));
  check(covered.length === 0, 'HUD buttons can be pressed', covered.join(','));
  check(await page.evaluate(() => [...document.querySelectorAll('.pg-hud button')].filter(b => b.offsetParent).every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })), 'HUD buttons are at least 44 px');

  // ---- level 1 by a real drag: the free light to the answer the level file lists
  let s = await eye();
  check(s.level === 'two-stones' && !s.solved && s.targets.every(t => !t.ok), 'level 1 starts unsolved');
  const src = s.sources[1], ans = s.answer[1];
  await drag([src.sx, src.sy], [(src.sx + ans.sx) / 2, (src.sy + ans.sy) / 2], 14); await page.waitForTimeout(250); await shot('05-level-1-dragging');
  s = await eye(); const mid = s.sources[1];
  check(Math.hypot(mid.sx - src.sx, mid.sy - src.sy) > 10, 'the light follows the drag', `${src.sx},${src.sy} → ${mid.sx},${mid.sy}`);
  await drag([mid.sx, mid.sy], [ans.sx, ans.sy], 14, 200);
  await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 8000 }).catch(() => {});
  s = await eye();
  check(s.solved && s.solvedIds.includes('two-stones'), 'level 1 solved by the drag and saved', JSON.stringify(s.targets));
  await page.waitForTimeout(900); await shot('06-level-1-bloom');
  await page.waitForSelector('[data-solved]:not([hidden])', { timeout: 6000 }); await page.waitForTimeout(700); await shot('07-level-1-solved');
  run.frames.play = await frames(4000);
  await page.waitForFunction(() => window.gameEye.app.audio.ready || window.gameEye.app.audio.failed, null, { timeout: 15000 }).catch(() => {});
  run.audio = await page.evaluate(() => ({ ready: window.gameEye.app.audio.ready, failed: window.gameEye.app.audio.failed, context: window.Tone?.getContext().state || 'none' }));
  check(run.audio.ready && !run.audio.failed && run.audio.context === 'running', 'sound started after the first taps (Tone.js loaded, context running)', JSON.stringify(run.audio));
  await press('[data-act="advance"]'); await page.waitForTimeout(700);
  s = await eye(); check(s.level === 'crossing' && s.mode === 'play' && !s.solved, 'Next goes to level 2');
  await page.reload(); await mode('title');
  check((await page.locator('[data-act="play"]').innerText()).includes('Continue') && (await page.locator('[data-act="play"]').innerText()).includes('Crossing'), 'after a reload the title continues at level 2');
  await press('[data-act="play"]'); await mode('play'); await page.waitForTimeout(600);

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
    await press('[data-act="play"]'); await mode('play'); await page.waitForTimeout(400);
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
  for (const id of ['quiet-water', 'three-voices', 'looking-glass', 'first-chord']) {
    await page.evaluate(id => window.gameEye.app.start(id), id); await mode('play'); await page.waitForTimeout(1400); await shot(`14-${id}-start`);
    await page.evaluate(() => { const P = window.gameEye.app.play; for (let g = 0; g < 8; g++) { const h = P.showHint(); if (!h) break; if (h.needsMove) P.moveTo(h.i, h.x, h.y); if (P.state.sources[h.i].flip !== h.flip) P.flip(h.i); } });
    await page.waitForFunction(() => window.gameEye.state().solved, null, { timeout: 6000 }).catch(() => {});
    check((await eye()).solved, `${id} solves in the page`);
    await page.waitForTimeout(1300); await shot(`15-${id}-bloom`);
  }
  await page.waitForSelector('[data-solved]:not([hidden])', { timeout: 6000 }); await press('[data-act="advance"]'); await mode('chapter'); await page.waitForTimeout(700); await shot('16-chapter-complete');
  await press('.pg-chapter [data-act="levels"]'); await mode('levels'); await page.waitForTimeout(600); await shot('17-levels-all-solved');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll on the level list');

  run.quality = (await eye()).quality; run.lag = await page.evaluate(() => window.gameEye.app.lag.summary());
  run.gpu = await page.evaluate(() => { const gl = window.gameEye.app.view.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'hidden'; });
  run.errors = errors.slice(0, 10);
  check(errors.length === 0, '0 console errors', errors.slice(0, 3).join(' | '));
  console.log('  frames', JSON.stringify(run.frames), '| quality', run.quality, '|', run.gpu);
  await browser.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} check(s) FAILED` : '\nall checks passed');
process.exit(failed ? 1 : 0);
