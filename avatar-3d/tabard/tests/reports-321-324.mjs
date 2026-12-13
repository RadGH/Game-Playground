// Friend's animation reports 321-324 (2026-12-12, from the guest page): numbers + before / after pictures.
//   node avatar-3d/tabard/tests/reports-321-324.mjs measure [tag]  numbers, both bodies -> shots/reports-321-324/numbers-<tag>.json
//   node avatar-3d/tabard/tests/reports-321-324.mjs shots <tag>     close-ups of each reported moment: Tabard man + woman
//                                                                    (tools/anim-sheet.html) and the guest model (guest page,
//                                                                    desktop + phone) -> shots/reports-321-324/<tag>-*.png
// Dev server 8401; takes the machine-wide browser lock (one browser at a time).
//   #321 walk, toe-off: pitch of the trailing foot (deg, + = toes up) at the reported moment and at toe-off
//   #322 staff clips: the staff head's height above the grip (m) — must stay > 0 while the shaft is upright
//   #323 kneeling clips: the lowest point of each foot / shin above the ground (cm) while kneeling
//   #324 sack walk: how deep the right forearm / hand gets inside the trunk (cm, mesh against mesh; 0 = clear)
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';

const [mode = 'measure', tag = 'now'] = process.argv.slice(2);
const OUT = new URL('../shots/reports-321-324/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const errors = [];
const save = (file, url) => { writeFileSync(new URL(file, OUT), Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', file); };

// the clips and moments of the reports (seconds), and what each is held with
const STAFF = ['castStaff', 'staffChannel', 'staffSwing'];
const KNEEL = ['kneel', 'profSkin', 'profGather', 'forage', 'pray', 'fishShow', 'standUp', 'sitGround', 'profStitch', 'profHammer', 'profStir', 'profMine', 'profChop', 'fishCast', 'fishWait', 'fishReel'];
const MOMENTS = [
  { id: 'r321-walk', clip: 'walk', t: 0.26, hold: null, view: 'side' },
  { id: 'r322-castStaff', clip: 'castStaff', t: 0.6, hold: 'staff', view: 'back' },
  { id: 'r322-staffChannel', clip: 'staffChannel', t: 0.5, hold: 'staff', view: 'back' },
  { id: 'r323-profSkin', clip: 'profSkin', t: 0.97, hold: null, view: 'side' },
  { id: 'r323-kneel', clip: 'kneel', t: 1.0, hold: null, view: 'side' },
  { id: 'r324-carrySackWalk', clip: 'carrySackWalk', t: 0.69, hold: null, view: 'back34' },
];

async function sheetPage() {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console ' + m.text()); });
  await page.goto('http://localhost:8401/avatar-3d/tabard/tools/anim-sheet.html');
  await page.waitForFunction(() => window.H?.ready, null, { timeout: 120000 });
  // in-page helpers: pose at a moment, mesh-based heights and depths
  await page.evaluate(() => {
    const H = window.H;
    H.poseAt = (a, name, time) => {
      a.t._mixer.stopAllAction(); a.t.play(name, 0); a.t.update(0);
      let tt = 0; const dt = 1 / 60;
      while (tt + dt <= time + 1e-6) { a.t.update(dt); tt += dt; }
      if (time - tt > 1e-6) a.t.update(time - tt);
      a.t.group.updateMatrixWorld(true);
    };
    H.bodyOf = a => { let b = null; a.t.root.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') b = o; }); return b; };
    // vertices whose strongest bone is one of `bones`
    H.vertsOf = (mesh, bones) => {
      const key = bones.join(','); mesh.userData.vcache ||= {}; if (mesh.userData.vcache[key]) return mesh.userData.vcache[key];
      const names = mesh.skeleton.bones.map(b => b.name), want = new Set(bones.map(n => names.indexOf(n)));
      const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, out = [];
      for (let i = 0; i < si.count; i++) { let best = -1, bw = -1; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > bw) { bw = sw.getComponent(i, k); best = si.getComponent(i, k); } if (want.has(best)) out.push(i); }
      return (mesh.userData.vcache[key] = out);
    };
    // one actor alone in the harness scene, a close camera on the part the report is about
    H.shootActor = (a, view, w, h, clip) => {
      const V = a.t.group.position.constructor;
      const target = /walk$/.test(clip) && clip === 'walk' ? new V(0, 0.6, 0) : /kneel|prof|forage/.test(clip) ? new V(0, 0.5, 0) : new V(0, 1.0, 0);
      const dist = clip === 'walk' ? 3.2 : /kneel|prof/.test(clip) ? 3.0 : 3.6;
      H.scene.add(a.t.group); const c = H.shoot(view, w, h, target, dist);
      const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(c, 0, 0);
      H.scene.remove(a.t.group); return out;
    };
    H.lowY = (mesh, bones) => { const v = new (mesh.position.constructor)(); let lo = Infinity; for (const i of H.vertsOf(mesh, bones)) { mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld); lo = Math.min(lo, v.y); } return lo; };
  });
  return page;
}

if (mode === 'measure') {
  const page = await sheetPage();
  const res = {};
  for (const body of ['male', 'female']) {
    res[body] = await page.evaluate(async ([body, STAFF, KNEEL]) => {
      const H = window.H, out = {};
      const BASE = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
      const r1 = x => Math.round(x * 10) / 10;
      // ---- #321 walk: trailing foot pitch through the cycle (foot -> ball line against its rest angle)
      {
        const a = await H.make(body, 'walk', BASE), t = a.t, S = t._extra.skeleton, R = S.rest;
        const dur = (a.t._mixer.stopAllAction(), t.play('walk', 0), t.duration());
        const restPitch = s => { const d = R['ball_' + s].p.clone().sub(R['foot_' + s].p); return Math.atan2(d.y, Math.hypot(d.x, d.z)); };
        const P = {}, toe = { l: [], r: [] };
        const mesh = H.bodyOf(a);
        for (let i = 0; i <= 108; i++) {
          const tt = i / 108 * dur; H.poseAt(a, 'walk', tt);
          for (const s of ['l', 'r']) {
            const f = t.bones['foot_' + s].getWorldPosition(new (t.group.position.constructor)()), b = t.bones['ball_' + s].getWorldPosition(f.clone());
            const d = b.clone().sub(f), pitch = (Math.atan2(d.y, Math.hypot(d.x, d.z)) - restPitch(s)) * 57.3;
            const lowBall = H.lowY(mesh, ['ball_' + s]), lowFoot = H.lowY(mesh, ['foot_' + s]);
            toe[s].push({ t: +tt.toFixed(3), pitch: r1(pitch), ballCm: r1(lowBall * 100), heelCm: r1(lowFoot * 100), toeBendDeg: r1(t.bones['ball_' + s].quaternion.angleTo(S.bind['ball_' + s].q) * 57.3) });
          }
        }
        const at = (s, tt) => toe[s].reduce((m, x) => Math.abs(x.t - tt) < Math.abs(m.t - tt) ? x : m);
        out.walk = { duration: +dur.toFixed(3), atReported: { l: at('l', 0.26), r: at('r', 0.26) },
          // the trailing (left) foot just after it leaves the ground: heel-up angle over the first 0.2 s of its swing
          leftSwingStart: toe.l.filter(x => x.t >= 0.10 && x.t <= 0.40), maxHeelUpDeg: r1(-Math.min(...toe.l.map(x => x.pitch))) };
      }
      // ---- #322 staff: head end above the grip
      out.staff = {};
      for (const clip of [...STAFF, 'poleIdle']) {
        const a = await H.make(body, clip, [...BASE, 'wpn_staff_halo']), t = a.t, x = t._extra;
        a.t._mixer.stopAllAction(); t.play(clip, 0); const dur = t.duration();
        const rows = [];
        for (let i = 0; i <= 60; i++) {
          const tt = i / 60 * dur; H.poseAt(a, clip, tt);
          const w = x.weaponInfo('r'); const M = w.holder.matrixWorld, V = t.group.position.constructor;
          const head = new V(0, 0, w.tip).applyMatrix4(M), butt = new V(0, 0, w.butt).applyMatrix4(M), grip = new V(0, 0, 0).applyMatrix4(M);
          rows.push({ t: +tt.toFixed(2), headAboveGrip: +(head.y - grip.y).toFixed(3), headY: +head.y.toFixed(2), buttY: +butt.y.toFixed(2),
            elbowDeg: r1(t.bones.lowerarm_r.quaternion.angleTo(S0(t, 'lowerarm_r')) * 57.3) });
        }
        out.staff[clip] = { duration: +dur.toFixed(2), minHeadAboveGrip: Math.min(...rows.map(r => r.headAboveGrip)), headDownShare: +(rows.filter(r => r.headAboveGrip < 0).length / rows.length).toFixed(2), rows: rows.filter((_, i) => i % 6 === 0) };
      }
      function S0(t, n) { return t._extra.skeleton.bind[n].q; }
      // ---- #323 kneeling: lowest foot / shin points (cm above ground) per clip, worst frame while a knee is down
      out.kneel = {};
      for (const clip of KNEEL) {
        const a = await H.make(body, clip, BASE), t = a.t, mesh = H.bodyOf(a);
        a.t._mixer.stopAllAction(); t.play(clip, 0); const dur = t.duration();
        let worst = null; const frames = [];
        for (let i = 0; i <= 48; i++) {
          const tt = i / 48 * dur; H.poseAt(a, clip, tt);
          const f = {}; for (const s of ['l', 'r']) f[s] = { foot: H.lowY(mesh, ['foot_' + s, 'ball_' + s]) * 100, shin: H.lowY(mesh, ['calf_' + s]) * 100 };
          const pelvis = t.bones.pelvis.getWorldPosition(new (t.group.position.constructor)()).y;
          const kneeY = s => t.bones['calf_' + s].getWorldPosition(new (t.group.position.constructor)()).y;
          const kneeDown = Math.min(kneeY('l'), kneeY('r')) < 0.2;
          const fl = { t: +tt.toFixed(2), pelvisCm: r1(pelvis * 100), l: { foot: r1(f.l.foot), shin: r1(f.l.shin) }, r: { foot: r1(f.r.foot), shin: r1(f.r.shin) } };
          frames.push(fl);
          if (kneeDown) {
            // the floating part: the kneeling leg's foot (lowest of foot / shin on that side is the shin) and the other foot
            const kneeling = kneeY('l') < kneeY('r') ? 'l' : 'r', other = kneeling === 'l' ? 'r' : 'l';
            const float = Math.max(f[kneeling].foot, f[other].foot);
            if (!worst || float > worst.float) worst = { ...fl, kneeling, float: r1(float), kneelFootCm: r1(f[kneeling].foot), kneelShinCm: r1(f[kneeling].shin), otherFootCm: r1(f[other].foot), kneeJointCm: r1(kneeY(kneeling) * 100) };
            const sink = Math.min(f.l.foot, f.r.foot); if (!worst.sink || sink < worst.sink) worst.sink = r1(sink);
          }
        }
        out.kneel[clip] = { duration: +dur.toFixed(2), worst, frames: frames.filter((_, i) => i % 4 === 0) };
      }
      return out;
    }, [body, STAFF, KNEEL]);
    // ---- #324 sack walk: right forearm / hand inside the trunk (separate evaluate: the depth test is heavier)
    res[body].sack = await page.evaluate(async body => {
      const H = window.H, out = {};
      const BASE = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
      for (const clip of ['carrySackWalk', 'carrySack']) {
        const a = await H.make(body, clip, BASE), t = a.t, mesh = H.bodyOf(a);
        const V = t.group.position.constructor;
        a.t._mixer.stopAllAction(); t.play(clip, 0); const dur = t.duration();
        const arm = H.vertsOf(mesh, ['lowerarm_r', 'hand_r']);   // (the upper arm meets the trunk at the armpit by design)
        const trunk = H.vertsOf(mesh, ['spine_01', 'spine_02', 'spine_03', 'pelvis', 'clavicle_r', 'clavicle_l', 'neck_01']);
        // trunk normals in the bind pose, turned with the vertex's strongest bone each frame
        const nAttr = mesh.geometry.attributes.normal, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
        const strongest = i => { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > w) { w = sw.getComponent(i, k); b = si.getComponent(i, k); } return b; };
        const rows = [];
        for (let f = 0; f <= 64; f++) {
          const tt = f / 64 * dur; H.poseAt(a, clip, tt);
          mesh.skeleton.update();
          const P = new V(), tp = [], tn = [];
          for (const i of trunk) {
            mesh.getVertexPosition(i, P); const p = P.clone().applyMatrix4(mesh.matrixWorld);
            const b = strongest(i), m = mesh.skeleton.bones[b].matrixWorld.clone().multiply(mesh.skeleton.boneInverses[b]).multiply(mesh.bindMatrix);
            const n = new V().fromBufferAttribute(nAttr, i).transformDirection(m);
            tp.push(p); tn.push(n);
          }
          let deep = 0, where = null;
          for (const i of arm) {
            mesh.getVertexPosition(i, P); const p = P.clone().applyMatrix4(mesh.matrixWorld);
            let bi = -1, bd = Infinity; for (let j = 0; j < tp.length; j++) { const d = tp[j].distanceToSquared(p); if (d < bd) { bd = d; bi = j; } }
            const s = p.clone().sub(tp[bi]).dot(tn[bi]);
            if (-s > deep && Math.sqrt(bd) < 0.08) { deep = -s; where = mesh.skeleton.bones[strongest(i)].name; }
          }
          rows.push({ t: +tt.toFixed(2), deepCm: Math.round(deep * 1000) / 10, where });
        }
        const w = rows.reduce((m, r) => r.deepCm > m.deepCm ? r : m, rows[0]);
        out[clip] = { duration: +dur.toFixed(2), worstDeepCm: w.deepCm, worstAt: w.t, worstWhere: w.where, framesInside: rows.filter(r => r.deepCm > 0.5).length + ' of ' + rows.length, rows: rows.filter((_, i) => i % 4 === 0) };
      }
      return out;
    }, body);
    console.log(body, JSON.stringify({
      walk: res[body].walk.atReported, maxHeelUp: res[body].walk.maxHeelUpDeg,
      staff: Object.fromEntries(Object.entries(res[body].staff).map(([k, v]) => [k, [v.minHeadAboveGrip, v.headDownShare]])),
      kneel: Object.fromEntries(Object.entries(res[body].kneel).filter(([, v]) => v.worst).map(([k, v]) => [k, [v.worst.t, v.worst.kneeling, 'foot', v.worst.kneelFootCm, 'shin', v.worst.kneelShinCm, 'other', v.worst.otherFootCm]])),
      sack: Object.fromEntries(Object.entries(res[body].sack).map(([k, v]) => [k, [v.worstDeepCm, v.worstAt, v.worstWhere, v.framesInside]])),
    }));
  }
  writeFileSync(new URL(`numbers-${tag}.json`, OUT), JSON.stringify(res, null, 1));
  console.log('wrote', `numbers-${tag}.json`);
}

if (mode === 'shots') {
  // Tabard man + woman: each moment from two views (the report's and a second one)
  const page = await sheetPage();
  for (const m of MOMENTS) {
    const url = await page.evaluate(async m => {
      const H = window.H, BASE = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
      const items = m.hold === 'staff' ? [...BASE, 'wpn_staff_halo'] : BASE;
      const views = m.view === 'side' ? ['side', 'front34'] : m.view === 'back' ? ['back', 'side'] : ['back34', 'front'];
      const cw = 360, ch = 440, cv = document.createElement('canvas'); cv.width = cw * 4; cv.height = ch + 30;
      const g = cv.getContext('2d'); g.fillStyle = '#16181d'; g.fillRect(0, 0, cv.width, cv.height);
      g.fillStyle = '#ddd'; g.font = 'bold 16px sans-serif'; g.fillText(`${m.id}: ${m.clip} at ${m.t} s — man (left two), woman (right two)`, 10, 21);
      let col = 0;
      for (const body of ['male', 'female']) {
        const a = await H.make(body, m.clip, items);
        H.poseAt(a, m.clip, m.t);
        const sc = a.t.group.parent || null; // shoot() draws the shared scene: add the actor for the picture
        window.__scene ||= null;
        for (const v of views) {
          const c = H.shootActor(a, v, cw, ch, m.clip);
          g.drawImage(c, col * cw, 30); g.fillStyle = '#9aa'; g.font = '12px sans-serif'; g.fillText(`${body} · ${v}`, col * cw + 6, 46); col++;
        }
      }
      return cv.toDataURL('image/png');
    }, m).catch(e => { errors.push(e.message); return null; });
    if (url) save(`${tag}-${m.id}-tabard.png`, url);
  }
  await page.close();
  // the guest model (his v2 body) beside nothing, desktop + phone
  for (const [label, vp] of [['desktop', { width: 1366, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
    const gp = await browser.newPage({ viewport: vp, deviceScaleFactor: vp.width < 500 ? 2 : 1, isMobile: vp.width < 500, hasTouch: vp.width < 500 });
    gp.on('pageerror', e => errors.push('guest pageerror ' + e.message));
    await gp.route('http://localhost:8600/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null }) }));
    await gp.goto('http://localhost:8401/guest/4u49q8dfs3/?skeleton=0');
    await gp.waitForFunction(() => window.__guest?.ready, null, { timeout: 180000 });
    for (const m of MOMENTS) {
      await gp.evaluate(async m => {
        const G = window.__guest; G.manual = true;
        await G.hold(m.hold || 'none'); G.play(m.clip, 0);
        for (let i = 0; i < 4; i++) { G.step(1 / 60); await new Promise(r => setTimeout(r, 30)); }
        G.play(m.clip, 0); G.extras.seek(0); G.step(0);   // (the warm-up steps above moved the clip on: back to its start)
        let tt = 0; while (tt + 1 / 60 <= m.t + 1e-6) { G.step(1 / 60); tt += 1 / 60; }
        const cams = { side: [[4.4, 1.0, 0.1], [0, 0.8, 0]], back: [[0.4, 1.4, -4.8], [0, 1.0, 0]], back34: [[-3.0, 1.7, 3.3], [0, 1.1, 0]] };
        // the guest stage turns the model to face the camera's default; these views are in the model's own frame
        G.view(...cams[m.view]);
      }, m);
      await gp.waitForTimeout(150);
      const el = await gp.$('#stage');
      await el.screenshot({ path: new URL(`${tag}-${m.id}-guest-${label}.png`, OUT).pathname.replace(/^\/([A-Z]:)/, '$1') });
      console.log('wrote', `${tag}-${m.id}-guest-${label}.png`);
    }
    await gp.close();
  }
}
await browser.close();
if (errors.length) { console.log('ERRORS', errors.slice(0, 10)); process.exit(1); }
