// Realm Kit H4 (2026-12-12) — the player edits layer in the browser: before / after a road over a hill and a pad on a
// slope, the map over them, an edit's rebuild timed (edit → every view rebuilt; this thread's own work; frame times
// while it rebuilds), a jeep put down beside the hill, the road laid under it fresh, then driven over it (never below
// the ground), and the edits back after a reload; 0 console errors.
//   node realmkit/tools/h4-shots.mjs      PHONE=1 (390 × 664, touch, Low, CPU ×4)   SEED=1   SIZE=8192
// → realmkit/shots/h4/<desk|phone>-{road,pad}-{before,after}.jpg, -road-top.jpg, -map.jpg, -drive.jpg + numbers-<desk|phone>.json.
// Takes the heavy-job lock (Playwright). The page's store is left without edits at the end.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/h4/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1), size = +(process.env.SIZE || 8192), tag = phone ? 'phone' : 'desk';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 664 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
const N = { phone, seed, size, errors: errs };
const URL0 = `http://localhost:8401/realmkit/?seed=${seed}&size=${size}&time=11&day=0&clock=0&wx=clear&fauna=0&edit=1`;
async function open(extra = '') {
  const t0 = Date.now();
  await page.goto(URL0 + extra);
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
  await page.evaluate(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
  return +((Date.now() - t0) / 1000).toFixed(1);
}
const settle = async (ms = 1200) => {
  await page.waitForTimeout(600);
  for (let k = 0; k < 80; k++) { if (await page.evaluate(() => window.realmkit.settled && !window.realmkit.editLayer.busy)) break; await page.waitForTimeout(300); }
  await page.waitForTimeout(ms);
};
const camAt = (p, t) => page.evaluate(([p, t]) => {
  const K = window.realmkit; if (K.maps?.full.isOpen) K.closeMap(); if (K.ctl.mode !== 'fly') K.setView('fly');
  K.camera.position.set(...p); K.ctl.fly.yaw = Math.atan2(-(t[0] - p[0]), -(t[2] - p[2])); K.ctl.fly.pitch = Math.atan2(t[1] - p[1], Math.hypot(t[0] - p[0], t[2] - p[2]));
}, [p, t]);
const shot = async name => { await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 85 }); console.log('shot', tag, name); };
/** H4 (lead's look): every tree DRAWN now near an edit, of any tier, read from the instance buffers — none may stand on
 *  the edit's footprint (its core or a bank), and none nearer than the clearance (trees 4 m, shrubs 2 m). */
