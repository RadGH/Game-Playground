// Lag over a real play path (reports #245 / #261, 2026-12-02/03: multi-second freezes when a NEW SHADER was built
// mid-play): into the world, into the arena, back out to Larkford, 60 s standing in town, then the market crowd.
// For each leg it counts frames over 100 ms, the worst frame and the shader programs built AFTER the place was shown
// (each one is a possible freeze; the loading screen's own time is not counted). Desktop + a phone-sized page.
//   node prototypes/oathwild/tests/ui/lag-places.mjs [--base http://localhost:8401] [--only desktop|phone] [--idle 60]
//   (page server 8401; starts its own world server on 8677 with a throw-away saves folder) → shots/lag/places-*.json
//   Before / after: --base http://localhost:8400 --game <the stable worktree's prototypes/oathwild> --label before
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null), IDLE = Number(arg('idle', 60)), PORT = 8677;
const GAME = arg('game', fileURLToPath(new URL('../../', import.meta.url))), LABEL = arg('label', '');
const OUT = fileURLToPath(new URL('../../shots/lag/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-lag-places'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

const browser = await chromium.launch();
let code = 0;
for (const phone of [false, true]) {
  const tag = (phone ? 'phone' : 'desktop') + (LABEL ? '-' + LABEL : '');
  if (only && only !== tag) continue;
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  const legs = [];
  try {
    const URL0 = `${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}${phone ? '' : '&quality=high'}`;
    await page.goto(URL0);
    /** the page from its title: a frame recorder on the window (the game's own lag meter is made again with each
     *  place), then into the world (a new hero + world, or the ones made before) */
    async function boot(ids = null) {
      await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
      await page.evaluate(() => {
        const R = window.__lag = { frames: [], marks: [], last: performance.now() };
        const loop = () => {
          const now = performance.now(), r = window.app?.view?.renderer;
          R.frames.push([now, now - R.last, r?.info?.programs?.length ?? 0, window.app?.place || 'world', !!document.querySelector('.ow-travelload') || window.gameEye?.state().screen !== 'play']);
          R.last = now; requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
        R.mark = name => R.marks.push([performance.now(), name, window.app?.view?.renderer?.info?.programs?.map(p => p.name + '|' + String(p.cacheKey).slice(-60)) || []]);
      });
      return page.evaluate(async ids => {
        const app = window.app;
        let c = ids?.c, w = ids?.w;
        if (!c) c = (await app.net.request({ t: 'charNew', name: 'Lag Walker', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'female' } }, 'chars')).made;
        if (!w) w = (await app.net.request({ t: 'worldNew', name: 'Lag places', public: false }, 'worlds')).made;
        app.net.world = w; app.net.char = c;
        const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
        app.go('play', { enter: e });
        return { c, w };
      }, ids);
    }
    const ids = await boot();
    const inPlay = place => page.waitForFunction(p => (window.app.place || 'world') === p && window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), place, { timeout: 300000 });
    /** measure from now for `sec` seconds as leg `name` */
    async function leg(name, sec, during = null) {
      await page.evaluate(n => { window.__lag.mark('start ' + n); window.__lagFrom = { meter: window.app.lag, n: window.app.lag?.stalls?.().length || 0 }; }, name);
      const from = await page.evaluate(() => performance.now());
      if (during) await during(); else await page.waitForTimeout(sec * 1000);
      const r = await page.evaluate(([from, n]) => {
        const R = window.__lag; R.mark('end ' + n);
        const f = R.frames.filter(x => x[0] > from && !x[4]);
        const p0 = R.marks.find(m => m[1] === 'start ' + n)[2], p1 = R.marks.find(m => m[1] === 'end ' + n)[2];
        const had = new Set(p0);
        const ms = f.map(x => x[1]);
        return { leg: n, seconds: Math.round((f.at(-1)?.[0] - from) / 100) / 10, frames: f.length, over100: ms.filter(x => x >= 100).length, over250: ms.filter(x => x >= 250).length,
          worst: Math.round(Math.max(0, ...ms)), median: Math.round(ms.slice().sort((a, b) => a - b)[Math.floor(ms.length / 2)] || 0), newPrograms: p1.length - p0.length, names: p1.filter(p => !had.has(p)).slice(0, 12) };
      }, [from, name]);
      // the game's own lag recorder (lagmeter.js): what the long frames of this leg were doing
      r.stalls = await page.evaluate(() => (window.app.lag?.stalls?.() || []).slice(window.__lagFrom.meter === window.app.lag ? window.__lagFrom.n : 0).filter(x => !x.gap && x.ms >= 100).slice(-12).map(x => ({ ms: x.ms, up: x.update, rd: x.render, out: x.outside, prog: x.programs, geo: x.geometries, tex: x.textures, heap: x.heapMB, notes: (x.notes || []).slice(0, 3), fn: (x.scripts || []).slice(0, 2).map(q => `${q.fn}@${q.src}:${q.ms}`) })));
      legs.push(r); log(`${tag} ${name}: ${JSON.stringify({ ...r, names: undefined, stalls: undefined })}`);
      for (const x of r.stalls.slice(-6)) console.log('   stall', JSON.stringify(x));
      if (r.names.length) console.log('   new:', r.names.join(' || '));
      return r;
    }
    await inPlay('world'); log(`${tag} in the world`);
    await page.waitForTimeout(3000);
    await leg('world-start', 20);
    // into the arena
    const gate = await page.evaluate(() => window.app.play.S.points.find(p => p.id === 'larkford-arena-gate').at);
    await page.evaluate(g => window.app.net.send({ t: 'devTp', x: g[0], z: g[1] }), gate);
    await page.waitForFunction(g => { const m = window.gameEye.state().me; return m && Math.hypot(m.x - g[0], m.z - g[1]) < 6; }, gate, { timeout: 30000 });
    await page.evaluate(() => window.app.act('goto', { id: 'larkford-arena-gate' }));
    await page.waitForFunction(() => window.app.place === 'arena', null, { timeout: 300000 });
    await inPlay('arena'); log(`${tag} in the arena`);
    await leg('arena', 15);
    // a fresh page that starts IN the arena (the owner's #245: he came back to the game in the arena, then walked to
    // Larkford: the town's shaders were all new to that page — 9.1 s frozen)
    await page.goto(URL0);
    await boot(ids);
    await inPlay('arena'); log(`${tag} page reloaded in the arena`);
    await page.waitForTimeout(3000);
    await leg('arena-fresh', 15);
    const road = await page.evaluate(() => window.app.play.S.points.find(p => p.id === 'arena-court-road').at);
    await page.evaluate(g => window.app.net.send({ t: 'devTp', x: g[0], z: g[1] }), road);
    await page.waitForFunction(g => { const m = window.gameEye.state().me; return m && Math.hypot(m.x - g[0], m.z - g[1]) < 6; }, road, { timeout: 30000 });
    await page.evaluate(() => window.app.act('goto', { id: 'arena-court-road' }));
    await page.waitForFunction(() => (window.app.place || 'world') === 'world', null, { timeout: 300000 });
    await inPlay('world'); log(`${tag} back in the world (first time on this page)`);
    await leg('arena-to-town+idle', IDLE);    // report #261: freezes while standing still
    await page.screenshot({ path: join(OUT, `places-${tag}-town.png`) });
    // the crowd: Larkford's market square (the same spot every run)
    const at = [-258.5, -3.5];
    log(`${tag} crowd spot ${JSON.stringify(at)}`);
    if (at) await page.evaluate(g => window.app.net.send({ t: 'devTp', x: g[0], z: g[1] }), at);
    await leg('crowd', 30);
    await page.screenshot({ path: join(OUT, `places-${tag}-crowd.png`) });
    const extra = await page.evaluate(() => ({ programs: window.app.view.renderer.info.programs.length, gpu: (() => { try { const gl = window.app.view.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(e.UNMASKED_RENDERER_WEBGL); } catch { return null; } })(), quality: window.app.settings?.quality, bodies: [...window.app.actors.actors.values()].filter(a => a.body?.isTabard).length, people: [...window.app.actors.actors.values()].filter(a => a.npc || a.info.k === 'player').length }));
    log(`${tag} ${JSON.stringify(extra)}`);
    writeFileSync(join(OUT, `places-${tag}.json`), JSON.stringify({ when: new Date().toISOString(), extra, legs, errors }, null, 1));
    if (errors.length) { console.log(`${tag} ERRORS: ${errors.slice(0, 8).join(' | ')}`); code = 1; }
  } catch (e) {
    console.log(`${tag} FAIL ${e.message}`); code = 1;
    await page.screenshot({ path: join(OUT, `places-${tag}-fail.png`) }).catch(() => {});
    writeFileSync(join(OUT, `places-${tag}.json`), JSON.stringify({ when: new Date().toISOString(), legs, errors, fail: e.message }, null, 1));
  }
  await ctx.close();
}
await browser.close();
server.kill();
process.exit(code);
