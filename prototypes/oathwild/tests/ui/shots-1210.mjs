// Pictures for the owner's reports of 2026-12-10 evening (#294 tent and pack, #296 the arena in Larkford, #297 the
// themed vendors, #301 hair): a fresh hero on this tree's world server (throw-away saves) is dropped at each spot and the
// camera turned to it; desktop + phone. Also checks the page has zero errors and that the court's vendors open their
// shops with their own goods. → shots/1210/<device>-<name>.png
//   node prototypes/oathwild/tests/ui/shots-1210.mjs [--base http://localhost:8401] [--only desktop|phone] [--quality high]
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null), QUALITY = arg('quality', 'high'), PORT = 8708;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', '1210'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-shots-1210'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const browser = await chromium.launch();
let code = 0;
const report = {};
for (const phone of [false, true]) {
  const dev = phone ? 'phone' : 'desktop';
  if (only && only !== dev) continue;
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  const R = report[dev] = { errors };
  try {
    await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}&quality=${QUALITY}`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
    await page.evaluate(async dev => {
      const app = window.app;
      const c = (await app.net.request({ t: 'charNew', name: 'Shot Taker', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'female' } }, 'chars')).made;
      const w = (await app.net.request({ t: 'worldNew', name: 'Shots ' + dev, public: false }, 'worlds')).made;
      app.net.world = w; app.net.char = c;
      const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
      app.go('play', { enter: e });
    }, dev);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload, .ow-loading'), null, { timeout: 300000 });
    await page.evaluate(() => { const T = window.app.tuning = window.app.tuning || {}; T.cameraZoomMax = 80; });
    log(`${dev} in the world`);
    /** stand at `at`, look toward `to` from `dist` m behind at `pitch`, wait for bodies, shoot */
    async function shot(name, at, to, { dist = 8, pitch = 0.3, wait = 6000 } = {}) {
      await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), at);
      await page.waitForFunction(([x, z]) => { const m = window.gameEye.state().me; return m && Math.hypot(m.x - x, m.z - z) < 3; }, at, { timeout: 30000 });
      await page.evaluate(([at, to, dist, pitch]) => { const cam = window.app.play.cam; cam.setYaw(Math.atan2(to[0] - at[0], to[1] - at[1])); cam.setPitch(pitch); cam.zoom(-200); cam.zoom(Math.round((dist - 1.5) / 0.6)); }, [at, to, dist, pitch]);
      await page.waitForTimeout(wait);
      await page.screenshot({ path: join(OUT, `${dev}-${name}.png`) });
      log(`${dev} ${name}`);
    }
    const L = await page.evaluate(() => { const L = window.app.W.arena; return { centre: L.centre, board: L.board, outer: L.cfg.outer.r, gate: L.heroGate.angle }; });
    const N = await page.evaluate(() => Object.fromEntries(['arena_master', 'arena_smith', 'arena_goods', 'arena_tanner', 'magister_oriel', 'nim_tallow', 'smith_ulla', 'grandmother_isk'].map(id => [id, window.app.W.book.npcs[id]?.at])));
    R.arenaInVale = !!L.centre;
    // #296: the arena from the road out of Larkford, the court in front of its gate, and inside on the sand
    await shot('arena-from-town', [-259, 62], L.centre, { dist: 14, pitch: 0.32, wait: 9000 });
    await shot('arena-court', [L.board[0] - 4, L.board[1] - 14], [L.board[0] - 6, L.board[1] + 6], { dist: 9, pitch: 0.28 });
    await shot('arena-aerial', [L.centre[0], L.centre[1] - 30], L.centre, { dist: 70, pitch: 0.75, wait: 7000 });
    await shot('arena-sand', [L.centre[0], L.centre[1] - 12], [L.centre[0], L.centre[1] + 10], { dist: 7, pitch: 0.12 });
    // a match: Novice, the first wave out of the gates
    await page.evaluate(() => window.app.act('arena-start', { bracket: 'b1' }));
    await page.waitForFunction(() => window.app.arena?.state === 'wave', null, { timeout: 20000 });
    { const me = await page.evaluate(() => window.gameEye.state().me); await page.evaluate(m => window.app.net.send({ t: 'devTp', x: m.x, z: m.z }), me); }
    await page.waitForTimeout(2500);
    await page.evaluate(([c]) => { const me = window.app.play.meState(); window.app.play.cam.setYaw(Math.atan2(c[0] - me.x, c[1] - me.z)); window.app.play.cam.setPitch(0.25); }, [L.centre]);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: join(OUT, `${dev}-arena-match.png`) });
    R.matchPanel = await page.evaluate(() => !!document.querySelector('.arena-panel') && document.querySelector('.arena-panel').dataset.state);
    for (let i = 0; i < 80 && await page.evaluate(() => window.app.arena?.state && window.app.arena.state !== 'idle'); i++) { await page.evaluate(() => window.app.net.send({ t: 'devArena' })); await page.waitForTimeout(1500); }
    log(`${dev} match over (${await page.evaluate(() => window.app.arena?.state)})`);
    // #297: the vendors — the court's tanner, Larkford's Tower Mage, its leatherworker and blacksmith — each with their shop open
    R.shops = {};
    for (const [id, look] of [['arena_tanner', 0], ['magister_oriel', 0], ['nim_tallow', 0], ['smith_ulla', 0], ['arena_goods', 0]]) {
      const at = N[id]; if (!at) { R.shops[id] = 'missing'; continue; }
      await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x: x + 1.6, z: z + 1.6 }), at);
      await page.waitForTimeout(2500);
      await page.evaluate(id => window.app.act('choose', { npc: id, option: 'service:shop' }), id);
      await page.waitForSelector('.win-shop, [data-win="shop"], .ow-win', { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(1500);
      R.shops[id] = await page.evaluate(() => (window.app.lastShop?.stock || []).map(s => s.item.name));
      await page.screenshot({ path: join(OUT, `${dev}-shop-${id}.png`) });
      await page.keyboard.press('Escape').catch(() => {}); await page.evaluate(() => window.app.closeAll?.());
      await page.waitForTimeout(500);
    }
    log(`${dev} shops ${JSON.stringify(Object.fromEntries(Object.entries(R.shops).map(([k, v]) => [k, Array.isArray(v) ? v.length : v])))}`);
    // #301: the market crowd close up (hair), and the Weaver's square from the fountain
    await shot('hair-market', [-255.5, -1], [-262, -9], { dist: 4.5, pitch: 0.15, wait: 9000 });
    await shot('hair-square', [-262, 2], [-258, -12], { dist: 5, pitch: 0.15, wait: 6000 });
    R.hair = await page.evaluate(() => [...window.app.actors.actors.values()].filter(a => a.npc && a.body?.isTabard).map(a => ({ name: a.npc.name, old: a.npc.body?.age === 'old', hair: a.body?.look?.hair?.color || null })).slice(0, 40));
    // #294: the camp by the shrine trail (the small tent, its bedrolls and packs)
    await shot('tent', [-295.5, 94.5], [-298.4, 90.5], { dist: 2.6, pitch: 0.35 });
    await shot('tent-front', [-301.6, 87.6], [-298.4, 90.5], { dist: 2.6, pitch: 0.3 });
    if (errors.length) { console.log(`${dev} ERRORS: ${errors.slice(0, 6).join(' | ')}`); code = 1; }
  } catch (e) {
    console.log(`${dev} FAIL ${e.message}`); code = 1; R.fail = e.message;
    await page.screenshot({ path: join(OUT, `${dev}-fail.png`) }).catch(() => {});
  }
  await ctx.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
server.kill();
process.exit(code);
