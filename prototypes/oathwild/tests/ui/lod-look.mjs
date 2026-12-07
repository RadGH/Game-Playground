// Tabard far LOD in the game (P2 2026-12-05): Larkford's square from the north road on desktop Medium + High and a
// phone-sized page. Counts every Tabard body by its LOD level and camera distance (far ones must be past the tier's
// line, near ones inside it + the band — P3b: or past the near budget, render/near-budget.js: at most max + slack near
// beyond `always` m), their draws, and checks 0 page errors. Screenshots → shots/perf/lod-<device>-<tier>.png
//   node prototypes/oathwild/tests/ui/lod-look.mjs [--base http://localhost:8401]
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { NEAR_BUDGET } from '../../js/client/render/near-budget.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), PORT = 8694;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = fileURLToPath(new URL('../../shots/perf/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-lod-look'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start')), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

const browser = await chromium.launch();
const errors = [], rows = [];
let ok = true;
for (const [device, ctxOpts, tier] of [['desktop', { viewport: { width: 1600, height: 900 } }, 'medium'], ['desktop', { viewport: { width: 1600, height: 900 } }, 'high'],
  ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'low']]) {
  const ctx = await browser.newContext(ctxOpts), page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(`[${device} ${tier}] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', e => errors.push(`[${device} ${tier}] pageerror: ${e.message}`));
  await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}&quality=${tier}&fps=0`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = (await app.net.request({ t: 'charNew', name: 'Lod Walker', cls: 'mage', background: 'farmhand', attributes: { str: 8, dex: 12, con: 13, int: 15, wis: 12, cha: 10 }, look: { body: 'female' } }, 'chars')).made;
    const w = (await app.net.request({ t: 'worldNew', name: 'Lod', public: false }, 'worlds')).made;
    app.net.world = w; app.net.char = c;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
  await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -262, z: 34 }));
  await page.waitForTimeout(9000);   // townsfolk get their bodies (one a frame) and the far ones their far mesh (one a frame)
  await page.evaluate(() => { window.app.play.cam.setYaw(Math.PI); window.app.play.cam.setPitch(0.22); });
  await page.waitForTimeout(2500);
  // P3b: a body just (re)given by the town's body budget stays near ~0.4 s while its cloth settles, so a misplaced body
  // counts only when it is still misplaced 1.5 s later (two looks, matched by actor)
  const look = () => page.evaluate(() => {
    const cam = window.app.view.camera.position, out = [];
    window.app.view.scene.traverse(o => {
      if (!o.name?.startsWith('tabard-')) return;
      if (o.parent?.type === 'Scene') return;
    });
    // every Tabard body: the actors module keeps them on their root; find them by their group name
    window.app.view.scene.traverse(o => {
      if (!/^tabard-(male|female)$/.test(o.name)) return;
      const p = new o.position.constructor(); o.getWorldPosition(p);
      let level = 'near', draws = 0;
      o.traverse(m => { if (!m.isMesh) return; for (let q = m; q; q = q.parent) if (!q.visible) return; draws++; if (m.name === 'tabard-far') level = 'far'; });
      out.push({ id: o.parent?.name || '', d: +Math.hypot(p.x - cam.x, p.z - cam.z).toFixed(1), level, draws, visible: (() => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; })() });
    });
    return out.filter(x => x.visible).sort((a, b) => a.d - b.d);
  });
  const r0 = await look();
  await page.waitForTimeout(1500);
  const r = await look();
  const far = { low: 25, medium: 30, high: 35 }[tier];
  // P3b: a far body inside the line is right when it is past `always` m (the near budget sent it far early)
  const B = NEAR_BUDGET[tier];
  const was = (x, bad) => { const y = r0.find(q => q.id === x.id); return y && bad(y); };
  const farBad = x => x.level === 'far' && x.d < Math.min(far - 3, B.always) - 1, nearBad = x => x.level === 'near' && x.d > far + 2;
  const wrongFar = r.filter(x => farBad(x) && was(x, farBad)), wrongNear = r.filter(x => nearBad(x) && was(x, nearBad));
  const overBudget = Math.max(0, r.filter(x => x.level === 'near' && x.d >= B.always + 1).length - (B.max + B.slack));
  const nearDraws = r.filter(x => x.level === 'near'), farDraws = r.filter(x => x.level === 'far');
  const line = `${device} ${tier}: ${r.length} people drawn, ${nearDraws.length} near (${nearDraws.reduce((s, x) => s + x.draws, 0)} draws), ${farDraws.length} far (${farDraws.reduce((s, x) => s + x.draws, 0)} draws); far ones at ${farDraws.map(x => x.d).join(', ') || '-'} m; near ones at ${nearDraws.map(x => x.d).join(', ') || '-'} m; misplaced ${wrongFar.length + wrongNear.length}, over the near budget ${overBudget}`;
  console.log(line); rows.push(line);
  if (wrongFar.length || wrongNear.length || overBudget || farDraws.some(x => x.draws !== 1)) ok = false;
  await page.screenshot({ path: join(OUT, `lod-${device}-${tier}.png`) });
  await ctx.close();
}
await browser.close(); server.kill();
console.log(errors.length ? `${errors.length} errors\n` + errors.slice(0, 5).join('\n') : '0 errors');
console.log(ok && !errors.length ? 'LOD LOOK OK' : 'LOD LOOK FAIL');
