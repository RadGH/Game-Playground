// Tabard QA: does a held item sink into the body? For each item (off hand, with an Arming Sword in the main hand), both
// bodies, the clips idle / walk / run / attack at 8 moments each: the body is posed (skinned points + normals worked
// out once per moment) and every point of the item is tested against the nearest body point: behind its surface
// (against the normal) and within 4 cm = inside (the hand and forearm that hold it are left out). Reports the worst share of the item's points inside the body at the
// item's own size and at size 1, so a bigger lantern or tome (2026-12-03: props.json place.scale 1.2) can be judged
// against how it sat before. Exit 1 when an item at its own size is inside more than 2 % AND more than 1 point in 100
// worse than at size 1.
//   node avatar-3d/tabard/tests/qa-held-poke.mjs [ids] [port]     (dev server 8401)
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
// P1a: the off-hand blades ('off:<id>', the main-hand weapon held in the left fist) are checked too, with the dual-wield
// cut added to the clips; a blade has no 'size 1' to compare with, so it fails over OFF_MAX of its points inside the body
// outside the run (the run swings the arms past the thighs).
const OFF = 'off:sword_arming,off:wpn_sword_dunewind,off:wpn_axe_bearded,off:wpn_mace_sixfold,off:wpn_dagger_rondel';
const OFF_MAX = +(process.env.OFF_MAX || 0.1);   // 2026-12-03: the cross cuts bring the off hand's hilt against the chest / neck for a moment (worst 9.8 %, Dunewind)
const [idsArg = 'wpn_lantern_storm,wpn_lantern_cresset,wpn_lantern_tinwork,wpn_tome_codex,wpn_tome_folio,wpn_tome_chained,fal:ow-tome,' + OFF, port = '8401'] = process.argv.slice(2);
const ids = idsArg.split(',');
// TRY='[[x, y, z, rx, ry], …]': score candidate hand offsets (metres in the grip's own frame, then degrees about its x and
// y axes, on top of the socket) instead — how
// the lanterns' place.offset was picked (2026-12-03)
const TRY = process.env.TRY ? JSON.parse(process.env.TRY) : null;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const rows = [];
for (const body of ['male', 'female']) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=ranger`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  for (const id of ids) {
    const r = await page.evaluate(async ([id, TRY]) => {
      const THREE = await import('three');
      const a = window.__tabard.actors[0];
      if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      await a.equip('offhand', null); await a.equip('mainhand', 'sword_arming');
      try { await a.equip('offhand', id); } catch { await a.equip('mainhand', id); }   // (the Bound tome is a main-hand item)
      let body = null; a.group.traverse(o => { if (o.isSkinnedMesh && !o.name.startsWith('geo_') && o.name !== 'face_layer' && !body) body = o; });
      const holders = []; a.group.traverse(o => { if (o.name && o.name.includes('@') && o.children[0]) holders.push(o); });
      const held = id.startsWith('off:') ? holders.filter(h => h.name.endsWith('@hand_l')).map(h => h.children[0]).at(-1) : holders.filter(h => h.name.split('@')[0] === id || h.name.split('@')[0] === 'held_' + id.replace('fal:', '') || h.name.split('@')[0] === id.replace('held_', 'fal:')).map(h => h.children[0]).at(-1);
      if (!held) return { id, size: 0, mine: { worst: -1, at: 'not found' }, one: { worst: -1, at: '' } };
      const own = held.scale.x;
      const G = body.geometry, N = G.attributes.position.count;
      // the hands and fingers hold the item: points of the item inside the fist are not the body poking through
      const SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, bonesN = body.skeleton.bones.map(b => b.name), handish = new Uint8Array(N);
      for (let i = 0; i < N; i++) { let best = 0, bw = -1; for (let c = 0; c < 4; c++) { const w = SW.getComponent(i, c); if (w > bw) { bw = w; best = SI.getComponent(i, c); } } handish[i] = /hand|thumb|index|middle|ring|pinky|lowerarm/i.test(bonesN[best] || '') ? 1 : 0; }
      const posed = new THREE.BufferGeometry(); posed.setIndex(G.index); posed.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      const v = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
      const pose = () => {
        a.group.updateMatrixWorld(true); body.skeleton.update();
        const P = posed.attributes.position;
        for (let i = 0; i < N; i++) { body.getVertexPosition(i, v); v.applyMatrix4(body.matrixWorld); P.setXYZ(i, v.x, v.y, v.z); }
        P.needsUpdate = true; posed.computeVertexNormals();
      };
      const inside = () => {
        const pts = []; held.traverse(m => { if (!m.isMesh) return; const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).clone()); });
        const box = new THREE.Box3().setFromPoints(pts).expandByScalar(0.06);
        const BP = posed.attributes.position, BN = posed.attributes.normal, near = [];
        for (let i = 0; i < N; i++) { q.fromBufferAttribute(BP, i); if (!handish[i] && box.containsPoint(q)) near.push(i); }
        let k = 0;
        for (const p of pts) {
          let best = -1, bd = 0.04 * 0.04;
          for (const i of near) { q.fromBufferAttribute(BP, i); const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = i; } }
          if (best < 0) continue;
          q.fromBufferAttribute(BP, best); n.fromBufferAttribute(BN, best);
          if (v.copy(p).sub(q).dot(n) < -0.002) k++;
        }
        return pts.length ? k / pts.length : 0;
      };
      const out = {};
      if (TRY) {
        const holder = held.parent, base = holder.matrix.clone(); out.tries = [];
        for (const c of TRY) {
          holder.matrix.copy(base).multiply(new THREE.Matrix4().makeTranslation(c[0], c[1], c[2])).multiply(new THREE.Matrix4().makeRotationX((c[3] || 0) * Math.PI / 180)).multiply(new THREE.Matrix4().makeRotationY((c[4] || 0) * Math.PI / 180));
          let worst = 0, at = '';
          for (const clip of ['idle', 'walk', 'run', 'attack']) {
            a.play(clip, 0); a._upd(0.001); const dur = a.duration();
            for (let s = 0; s < 8; s++) { a._upd(dur / 8); pose(); const f = inside(); if (f > worst) { worst = f; at = clip; } }
          }
          out.tries.push({ c, worst, at });
        }
        holder.matrix.copy(base);
        return { id, size: own, ...out };
      }
      const clips = id.startsWith('off:') ? ['idle', 'walk', 'run', 'attack', 'dual'] : ['idle', 'walk', 'run', 'attack'];
      if (id.startsWith('off:')) await a._extra?.preload(['dual']);
      for (const [name, scale] of [['mine', own], ['one', 1]]) {
        held.scale.setScalar(scale);
        let worst = 0, at = '', calm = 0;   // calm: the worst outside the run (idle, walk, attack)
        for (const clip of clips) {
          a.play(clip, 0); a._upd(0.001); const dur = a.duration();
          for (let s = 0; s < 8; s++) { a._upd(dur / 8); pose(); const f = inside(); if (f > worst) { worst = f; at = clip + ' ' + ((s + 1) * dur / 8).toFixed(2) + ' s'; } if (clip !== 'run' && f > calm) calm = f; }
        }
        out[name] = { worst, at, calm };
      }
      held.scale.setScalar(own);
      return { id, size: own, ...out };
    }, [id, TRY]);
    rows.push({ body, ...r });
    if (TRY) { for (const t of r.tries) console.log(`${body.padEnd(6)} ${id.padEnd(20)} ${JSON.stringify(t.c).padEnd(22)} worst ${(t.worst * 100).toFixed(1)}% (${t.at})`); continue; }
    console.log(`${body.padEnd(6)} ${id.padEnd(20)} size ${r.size.toFixed(2)}: worst ${(r.mine.worst * 100).toFixed(1)}% inside (${r.mine.at}), ${(r.mine.calm * 100).toFixed(1)}% outside the run  |  size 1: ${(r.one.worst * 100).toFixed(1)}% (${r.one.at}), ${(r.one.calm * 100).toFixed(1)}%`);
  }
}
await browser.close();
if (TRY) process.exit(0);
const bad = rows.filter(r => r.id.startsWith('off:') ? r.mine.calm > OFF_MAX || r.mine.worst < 0 : r.mine.worst > 0.02 && r.mine.worst > r.one.worst + 0.01);
console.log(bad.length ? `OVER: ${bad.map(r => r.body + ' ' + r.id).join(', ')}` : 'all held items clear of the body (or no worse than at size 1)');
if (errs.length) console.log('page errors:', errs.slice(0, 5));
if (process.env.HELD_JSON) writeFileSync(process.env.HELD_JSON, JSON.stringify({ ok: !bad.length && !errs.length, rows }, null, 1));   // qa.sh report key heldPoke
process.exit(bad.length || errs.length ? 1 : 0);
