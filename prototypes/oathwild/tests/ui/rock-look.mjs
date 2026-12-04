// K8 (2026-12-04): Oathwild's scattered rocks before / after the Biome Kit swap, at the game camera — the same spots
// every run (the densest rock patch on each kind of ground), desktop + a phone-sized page, and the frame time standing
// at each spot (phone-sized), plus how many shader programs were built AFTER the world showed (each a possible stall).
//   node prototypes/oathwild/tests/ui/rock-look.mjs [--base http://localhost:8401] [--only desktop|phone] [--secs 6]
//   (starts its own world server on 8678 with a throw-away saves folder)
//   → biomekit/shots/rocks/oathwild-<old|kit>-<device>-<spot>.png + biomekit/shots/rocks/oathwild-frames.json
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { createTerrain } from '../../js/world/terrain.js';
import { scatter } from '../../js/world/scatter.js';
import { chapterLocks } from '../../js/world/chapters.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null), SECS = Number(arg('secs', 6)), PORT = 8678;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = fileURLToPath(new URL('../../../../biomekit/shots/rocks/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const J = p => JSON.parse(readFileSync(join(GAME, p), 'utf8'));

// the spots: per kind of ground, the rock with the most rocks within 22 m (away from roads), seen from 9 m off
const T = createTerrain(J('data/map.json')), S = scatter(T, J('data/placements.json'));
const ROCKY = /^(rock|boulder|cliff)/;
// only land a fresh world may walk (a closed chapter's land sends a teleported hero back to the spawn)
const LOCKS = chapterLocks(J('data/chapters.json'), J('data/map.json')), OPEN = LOCKS.openSet({});
const open = (x, z) => !LOCKS.lockedAt(OPEN, x, z);
const rocks = S.decor.filter(d => ROCKY.test(d.art));
const spots = [];
for (const g of ['forest', 'wildgrass', 'meadow', 'rock', 'marsh', 'shore']) {
  let best = null;
  for (const d of rocks) {
    if (T.biomeAt(d.x, d.z) !== g || !open(d.x, d.z)) continue;
    const rd = T.roadAt(d.x, d.z, 12); if (rd && rd.d < rd.half + 4) continue;
    const n = rocks.reduce((s, o) => s + (Math.hypot(o.x - d.x, o.z - d.z) < 22 ? (o.solid ? 2 : 1) : 0), 0);
    if (!best || n > best.n) best = { g, n, x: d.x, z: d.z };
  }
  if (best) {
    // stand 11 m off it, on the side with the highest ground (the camera looks down onto the patch, not into a slope)
    let st = null; for (let a = 0; a < 12; a++) { const x = best.x + Math.cos(a / 12 * 6.283) * 11, z = best.z + Math.sin(a / 12 * 6.283) * 11; const w = T.waterAt(x, z); if ((w && w.depth > 0.2) || !open(x, z)) continue; const h = T.heightAt(x, z); if (!st || h > st.h) st = { x, z, h }; }
    if (st) spots.push({ ...best, at: [st.x, st.z], yaw: Math.atan2(best.x - st.x, best.z - st.z) });
  }
}
console.log('spots', JSON.stringify(spots.map(s => ({ g: s.g, n: s.n, at: s.at.map(Math.round) }))));

