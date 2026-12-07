// Oathwild loads and plays in WebKit with an iPhone profile (lessons rule 105: Safari ignores an import map that follows a
// module script — desktop Chrome passes while iPhones hang on the loading screen). Title → a new hero → play → Larkford's
// square (townsfolk with Tabard's far mesh, so its shader — P3b sway included — is built in WebKit too); fails on a page
// error, a failed module, or a page stuck loading. Own world server 8698, throw-away saves.
//   node prototypes/oathwild/tests/ui/webkit-load.mjs [--base http://localhost:8401]   → shots/perf/webkit-iphone-<step>.png
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { webkit, devices } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), PORT = 8698;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = fileURLToPath(new URL('../../shots/perf/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-webkit-load'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start')), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage();
const errors = [], t0 = Date.now(), steps = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon|rgs\.|:8600|games\.radgh/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('requestfailed', r => { if (/\.(m?js|json)(\?|$)/.test(r.url()) && !/api\//.test(r.url())) errors.push(`failed: ${r.url()} ${r.failure()?.errorText || ''}`); });
let ok = true;
try {
  await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  steps.push(['title', Date.now() - t0]); await page.screenshot({ path: join(OUT, 'webkit-iphone-title.png') });
  await page.evaluate(async () => {
    const app = window.app;
    const c = (await app.net.request({ t: 'charNew', name: 'Webkit Walker', cls: 'mage', background: 'farmhand', attributes: { str: 8, dex: 12, con: 13, int: 15, wis: 12, cha: 10 }, look: { body: 'female' } }, 'chars')).made;
    const w = (await app.net.request({ t: 'worldNew', name: 'Webkit', public: false }, 'worlds')).made;
    app.net.world = w; app.net.char = c;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
  steps.push(['play', Date.now() - t0]);
  await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -262, z: 34 }));
  await page.waitForTimeout(12000);
  await page.evaluate(() => { window.app.play.cam.setYaw(Math.PI); window.app.play.cam.setPitch(0.22); window.app.closeAll?.(); });
  await page.waitForTimeout(2000);
  const st = await page.evaluate(() => ({ quality: window.app.view.quality, people: window.app.actors?.stats?.() }));
  steps.push(['larkford', Date.now() - t0, st]);
  await page.screenshot({ path: join(OUT, 'webkit-iphone-larkford.png') });
} catch (e) { ok = false; errors.push('run: ' + (e?.message || e)); }
await browser.close(); server.kill();
console.log(JSON.stringify(steps));
if (errors.length) { ok = false; console.log(`${errors.length} errors\n` + errors.slice(0, 8).join('\n')); } else console.log('0 errors');
console.log(ok ? 'WEBKIT LOAD OK' : 'WEBKIT LOAD FAIL');
process.exit(ok ? 0 : 1);
