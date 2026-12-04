// Animation glitch finder: plays every clip on a real Tabard body (no drawing) at 60 fps for two full loops and flags
// any frame where a bone turns further than it should in 1/60 s — a one-frame pop to the T-pose, an arm spinning
// round, a jump at the loop seam. Also plays each one-shot straight into the next (as the game does) to catch blends.
// node avatar-3d/tabard/tests/qa-anim.mjs [body] [--json out.json]   (dev server 8401 must be up)
import { chromium } from 'playwright';
const body = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'male';
const out = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : null;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto('http://localhost:8401/avatar-3d/tabard/index.html?tab=dress');
await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
const res = await page.evaluate(async body => {
  const { createTabard, CLIPS } = await import('./js/tabard.js');
  const THREE = await import('three');
  const watch = ['pelvis', 'spine_02', 'Head', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r'];
  const q = new THREE.Quaternion();
  const report = [];
  const t = await createTabard({ body, items: [], clip: 'idle', calm: 0.35 });
  const snap = () => { t.group.updateMatrixWorld(true); return watch.map(n => t.bones[n].getWorldQuaternion(new THREE.Quaternion())); };
  // the bind pose, read without leaving it on the bones (three.js skips writing unchanged values, so a reset bone would stick)
  const rest = (() => { const keep = Object.values(t.bones).map(b => [b, b.quaternion.clone(), b.position.clone()]);
    t.root.traverse(o => { if (o.isSkinnedMesh) o.skeleton.pose(); }); const r = snap();
    for (const [b, q, p] of keep) { b.quaternion.copy(q); b.position.copy(p); } return r; })();
  // vertex jumps (owner round G 2026-12-03: "a single frame where triangles blow up huge and cross the screen" at the
  // start of a two-handed swing — a hand bone's turn had grown to 500 000 times unit length): every frame, a sample of
  // every mesh's vertices (skinned ones through their bones) must not move further than a body can in 1/60 s
  // metres per frame: a body part (the library's lunging sword swing moves a hand ~0.4) / a held weapon's tip (a fast
  // great-sword spin ~0.75); the blow-up was kilometres
  const VJ = { skinned: 0.6, rigid: 1.5 };
  const vjump = [];
  const _v = new THREE.Vector3();
  const vsnap = () => { const out = []; t.group.traverse(m => { if (!m.isMesh) return; for (let p = m; p; p = p.parent) if (p.visible === false) return;   // (shown only: the bow's arrow appears at the hand)
     const p = m.geometry.attributes.position, st = Math.max(1, Math.floor(p.count / 300)), a = [];
    for (let i = 0; i < p.count; i += st) { if (m.isSkinnedMesh) m.getVertexPosition(i, _v); else _v.fromBufferAttribute(p, i); _v.applyMatrix4(m.matrixWorld); a.push(_v.x, _v.y, _v.z); } out.push([m, a]); }); return out; };
  const LIMIT = 0.5;      // radians a bone may turn in one 1/60 s frame (~29°) — fast swings stay well under
  async function run(label, seq) {
    let prev = null, worst = { d: 0 }, vprev = null, vworst = 0;
    for (const [clip, secs] of seq) {
      t.play(clip, 0.15);
      for (let f = 0; f < Math.round(secs * 60); f++) {
        t.update(1 / 60);
        const s = snap();
        if (prev) s.forEach((qq, i) => {
          const d = qq.angleTo(prev[i]);
          const toRest = qq.angleTo(rest[i]);
          if (d > worst.d) worst = { d, bone: watch[i], clip, f, toRest };
          if (d > LIMIT) report.push({ label, clip, frame: f, bone: watch[i], jumpDeg: Math.round(d * 57.3), restDeg: Math.round(toRest * 57.3), w: t._mixer ? t._mixer._actions.filter(a => a.getEffectiveWeight() > 0).map(a => a._clip.name + ':' + a.getEffectiveWeight().toFixed(2) + ' t' + a.time.toFixed(2) + (a.paused ? 'P' : '')).join(' ') : '' });
        });
        prev = s;
        const vs = vsnap();
        if (vprev) for (const [m, a] of vs) {
          const b = vprev.get(m); if (!b || b.length !== a.length) continue;
          const lim = m.isSkinnedMesh ? VJ.skinned : VJ.rigid;
          for (let i = 0; i < a.length; i += 3) { const dd = Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]); if (!(dd <= vworst)) vworst = dd; if (!(dd <= lim)) { vjump.push({ label, clip, frame: f, mesh: m.name || m.parent?.name, cm: Math.round(dd * 100) }); break; } }
        }
        vprev = new Map(vs);
      }
    }
    return { label, worstDeg: Math.round(worst.d * 57.3), at: worst, vertexCm: Math.round(vworst * 100) };
  }
  const worsts = [];
  for (const k of Object.keys(CLIPS)) { const d = t.duration && (t.play(k, 0), t.duration()); worsts.push(await run(k, [[k, Math.max(2.2, d * 2.2)]])); }
  // the game's usual chains
  for (const chain of [[['idle', 1], ['attack', 1.2], ['idle', 1]], [['idle', 0.5], ['death', 2.5], ['ready', 1]], [['walk', 1], ['hit', 0.5], ['walk', 1]], [['ready', 0.5], ['punch', 0.8], ['ready', 0.5]],
    [['idle', 0.6], ['attack', 0.07], ['hit', 0.07], ['punch', 0.07], ['idle', 0.07], ['hit', 0.05], ['walk', 0.8]]])   // clip changes inside a fade
    worsts.push(await run(chain.map(c => c[0]).join('>'), chain));
  // the extra clips (js/anims-extra.js, animation round 2026-12-03): each one alone, then from idle into it and back —
  // the way a game plays a strike or an emote. A pop on the clip change fails, as above.
  const { addAnims } = await import('./js/anims-extra.js');
  const x = await addAnims(t); await x.preload();
  for (const k of x.names) {
    t.play(k, 0); const d = t.duration();
    worsts.push(await run(k, [[k, Math.max(1.2, d * 1.6)]]));
    worsts.push(await run('idle>' + k + '>idle', [['idle', 0.4], [k, d + 0.1], ['idle', 0.6]]));
  }
  // weapon idles (js/anims-stance.js, 2026-12-03): with each kind of weapon in the hand, idle (now the weapon's own idle)
  // into walk, run and back, and into its attack and back — then the weapon taken away while standing (back to the plain
  // idle by itself). A pop on any change fails, as above.
  for (const [w, atk] of [['wpn_bow_yew', 'bow'], ['wpn_xbow_stirrup', 'shoot'], ['wpn_gsword_ridgeback', 'twohand'], ['wpn_gaxe_headsman', 'slam'], ['wpn_staff_halo', 'castStaff'], ['wpn_spear_partisan', 'thrust2h']]) {
    await t.equip('mainhand', w);
    // settle into the new weapon's idle first (G21, 2026-12-04: the instant swap from the great axe's pose to a 2 m staff
    // swung its tip 1.53 m in one frame of the fade — the swap, not a stance change; a game swaps behind a sheathe)
    t.play('idle', 0); for (let f = 0; f < 30; f++) t.update(1 / 60);
    worsts.push(await run(`[${w}] idle>walk>run>walk>idle`, [['idle', 1.4], ['walk', 0.8], ['run', 0.8], ['walk', 0.5], ['idle', 1.4]]));
    const d = x.duration(atk);   // (not play(atk, 0): that left the attack at full weight under the next idle)
    worsts.push(await run(`[${w}] idle>${atk}>idle`, [['idle', 0.8], [atk, d + 0.1], ['idle', 1.2]]));
    worsts.push(await run(`[${w}] ready>idleOld>idle`, [['ready', 0.6], ['idleOld', 0.8], ['idle', 0.8]]));
  }
  // round G (2026-12-03): the authored strikes and the main-hand casts with what they are meant for, from idle and back
  // (and a one-shot left to settle into the idle by itself)
  for (const [main, off, clips] of [['wpn_gsword_ridgeback', null, ['twohand', 'slam', 'sweep', 'spinSweep', 'overhead2h', 'smash2h', 'whirl']],
    ['sword_arming', 'shield_heater', ['slash', 'slashBack', 'attack']], ['wpn_wand_hoop', 'shield_heater', ['wandCast', 'castPoint', 'cast', 'channel']], ['wpn_wand_hoop', 'wpn_orb_armillary', ['orbCast', 'orbChannel']]]) {
    await t.equip('mainhand', main); await t.equip('offhand', off);
    await x.preload(clips.filter(c => x.names.includes(c)));
    for (const c of clips) { const d = x.names.includes(c) ? x.duration(c) : (t.play(c, 0), t.duration()); worsts.push(await run(`[${main}+${off || '-'}] idle>${c}>settle`, [['idle', 0.6], [c, d + 0.8]])); }
  }
  await t.equip('offhand', null);
  await t.equip('mainhand', null);
  worsts.push(await run('[weapon put away] idle', [['idle', 1.0]]));
  // lying down: once a held clip (death) has ended nothing may keep moving (2026-11-23: arms spun while knocked down)
  t.play('death', 0.06); for (let f = 0; f < 160; f++) t.update(1 / 60);
  const held0 = snap(); for (let f = 0; f < 240; f++) t.update(1 / 60);
  const drift = snap().map((qq, i) => [watch[i], Math.round(qq.angleTo(held0[i]) * 57.3)]).filter(x => x[1] > 1);
  // T-pose share: how far the blended pose falls toward the bind pose during fast changes — the sum of weights must stay 1
  let minSum = 1;
  t.play('idle', 0); for (let f = 0; f < 30; f++) t.update(1 / 60);
  for (const k of ['attack', 'hit', 'punch', 'idle', 'hit', 'walk', 'death', 'ready']) { t.play(k, 0.15); for (let f = 0; f < 4; f++) { t.update(1 / 60); minSum = Math.min(minSum, t._mixer._actions.reduce((s, a) => s + (a.isScheduled() && a.enabled ? a.getEffectiveWeight() : 0), 0)); } }
  return { report, worsts, drift, minSum, vjump };
}, body);
const seen = new Set();
for (const r of res.report) { const k = r.label + r.clip + r.bone; if (seen.has(k)) continue; seen.add(k); console.log(`JUMP ${r.label} [${r.clip}] frame ${r.frame} ${r.bone} ${r.jumpDeg}° (now ${r.restDeg}° from rest) ${r.w}`); }
for (const w of res.worsts) console.log(`${w.label.padEnd(28)} worst ${String(w.worstDeg).padStart(3)}°  ${w.at.bone || ''} [${w.at.clip || ''}] f${w.at.f ?? ''}  vertex ${w.vertexCm} cm`);
for (const v of res.vjump.slice(0, 40)) console.log(`VERTEX JUMP ${v.label} [${v.clip}] frame ${v.frame} ${v.mesh} ${v.cm} cm in one frame`);
console.log(`held death drift: ${res.drift.length ? res.drift.map(d => d.join(' ') + '°').join(', ') : 'none'}`);
console.log(`lowest weight sum during fast changes: ${res.minSum.toFixed(3)} (below 1 = part T-pose)`);
// fail on: any vertex jumping too far in one frame, anything drifting while lying down, weights under 1, or a jump on a clip change (frame 0 of a chain step)
const bad = res.vjump.length > 0 || res.drift.length > 0 || res.minSum < 0.99 || res.report.some(r => r.label.includes('>') && r.frame === 0 && r.jumpDeg > 45);
console.log(bad ? 'ANIM QA: FAIL' : 'ANIM QA: OK');
if (out) (await import('node:fs')).writeFileSync(out, JSON.stringify({ ...res, ok: !bad }, null, 1));
process.exitCode = bad ? 1 : 0;
await browser.close();
