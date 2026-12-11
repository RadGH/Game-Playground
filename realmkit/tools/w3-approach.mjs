// Realm Kit W3 / S3 — flying in toward the biggest town (3.2 km → 150 m over 25 s) while its House Kit pieces are put
// together: frame times (median, over 33 / 50 ms, worst) and the towns' own step times. PHONE=1, THROTTLE=4 (a 4× slower
// main thread). node realmkit/tools/w3-approach.mjs  (takes the heavy-job lock)
import { chromium } from 'playwright';
const phone = !!process.env.PHONE;
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
if (process.env.THROTTLE) { const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE }); }
await p.goto('http://localhost:8401/realmkit/?seed=1&size=32768');
await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000 });
const r = await p.evaluate(() => new Promise(res => {
  const k = window.realmkit, t = [...window.realm.net.towns].sort((a, b) => b.pop - a.pop)[0];
  k.setView('fly'); const d0 = 3200, yaw = -0.785; k.ctl.fly.yaw = yaw; k.ctl.fly.pitch = -0.12;
  k.lag.t0 = performance.now(); const st = { frames: [], notes: [] }; let last = performance.now(), t0 = last;
  const step = now => {
    const dt = now - last; last = now; st.frames.push(dt);
    const f = Math.min(1, (now - t0) / 25000), d = d0 * (1 - f) + 150;
    k.camera.position.set(t.x - d * 0.707, t.level + 60 + d * 0.04, t.z + d * 0.707);
    if (now - t0 < 27000) requestAnimationFrame(step); else { res({ frames: st.frames, towns: { ...k.towns.stats }, stalls: k.lag.stalls().filter(x => x.ms > 50 && !x.gap).slice(-8) }); }
  };
  requestAnimationFrame(step);
}));
const f = r.frames.slice(5).sort((a, b) => a - b);
console.log('frames', f.length, 'median', f[f.length >> 1].toFixed(1), 'over 33', f.filter(x => x > 33).length, 'over 50', f.filter(x => x > 50).length, 'worst', f[f.length - 1].toFixed(0), JSON.stringify(r.towns), 'errors', errs.length);
for (const x of r.stalls || []) console.log('  stall', JSON.stringify(x).slice(0, 400));
await b.close();
