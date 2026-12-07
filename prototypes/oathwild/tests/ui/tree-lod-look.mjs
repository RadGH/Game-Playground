// Near / far trees in the game (P3 2026-12-06, Tree Kit forest LOD — trees.js TREE_LOD): the same spots drawn with the
// forest sort ON (now) and OFF (every tree in detail, as before P3) in the same moment and weather, on desktop Low /
// Medium / High and a phone-sized page. Spots: Larkford's square from the north road, the Vale road, a forest edge (the
// densest wood near the Vale start, from 40 m out). Also checks: trees are sorted (near / far / unseen counts), a quick
// turn leaves no gap (a picture straight after a 120° turn), 0 page errors.
// Pictures → shots/perf/trees-<device>-<tier>-<spot>-<lod|all>.png
//   node prototypes/oathwild/tests/ui/tree-lod-look.mjs [--base http://localhost:8401] [--tiers low,medium,high] [--no-phone]
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), PORT = 8695;
const TIERS = arg('tiers', 'low,medium,high').split(','), PHONE = !process.argv.includes('--no-phone');
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = fileURLToPath(new URL('../../shots/perf/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-tree-lod'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start')), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

const SPOTS = {
  square: { at: [-262, 34], yaw: Math.PI, pitch: 0.22 },
  road: { at: [-330, -30], yaw: -Math.PI / 2, pitch: 0.18 },
  edge: { find: true },
};
const browser = await chromium.launch();
const errors = [], rows = [];
let ok = true;
const runs = TIERS.map(t => ['desktop', { viewport: { width: 1600, height: 900 } }, t]);
if (PHONE) runs.push(['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'low']);
for (const [device, ctxOpts, tier] of runs) {
  const ctx = await browser.newContext(ctxOpts), page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(`[${device} ${tier}] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', e => errors.push(`[${device} ${tier}] pageerror: ${e.message}`));
  await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}&quality=${tier}&fps=0`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = (await app.net.request({ t: 'charNew', name: 'Tree Walker', cls: 'mage', background: 'farmhand', attributes: { str: 8, dex: 12, con: 13, int: 15, wis: 12, cha: 10 }, look: { body: 'female' } }, 'chars')).made;
    const w = (await app.net.request({ t: 'worldNew', name: 'Trees', public: false }, 'worlds')).made;
    app.net.world = w; app.net.char = c;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
  await page.evaluate(() => { for (const id of Object.keys(window.app.W.book.quests)) window.app.net.send({ t: 'devQuest', id }); });
  for (const [name, S] of Object.entries(SPOTS)) {
    if (device === 'phone' && name === 'square') continue;
    let spot = S;
    if (S.find) {
      // the densest wood (big trees within 30 m) near the Vale start; stand 40 m out from it, toward the start, facing it
      spot = await page.evaluate(() => {
        const f = window.app.worldView.trees.forest, big = [];
        for (const g of f.groups) for (const t of g.items) if (t.r / 0.6 >= 10) big.push(t);
        let best = null;
        for (let x = -520; x <= -120; x += 20) for (let z = -220; z <= 180; z += 20) {
          const n = big.filter(t => Math.hypot(t.x - x, t.z - z) < 30).length;
          if (!best || n > best.n) best = { x, z, n };
        }
        const from = [-330, -30], dx = from[0] - best.x, dz = from[1] - best.z, L = Math.hypot(dx, dz) || 1;
        const at = [best.x + dx / L * 40, best.z + dz / L * 40];
        return { at, yaw: Math.atan2(best.x - at[0], best.z - at[1]), pitch: 0.16, wood: best };
      });
    }
    await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), spot.at);
    await page.waitForTimeout(4000);
    await page.evaluate(([y, p]) => { window.app.play.cam.setYaw(y); window.app.play.cam.setPitch(p); window.app.closeAll?.(); }, [spot.yaw, spot.pitch]);
    await page.waitForTimeout(1500);
    const shot = async which => {
      await page.evaluate(off => { const app = window.app, v = app.view, f = app.worldView.trees.forest; f.options.off = off; const sh = v.renderer.shadowMap.enabled ? v.sun.shadow.camera : null; f.update({ camera: v.camera, shadowCamera: sh, shadowBox: sh ? sh.right : 0, far: v.camera.far, force: true }); }, which === 'all');
      await page.waitForTimeout(600);
      const file = `trees-${device}-${tier}-${name}-${which}.png`;
      await page.screenshot({ path: join(OUT, file) });
      return { file, stats: await page.evaluate(() => ({ ...window.app.worldView.trees.forest.stats })) };
    };
    const lod = await shot('lod'), all = await shot('all');
    await page.evaluate(() => { window.app.worldView.trees.forest.options.off = false; });
    // a quick turn: 120° in one frame, picture at once (the widened view keeps the edge filled until the next sort)
    await page.evaluate(y => window.app.play.cam.setYaw(y + 2.1), spot.yaw);
    await page.waitForTimeout(50);
    if (name === 'road') await page.screenshot({ path: join(OUT, `trees-${device}-${tier}-${name}-turn.png`) });
    const row = { device, tier, spot: name, at: spot.at.map(v => Math.round(v)), wood: spot.wood || null, lod: lod.stats, all: all.stats };
    rows.push(row);
    if (!(lod.stats.near + lod.stats.far > 0 && lod.stats.gone > 0)) { ok = false; console.log('NOT SORTED', JSON.stringify(row)); }
    console.log(`${device} ${tier} ${name}: near ${lod.stats.near}, far ${lod.stats.far}, unseen ${lod.stats.gone} → ${lod.file} / ${all.file}`);
  }
  await ctx.close();
}
await browser.close();
server.kill();
writeFileSync(join(OUT, 'trees-lod.json'), JSON.stringify({ when: new Date().toISOString(), rows, errors }, null, 2));
if (errors.length) { ok = false; console.log('ERRORS\n' + errors.join('\n')); } else console.log('0 errors');
console.log(ok ? 'tree-lod-look: OK' : 'tree-lod-look: FAILED');
process.exit(ok ? 0 : 1);
