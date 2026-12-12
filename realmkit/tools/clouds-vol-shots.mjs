// Realm Kit — volumetric clouds (2026-12-12): the same camera spots every run, before / after (seed 1 by default):
//   valley     a valley 9 km from the highest summit, looking up at it (clouds round its shoulders)
//   distant    the owner's view: a far mountain (18 km) seen from 450 m over the ground, at the cloud's own height
//   above      from 1.6 km over the cloud base, looking across the sea of cloud toward the summit
//   inside     at the cloud's height, flying level toward the summit; through / through-out: in a cloud bank and just past it
//   storm      Storm picked: from the valley, and low over the land (storm-high)
//   dusk       Cloudy at 18:40 from the valley (+ dusk-above); sunset 17:45 (+ sunset-above);   night   Cloudy at 23:00 from the valley
//   frames     median frame time (render + read back, 60 frames after 20; 'off' = the clouds hidden) at valley, distant, above, inside, storm — per cloud
//              quality (desktop: medium + high; phone: low)
//   node realmkit/tools/clouds-vol-shots.mjs     PHONE=1 (390 × 844, Low) TAG=before|after ONLY=a,b SEED=1
// → realmkit/shots/clouds-vol/<tag>[-phone]-<spot>.jpg + <tag>[-phone]-info.json. Takes the heavy-job lock (Playwright).
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/clouds-vol/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1);
const tag = (process.env.TAG || 'after') + (phone ? '-phone' : '');
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const want = k => !only || only.includes(k);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&time=15&day=0&clock=0&wx=cloudy&fauna=0` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
const settle = async (ms = 1800) => {
  await page.waitForTimeout(700);
  for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled && !window.realmkit.clouds.building)) break; await page.waitForTimeout(400); }
  await page.waitForTimeout(ms);
};
const info = { seed, phone, spots: {}, frames: {}, errors: errs };
const camAt = (p, t) => page.evaluate(([p, t]) => {
  const K = window.realmkit; if (K.ctl.mode !== 'fly') K.setView('fly');
  K.camera.position.set(...p); K.ctl.fly.yaw = Math.atan2(-(t[0] - p[0]), -(t[2] - p[2])); K.ctl.fly.pitch = Math.atan2(t[1] - p[1], Math.hypot(t[0] - p[0], t[2] - p[2]));
}, [p, t]);
const wx = (mode, h) => page.evaluate(([m, h]) => { const W = window.realmkit.weather; W.setMode(m); W.setTime(h); }, [mode, h]);
const shot = async (name, extra = {}) => { await settle(); await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 86 }); info.spots[name] = { ...extra, cam: await page.evaluate(() => window.realmkit.camera.position.toArray().map(Math.round)) }; console.log('shot', name); };
const frameMs = () => page.evaluate(async () => {
  const K = window.realmkit, gl = K.renderer.getContext(), px = new Uint8Array(4), ms = [];
  for (let i = 0; i < 20; i++) { K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); await new Promise(r => requestAnimationFrame(r)); }
  for (let i = 0; i < 60; i++) { const t0 = performance.now(); K.shadows.update(K.camera); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t0); await new Promise(r => requestAnimationFrame(r)); }
  ms.sort((a, b) => a - b);
  // the GPU's own time for a whole frame (timer queries, where the browser has them)
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), g = [];
  if (ext) for (let i = 0; i < 30; i++) {
    const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); K.renderer.render(K.scene, K.camera); gl.endQuery(ext.TIME_ELAPSED_EXT);
    for (let k = 0; k < 20 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await new Promise(r => requestAnimationFrame(r));
    if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(ext.GPU_DISJOINT_EXT)) g.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
    gl.deleteQuery(q);
  }
  g.sort((a, b) => a - b);
  return { median: +ms[30].toFixed(2), p90: +ms[54].toFixed(2), gpu: g.length ? +g[g.length >> 1].toFixed(2) : null };
});
const QS = phone ? ['low'] : ['medium', 'high'];
const setQ = q => page.evaluate(q => { const b = document.querySelector(`#cloudq [data-cq="${q}"]`); if (b) b.click(); else window.realmkit.clouds.setQuality(q); }, q);
const frames = async name => {
  if (!process.env.NOFRAMES) { await page.evaluate(() => window.realmkit.clouds.meshes.forEach(m => { m.userData.v = m.visible; m.visible = false; })); info.frames[name + '-off'] = await frameMs(); await page.evaluate(() => window.realmkit.clouds.meshes.forEach(m => { m.visible = m.userData.v; })); }
  if (process.env.NOFRAMES) return;
  for (const q of QS) { await setQ(q); await page.waitForTimeout(600); info.frames[name + '-' + q] = await frameMs(); } await setQ(QS[0]); };

