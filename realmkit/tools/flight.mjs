// Realm Kit — a continuous flight (W held in god view) with a check of every frame: is any ground missing in view (a
// hole in the drawn pieces), how long was the frame, and which part of the frame took the time.
//   node realmkit/tools/flight.mjs ["?query"] [seconds]     PHONE=1 phone-sized (Low quality, like a phone);
//   AT=x,z start over that spot; THROTTLE=4 runs the page's main thread 4× slower (closer to a phone)
// Prints: frames, frames with missing ground, frames over 50 ms, the worst frames with their parts (ms).
// Takes the machine-wide heavy-job lock (the browser guard).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../../test-results/realmkit/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, tag = process.env.TAG || (phone ? 'phone' : 'desk'), secs = +(process.argv[3] || 20);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 3 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + (process.argv[2] || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 240000 });
await page.waitForTimeout(2000);
// start low over one corner of the realm, looking across it
// AT=x,z starts there instead (e.g. over a meadow, to time the grass and rocks)
await page.evaluate((at) => {
  const K = window.realmkit, S = K.realm.size, x = at ? at[0] : S * 0.15, z = at ? at[1] : S * 0.85;
  K.setView('fly'); K.ctl.setMode('fly', [x, z]);
  K.camera.position.set(x, Math.max(0, K.realm.heightAt(x, z, 32)) + +(new URLSearchParams(location.search).get('alt') || 350), z);
  K.ctl.fly.yaw = -Math.PI * 0.75 + Math.PI; K.ctl.fly.pitch = -0.2;
}, process.env.AT ? process.env.AT.split(',').map(Number) : null);
await page.waitForFunction(() => window.realmkit.settled, null, { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(1500);
// time each part of the frame, and after each frame check the drawn pieces cover the ground in view
await page.evaluate(() => {
  const K = window.realmkit, parts = {};
  for (const [name, o] of [['ground', K.ground], ['water', K.waterNear], ['trees', K.trees], ['shadows', K.shadows], ...(K.detail ? [['detail', K.detail]] : []), ...(K.wildlife ? [['wildlife', K.wildlife]] : [])]) {
    const f = o.update.bind(o); o.update = (...a) => { const t0 = performance.now(); const r = f(...a); parts[name] = (parts[name] || 0) + performance.now() - t0; return r; };
  }
  const rf = K.renderer.render.bind(K.renderer); K.renderer.render = (s, c) => { const t0 = performance.now(); rf(s, c); parts.render = (parts.render || 0) + performance.now() - t0; };
  const rec = window.__flight = { frames: [], on: true };
  let last = performance.now();
  const DIST = [15, 40, 100, 250, 600, 1500, 3500, 8000, 16000], ANG = [-0.6, -0.3, 0, 0.3, 0.6];
  const tick = t => {
    if (!rec.on) return; requestAnimationFrame(tick);
    const boxes = []; for (const m of K.ground.group.children) if (m.visible) boxes.push([m.position.x, m.position.z, m.geometry.boundingBox.max.x]);
    const c = K.camera.position, yaw = K.ctl.fly.yaw; let holes = 0;
    for (const d of DIST) for (const a of ANG) {
      const x = c.x - Math.sin(yaw + a) * d, z = c.z - Math.cos(yaw + a) * d;
      if (!boxes.some(b => x >= b[0] && x < b[0] + b[2] && z >= b[1] && z < b[1] + b[2])) holes++;
    }
    rec.frames.push({ at: rec.frames.length, gap: t - last, holes, drawn: boxes.length, built: K.ground.stats.built, parts: { ...parts } });
    for (const k in parts) parts[k] = 0;
    last = t;
  };
  requestAnimationFrame(tick);
});
if (process.env.THROTTLE) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE }); }
await page.keyboard.down('w');
const t0 = Date.now();
let shots = 0;
while (Date.now() - t0 < secs * 1000) {
  await page.waitForTimeout(250);
  const bad = await page.evaluate(() => { const f = window.__flight.frames; return f.length && f.at(-1).holes > 0; });
  if (bad && shots < 3) { await page.screenshot({ path: `${OUT}${tag}-flight-hole${shots}.jpg`, type: 'jpeg', quality: 70 }); shots++; }
}
await page.keyboard.up('w');
const r = await page.evaluate(() => { window.__flight.on = false; return window.__flight.frames.slice(1); });
const holes = r.filter(f => f.holes > 0), slow = r.filter(f => f.gap > 50);
const gaps = r.map(f => f.gap).sort((a, b) => a - b);
console.log(`frames ${r.length}  missing ground ${holes.length}  over 50 ms ${slow.length}  median ${gaps[gaps.length >> 1].toFixed(1)} ms  worst ${gaps.at(-1).toFixed(0)} ms  pieces kept ${r.at(-1).built}`);
for (const f of [...r].sort((a, b) => b.gap - a.gap).slice(0, 6)) console.log('  slow', f.gap.toFixed(0), 'ms at frame', f.at, JSON.stringify(Object.fromEntries(Object.entries(f.parts).map(([k, v]) => [k, +v.toFixed(1)]))));
for (const f of holes.slice(0, 5)) console.log('  hole', f.holes, 'of 45 samples, drawn', f.drawn, 'kept', f.built);
console.log('errors', errs.length); for (const e of errs.slice(0, 10)) console.log('  ', e);
await browser.close();
