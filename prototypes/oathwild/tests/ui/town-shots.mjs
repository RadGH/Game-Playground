// Town look check (town round 2026-11-25): photographs a town from the player's camera at street level and from above,
// prints the town's cost (houses, triangles, draw calls) and any page errors. Uses the dev-only `devTp` jump.
//   node prototypes/oathwild/tests/ui/town-shots.mjs [--town larkford] [--tag town] [--quality medium] [--only aerial,square] [--phone] [--views JSON]
// Writes test-results/oathwild-town/<tag>-<view>.png. One browser at a time, memory-capped:
//   flock /tmp/oathwild-browser.lock systemd-run --user --scope -q -p MemoryMax=4G -p MemorySwapMax=0 node …
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'town'), quality = arg('quality', 'medium'), town = arg('town', 'larkford');
const only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../../../../test-results/oathwild-town/', import.meta.url)); mkdirSync(out, { recursive: true });
// --gpu: the PC's own GPU (Windows: ANGLE on D3D11) instead of the software renderer
const browser = await chromium.launch({ args: process.argv.includes('--gpu') ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// --phone: a 390 × 844 phone view (touch) instead of 1280 × 720
const phone = process.argv.includes('--phone');
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
page.on('console', m => { if (m.type() === 'error' || /town/.test(m.text())) console.log('console', m.type(), m.text().slice(0, 300)); });
await page.goto(`${base}/prototypes/oathwild/?quality=${quality}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Town Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Town', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
await page.waitForFunction(() => window.app.worldView?.townStats, null, { timeout: 120000 }).catch(() => console.log('!! town view never finished'));
const centre = await page.evaluate(t => window.app.W.terrain.places[t].at, town);
// [name, at, yaw, pitch, dist]; yaw: π = looking north (-z), π/2 = east… (camera.js forward = (sin yaw, cos yaw))
const views = town === 'larkford' ? [
  ['aerial', [-262, 2], Math.PI, 0.95, 70],
  ['aerial-e', [-262, -6], -Math.PI / 2, 0.75, 60],
  ['square', [-262, 5], Math.PI, 0.2, 5],
  ['square-w', [-252, -3], -Math.PI / 2, 0.15, 5],
  ['high-street', [-232, -2.5], -Math.PI / 2, 0.15, 5],
  ['west-street', [-286, -7], -Math.PI / 2 + 0.1, 0.12, 5],
  ['ring-lane', [-243, -35], -2.4, 0.15, 5],
  ['alley', [-246, -20], 2.6, 0.15, 4],
  ['south-road', [-260, 22], Math.PI, 0.15, 5],
  ['tower', [-318, -13], -Math.PI / 2, 0.1, 6],
] : [['aerial', centre, Math.PI, 0.95, 55], ['street', [centre[0] + 3, centre[1] + 6], Math.PI, 0.15, 5]];
// --views '[["name",[x,z],yaw,pitch,dist],…]': any spots instead of the town's own list
if (arg('views', null)) { views.length = 0; views.push(...JSON.parse(arg('views'))); }
// --house N: two close views of plan house N (its front and one gable end), to judge the kit pieces up close
const hn = arg('house', null);
if (hn != null) {
  const h = await page.evaluate(n => window.app.W.town.houses[n], +hn);
  const c = Math.cos(h.facing), s = Math.sin(h.facing), loc = (lx, lz) => [h.at[0] + lx * c + lz * s, h.at[1] - lx * s + lz * c];
  views.length = 0;
  // looking at the front: stand out in front (local -z), face the house (camera forward = local +z = (sin f, cos f) → yaw = f)
  views.push(['house-front', loc(0, -h.d / 2 - 7), h.facing, 0.12, 4]);
  views.push(['house-side', loc(-h.w / 2 - 8, 0), Math.PI / 2 - h.facing, 0.2, 4]);   // looking along local +x = (cos f, -sin f)
}
const files = [];
for (const [name, at, yaw, pitch, dist] of views) {
  if (only && !only.includes(name)) continue;
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), at);
  await page.waitForTimeout(3500);
  await page.evaluate(([yaw, pitch, dist]) => { const c = window.app.play.cam; c.setYaw(yaw); c.state.pitch = pitch; c.state.wantDist = dist; c.state.dist = dist; }, [yaw, pitch, dist]);
  await page.waitForTimeout(2500);
  const f = `${out}${tag}-${name}${phone ? '-phone' : ''}.png`;
  await page.screenshot({ path: f, timeout: 180000 }); files.push(f);
  const info = await page.evaluate(() => { const r = window.app.view.renderer.info.render; return { calls: r.calls, tris: r.triangles }; });
  console.log(name, at.join(','), `draw calls ${info.calls}, triangles ${info.tris}`);
}
console.log('town', JSON.stringify(await page.evaluate(() => window.app.worldView.townStats)));
// villagers near the last view: drawn, with bodies, and moving over two seconds
const v0 = await page.evaluate(() => window.app.play.villagers?.list() || []);
await page.waitForTimeout(2000);
const v1 = await page.evaluate(() => window.app.play.villagers?.list() || []);
const moved = v1.filter((v, i) => v0[i] && Math.hypot(v.x - v0[i].x, v.z - v0[i].z) > 0.5).length;
const bodies = await page.evaluate(() => [...window.app.actors.actors.values()].filter(a => a.npc?.villager && a.body).length);
console.log(`villagers: ${v1.length} in the plan, ${v1.filter(v => v.shown).length} drawn near, ${bodies} with bodies, ${moved} moved in 2 s`);
const people = await page.evaluate(() => window.app.play.S.npcs.map(n => { const a = window.app.actors.get('npc:' + n.id); return `${n.name}:${a?.clip || '-'}`; }).join(', '));
console.log('townspeople:', people);
console.log(errors.length ? `${errors.length} page errors` : 'no page errors');
await browser.close();