const P = await page.evaluate(() => {
  const R = window.realm, F = R.features;
  const top = F.filter(f => f.kind === 'summit').sort((a, b) => b.y - a.y)[0];
  let valley = null;
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = top.x + Math.cos(a) * 9000, z = top.z + Math.sin(a) * 9000; const g = R.groundAt(x, z); if (g > 2 && (!valley || g < valley.g)) valley = { x, z, g, a }; }
  // the distant view: 18 km out on the same side, 450 m over the ground
  const dx = top.x + Math.cos(valley.a) * 18000, dz = top.z + Math.sin(valley.a) * 18000;
  const far = { x: dx, z: dz, g: Math.max(0, R.groundAt(dx, dz)) };
  return { top: { x: top.x, z: top.z, y: top.y }, valley, far, deck: window.realmkit.clouds.deckY };
});
info.places = P;
console.log('places', JSON.stringify(P));
const T = P.top, V = P.valley, D = P.deck;
const valleyCam = () => camAt([V.x, V.g + 30, V.z], [T.x, T.y * 0.75, T.z]);
if (want('valley')) { await wx('cloudy', 15); await valleyCam(); await shot('valley', { summit: T.y, deck: D }); await frames('valley'); }
if (want('distant')) { await wx('cloudy', 15); await camAt([P.far.x, P.far.g + 450, P.far.z], [T.x, D + 200, T.z]); await shot('distant'); await frames('distant'); }
if (want('above')) {
  const a = V.a, x = T.x + Math.cos(a) * 11000, z = T.z + Math.sin(a) * 11000;
  await wx('cloudy', 15); await camAt([x, D + 1600, z], [T.x, D, T.z]); await shot('above'); await frames('above');
}
if (want('inside')) {
  const a = V.a, x = T.x + Math.cos(a) * 12000, z = T.z + Math.sin(a) * 12000;
  await wx('cloudy', 15); await camAt([x, D + 250, z], [T.x, D + 250, T.z]); await shot('inside'); await frames('inside');
}
// flying through a cloud bank on the same line (9.5 km out: in it; 8.5 km: just through it, the range under its base)
for (const [name, r] of [['through', 9500], ['through-out', 8500]]) if (want(name)) { const a = V.a; await wx('cloudy', 15); await camAt([T.x + Math.cos(a) * r, D + 250, T.z + Math.sin(a) * r], [T.x, D + 250, T.z]); await shot(name); }
if (want('storm')) { await wx('storm', 14); await valleyCam(); await shot('storm'); await frames('storm'); }
if (want('storm-high')) { await wx('storm', 14); await camAt([V.x, V.g + 700, V.z], [T.x, T.y * 0.6, T.z]); await shot('storm-high'); }
if (want('dusk')) { await wx('cloudy', 18.65); await valleyCam(); await shot('dusk'); }
if (want('dusk-above')) { const a = V.a, x = T.x + Math.cos(a) * 11000, z = T.z + Math.sin(a) * 11000; await wx('cloudy', 18.65); await camAt([x, D + 1600, z], [T.x, D, T.z]); await shot('dusk-above'); }
if (want('sunset')) { await wx('cloudy', 17.75); await valleyCam(); await shot('sunset'); }
if (want('sunset-above')) { const a = V.a, x = T.x + Math.cos(a) * 11000, z = T.z + Math.sin(a) * 11000; await wx('cloudy', 17.75); await camAt([x, D + 1600, z], [T.x, D, T.z]); await shot('sunset-above'); }
if (want('night')) { await wx('cloudy', 23); await valleyCam(); await shot('night'); }
// (merged into the run's earlier file: a run of a few spots keeps the others)
let old = {}; try { old = JSON.parse(readFileSync(`${OUT}${tag}-info.json`, 'utf8')); } catch { /* first run */ }
writeFileSync(`${OUT}${tag}-info.json`, JSON.stringify({ ...old, ...info, spots: { ...old.spots, ...info.spots }, frames: { ...old.frames, ...info.frames } }, null, 1));
console.log('errors', errs.length, errs.slice(0, 5));
console.log('frames', JSON.stringify(info.frames));
await browser.close();
