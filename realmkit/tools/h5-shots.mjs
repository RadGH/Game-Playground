// Realm Kit H5 (2026-12-12, for Farhaul) — painted player road surfaces in the browser: three roads side by side on
// open ground (dirt 4 m, gravel 6 m, paved 7 m) seen close from a walker's height and straight down (a clean edge at
// the core's own line, no 2 m vertex fringe), a road onto a generated road, the map; the jeep driven along the gravel
// road with edits.surfaceAt read under it (what Drive Kit's grip will read, H6); 0 console errors.
//   node realmkit/tools/h5-shots.mjs      PHONE=1 (390 × 664, touch, Low, CPU ×4)   SEED=1   SIZE=8192
// → realmkit/shots/h5/<desk|phone>-{surfaces,surfaces-top,edge,join,drive,map}.jpg + numbers-<desk|phone>.json
// Takes the heavy-job lock (Playwright). The page's store is left without edits at the end.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/h5/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1), size = +(process.env.SIZE || 8192), tag = phone ? 'phone' : 'desk';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 664 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
const N = { phone, seed, size, errors: errs };
const URL0 = `http://localhost:8401/realmkit/?seed=${seed}&size=${size}&time=11&day=0&clock=0&wx=clear&fauna=0&edit=1`;
try {
  const t0 = Date.now();
  if (phone) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  await page.goto(URL0 + '&edits=0');
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
  await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
  N.readyS = +((Date.now() - t0) / 1000).toFixed(1);
  await page.evaluate(() => { window.realmkit.groundEdits.clear(); });
  const settle = async (ms = 1200) => {
    await page.waitForTimeout(600);
    for (let k = 0; k < (phone ? 240 : 80); k++) { if (await page.evaluate(() => window.realmkit.settled && !window.realmkit.editLayer.busy)) break; await page.waitForTimeout(300); }
    await page.waitForTimeout(phone ? ms * 3 : ms);
    // (the review page offers a lag report after a long frame at CPU × 4: not part of the picture)
    await page.evaluate(() => { for (const b of document.querySelectorAll("button")) if (/No thanks/.test(b.textContent) && b.offsetParent) b.click(); });
  };
  const camAt = (p, t) => page.evaluate(([p, t]) => {
    const K = window.realmkit; if (K.maps?.full.isOpen) K.closeMap(); if (K.ctl.mode !== 'fly') K.setView('fly');
    K.camera.position.set(...p); K.ctl.fly.yaw = Math.atan2(-(t[0] - p[0]), -(t[2] - p[2])); K.ctl.fly.pitch = Math.atan2(t[1] - p[1], Math.hypot(t[0] - p[0], t[2] - p[2]));
  }, [p, t]);
  const shot = async name => { await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 88 }); console.log('shot', tag, name); };

  // ---- a gentle open place near the middle (grass, no trees in the way of the view), and a generated road near it
  const P = await page.evaluate(() => {
    const R = window.realm, K = window.realmkit, S = R.size, so = R.newSurfaceOut();
    const open = (x, z) => { if (R.waterAt(x, z) !== null) return false; R.surfaceAt(x, z, R.heightAt(x, z), 0, so); const n = R.netAt(x, z); return so.town < 0.02 && n.road > 20 && n.trail > 6 && so.trees < 40; };
    for (let r = 300; r < 2600; r += 90) for (let k = 0; k < 28; k++) {
      const a = k / 28 * 6.283 + r * 0.013, cx = S / 2 + Math.cos(a) * r, cz = S / 2 + Math.sin(a) * r;
      let ok = true, lo = 1e9, hi = -1e9;
      for (let i = -50; i <= 50 && ok; i += 10) for (let j = -20; j <= 20 && ok; j += 10) { if (!open(cx + i, cz + j)) ok = false; const h = R.heightAt(cx + i, cz + j); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (!ok || hi - lo > 4) continue;
      const roads = [['dirt', 4, 0.18, -14], ['gravel', 6, 0.14, 0], ['paved', 7, 0.1, 15]].map(([s, w, g, off]) => ({ s, plan: K.planRoad({ pts: [[cx - 50, cz + off], [cx + 50, cz + off]], w, grade: g }) }));
      if (roads.every(r => r.plan.ok)) return { at: [cx, cz], roads: roads.map(r => ({ s: r.s, rec: r.plan.rec })) };
    }
    return null;
  });
  if (!P) throw new Error('no open place found');
  N.place = P.at.map(Math.round);
  const ids = await page.evaluate(roads => roads.map(r => window.realmkit.groundEdits.add({ ...r.rec, meta: { surface: r.s } }).id), P.roads);
  const [cx, cz] = P.at, g = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), P.at);
  // close, from a walker's height looking along the three roads
  await camAt([cx - 62, g + 3.2, cz + 2], [cx - 20, g - 1.5, cz + 1]); await settle(); await shot('surfaces');
  await camAt([cx + 0.3, g + 40, cz + 0.3], [cx, g, cz]); await settle(); await shot('surfaces-top');
  // the edge close in: the paved road's side straight down from 9 m (edge lines, the clean line where it meets grass)
  await camAt([cx + 0.2, g + 9, cz + 18.6], [cx, g, cz + 18.5]); await settle(); await shot('edge');
  // what the shader paints is what edits.surfaceAt says: sample across the three
  N.surfaceAt = await page.evaluate(([cx, cz]) => { const E = window.realm.edits, out = {}; for (let dz = -20; dz <= 22; dz += 1) out[dz] = E.surfaceAt(cx, cz + dz); return out; }, P.at);
  console.log('surfaceAt across', JSON.stringify(N.surfaceAt));

  // ---- a road laid onto a generated road (its end on the road's line)
  const J = await page.evaluate(() => {
    const R = window.realm, K = window.realmkit, S = R.size;
    for (const r of R.roads()) {
      const p = r.pts; for (let i = 8; i < p.length - 8; i += 8) {
        const x = p[i], z = p[i + 1]; if (Math.hypot(x - S / 2, z - S / 2) > 2600 || p[i + 3] !== 0) continue;
        const dx = p[i + 4] - p[i - 4], dz = p[i + 5] - p[i - 3], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
        for (const s of [1, -1]) {
          const A = [x + nx * s * 70, z + nz * s * 70];
          if (R.waterAt(...A) !== null || R.netAt(...A).town > 0) continue;
          const pl = K.planRoad({ pts: [A, [x, z]], w: 6, grade: 0.14 });
          if (pl.ok) return { at: [x, z], A, rec: pl.rec, n: [nx * s, nz * s] };
        }
      }
    }
    return null;
  });
  if (J) {
    await page.evaluate(rec => window.realmkit.groundEdits.add({ ...rec, meta: { surface: 'gravel' } }), J.rec);
    const gj = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), J.at);
    await camAt([J.at[0] + J.n[0] * 34 + J.n[1] * 14, gj + 14, J.at[1] + J.n[1] * 34 - J.n[0] * 14], [J.at[0], gj, J.at[1]]); await settle(); await shot('join');
  }

  // ---- the jeep along the gravel road: surfaceAt under it the whole way
  const gr = P.roads[1].rec, A = [gr.pts[0], gr.pts[1]], B = [gr.pts[gr.pts.length - 3], gr.pts[gr.pts.length - 2]];
  await page.evaluate(async ([A, B]) => {
    const K = window.realmkit; K.setView('walk', [A[0] - 8, A[1]]);
    await K.startDrive('jeep');
    const v = K.drive.drive.vehicles[0], dir = [B[0] - A[0], B[1] - A[1]], l = Math.hypot(...dir);
    let best = 0, bd = -2;
    for (let k = 0; k < 16; k++) { const y = k / 16 * 6.2832; v.place([A[0], window.realm.groundAt(A[0], A[1]) + 0.6, A[1]], y); const q = v.state.quat, f = [2 * (q[0] * q[2] + q[3] * q[1]), 0, 1 - 2 * (q[0] * q[0] + q[1] * q[1])]; const d = (f[0] * dir[0] + f[2] * dir[1]) / l; if (d > bd) { bd = d; best = y; } }
    v.place([A[0] + 3, window.realm.groundAt(A[0] + 3, A[1]) + 0.6, A[1]], best);
  }, [A, B]);
  await page.waitForTimeout(1500);
  N.drive = await page.evaluate(async ([A, B]) => {
    const K = window.realmkit, R = window.realm, v = K.drive.drive.vehicles[0];
    const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
    K.drive.getIn(); await new Promise(r => setTimeout(r, 1500));
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]), seen = {}, t0 = performance.now(); let far = 0, minGap = 1e9;
    const rest = v.state.pos[1] - R.groundAt(v.state.pos[0], v.state.pos[2]);
    key('KeyW', true);
    while (performance.now() - t0 < 14000) {
      await new Promise(r => setTimeout(r, 60));
      const s = v.state; if (!s) continue;
      const along = s.pos[0] - A[0]; far = Math.max(far, along);
      minGap = Math.min(minGap, s.pos[1] - R.groundAt(s.pos[0], s.pos[2]));
      const su = R.edits.surfaceAt(s.pos[0], s.pos[2]) || 'off'; seen[su] = (seen[su] || 0) + 1;
      if (along > l * 0.85) break;
    }
    key('KeyW', false);
    return { roadM: Math.round(l), reachedM: Math.round(far), surfaceUnder: seen, restGap: +rest.toFixed(2), minGap: +minGap.toFixed(2), kmh: +(v.state.speed * 3.6).toFixed(1) };
  }, [A, B]);
  console.log('drive', JSON.stringify(N.drive));
  await shot('drive');
  await page.evaluate(() => { const K = window.realmkit; if (K.drive?.seated) K.drive.session.exit(true); for (const v of [...K.drive.drive.vehicles]) K.drive.session.remove(v); K.setView('fly'); });

  // ---- the map over them
  await page.evaluate(([x, z, mpp]) => { const K = window.realmkit; K.setView('top'); K.maps.full.go({ x, z, mpp }); }, [cx, cz, phone ? 0.35 : 0.25]);
  await page.waitForTimeout(3500); await shot('map');
  await page.evaluate(() => window.realmkit.closeMap());
  N.frames = await page.evaluate(async () => { const f = []; let last = performance.now(); await new Promise(res => { let n = 0; const loop = t => { f.push(t - last); last = t; if (++n < 120) requestAnimationFrame(loop); else res(); }; requestAnimationFrame(loop); }); f.sort((a, b) => a - b); return { median: +f[60].toFixed(1), p95: +f[114].toFixed(1) }; });
  await page.evaluate(() => { window.realmkit.groundEdits.clear(); window.realmkit.edits.clear(); });
  await page.waitForTimeout(1800);
} catch (e) { errs.push('RUN ' + (e.message || e)); console.log('FAILED', e.message); }
writeFileSync(`${OUT}numbers-${tag}.json`, JSON.stringify(N, null, 1));
console.log('errors', errs.length, errs.slice(0, 5));
await browser.close();
