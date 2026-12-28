// Eugene Drive — THE look script (one for the game): named real spots on a desktop (1366×860) and a phone (390×844),
// pictures to look at against what the real places look like, frame stats and console errors.
//   node prototypes/eugene/tests/look.mjs [--only=spawn,bridge] [--tag=e1] [--phone=0]
//   → prototypes/eugene/shots/<tag>/<spot>-<device>.jpg + report.json
// Uses the dev server (8401) and the GPU; takes the machine-wide heavy-job lock through the Playwright hook.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
const tag = arg('tag') || 'look', only = arg('only').split(',').filter(Boolean), phone = arg('phone') !== '0', desk = arg('desktop') !== '0';
const out = fileURLToPath(new URL(`../shots/${tag}/`, import.meta.url)); mkdirSync(out, { recursive: true });
const BASE = process.env.EU_URL || 'http://localhost:8401/prototypes/eugene/';
const want = n => !only.length || only.includes(n);
/** The same from local metres (x east, z south). */
const aerialXZ = (x, z, from, dist, height, aim = 0) => { const a = from * Math.PI / 180; return { tx: x, tz: z, ty: aim, x: x - Math.sin(a) * dist, z: z + Math.cos(a) * dist, y: height }; };
// the spots (real places, found in the baked data; compare each picture with the real one)
const SPOTS = [
  { name: 'spawn', how: 'start' },
  { name: 'pearl-street', how: 'photo', cam: aerialXZ(0, 60, 160, 55, 7, 2) },
  { name: 'downtown', how: 'photo', cam: aerialXZ(-230, 420, 200, 420, 140) },
  { name: 'skinner-butte', how: 'photo', cam: aerialXZ(-365, -430, 160, 650, 160) },
  { name: 'ferry-st-bridge', how: 'photo', cam: aerialXZ(301, -78, 300, 170, 26) },
  { name: 'ferry-top', how: 'photo', cam: { tx: 301, tz: -78, ty: 0, x: 301, z: -68, y: 420 } },
  { name: 'defazio-bridge', how: 'photo', cam: aerialXZ(547, -320, 60, 120, 12) },
  { name: 'river-paths', how: 'photo', cam: aerialXZ(900, -120, 120, 120, 12) },
  { name: 'valley-river', how: 'photo', cam: aerialXZ(-1386, -1611, 200, 520, 160) },
  { name: 'beltline-delta', how: 'photo', cam: aerialXZ(-900, -4250, 200, 600, 220) },
  { name: 'i5-beltline', how: 'photo', cam: aerialXZ(3440, -2950, 230, 620, 240) },
  { name: 'i5-river', how: 'photo', cam: aerialXZ(3186, 1161, 280, 260, 40) },
  { name: 'west-11th', how: 'photo', cam: aerialXZ(-4864, 699, 270, 120, 14) },
  { name: 'drive-west', how: 'photo', cam: aerialXZ(-9800, 650, 270, 420, 70) },
  { name: 'veneta', how: 'photo', cam: aerialXZ(-20947, 606, 180, 420, 120) },
  { name: 'i5-gantry', how: 'gantry', near: [3255, -1200] },
  { name: 'traffic', how: 'photo', cam: aerialXZ(-150, 300, 140, 90, 8, 1), wait: 9000 },
  { name: 'train', how: 'train' },
  { name: 'map', how: 'ui', act: 'map', sel: '.eu-map canvas' },
  { name: 'roadmap', how: 'ui', act: 'roadmap', sel: '.eu-rm-item' },
  { name: 'graphics', how: 'ui', act: 'graphics', sel: '.eu-seg' },
  { name: 'on-foot', how: 'foot' },
  { name: 'in-car', how: 'car' },
  { name: 'get-out', how: 'out' },
  { name: 'bridge-walk', how: 'walkto', at: [547, -320] },
  { name: 'night', how: 'night' },
  { name: 'perf', how: 'perf' },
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
        await page.waitForTimeout(s.wait || 2500);         // trees and finished squares (traffic: cars to arrive)
        await shot(page, s.name, dev);
        await page.evaluate(() => window.gameEye.app.setPhoto(null));
      } else if (s.how === 'gantry') {
        // a Road Kit gantry over the freeway near the spot: from the carriageway 70 m before it
        await page.evaluate(([x, z]) => { const A = window.gameEye.app; A.act('play'); A.setPhoto({ tx: x, tz: z, ty: 0, x: x + 1, z: z + 1, y: 200 }); }, s.near);
        await settle(page, s.near[0], s.near[1], 400); await page.waitForTimeout(1500);
        const cam = await page.evaluate(([x, z]) => { const A = window.gameEye.app; let best = null; for (const sq of A.chunks.loaded.values()) for (const it of sq.items || []) if (it.type === 'gantry') { const d = Math.hypot(it.x - x, it.z - z); if (!best || d < best.d) best = { ...it, d }; } if (!best) return null; const h = best.h + Math.PI; return { tx: best.x + Math.cos(h) * 30, tz: best.z + Math.sin(h) * 30, ty: 6, rel: true, x: best.x - Math.cos(h) * 70, z: best.z - Math.sin(h) * 70, y: 10 }; }, s.near);
        if (cam) { await page.evaluate(c => window.gameEye.app.setPhoto(c), cam); await page.waitForTimeout(1500); await shot(page, s.name, dev); } else report.errors.push('no gantry near ' + s.near);
        await page.evaluate(() => window.gameEye.app.setPhoto(null));
      } else if (s.how === 'train') {
        // above and beside the main line's train, looking at its locomotive (framed again just before the picture)
        const frame = () => page.evaluate(() => { const A = window.gameEye.app, T = A.trains.trains[1] || A.trains.trains[0]; let k = T.run.s.findIndex(v => v > T.d); const p = T.run.pts[Math.max(0, k)]; const c = { tx: p[0], tz: p[1], ty: 2, x: p[0] + 34, z: p[1] + 30, y: 22 }; A.act('play'); A.setPhoto(c); return c; });
        const cam = await frame();
        await settle(page, cam.tx, cam.tz, 300); await page.waitForTimeout(3000);
        await frame(); await page.waitForTimeout(600);
        await shot(page, s.name, dev);
        await page.evaluate(() => window.gameEye.app.setPhoto(null));
      } else if (s.how === 'ui') {
        await page.evaluate(a => { const A = window.gameEye.app; A.setPhoto(null); A.act(a); }, s.act);
        await page.waitForSelector(s.sel, { timeout: 30000 }); await page.waitForTimeout(1200);
        await shot(page, s.name, dev);
        await page.keyboard.press('Escape'); await page.waitForTimeout(400);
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
      } else if (s.how === 'out') {
        await page.keyboard.down('Space'); await page.waitForTimeout(3500); await page.keyboard.up('Space');
        await page.keyboard.press('KeyE'); await page.waitForTimeout(1500);
        st.out = await page.evaluate(() => window.gameEye.state());
        await shot(page, s.name, dev);
      } else if (s.how === 'walkto') {
        await page.evaluate(([x, z]) => { const A = window.gameEye.app; A.setPhoto(null); A.goTo(x, z, 'a spot', { foot: true }); }, s.at);
        await page.waitForFunction(() => !window.gameEye.state().travel, null, { timeout: 90000 });
        await page.keyboard.down('KeyW'); await page.waitForTimeout(1800); await page.keyboard.up('KeyW');
        await page.waitForTimeout(1500);
        await shot(page, s.name, dev);
      } else if (s.how === 'perf') {
        // frame time while driving down 5th Avenue from the start for 25 s (phone: the CPU 4× slower, as a phone stand-in)
        const cdp = dev === 'phone' ? await page.context().newCDPSession(page) : null;
        await page.evaluate(() => { const A = window.gameEye.app; A.setPhoto(null); A.act('home'); });
        await page.waitForFunction(() => !window.gameEye.state().travel, null, { timeout: 90000 }); await page.waitForTimeout(3000);
        await page.evaluate(() => { const A = window.gameEye.app; if (!A.car.seated) A.car.session.enter(A.car.vehicles[0], 0); });
        if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await page.evaluate(() => { const F = window.__frames = []; let last = performance.now(); const tick = now => { F.push(now - last); last = now; if (F.length < 100000) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
        await page.keyboard.down('KeyW'); await page.waitForTimeout(25000); await page.keyboard.up('KeyW');
        st.perf = await page.evaluate(() => { const F = window.__frames.slice(5).sort((a, b) => a - b), q = p => +F[Math.min(F.length - 1, Math.floor(F.length * p))].toFixed(1); window.__frames.length = 100000; return { frames: F.length, median: q(0.5), p95: q(0.95), p99: q(0.99), worst: q(1), state: window.gameEye.state() }; });
        console.log(dev, 'perf', JSON.stringify({ ...st.perf, state: undefined }));
        st.stalls = await page.evaluate(() => window.gameEye.app.lag.stalls().slice(-14).map(s => ({ ms: Math.round(s.ms ?? 0), update: Math.round(s.update ?? 0), programs: s.newPrograms?.length || 0, up: (s.geometries || 0) + '/' + (s.textures || 0), notes: (s.notes || []).join(' | ').slice(0, 240) })));
        for (const s of st.stalls) console.log('  stall', JSON.stringify(s));
        if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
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
