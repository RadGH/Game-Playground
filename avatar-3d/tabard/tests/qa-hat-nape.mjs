// Head items vs the head poking through them (owner 2026-12-05, the Duskhound pelt cap from behind: the nape skin came
// out through a notch in the cap's back rim). For every head item on both bodies, in idle / walk / run / an attack, at
// several moments: every body skin point near the head is checked against the item's REAL posed model — a ray from
// inside the skull toward the point; if it meets the item before the point, the skin is outside the item there
// (through it). Only points the item covers count (rays that miss it are the face, the open rim, the neck below), and
// only within 12 mm outside it (farther is skin seen past the rim — the shoulders — not skin through the item).
//   node avatar-3d/tabard/tests/qa-hat-nape.mjs [out.json] [items] [port]    (dev server 8401; items = all head items)
// Writes { ok, limitMm, rows: [{ item, body, worstMm, points, at: {theta, phi}, clip }] }; ok = no row over limitMm.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
const D = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const [out = 'avatar-3d/tabard/build/qa_hat_nape.json', list = '', port = '8401'] = process.argv.slice(2);
const LIMIT = +(process.env.LIMIT_MM || 1.5);
const items = list ? list.split(',') : Object.entries(D.items).filter(([, it]) => it.slot === 'head' && it.attach).map(([id]) => id);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const rows = [];
for (const body of (process.env.BODIES || 'male,female').split(',')) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  for (const id of items) {
    const r = await page.evaluate(async id => {
      const THREE = await import('three');
      const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
      await a.equip('head', id);
      let hat = null; a.group.traverse(o => { if (!hat && o.name.endsWith('@Head')) hat = o; });
      if (!hat) return { worstMm: 0, points: 0, missing: true };
      let skin = null; a.group.traverse(o => { if (o.isSkinnedMesh && !skin && !o.name.startsWith('geo_') && o.name !== 'face_layer' && o.skeleton) skin = o; });
      const sh = a.layers.hair._shape, v = new THREE.Vector3(), C = new THREE.Vector3(), d = new THREE.Vector3(), ray = new THREE.Raycaster();
      // skin points near the head (weighted to the Head or neck bones)
      const g = skin.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, hb = skin.skeleton.bones;
      const want = new Set(['Head', 'neck_01'].map(n => hb.findIndex(b => b.name === n)));
      const pts = []; for (let i = 0; i < g.attributes.position.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (want.has(si.getComponent(i, k))) w += sw.getComponent(i, k); if (w > 0.2) pts.push(i); }
      let worst = 0, n = 0, at = null, clipAt = '', back = 0;
      for (const [clip, times] of [['idle', [0, 0.8, 1.6]], ['walk', [0.1, 0.5]], ['run', [0.1, 0.35]], ['attack_1h', [0.3, 0.6]]]) {
        a._mixer.stopAllAction(); try { a.play(clip, 0); } catch { continue; }
        for (const t of times) {
          a._mixer.setTime(t); a.update(0); a.group.updateMatrixWorld(true);
          C.set(0, 0, 0).applyMatrix4(new THREE.Matrix4().copy(a.bones.Head.matrixWorld).multiply(sh.M));
          const up = new THREE.Vector3(0, 1, 0).transformDirection(a.bones.Head.matrixWorld.clone().multiply(sh.M));   // the head's own up
          for (const i of pts) {
            skin.getVertexPosition(i, v); v.applyMatrix4(skin.matrixWorld);
            const dist = d.subVectors(v, C).length(); d.normalize();
            ray.set(C, d); ray.far = dist; const hit = ray.intersectObject(hat, true)[0];
            if (!hit) continue;
            const mm = (dist - hit.distance) * 1000;
            if (mm > 12) continue;   // far past the item (shoulder / back skin seen beyond the rim): not poking through it
            if (mm > 0.5) {          // and the item must go on below it (2.5° further down): skin just past a rim's lower edge is not through it
              const d2 = d.clone().addScaledVector(up, -0.044).normalize(); ray.set(C, d2); ray.far = dist * 1.2;
              if (!ray.intersectObject(hat, true)[0]) continue;
            }
            if (mm > 0.5) n++;
            if (mm > worst || mm > back) {
              const q = v.clone().sub(C), ph = Math.atan2(q.x, q.z) * 57.3;
              if (Math.abs(ph) >= 95 && mm > back) back = mm;      // the back of the item (what hat-nape.json flares)
              if (mm > worst) { worst = mm; at = { theta: Math.round(Math.acos(q.y / q.length()) * 57.3), phi: Math.round(ph) }; clipAt = `${clip}@${t}`; }
            }
          }
        }
      }
      await a.equip('head', null);
      return { worstMm: +worst.toFixed(1), backMm: +back.toFixed(1), points: n, at, clip: clipAt };
    }, id);
    rows.push({ item: id, body, ...r });
    if (r.worstMm > LIMIT) console.log('THROUGH', id, body, r.worstMm, 'mm', JSON.stringify(r.at), r.clip, r.points, 'points');
  }
}
const bad = rows.filter(r => r.worstMm > LIMIT);
// WRITE=1: add the room each item still needs at the back to data/hat-nape.json (js/tabard.js flares the item's lower
// back out by that much when it is put on); run again afterwards to check (it adds only what is still missing)
if (process.env.WRITE === '1') {
  const f = new URL('../data/hat-nape.json', import.meta.url);
  let J; try { J = JSON.parse(readFileSync(f, 'utf8')); } catch { J = { _doc: '', male: {}, female: {} }; }
  J._doc = 'Room (mm) each head prop gets at its lower back, per body (owner O10 2026-12-05: the nape skin came out through the Duskhound cap’s back rim in idle). js/tabard.js flares the prop’s lower back out by this much when it is put on. Written by tests/qa-hat-nape.mjs WRITE=1 (it adds what is still missing).';
  for (const r of rows) {
    const pid = [].concat(D.items[r.item]?.attach || [])[0]; if (!pid || !(r.backMm > 0.8)) continue;
    J[r.body] ||= {}; J[r.body][pid] = Math.min(8, +((J[r.body][pid] || 0) + r.backMm + 1.5).toFixed(1));
  }
  for (const b of ['male', 'female']) J[b] = Object.fromEntries(Object.entries(J[b] || {}).sort(([a], [c]) => a.localeCompare(c)));
  writeFileSync(f, JSON.stringify(J, null, 1) + '\n');
  console.log('wrote data/hat-nape.json', Object.keys(J.male).length, 'man +', Object.keys(J.female).length, 'woman');
}
writeFileSync(out, JSON.stringify({ ok: bad.length === 0, limitMm: LIMIT, bad: bad.length, rows }, null, 1));
console.log(`hatNape ${bad.length ? 'FAIL' : 'ok'}: ${bad.length} of ${rows.length} item x body over ${LIMIT} mm -> ${out}`, errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : '');
await browser.close();
