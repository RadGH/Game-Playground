// Girderfall R5 item 12 (game-standards §16.4): the Graphics menu by real taps on a phone-sized view (Settings → Graphics,
// a switch, the frame time readout), then what each costly feature costs during a high-rise collapse with the new glass
// wave and breaking floor plates: the same job and camera, ONE switch off at a time, each case twice. Frame times from
// the game's own frame log (the median and the slow 95th percentile over the collapse). A table in shots/r5/graphics.json.
// One browser at a time (tools/browser-guard.cjs holds the lock).
//   node prototypes/girderfall/tests/r5-graphics.mjs [--base http://localhost:8401] [--job sky-harbour] [--runs 2]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r5'); mkdirSync(OUT, { recursive: true });
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const JOB = arg('--job', 'sky-harbour'), RUNS = Number(arg('--runs', 2));
const CASES = [['all on (High)', {}], ['shadows off', { shadows: 'off' }], ['contact shade off', { ao: false }], ['glow off', { glow: false }], ['colour grade off', { grade: false }],
  ['smooth edges off', { aa: false }], ['debris few', { particles: 'few' }], ['dust off', { dust: false }], ['glass shards off', { shards: false }], ['draw distance near', { distance: 'near' }], ['render scale 75%', { scale: 0.75 }]];
let failed = 0; const check = (ok, what) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', what); };
// (frames are not held to the screen's 60 a second here, and the processor is slowed 4x like a phone: otherwise every
// case reads 16.7 ms and the table says nothing)
const browser = await chromium.launch({ args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
  await page.addInitScript(() => localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'));
  await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/girderfall/`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 45000 });
  await page.evaluate(() => { const A = window.gameEye.app; A.saves.write = () => {}; A.save.settings.replay = false; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });
  // ---- the menu by taps: ☰ → Settings → Graphics settings → Shadows: Off, Show frame time: On
  await page.evaluate(id => window.gameEye.app.startJob(id, { brief: false }), JOB); await page.waitForFunction(() => !window.gameEye.state().loading, null, { timeout: 60000 }); await page.waitForTimeout(800);
  await page.locator('[data-act="menu"]:visible').first().tap(); await page.waitForTimeout(400);
  await page.tap('.gf-menu [data-act="settings"]'); await page.waitForTimeout(400);
  await page.tap('.gf-settings [data-gfx]'); await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, 'graphics-menu-phone.jpg'), type: 'jpeg', quality: 80 });
  await page.tap('.gf-gfx [data-g="shadows"][data-v="off"]'); await page.waitForTimeout(300);
  await page.tap('.gf-gfx [data-ft="true"]'); await page.waitForTimeout(300);
  const st = await page.evaluate(() => ({ q: window.gameEye.app.save.settings.quality, g: window.gameEye.app.save.settings.gfx, shadow: window.gameEye.app.view.renderer.shadowMap.enabled, ft: !!document.querySelector('.gf-frametime:not([hidden])') }));
  check(st.q === 'custom' && st.g.shadows === 'off' && !st.shadow && st.ft, `a switch makes it Custom and takes effect at once; the frame time readout shows (${JSON.stringify(st)})`);
  await page.evaluate(() => window.gameEye.app.windows.closeAll());
  // ---- the measurements
  await page.evaluate(() => { window.gameEye.app.save.settings.fps = 1000; });                    // (the game's own frame cap off for the measuring)
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const rows = [];
  for (const [name, sw] of CASES) {
    const ms = [];
    for (let r = 0; r < RUNS; r++) {
      await page.evaluate(([sw]) => { const A = window.gameEye.app; A.save.settings.gfx = { base: 'high', ...sw }; A.setSetting('quality', 'custom'); }, [sw]);
      await page.evaluate(id => window.gameEye.app.startJob(id, { brief: false }), JOB);
      await page.waitForFunction(id => { const s = window.gameEye.state(); return s.job === id && !s.loading; }, JOB, { timeout: 60000 });
      await page.waitForTimeout(1500);
      await page.evaluate(() => {
        const A = window.gameEye.app, P = [...A.view.pieces.values()].filter(p => p.kind === 'part');
        for (const c of P.filter(p => p.tag === 'column' && p.pos[1] < 3.4 && p.pos[0] > 0)) A.link.act({ type: 'place', tool: 'charge', piece: c.id, at: [...c.pos] });
        const core = P.find(p => p.tag === 'core' && p.pos[1] < 3.4); if (core) A.link.act({ type: 'place', tool: 'charge', piece: core.id, at: [...core.pos] });
        A.link.act({ type: 'detonate' }); A.job.acted = true; A.frames.length = 0;
      });
      await page.waitForTimeout(16000);                         // (the tower stands a moment, hinges, falls, lands and settles)
      const f = await page.evaluate(() => window.gameEye.app.frames.slice().sort((a, b) => a - b));
      const q = p => f[Math.min(f.length - 1, Math.floor(f.length * p))];
      const s = await page.evaluate(() => ({ draws: window.gameEye.app.view.stats.draws, tris: window.gameEye.app.view.stats.tris }));
      ms.push({ median: q(0.5), slow: q(0.95), frames: f.length, ...s });
    }
    const avg = k => ms.reduce((n, m) => n + m[k], 0) / ms.length;
    rows.push({ case: name, median: +avg('median').toFixed(1), slow: +avg('slow').toFixed(1), runs: ms.map(m => `${m.median.toFixed(1)}/${m.slow.toFixed(1)}`).join(' '), draws: Math.round(avg('draws')), tris: Math.round(avg('tris')) });
    console.log(name.padEnd(20), rows.at(-1).median, 'ms median,', rows.at(-1).slow, 'slow  runs', rows.at(-1).runs);
  }
  writeFileSync(join(OUT, 'graphics.json'), JSON.stringify({ job: JOB, viewport: '390x844 @3x', note: 'Chromium on the dev PC (RTX 3080 Ti), processor slowed 4x, frames uncapped: compare rows, not absolute numbers', rows }, null, 1));
  check(!errors.length, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
