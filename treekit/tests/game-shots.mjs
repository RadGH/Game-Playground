// Oathwild's trees in the game, before / after the Tree Kit move, and in a storm (lessons rule 74: LOOK at the hero
// beside a tree). Also checks that changing the wind rebuilds no shader (rule 29: the program count stays put).
//   node treekit/tests/game-shots.mjs [--base http://localhost:8401] [--tag after] [--wind storm] [--quality medium]
//     --base   where the game page is served (a worktree of an older commit gives the "before" pictures)
//   → test-results/treekit/game-<tag>-<quality>-<shot>.png
// Needs the dev world server (tools/game-servers.sh start oathwild-dev). Run under flock /tmp/oathwild-browser.lock.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'after'), quality = arg('quality', 'medium'), windArg = arg('wind', '');
const out = fileURLToPath(new URL('../../test-results/treekit/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: arg('gpu', '0') === '1' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });   // --gpu 1: the real graphics card
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${base}/prototypes/oathwild/?quality=${quality}&server=ws://localhost:8661/ws${windArg ? '&wind=' + windArg : ''}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Tree Kit', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Trees', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
// fixed spots (flat ground, trees that stand in the same place before and after — found with the scatter in node), so
// before / after pictures are the same view: --spots '{"oak":[x,z],"giant":[x,z],"wood":[x,z]}' overrides
const pick = Object.fromEntries(Object.entries(JSON.parse(arg('spots', '{"oak":[-14.85,-254.63],"giant":[-320.03,141.83],"wood":[-110.13,-184.64]}'))).map(([k, [x, z]]) => [k, { x, z }]));
async function shoot(name, t, dist, pitch = -700, side = 0.5) {
  const x = t.x + Math.sin(side) * dist, z = t.z + Math.cos(side) * dist;
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), [x, z]);
  await page.waitForTimeout(2500);
  await page.evaluate(([tx, tz, p]) => { const me = window.gameEye.state().me; const cam = window.app.play.cam; cam.setYaw(Math.atan2(tx - me.x, tz - me.z) + 0.15); cam.look(0, p); }, [t.x, t.z, pitch]);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}game-${tag}-${quality}-${name}.png`, timeout: 240000 });
}
await shoot('oak-near', pick.oak, 24);
await shoot('giant-near', pick.giant, 42, -900);
await shoot('wood-far', pick.wood, 70, -250, 3.8);
await shoot('wood-edge', pick.wood, 30, -350, 2.2);
// the wind: the same view calm and in a storm a moment apart, and the shader count before / after (rule 29)
const hasWind = await page.evaluate(() => !!window.__owWind);
let windReport = null;
if (hasWind) {
  windReport = await page.evaluate(async () => {
    const W = window.__owWind, r = window.app.view?.renderer;
    const progs = () => r?.info?.programs?.length ?? null;
    W.hold({ strength: 0.02, gust: 0, angle: 0.6 });
    await new Promise(res => setTimeout(res, 1500));
    const before = progs();
    W.hold({ strength: 1.35, gust: 0.95, angle: 0.6 });
    await new Promise(res => setTimeout(res, 2500));
    return { programsCalm: before, programsStorm: progs(), state: { ...W.state } };
  });
  await page.screenshot({ path: `${out}game-${tag}-${quality}-storm-wood.png`, timeout: 240000 });
  await page.evaluate(() => window.__owWind.hold({ strength: 0.02, gust: 0, angle: 0.6 }));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}game-${tag}-${quality}-calm-wood.png`, timeout: 240000 });
}
console.log(JSON.stringify({ tag, quality, windReport, trees: await page.evaluate(() => window.app.play?.world?.treeStats || window.app.world?.treeStats || null) }));
console.log('errors', errors.length, errors.slice(0, 5));
await browser.close();
