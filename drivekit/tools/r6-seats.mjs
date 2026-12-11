// Drive Kit R6 (owner: "Feet stick out of the jeep"): every seat of each vehicle filled (you in the driver's seat,
// townsfolk in the rest), parked; prints where each rider's feet and toes are in the vehicle's own frame and takes
// pictures from the side, the front quarter and above.   node drivekit/tools/r6-seats.mjs [tag]   PHONE=1 phone-sized
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/r6/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const tag = process.argv[2] || 'after', phone = !!process.env.PHONE, dev = phone ? 'phone' : 'desk';
const BASE = process.env.BASE || 'http://localhost:8401/';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
const report = { tag, dev, vehicles: {} };
for (const model of ['jeep', 'rover']) {
  await page.goto(BASE + 'drivekit/?v=' + model);
  await page.waitForFunction(() => document.body.dataset.ready === '1' && window.drivekit?.hero, null, { timeout: 120000 });
  await page.evaluate(m => { const D = window.drivekit, v = D[m], o = D[m === 'jeep' ? 'rover' : 'jeep']; const p = o.state.pos; o.place([p[0] + 40, p[1] + 0.5, p[2] + 40], 0); D.session.fillSeats(v); }, model);
  await page.waitForFunction(m => { const D = window.drivekit; const l = D.session.passengers.get(D[m]) || []; return l.length >= 3 && l.every(p => p.rider.group.parent); }, model, { timeout: 120000 });
  await page.waitForTimeout(2500);
  // feet in the vehicle's frame (+x its left, +z its front, y up from the ground under it)
  report.vehicles[model] = await page.evaluate(m => {
    const D = window.drivekit, THREE = D.THREE, v = D[m], q = new THREE.Quaternion(...v.pose.quat).invert(), P = new THREE.Vector3(...v.pose.pos);
    const toM = w => w.clone().sub(P).applyQuaternion(q);
    const riders = [{ seat: 0, tabard: D.hero.tabard }, ...(D.session.passengers.get(v) || []).map(p => ({ seat: p.seat, tabard: p.rider.tabard }))];
    const out = [];
    for (const r of riders) {
      r.tabard.group.updateMatrixWorld(true);
      const pts = {};
      for (const [k, b] of Object.entries(r.tabard.bones)) if (/^(foot|ball|toe|calf|thigh)/.test(k)) { const w = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld); pts[k] = toM(w).toArray().map(x => +x.toFixed(2)); }
      // the skinned feet: the lowest / outermost / frontmost drawn point below the knees
      let box = { minY: 9, maxAbsX: 0, maxZ: -9, minZ: 9 }; const lowY = v.seats.list[r.seat].at[1] - 0.05;
      r.tabard.group.traverse(o => {
        if (!o.isSkinnedMesh || !o.visible) return;
        const pos = o.geometry.attributes.position, t = new THREE.Vector3();
        for (let i = 0; i < pos.count; i += 3) { o.getVertexPosition(i, t); o.localToWorld(t); const mm = toM(t); if (mm.y > lowY) continue; box.minY = Math.min(box.minY, mm.y); box.maxAbsX = Math.max(box.maxAbsX, Math.abs(mm.x)); box.maxZ = Math.max(box.maxZ, mm.z); box.minZ = Math.min(box.minZ, mm.z); }
      });
      box = Object.fromEntries(Object.entries(box).map(([k, x]) => [k, +x.toFixed(2)]));
      out.push({ seat: r.seat, seatAt: v.seats.list[r.seat].at, pose: r.tabard.clip || null, lowLegs: box, bones: pts });
    }
    return { dims: v.spec.dims, riders: out };
  }, model);
  const views = { left: [[4.6, 1.3, 0.2], [0, 0.9, 0]], right: [[-4.6, 1.3, 0.2], [0, 0.9, 0]], low: [[3.2, 0.35, 1.2], [0, 0.6, -0.3]], quarter: [[4, 2.4, 4.5], [0, 0.9, 0.2]], above: [[0.01, 6.5, 0.4], [0, 0.6, -0.2]], front: [[0.5, 1.6, 5], [0, 0.9, 0]], back: [[-1, 2.3, -5.5], [0, 0.9, 0]] };
  for (const [name, [eye, at]] of Object.entries(views)) {
    await page.evaluate(([m, eye, at]) => {
      const D = window.drivekit, THREE = D.THREE, v = D[m], q = new THREE.Quaternion(...v.pose.quat), P = new THREE.Vector3(...v.pose.pos);
      const E = new THREE.Vector3(...eye).applyQuaternion(q).add(P), A = new THREE.Vector3(...at).applyQuaternion(q).add(P);
      if (!D.__r0) { D.__r0 = D.renderer.render.bind(D.renderer); D.renderer.render = (s, c) => { if (D.__cam) { c.position.copy(D.__cam[0]); c.lookAt(D.__cam[1]); c.updateMatrixWorld(); } D.__r0(s, c); }; }
      D.__cam = [E, A];
      if (D.hero) D.hero.group.visible = true;
    }, [model, eye, at]);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}${tag}-${dev}-${model}-${name}.jpg`, quality: 82 });
  }
  await page.evaluate(() => { window.drivekit.__cam = null; });
}
report.errors = errs;
writeFileSync(`${OUT}${tag}-${dev}-seats.json`, JSON.stringify(report, null, 1));
for (const [m, V] of Object.entries(report.vehicles)) { console.log(m, JSON.stringify(V.dims)); for (const r of V.riders) console.log('  seat', r.seat, 'at', JSON.stringify(r.seatAt), 'legs', JSON.stringify(r.lowLegs)); }
console.log('errors', errs.length, errs.slice(0, 5));
await browser.close();
