// The lag recorder in a real browser (owner 2026-11-26): make a hero, play ~15 s, open ☰ → Send a lag report, check
// the window shows numbers and a graph, send it, and check the record carries frames + stalls.
//   node prototypes/oathwild/tests/ui/lag-check.mjs [--phone] [--base http://localhost:8401]   (needs oathwild-dev)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const phone = process.argv.includes('--phone');
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../../shots/lag/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
let code = 0;
try {
  await page.goto(`${base}/prototypes/oathwild/`);
  await screen('title'); log('title'); await tap('[data-act="play"]'); await screen('chars'); log('chars');
  await tap('[data-act="new"]'); await screen('creator');
  await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 90000 });
  await page.fill('#scr-creator-name-in', 'Lag' + Math.floor(Math.random() * 900));
  await tap('[data-go="attributes"]'); await page.waitForTimeout(500); await tap('[data-act="next"]'); await screen('worlds'); log('worlds');
  await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tap('[data-make]');
  await screen('play'); log('play'); await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 }); log('in world');
  await page.waitForTimeout(15000);
  // a person getting their body must not freeze the game (reports #157/#164/#168: ~1.2-1.8 s every time a townsperson
  // got a body, from blurred face painting flushed at the end of the frame; 1.1-1.3 s here before the fix, ~0.15 s after)
  const body = await page.evaluate(async () => {
    const T = await import('/avatar-3d/tabard/js/tabard.js');
    for (const b of ['male', 'female']) (await T.createTabard({ body: b, items: [], look: { body: b } })).dispose?.();   // models + face data loaded once
    await new Promise(r => setTimeout(r, 400));
    const long = []; const po = new PerformanceObserver(l => { for (const e of l.getEntries()) long.push(Math.round(e.duration)); });
    try { po.observe({ type: 'long-animation-frame' }); } catch { return null; }
    // the test browser draws in software (~1 s a frame with a town in view): measure plain two-frame waits first and
    // judge a body by the EXTRA time it adds, not by an absolute frame time
    const two = async () => { const t0 = performance.now(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t0; };
    const plain = []; for (let i = 0; i < 3; i++) plain.push(await two());
    const base = Math.max(...plain);
    const after = [];
    for (const look of [{ body: 'male', skin: { color: '#a8785a' }, hair: { id: 'short', color: '#3a2a1a' }, face: { brows: 'thick', beard: 'full' } },
      { body: 'female', skin: { color: '#e7b48f' }, hair: { id: 'bun', color: '#e8e0d0' }, face: { brows: 'arched' } }]) {
      const t = await T.createTabard({ body: look.body, items: [], look, clip: 'idle' });
      after.push(Math.round(await two() - base));
      t.dispose?.();
    }
    await new Promise(r => setTimeout(r, 300)); po.disconnect();
    return { after, base: Math.round(base), worst: Math.max(0, ...long) };
  });
  log('body build: ' + JSON.stringify(body));
  // a READING, not a pass/fail: plain frames here swing 1-3.4 s in software drawing, so a body's extra time drowns in
  // that noise (2026-11-27: the fixed build read +2.4 s, then -2.2 s). The guard for the face-painting freeze is the
  // unit test avatar-3d/tabard/tests/face-cost.test.js (one blur per drawn picture), which does not depend on frame speed.
  if (body && body.base < 300 && Math.max(...body.after) > 600) throw new Error(`a new body adds ${Math.max(...body.after)} ms to a frame (plain frames ${body.base} ms)`);
  await page.evaluate(() => window.app.openWindow('menu', { where: 'play' }));
  await page.waitForSelector('.ow-menu [data-m="lag"]'); await tap('.ow-menu [data-m="lag"]');
  await page.waitForSelector('.ow-lag-graph'); await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}${phone ? 'phone' : 'desktop'}-window.png` });
  const r = await page.evaluate(() => { const x = window.app.lag.report(); return { bytes: JSON.stringify(x).length, frames: x.lag.frames.length, stalls: x.lag.stalls.length, summary: x.lag.summary, gpu: x.lag.gpu, sample: x.lag.stalls.slice(-3) }; });
  console.log(JSON.stringify(r, null, 1));
  const tiles = await page.locator('.ow-lag-tile b').allTextContents();
  console.log('tiles', tiles);
  // the test browser draws in software (often ~1 frame a second): ask for frames that cover the time played, not a count
  if (r.frames < 30 || r.summary.seconds < 10) throw new Error(`too little recorded: ${r.frames} frames over ${r.summary.seconds} s`);
  if (r.bytes > 190000) throw new Error('lag report too big for the report box: ' + r.bytes);
  if (tiles.length !== 4 || tiles.some(t => !t.trim())) throw new Error('tiles missing');
  await tap('.ow-lag [data-send]'); await page.waitForFunction(() => /sent|Saved/.test(document.querySelector('.ow-lag .ow-rep-msg')?.textContent || ''), null, { timeout: 20000 });
  console.log('send:', await page.locator('.ow-lag .ow-rep-msg').textContent());
  const bug = await page.evaluate(async () => (await import('/prototypes/oathwild/js/client/ui/win-report.js')).context(window.app).lag);
  if (!bug || bug.fps == null) throw new Error('bug reports do not carry the lag summary');
  if (errors.length) throw new Error('console errors: ' + errors.join(' | '));
  console.log('OK');
} catch (e) { console.error('FAIL', e.message, '| errors:', errors.join(' | ').slice(0, 1500), '| state:', JSON.stringify(await page.evaluate(() => window.gameEye?.state?.()).catch(() => null)).slice(0, 400)); code = 1; await page.screenshot({ path: `${OUT}fail.png` }).catch(() => {}); }
await browser.close(); process.exit(code);
