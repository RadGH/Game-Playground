// Tabard: where the upper arm hangs under a shoulder guard (lames rebuild 2026-12-03). For both bodies in the idle
// clip (8 moments) it takes the skin points that belong to the left upper arm and measures them in the LEFT pad's
// holder frame (the prop's own modelled frame with its place.seat: x out, y back, z up; the woman's is already scaled
// by her socket), about the upper arm bone's line. Output data/arm-fit.json: the bone line (mean start / end), a frame
// round it (e1 = outward, e2 = toward the back) and the arm's radius every 15° at fractions t down the bone — the
// widest of both bodies at every moment. tools/blender/tb_prop.py hangs the pauldron lames over it (parts "lames" /
// "tiers"). Re-run after a body or socket change, then rebuild the pauldrons.
//   node avatar-3d/tabard/tests/arm-fit.mjs [port]      (dev server 8401; heavy lock: Playwright waits for it)
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [port = '8401'] = process.argv.slice(2);
const TS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7];   // fractions down the upper arm bone
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 500, height: 400 } });
const all = [], sockets = {};
for (const body of ['male', 'female']) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=ranger`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  const r = await page.evaluate(async (TS) => {
    const THREE = await import('three');
    const a = window.__tabard.actors[0];
    if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
    for (const s of ['back', 'mainhand', 'offhand']) await a.equip(s, null).catch(() => {});
    await a.equip('shoulders', 'pauldrons_nightjar');
    let bodyM = null; a.group.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') bodyM = o; });
    let h = null; a.group.traverse(o => { if (o.name && o.name.includes('@clavicle_l')) h = o; });
    const bones = bodyM.skeleton.bones, B = n => bones.find(b => b.name === n);
    const bi = bones.findIndex(b => b.name === 'upperarm_l');
    const G = bodyM.geometry, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight;
    const ids = [];
    for (let i = 0; i < SI.count; i++) for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === bi && SW.getComponent(i, k) > 0.4) ids.push(i);
    a.play('idle', 0); a._upd(0.001); const dur = a.duration();
    const v = new THREE.Vector3(); const moments = [];
    let hr = null; a.group.traverse(o => { if (o.name && o.name.includes('@clavicle_r')) hr = o; });
    let sock = null;
    for (let s = 0; s < 8; s++) {
      a._upd(dur / 8); a.group.updateMatrixWorld(true); bodyM.skeleton.update();
      // the lames' socket: each pad holder in its upper arm bone's frame at this idle moment (the first one is kept)
      if (!sock) sock = { l: B('upperarm_l').matrixWorld.clone().invert().multiply(h.matrixWorld).toArray().map(x => +x.toFixed(5)),
                          r: B('upperarm_r').matrixWorld.clone().invert().multiply(hr.matrixWorld).toArray().map(x => +x.toFixed(5)) };
      const inv = h.matrixWorld.clone().invert();
      const p0 = new THREE.Vector3().setFromMatrixPosition(B('upperarm_l').matrixWorld).applyMatrix4(inv);
      const p1 = new THREE.Vector3().setFromMatrixPosition(B('lowerarm_l').matrixWorld).applyMatrix4(inv);
      const d = p1.clone().sub(p0), L = d.length(); d.normalize();
      const e2 = new THREE.Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(), e1 = e2.clone().cross(d).normalize();
      if (e1.x < 0) e1.negate();
      const pts = ids.map(i => { bodyM.getVertexPosition(i, v); return v.clone().applyMatrix4(bodyM.matrixWorld).applyMatrix4(inv).sub(p0); });
      const rows = {};
      for (const t of TS) {
        const sl = pts.filter(p => Math.abs(p.dot(d) / L - t) < 0.05);
        const rr = [];
        for (let k = 0; k < 24; k++) {
          const an = k * Math.PI / 12, dir = e1.clone().multiplyScalar(Math.cos(an)).addScaledVector(e2, Math.sin(an));
          let m = 0;
          for (const p of sl) { const q = p.clone().addScaledVector(d, -p.dot(d)), l = q.length(); if (l > 1e-6 && q.dot(dir) / l > Math.cos(0.3)) m = Math.max(m, q.dot(dir)); }
          rr.push(m);
        }
        const ds = sl.map(p => p.clone().addScaledVector(d, -p.dot(d)).length()).sort((x, y) => x - y);
        rows[t] = { rr, q: ds.length ? [ds[Math.floor(ds.length * 0.5)], ds[Math.floor(ds.length * 0.9)], ds[ds.length - 1]] : [0, 0, 0] };
      }
      moments.push({ sock, p0: p0.toArray(), p1: p1.toArray(), e1: e1.toArray(), e2: e2.toArray(), rows });
    }
    return moments;
  }, TS);
  all.push(...r); sockets[body] = r[0].sock;
}
const mean = k => [0, 1, 2].map(i => +(all.reduce((s, m) => s + m[k][i], 0) / all.length).toFixed(4));
const out = {
  _doc: 'Upper arm under the left shoulder guard, idle, both bodies (tests/arm-fit.mjs). Pad holder frame (place.seat roll 24 / dx 0.01 / dz 0.02 included): x out, y back, z up. p0 / p1 = upper arm bone start / end (mean); e1 = outward and e2 = backward across the bone; q[t] = radius [median, 90%, max] and r[t] = 24 radii from the bone line (every 15° from e1 toward e2) at fraction t down the bone, the widest of both bodies over 8 idle moments. sockets[body].l / .r = the pad holder in the upper arm bone frame at idle (three.js column-major): the lames node rides the upper arm there (tb_prop.py sockets).',
  seat: { roll: 24, dx: 0.01, dz: 0.02 }, sockets, p0: mean('p0'), p1: mean('p1'), e1: mean('e1'), e2: mean('e2'), t: TS, r: {}
};
for (const t of TS) { out.r[t] = new Array(24).fill(0).map((_, k) => +Math.max(...all.map(m => m.rows[t].rr[k])).toFixed(4)); out.q = out.q || {}; out.q[t] = [0, 1, 2].map(i => +Math.max(...all.map(m => m.rows[t].q[i])).toFixed(4)); }
writeFileSync(join(ROOT, 'data', 'arm-fit.json'), JSON.stringify(out, null, 1));
console.log('p0', out.p0, 'p1', out.p1, 'e1', out.e1, 'e2', out.e2);
for (const t of TS) console.log(t, 'radius p50/p90/max', out.q[t]);
await browser.close();