const drawnOnEdit = id => page.evaluate(id => {
  const K = window.realmkit, R = window.realm, rec = K.groundEdits.get(id), b = K.groundEdits.bounds(rec);
  const near = (x, z, r) => { for (let k = -1; k < 16; k++) { const rr = k < 8 ? r / 2 : r, a = k * 0.7854, px = k < 0 ? x : x + rr * Math.cos(a), pz = k < 0 ? z : z + rr * Math.sin(a); if (R.edits.at(px, pz, R.heightAt(px, pz)).on) return true; } return false; };
  const all = K.trees.drawnIn(...b), on = [], close = [];
  for (const t of all) {
    if (R.edits.at(t.x, t.z, R.heightAt(t.x, t.z)).on) on.push(t);
    else if (near(t.x, t.z, t.shrub ? 2 : 4)) close.push(t);
  }
  return { checked: all.length, near: all.filter(t => t.tier === 'near').length, far: all.filter(t => t.tier === 'far').length, onFootprint: on.length, withinClearance: close.length, examples: [...on, ...close].slice(0, 4) };
}, id);
/** Add an edit and time its rebuild: edit → every view rebuilt, this thread's share, the frames meanwhile. */
const timedAdd = rec => page.evaluate(async rec => {
  const K = window.realmkit, frames = []; let last = performance.now(), on = true;
  const loop = t => { frames.push(t - last); last = t; if (on) requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  const t0 = performance.now(); const r = K.groundEdits.add(rec); const addMs = performance.now() - t0;
  await new Promise(res => { const w = () => (K.editLayer.last?.id === r.id && K.editLayer.last.ms != null && !K.editLayer.busy ? res() : setTimeout(w, 20)); setTimeout(w, 30); });
  on = false;
  const f = frames.slice(1).sort((a, b) => a - b), L = K.editLayer.last;
  return { id: r.id, addMs: +addMs.toFixed(2), rebuiltMs: L.ms, mainMs: +L.mainMs.toFixed(2), nodes: L.nodes, treeTiles: L.treeTiles, detailTiles: L.detailTiles, mapPieces: L.mapPieces, patches: L.patches, cleared: L.cleared,
    frames: f.length, frameMedian: +(f[f.length >> 1] || 0).toFixed(1), frameP95: +(f[Math.floor(f.length * 0.95)] || 0).toFixed(1), frameWorst: +(f[f.length - 1] || 0).toFixed(1) };
}, rec);

if (phone) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
N.readyS = await open('&edits=0');
await page.evaluate(() => { window.realmkit.groundEdits.clear(); });

// ---- the places: a hill a 120 m road crosses (some cutting), a slope a 14 m pad sits on (cut and fill), near the middle
const P = await page.evaluate(() => {
  const R = window.realm, K = window.realmkit, S = R.size, so = R.newSurfaceOut();
  const clear = (x, z) => { if (R.waterAt(x, z) !== null) return false; R.surfaceAt(x, z, R.heightAt(x, z), 0, so); const n = R.netAt(x, z); return so.town < 0.02 && n.road > 15 && n.trail > 4; };
  let road = null, pad = null;
  for (let r = 500; r < 2600 && !(road && pad); r += 120) for (let k = 0; k < 24; k++) {
    const a = k / 24 * 6.283 + r * 0.01, cx = S / 2 + Math.cos(a) * r, cz = S / 2 + Math.sin(a) * r;
    if (!road) for (let q = 0; q < 6; q++) {
      const b = q / 6 * 3.1416, dx = Math.cos(b) * 60, dz = Math.sin(b) * 60, A = [cx - dx, cz - dz], B = [cx + dx, cz + dz];
      if (![A, B, [cx, cz]].every(p => clear(...p))) continue;
      const e = Math.max(R.heightAt(...A), R.heightAt(...B)), m = R.heightAt(cx, cz);
      if (m - e < 3 || m - e > 12) continue;
      const pl = K.planRoad({ pts: [A, B], w: 5 });
      if (pl.ok && pl.cut > 2) { road = { A, B, mid: [cx, cz], plan: pl }; break; }
    }
    if (!pad && clear(cx, cz)) {
      const pl = K.planPad({ x: cx, z: cz, w: 14, d: 14, yaw: 0.3 });
      if (pl.ok && pl.cut > 1.5 && pl.fill > 1.5 && (!road || Math.hypot(cx - road.mid[0], cz - road.mid[1]) > 300)) pad = { at: [cx, cz], plan: pl };
    }
  }
  return { road, pad };
});
N.places = { road: P.road && { A: P.road.A.map(Math.round), B: P.road.B.map(Math.round), length: P.road.plan.length, cut: P.road.plan.cut, fill: P.road.plan.fill, grade: P.road.plan.grade }, pad: P.pad && { at: P.pad.at.map(Math.round), y: P.pad.plan.rec.y, cut: P.pad.plan.cut, fill: P.pad.plan.fill } };
console.log('places', JSON.stringify(N.places));

// ---- the road over the hill: before / after from the side, the jeep laid under, then driven over it
if (P.road) {
  const { A, B, mid } = P.road, dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
  const gm = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), mid);
  const cam = [mid[0] + nx * 75 - dx / L * 30, gm + 26, mid[1] + nz * 75 - dz / L * 30], tgt = [mid[0], gm - 2, mid[1]];
  await camAt(cam, tgt); await settle(); await shot('road-before');
  // the jeep: on foot at the road's start, a jeep put down there facing along it (on the ground as it is now)
  const yaw = await page.evaluate(async ([A, B]) => {
    const K = window.realmkit; K.setView('walk', [A[0] - (B[0] - A[0]) * 0.15, A[1] - (B[1] - A[1]) * 0.15]);
    await K.startDrive('jeep');
    const v = K.drive.drive.vehicles[0], dir = [B[0] - A[0], B[1] - A[1]], l = Math.hypot(...dir);
    // which yaw points the jeep along the road (read back from its own forward)
    let best = 0, bd = -2;
    for (let k = 0; k < 16; k++) { const y = k / 16 * 6.2832; v.place([A[0], window.realm.groundAt(A[0], A[1]) + 0.6, A[1]], y); const q = v.state.quat, f = [2 * (q[0] * q[2] + q[3] * q[1]), 0, 1 - 2 * (q[0] * q[0] + q[1] * q[1])]; const d = (f[0] * dir[0] + f[2] * dir[1]) / l; if (d > bd) { bd = d; best = y; } }
    v.place([A[0] + dir[0] / l * 4, window.realm.groundAt(A[0] + dir[0] / l * 4, A[1] + dir[1] / l * 4) + 0.6, A[1] + dir[1] / l * 4], best);
    return best;
  }, [A, B]);
  await page.waitForTimeout(1500);
  N.road = await timedAdd({ ...P.road.plan.rec, meta: { surface: 'dirt' } });
  console.log('road rebuild', JSON.stringify(N.road));
  N.roadTrees = await drawnOnEdit(N.road.id); console.log('trees drawn on the road', JSON.stringify(N.roadTrees));
  // drive it: in, throttle, steer back onto the line; the body never below the ground under it
  // (in two legs: a picture from the chase camera halfway along, on the fresh road)
  const leg = (stopAt, first) => page.evaluate(async ([A, B, stopAt, first]) => {
    const K = window.realmkit, R = window.realm, v = K.drive.drive.vehicles[0];
    const dir = [B[0] - A[0], B[1] - A[1]], l = Math.hypot(...dir), ux = dir[0] / l, uz = dir[1] / l;
    const gap = () => { const s = v.state; return s.pos[1] - R.groundAt(s.pos[0], s.pos[2]); };
    const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
    if (first) { K.drive.getIn(); await new Promise(r => setTimeout(r, 1500)); window.__h4 = { rest: gap(), minGap: 1e9, far: 0, side: 0, samples: 0, noWheels: 0 }; }
    const H = window.__h4, t0 = performance.now();
    key('KeyW', true);
    while (performance.now() - t0 < 15000) {
      await new Promise(r => setTimeout(r, 50));
      const s = v.state; if (!s) continue;
      const [x, , z] = s.pos, along = (x - A[0]) * ux + (z - A[1]) * uz;
      H.samples++; H.minGap = Math.min(H.minGap, gap()); if (!s.contacts) H.noWheels++;
      if (along >= 0 && along <= l) H.side = Math.max(H.side, Math.abs((x - A[0]) * -uz + (z - A[1]) * ux));
      H.far = Math.max(H.far, along);
      if (along > stopAt * l + (stopAt >= 1 ? 10 : 0)) break;
    }
    if (stopAt >= 1) key('KeyW', false);
    // fell through = the body's centre more than 0.6 m lower over the ground than where it stands at rest
    return { samples: H.samples, reachedM: Math.round(H.far), roadM: Math.round(l), offLineM: +H.side.toFixed(1), restGap: +H.rest.toFixed(2), minGap: +H.minGap.toFixed(2), framesNoWheelOnGround: H.noWheels, kmh: +(v.state.speed * 3.6).toFixed(1), ok: H.far > l * 0.9 && H.minGap > H.rest - 0.6 };
  }, [A, B, stopAt, first]);
  await leg(0.5, true); await shot('drive');
  N.drive = await leg(1, false);
  console.log('drive', JSON.stringify(N.drive));

  await page.evaluate(() => { const K = window.realmkit; if (K.drive?.seated) K.drive.session.exit(true); for (const v of [...K.drive.drive.vehicles]) K.drive.session.remove(v); K.setView('fly'); });
  await camAt(cam, tgt); await settle(); await shot('road-after');
  await camAt([mid[0] + 0.5, gm + 85, mid[1] + 0.5], [mid[0], gm, mid[1]]); await settle(); await shot('road-top');   // straight down: what stands beside the road, not over it
  N.roadTreesAfter = await drawnOnEdit(N.road.id); console.log('trees drawn on the road (settled, after the drive)', JSON.stringify(N.roadTreesAfter));
}

