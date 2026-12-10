// Realm Kit — R3 / T1 before + after pictures, the same cameras every run (seed 1):
//   valley floor under a cliff (on foot), a cliff close-up, a meadow on foot, a forest from a low flight, a tree lineup
//   near + far (from 25 m up, looking across a forest to the cards), plus the frame time at each spot.
//   node realmkit/tools/r3-shots.mjs [only,these]     TAG=after (default) · PHONE=1 · BASE=page url · OUT=dir · QUERY=&q=low · EVAL=js
// Pictures: test-results/realmkit/r3/<tag>-<spot>.jpg. Takes the machine-wide heavy-job lock (the browser guard).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../../test-results/realmkit/r3/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, tag = (process.env.TAG || 'after') + (phone ? '-phone' : '');
const only = process.argv[2] ? process.argv[2].split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + '?seed=1&size=32768' + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 240000 });
// spots found from the realm itself, deterministically (a coarse scan, nearest to the middle wins)
const spots = await page.evaluate(() => {
  const R = window.realm, S = R.size, so = R.newSurfaceOut(), mid = [S / 2, S / 2], out = {};
  const H = (x, z) => R.heightAt(x, z, 4);
  const grad = (x, z, e = 4) => [(H(x + e, z) - H(x - e, z)) / (2 * e), (H(x, z + e) - H(x, z - e)) / (2 * e)];
  for (let z = 1500; z < S - 1500; z += 190) for (let x = 1500; x < S - 1500; x += 190) {
    const h = H(x, z); if (h < 2 || R.waterAt(x, z) !== null) continue;
    const [gx, gz] = grad(x, z), sl = Math.hypot(gx, gz), d = Math.hypot(x - mid[0], z - mid[1]);
    R.surfaceAt(x, z, h, 1 - 1 / Math.hypot(gx, 1, gz), so);
    if (sl < 0.12) {
      if (so.biome === 'meadow' && (!out.meadow || d < out.meadow.d)) out.meadow = { x, z, d, yaw: Math.atan2(-gx, -gz) };
      if (/temperate_(deciduous|mixed)|elder_grove/.test(so.biome) && so.trees > 30 && (!out.forest || d < out.forest.d)) out.forest = { x, z, d, yaw: Math.atan2(-gx, -gz) };
    }
    // a cliff: 60°+ here, and 30 m below it (downhill) gentle, dry ground with soil on it
    if (sl > 1.7 && !out.cliffSand) {
      const ux = -gx / sl, uz = -gz / sl;          // downhill
      for (const k of [30, 45, 60]) {
        const fx = x + ux * k, fz = z + uz * k, fh = H(fx, fz), [fgx, fgz] = grad(fx, fz);
        if (Math.hypot(fgx, fgz) < 0.15 && R.waterAt(fx, fz) === null && h - fh > 25) {
          R.surfaceAt(x, z, h, 1, so); const sand = so.w[5] > so.w[6]; R.surfaceAt(fx, fz, fh, 0, so);
          if (so.w[0] + so.w[1] > 0.5 && (sand || !out.cliffAny)) { if (!sand) { out.cliffAny = 1; } out.cliff = { x, z, fx, fz, ux, uz, wall: h - fh, biome: so.biome, sand }; if (sand) out.cliffSand = 1; break; }
        }
      }
    }
  }
  return out;
});
console.log('spots', JSON.stringify(spots));
if (process.env.EVAL) await page.evaluate(process.env.EVAL);          // e.g. EVAL='realmkit.look.uniforms.uBump.value = 0'
const settle = async () => { for (let k = 0; k < 60; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(400); } await page.waitForTimeout(2000); };
const frameMs = () => page.evaluate(async () => {
  const K = window.realmkit, gl = K.renderer.getContext(), px = new Uint8Array(4), ms = [];
  for (let i = 0; i < 30; i++) { const t0 = performance.now(); K.shadows.update(K.camera); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t0); await new Promise(r => requestAnimationFrame(r)); }
  ms.sort((a, b) => a - b); return +ms[15].toFixed(1);
});
// fly camera: from (x, z) at alt above the ground, looking toward (tx, tz) with pitch
const fly = (x, z, alt, tx, tz, pitch) => page.evaluate(([x, z, alt, tx, tz, pitch]) => {
  const K = window.realmkit; K.setView('fly'); K.ctl.setMode('fly', [x, z]);
  K.camera.position.set(x, Math.max(0, K.realm.heightAt(x, z, 8)) + alt, z);
  K.ctl.fly.yaw = Math.atan2(-(tx - x), -(tz - z)); K.ctl.fly.pitch = pitch;
}, [x, z, alt, tx, tz, pitch]);
const walk = (x, z, yaw, pitch = -0.16) => page.evaluate(([x, z, yaw, pitch]) => { const K = window.realmkit; K.setView('fly'); K.ctl.fly.yaw = yaw; K.setView('walk', [x, z]); K.ctl.walker.camYaw = yaw; K.ctl.walker.yaw = yaw; K.ctl.walker.camPitch = pitch; }, [x, z, yaw, pitch]);
const c = spots.cliff, m = spots.meadow, f = spots.forest;
const SHOTS = [
  // on the valley floor, looking back at the wall and along it
  c && ['valley-cliff', () => walk(c.fx + c.uz * 10, c.fz - c.ux * 10, Math.atan2(c.ux - c.uz * 0.8, c.uz + c.ux * 0.8), 0.05)],
  c && ['cliff-close', () => fly(c.fx + c.ux * 60 - c.uz * 40, c.fz + c.uz * 60 + c.ux * 40, Math.min(60, c.wall * 0.3), c.x + c.uz * 60, c.z - c.ux * 60, 0.05)],
  m && ['meadow-foot', () => walk(m.x, m.z, m.yaw)],
  f && ['forest-low', () => fly(f.x + Math.sin(f.yaw) * 60, f.z + Math.cos(f.yaw) * 60, 45, f.x, f.z, -0.3)],
  f && ['tree-lineup', () => fly(f.x + Math.sin(f.yaw) * 120, f.z + Math.cos(f.yaw) * 120, 28, f.x, f.z, -0.04)],
].filter(Boolean);
for (const [name, go] of SHOTS) {
  if (only && !only.includes(name)) continue;
  await go(); await page.waitForTimeout(1200); await settle();
  const ms = await frameMs();
  await page.evaluate(() => { const t = document.querySelector('#lag-toast'); if (t) t.hidden = true; });     // (the freeze toast: listed below instead)
  await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 85 });
  console.log(name, 'frame', ms, 'ms');
}
const long = await page.evaluate(() => window.realmkit.lag ? window.realmkit.lag.stalls().filter(r => r.ms >= 500 && !r.gap).map(r => `${r.ms} ms (update ${r.update}, render ${r.render}, outside ${r.outside}, shaders ${r.programs}) ${r.notes.slice(0, 6).join(' · ')}`) : []);
console.log('stalls over 0.5 s', long.length); for (const l of long) console.log('  ', l);
console.log('errors', errs.length); for (const e of errs.slice(0, 10)) console.log('  ', e);
await browser.close();
