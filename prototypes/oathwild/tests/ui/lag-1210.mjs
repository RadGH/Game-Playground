// The owner's lag reports of 2026-12-10, replayed (#290 load, #292 High, #293 Cleave + spellbook): a fresh page on Low
// into the world, then Settings → Graphics → High picked in the real window, the market crowd on High (people fading
// between near and far), Cleave (the warrior's #1) cast through the server a few times, the spellbook opened and closed.
// For each leg: frames over 100 / 250 ms, the worst frame, shader programs built after the leg began (each a possible
// freeze), long animation frames (script vs. style/layout/paint time) and the game's own lag-meter rows.
//   node prototypes/oathwild/tests/ui/lag-1210.mjs [--base http://localhost:8401] [--label before|after] [--phone]
//   (page server 8401; starts its own world server on 8705 with a throw-away saves folder) → shots/lag/lag-1210-<label>.json
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), LABEL = arg('label', 'run'), PORT = 8705, phone = process.argv.includes('--phone');
const GAME = arg('game', fileURLToPath(new URL('../../', import.meta.url)));
const OUT = fileURLToPath(new URL('../../shots/lag/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-lag-1210'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

const browser = await chromium.launch();
const tag = (phone ? 'phone' : 'desktop') + '-' + LABEL;
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
// the recorder runs from the first script on the page: every frame, its length and the programs built so far
await page.addInitScript(() => {
  const R = window.__lag = { frames: [], loaf: [], last: 0 };
  const loop = now => {
    const r = window.app?.view?.renderer;
    if (R.last) R.frames.push([now, now - R.last, r?.info?.programs?.length ?? 0, !!document.querySelector('.ow-travelload, .ow-loading') || window.gameEye?.state?.().screen !== 'play']);
    R.last = now; requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) { let s = 0; for (const x of e.scripts || []) s += x.duration; R.loaf.push([e.startTime, e.duration, s]); } }).observe({ type: 'long-animation-frame', buffered: true }); } catch { /* older browser */ }
});
const legs = [];
let code = 0;
async function leg(name, during) {
  const from = await page.evaluate(() => { window.__lagN = window.app?.lag?.stalls?.().length || 0; return { t: performance.now(), p: window.app?.view?.renderer?.info?.programs?.map(p => p.cacheKey) || [] }; });
  await during();
  const r = await page.evaluate(([from, name]) => {
    const R = window.__lag, now = performance.now();
    const f = R.frames.filter(x => x[0] > from.t && !x[3]);
    const ms = f.map(x => x[1]);
    const had = new Set(from.p), progs = window.app?.view?.renderer?.info?.programs || [];
    const fresh = progs.filter(p => !had.has(p.cacheKey)).map(p => (p.name ? p.name + ' | ' : '') + String(p.cacheKey).slice(0, 40) + '…' + String(p.cacheKey).slice(-40));
    const loaf = R.loaf.filter(x => x[0] > from.t && x[1] >= 100);
    const stalls = (window.app?.lag?.stalls?.() || []).slice(window.__lagN).filter(x => !x.gap && x.ms >= 100).map(x => ({ ms: x.ms, rd: x.render, up: x.update, out: x.outside, prog: x.programs, tex: x.textures, geo: x.geometries, fn: (x.scripts || []).slice(0, 2).map(q => `${q.fn}@${q.src}:${q.ms}`) }));
    return { leg: name, seconds: Math.round((now - from.t) / 100) / 10, frames: f.length, over100: ms.filter(x => x >= 100).length, over250: ms.filter(x => x >= 250).length,
      worst: Math.round(Math.max(0, ...ms)), sumOver100: Math.round(ms.filter(x => x >= 100).reduce((a, b) => a + b, 0)),
      newPrograms: fresh.length, programs: fresh.slice(0, 14), loafWorst: Math.round(Math.max(0, ...loaf.map(x => x[1]))), loafNotScript: Math.round(loaf.reduce((a, x) => a + Math.max(0, x[1] - x[2]), 0)), stalls: stalls.slice().sort((a, b) => b.ms - a.ms).slice(0, 8) };
  }, [from, name]);
  legs.push(r);
  log(`${name}: frames ${r.frames}, >100 ms ${r.over100}, >250 ms ${r.over250}, worst ${r.worst} ms, sum of slow ${r.sumOver100} ms, new programs ${r.newPrograms}, long-frame non-script ${r.loafNotScript} ms`);
  for (const p of r.programs.slice(0, 8)) console.log('    new:', p);
  for (const s of r.stalls.slice(-5)) console.log('    stall', JSON.stringify(s));
  return r;
}
const wait = ms => page.waitForTimeout(ms);
try {
  const URL0 = `${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}&quality=low`;
  await page.goto(URL0);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => { const s = window.app.settings; s.quality = 'low'; s.qualityAuto = false; window.app.saveSettings?.(); });
  // #290: from the click on the world to 25 s in it
  await leg('load-low', async () => {
    await page.evaluate(async () => {
      const app = window.app;
      const c = (await app.net.request({ t: 'charNew', name: 'Lag Cleaver', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars')).made;
      const w = (await app.net.request({ t: 'worldNew', name: 'Lag 1210', public: false }, 'worlds')).made;
      app.net.world = w; app.net.char = c;
      const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
      app.go('play', { enter: e });
    });
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
    log('in the world');
    await wait(25000);
  });
  // #292: Settings → Graphics → High, picked in the real window, then 20 s standing
  await leg('to-high', async () => {
    await page.evaluate(() => window.app.openWindow('settings', { tab: 'graphics' }));
    await page.waitForSelector('[data-quality="high"]');
    await page.click('[data-quality="high"]');
    // what the first frames after the graphics notice still build (should be nothing)
    await page.waitForFunction(() => !document.querySelector('.ow-gfxwarm'), null, { timeout: 120000 });
    const k0 = await page.evaluate(() => window.app.lastWarmKeys || window.app.view.renderer.info.programs.map(p => p.cacheKey));
    await wait(1500);
    const after = await page.evaluate(k0 => { const had = new Set(k0); return window.app.view.renderer.info.programs.filter(p => !had.has(p.cacheKey)).map(p => (p.name || '') + ' | ' + String(p.cacheKey).slice(0, 70) + ' … ' + String(p.cacheKey).slice(-50)); }, k0);
    console.log(`    built after the notice: ${after.length}`);
    if (process.argv.includes('--keys')) console.log('    GRADEKEYS ' + JSON.stringify(await page.evaluate(k0 => { const had = new Set(k0); const cut = k => k.split('onBeforeCompile')[0].split('(shader')[0].slice(0, 400) + ' ## ' + k.length; return { fresh: window.app.view.renderer.info.programs.filter(p => !had.has(p.cacheKey)).map(p => cut(p.cacheKey)), old: window.app.view.renderer.info.programs.filter(p => had.has(p.cacheKey) && /^depth/.test(p.cacheKey)).map(p => cut(p.cacheKey)) }; }, k0)));
    await page.evaluate(() => window.app.closeAllWindows?.() || document.querySelectorAll('.ow-win [data-close]').forEach(b => b.click()));
    await page.waitForFunction(() => !document.querySelector('.ow-travelload, .ow-loading'), null, { timeout: 120000 }).catch(() => {});
    await wait(20000);
  });
  // #292: the market crowd on High (people fade between near and far as the camera turns)
  await leg('crowd-high', async () => {
    await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -258.5, z: -3.5 }));
    for (let i = 0; i < 6; i++) { await wait(3500); await page.evaluate(k => window.app.play.cam.setYaw(k * 1.1), i); }
    await wait(4000);
  });
  // #293: Cleave, the warrior's #1, cast at a dummy through the server (3 times)
  await page.evaluate(() => { window.app.net.send({ t: 'devSpells', nodes: ['warrior/cleave'] }); window.app.net.send({ t: 'devDummy', n: 3, r: 3, clear: true }); });
  await wait(1500);
  await leg('cleave', async () => {
    for (let i = 0; i < 3; i++) {
      if (phone) { const b = await page.$('.hud-slot[data-slot="0"]'); const box = await b.boundingBox(); await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); }
      else { await page.keyboard.down('Digit1'); await wait(150); await page.keyboard.up('Digit1'); }
      await wait(2600);
      await page.evaluate(() => window.app.net.send({ t: 'devSpells', nodes: ['warrior/cleave'] }));
    }
    await wait(1500);
  });
  // #293: the spellbook, opened (with its icons) and closed, twice
  await leg('spellbook', async () => {
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => window.app.openWindow('spellbook'));
      await wait(2500);
      if (i === 0) await page.screenshot({ path: join(OUT, `lag-1210-${tag}-spellbook.png`) });
      await page.evaluate(() => document.querySelectorAll('.ow-win [data-close]').forEach(b => b.click()));
      await wait(1200);
    }
  });
  const extra = await page.evaluate(() => ({ programs: window.app.view.renderer.info.programs.length, quality: window.app.view.quality, gpu: (() => { try { const gl = window.app.view.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(e.UNMASKED_RENDERER_WEBGL); } catch { return null; } })() }));
  log(JSON.stringify(extra));
  writeFileSync(join(OUT, `lag-1210-${tag}.json`), JSON.stringify({ when: new Date().toISOString(), extra, legs, errors }, null, 1));
  if (errors.length) { console.log('ERRORS: ' + errors.slice(0, 8).join(' | ')); code = 1; }
} catch (e) {
  console.log(`FAIL ${e.message}`); code = 1;
  await page.screenshot({ path: join(OUT, `lag-1210-${tag}-fail.png`) }).catch(() => {});
  writeFileSync(join(OUT, `lag-1210-${tag}.json`), JSON.stringify({ when: new Date().toISOString(), legs, errors, fail: e.message }, null, 1));
}
await browser.close();
server.kill();
process.exit(code);
