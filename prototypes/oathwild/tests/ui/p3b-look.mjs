// P3b (2026-12-06) before / after pictures on Medium: Larkford's square from the north road and the Vale road, the stable
// copy (before, 8400) and this tree (after, 8401), desktop 1920×1080 — plus the people's detail counts (near / far
// bodies) and 0 page errors. → shots/perf/p3b-<before|after>-<square|road>.png
//   node prototypes/oathwild/tests/ui/p3b-look.mjs [--before http://localhost:8400] [--after http://localhost:8401]
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const BUILDS = { before: arg('before', 'http://localhost:8400'), after: arg('after', 'http://localhost:8401') }, PORT = 8696;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = fileURLToPath(new URL('../../shots/perf/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-p3b-look'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start')), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const SPOTS = { square: { at: [-262, 34], yaw: Math.PI, pitch: 0.22 }, road: { at: [-330, -30], yaw: -Math.PI / 2, pitch: 0.18 } };
const browser = await chromium.launch();
const errors = [];
for (const [build, base] of Object.entries(BUILDS)) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }), page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(`[${build}] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', e => errors.push(`[${build}] pageerror: ${e.message}`));
  await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}&quality=medium&fps=0`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = (await app.net.request({ t: 'charNew', name: 'Look Walker', cls: 'mage', background: 'farmhand', attributes: { str: 8, dex: 12, con: 13, int: 15, wis: 12, cha: 10 }, look: { body: 'female' } }, 'chars')).made;
    const w = (await app.net.request({ t: 'worldNew', name: 'Look', public: false }, 'worlds')).made;
    app.net.world = w; app.net.char = c;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
  await page.evaluate(() => { for (const id of Object.keys(window.app.W.book.quests)) window.app.net.send({ t: 'devQuest', id }); });
  await page.evaluate(() => window.app.net.send({ t: 'devWeather', key: 'clear', instant: true }));   // the same sky both builds (shadows comparable)
  for (const [name, S] of Object.entries(SPOTS)) {
    await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), S.at);
    await page.waitForTimeout(9000);   // townsfolk bodies, far meshes, the cloth settled
    await page.evaluate(([y, p]) => { window.app.play.cam.setYaw(y); window.app.play.cam.setPitch(p); window.app.closeAll?.(); }, [S.yaw, S.pitch]);
    await page.waitForTimeout(2500);
    await page.evaluate(() => window.app.closeAll?.());
    await page.screenshot({ path: join(OUT, `p3b-${build}-${name}.png`) });
    const people = await page.evaluate(() => window.app.actors?.stats?.());
    console.log(`${build} ${name}: ${JSON.stringify(people)} → shots/perf/p3b-${build}-${name}.png`);
  }
  await ctx.close();
}
await browser.close(); server.kill();
console.log(errors.length ? `${errors.length} errors\n` + errors.slice(0, 6).join('\n') : '0 errors');
process.exit(errors.length ? 1 : 0);
