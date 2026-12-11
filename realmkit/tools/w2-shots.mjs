// Realm Kit W2 — the water at the same spots every run (before / after the water rebuild), found in the realm itself:
//   lakelow      the biggest lake from its shore, low (40 m up)
//   lakehigh     the biggest lake from 3 km away, 1.4 km up
//   mouth        the biggest river mouth on the sea, from over the sea looking up the river
//   confluence   the biggest join of two rivers, from 450 m
//   fall         the biggest waterfall (drop × width), from in front
//   fall2        the second biggest
//   coastnoon    a coast at midday (time 12)
//   coastsunset  the same coast at sunset (time 18.6)
//   riverfar     the biggest river from 6 km, 900 m up
//   approach1-3  flying in toward a lake shore: 900 m, 250 m, 40 m out, low (no wall of water, no lid)
//   loading      a river 300 ms after jumping to it (no dry bed while the ground loads)
//   node realmkit/tools/w2-shots.mjs    SEED=1 TAG=after ONLY=fall,mouth PHONE=1 QUERY=&quality=low
// → test-results/realmkit/w2/<tag>[-phone]-<seed>-<spot>.jpg (+ frame times in <tag>…-frames.json).
// Takes the machine-wide heavy-job lock (browser guard).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../../test-results/realmkit/w2/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1), size = +(process.env.SIZE || 32768);
const tag = (process.env.TAG || 'w2') + (phone ? '-phone' : '') + '-' + seed;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&size=${size}&time=11` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's');
const spots = await page.evaluate(() => {
  const R = window.realm, W = R.water, out = {};
  const ang = (dx, dz) => Math.atan2(dx, dz);
  const lk = W.lakes.filter(l => !l.dry).sort((a, b) => b.area - a.area)[0];
  if (lk) {
    // a shore point: the outline vertex furthest from the lake's middle, the camera outside it looking in
    // (the outline point with the lowest ground 400 m outward: an open shore, not a cliff)
    let best = null; for (let i = 0; i < lk.ring.length; i += 3) { const [x, z] = lk.ring[i], a0 = ang(x - lk.x, z - lk.z), d = Math.hypot(x - lk.x, z - lk.z); const g = R.heightAt(x + Math.sin(a0) * 400, z + Math.cos(a0) * 400, 32) + R.heightAt(x + Math.sin(a0) * 150, z + Math.cos(a0) * 150, 32); if (!best || g < best.g) best = { x, z, d, g }; }
    const a = ang(best.x - lk.x, best.z - lk.z);
    out.lakelow = { f: { x: best.x - Math.sin(a) * 150, z: best.z - Math.cos(a) * 150, y: lk.level }, back: 320, lift: 40, ang: a };
    out.lakehigh = { f: { x: lk.x, z: lk.z, y: lk.level }, back: 3000, lift: 1400, ang: a };
    for (const [k, b] of [['approach1', 900], ['approach2', 250], ['approach3', 40]]) out[k] = { f: { x: best.x - Math.sin(a) * 120, z: best.z - Math.cos(a) * 120, y: lk.level }, back: b + 120, lift: 6 + b * 0.06, ang: a };
  }
  const wet = W.rivers.filter(r => r.wet);
  const mouth = wet.filter(r => r.end === 'sea').sort((a, b) => b.pts.at(-1).w - a.pts.at(-1).w)[0];
  if (mouth) { const p = mouth.pts.at(-1), q = mouth.pts.at(-6) || mouth.pts[0]; const a = ang(p.x - q.x, p.z - q.z); out.mouth = { f: { x: p.x, z: p.z, y: 0 }, back: 900, lift: 220, ang: a }; out.coastnoon = { f: { x: p.x, z: p.z, y: 0 }, back: 2600, lift: 300, ang: a + 0.5, time: 12 }; /* from over the sea: the coast and the mouth */ out.coastsunset = { ...out.coastnoon, time: 18.6 }; }
  const join = wet.filter(r => r.end === 'join').sort((a, b) => b.pts.at(-1).w - a.pts.at(-1).w)[0];
  if (join) { const p = join.pts.at(-1), q = join.pts.at(-4) || join.pts[0]; const a = ang(q.x - p.x, q.z - p.z) + 0.7; out.confluence = { f: { x: p.x, z: p.z, y: p.y }, back: 450, lift: 120, ang: a }; }
  const falls = W.falls.slice().sort((a, b) => b.h * Math.sqrt(b.w) - a.h * Math.sqrt(a.w));
  falls.slice(0, 2).forEach((f, i) => { const a = ang(f.dir[0], f.dir[1]); out['fall' + (i ? i + 1 : '')] = { f: { x: f.x, z: f.z, y: (f.top + f.bottom) / 2 }, back: Math.max(220, f.h * 1.6), lift: 0, ang: a, abs: f.top + 10 }; });
  const big = wet.slice().sort((a, b) => b.pts.reduce((m, p) => Math.max(m, p.w), 0) - a.pts.reduce((m, p) => Math.max(m, p.w), 0))[0];
  if (big) { const p = big.pts[Math.floor(big.pts.length * 0.5)]; out.riverfar = { f: { x: p.x, z: p.z, y: p.y }, back: 6000, lift: 900, ang: 0.6 }; }
  const far = wet.filter(r => r.pts.length > 20).sort((a, b) => b.pts.length - a.pts.length)[1] || big;
  if (far) { const p = far.pts[Math.floor(far.pts.length * 0.3)]; out.loading = { f: { x: p.x, z: p.z, y: p.y }, back: 260, lift: 70, ang: 2.2, now: true }; }
  return out;
});
console.log('spots', Object.keys(spots).join(' '));
const frames = {};
for (const [k, s] of Object.entries(spots)) {
  if (only && !only.includes(k)) continue;
  await page.evaluate(s => {
    const K = window.realmkit;
    K.sky.setTime(s.time ?? 11, { haze: 1 });
    K.flyTo(s.f, { back: s.back, lift: s.lift, ang: s.ang ?? null });
    if (s.abs != null) { K.camera.position.y = Math.max(K.camera.position.y, s.abs); K.ctl.fly.pitch = -Math.atan2(K.camera.position.y - s.f.y, s.back) * 0.9; }
  }, s);
  if (s.now) { await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}${tag}-${k}.jpg`, type: 'jpeg', quality: 82 }); console.log('shot', k, '(at once)'); }
  else {
    await page.waitForTimeout(800);
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => window.realmkit.settled && !window.realmkit.waterNear?.building)) break; await page.waitForTimeout(500); }
    await page.waitForTimeout(1500);
    frames[k] = await page.evaluate(() => new Promise(res => { const ts = []; let last = performance.now(); const f = t => { ts.push(t - last); last = t; if (ts.length < 61) requestAnimationFrame(f); else { ts.shift(); ts.sort((a, b) => a - b); res({ median: +ts[30].toFixed(1), p90: +ts[54].toFixed(1) }); } }; requestAnimationFrame(f); }));
    await page.screenshot({ path: `${OUT}${tag}-${k}.jpg`, type: 'jpeg', quality: 82 });
    console.log('shot', k, JSON.stringify(frames[k]));
  }
}
writeFileSync(`${OUT}${tag}-frames.json`, JSON.stringify({ frames, errors: errs }, null, 1));
console.log('errors', errs.length); for (const e of errs.slice(0, 5)) console.log('  ', e);
await browser.close();