// ---- the pad on a slope
if (P.pad) {
  const [x, z] = P.pad.at, g = await page.evaluate(([x, z]) => window.realm.groundAt(x, z), [x, z]);
  const cam = [x + 38, g + 22, z + 30], tgt = [x, g - 1, z];
  await camAt(cam, tgt); await settle(); await shot('pad-before');
  N.pad = await timedAdd(P.pad.plan.rec);
  console.log('pad rebuild', JSON.stringify(N.pad));
  await settle(); await shot('pad-after');
  N.padTrees = await drawnOnEdit(N.pad.id); console.log('trees drawn on the pad', JSON.stringify(N.padTrees));
}

// ---- the map over the road
if (P.road) {
  await page.evaluate(([x, z, mpp]) => { const K = window.realmkit; K.setView('top'); K.maps.full.go({ x, z, mpp }); }, [(P.road.A[0] + P.road.B[0]) / 2, (P.road.A[1] + P.road.B[1]) / 2, phone ? 0.6 : 0.45]);
  await page.waitForTimeout(3500); await shot('map');
  await page.evaluate(() => window.realmkit.closeMap());
}

// ---- the edits survive a reload (kept with the realm in this browser)
const want = await page.evaluate(() => ({ n: window.realmkit.groundEdits.count, json: JSON.stringify(window.realmkit.groundEdits.toJSON()) }));
await page.waitForTimeout(1800);                            // (saved 1.2 s after a change)
N.reloadS = await open();
const back = await page.evaluate(() => ({ n: window.realmkit.groundEdits.count, json: JSON.stringify(window.realmkit.groundEdits.toJSON()) }));
N.reload = { saved: want.n, back: back.n, same: want.json === back.json };
if (P.road) N.reload.roadMidOnProfile = await page.evaluate(rec => { const q = rec.pts, i = Math.floor(q.length / 6) * 3; return +(window.realm.groundAt(q[i], q[i + 1]) - q[i + 2]).toFixed(3); }, P.road.plan.rec);
console.log('reload', JSON.stringify(N.reload));
// leave the store clean: no ground edits, no felled list from this run
await page.evaluate(() => { window.realmkit.groundEdits.clear(); window.realmkit.edits.clear(); });
await page.waitForTimeout(1800);
writeFileSync(`${OUT}numbers-${tag}.json`, JSON.stringify(N, null, 1));
N.treesOk = [N.roadTrees, N.roadTreesAfter, N.padTrees].every(t => !t || (t.onFootprint === 0 && t.withinClearance === 0));
console.log('no drawn tree on an edit:', N.treesOk);
console.log('errors', errs.length, errs.slice(0, 5));
await browser.close();
