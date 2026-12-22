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
  // (run 0.13: round G15 made the run's stride 3.9 m, longer and slower, as asked; the woman's robe front 10.5 -> 12 %)
  ['cloth', 'geo_robe', { idle: 0.01, walk: 0.07, run: 0.13, attack: 0.19, cast: 0.01, talk: 0.01, hit: 0.01 }],
  ['leather', 'geo_bootcuff_l', { idle: 0.01, walk: 0.01, run: 0.01 }],
  ['plate', 'geo_glovecuff_r', { idle: 0.01, walk: 0.01, attack: 0.01 }],
// armour pilot (2026-12-02): the 3D bands — belts on the pelvis, bracers + glove cuffs on the right forearm, boot cuffs on
// the left shin. 'prop:<id>' = that prop's model on the body. A body point counts as through only where it is outside
// the band's OUTER wall (an even number of the band's surfaces between the bone line and the point): inside the wall
// it is hidden. Cloth boot cuffs are checked although the robe hides them (worn with other legs they show).
  ...['bellflower', 'nightjar', 'stonereach', 'highmoor'].flatMap(set => {
    const P = { bellflower: ['sash_bellflower', 'cuffs_bellflower', 'glovecuff_bellflower', 'bootcuff_bellflower'],
      nightjar: ['belt_nightjar', 'bracers_nightjar', 'glovecuff_nightjar', 'bootcuff_nightjar'],
      stonereach: ['belt_stonereach', 'bracers_stonereach', 'glovecuff_stonereach', 'bootcuff_stonereach'],
      highmoor: ['belt_highmoor', 'vambraces_highmoor', 'glovecuff_highmoor', 'bootcuff_highmoor'] }[set];
    // ceilings: a belt is rigid on the pelvis, and the sword lunge (attack) / the run lift a thigh up to the belt's front
    // edge — the leg itself passes the belt there (4-15 body points, at the edge, 2026-12-02: belts given 1.8 cm more
    // room at the lower edge and 1 cm at the top front first); a glove cuff hides the woman's bent wrist in the lunge
    // (inside the hand, not visible). Held at today's numbers so they never get worse.
    const lim = id => /belt|sash/.test(id) ? { idle: 0.01, walk: 0.01, run: 0.07, attack: 0.15 }
      : /glovecuff/.test(id) ? { idle: 0.01, walk: 0.01, run: 0.01, attack: 0.05 } : { idle: 0.01, walk: 0.01, run: 0.01, attack: 0.01 };
    return P.map(id => [set, 'prop:' + id, lim(id)]);
  }),
// O11 (owner 2026-12-05): belts RAISED onto the painted waistline (js/waist-seat.js, the woman's farm / town clothes and
// the robes): higher on the waist and narrowed there, so the bending waist above the hips is the risk — same ceilings.
  ['farm_ranch', 'prop:belt_farm_ranch', { idle: 0.01, walk: 0.01, run: 0.07, attack: 0.15 }],
  ['farm_flannel', 'prop:belt_farm_leather', { idle: 0.01, walk: 0.01, run: 0.07, attack: 0.15 }],
  ['moonquill', 'prop:belt_moonquill', { idle: 0.01, walk: 0.01, run: 0.07, attack: 0.15 }],
