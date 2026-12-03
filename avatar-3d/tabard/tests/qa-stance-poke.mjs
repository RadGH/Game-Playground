// Tabard QA: weapon idles (js/anims-stance.js, owner 2026-12-03 "the idle with a bow clips with his shoulders"). Each
// weapon is held in chunky armour (Highmoor plate + Herald cape, Bulwark plate + hooded cloak) on both bodies; the OLD
// idle (the library idle with the weapon as it hung) and the NEW one (the weapon's own idle) are posed at 8 moments of
// the loop and every point of the weapon is tested against
//   body    the body's skin (the hands and forearms that hold it left out), and
//   armour  every other worn piece (shoulder guards, chest, helm, belt, legs, cape) except what is on the hands/forearms:
// a weapon point within 4 cm of a surface point and behind it (against its normal) is inside. The worst share of the
// weapon's points inside, over the loop, is reported old vs new. Exit 1 when a new idle has more than 2 % of its weapon
// inside the body or the armour, or the new idle is worse than the old one by more than 1 point in 100.
//   node avatar-3d/tabard/tests/qa-stance-poke.mjs [weapon ids] [port]      (dev server 8401; takes the browser lock)
// Writes build/qa_stance_poke.json.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [idsArg = 'wpn_bow_yew,wpn_bow_sunbow,wpn_xbow_stirrup,wpn_xbow_repeater,wpn_gsword_ridgeback,wpn_gaxe_headsman,wpn_ghammer_quarry,wpn_staff_halo,wpn_spear_partisan', port = '8401'] = process.argv.slice(2);
const OUTFITS = {
  highmoor: ['sallet_highmoor', 'pauldrons_highmoor', 'breastplate_highmoor', 'belt_highmoor', 'vambraces_highmoor', 'gauntlets_highmoor', 'legplates_highmoor', 'sabatons_highmoor', 'cape_herald'],
  bulwark: ['helm_bulwark', 'pauldrons_bulwark', 'cuirass_bulwark', 'gauntlets_bulwark', 'legplates_bulwark', 'sabatons_bulwark', 'cape_hooded_greywatch'],
};
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://localhost:${port}/avatar-3d/tabard/tools/anim-sheet.html`);
await page.waitForFunction(() => window.H?.ready, null, { timeout: 120000 });
const rows = [];
for (const body of ['male', 'female']) for (const [outfit, wear] of Object.entries(OUTFITS)) for (const id of idsArg.split(',')) {
  const r = await page.evaluate(async ([body, items, id]) => {
    const THREE = await import('three');
    const a = await window.H.make(body, 'idle', [...items, id]), t = a.t;
    const stance = t._extra.clipFor(({ bow: 'bowIdle', crossbow: 'crossbowIdle', twohander: 'twohandIdle', spear: 'poleIdle', staff: 'poleIdle' })[(await import('../js/anims-catalog.js')).weaponKind(id)] || 'x');
    const held = [], armour = [];
    let skin = null;
    t.group.traverse(o => {
      if (!o.isMesh || o.visible === false) return;
      let holder = null; for (let p = o; p && p !== t.group; p = p.parent) if (p.name && p.name.includes('@')) { holder = p; break; }
      if (o.isSkinnedMesh && o.name === 'Body') { skin = o; return; }
      if (holder && holder.name.split('@')[0].replace(/^fal:/, '') === id.replace(/^fal:/, '')) { held.push(o); return; }
      if (holder && /@(hand_[lr]|lowerarm_[lr])$/.test(holder.name)) return;           // gauntlets, vambraces, cuffs: they hold it
      if (o.userData.tbExtra || o.parent?.userData.tbExtra) return;                    // bow string / arrow
      if (/face_layer|hair/i.test(o.name)) return;
      if (/glove|gauntlet|bracer|vambrace|^geo_cuffs?_/i.test(o.name)) return;                 // skinned hand / wrist pieces: they hold it too
      armour.push(o);
    });
    if (!skin || !held.length) return { error: `missing ${!skin ? 'body' : 'weapon'}` };
    const bn = skin.skeleton.bones.map(b => b.name), SI = skin.geometry.attributes.skinIndex, SW = skin.geometry.attributes.skinWeight;
    const handish = new Uint8Array(SI.count);
    for (let i = 0; i < SI.count; i++) { let best = 0, bw = -1; for (let c = 0; c < 4; c++) { const w = SW.getComponent(i, c); if (w > bw) { bw = w; best = SI.getComponent(i, c); } } handish[i] = /hand|thumb|index|middle|ring|pinky|lowerarm/i.test(bn[best] || '') ? 1 : 0; }
    const v = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
    /** a mesh as it stands now: points + normals in the world, `skip` points left out */
    const posed = (m, skip = null) => {
      const G = m.geometry, N = G.attributes.position.count, P = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { if (m.isSkinnedMesh) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); } else v.fromBufferAttribute(G.attributes.position, i).applyMatrix4(m.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
      const g = new THREE.BufferGeometry(); if (G.index) g.setIndex(G.index); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.computeVertexNormals();
      return { P: g.attributes.position, Nn: g.attributes.normal, skip };
    };
    const insideShare = (pts, surfaces) => {
      const box = new THREE.Box3().setFromPoints(pts).expandByScalar(0.06), near = [];
      for (const s of surfaces) for (let i = 0; i < s.P.count; i++) { if (s.skip?.[i]) continue; q.fromBufferAttribute(s.P, i); if (box.containsPoint(q)) near.push([s, i]); }
      let k = 0;
      for (const p of pts) {
        let best = null, bd = 0.04 * 0.04;
        for (const [s, i] of near) { q.fromBufferAttribute(s.P, i); const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = [s, i]; } }
        if (!best) continue;
        q.fromBufferAttribute(best[0].P, best[1]); n.fromBufferAttribute(best[0].Nn, best[1]);
        if (v.copy(p).sub(q).dot(n) < -0.002) k++;
      }
      return pts.length ? k / pts.length : 0;
    };
    const out = { stance: stance?.name?.slice(4) || null };
    for (const clip of ['idleOld', 'idle']) {
      t._mixer.stopAllAction(); t.play(clip, 0); t.update(0.001);
      const dur = t.duration(); let wb = 0, wa = 0, atB = 0, atA = 0, worstPiece = '';
      for (let s = 0; s < 8; s++) {
        t.update(dur / 8); t.group.updateMatrixWorld(true); skin.skeleton.update();
        const pts = []; for (const m of held) { const P = m.geometry.attributes.position, st = Math.max(1, Math.floor(P.count / 1500)); for (let i = 0; i < P.count; i += st) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).clone()); }
        const b = insideShare(pts, [posed(skin, handish)]);
        if (b > wb) { wb = b; atB = s; }
        for (const m of armour) { const x = insideShare(pts, [posed(m)]); if (x > wa) { wa = x; atA = s; const chain = []; for (let h = m; h && h !== t.group; h = h.parent) if (h.name && h.name !== 'Scene') chain.push(h.name); worstPiece = chain.slice(0, 3).join('<'); } }
      }
      out[clip] = { body: wb, armour: wa, piece: worstPiece, atBody: atB, atArmour: atA };
    }
    t._mixer.stopAllAction(); t.play('idle', 0);
    return out;
  }, [body, wear, id]);
  rows.push({ body, outfit, id, ...r });
  if (r.error) { console.log(`${body} ${outfit} ${id}: ${r.error}`); continue; }
  const f = x => (x * 100).toFixed(1).padStart(5) + '%';
  console.log(`${body.padEnd(6)} ${outfit.padEnd(8)} ${id.padEnd(22)} ${String(r.stance).padEnd(13)} old: body ${f(r.idleOld.body)} armour ${f(r.idleOld.armour)} ${r.idleOld.piece.padEnd(20)} | new: body ${f(r.idle.body)} armour ${f(r.idle.armour)} ${r.idle.piece}`);
}
await browser.close();
writeFileSync(new URL('../build/qa_stance_poke.json', import.meta.url), JSON.stringify({ ok: undefined, rows }, null, 1));
const bad = rows.filter(r => r.error || !r.stance || ['body', 'armour'].some(k => r.idle[k] > 0.02 && r.idle[k] > r.idleOld[k] + 0.01));
const res = { ok: !bad.length && !errs.length, rows };
writeFileSync(new URL('../build/qa_stance_poke.json', import.meta.url), JSON.stringify(res, null, 1));
console.log(bad.length ? `OVER: ${bad.map(r => `${r.body} ${r.outfit} ${r.id}`).join(', ')}` : 'weapon idles: every weapon clear of the body and armour (2 % or under, or no worse than the old idle)');
if (errs.length) console.log('page errors:', errs.slice(0, 5));
process.exit(res.ok ? 0 : 1);
