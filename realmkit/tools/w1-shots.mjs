// Realm Kit W1 — pictures of a world-first realm: the kinds of place the rebuild is about, found in the realm itself
// (every seed is a different world, so the cameras are placed by what is there, not by fixed coordinates):
//   scarp      a tableland edge (dry country first), from its foot
//   range      the highest summit, from ~7 km (mountains to cross in the distance)
//   canyon     the longest canyon run (or a red-canyon land) from above
//   coast      a stretch of coast, from inland looking out to sea
//   lake       the biggest lake, from its shore
//   tablelake  a lake up on a tableland (the owner's "lake against a cliff" spot kind), if any
//   river      the biggest river, from above its valley
//   dome       the highest ground in a savanna (the owner's "mound" spot kind), if any
//   world      the map view zoomed out over the whole realm
//   node realmkit/tools/w1-shots.mjs    SEED=1 SIZE=32768 TAG=w1 ONLY=scarp,range PHONE=1 QUERY=&q=low
// → test-results/realmkit/w1/shots/<tag>-<seed>-<spot>.jpg. Takes the machine-wide heavy-job lock (browser guard).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../../test-results/realmkit/w1/shots/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1), size = +(process.env.SIZE || 32768);
const tag = (process.env.TAG || 'w1') + (phone ? '-phone' : '') + '-' + seed;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&size=${size}` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000 });
console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's');
const spots = await page.evaluate(() => {
  const R = window.realm, S = R.size, F = R.fields, out = {}, so = R.newSurfaceOut();
  const prov = (x, z) => { R.surfaceAt(x, z, R.heightAt(x, z, 16), 0, so); return so.prov; };
  // a tableland edge: where the caprock step climbs most within 200 m; dry country first
  let best = null;
  for (let j = 1; j < 60; j++) for (let i = 1; i < 60; i++) {
    const x = i * S / 60, z = j * S / 60, t = F.tableAt(x, z, 32);
    if (t.edge > 0.6) continue;
    const gx = F.tableAt(x + 100, z, 32).h - F.tableAt(x - 100, z, 32).h, gz = F.tableAt(x, z + 100, 32).h - F.tableAt(x, z - 100, 32).h, g = Math.hypot(gx, gz);
    if (g < 60 || R.heightAt(x, z, 16) < 5) continue;
    const score = g * (F.rainAt(x, z) < 0.35 ? 2 : 1);
    if (!best || score > best.score) best = { score, x, z, toward: [gx, gz] };
  }
  if (best) out.scarp = { f: { kind: 'scarp', x: best.x, z: best.z, toward: best.toward }, back: 900, lift: 160 };
  const sum = R.features.filter(f => f.kind === 'summit').sort((a, b) => b.y - a.y)[0];
  if (sum) out.range = { f: sum, back: 7000, lift: 700 };
  const can = R.features.find(f => f.kind === 'canyon') || R.features.find(f => f.kind === 'land' && f.province === 'red-canyons');
  if (can) out.canyon = { f: can, back: 900, lift: 450 };
  // a coast: a land point with sea 300 m one way, the camera inland
  coast: for (let k = 0; k < 4000; k++) {
    const x = ((k * 7919.7) % (S * 0.8)) + S * 0.1, z = ((k * 3571.3) % (S * 0.8)) + S * 0.1, h = R.heightAt(x, z, 16);
    if (h < 3 || h > 40) continue;
    for (let a = 0; a < 8; a++) { const dx = Math.cos(a * 0.785), dz = Math.sin(a * 0.785); if (R.heightAt(x + dx * 300, z + dz * 300, 16) < -2) { out.coast = { f: { x, z, y: h, toward: [-dx, -dz] }, back: 1400, lift: 220, ang: Math.atan2(-dx, -dz) }; break coast; } }
  }
  const lakes = R.water.lakes.filter(l => !l.dry).sort((a, b) => b.area - a.area);
  if (lakes[0]) out.lake = { f: { x: lakes[0].x, z: lakes[0].z, y: lakes[0].level }, back: Math.sqrt(lakes[0].area) * 0.9 + 400, lift: 160 };
  const tl = lakes.find(l => l.level > 250 && F.tableAt(l.x, l.z, 64).h > 150);
  if (tl) out.tablelake = { f: { x: tl.x, z: tl.z, y: tl.level }, back: Math.sqrt(tl.area) * 0.8 + 500, lift: 260 };
  const riv = R.features.find(f => f.kind === 'river');
  if (riv) out.river = { f: riv, back: 1600, lift: 380 };
  let dome = null;
  for (let j = 1; j < 80; j++) for (let i = 1; i < 80; i++) { const x = i * S / 80, z = j * S / 80; if (prov(x, z) !== 'savanna') continue; const h = R.heightAt(x, z, 16); if (!dome || h > dome.h) dome = { x, z, h }; }
  if (dome) out.dome = { f: { x: dome.x, z: dome.z, y: dome.h }, back: 1200, lift: 120 };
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
  console.log('shot', k);
}
console.log('errors', errs.length); for (const e of errs.slice(0, 5)) console.log('  ', e);
await browser.close();
