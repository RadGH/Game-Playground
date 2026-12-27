// Eugene Drive — THE look script (one for the game): named real spots on a desktop (1366×860) and a phone (390×844),
// pictures to look at against what the real places look like, frame stats and console errors.
//   node prototypes/eugene/tests/look.mjs [--only=spawn,bridge] [--tag=e1] [--phone=0]
//   → prototypes/eugene/shots/<tag>/<spot>-<device>.jpg + report.json
// Uses the dev server (8401) and the GPU; takes the machine-wide heavy-job lock through the Playwright hook.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { toLocal } from '../tools/area.mjs';

const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
const tag = arg('tag') || 'look', only = arg('only').split(',').filter(Boolean), phone = arg('phone') !== '0', desk = arg('desktop') !== '0';
const out = fileURLToPath(new URL(`../shots/${tag}/`, import.meta.url)); mkdirSync(out, { recursive: true });
const BASE = process.env.EU_URL || 'http://localhost:8401/prototypes/eugene/';
const want = n => !only.length || only.includes(n);
const L = (lat, lon) => { const [x, z] = toLocal(lat, lon); return { x, z }; };
/** A spot: look at (lat, lon) from a bearing (degrees, 0 = from the south looking north), distance and height. */
const aerial = (lat, lon, from, dist, height, aim = 0) => { const t = L(lat, lon), a = from * Math.PI / 180; return { tx: t.x, tz: t.z, ty: aim, x: t.x - Math.sin(a) * dist, z: t.z + Math.cos(a) * dist, y: height }; };
// the spots (real places; compare each picture with the real one)
const SPOTS = [
  { name: 'spawn', how: 'start' },
  { name: 'pearl-street', how: 'photo', cam: aerial(44.0538, -123.0897, 160, 55, 7, 2) },
  { name: 'downtown', how: 'photo', cam: aerial(44.0505, -123.0925, 200, 420, 140) },
  { name: 'skinner-butte', how: 'photo', cam: aerial(44.0590, -123.0931, 160, 650, 160) },
  { name: 'ferry-st-bridge', how: 'photo', cam: aerial(44.0573, -123.0800, 250, 180, 30) },
  { name: 'river-paths', how: 'photo', cam: aerial(44.0560, -123.0770, 120, 120, 14) },
  { name: 'valley-river', how: 'photo', cam: aerial(44.0703, -123.1069, 200, 520, 160) },
  { name: 'beltline-delta', how: 'photo', cam: aerial(44.0850, -123.0985, 220, 520, 200) },
  { name: 'i5-interchange', how: 'photo', cam: aerial(44.0408, -123.0340, 210, 520, 200) },
  { name: 'west-11th', how: 'photo', cam: aerial(44.0490, -123.1620, 270, 140, 18) },
  { name: 'drive-west', how: 'photo', cam: aerial(44.0560, -123.2400, 270, 380, 60) },
  { name: 'veneta', how: 'photo', cam: aerial(44.0487, -123.3507, 180, 380, 110) },
  { name: 'on-foot', how: 'foot' },
  { name: 'in-car', how: 'car' },
  { name: 'night', how: 'night' },
];
const report = { tag, errors: [], shots: [], stats: {} };
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function open(vp, mobile) {
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  page.on('pageerror', e => report.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g|Failed to load resource/.test(m.text())) report.errors.push(m.text()); });
  await page.goto(BASE);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 240000 });
  await page.evaluate(() => { window.gameEye.app.settings.set('time', 0.45); });
  return page;
}
const settle = (page, x, z, r = 300, ms = 120000) => page.waitForFunction(([x, z, r]) => window.gameEye.app.isReady(x, z, r), [x, z, r], { timeout: ms, polling: 250 });
async function shot(page, name, dev) {
  await page.waitForTimeout(700);
  const f = `${name}-${dev}.jpg`;
  await page.screenshot({ path: out + f, type: 'jpeg', quality: 82 });
  report.shots.push(f);
  console.log(f);
}
async function run(dev, vp, mobile) {
  const page = await open(vp, mobile);
  const st = { };
  for (const s of SPOTS) {
    if (!want(s.name)) continue;
    try {
      if (s.how === 'start') { await shot(page, 'title', dev); await page.evaluate(() => window.gameEye.app.act('play')); await page.waitForTimeout(1500); await shot(page, s.name, dev); }
      else if (s.how === 'photo') {
        await page.evaluate(c => { const A = window.gameEye.app; A.act('play'); A.setPhoto(c); }, s.cam);
        await page.waitForTimeout(500);
        await settle(page, s.cam.tx, s.cam.tz, 400);
        await page.waitForTimeout(2500);         // trees and finished squares
        await shot(page, s.name, dev);
        await page.evaluate(() => window.gameEye.app.setPhoto(null));
      } else if (s.how === 'foot') {
        await page.evaluate(() => { const A = window.gameEye.app; A.setPhoto(null); A.act('home'); });
        await page.waitForFunction(() => !window.gameEye.state().travel, null, { timeout: 60000 });
        await page.waitForTimeout(2500);
        await shot(page, s.name, dev);
      } else if (s.how === 'car') {
        await page.evaluate(() => { const A = window.gameEye.app; A.setPhoto(null); const v = A.car.vehicles[0]; A.car.session.enter(v, 0); });
        await page.waitForTimeout(1200);
        // drive a little: gas for 3 s
        await page.keyboard.down('KeyW'); await page.waitForTimeout(3000); await page.keyboard.up('KeyW');
        await page.waitForTimeout(800);
        st.drive = await page.evaluate(() => window.gameEye.state());
        await shot(page, s.name, dev);
      } else if (s.how === 'night') {
        await page.evaluate(() => { const A = window.gameEye.app; A.settings.set('time', 0.95); A.setPhoto(null); });
        await page.waitForTimeout(1500);
        await shot(page, s.name, dev);
        await page.evaluate(() => window.gameEye.app.settings.set('time', 0.45));
      }
    } catch (err) { report.errors.push(`${s.name} (${dev}): ${err.message.split('\n')[0]}`); console.warn(s.name, err.message.split('\n')[0]); }
  }
  st.state = await page.evaluate(() => window.gameEye.state());
  st.lag = await page.evaluate(() => window.gameEye.app.lag.summary());
  st.info = await page.evaluate(() => { const i = window.gameEye.app.view.renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length }; });
  report.stats[dev] = st;
  await page.close();
}
try {
  if (desk) await run('desktop', { width: 1366, height: 860 }, false);
  if (phone) await run('phone', { width: 390, height: 844 }, true);
} finally {
  await browser.close();
  writeFileSync(out + 'report.json', JSON.stringify(report, null, 1));
  console.log('errors:', report.errors.length, report.errors.slice(0, 8));
}
