// K11 (2026-12-05): Oathwild's grass before / after the Biome Kit ground cover, at the game camera — a meadow, a
// forest edge (looking at the wood across the grass) and a wide view from a rise (camera pulled back, looking toward
// the horizon), desktop + phone, and the frame time standing at each spot. Old = ?oldgrass=1 (the tuft circle).
//   node prototypes/oathwild/tests/ui/grass-look.mjs [--base http://localhost:8401] [--only desktop|phone] [--secs 5]
//        [--tiers]   also: the frame time at the meadow on a desktop page at Low / Medium / High, old vs new
//   (starts its own world server on 8679 with a throw-away saves folder)
//   → prototypes/oathwild/shots/groundcover/<old|new>-<device>-<spot>.png + frames.json
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { createTerrain } from '../../js/world/terrain.js';
import { chapterLocks } from '../../js/world/chapters.js';
import { scatter } from '../../js/world/scatter.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null), SECS = Number(arg('secs', 5)), PORT = 8679, TIERS = process.argv.includes('--tiers');
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'groundcover'); mkdirSync(OUT, { recursive: true });
const J = p => JSON.parse(readFileSync(join(GAME, p), 'utf8'));

// the spots (open land a fresh hero may walk, away from roads)
const T = createTerrain(J('data/map.json'));
const LOCKS = chapterLocks(J('data/chapters.json'), J('data/map.json')), OPEN = LOCKS.openSet({});
const ok = (x, z) => { if (LOCKS.lockedAt(OPEN, x, z)) return false; const w = T.waterAt(x, z); if (w && w.depth > 0.1) return false; const rd = T.roadAt(x, z, 14); return !(rd && rd.d < rd.half + 6); };
const share = (x, z, r, g) => { let n = 0, k = 0; for (let a = 0; a < 16; a++) for (const d of [r * 0.4, r]) { k++; if (T.biomeAt(x + Math.cos(a / 16 * 6.283) * d, z + Math.sin(a / 16 * 6.283) * d) === g) n++; } return n / k; };
const MB = J('data/map.json').bounds, B = Array.isArray(MB) ? { minX: MB[0], minZ: MB[1], maxX: MB[2], maxZ: MB[3] } : MB;
const spots = [];
{
  let best = null, edge = null, rise = null;
  for (let x = B.minX + 60; x < B.maxX - 60; x += 24) for (let z = B.minZ + 60; z < B.maxZ - 60; z += 24) {
    if (!ok(x, z)) continue;
    const g = T.biomeAt(x, z);
    if (g === 'meadow' || g === 'wildgrass') {
      const s = share(x, z, 45, 'meadow') + share(x, z, 45, 'wildgrass');
      if (s > 0.9) (best ||= []).push({ s, x, z });
      // forest edge: open grass here, a wood 25-40 m one way
      for (let a = 0; a < 8; a++) {
        const fx = x + Math.cos(a / 8 * 6.283) * 32, fz = z + Math.sin(a / 8 * 6.283) * 32;
        if (T.biomeAt(fx, fz) === 'forest' && share(x, z, 12, g) > 0.8) { const sc = share(fx, fz, 15, 'forest'); if (!edge || sc > edge.s) edge = { s: sc, x, z, yaw: Math.atan2(fx - x, fz - z) }; }
      }
      const h = T.heightAt(x, z), lower = (T.heightAt(x + 60, z) + T.heightAt(x - 60, z) + T.heightAt(x, z + 60) + T.heightAt(x, z - 60)) / 4;
      if (s > 0.8 && (!rise || h - lower > rise.d)) rise = { d: h - lower, x, z };
    }
  }
  // the meadow view looks across the longest run of open grass (grass ground, few trees in a 60° cone out to 120 m)
  const TREES = scatter(T, J('data/placements.json')).trees;
  const across = (p) => {
    let bestA = 0, bestN = -1e9;
    for (let a = 0; a < 24; a++) {
      const ang = a / 24 * 6.283, fx = Math.sin(ang), fz = Math.cos(ang); let n = 0;
      for (let d = 10; d <= 150; d += 10) { const g = T.biomeAt(p.x + fx * d, p.z + fz * d); if (g === 'meadow' || g === 'wildgrass') n++; }
      for (const t of TREES) { const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz); if (d > 6 && d < 120 && (dx * fx + dz * fz) / d > 0.87) n -= 0.6; }
      if (n > bestN) { bestN = n; bestA = ang; }
    }
    return bestA;
  };
  if (best) {
    // of the grassiest spots, the one with the fewest trees round it
    const open = p => -TREES.filter(t => Math.hypot(t.x - p.x, t.z - p.z) < 60).length;
    const pick = best.sort((a, b) => open(b) - open(a))[0];
    spots.push({ g: 'meadow', at: [pick.x, pick.z], yaw: across(pick) });
  }
  if (edge) spots.push({ g: 'forest-edge', at: [edge.x, edge.z], yaw: edge.yaw });
  if (rise) spots.push({ g: 'wide', at: [rise.x, rise.z], yaw: across(rise), wide: true });
}
// --spot name:x,z,yaw (repeatable) replaces a found spot (e.g. the open grass west of the Shepherd's Fold); --spots-only
// name,name keeps only those spots
for (let i = 0; i < process.argv.length; i++) if (process.argv[i] === '--spot') {
  const [g, rest] = process.argv[i + 1].split(':'), [x, z, yaw] = rest.split(',').map(Number), at = spots.findIndex(s => s.g === g);
  const sp = { g, at: [x, z], yaw, wide: g === 'wide' }; if (at >= 0) spots[at] = sp; else spots.push(sp);
}
if (arg('spots-only', null)) { const keep = arg('spots-only').split(','); for (let i = spots.length - 1; i >= 0; i--) if (!keep.includes(spots[i].g)) spots.splice(i, 1); }
console.log('spots', JSON.stringify(spots.map(s => ({ g: s.g, at: s.at.map(Math.round), yaw: +s.yaw.toFixed(2) }))));
if (process.argv.includes('--spots')) process.exit(0);

