// Realm Kit W1b — far views judged against the owner's wishes, found in each realm (every seed is its own world):
//   rangeplain  the longest range seen from an open plain 8–16 km away, low over the ground ("mountains to cross in
//               the distance", "some regions you can see far into")
//   delta       a delta at a big mouth, from over the sea looking back up the river
//   bigriver    the biggest boat river, from above its floodplain
//   border      a huge biome border (where two big provinces meet across the steepest change), from 4 km
//   world       the map view over the whole realm
//   node realmkit/tools/w1b-shots.mjs    SEED=1 SIZE=32768 TAG=after ONLY=delta PHONE=1 QUERY=&fresh=1
// → test-results/realmkit/w1b/shots/<tag>-<seed>-<spot>.jpg. Takes the machine-wide heavy-job lock (browser guard).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../../test-results/realmkit/w1b/shots/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1), size = +(process.env.SIZE || 32768);
const tag = (process.env.TAG || 'w1b') + (phone ? '-phone' : '') + '-' + seed;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&size=${size}` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's');
const spots = await page.evaluate(() => {
  const R = window.realm, S = R.size, F = R.fields, out = {}, so = R.newSurfaceOut();
  const H = (x, z) => R.heightAt(x, z, 32);
  // the range: its highest mass point; the plain: the flattest open low ground 8–16 km from it, facing it
  let M = null;
  for (let j = 2; j < 62; j++) for (let i = 2; i < 62; i++) { const x = i * S / 64, z = j * S / 64, m = F.massAt(x, z); if (!M || m > M.m) M = { x, z, m }; }
  if (M && M.m > 400) {
    let P = null;
    for (let j = 1; j < 64; j++) for (let i = 1; i < 64; i++) {
      const x = i * S / 64, z = j * S / 64, d = Math.hypot(x - M.x, z - M.z); if (d < 8000 || d > 16000) continue;
      const h = H(x, z); if (h < 2 || h > 600) continue;
      let rough = 0; for (const [a, b] of [[300, 0], [-300, 0], [0, 300], [0, -300]]) rough += Math.abs(H(x + a, z + b) - h);
      // the range in sight: nothing between stands above the line from the eye (150 m up) to half the range's height
      let blocked = false; const top = H(M.x, M.z) * 0.5; for (let t = 0.05; t < 0.85 && !blocked; t += 0.05) { const y = h + 150 + (top - h - 150) * t; if (H(x + (M.x - x) * t, z + (M.z - z) * t) > y) blocked = true; }
      if (blocked) continue;
      if (!P || rough < P.rough) P = { x, z, h, rough, d };
    }
    if (P) out.rangeplain = { f: { x: M.x, z: M.z, y: P.h }, back: P.d, lift: 150, ang: Math.atan2(P.x - M.x, P.z - M.z) };
  }
  const D = R.world.deltas?.[0];
  if (D) out.delta = { f: { x: D.x, z: D.z, y: 0 }, back: D.r * 2.6, lift: D.r * 0.9, ang: Math.atan2(D.dir[0], D.dir[1]) };
  const riv = R.features.filter(f => f.kind === 'river').sort((a, b) => (b.trunk >= 0) - (a.trunk >= 0) || b.size - a.size)[0];
  if (riv) out.bigriver = { f: riv, back: 2200, lift: 650 };
  // a biome border: two provinces meeting where the ground changes most across ~600 m
  let B = null;
  for (let j = 2; j < 78; j++) for (let i = 2; i < 78; i++) {
    const x = i * S / 80, z = j * S / 80, h = H(x, z); if (h < 2) continue;
    R.surfaceAt(x, z, h, 0, so); const p0 = so.prov;
    for (const [dx, dz] of [[600, 0], [0, 600]]) {
      const h2 = H(x + dx, z + dz); if (h2 < 2) continue;
      R.surfaceAt(x + dx, z + dz, h2, 0, so); if (so.prov === p0) continue;
      const sc = Math.abs(h2 - h); if (!B || sc > B.sc) B = { sc, x: x + dx / 2, z: z + dz / 2, y: (h + h2) / 2, ang: Math.atan2(dz, dx) + (h2 > h ? 0 : Math.PI) };
    }
  }
  if (B) out.border = { f: { x: B.x, z: B.z, y: B.y }, back: 4200, lift: 900, ang: B.ang + Math.PI * 0.5 };
  out.world = { top: true };
  return out;
});
console.log('spots', Object.keys(spots).join(' '));
for (const [k, s] of Object.entries(spots)) {
  if (only && !only.includes(k)) continue;
  await page.evaluate(s => {
    const K = window.realmkit;
    if (s.top) { K.setView('top'); const c = K.ctl; if (c.top) { c.top.x = window.realm.size / 2; c.top.z = window.realm.size / 2; c.top.alt = window.realm.size * 1.25; } return; }
    K.flyTo(s.f, { back: s.back, lift: s.lift, ang: s.ang ?? null });
  }, s);
  await page.waitForTimeout(800);
  for (let i = 0; i < 60; i++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(500); }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}${tag}-${k}.jpg`, type: 'jpeg', quality: 82 });
  console.log('shot', k, JSON.stringify(s.f || {}));
}
console.log('errors', errs.length); for (const e of errs.slice(0, 5)) console.log('  ', e);
await browser.close();
