// The Glowroot Caverns' first loading picture (2026-12-04; replaced by tools/region-shots.mjs -> img/regions/glowroot.webp, #263) from the game itself: a dev server, a hero walked
// into the glowing grove, the HUD hidden, one picture at 1672 x 941 (the size of the other loading pictures).
//   node prototypes/oathwild/tests/ui/glowroot-loading.mjs [--base http://localhost:8401] [--room glowroot-grove]
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), room = arg('room', 'glowroot-grove'), PORT = 8689;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const SAVES = join(tmpdir(), 'oathwild-glowroot-pic'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server: ' + log.slice(-300))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(log)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1672, height: 941 } })).newPage();
await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = (await app.net.request({ t: 'charNew', name: 'Root Seeker', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'female' } }, 'chars')).made;
  const w = (await app.net.request({ t: 'worldNew', name: 'Picture', public: false }, 'worlds')).made;
  app.net.world = w; app.net.char = c;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
await page.evaluate(() => { for (const id of ['silent_bell', 'tracks_by_the_river', 'the_ford_road', 'the_hollow_choir', 'through_the_gate', 'words_of_the_grove']) window.app.net.send({ t: 'devQuest', id }); window.app.net.send({ t: 'devTp', x: 507.5, z: 104 }); });
await page.waitForTimeout(1500);
await page.evaluate(() => window.app.act('goto', { id: 'vale-glowroot' }));
await page.waitForFunction(() => window.app.place === 'glowroot' && window.app.worldView?.dungeon && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
await page.evaluate(() => window.app.worldView.ready());
const at = await page.evaluate(room => { const D = window.app.W.dungeon, r = D.plan.rooms.find(x => x.id === room); const s = D.walk.standAt(r.rect[0] + (r.rect[2] - r.rect[0]) * 0.3, r.rect[1] + (r.rect[3] - r.rect[1]) * 0.7); return { x: s.x, z: s.z, cx: (r.rect[0] + r.rect[2]) / 2, cz: (r.rect[1] + r.rect[3]) / 2 }; }, room);
await page.evaluate(at => window.app.net.send({ t: 'devTp', x: at.x, z: at.z }), at);
await page.waitForTimeout(3000);
await page.evaluate(at => { const c = window.app.play.cam; c.setYaw(Math.atan2(at.cx - at.x, at.cz - at.z)); c.state.pitch = 0.14; c.state.wantDist = c.state.dist = 7; document.body.classList.add('shot-clean'); const st = document.createElement('style'); st.textContent = 'body.shot-clean .hud, body.shot-clean [class^="hud-"], body.shot-clean [class*=" hud-"], body.shot-clean .ow-toasts, body.shot-clean .ow-log, body.shot-clean .gm-name, body.shot-clean .ow-names { display: none !important; }'; document.head.appendChild(st); }, at);
await page.waitForTimeout(2500);
const out = join(GAME, 'shots', 'dungeon-k1', 'loading-raw.png');
await page.screenshot({ path: out });
await browser.close(); server.kill();
console.log('picture', out);
