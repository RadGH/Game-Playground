// Report #299 (2026-12-10): "since travelling to the separate arena world my character randomly turns left and right when
// walking straight, flickering. It keeps happening even after starting an arena fight." A fresh page walks straight with
// W for a few seconds in the Vale, then travels to another region and back (the same place change the arena trip was),
// and walks again — on a slowed page (the owner's ~30 fps). For each walk: how far the drawn hero's facing turns between
// frames (straight ≈ 0°; the bug = jumps of tens of degrees), and the prediction's corrections.
//   node prototypes/oathwild/tests/ui/facing-1210.mjs [--base http://localhost:8401] [--cpu 4]   → shots/lag/facing-1210.json
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), CPU = Number(arg('cpu', 4)), PORT = 8709;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'lag'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-facing-1210'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start')), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1366, height: 860 } })).newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
const cdp = await page.context().newCDPSession(page);
await page.addInitScript(() => {
  const R = window.__face = { f: [] };
  const loop = now => { const S = window.app?.play?.S, me = S?.units?.get(S.meId); if (me && R.on) R.f.push([now, S.meFacing, me.drawFacing, me.x, me.z]); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
});
await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}&quality=high`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = (await app.net.request({ t: 'charNew', name: 'Straight Walker', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars')).made;
  const w = (await app.net.request({ t: 'worldNew', name: 'Facing', public: false }, 'worlds')).made;
  app.net.world = w; app.net.char = c;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
  app.go('play', { enter: e });
});
const inPlay = () => page.waitForFunction(() => window.gameEye?.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload, .ow-loading'), null, { timeout: 300000 });
await inPlay();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const out = {};
async function walk(name, at, yaw) {
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), at);
  await page.waitForTimeout(3000);
  await page.evaluate(y => window.app.play.cam.setYaw(y), yaw);
  await page.mouse.click(683, 430);
  await page.evaluate(() => { window.__face.f = []; window.__face.on = true; const P = window.app.play.pred; if (!P.__wrapped) { const r = P.reconcile; P.__wrapped = true; P.reconcile = (ack, x, z, o) => { const q = P.state.q, h = P.state.hist.length, e = r(ack, x, z, o); if (window.__face.on) window.__face.c.push([Math.round(performance.now()), ack, q, h, +(+e).toFixed(3)]); return e; }; } window.__face.c = []; });
  await page.keyboard.down('KeyW'); await page.waitForTimeout(4000); await page.keyboard.up('KeyW');
  const f = await page.evaluate(() => { window.__face.on = false; return window.__face.f; });
  const corr = await page.evaluate(() => window.__face.c);
  const turns = (i) => { const o = []; for (let k = 3; k < f.length; k++) if (f[k][i] != null && f[k - 1][i] != null) o.push(Math.abs(wrap(f[k][i] - f[k - 1][i])) * 180 / Math.PI); return o; };
  const st = xs => ({ frames: xs.length, mean: +(xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)).toFixed(2), over5: xs.filter(x => x > 5).length, over20: xs.filter(x => x > 20).length, max: +Math.max(0, ...xs).toFixed(1) });
  out[name] = { raw: st(turns(1)), drawn: st(turns(2)), corr: { n: corr.length, big: corr.filter(c => c[4] > 0.03).length, max: Math.max(0, ...corr.map(c => c[4])), lag: corr.map(c => c[2] - c[1]).slice(0, 60) } };
  // the frames around each big turn: time, raw / drawn facing, position step
  out[name].jumps = []; for (let k = 3; k < f.length; k++) { const d = Math.abs(wrap(f[k][1] - f[k - 1][1])) * 180 / Math.PI; if (d > 20) out[name].jumps.push(f.slice(Math.max(0, k - 2), k + 2).map(x => [Math.round(x[0]), +(x[1] * 57.3).toFixed(0), +(x[2] * 57.3).toFixed(0), +x[3].toFixed(2), +x[4].toFixed(2)])); }
  console.log(name, JSON.stringify(out[name]));
}
await walk('vale-1', [-262, 70], 0);
for (const [region, back] of [['ashfield', 'vale']]) {
  await page.evaluate(r => window.app.net.send({ t: 'devRegion', region: r }), region);
  await page.waitForFunction(r => window.app.place === r, region, { timeout: 300000 }); await inPlay();
  await page.waitForTimeout(2000);
  const me = await page.evaluate(() => window.gameEye.state().me);
  await walk(`${region}`, [me.x, me.z], 1.2);
  await page.evaluate(r => window.app.net.send({ t: 'devRegion', region: r }), back);
  await page.waitForFunction(() => (window.app.place || 'world') === 'world', null, { timeout: 300000 }); await inPlay();
  await page.waitForTimeout(2000);
  await walk(`vale-after-${region}`, [-262, 70], 0);
}
await walk('vale-court', [-266, 96], 3.14);
writeFileSync(join(OUT, 'facing-1210.json'), JSON.stringify({ when: new Date().toISOString(), cpu: CPU, out, errors }, null, 1));
await browser.close(); server.kill();
