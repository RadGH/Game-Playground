// Bridge look check (owner report #129, 2026-11-25): photographs the bridges from the road, from the river banks and
// from above, desktop or phone, and prints the bridges' cost and any page errors. Uses the dev-only `devTp` jump.
//   node prototypes/oathwild/tests/ui/bridge-shots.mjs [--phone] [--tag bridge] [--quality medium] [--only lark-road,troll-bank]
// Writes test-results/oathwild-bridge/<tag>-<desktop|phone>-<view>.png. One browser at a time, memory-capped:
//   flock /tmp/oathwild-browser.lock systemd-run --user --scope -q -p MemoryMax=4G -p MemorySwapMax=0 node …
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const phone = process.argv.includes('--phone');
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'bridge'), quality = arg('quality', 'medium');
const only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../../../../test-results/oathwild-bridge/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 402, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
page.on('console', m => { if (m.type() === 'error' || /bridge/.test(m.text())) console.log('console', m.type(), m.text().slice(0, 300)); });
await page.goto(`${base}/prototypes/oathwild/?quality=${quality}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Bridge Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Bridges', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
// [name, stand at, camera yaw, pitch, distance]; yaw: π = looking north (-z), π/2 = east, 0 = south
const views = [
  ['lark-road', [-197, -0.4], Math.PI / 2, 0.12, 5],        // walking onto the Lark Bridge from the west
  ['lark-deck', [-182, 0], Math.PI / 2 + 0.25, 0.18, 4],    // on the deck
  ['lark-bank', [-186, 16], Math.PI - 0.15, 0.1, 5],         // from the south-west river bank
  ['lark-bank-n', [-173, -16], 0.2, 0.12, 5],                // from the north-east bank
  ['lark-aerial', [-179, 8], Math.PI, 0.7, 26],
  ['troll-bank', [346, -15], Math.PI - 0.15, 0.12, 6],
  ['troll-road', [334, -30.5], Math.PI / 2, 0.14, 5],
  ['oldstone-bank', [327, -236], Math.PI - 0.1, 0.12, 6],
  ['oldstone-road', [312, -248.5], Math.PI / 2, 0.14, 5],
  ['troll-aerial', [350, -22], Math.PI, 0.7, 24],
  ['oldstone-aerial', [330, -242], Math.PI, 0.7, 22],
  ['ford-road', [-138, 192.5], Math.PI / 2 - 0.2, 0.14, 5],     // the Bandit Ford from the west bank
  ['ford-aerial', [-125, 200], Math.PI, 0.7, 22],
];
const files = [];
for (const [name, at, yaw, pitch, dist] of views) {
  if (only && !only.includes(name)) continue;
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), at);
  await page.waitForTimeout(3500);
  await page.evaluate(([yaw, pitch, dist]) => { const c = window.app.play.cam; c.setYaw(yaw); c.state.pitch = pitch; c.state.wantDist = dist; c.state.dist = dist; }, [yaw, pitch, dist]);
  await page.waitForTimeout(2500);
  const f = `${out}${tag}-${phone ? 'phone' : 'desktop'}-${name}.png`;
  await page.screenshot({ path: f, timeout: 180000 }); files.push(f);
  const info = await page.evaluate(() => { const r = window.app.view.renderer.info.render; return { calls: r.calls, tris: r.triangles }; });
  const me = await page.evaluate(() => { const m = window.gameEye.state().me; return m ? [Math.round(m.x), Math.round(m.z)] : null; });
  console.log(name, at.join(','), 'player at', me?.join(','), `draw calls ${info.calls}, triangles ${info.tris}`);
}
const cost = await page.evaluate(() => {
  let meshes = 0, tris = 0;
  window.app.view.scene.traverse(o => { if (o.isMesh && (o.userData.bridge || /^bridge /.test(o.material?.name || ''))) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
  return { meshes, triangles: Math.round(tris) };
});
console.log('bridges', JSON.stringify(cost));
console.log(errors.length ? `${errors.length} page errors` : 'no page errors');
await browser.close();
