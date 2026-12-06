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
// CLIPS=bind@0,idle@0 …: other moments (bind = the rest pose the items were built round)
const CLIPS = process.env.CLIPS ? Object.entries(process.env.CLIPS.split(',').reduce((o, c) => { const [n, t] = c.split('@'); (o[n] ||= []).push(+t || 0); return o; }, {})) : [['idle', [0, 0.8, 1.6]], ['walk', [0.1, 0.5]], ['run', [0.1, 0.35]], ['attack', [0.3, 0.6]]];
// WINDOW_MM: how far outside the item a skull point still counts; below the skull (the shoulders under a long item's
// rim, O12) up to WINDOW_NECK_MM: the man's trapezius sat 2–4 cm inside great helms / hoods / coifs, which 12 mm hid
const LIMIT = +(process.env.LIMIT_MM || 1.5), WINDOW = +(process.env.WINDOW_MM || 12), WINDOW_NECK = +(process.env.WINDOW_NECK_MM || 50);
const items = list ? list.split(',') : Object.entries(D.items).filter(([, it]) => it.slot === 'head' && it.attach).map(([id]) => id);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.addInitScript(off => { window.__tabardO12Off = off; }, process.env.O12_OFF || '');   // O12_OFF=neck|skull: before numbers
const rows = [], ENV = {};
for (const body of (process.env.BODIES || 'male,female').split(',')) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  // ENVELOPE=1 (O12): bake this body's DEPTH FIELD for the drape (js/hat-nape.js drapeHem): on a 2 cm grid round the
  // neck and shoulders in head space (the body's rest axes, origin the head's middle, riding the Head bone), how deep
  // inside the skin each cell is in the worst of the clip moments below (mm; negative = outside), by the same rule the
  // measure uses: the nearest skin point and its normal. Played exactly as the game plays them (a.play + a.update).
  if (process.env.ENVELOPE === '1') {
    ENV[body] = await page.evaluate(async CLIPS => {
      const THREE = await import('three');
      const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
      await a.equip('head', null);
      let skin = null; a.group.traverse(o => { if (o.isSkinnedMesh && !skin && !o.name.startsWith('geo_') && o.name !== 'face_layer' && o.skeleton) skin = o; });
      const sh = a.layers.hair._shape, g = skin.geometry, idx = g.index.array, n = g.attributes.position.count, v = new THREE.Vector3();
      const min = [-0.26, -0.32, -0.22], step = 0.02, dims = [27, 19, 23], cnt = dims[0] * dims[1] * dims[2];
      const D = new Float32Array(cnt).fill(-127), Hs = new THREE.Matrix4();
      // weld the body's points over UV seams once (bind positions), so normals are the whole surface's
      const bp = g.attributes.position, wk = new Map(), rep = new Int32Array(n);
      for (let i = 0; i < n; i++) { const k = Math.round(bp.getX(i) * 1e4) + ',' + Math.round(bp.getY(i) * 1e4) + ',' + Math.round(bp.getZ(i) * 1e4); let r = wk.get(k); if (r == null) wk.set(k, r = i); rep[i] = r; }
      for (const [clip, times] of CLIPS) {
        a._mixer.stopAllAction(); if (!a.play(clip, 0)) throw new Error('no clip ' + clip);
        for (const t of times) {
          a._mixer.setTime(t); a.update(0); a.group.updateMatrixWorld(true);
          Hs.copy(a.bones.Head.matrixWorld).multiply(sh.M).invert();          // world -> head space
          const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) if (rep[i] === i) { skin.getVertexPosition(i, v); v.applyMatrix4(skin.matrixWorld).applyMatrix4(Hs); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
          for (let k = 0; k < idx.length; k += 3) {
            const a0 = rep[idx[k]] * 3, b0 = rep[idx[k + 1]] * 3, c0 = rep[idx[k + 2]] * 3;
            const ux = P[b0] - P[a0], uy = P[b0 + 1] - P[a0 + 1], uz = P[b0 + 2] - P[a0 + 2], wx = P[c0] - P[a0], wy = P[c0 + 1] - P[a0 + 1], wz = P[c0 + 2] - P[a0 + 2];
            const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
            for (const q of [a0, b0, c0]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
          }
          const cell = 0.03, grid = new Map(), key = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
          for (let i = 0; i < n; i++) {
            if (rep[i] !== i) continue;
            const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x < min[0] - 0.1 || x > -min[0] + 0.1 || y < min[1] - 0.1 || y > 0.2 || z < min[2] - 0.1 || z > -min[2] + 0.1) continue;
            const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); if (!l) continue; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l;
            const kk = key(x, y, z); (grid.get(kk) || grid.set(kk, []).get(kk)).push(i);
          }
          for (let ix = 0; ix < dims[0]; ix++) for (let iy = 0; iy < dims[1]; iy++) for (let iz = 0; iz < dims[2]; iz++) {
            const x = min[0] + ix * step, y = min[1] + iy * step, z = min[2] + iz * step;
            const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
            let best = Infinity, kb = -1;
            for (let ox = -2; ox <= 2; ox++) for (let oy = -2; oy <= 2; oy++) for (let oz = -2; oz <= 2; oz++)
              for (const j of grid.get((cx + ox) + ',' + (cy + oy) + ',' + (cz + oz)) || []) { const dd = (P[j * 3] - x) ** 2 + (P[j * 3 + 1] - y) ** 2 + (P[j * 3 + 2] - z) ** 2; if (dd < best) { best = dd; kb = j; } }
            if (kb < 0) continue;
            const out = (x - P[kb * 3]) * N[kb * 3] + (y - P[kb * 3 + 1]) * N[kb * 3 + 1] + (z - P[kb * 3 + 2]) * N[kb * 3 + 2];
            const c = (ix * dims[1] + iy) * dims[2] + iz, dmm = Math.max(-127, Math.min(127, -out * 1000));
            if (dmm > D[c]) D[c] = dmm;
          }
        }
      }
      const bytes = new Uint8Array(cnt); for (let c = 0; c < cnt; c++) bytes[c] = (Math.round(D[c]) + 256) % 256;   // int8, mm
      let bin = ''; for (const x of bytes) bin += String.fromCharCode(x);
      return { min, step, dims, Minv: sh.Minv.elements.map(x => +x.toFixed(6)), depth: btoa(bin), maxIn: Math.max(...D) };
    }, CLIPS);
    console.log('depth field', body, ENV[body].dims.join('x'), 'deepest', ENV[body].maxIn, 'mm');
    delete ENV[body].maxIn;
  }
  for (const id of items) {
    const r = await page.evaluate(async ([id, WINDOW, WINDOW_NECK, CLIPS]) => {
      const THREE = await import('three');
      const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
      await a.equip('head', id);
      let hat = null; a.group.traverse(o => { if (!hat && o.name.endsWith('@Head')) hat = o; });
      if (!hat) return { worstMm: 0, points: 0, missing: true };
      let skin = null; a.group.traverse(o => { if (o.isSkinnedMesh && !skin && !o.name.startsWith('geo_') && o.name !== 'face_layer' && o.skeleton) skin = o; });
      const sh = a.layers.hair._shape, v = new THREE.Vector3(), C = new THREE.Vector3(), d = new THREE.Vector3(), ray = new THREE.Raycaster(), _n = new THREE.Vector3();
      // skin points near the head (weighted to the Head or neck bones)
      const g = skin.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, hb = skin.skeleton.bones;
      const want = new Set(['Head', 'neck_01'].map(n => hb.findIndex(b => b.name === n)));
      const pts = []; for (let i = 0; i < g.attributes.position.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (want.has(si.getComponent(i, k))) w += sw.getComponent(i, k); if (w > 0.2) pts.push(i); }
      let worst = 0, n = 0, at = null, clipAt = '', back = 0, neck = 0, crown = 0; const hem = new Array(24).fill(0);
      const bp = g.attributes.position, bi = g.index.array;
      for (const [clip, times] of CLIPS) {
        a._mixer.stopAllAction(); if (clip !== 'bind' && !a.play(clip, 0)) throw new Error('no clip ' + clip);   // (O12: a missing name used to measure a leftover pose)
        for (const t of times) {
          if (clip === 'bind') { skin.skeleton.pose(); a.group.updateMatrixWorld(true); } else { a._mixer.setTime(t); a.update(0); a.group.updateMatrixWorld(true); }
          C.set(0, 0, 0).applyMatrix4(new THREE.Matrix4().copy(a.bones.Head.matrixWorld).multiply(sh.M));
          const up = new THREE.Vector3(0, 1, 0).transformDirection(a.bones.Head.matrixWorld.clone().multiply(sh.M));   // the head's own up
          // the skull (θ < 115°): rays from inside it to each head skin point (the O10 measure)
          for (const i of pts) {
            skin.getVertexPosition(i, v); v.applyMatrix4(skin.matrixWorld);
            const dist = d.subVectors(v, C).length(); d.normalize();
            if (Math.acos(d.dot(up)) * 57.3 >= 115) continue;   // below the skull: the inside-the-body test below
            ray.set(C, d); ray.far = dist; const hs = ray.intersectObject(hat, true);
            if (!hs.length) continue;
            // O12: the LAST item surface before the skin decides. Facing the head (the ray going into the item), the skin
            // lies inside the item's own thickness — hidden (the Duskhound cap's thick brow roll read 10 mm 'through' at the
            // temple, all of it inside the roll); facing out (the ray leaving the item), the skin is outside it: through.
            const hit = hs[hs.length - 1];
            if (_n.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).dot(d) < 0) continue;
            const mm = (dist - hit.distance) * 1000;
            if (mm > WINDOW) continue;   // far past the item (skin seen beyond the rim): not poking through it
            if (mm > 0.5) {          // and the item must go on below it (2.5° further down): skin just past a rim's lower edge is not through it
              const d2 = d.clone().addScaledVector(up, -0.044).normalize(); ray.set(C, d2); ray.far = dist * 1.2;
              if (!ray.intersectObject(hat, true)[0]) continue;
            }
            if (mm > 0.5) n++;
            if (mm > worst || mm > back) {
              const q = v.clone().sub(C), ph = Math.atan2(q.x, q.z) * 57.3;
              if (Math.abs(ph) >= 95 && mm > back) back = mm;      // the back of the skull (what hat-nape.json flares)
              if (Math.acos(q.y / q.length()) * 57.3 < 35 && mm > crown) crown = mm;   // the crown (O12: hat-nape.json crown)
              if (mm > worst) { worst = mm; at = { theta: Math.round(Math.acos(q.y / q.length()) * 57.3), phi: Math.round(ph) }; clipAt = `${clip}@${t}`; }
            }
          }
          // below the skull (O12): the item's own points inside the body — the shoulders / neck under a long item's rim.
          // (A ray from the skull there also crosses flaps hanging OUTSIDE the body, so the skull test cannot be used.)
          // Each lower item point against the nearest posed body point and its normal: depth behind the skin.
          const P = new Float32Array(bp.count * 3);
          for (let i = 0; i < bp.count; i++) { skin.getVertexPosition(i, v); v.applyMatrix4(skin.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
          const N = new Float32Array(P.length);
          for (let k = 0; k < bi.length; k += 3) {
            const a0 = bi[k] * 3, b0 = bi[k + 1] * 3, c0 = bi[k + 2] * 3;
            const ux = P[b0] - P[a0], uy = P[b0 + 1] - P[a0 + 1], uz = P[b0 + 2] - P[a0 + 2], wx = P[c0] - P[a0], wy = P[c0 + 1] - P[a0 + 1], wz = P[c0 + 2] - P[a0 + 2];
            const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
            for (const q of [a0, b0, c0]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
          }
          const cell = 0.03, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
          for (let i = 0; i < bp.count; i++) {
            const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (Math.hypot(x - C.x, y - C.y, z - C.z) > 0.35) continue;
            const kk = key(x, y, z); (grid.get(kk) || grid.set(kk, []).get(kk)).push(i);
            const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l;
          }
          hat.updateMatrixWorld(true);
          hat.traverse(m => {
            if (!m.isMesh || !m.visible) return;
            const p = m.geometry.attributes.position;
            for (let j = 0; j < p.count; j++) {
              v.fromBufferAttribute(p, j).applyMatrix4(m.matrixWorld);
              const q = v.clone().sub(C), ql = q.length(); if (ql > 0.35 || q.dot(up) / ql > Math.cos(115 / 57.3)) continue;
              let best = Infinity, bi0 = -1;
              const cx = Math.floor(v.x / cell), cy = Math.floor(v.y / cell), cz = Math.floor(v.z / cell);
              for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) for (let oz = -1; oz <= 1; oz++) {
                for (const i of grid.get(`${cx + ox},${cy + oy},${cz + oz}`) || []) { const dd = (P[i * 3] - v.x) ** 2 + (P[i * 3 + 1] - v.y) ** 2 + (P[i * 3 + 2] - v.z) ** 2; if (dd < best) { best = dd; bi0 = i; } }
              }
              if (bi0 < 0) continue;
              const mm = -((v.x - P[bi0 * 3]) * N[bi0 * 3] + (v.y - P[bi0 * 3 + 1]) * N[bi0 * 3 + 1] + (v.z - P[bi0 * 3 + 2]) * N[bi0 * 3 + 2]) * 1000;
              if (!(mm > 0.5) || mm > WINDOW_NECK) continue;
              n++;
              const b = Math.round(((Math.atan2(q.x, -q.z) / (Math.PI * 2) * 24) + 24) % 24) % 24;   // 0 = straight back, toward the left
              for (const [o, k] of [[0, 1], [-1, 0.6], [1, 0.6]]) { const jj = (b + o + 24) % 24; hem[jj] = Math.max(hem[jj], mm * k); }
              if (mm > neck) neck = mm;
              if (mm > worst) { worst = mm; at = { theta: Math.round(Math.acos(q.dot(up) / ql) * 57.3), phi: Math.round(Math.atan2(q.x, q.z) * 57.3), inBody: true }; clipAt = `${clip}@${t}`; }
            }
          });
        }
      }
      await a.equip('head', null);
      return { worstMm: +worst.toFixed(1), backMm: +back.toFixed(1), crownMm: +crown.toFixed(1), neckMm: +neck.toFixed(1), hem: hem.map(x => +x.toFixed(1)), points: n, at, clip: clipAt };
    }, [id, WINDOW, WINDOW_NECK, CLIPS]);
    rows.push({ item: id, body, ...r });
    if (r.worstMm > LIMIT) console.log('THROUGH', id, body, r.worstMm, 'mm', JSON.stringify(r.at), r.clip, r.points, 'points');
  }
}
const bad = rows.filter(r => r.worstMm > LIMIT);
if (process.env.ENVELOPE === '1') {   // the envelope alone (no other table changes); run the plain test again after it
  const f = new URL('../data/hat-nape.json', import.meta.url), J = JSON.parse(readFileSync(f, 'utf8'));
  J.field = { ...(J.field || {}), ...ENV }; delete J.envelope;
  writeFileSync(f, JSON.stringify(J, null, 1).replace(/\[\n\s+([-\d.,\s]+?)\n\s+\]/g, (m, a) => '[' + a.replace(/\s+/g, '') + ']') + '\n');
  console.log('wrote depth field', Object.keys(ENV).join(', '));
}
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
  // O12: the crown: lift the item's top by what is still missing
  J.crown ||= { male: {}, female: {} };
  for (const r of rows) { const pid = [].concat(D.items[r.item]?.attach || [])[0]; if (!pid || !(r.crownMm > 0.8)) continue; J.crown[r.body] ||= {}; J.crown[r.body][pid] = Math.min(8, +((J.crown[r.body][pid] || 0) + r.crownMm + 1).toFixed(1)); }
  // O12: the shoulders under the item's lower part: a bigger drape margin in that direction (js/hat-nape.js drapeHem)
  J.hem ||= { male: {}, female: {} };
  for (const r of rows) {
    const pid = [].concat(D.items[r.item]?.attach || [])[0]; if (!pid || !(r.neckMm > 0.8)) continue;
    J.hem[r.body] ||= {}; const old = J.hem[r.body][pid] || new Array(24).fill(0);
    J.hem[r.body][pid] = old.map((x, i) => Math.min(30, +(x + (r.hem[i] > 0.8 ? r.hem[i] + 1.5 : 0)).toFixed(1)));
  }
  for (const b of ['male', 'female']) J.hem[b] = Object.fromEntries(Object.entries(J.hem[b] || {}).sort(([a], [c]) => a.localeCompare(c)));
  for (const b of ['male', 'female']) J[b] = Object.fromEntries(Object.entries(J[b] || {}).sort(([a], [c]) => a.localeCompare(c)));
  writeFileSync(f, JSON.stringify(J, null, 1).replace(/\[\n\s+([-\d.,\s]+?)\n\s+\]/g, (m, a) => '[' + a.replace(/\s+/g, '') + ']') + '\n');
  console.log('wrote data/hat-nape.json', Object.keys(J.male).length, 'man +', Object.keys(J.female).length, 'woman');
}
writeFileSync(out, JSON.stringify({ ok: bad.length === 0, limitMm: LIMIT, bad: bad.length, rows }, null, 1));
console.log(`hatNape ${bad.length ? 'FAIL' : 'ok'}: ${bad.length} of ${rows.length} item x body over ${LIMIT} mm -> ${out}`, errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : '');
await browser.close();
