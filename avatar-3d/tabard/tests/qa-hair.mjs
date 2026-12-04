// Tabard hair QA (js/hair.js). Two jobs, both bodies:
//   sheet — every hair style from the front, the side and the back -> <outDir>/hair_<body>.png (LOOK at them)
//   hats  — every style under every head item whose hair rule is 'under' (data/items.json): each hair point is checked
//           against the hat's REAL model (a ray from inside the skull to the point: if it crosses the hat first, the
//           hair is through the hat) after the tails have swung into place. Writes build/qa_hair_hats.json
//           ({ ok, limitMm, worst: [...], rows: [{ body, item, style, worstMm, points }] }); tools/qa.sh puts `ok` in
//           the report. 'hide' items are checked to hide the hair completely.
//   physics — swinging hair + capes through frame-rate changes, a hitch, a teleport, rough clips -> build/qa_hair_physics.json
// Usage: node avatar-3d/tabard/tests/qa-hair.mjs [outDir] [bodies] [sheet,hats,physics] [port]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const [out = 'avatar-3d/tabard/shots/qa', bodies = 'male,female', modes = 'sheet,hats,physics', port = '8401'] = process.argv.slice(2);
const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIMIT_MM = 2;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 260, height: 300 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const rows = [];
const COLOR = { male: '#3b2618', female: '#6a4426' };
for (const body of bodies.split(',')) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const styles = (await page.evaluate(() => Object.entries(window.__tabard.actors[0].layers.hair.styles).map(([id, s]) => [id, s.name])))
    .filter(([id]) => !process.env.QA_STYLES || process.env.QA_STYLES.split(',').includes(id));   // QA_STYLES=a,b: only these (a quick look)
  const pose = async (style, head) => page.evaluate(async ([style, head, color, QA_T]) => {   // QA_T: idle clip time (s) to check at
    const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
    await a.equip('head', head);
    await a.setLook({ ...(a.look || {}), hair: { id: style, color } });
    await a.layers.hair.ready;
    a.play('idle', 0); a.layers.hair.settle();
    // the same moment of the idle clip every time: the page ran it for however long loading took, so the hats check
    // used to catch a tail mid-swing on one run and not the next (2026-12-01)
    a._mixer.stopAllAction(); a.play('idle', 0); a._mixer.setTime(QA_T); a.layers.hair.settle();
    for (let i = 0; i < 60; i++) a.update(1 / 60);
    return a.layers.hair.stats();
  }, [style, head, COLOR[body], +(process.env.QA_T || 0)]);

  if (modes.includes('sheet')) {
    const cells = [];
    for (const [id, name] of styles) {
      const st = await pose(id, null);
      const tiles = [];
      for (const deg of [0, 90, 180]) {
        await page.evaluate(deg => { const v = window.__tabard.view, r = deg * Math.PI / 180, d = 0.66, t = [0, 1.64, 0];
          v.controls.target.set(...t); v.camera.position.set(Math.sin(r) * d, t[1] + 0.1, Math.cos(r) * d); v.controls.update(); }, deg);
        await page.waitForTimeout(80);
        tiles.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'));
      }
      cells.push({ id, name, st, tiles });
    }
    const html = `<body style="margin:0;background:#111;color:#fff;font:13px sans-serif;display:grid;grid-template-columns:repeat(3,782px);gap:4px">${cells.map(c =>
      `<div style="position:relative;display:flex;gap:1px">${c.tiles.map(t => `<img src="data:image/jpeg;base64,${t}" width=260 height=300>`).join('')}<span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${c.name} · ${c.st.triangles} triangles · ${c.st.draws} draw${c.st.chains ? ` · ${c.st.chains} swinging` : ''}</span></div>`).join('')}</body>`;
    const sheet = await browser.newPage({ viewport: { width: 2354, height: 300 } });
    await sheet.setContent(html); await sheet.screenshot({ path: `${out}/hair_${body}.png`, fullPage: true }); await sheet.close();
    console.log('hair sheet', body, cells.length, 'styles ->', `${out}/hair_${body}.png`);
  }

  if (modes.includes('hats')) {
    const heads = await page.evaluate(body => Object.entries(window.__tabard.data.items.items).filter(([, it]) => it.slot === 'head')
      .map(([id, it]) => [id, (it.hair && typeof it.hair === 'object' ? it.hair[body] : it.hair) || (it.hidesHair ? 'hide' : 'keep')]), body);
    for (const [item, rule] of heads) for (const [style] of styles) {
      if (rule === 'keep') continue;
      if (process.env.QA_ITEMS && !process.env.QA_ITEMS.split(',').includes(item)) continue;   // quick re-check of some items
      await pose(style, item);
      const r = await page.evaluate(async rule => {
        const a = window.__tabard.actors[0], H = a.layers.hair, m = H.mesh;
        if (rule === 'hide') return { worstMm: m ? 999 : 0, points: m ? m.geometry.attributes.position.count : 0, hidden: !m };
        if (!m) return { worstMm: 0, points: 0 };
        const THREE = await import('three');
        let hat = null; a.group.traverse(o => { if (!hat && o.name.endsWith('@Head')) hat = o; });
        a.group.updateMatrixWorld(true);
        const sh = H._shape, C = new THREE.Vector3().applyMatrix4(new THREE.Matrix4().copy(a.bones.Head.matrixWorld).multiply(sh.M));
        const ray = new THREE.Raycaster(), pos = m.geometry.attributes.position, col = m.geometry.attributes.color, v = new THREE.Vector3(), d = new THREE.Vector3();
        // 1. candidates: points that sit past the hat surface as seen from inside the skull (and how far past)
        const past = new Float32Array(pos.count), P = [];
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); P.push(v.clone());
          if (col.getW(i) < 0.6) continue;                      // the faded tips of a fuzz band never draw solid
          const dist = d.subVectors(v, C).length(); d.normalize();
          ray.set(C, d); ray.far = dist;
          const hit = ray.intersectObject(hat, true)[0];
          if (hit) past[i] = (dist - hit.distance) * 1000;
        }
        // 2. a real crossing: a hair edge touching a candidate that passes THROUGH a hat triangle (hair that comes out
        //    from under a brim or an ear flap goes round its edge, which this does not count)
        const idx = m.geometry.index.array, seen = new Set();
        let worst = 0, n = 0, at = null;
        for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
          const i = idx[t + e], j = idx[t + (e + 1) % 3];
          if (!(past[i] > 0.5 || past[j] > 0.5)) continue;
          const key = i < j ? i * 1e6 + j : j * 1e6 + i; if (seen.has(key)) continue; seen.add(key);
          const L = d.subVectors(P[j], P[i]).length(); if (L < 1e-6) continue; d.normalize();
          ray.set(P[i], d); ray.far = L;
          const hits = ray.intersectObject(hat, true);
          if (hits.length) {
            n++; const mm = Math.max(past[i], past[j]);
            if (mm > worst) {   // where: angles round the head (θ from the crown, φ from the face) + the hat part hit
              worst = mm; const q = P[past[i] >= past[j] ? i : j].clone().sub(C), r = q.length();
              at = { theta: Math.round(Math.acos(q.y / r) * 57.3), phi: Math.round(Math.atan2(q.x, q.z) * 57.3), r: Math.round(r * 1000), hitR: Math.round(hits[0].point.clone().sub(C).length() * 1000) };
            }
          }
        }
        return { worstMm: +worst.toFixed(1), points: n, at };
      }, rule);
      rows.push({ body, item, rule, style, ...r });
    }
    console.log('hats', body, 'checked', rows.filter(r => r.body === body).length);
  }
}
if (modes.includes('physics')) {
  // swinging hair + cloth never explode: frame rates from 30 to 144 a second, a half-second hitch, a 40 m teleport,
  // rough clips (run, roll, death). Every hair point must stay finite and within reach of the head (its longest
  // strand + 15 cm); every cape point within 1.6 m of the chest. Writes build/qa_hair_physics.json.
  const phys = [];
  for (const body of bodies.split(',')) {
    await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=cloth&clip=run`);
    await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
    for (const style of ['long', 'ponytail', 'twin_tails', 'locs', 'long_braid', 'wavy']) {
      const r = await page.evaluate(async style => {
        const THREE = await import('three');
        const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
        await a.equip('head', null);   // G17: the cloth preset's Wanderer's hat hides the hair (no hair mesh to check)
        await a.equip('back', 'cape_wanderer'); await a.setLook({ ...(a.look || {}), hair: { id: style, color: '#4a3020' } }); await a.layers.hair.ready;
        const H = a.layers.hair, head = a.bones.Head, v = new THREE.Vector3(), c = new THREE.Vector3();
        let worst = 0, cape = 0, bad = 0;
        const reach = 0.25 + 1.15 * Math.max(...H.styles[style].pieces.map(p => p.length || 0.1));   // root ~20 cm from the neck joint, 15% stretch allowed
        const check = () => {
          a.group.updateMatrixWorld(true); head.getWorldPosition(c);
          const m = H.mesh, pos = m.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); if (!Number.isFinite(v.x + v.y + v.z)) bad++; else worst = Math.max(worst, v.distanceTo(c) - reach); }
          a.bones.spine_03.getWorldPosition(c);
          a.group.traverse(o => { if (o.isMesh && o.parent && /cape/.test(o.name)) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (!Number.isFinite(v.x)) bad++; else cape = Math.max(cape, v.distanceTo(c)); } } });
        };
        const steps = [[ 'run', 1 / 30, 60 ], [ 'run', 1 / 144, 200 ], [ 'roll', 1 / 60, 90 ], [ 'death', 1 / 60, 150 ], [ 'idle', 1 / 60, 30 ]];
        for (const [clip, dt, n] of steps) { a.play(clip, 0.1); for (let i = 0; i < n; i++) { a.update(dt); if (i % 10 === 0) check(); } }
        a.update(0.5); check();                                   // a hitch
        a.group.position.set(40, 0, -25); a.update(1 / 60); check(); // a teleport: must reset, not whip across
        a.group.position.set(0, 0, 0); a.update(1 / 60); check();
        for (let i = 0; i < 30; i++) { a.group.rotation.y += 0.3; a.update(1 / 60); check(); }   // spinning on the spot
        a.group.rotation.y = 0;
        return { worstPastReachM: +worst.toFixed(3), capeFarthestM: +cape.toFixed(2), broken: bad };
      }, style);
      phys.push({ body, style, ...r, ok: r.broken === 0 && r.worstPastReachM <= 0 && r.capeFarthestM < 1.6 });
    }
  }
  const ok = phys.every(r => r.ok);
  writeFileSync(join(T, 'build', 'qa_hair_physics.json'), JSON.stringify({ ok, rows: phys }, null, 1));
  console.log('hair + cloth physics:', ok ? 'STABLE' : 'PROBLEMS ' + JSON.stringify(phys.filter(r => !r.ok)));
}
if (modes.includes('hats')) {
  const bad = rows.filter(r => r.worstMm > LIMIT_MM);
  const rep = { _doc: 'tests/qa-hair.mjs: hair points through each head item (mm past the hat surface, seen from inside the skull)', ok: bad.length === 0, limitMm: LIMIT_MM,
    worst: [...rows].sort((a, b) => b.worstMm - a.worstMm).slice(0, 12), rows };
  mkdirSync(join(T, 'build'), { recursive: true });
  writeFileSync(join(T, 'build', 'qa_hair_hats.json'), JSON.stringify(rep, null, 1));
  console.log('hair under headwear:', rep.ok ? 'ALL CLEAR' : `${bad.length} through: ` + bad.slice(0, 8).map(r => `${r.body}/${r.item}/${r.style} ${r.worstMm}mm`).join(', '));
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