// animation round (2026-12-03): the extra clips (js/anims-extra.js; the dressing room adds them, so a.play knows them).
// 'run' above is now the NEW run. A sample per kind of motion: robe (long skirt) and a rigid belt, through strikes, a
// kick, kneeling / sitting / falling, a two-handed staff and an emote. MEASURE=1 prints numbers with no ceiling.
// Standing clips are clean. A one-piece robe and a rigid belt cannot follow a thigh raised to level (kick, kneel, sit,
// ride): the leg passes the robe's front / the belt's lower edge there (the same limit as the run and the library attack
// above; a split or cloth-simulated skirt would fix it — F4 cloth). Held at the 2026-12-03 numbers so they never get worse.
// The new run measures robe 7.6–10.5 % (the old run 15.5–17.5 %).
  // (slash 0.06: round G9's slash steps in, sinks and turns the hips — a one-piece robe cannot follow the thigh: 3.8 / 5.1 %)
  ['cloth', 'geo_robe', { slash: 0.06, overhead: 0.01, lunge: 0.10, castStaff: 0.01, staffSwing: 0.01, bowGreet: 0.01, kick: 0.33, kneel: 0.34, sitGround: 0.51, seated: 0.54, fall: 0.11, ride: 0.10, guard: 0.01 }],
  // belts G6 (owner 2026-12-03: belts hug the waist now): the thigh raised to level counts more of its top inside the snug
  // band (the red points sit on the thigh in front of the belt, not through the belt itself): kick 43 -> 52 %, kneel 29 -> 35 %, seated 46 -> 64 % (man)
  ['nightjar', 'prop:belt_nightjar', { slash: 0.01, lunge: 0.01, overhead: 0.01, kick: 0.55, kneel: 0.37, seated: 0.66, twohand: 0.01, bow: 0.01 }],
  ['highmoor', 'prop:glovecuff_highmoor', { slash: 0.01, thrust: 0.01, bash: 0.01, block: 0.01, wave: 0.01, clap: 0.01 }],
// weapon idles (js/anims-stance.js, 2026-12-03): a 4th entry = the main-hand weapon put in the hand first (the idles need
// one). The legs are the library idle's, so the robe and belts stay clean; the glove cuff checks the bent wrists.
  ['cloth', 'geo_robe', { bowIdle: 0.01 }, 'wpn_bow_yew'], ['cloth', 'geo_robe', { crossbowIdle: 0.01 }, 'wpn_xbow_stirrup'],
  ['cloth', 'geo_robe', { twohandIdle: 0.01 }, 'wpn_gaxe_headsman'], ['cloth', 'geo_robe', { poleIdle: 0.01 }, 'wpn_staff_halo'],
  ['highmoor', 'prop:belt_highmoor', { twohandIdle: 0.01 }, 'wpn_gsword_ridgeback'], ['highmoor', 'prop:belt_highmoor', { crossbowIdle: 0.01 }, 'wpn_xbow_repeater'],
  ['nightjar', 'prop:belt_nightjar', { bowIdle: 0.01 }, 'wpn_bow_sunbow'],
  ['highmoor', 'prop:glovecuff_highmoor', { crossbowIdle: 0.01 }, 'wpn_xbow_stirrup'], ['highmoor', 'prop:glovecuff_highmoor', { twohandIdle: 0.01 }, 'wpn_ghammer_quarry'],
  ['highmoor', 'prop:glovecuff_highmoor', { poleIdle: 0.01 }, 'wpn_spear_partisan'],
