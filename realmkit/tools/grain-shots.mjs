// Realm Kit — the 12-10 grain check: far from the realm's origin (x, z ~ 60 km) the ground showed a grainy film of
// dark pixels that crawled as the camera moved (float32 world positions in the ground shader). Same cameras every run:
//   grain     a bank near the far corner, 6 m up, looking down it — 3 frames, the camera 4 cm sideways between them
//   lava      the nearest lava rock in a volcanic land (the red-and-black rock), 5 m away
// Numbers per shot: speckle (mean |pixel − its 4 neighbours| on the ground, 0..255), shimmer (mean |frame − next frame|
// after the 4 cm move), frame (median ms). Pictures: test-results/realmkit/grain/<tag>-<seed>-<spot>[-n].jpg.
//   node realmkit/tools/grain-shots.mjs    SEED=47 SIZE=65536 · TAG=before|after · PHONE=1 · BASE=page url · ONLY=grain,lava
// Takes the machine-wide heavy-job lock (the browser guard).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = process.env.OUT || fileURLToPath(new URL('../../test-results/realmkit/grain/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 47), size = +(process.env.SIZE || 65536);
const tag = (process.env.TAG || 'after') + (phone ? '-phone' : '') + '-' + seed;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone })).newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
await page.goto((process.env.BASE || 'http://localhost:8401/realmkit/') + `?seed=${seed}&size=${size}` + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 300000 });
const spots = await page.evaluate(() => {
  const R = window.realm, S = R.size, so = R.newSurfaceOut(), out = {};
  const H = (x, z) => R.heightAt(x, z, 4);
  const grad = (x, z, e = 4) => [(H(x + e, z) - H(x - e, z)) / (2 * e), (H(x, z + e) - H(x, z - e)) / (2 * e)];
  // the grain spot: a soil bank (slope 20-35°) as far from the origin as the land goes (the worst precision)
  const far = S * 0.92;
  for (let r = 0; r < 4000 && !out.grain; r += 60) for (let a = 0; a < 6.283 && !out.grain; a += 0.35) {
    const x = far - Math.abs(Math.cos(a)) * r, z = far - Math.abs(Math.sin(a)) * r, h = H(x, z);
    if (h < 3 || R.waterAt(x, z) !== null) continue;
    const [gx, gz] = grad(x, z), sl = Math.hypot(gx, gz);
    if (sl < 0.35 || sl > 0.75) continue;
    R.surfaceAt(x, z, h, 1 - 1 / Math.hypot(gx, 1, gz), so);
    if (so.w[5] + so.w[6] + so.w[7] > 0.4) continue;
    out.grain = { x, z, gx, gz, biome: so.biome };
  }
  // a volcanic land (the lava rocks): the nearest one to the middle
  for (let z = 1000; z < S - 1000; z += 400) for (let x = 1000; x < S - 1000; x += 400) {
    const h = H(x, z); if (h < 3 || R.waterAt(x, z) !== null) continue;
    const [gx, gz] = grad(x, z); if (Math.hypot(gx, gz) > 0.2) continue;
    R.surfaceAt(x, z, h, 0, so);
    if (so.biome === 'volcanic_ashlands' && !out.lava) out.lava = { x, z };
  }
  return out;
});
console.log('spots', JSON.stringify(spots));
const settle = async () => { for (let k = 0; k < 80; k++) { if (await page.evaluate(() => window.realmkit.settled)) break; await page.waitForTimeout(400); } await page.waitForTimeout(2000); };
const frameMs = () => page.evaluate(async () => {
  const K = window.realmkit, gl = K.renderer.getContext(), px = new Uint8Array(4), ms = [];
  for (let i = 0; i < 30; i++) { const t0 = performance.now(); K.shadows.update(K.camera); K.renderer.render(K.scene, K.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t0); await new Promise(r => requestAnimationFrame(r)); }
  ms.sort((a, b) => a - b); return +ms[15].toFixed(1);
});
// the frame's pixels (bottom 60 %: the ground), rendered now
const grab = () => page.evaluate(() => {
  const K = window.realmkit, gl = K.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  K.renderer.render(K.scene, K.camera);
  const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const hh = Math.floor(h * 0.6), L = new Float32Array(w * hh);
  for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 4; L[j * w + i] = 0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]; }
  let sp = 0, n = 0;
  for (let j = 1; j < hh - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; sp += Math.abs(4 * L[k] - L[k - 1] - L[k + 1] - L[k - w] - L[k + w]) / 4; n++; }
  window.__grab = L; return { w, hh, speckle: +(sp / n).toFixed(2) };
});
const shimmer = () => page.evaluate(prev => { const L = window.__grab; let d = 0; for (let k = 0; k < L.length; k++) d += Math.abs(L[k] - prev[k]); return +(d / L.length).toFixed(2); }, []);
const fly = (x, y, z, yaw, pitch) => page.evaluate(([x, y, z, yaw, pitch]) => {
  const K = window.realmkit; K.setView('fly'); K.ctl.setMode('fly', [x, z]);
  K.camera.position.set(x, y, z); K.ctl.fly.yaw = yaw; K.ctl.fly.pitch = pitch;
}, [x, y, z, yaw, pitch]);
const hide = () => page.evaluate(() => { const t = document.querySelector('#lag-toast'); if (t) t.hidden = true; });
const g = spots.grain, lv = spots.lava;
if (g && (!only || only.includes('grain'))) {
  // across the bank (uphill to the left), 6 m up, looking down onto it
  const sl = Math.hypot(g.gx, g.gz), ux = -g.gx / sl, uz = -g.gz / sl;          // downhill
  const cx = g.x - ux * 14, cz = g.z - uz * 14;
  const y = await page.evaluate(([x, z]) => window.realm.heightAt(x, z, 2), [cx, cz]) + 6;
  const yaw = Math.atan2(-ux, -uz);
  await fly(cx, y, cz, yaw, -0.45); await page.waitForTimeout(1200); await settle();
  const ms = await frameMs();
  const res = [];
  for (let n = 0; n < 3; n++) {
    // 4 cm sideways each frame (a slow pan): the grain that crawls shows as shimmer
    const sx = cx + Math.cos(yaw) * 0.04 * n, sz = cz - Math.sin(yaw) * 0.04 * n;
    await page.evaluate(([x, y, z, yaw]) => { const K = window.realmkit; K.camera.position.set(x, y, z); K.ctl.fly.yaw = yaw; }, [sx, y, sz, yaw]);
    await page.waitForTimeout(300);
    const prev = n ? await page.evaluate(() => Array.from(window.__grab)) : null;
    const s = await grab();
    const sh = prev ? await page.evaluate(p => { const L = window.__grab; let d = 0; for (let k = 0; k < L.length; k++) d += Math.abs(L[k] - p[k]); return +(d / L.length).toFixed(2); }, prev) : null;
    await hide();
    await page.screenshot({ path: `${OUT}${tag}-grain-${n}.jpg`, type: 'jpeg', quality: 90 });
    res.push({ speckle: s.speckle, shimmer: sh });
  }
  console.log('grain', g.biome, `at ${Math.round(cx)}, ${Math.round(cz)}`, 'frame', ms, 'ms', JSON.stringify(res));
}
if (lv && (!only || only.includes('lava'))) {
  await fly(lv.x, (await page.evaluate(([x, z]) => window.realm.heightAt(x, z, 4), [lv.x, lv.z])) + 8, lv.z, 0, -0.3);
  await page.waitForTimeout(1500); await settle();
  // the nearest lava rock drawn by the detail layer
  const rock = await page.evaluate(async () => {
    const K = window.realmkit, { PROPS } = await import('../biomekit/js/data.js');
    const ix = Object.keys(PROPS.kinds).indexOf('lava_rock'), m4 = new K.camera.matrix.constructor(), best = { d: 1e9 };
    K.scene.traverse(o => {
      if (!o.isInstancedMesh || !o.name.startsWith('detail ' + ix + '|')) return;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); const x = m4.elements[12], y = m4.elements[13], z = m4.elements[14], s = Math.hypot(m4.elements[0], m4.elements[1], m4.elements[2]); const d = Math.hypot(x - K.camera.position.x, z - K.camera.position.z); if (s > 0.5 && d < best.d) Object.assign(best, { d, x, y, z, s }); }
    });
    return best.d < 1e9 ? best : null;
  });
  console.log('lava rock', JSON.stringify(rock));
  if (rock) {
    const R = 3.5 + rock.s * 1.6;
    await fly(rock.x + R * 0.8, rock.y + 2 + rock.s * 0.8, rock.z + R * 0.6, Math.atan2(0.8, 0.6), -0.35);
    await page.waitForTimeout(1200); await settle(); await hide();
    await page.screenshot({ path: `${OUT}${tag}-lava.jpg`, type: 'jpeg', quality: 90 });
  }
}
console.log('errors', errs.length); for (const e of errs.slice(0, 10)) console.log('  ', e);
await browser.close();
