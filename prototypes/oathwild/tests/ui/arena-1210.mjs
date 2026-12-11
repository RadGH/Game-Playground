// The owner's arena reports of 2026-12-10, replayed (#295 / #298 / #300 lag in the arena, #299 the hero turning left and
// right while walking straight after the trip to the arena): a fresh page on High walks into the world, then to the
// arena (the old separate arena place through its gate, or the arena in Larkford — whichever the build has), stands in
// the court, walks straight with W, and plays a Novice match to the end (the server's dev clear knocks each wave down
// after a few seconds, so every wave's monsters come out and are drawn).
// For each leg: frames over 100 / 250 ms, the worst and the median frame, shader programs built after the leg began
// (each a possible freeze) and the game's own lag-meter rows. For the walks: how much the drawn hero's facing wobbles
// while W is held (the frame-to-frame turn of the facing the hero is drawn with — straight is ~0°).
//   node prototypes/oathwild/tests/ui/arena-1210.mjs [--base http://localhost:8401] [--label before|after] [--phone]
//   (page server 8401; its own world server on 8707 with a throw-away saves folder) → shots/lag/arena-1210-<label>.json
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), LABEL = arg('label', 'run'), PORT = 8707, phone = process.argv.includes('--phone');
const GAME = arg('game', fileURLToPath(new URL('../../', import.meta.url)));
const OUT = fileURLToPath(new URL('../../shots/lag/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-arena-1210'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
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
await page.addInitScript(() => {
  const R = window.__lag = { frames: [], last: 0 };
  const loop = now => {
    const r = window.app?.view?.renderer, S = window.app?.play?.S, me = S?.units?.get(S.meId);
    if (R.last) R.frames.push([now, now - R.last, r?.info?.programs?.length ?? 0, !!document.querySelector('.ow-travelload, .ow-loading, .ow-gfxwarm') || window.gameEye?.state?.().screen !== 'play', S?.meFacing ?? null, me?.drawFacing ?? null]);
    R.last = now; requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
});
const legs = [];
let code = 0;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
async function leg(name, during) {
  const from = await page.evaluate(() => { window.__lagN = window.app?.lag?.stalls?.().length || 0; return { t: performance.now(), p: window.app?.view?.renderer?.info?.programs?.map(p => p.cacheKey) || [] }; });
  await during();
  const r = await page.evaluate(([from, name]) => {
    const R = window.__lag, now = performance.now();
    const f = R.frames.filter(x => x[0] > from.t && !x[3]);
    const ms = f.map(x => x[1]);
    const had = new Set(from.p), progs = window.app?.view?.renderer?.info?.programs || [];
    const fresh = progs.filter(p => !had.has(p.cacheKey)).map(p => (p.name ? p.name + ' | ' : '') + String(p.cacheKey).slice(0, 30) + '…' + String(p.cacheKey).slice(-40));
    const stalls = (window.app?.lag?.stalls?.() || []).slice(window.__lagN).filter(x => !x.gap && x.ms >= 100).map(x => ({ ms: x.ms, rd: x.render, up: x.update, out: x.outside, prog: x.programs, tex: x.textures, geo: x.geometries, fn: (x.scripts || []).slice(0, 2).map(q => `${q.fn}@${q.src}:${q.ms}`), np: (x.newPrograms || []).slice(0, 3).map(s => String(s).slice(-50)) }));
    const sorted = ms.slice().sort((a, b) => a - b);
    return { leg: name, seconds: Math.round((now - from.t) / 100) / 10, frames: f.length, over100: ms.filter(x => x >= 100).length, over250: ms.filter(x => x >= 250).length,
      worst: Math.round(Math.max(0, ...ms)), median: Math.round(sorted[Math.floor(sorted.length / 2)] || 0), p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] || 0),
      newPrograms: fresh.length, programs: fresh.slice(0, 12), stalls: stalls.slice().sort((a, b) => b.ms - a.ms).slice(0, 8), facings: f.map(x => [x[4], x[5]]) };
  }, [from, name]);
  // the facing wobble: the turn between frames of the facing the hero is drawn toward (raw) and drawn with
  const turn = i => { const out = []; for (let k = 1; k < r.facings.length; k++) { const a = r.facings[k - 1][i], b = r.facings[k][i]; if (a != null && b != null) out.push(Math.abs(wrap(b - a)) * 180 / Math.PI); } return out; };
  const stat = xs => { const s = xs.slice().sort((a, b) => a - b); return { mean: +(xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)).toFixed(2), p95: +(s[Math.floor(s.length * 0.95)] || 0).toFixed(2), over5: xs.filter(x => x > 5).length, frames: xs.length }; };
  if (/walk/.test(name)) { r.rawTurn = stat(turn(0)); r.drawnTurn = stat(turn(1)); }
  delete r.facings;
  legs.push(r);
  log(`${tag} ${name}: ${JSON.stringify({ ...r, programs: undefined, stalls: undefined })}`);
  for (const x of r.stalls.slice(0, 5)) console.log('   stall', JSON.stringify(x));
  return r;
}
const inPlay = () => page.waitForFunction(() => window.gameEye?.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload, .ow-loading'), null, { timeout: 300000 });
/** walk straight ahead with W for `ms` (the camera behind the hero, nothing touched) */
async function walkStraight(ms) {
  await page.mouse.click(683, 430).catch(() => {});
  await page.keyboard.down('KeyW'); await page.waitForTimeout(ms); await page.keyboard.up('KeyW'); await page.waitForTimeout(300);
}
try {
  await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}${phone ? '' : '&quality=high'}`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = (await app.net.request({ t: 'charNew', name: 'Arena Walker', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars')).made;
    const w = (await app.net.request({ t: 'worldNew', name: 'Arena lag', public: false }, 'worlds')).made;
    app.net.world = w; app.net.char = c;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
    app.go('play', { enter: e });
  });
  await inPlay(); log(`${tag} in the world`);
  await page.waitForTimeout(3000);
  // a straight walk in the open world first (the yardstick for the wobble)
  await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -262, z: 70 }));
  await page.waitForTimeout(2500);
  await leg('walk-vale', () => walkStraight(4000));
  // to the arena: the old build travels through the gate by Larkford; the new one has the arena in town
  const hasGate = await page.evaluate(() => !!window.app.play.S.points.find(p => p.id === 'larkford-arena-gate' && p.toRegion === 'arena'));
  await leg('to-arena', async () => {
    if (hasGate) {
      const gate = await page.evaluate(() => window.app.play.S.points.find(p => p.id === 'larkford-arena-gate').at);
      await page.evaluate(g => window.app.net.send({ t: 'devTp', x: g[0], z: g[1] }), gate);
      await page.waitForFunction(g => { const m = window.gameEye.state().me; return m && Math.hypot(m.x - g[0], m.z - g[1]) < 6; }, gate, { timeout: 30000 });
      await page.evaluate(() => window.app.act('goto', { id: 'larkford-arena-gate' }));
      await page.waitForFunction(() => window.app.place === 'arena', null, { timeout: 300000 });
      await inPlay();
    } else {
      const b = await page.evaluate(() => window.app.W.arena.board);
      await page.evaluate(g => window.app.net.send({ t: 'devTp', x: g[0] + 2, z: g[1] + 2 }), b);
    }
    await page.waitForTimeout(15000);
  });
  log(`${tag} at the arena (${hasGate ? 'its own place' : 'in Larkford'})`);
  await page.screenshot({ path: join(OUT, `arena-1210-${tag}-court.png`) });
  await leg('walk-court', () => walkStraight(3000));
  // the match: Novice, every wave knocked down by the dev clear a few seconds after it comes out
  await page.evaluate(() => window.app.act('arena-start', { bracket: 'b1' }));
  await page.waitForFunction(() => ['gather', 'wave'].includes(window.app.arena?.state), null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  { const me = await page.evaluate(() => window.gameEye.state().me); await page.evaluate(m => window.app.net.send({ t: 'devTp', x: m.x, z: m.z }), me); }   // (safe for the match: the hero is not the thing measured)
  // (toward the middle of the sand: a hero who walks out through the Heroes' Gate leaves the match)
  await page.evaluate(() => { const me = window.app.play.meState(), c = window.app.W.arena?.centre || [0, 0]; window.app.play.cam.setYaw(Math.atan2(c[0] - me.x, c[1] - me.z)); });
  await leg('walk-sand', () => walkStraight(2000));
  await leg('match', async () => {
    const until = Date.now() + 150000;
    while (Date.now() < until) {
      const st = await page.evaluate(() => window.app.arena?.state || 'idle');
      if (st === 'won' || st === 'lost' || st === 'idle') break;
      if (st === 'wave') { await page.waitForTimeout(5000); await page.evaluate(() => window.app.net.send({ t: 'devArena' })); }
      await page.waitForTimeout(1000);
    }
    await page.waitForTimeout(4000);
  });
  await page.screenshot({ path: join(OUT, `arena-1210-${tag}-after.png`) });
  const extra = await page.evaluate(() => ({ programs: window.app.view.renderer.info.programs.length, quality: window.app.settings?.quality, state: window.app.arena?.state, place: window.app.place || 'world', gpu: (() => { try { const gl = window.app.view.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(e.UNMASKED_RENDERER_WEBGL); } catch { return null; } })() }));
  log(`${tag} ${JSON.stringify(extra)}`);
  writeFileSync(join(OUT, `arena-1210-${tag}.json`), JSON.stringify({ when: new Date().toISOString(), extra, legs, errors }, null, 1));
  if (errors.length) { console.log(`${tag} ERRORS: ${errors.slice(0, 8).join(' | ')}`); code = 1; }
} catch (e) {
  console.log(`${tag} FAIL ${e.message}`); code = 1;
  await page.screenshot({ path: join(OUT, `arena-1210-${tag}-fail.png`) }).catch(() => {});
  writeFileSync(join(OUT, `arena-1210-${tag}.json`), JSON.stringify({ when: new Date().toISOString(), legs, errors, fail: e.message }, null, 1));
}
await ctx.close();
await browser.close();
server.kill();
process.exit(code);