const SAVES = join(tmpdir(), 'oathwild-grass-look'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

let browser = null, code = 0;
// one small idle browser held for the whole job: the machine-wide lock (tools/browser-guard.cjs) is held while any of
// this process's browsers is open, so another job does not slip in between our runs (each run still gets a fresh browser)
const holder = await chromium.launch();
const report = { when: new Date().toISOString(), spots: spots.map(s => ({ g: s.g, at: s.at.map(Math.round) })), runs: {} };
const runs = [];
for (const phone of [false, true]) for (const variant of ['old', 'new']) if (!only || only === (phone ? 'phone' : 'desktop')) runs.push({ phone, variant, quality: phone ? null : 'high', spots });
if (TIERS) for (const quality of ['low', 'medium', 'high']) for (const variant of ['old', 'new']) runs.push({ phone: false, variant, quality, spots: spots.slice(0, 1), tier: true });
for (const R of runs) {
  const dev = R.phone ? 'phone' : 'desktop', tag = R.tier ? `tier-${R.quality}-${R.variant}` : `${R.variant}-${dev}`;
  if (browser) await browser.close().catch(() => {});
  browser = await chromium.launch();
  const ctx = await browser.newContext(R.phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('crash', () => errors.push('page crashed'));
  const run = { spots: [], quality: R.quality || 'auto' };
  const guard = setTimeout(() => { console.log(tag, 'FAIL took over 12 minutes'); process.exit(1); }, 12 * 60e3);
  try {
    await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}${R.quality ? '&quality=' + R.quality : ''}${R.variant === 'old' ? '&oldgrass=1' : ''}&wind=breeze`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
    await page.evaluate(() => { const K = window.__gk = { frames: [], last: performance.now() }; const loop = () => { const now = performance.now(); K.frames.push([now, now - K.last]); K.last = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
    await page.evaluate(async () => {
      const app = window.app;
      const c = (await app.net.request({ t: 'charNew', name: 'Grass Looker', cls: 'ranger', background: 'woodsfolk', attributes: { str: 12, dex: 15, con: 14, int: 10, wis: 12, cha: 8 }, look: { body: 'female' } }, 'chars')).made;
      const w = (await app.net.request({ t: 'worldNew', name: 'Grass', public: false }, 'worlds')).made;
      app.net.world = w; app.net.char = c;
      const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
      app.go('play', { enter: e });
    });
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
    await page.evaluate(() => window.app.worldView?.ready?.());
    await page.evaluate(() => document.querySelectorAll('.ow-chap').forEach(e => e.remove()));
    await page.waitForTimeout(1500);
    for (const s of R.spots) {
      await page.evaluate(g => window.app.net.send({ t: 'devTp', x: g[0], z: g[1] }), s.at);
      await page.waitForFunction(g => { const m = window.gameEye.state().me; return m && Math.hypot(m.x - g[0], m.z - g[1]) < 4; }, s.at, { timeout: 30000 });
      await page.evaluate(([y, wide]) => { const c = window.app.play.cam; c.setYaw(y); c.setPitch(wide ? 0.1 : 0.2); if (wide) c.zoom(20); }, [s.yaw, !!s.wide]);
      await page.waitForTimeout(3000);
      const from = await page.evaluate(() => performance.now());
      await page.waitForTimeout(SECS * 1000);
      const f = await page.evaluate(from => {
        const fr = window.__gk.frames.filter(x => x[0] > from), ms = fr.map(x => x[1]).sort((a, b) => a - b), r = window.app.view.renderer.info.render;
        return { frames: fr.length, median: +ms[Math.floor(ms.length / 2)].toFixed(1), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(1), calls: r.calls, triangles: r.triangles, grass: window.app.worldView?.grass?.stats || null };
      }, from);
      // the time to DRAW one frame (the world pass only, 30 draws each waited for with a pixel read): requestAnimationFrame
      // sits at the screen's 60 Hz on a fast card, so only this shows what the grass costs
      f.draw = await page.evaluate(() => {
        const v = window.app.view, r = v.renderer, gl = r.getContext(), px = new Uint8Array(4), ms = [];
        const one = () => { r.render(v.scene, v.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
        for (let i = 0; i < 6; i++) one();
        for (let i = 0; i < 30; i++) { const t = performance.now(); one(); ms.push(performance.now() - t); }
        ms.sort((x, y) => x - y);
        r.info.reset(); r.render(v.scene, v.camera);
        return { median: +ms[15].toFixed(2), p90: +ms[27].toFixed(2), calls: r.info.render.calls, triangles: r.info.render.triangles };
      });
      if (!R.tier) await page.screenshot({ path: join(OUT, `${R.variant}-${dev}-${s.g}.png`) });
      run.spots.push({ g: s.g, ...f });
      console.log(tag, s.g, JSON.stringify({ ...f, grass: f.grass ? { slots: f.grass.slots, draws: f.grass.draws } : null }));
    }
    run.errors = errors;
    if (errors.length) { console.log(tag, 'ERRORS', errors.slice(0, 6).join(' | ')); code = 1; }
  } catch (e) { console.log(tag, 'FAIL', e.message); code = 1; await page.screenshot({ path: join(OUT, `${tag}-fail.png`) }).catch(() => {}); run.fail = e.message; run.errors = errors; }
  clearTimeout(guard);
  report.runs[tag] = run;
  await ctx.close();
}
writeFileSync(join(OUT, arg('spots-only', null) ? `frames-${arg('spots-only').replace(/,/g, '-')}.json` : 'frames.json'), JSON.stringify(report, null, 1));
await browser?.close();
await holder.close();
server.kill();
process.exit(code);
