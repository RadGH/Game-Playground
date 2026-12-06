// Owner reports 2026-12-05 (evening) in a real page, desktop + phone, on this tree's world server (own port, throw-away
// saves):
//   #270 a rogue with two daggers swings about twice a second, the hands taking turns (each 'swing' names its hand and
//        the body plays that hand's clip: dualStabR / dualStabL), never the old 4 swings + 8 hits a second;
//   #271 Fan of Knives throws a ring of real knives (render/knife-fan.js) — counted in flight and photographed.
// Zero page errors. Screenshots shots/reports-1205b/.
//   node prototypes/oathwild/tests/ui/reports-1205b.mjs [--base http://localhost:8401] [--only desktop|phone]
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null), PORT = 8693;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'reports-1205b'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-reports-1205b'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const fails = [];
const check = (ok, what) => { log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };

const browser = await chromium.launch();
try {
  for (const phone of [false, true]) {
    const tag = phone ? 'phone' : 'desktop';
    if (only && only !== tag) continue;
    const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    const shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.png`), timeout: 120000 });
    await page.goto(`${base}/prototypes/oathwild/?quality=${phone ? 'low' : 'medium'}&server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
    await page.evaluate(async tag => {
      const app = window.app;
      const c = await app.net.request({ t: 'charNew', name: 'Knife ' + tag, cls: 'rogue', background: 'farmhand', attributes: { str: 12, dex: 15, con: 12, int: 10, wis: 10, cha: 10 }, look: { body: 'female' } }, 'chars');
      const w = await app.net.request({ t: 'worldNew', name: 'Knives ' + tag, public: false }, 'worlds');
      app.net.world = w.made; app.net.char = c.made;
      const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
      app.go('play', { enter: e });
    }, tag);
    await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
    await page.evaluate(() => { const n = window.app.net; n.send({ t: 'devTp', x: -330, z: -30 }); n.send({ t: 'devGear', base: 'dagger', slot: 'weapon' }); });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { const n = window.app.net; n.send({ t: 'devGear', base: 'dagger', slot: 'offhand' }); n.send({ t: 'devSpells', nodes: ['rogue/fan_of_knives'] }); });
    await page.waitForTimeout(6000);
    await page.evaluate(() => window.app.net.send({ t: 'devDummy', n: 3 }));
    await page.waitForTimeout(4000);

    // ---- #270: hold attack at the dummies for 6 s; record the server's swings and the clips the body plays
    const rec = await page.evaluate(async () => {
      const app = window.app, S = app.play.S, me = S.meId;
      const out = { swings: [], clips: [] };
      const offEv = app.on?.('events', () => {});   // (not every build has it)
      const hook = app.actors.swingHook;
      app.actors.swingHook = (a, o) => { const r = hook(a, o); if (a.id === me) out.clips.push({ clip: r?.clip || null, t: performance.now() / 1000 }); return r; };
      const pu = S.units.get(me);
      // face the nearest dummy
      const foes = [...S.units.values()].filter(u => u.hostile).sort((a, b) => Math.hypot(a.x - pu.x, a.z - pu.z) - Math.hypot(b.x - pu.x, b.z - pu.z));
      if (foes[0]) app.play.cam.setYaw(Math.atan2(foes[0].x - pu.x, foes[0].z - pu.z));
      const t0 = performance.now() / 1000;
      app.input.touch.held.add('attack');
      // the server's swing events (play.js stamps swingEvAt on each)
      let lastEv = S.units.get(me).swingEvAt || 0; out.events = 0;
      const until = performance.now() + 6000;
      while (performance.now() < until) { const e = S.units.get(me).swingEvAt || 0; if (e !== lastEv) { out.events++; lastEv = e; } await new Promise(r => requestAnimationFrame(r)); }
      app.input.touch.held.delete('attack');
      app.actors.swingHook = hook; offEv?.();
      out.seconds = performance.now() / 1000 - t0;
      out.gear = S.units.get(me).info.gear;
      return out;
    });
    const clips = rec.clips.map(c => c.clip);
    const rate = rec.events / rec.seconds;
    check(rec.events >= 6, `#270 ${tag}: the rogue swings (${rec.events} blows from the server in ${rec.seconds.toFixed(1)} s, ${clips.length} clips started)`);
    check(rate <= 2.6 && rate >= 1.2, `#270 ${tag}: about two blows a second, not four (${rate.toFixed(2)}/s)`);
    const both = (clips.includes('dualStabR') && clips.includes('dualStabL')) || (clips.includes('dualR') && clips.includes('dualL'));
    check(both, `#270 ${tag}: both hands' clips play (${[...new Set(clips)].join(', ')})`);
    let alt = 0; for (let i = 1; i < clips.length; i++) if (clips[i] !== clips[i - 1]) alt++;
    check(alt >= (clips.length - 1) * 0.8, `#270 ${tag}: the hands take turns (${alt} of ${clips.length - 1} changes)`);
    await shot('270-dual');

    // ---- #271: Fan of Knives — knives in the air, photographed mid-flight
    const kn = await page.evaluate(async () => {
      const app = window.app;
      app.input.touch.presses.add('slot1');
      let most = 0;
      const t0 = performance.now();
      while (performance.now() - t0 < 2500) { most = Math.max(most, app.fx.knives?.active || 0); if (most >= 8) break; await new Promise(r => requestAnimationFrame(r)); }
      return { most, draws: app.fx.knives?.knives.count };
    });
    await shot('271-knives');
    check(kn.most >= 8 && kn.most <= 12 + 1, `#271 ${tag}: a ring of knives in flight (${kn.most})`);
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => window.app.fx.knives?.active || 0);
    check(after === 0, `#271 ${tag}: the knives are gone after their flight (${after} left)`);
    // a second throw for a better picture once the cooldown is over
    await page.waitForTimeout(2500);
    await page.evaluate(async () => { window.app.input.touch.presses.add('slot1'); const t0 = performance.now(); while (performance.now() - t0 < 2500 && (window.app.fx.knives?.active || 0) < 8) await new Promise(r => requestAnimationFrame(r)); await new Promise(r => setTimeout(r, 90)); });
    await shot('271-knives-2');
    check(errors.length === 0, `${tag}: zero page errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
    await ctx.close();
  }
} catch (e) { fails.push('crash: ' + e.message); console.error(e); }
await browser.close();
server.kill();
log(fails.length ? `FAILED ${fails.length}: ${fails.join('; ')}` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