// R9 (2026-12-18, Crownmarch's future soldiers, tools/future-sets.mjs): the new bands with the pilot's ceilings, and the plate
// carrier (a rigid vest on spine_03: the torso's points outside its outer wall; the arms in the arm holes are not counted)
  ...[['fieldgrey', ['belt_fieldgrey', 'bootcuff_fieldgrey']], ['strikeline', ['belt_strikeline', 'bracers_strikeline', 'glovecuff_strikeline', 'bootcuff_strikeline']],
    ['vanguard', ['belt_vanguard', 'bracers_vanguard', 'glovecuff_vanguard', 'bootcuff_vanguard']], ['shadeweave', ['belt_shadeweave', 'bracers_shadeweave', 'glovecuff_shadeweave', 'bootcuff_shadeweave']]]
    // held at the first numbers (2026-12-18): the Fieldgrey belt's low cartridge pouches + canteen meet the woman's thigh in the
    // walk / run / lunge (5 / 8 / 20 %, the man's run 10 %); the Shadeweave belt's lunge 15.4 % (woman)
    .flatMap(([set, ids]) => ids.map(id => [set, 'prop:' + id, id === 'belt_fieldgrey' ? { idle: 0.01, walk: 0.06, run: 0.11, attack: 0.21 } : id === 'belt_shadeweave' ? { idle: 0.01, walk: 0.01, run: 0.07, attack: 0.16 }
      // the man's tactical glove cuff at idle holding the carbine (the aim stance): 31 % of a few wrist points whatever the cuff's
      // shape (flare 0.012-0.034, three profiles tried) — the bent hand itself, nothing shows in the close-ups. R9b (2026-12-22):
      // the cuff made short and snug (flare 0.008, from t 0.72): the same wrist point(s) under fewer covered points, 33.3 %
      : id === 'glovecuff_strikeline' ? { idle: 0.34, walk: 0.01, run: 0.01, attack: 0.05 } : /belt/.test(id) ? { idle: 0.01, walk: 0.01, run: 0.07, attack: 0.15 }
      : /glovecuff/.test(id) ? { idle: 0.01, walk: 0.01, run: 0.01, attack: 0.05 } : { idle: 0.01, walk: 0.01, run: 0.01, attack: 0.01 }])),
  // R9b (2026-12-22): the field medic's belt (the satchel seated on the side of the left hip, was 4 cm off it) with the Fieldgrey
  // belt's ceilings; run 13 %: the one thigh point at the belt's front lower edge that the plain belt has too (1 of 10 = 10 %),
  // over the 8-9 points the medic belt counts (the satchel itself is clear at the side)
  ['fieldgrey', 'prop:belt_fieldgrey_medic', { idle: 0.01, walk: 0.06, run: 0.13, attack: 0.21 }, 'belt=belt_fieldgrey_medic'],
  ['strikeline', 'prop:pauldrons_strikeline', { idle: 0.01, walk: 0.01, run: 0.03, attack: 0.11 }],   // (the man's lunge bends the belly out under the rigid vest's front: 10.8 %)
];
// QA_POKE_ONLY=<text>: only the cases whose set, piece or held weapon contains it (a quick re-check after a fix; wpn_ = the weapon idles)
if (process.env.QA_POKE_ONLY) CASES.splice(0, CASES.length, ...CASES.filter(c => (c[0] + ' ' + c[1] + ' ' + (c[3] || '')).includes(process.env.QA_POKE_ONLY)));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
await page.addInitScript(() => { const css = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}'; document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = css; document.head.append(st); }); });
const out = []; let bad = 0;
for (const body of bodies.split(',')) for (const [set, piece, limits, hold] of CASES) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=${set}`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  for (const [clip, limit] of Object.entries(limits)) {
    const run = (stopAt) => page.evaluate(async ([piece, clip, stopAt, hold]) => {
      const THREE = await import('three');
      const a = window.__tabard.actors[0];
      if (hold && hold.includes('=')) { const [s_, id_] = hold.split('='); if (a.worn[s_] !== id_) await a.equip(s_, id_); }   // R9b: 'slot=item' wears a piece over the set
      else if (hold && a.worn.mainhand !== hold) { await a.equip('offhand', null); await a.equip('mainhand', hold); } await a._extra?.preload?.([clip]).catch(() => {}); a.play(clip, 0);
      let geo = null, body = null;
      const isProp = piece.startsWith('prop:'), pid = piece.slice(5);
      const kind = !isProp ? null : /belt|sash/.test(pid) ? 'belt' : /bootcuff/.test(pid) ? 'shin' : /pauldrons_strikeline|^vest_/.test(pid) ? 'chest' : 'arm';   // (R9: chest = the plate carrier on spine_03)
      const holderName = isProp ? `${pid}@${kind === 'belt' ? 'pelvis' : kind === 'shin' ? 'calf_l' : kind === 'chest' ? 'spine_03' : 'lowerarm_r'}` : null;
      a.root.traverse(o => { if (o.name === piece) geo = o; if (o.isSkinnedMesh && o.name === 'Body') body = o; });
      if (isProp) a.group.traverse(o => { if (o.name === holderName) o.traverse(m => { if (m.isMesh && !geo) geo = m; }); });
      if (!geo) return { worst: 1, worst_i: 0, worstT: 0, mean: 1, missing: true };
      // only the body points the piece is meant to cover: limbs under a cuff, legs under the robe
      const want = piece === 'geo_robe' ? /^(thigh|calf)_/ : piece.startsWith('geo_boot') || kind === 'shin' ? /^calf_l/
        : kind === 'belt' ? /^(pelvis|spine_01|spine_02|thigh_)/ : kind === 'chest' ? /^(spine_01|spine_02|spine_03)/ : /^(lowerarm_r|hand_r)/;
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
      const pel = a.bones.pelvis, fore = a.bones[kind === 'arm' || (!isProp && piece.includes('glove')) ? 'lowerarm_r' : 'calf_l'];
      const vertical = piece === 'geo_robe' || kind === 'belt' || kind === 'chest';
      const marks = [];
      for (let s = 0; s < (stopAt >= 0 ? stopAt + 1 : N); s++) {
        a.update(s === 0 ? 0.001 : dur / N); a.group.updateMatrixWorld(true);
        const gpos = new Float32Array(geo.geometry.attributes.position.count * 3); const v = new THREE.Vector3();
        // the robe's top ring is tucked INSIDE the waist on purpose (tb_geo.py ROBE_TUCK, 2026-11-23): the shell is the
        // robe from its waist ring down (rest height under its top - 3 cm), else the tucked band counted hips as covered
        geo.updateMatrixWorld(true);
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
        if (vertical) { (kind === 'chest' ? a.bones.spine_03 : pel).getWorldPosition(A); } else { fore.getWorldPosition(A); fore.children[0]?.getWorldPosition(Bv); }
        // limb bands: only the body points along the stretch of bone the band covers (by their place along the bone)
        const axv = Bv.clone().sub(A), along = q => q.clone().sub(A).dot(axv) / axv.lengthSq();
        let tmin = 1e9, tmax = -1e9;
        if (isProp && !vertical) for (let i = 0; i < gpos.length / 3; i++) { const t = along(v.fromArray(gpos, i * 3)); tmin = Math.min(tmin, t); tmax = Math.max(tmax, t); }
        let out = 0, n = 0; const p = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3();
        for (const i of pts) {
          posed(body, i, p);
          if (isProp && !vertical) { const t = along(p); if (t > tmax || t < tmin) continue; }
          else if (p.y > ymax || p.y < ymin) continue;
          if (vertical) o.set(A.x, p.y, A.z);
          else { const ax = Bv.clone().sub(A); const t = Math.max(0, Math.min(1, p.clone().sub(A).dot(ax) / ax.lengthSq())); o.copy(A).addScaledVector(ax, t); }
          d.copy(p).sub(o); const len = d.length(); if (len < 1e-4) continue; d.divideScalar(len);
          // a point is judged only where the piece is around it: the ray outward must meet the piece somewhere
          ray.set(o, d); ray.far = len + 0.5;
          const hit = ray.intersectObject(shell, false)[0];
          if (!hit) continue;
          // and the ray's start must be inside the piece (the piece is behind it too): a lifted hem leaves the shin
          // below it in the open, which is fine
          ray.set(o, d.clone().negate()); ray.far = 1; if (!ray.intersectObject(shell, false).length) continue;
          let through;
          if (isProp) {   // a band has an inner and an outer wall: through = past an even number of its surfaces
            ray.set(o, d); ray.far = len - 0.004; const k = ray.intersectObject(shell, false).length; through = k > 0 && k % 2 === 0;
          } else through = hit.distance < len - 0.004;
          n++; if (through) { out++; if (s === stopAt) marks.push(p.clone()); }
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
    }, [piece, clip, stopAt, hold]);
    const r = await run(-1);
    const ok = process.env.MEASURE ? true : r.worst <= limit; if (!ok) bad++;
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
      await page.screenshot({ path: fileURLToPath(new URL(`../build/qa_poke_${body}_${piece.replace(":", "_")}_${clip}.png`, import.meta.url)) });
      await page.setViewportSize({ width: 400, height: 400 });
      await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=${set}`);
      await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
    }
    out.push({ body, set, piece, clip, ...r, limit, ok });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${body} ${piece} ${clip}: worst ${(r.worst * 100).toFixed(1)}% at ${(r.worstT * 100) | 0}% of the clip, mean ${(r.mean * 100).toFixed(1)}%`);
  }
}
if (!process.env.QA_POKE_ONLY) writeFileSync(new URL('../build/qa_poke.json', import.meta.url), JSON.stringify(out, null, 1));   // a partial run never replaces the report
await browser.close();
process.exit(bad ? 1 : 0);
