// Look check: photographs the world at its landmarks (towns, roads, forest, camps, marsh, ruins) from the player's camera,
// four directions each, so the art can be judged as a whole. Uses the dev-only `devTp` jump (LAN dev server only).
//   node prototypes/oathwild/tests/ui/look-shots.mjs [--base http://localhost:8401] [--only larkford,thornwatch] [--tag before]
// Writes test-results/oathwild-look/<tag>-<spot>-<dir>.png (n/e/s/w). Run browsers one at a time: wrap in
//   flock /tmp/oathwild-browser.lock systemd-run --user --scope -q -p MemoryMax=4G -p MemorySwapMax=0 node …
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const tag = arg('tag', 'look');
const only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../../../../test-results/oathwild-look/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', e => console.log('page error', e.message));
await page.goto(`${base}/prototypes/oathwild/?quality=high`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Look Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Look', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
// the spots: towns from the map, then landmarks from the placements
const spots = await page.evaluate(() => {
  const W = window.app.W, P = W.data.placements, out = [];
  for (const [id, p] of Object.entries(W.terrain.places)) if (p.kind === 'town') out.push({ id, at: p.at });
  const add = (id, at) => out.push({ id, at });
  for (const s of P.shrines) add('shrine-' + s.id, [s.at[0] + 6, s.at[1] + 6]);
  for (const c of P.camps.slice(0, 4)) add('camp-' + c.id, [c.at[0] + 14, c.at[1] + 14]);
  add('meadow', [-330, -30]);
  return out;
});
for (const s of spots) {
  if (only && !only.some(o => s.id.includes(o))) continue;
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), s.at);
  await page.waitForTimeout(6000);                               // arrive, load nearby bodies
  const files = [];
  for (const [i, dir] of ['n', 'e', 's', 'w'].entries()) {
    await page.evaluate(yaw => window.app.play.cam.setYaw(yaw), [Math.PI, Math.PI / 2, 0, -Math.PI / 2][i]);
    await page.waitForTimeout(1500);
    const f = `${out}${tag}-${s.id}-${dir}.png`; await page.screenshot({ path: f }); files.push(f);
  }
  console.log(s.id, s.at.map(Math.round).join(','));
}
await browser.close();
