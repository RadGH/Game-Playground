// Region pictures from the game itself (owner #263, 2026-12-05: "loading screens and region featured images must not use
// AI art; use real in-game screenshots that represent the actual game"). For every region in data/regions/index.json
// that has `loading.shots`, this script opens the real game on its own world server (dev build, throw-away saves), goes
// to the region (dev-only devRegion: the same hand-over as a travel point), stands the hero on each listed spot, turns
// the game's own camera (yaw / pitch / distance) and takes a desktop-size picture with the HUD hidden. Every spot is kept
// as a candidate in shots/regions/; the spot named by `loading.pick` (default the first) is written as the region's
// picture img/regions/<id>.webp (WebP made in the page's own canvas), which the loading screen and the map's region
// cards show (`loading.art`).
//
//   node prototypes/oathwild/tools/region-shots.mjs [--only vale,ashfield] [--base http://localhost:8401] [--quality high]
//   Spots: data/regions/index.json  regions.<id>.loading.shots = [{ name, at: [x, z], yaw, pitch, dist, weather?, hideMe? }]
//     yaw: the camera looks along (sin yaw, cos yaw) — π looks north (-z), π/2 east, 0 south, -π/2 west.
//     In a kit dungeon `room: '<room id>'` stands in the middle of that room instead of `at` (the script lists the rooms).
// Takes the machine-wide browser lock (tools/browser-guard.cjs) like every browser job; one region after another.
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), quality = arg('quality', 'high'), PORT = 8689;
const only = arg('only', '') ? arg('only').split(',') : null;
const GAME = fileURLToPath(new URL('../', import.meta.url));
const INDEX = JSON.parse(readFileSync(join(GAME, 'data/regions/index.json'), 'utf8'));
const OUT = join(GAME, 'img', 'regions'), CAND = join(GAME, 'shots', 'regions');
mkdirSync(OUT, { recursive: true }); mkdirSync(CAND, { recursive: true });
const W = 1600, H = 900;

