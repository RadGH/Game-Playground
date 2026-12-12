// The games.radgh.com Tools card pictures (1280 × 720 WebP of each kit's own review page): Realm Kit and Drive Kit.
//   node realmkit/tools/tools-shot.mjs [out dir = ../rads-game-server/site/img/tools]
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
const OUT = process.argv[2] || path.resolve('../rads-game-server/site/img/tools');
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
const webp = async file => {
  const png = await page.screenshot({ type: 'png' });
  const data = await page.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = 1280; c.height = 720; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL('image/webp', 0.86); }, png.toString('base64'));
  writeFileSync(path.join(OUT, file), Buffer.from(data.split(',')[1], 'base64')); console.log('wrote', file);
};
// Realm Kit: a valley with a river, forest and mountains under a fair sky, from a little above the trees
await page.goto('http://localhost:8401/realmkit/?seed=1&time=16&day=0&clock=0&wx=cloudy&fauna=1');
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
await page.evaluate(() => { const K = window.realmkit; K.setView('fly'); K.camera.position.set(20500, 140, 11200); K.ctl.fly.yaw = Math.atan2(-(22457 - 20500), -(10916 - 11200)); K.ctl.fly.pitch = -0.08; });
await page.waitForTimeout(800);
for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(500); }
await page.waitForTimeout(2500);
await webp('realmkit.webp');
// Drive Kit: the jeep with riders on the test track
await page.goto('http://localhost:8401/drivekit/?v=jeep');
await page.waitForFunction(() => document.body.dataset.ready === '1' && window.drivekit?.hero, null, { timeout: 120000 });
await page.evaluate(() => { const D = window.drivekit; D.session.fillSeats(D.jeep); });
await page.waitForTimeout(4000);
await webp('drivekit.webp');
console.log('errors', errs.length, errs.slice(0, 3));
await b.close();
