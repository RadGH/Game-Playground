// Realm Kit W3 / S3 — roads, trails and towns in a browser at fixed spots, with numbers.
//   node realmkit/tools/w3-shots.mjs                 desktop 1366 × 860 → test-results/realmkit/w3/
//   PHONE=1 (390 × 844 at 2×), SEED=1, SIZE=32768, ONLY=town,pass (spot names), QUERY=&fresh=1, BASE=http://…/realmkit/
// Spots (found from the realm's own data): town-close (on foot in the biggest town), town-far (its blocks from ~3.4 km), town-above, pass-road (a road
// over a pass, from above it), bridge (the longest bridge, from beside it), ford, trail-forest (on foot on a trail in a
// wood), trail-terraces (a trail climbing the steepest ground), map-town (the map close in on a town), map-roads (the
// map at ~20 m a pixel). Each: the picture, frame times (median / worst over ~2 s), long tasks (> 50 ms) since the last
// spot. Console errors listed at the end. Takes the machine-wide heavy-job lock (Playwright is patched).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const phone = !!process.env.PHONE, tag = phone ? 'phone' : 'desk';
const OUT = fileURLToPath(new URL('../../test-results/realmkit/w3/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const seed = +(process.env.SEED || 1), size = +(process.env.SIZE || 32768);
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
const page = await ctx.newPage();
await page.addInitScript(() => { window.__long = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true }); } catch { /* no long tasks */ } });
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('error ' + m.text().slice(0, 300)); });
const t0 = Date.now();
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&size=${size}&minimap=1` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000 });
const ready = (Date.now() - t0) / 1000;
const info = await page.evaluate(() => ({ T: window.__loadT, gen: window.realm.timings, net: window.realm.net.stats, long: window.__long.splice(0) }));
console.log('ready', ready.toFixed(1), 's · networks', info.gen.networks, 'ms ·', JSON.stringify(info.net.byPreset), info.net.roadKm, 'km roads', info.net.trailKm, 'km trails', info.net.bridges, 'bridges', info.net.fords, 'fords');
console.log('load marks', JSON.stringify(info.T), 'long tasks while loading', info.long.length);
// the spots, from the realm's data
const spots = await page.evaluate(() => {
  const R = window.realm, N = R.net, out = {};
  const big = [...N.towns].sort((a, b) => b.pop - a.pop)[0];
  const at = (r, i) => [r.pts[i * 4], r.pts[i * 4 + 1], r.pts[i * 4 + 2]];
  if (big) out.town = { x: big.x, z: big.z, y: big.level, yaw: big.yaw, id: big.id, preset: big.preset };
  // a road point nearest a pass
  let bp = null;
  for (const f of R.features.filter(f => f.kind === 'pass')) for (const r of N.roads) for (let i = 0; i < r.pts.length / 4; i += 3) { const p = at(r, i), d = Math.hypot(p[0] - f.x, p[1] - f.z); if (!bp || d < bp.d) { const q = at(r, Math.min(r.pts.length / 4 - 1, i + 6)); bp = { d, p, dir: Math.atan2(q[0] - p[0], q[1] - p[1]) }; } }
  if (bp) out.pass = bp;
  const br = [...N.bridges].filter(b => b.kind !== 'stepping').sort((a, b) => b.span - a.span)[0];
  if (br) out.bridge = { a: br.spec.a, b: br.spec.b, y: Math.max(br.spec.ya, br.spec.yb), kind: br.kind, span: br.span };
  const fd = [...N.fords].sort((a, b) => b.width - a.width)[0]; if (fd) out.ford = { at: fd.at, y: fd.surface, tier: fd.tier };
  // a trail point in a wood (trees a hectare from the cover), and the steepest trail climb
  const so = R.newSurfaceOut(); let wood = null, climb = null;
  for (const t of N.trails) for (let i = 2; i < t.pts.length / 4 - 2; i += 4) {
    const p = at(t, i), q = at(t, i + 2);
    R.surfaceAt(p[0] + 8, p[1] + 8, p[2], 0, so);
    if (so.trees > 40 && (!wood || so.trees > wood.t)) wood = { t: so.trees, p, dir: Math.atan2(q[0] - p[0], q[1] - p[1]) };
    const g = Math.abs(q[2] - p[2]) / Math.max(1, Math.hypot(q[0] - p[0], q[1] - p[1]));
    if (!climb || g > climb.g) climb = { g, p, dir: Math.atan2(q[0] - p[0], q[1] - p[1]) };
  }
  // the trail climbing nearest an escarpment (a tableland's terraces), else the steepest climb
  for (const f of R.features.filter(f => f.kind === 'scarp')) for (const t of N.trails) for (let i = 0; i < t.pts.length / 4 - 2; i += 2) {
    const p = at(t, i), q = at(t, i + 2), d = Math.hypot(p[0] - f.x, p[1] - f.z);
    if (d < 1500 && Math.abs(q[2] - p[2]) > 1.5 && (!climb.scarp || d < climb.d)) climb = { scarp: f.id, d, g: Math.abs(q[2] - p[2]) / 20, p, dir: Math.atan2(q[0] - p[0], q[1] - p[1]) };
  }
  if (wood) out.wood = wood; if (climb) out.climb = climb;
  return out;
});
console.log('spots', JSON.stringify(spots));
async function settle(extra = 1500, until = null) {
  for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled !== false && window.realmkit.ground.settled)) break; await page.waitForTimeout(400); }
  if (until) for (let k = 0; k < 80; k++) { if (await page.evaluate(until)) break; await page.waitForTimeout(400); }
  await page.waitForTimeout(extra);
}
async function frames(ms = 2000) {
  return page.evaluate(ms => new Promise(res => { const ts = []; let last = performance.now(); const t1 = last + ms; const f = t => { ts.push(t - last); last = t; if (t < t1) requestAnimationFrame(f); else { ts.sort((a, b) => a - b); res({ med: +ts[ts.length >> 1].toFixed(1), worst: +ts[ts.length - 1].toFixed(1), long: window.__long.splice(0) }); } }; requestAnimationFrame(f); }), ms);
}
const rows = [];
async function shot(name, fn, until = null) {
  if (ONLY && !ONLY.includes(name)) return;
  await page.evaluate(() => window.__long.splice(0));
  await page.evaluate(fn);
  await settle(1800, until);
  const f = await frames();
  const st = await page.evaluate(() => ({ towns: { ...window.realmkit.towns.stats } }));
  await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 85 });
  rows.push({ name, ...f, towns: st.towns });
  console.log(name, JSON.stringify(f), JSON.stringify(st.towns));
}
const fly = (x, y, z, yaw, pitch) => `(() => { const k = window.realmkit; if (k.maps?.full.isOpen) k.closeMap(); k.setView('fly'); k.camera.position.set(${x}, ${y}, ${z}); k.ctl.fly.yaw = ${yaw}; k.ctl.fly.pitch = ${pitch}; })()`;
const T = spots.town;
if (T) {
  // on foot at the town's main gate side, looking in
  await shot('town-close', `(() => { const k = window.realmkit; k.setView('walk', [${T.x} + Math.cos(${T.yaw}) * -70, ${T.z} - Math.sin(${T.yaw}) * -70]); const W = k.ctl.walker; W.yaw = W.camYaw = Math.atan2(-(${T.x} - W.x), -(${T.z} - W.z)); W.camPitch = -0.12; W.camDist = 9; })()`,
    `() => window.realmkit.towns.stats.near > 0 && !window.realmkit.towns.stats.building`);
  await shot('town-far', fly(T.x - 2400, T.y + 420, T.z + 2400, -0.785, -0.17));
  await shot('town-above', fly(T.x - 260, T.y + 230, T.z + 260, -0.785, -0.62), `() => window.realmkit.towns.stats.near > 0 && !window.realmkit.towns.stats.building`);
}
if (spots.pass) { const p = spots.pass; await shot('pass-road', fly(p.p[0] - Math.sin(p.dir) * 420, p.p[2] + 260, p.p[1] - Math.cos(p.dir) * 420, p.dir + Math.PI, -0.45)); }
if (spots.bridge) {
  const b = spots.bridge, mx = (b.a[0] + b.b[0]) / 2, mz = (b.a[1] + b.b[1]) / 2, dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, back = Math.max(40, b.span * 0.9);
  await shot('bridge', fly(mx + nx * back * 1.3, b.y + 28 + back * 0.6, mz + nz * back * 1.3, Math.atan2(nx, nz), -0.55), `() => window.realmkit.towns.stats.bridges > 0 && !window.realmkit.towns.stats.building`);
}
if (spots.ford) { const f = spots.ford; await shot('ford', fly(f.at[0] - 45, f.y + 22, f.at[1] + 45, -0.785, -0.42)); }
if (spots.wood) { const w = spots.wood; await shot('trail-forest', `(() => { const k = window.realmkit; k.setView('walk', [${w.p[0]}, ${w.p[1]}]); const W = k.ctl.walker; W.yaw = W.camYaw = ${w.dir} + Math.PI; W.camPitch = -0.1; W.camDist = 6; })()`); }
if (spots.climb) { const c = spots.climb; await shot('trail-terraces', fly(c.p[0] - Math.sin(c.dir) * 260, c.p[2] + 140, c.p[1] - Math.cos(c.dir) * 260, c.dir + Math.PI, -0.35)); }
if (T) {
  await shot('map-town', `(() => { const k = window.realmkit; k.setView('top'); k.maps.full.go({ x: ${T.x}, z: ${T.z}, mpp: 1.6 }); })()`);
  await shot('map-roads', `(() => { const k = window.realmkit; k.setView('top'); k.maps.full.go({ x: ${T.x}, z: ${T.z}, mpp: 18 }); })()`);
  await shot('map-world', `(() => { const k = window.realmkit; k.setView('top'); k.maps.full.world(); })()`);
}
writeFileSync(`${OUT}${tag}-numbers.json`, JSON.stringify({ seed, size, ready, gen: info.gen, net: info.net, load: info.T, rows, errors: errs }, null, 1));
console.log('console errors', errs.length); for (const e of errs) console.log('  ', e);
await browser.close();