const SAVES = join(tmpdir(), 'oathwild-region-shots'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
const done = [];
try {
  await page.goto(`${base}/prototypes/oathwild/?quality=${quality}&server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = (await app.net.request({ t: 'charNew', name: 'Painter', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars')).made;
    const w = (await app.net.request({ t: 'worldNew', name: 'Pictures', public: false }, 'worlds')).made;
    app.net.world = w; app.net.char = c;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
  // the whole story open (dev: devQuest), so no chapter edge stands in a picture; a hero who is not attacked
  await page.evaluate(() => { for (const id of Object.keys(window.app.W.book.quests)) window.app.net.send({ t: 'devQuest', id }); });
  await page.waitForTimeout(1500);

  for (const [id, row] of Object.entries(INDEX.regions)) {
    const shots = row.loading?.shots || [];
    if (!shots.length || (only && !only.includes(id))) continue;
    const want = id === INDEX.home ? 'world' : id;
    if (await page.evaluate(() => window.app.place || 'world') !== want) {
      await page.evaluate(r => window.app.net.send({ t: 'devRegion', region: r }), id);
      await page.waitForFunction(p => (window.app.place || 'world') === p && window.gameEye.state().me && !document.querySelector('.ow-travelload'), want, { timeout: 300000 });
      await page.waitForTimeout(2500);
    }
    log(`${id}: in ${want}`);
    if (await page.evaluate(() => !!window.app.W.dungeon)) {
      await page.evaluate(() => window.app.worldView?.ready?.());
      // a room: stand at 30 % / 70 % of its rectangle (on walkable floor), facing its middle (as tests/ui/glowroot-loading.mjs)
      const rooms = await page.evaluate(() => { const D = window.app.W.dungeon; return (D.plan?.rooms || []).filter(r => r.rect).map(r => { const s = D.walk.standAt(r.rect[0] + (r.rect[2] - r.rect[0]) * 0.3, r.rect[1] + (r.rect[3] - r.rect[1]) * 0.7); const cx = (r.rect[0] + r.rect[2]) / 2, cz = (r.rect[1] + r.rect[3]) / 2; return { id: r.id, name: r.name, purpose: r.purpose, at: [s.x, s.z], yaw: Math.atan2(cx - s.x, cz - s.z), area: Math.round((r.rect[2] - r.rect[0]) * (r.rect[3] - r.rect[1])) }; }); });
      log(`  rooms: ${rooms.map(r => `${r.id}(${r.purpose || ''} ${r.area} m²)`).join(' ')}`);
      row.__rooms = rooms;
    }
    for (const [n, s] of shots.entries()) {
      let at = s.at;
      let yaw = s.yaw;
      if (!at && s.room) { const r = row.__rooms?.find(x => x.id === s.room) || (s.room === 'biggest' ? [...(row.__rooms || [])].sort((a, b) => b.area - a.area)[0] : null); at = r?.at; yaw = yaw ?? r?.yaw; }
      if (!at) { log(`  ${s.name || n}: no spot`); continue; }
      if (s.weather) await page.evaluate(k => window.app.net.send({ t: 'devWeather', key: k, lock: true, instant: true }), s.weather);
      await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), at);
      await page.waitForFunction(([x, z]) => { const m = window.gameEye.state().me; return m && Math.hypot(m.x - x, m.z - z) < 4; }, at, { timeout: 30000 }).catch(() => log('  (the hero did not arrive — picture anyway)'));
      await page.waitForTimeout(3000);
      await page.evaluate(([yaw, pitch, dist, hideMe]) => {
        const c = window.app.play.cam; c.setYaw(yaw); if (c.setPitch) c.setPitch(pitch); c.state.pitch = pitch; c.state.wantDist = dist; c.state.dist = dist;
        document.getElementById('hud').style.visibility = 'hidden';
        if (!document.getElementById('shot-clean')) { const st = document.createElement('style'); st.id = 'shot-clean'; st.textContent = '.hud, [class^="hud-"], [class*=" hud-"], .ow-toasts, .ow-log, .gm-name, .ow-names, .ow-chap { display: none !important; }'; document.head.appendChild(st); }
        const me = window.app.actors?.get?.(window.app.play.S.meId);
        if (me?.group) me.group.visible = !hideMe;
      }, [yaw ?? Math.PI, s.pitch ?? 0.2, s.dist ?? 8, !!s.hideMe]);
      await page.waitForTimeout(3500);                     // trees, grass and townsfolk near the new spot drawn in
      const file = join(CAND, `${id}-${n}-${s.name || 'spot'}.png`);
      await page.screenshot({ path: file, timeout: 180000 });
      log(`  ${s.name || n} → ${file}`);
      if (n === (row.loading.pick ?? 0)) {
        const png = readFileSync(file).toString('base64');
        const webp = await page.evaluate(async b64 => {
          const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
          return c.toDataURL('image/webp', 0.82).split(',')[1];
        }, png);
        writeFileSync(join(OUT, `${id}.webp`), Buffer.from(webp, 'base64'));
        done.push(id);
        log(`  ★ img/regions/${id}.webp (${Math.round(Buffer.from(webp, 'base64').length / 1024)} KB)`);
      }
    }
    await page.evaluate(() => { document.getElementById('hud').style.visibility = ''; document.getElementById('shot-clean')?.remove(); const me = window.app.actors?.get?.(window.app.play.S.meId); if (me?.group) me.group.visible = true; });
    await page.evaluate(() => window.app.net.send({ t: 'devWeather', release: true }));
  }
} finally {
  await browser.close();
  server.kill();
}
log(`pictures: ${done.join(', ') || 'none'}; page errors: ${errors.length}${errors.length ? '\n  ' + errors.slice(0, 8).join('\n  ') : ''}`);
process.exit(errors.length ? 1 : 0);