const SAVES = join(tmpdir(), 'oathwild-rock-look'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

let browser = null;
const report = { when: new Date().toISOString(), spots: spots.map(s => ({ g: s.g, at: s.at })), runs: {} };
let code = 0, ids = null;
const VARIANTS = arg('variants', 'old,kit').split(','), VERBOSE = process.argv.includes('--verbose');
for (const phone of [false, true]) for (const variant of VARIANTS) {
  const dev = phone ? 'phone' : 'desktop', tag = `${variant}-${dev}`;
  if (only && only !== dev) continue;
  // a fresh browser per run: a second heavy world in the same browser stalled its GPU process (2026-12-04)
  if (browser) await browser.close().catch(() => {});
  browser = await chromium.launch();
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('crash', () => { console.log(tag, 'PAGE CRASHED'); errors.push('page crashed'); });
  if (VERBOSE) page.on('console', m => { if (m.type() !== 'log' || /rock|biome/i.test(m.text())) console.log(tag, m.type(), m.text().slice(0, 300)); });
  const run = { spots: [] };
  const guard = setTimeout(() => { console.log(tag, 'FAIL took over 12 minutes'); process.exit(1); }, 12 * 60e3);
  try {
    await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}${phone ? '' : '&quality=high'}${variant === 'old' ? '&oldrocks=1' : ''}`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
    await page.evaluate(() => { const R = window.__rk = { frames: [], last: performance.now() }; const loop = () => { const now = performance.now(); R.frames.push([now, now - R.last, window.app?.view?.renderer?.info?.programs?.length ?? 0]); R.last = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
    ids = await page.evaluate(async ids => {
      const app = window.app; let c = ids?.c, w = ids?.w;
      if (!c) c = (await app.net.request({ t: 'charNew', name: 'Rock Looker', cls: 'ranger', background: 'woodsfolk', attributes: { str: 12, dex: 15, con: 14, int: 10, wis: 12, cha: 8 }, look: { body: 'female' } }, 'chars')).made;
      if (!w) w = (await app.net.request({ t: 'worldNew', name: 'Rocks', public: false }, 'worlds')).made;
      app.net.world = w; app.net.char = c;
      const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
      app.go('play', { enter: e });
      return { c, w };
    }, null);   // a new hero + world each run (re-joining one a closed page still held stalled the join)
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
    await page.evaluate(() => window.app.worldView?.ready?.());
    await page.waitForTimeout(2000);
    const p0 = await page.evaluate(() => window.app.view.renderer.info.programs.length);
    for (const s of spots) {
      await page.evaluate(g => window.app.net.send({ t: 'devTp', x: g[0], z: g[1] }), s.at);
      await page.waitForFunction(g => { const m = window.gameEye.state().me; return m && Math.hypot(m.x - g[0], m.z - g[1]) < 4; }, s.at, { timeout: 30000 });
      await page.evaluate(y => window.app.play.cam.setYaw(y), s.yaw);
      await page.waitForTimeout(2500);
      const from = await page.evaluate(() => performance.now());
      await page.waitForTimeout(SECS * 1000);
      const f = await page.evaluate(from => {
        const fr = window.__rk.frames.filter(x => x[0] > from), ms = fr.map(x => x[1]).sort((a, b) => a - b), r = window.app.view.renderer.info.render;
        return { frames: fr.length, median: +ms[Math.floor(ms.length / 2)].toFixed(1), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(1), worst: Math.round(ms.at(-1)), calls: r.calls, triangles: r.triangles };
      }, from);
      await page.screenshot({ path: join(OUT, `oathwild-${tag}-${s.g}.png`) });
      run.spots.push({ g: s.g, ...f });
      console.log(tag, s.g, JSON.stringify(f));
    }
    run.newPrograms = (await page.evaluate(() => window.app.view.renderer.info.programs.length)) - p0;
    run.rocks = await page.evaluate(() => window.app.worldView?.rockStats || null);
    run.errors = errors;
    if (errors.length) { console.log(tag, 'ERRORS', errors.slice(0, 6).join(' | ')); code = 1; }
  } catch (e) { console.log(tag, 'FAIL', e.message); code = 1; await page.screenshot({ path: join(OUT, `oathwild-${tag}-fail.png`) }).catch(() => {}); run.fail = e.message; run.errors = errors; }
  const ms = run.spots.map(x => x.median); run.median = ms.length ? +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(1) : null;
  clearTimeout(guard);
  report.runs[tag] = run;
  console.log(tag, 'mean of medians', run.median, 'new programs after showing', run.newPrograms, JSON.stringify(run.rocks));
  await ctx.close();
}
writeFileSync(join(OUT, 'oathwild-frames.json'), JSON.stringify(report, null, 1));
await browser?.close();
server.kill();
process.exit(code);
