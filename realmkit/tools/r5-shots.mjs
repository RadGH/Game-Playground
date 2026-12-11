// Realm Kit R5 (2026-12-11) — the owner's four reports, same places every run (seed 1 by default):
//   harbour-high / harbour-boat     the biggest harbour from above, and from a boat on it looking out to sea (stripes?)
//   rock-near / rock-mid / rock-far the same steep mountain face from 45 m, 260 m and 1.2 km (tiled rock?)
//   menu / report                   the ☰ menu and the Report a bug window over the game (does it cover the HUD?)
//   frames                          median frame time (render + read back, 30 frames) at harbour-high and rock-mid
//   node realmkit/tools/r5-shots.mjs     PHONE=1 TAG=before|after ONLY=harbour-high,rock-mid
// → realmkit/shots/r5/<tag>[-phone]-<spot>.jpg + <tag>[-phone]-info.json (console errors, frame times, places).
// Takes the machine-wide heavy-job lock (Playwright guard).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/r5/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1);
const tag = (process.env.TAG || 'after') + (phone ? '-phone' : '');
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const want = k => !only || only.includes(k);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&time=${process.env.TIME || 15}&day=0&clock=0&wx=clear&fauna=0` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
const settle = async (ms = 1500) => {
  for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(400); }
  await page.waitForTimeout(ms);
};
const info = { seed, phone, spots: {}, frames: {}, errors: errs };
const camAt = (p, t) => page.evaluate(([p, t]) => {
  const K = window.realmkit; if (K.ctl.mode !== 'fly') K.setView('fly');
  K.camera.position.set(...p); K.ctl.fly.yaw = Math.atan2(-(t[0] - p[0]), -(t[2] - p[2])); K.ctl.fly.pitch = Math.atan2(t[1] - p[1], Math.hypot(t[0] - p[0], t[2] - p[2]));
}, [p, t]);
const shot = async (name, extra = {}) => { await settle(); await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 85 }); info.spots[name] = { ...extra, cam: await page.evaluate(() => window.realmkit.camera.position.toArray().map(Math.round)) }; console.log('shot', name); };
const frameMs = () => page.evaluate(async () => {
  const K = window.realmkit, gl = K.renderer.getContext(), px = new Uint8Array(4), ms = [];
  for (let i = 0; i < 30; i++) { const t0 = performance.now(); K.shadows.update(K.camera); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t0); await new Promise(r => requestAnimationFrame(r)); }
  ms.sort((a, b) => a - b); return { median: +ms[15].toFixed(2), p90: +ms[27].toFixed(2) };
});

const spots = await page.evaluate(() => {
  const R = window.realm, F = R.features;
  const harb = F.filter(f => f.kind === 'harbour').sort((a, b) => b.size - a.size)[0] || null;
  // out to sea from the harbour: the direction whose ground drops lowest 500 m out
  let sea = null;
  if (harb) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = harb.x + Math.cos(a) * 500, z = harb.z + Math.sin(a) * 500, g = R.groundAt(x, z); if (!sea || g < sea.g) sea = { a, g }; }
  // a steep rock face on the highest summits: 50-70° slope, facing roughly toward the afternoon sun's side
  let face = null;
  for (const s of F.filter(f => f.kind === 'summit').sort((a, b) => b.y - a.y).slice(0, 6)) {
    for (let r = 150; r < 1500 && !face; r += 60) for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, e = 3;
      const gx = (R.groundAt(x + e, z) - R.groundAt(x - e, z)) / (2 * e), gz = (R.groundAt(x, z + e) - R.groundAt(x, z - e)) / (2 * e), sl = Math.hypot(gx, gz);
      if (sl > 1.1 && sl < 2.6 && R.groundAt(x, z) > 300) { face = { x, z, y: R.groundAt(x, z), nx: -gx / sl, nz: -gz / sl, slope: +sl.toFixed(2), summit: s.id }; break; }
    }
    if (face) break;
  }
  return { harb, sea, face };
});
info.places = spots;
console.log('places', JSON.stringify(spots));

if (spots.harb) {
  const h = spots.harb, A = spots.sea.a;
  if (want('harbour-high')) {
    await camAt([h.x - Math.cos(A) * 120, 170, h.z - Math.sin(A) * 120], [h.x + Math.cos(A) * 120, 0, h.z + Math.sin(A) * 120]);
    await shot('harbour-high'); info.frames['harbour-high'] = await frameMs();
  }
  if (want('harbour-boat')) {
    // a boat's deck: 2.5 m over the water, upstream in the basin, looking out to sea
    const w = await page.evaluate(h => window.realm.waterAt(h.x, h.z), h);
    await camAt([h.x - Math.cos(A) * 90, (w ?? 0) + 2.5, h.z - Math.sin(A) * 90], [h.x + Math.cos(A) * 400, (w ?? 0) - 6, h.z + Math.sin(A) * 400]);
    await shot('harbour-boat', { water: w });
  }
}
if (spots.face) {
  const f = spots.face;
  for (const [name, d, up] of [['rock-near', 45, 6], ['rock-mid', 260, 40], ['rock-far', 1200, 160]]) {
    if (!want(name)) continue;
    const cx = f.x + f.nx * d, cz = f.z + f.nz * d, g = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), [cx, cz]);
    await camAt([cx, Math.max(g + 4, f.y + up), cz], [f.x, f.y + d * 0.08, f.z]);
    await shot(name, { d });
    if (name === 'rock-mid') info.frames['rock-mid'] = await frameMs();
  }
}
// the ☰ menu and the report window (over the god view)
if (want('report')) {
  await camAt([spots.harb.x, 260, spots.harb.z + 300], [spots.harb.x, 0, spots.harb.z]);
  await settle(500);
  const has = await page.evaluate(() => !!document.getElementById('menu-btn'));
  if (has) {
    await page.evaluate(() => document.getElementById('menu-btn').click()); await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}${tag}-menu.jpg`, type: 'jpeg', quality: 85 });
    await page.evaluate(() => document.querySelector('[data-report]').click()); await page.waitForTimeout(800);
    await page.evaluate(() => { const t = document.querySelector('.uk-win textarea'); if (t) t.value = 'R5 shot: does the report window cover the HUD?'; });
    await page.screenshot({ path: `${OUT}${tag}-report.jpg`, type: 'jpeg', quality: 85 });
    // what a report would carry (not sent)
    info.reportPayload = await page.evaluate(() => window.realmkit.reportPreview?.() ?? null);
    info.reportOpen = await page.evaluate(() => !!document.querySelector('.uk-win textarea'));
    await page.keyboard.press('Escape');
    console.log('shot menu + report');
  }
}
writeFileSync(`${OUT}${tag}-info.json`, JSON.stringify(info, null, 1));
console.log('errors', errs.length, errs.slice(0, 5));
console.log('frames', JSON.stringify(info.frames));
await browser.close();
