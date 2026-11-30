// Tabard QA: does the body poke through a swap-in piece while animating? Plays each clip in the real page and, at
// evenly spaced moments, casts a ray from the piece's axis (pelvis vertical line / limb bone) out through every body
// point; points whose ray never meets the piece are not under it (skipped); a point beyond the piece is poking out. Writes build/qa_poke.json.
//   node avatar-3d/tabard/tests/qa-poke.mjs [bodies] [port]      (exit 1 when any clip is over the limit)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [bodies = 'male,female', port = '8401'] = process.argv.slice(2);
// [set, piece, { clip: max share of the checked points allowed through at the worst moment }]
// Robe ceilings (2026-11-22, round 2): standing clips are clean; a one-piece skirt cannot fully cover a running heel
// kick or a deep lunge (a split skirt would) — those are held at today's numbers so they never get worse.
const CASES = [
// Re-based 2026-11-23 (round 4): points are now counted once (not once per texture-seam copy), which by itself moved
// the old robe to walk 4.6% / run 19.7% / attack 16.9% (man); the tucked-waist robe measures walk 3.7–6.5%, run
// 15.5–17.5%, attack 11.0–17.9% (man–woman), so the ceilings are those numbers rounded up.
  ['cloth', 'geo_robe', { idle: 0.01, walk: 0.07, run: 0.18, attack: 0.19, cast: 0.01, talk: 0.01, hit: 0.01 }],
  ['leather', 'geo_bootcuff_l', { idle: 0.01, walk: 0.01, run: 0.01 }],
  ['plate', 'geo_glovecuff_r', { idle: 0.01, walk: 0.01, attack: 0.01 }],
];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
await page.addInitScript(() => { const css = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}'; document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = css; document.head.append(st); }); });
const out = []; let bad = 0;
for (const body of bodies.split(',')) for (const [set, piece, limits] of CASES) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=${set}`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  for (const [clip, limit] of Object.entries(limits)) {
    const run = (stopAt) => page.evaluate(async ([piece, clip, stopAt]) => {
      const THREE = await import('three');
      const a = window.__tabard.actors[0]; a.play(clip, 0);
      let geo = null, body = null;
      a.root.traverse(o => { if (o.name === piece) geo = o; if (o.isSkinnedMesh && o.name === 'Body') body = o; });
      // only the body points the piece is meant to cover: limbs under a cuff, legs under the robe
      const want = piece === 'geo_robe' ? /^(thigh|calf)_/ : piece.startsWith('geo_boot') ? /^calf_l/ : /^lowerarm_r/;
      const bn = body.skeleton.bones.map(b => b.name);
      const sw = body.geometry.attributes.skinWeight, si = body.geometry.attributes.skinIndex;
      const pts = [];
      // each body point once: the file splits a point into copies along texture seams, so counting copies made the
      // share depend on the texture layout (a layout change moved the numbers with no change in shape, 2026-11-23)
      const posA = body.geometry.attributes.position, seen = new Set();
      for (let i = 0; i < sw.count; i++) { const key = [posA.getX(i), posA.getY(i), posA.getZ(i)].map(x => Math.round(x * 1e5)).join(','); if (seen.has(key)) continue; seen.add(key); let best = 0, bi = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > best) { best = sw.getComponent(i, k); bi = si.getComponent(i, k); } if (want.test(bn[bi])) pts.push(i); }
      const posed = (m, i, v) => { m.getVertexPosition(i, v); return v.applyMatrix4(m.matrixWorld); };   // SkinnedMesh.getVertexPosition already applies the bones
      const ray = new THREE.Raycaster(); const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      const dur = a.duration?.() || 1.2; const N = 16; let worst = 0, worstT = 0, total = 0;
      const pel = a.bones.pelvis, fore = a.bones[piece.includes('glove') ? 'lowerarm_r' : 'calf_l'];
      const marks = [];
      for (let s = 0; s < (stopAt >= 0 ? stopAt + 1 : N); s++) {
        a.update(s === 0 ? 0.001 : dur / N); a.group.updateMatrixWorld(true);
        const gpos = new Float32Array(geo.geometry.attributes.position.count * 3); const v = new THREE.Vector3();
        // the robe's top ring is tucked INSIDE the waist on purpose (tb_geo.py ROBE_TUCK, 2026-11-23): the shell is the
        // robe from its waist ring down (rest height under its top - 3 cm), else the tucked band counted hips as covered
        const rp = geo.geometry.attributes.position; let rtop = -1e9;
        for (let i = 0; i < rp.count; i++) rtop = Math.max(rtop, rp.getY(i));
        const keepV = i => piece !== 'geo_robe' || rp.getY(i) < rtop - 0.03;
        let ymin = 1e9, ymax = -1e9;
        for (let i = 0; i < gpos.length / 3; i++) { posed(geo, i, v); gpos.set([v.x, v.y, v.z], i * 3); if (keepV(i)) { ymin = Math.min(ymin, v.y); ymax = Math.max(ymax, v.y); } }
        const gi = geo.geometry.index.array, idx = [];
        for (let t = 0; t < gi.length; t += 3) if (keepV(gi[t]) && keepV(gi[t + 1]) && keepV(gi[t + 2])) idx.push(gi[t], gi[t + 1], gi[t + 2]);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(gpos, 3)); g.setIndex(idx);
        const shell = new THREE.Mesh(g, mat);
        // the axis the rays start from: pelvis vertical line (robe) or the limb bone's line (cuffs)
        const A = new THREE.Vector3(), Bv = new THREE.Vector3();
        if (piece === 'geo_robe') { pel.getWorldPosition(A); } else { fore.getWorldPosition(A); fore.children[0]?.getWorldPosition(Bv); }
        let out = 0, n = 0; const p = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3();
        for (const i of pts) {
          posed(body, i, p); if (p.y > ymax || p.y < ymin) continue;
          if (piece === 'geo_robe') o.set(A.x, p.y, A.z);
          else { const ax = Bv.clone().sub(A); const t = Math.max(0, Math.min(1, p.clone().sub(A).dot(ax) / ax.lengthSq())); o.copy(A).addScaledVector(ax, t); }
          d.copy(p).sub(o); const len = d.length(); if (len < 1e-4) continue; d.divideScalar(len);
          // a point is judged only where the piece is around it: the ray outward must meet the piece somewhere
          ray.set(o, d); ray.far = len + 0.5;
          const hit = ray.intersectObject(shell, false)[0];
          if (!hit) continue;
          // and the ray's start must be inside the piece (the piece is behind it too): a lifted hem leaves the shin
          // below it in the open, which is fine
          ray.set(o, d.clone().negate()); ray.far = 1; if (!ray.intersectObject(shell, false).length) continue;
          n++; if (hit.distance < len - 0.004) { out++; if (s === stopAt) marks.push(p.clone()); }
        }
        const share = n ? out / n : 0; total += share; if (share > worst) { worst = share; worstT = s / N; }
        g.dispose();
      }
      if (stopAt >= 0) {   // freeze this moment and mark the points that are through
        a.update = () => {};
        const scene = window.__tabard.view.scene;
        for (const m of marks) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.009), new THREE.MeshBasicMaterial({ color: 0xff2020 })); d.position.copy(m); scene.add(d); }
      }
      return { worst, worst_i: Math.round(worstT * N), worstT, mean: total / N };
    }, [piece, clip, stopAt]);
    const r = await run(-1);
    const ok = r.worst <= limit; if (!ok) bad++;
    if (!ok) {   // picture of the worst moment, from the front-side and the back-side
      await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=${set}`);
      await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
      await run(r.worst_i);
      const shots = [];
      for (const cam of [[1.6, 0.9, 1.8], [-1.6, 0.9, -1.8]]) {
        await page.evaluate(c => { const v = window.__tabard.view; v.controls.target.set(0, 0.6, 0); v.camera.position.set(...c); v.controls.update(); }, cam);
        await page.waitForTimeout(200); shots.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'));
      }
      await page.setViewportSize({ width: 800, height: 400 });
      await page.setContent(`<body style="margin:0;display:flex">${shots.map(b => `<img src="data:image/jpeg;base64,${b}" width=400>`).join('')}</body>`);
      await page.screenshot({ path: fileURLToPath(new URL(`../build/qa_poke_${body}_${piece}_${clip}.png`, import.meta.url)) });
      await page.setViewportSize({ width: 400, height: 400 });
      await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=${set}`);
      await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
    }
    out.push({ body, set, piece, clip, ...r, limit, ok });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${body} ${piece} ${clip}: worst ${(r.worst * 100).toFixed(1)}% at ${(r.worstT * 100) | 0}% of the clip, mean ${(r.mean * 100).toFixed(1)}%`);
  }
}
writeFileSync(new URL('../build/qa_poke.json', import.meta.url), JSON.stringify(out, null, 1));
await browser.close();
process.exit(bad ? 1 : 0);
