// Picture sheets, frame strips and measurements for the extra clips (js/anims-extra.js). Driven by tests/anim-round.mjs
// through window.H. Each clip is shown with the gear it is meant for (GEAR below).
import * as THREE from 'three';
import { createTabard } from '../js/tabard.js';
import { addAnims, RUN } from '../js/anims-extra.js';
import { EXTRA } from '../js/anims-catalog.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const BASE = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
/** what each group holds (a clip may override) */
const GROUP_GEAR = {
  Move: ['sword_arming'], 'Hits & falls': ['sword_arming'], Sword: ['sword_arming'], 'Axe & mace': ['wpn_axe_bearded'],
  Dagger: ['wpn_dagger_rondel'], Spear: ['wpn_spear_partisan'], Staff: ['wpn_staff_halo'], 'Wand, orb & tome': ['wpn_wand_hoop', 'wpn_orb_armillary'],
  'Bow & crossbow': ['wpn_xbow_stirrup'], Shield: ['sword_arming', 'shield_heater'], 'Two-handers': ['wpn_gsword_ridgeback'],
  'Dual wield': ['sword_arming', 'off:wpn_sword_dunewind'], 'Bare hands': ['sword_arming'], Emotes: ['sword_arming', 'shield_heater'], 'Sit, ride & swim': [], Work: ['wpn_axe_bearded'], Fishing: [],
};
const CLIP_GEAR = { bow: ['wpn_bow_yew', 'wpn_quiver_hunt'], castBook: ['wpn_wand_hoop', 'wpn_tome_codex'], poleGuard: ['wpn_spear_ashleaf'], castPoint: ['wpn_wand_hoop'], wandCast: ['wpn_wand_forked'],
  dualStabR: ['wpn_dagger_fang', 'off:wpn_dagger_rondel'], dualStabL: ['wpn_dagger_fang', 'off:wpn_dagger_rondel'], dualFlurry: ['wpn_dagger_fang', 'off:wpn_dagger_rondel'], smash: ['wpn_mace_sixfold'], uppercut: ['wpn_mace_studball'], pickSwing: ['wpn_ghammer_crowbeak'],
  slam: ['wpn_ghammer_ironbound'], smash2h: ['wpn_gaxe_bardiche'], sweep: ['wpn_gaxe_twinmoon'], run: [], runOld: [],
  bowIdle: ['wpn_bow_yew', 'wpn_quiver_hunt'], crossbowIdle: ['wpn_xbow_stirrup'], twohandIdle: ['wpn_gsword_ridgeback'], poleIdle: ['wpn_staff_halo'], idleOld: [] };
export const gearFor = name => [...BASE, ...(CLIP_GEAR[name] ?? GROUP_GEAR[EXTRA[name]?.group] ?? [])];
// P1a: dual wield holds a real off-hand weapon ('off:<id>'); the old mirrored copy only when none is given
const offCopy = (name, items = gearFor(name)) => EXTRA[name]?.group === 'Dual wield' && !items.some(id => id.startsWith('off:'));

const actors = new Map();
async function make(body, name, items = gearFor(name)) {
  const key = body + '|' + items.join(',') + '|' + offCopy(name, items);
  if (actors.has(key)) return actors.get(key);
  const t = await createTabard({ body, items, clip: 'idle', calm: 0.6, texSize: 1024 });
  const x = await addAnims(t);
  if (offCopy(name, items)) x.offhandCopy(true);
  await x.preload();
  const a = { t, x }; actors.set(key, a); return a;
}

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2a2e36);
scene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 1.3));
const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(2, 4, 3); scene.add(key);
const fill = new THREE.DirectionalLight(0xaaccff, 0.7); fill.position.set(-3, 2, -2); scene.add(fill);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshLambertMaterial({ color: 0x3a404b })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
const grid = new THREE.GridHelper(8, 40, 0x55607a, 0x47505f); grid.position.y = 0.001; scene.add(grid);
const cam = new THREE.PerspectiveCamera(30, 0.75, 0.05, 50);
function shoot(view, w, h, target = V(0, 0.95, 0), dist = 4.6) {
  renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  const dirs = { front: V(0.05, 0.08, 1), side: V(-1, 0.1, 0.05), back34: V(-0.7, 0.2, -0.7), front34: V(0.75, 0.15, 0.8), low: V(0.6, -0.05, 1), back: V(0, 0.18, -1) };
  cam.position.copy(target).addScaledVector(dirs[view].clone().normalize(), dist); cam.lookAt(target);
  renderer.render(scene, cam);
  return renderer.domElement;
}
function poseAt(a, name, time) {
  a.t._mixer.stopAllAction();                     // a loop still playing would keep its place in time
  a.t.play(name, 0); a.t.update(0);
  let tt = 0; const dt = 1 / 60;
  while (tt + dt <= time + 1e-6) { a.t.update(dt); tt += dt; }
  if (time - tt > 1e-6) a.t.update(time - tt);
}
const durOf = (a, name) => { a.t._mixer.stopAllAction(); a.t.play(name, 0); return a.t.duration(); };

/** clips × moments; each clip one row (or two: front + side). Returns a PNG data URL. */
async function sheet({ clips, body = 'male', n = 6, views = ['front34'], cell = [170, 230], title = '' }) {
  const [cw, ch] = cell, rows = clips.flatMap(c => views.map(v => [c, v]));
  const cv = document.createElement('canvas'); cv.width = cw * n + 130; cv.height = ch * rows.length + 34;
  const g = cv.getContext('2d'); g.fillStyle = '#16181d'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#ddd'; g.font = 'bold 17px sans-serif'; g.fillText(title, 10, 23);
  for (const [ri, [clip, view]] of rows.entries()) {
    const a = await make(body, clip); scene.add(a.t.group);
    const D = durOf(a, clip), once = a.t._extra.clipFor(clip)?.userData.once ?? true;
    for (let i = 0; i < n; i++) {
      const time = once ? D * i / (n - 1) : D * i / n;
      poseAt(a, clip, time);
      g.drawImage(shoot(view, cw, ch), 130 + i * cw, 34 + ri * ch);
      g.fillStyle = '#9aa'; g.font = '11px sans-serif'; g.fillText(`${time.toFixed(2)}s`, 130 + i * cw + 5, 34 + ri * ch + 14);
    }
    g.fillStyle = '#eee'; g.font = 'bold 13px sans-serif'; g.fillText(clip, 6, 34 + ri * ch + ch / 2 - 8);
    g.fillStyle = '#aaa'; g.font = '11px sans-serif'; g.fillText(EXTRA[clip]?.label || '', 6, 34 + ri * ch + ch / 2 + 8); g.fillText(view, 6, 34 + ri * ch + ch / 2 + 22);
    scene.remove(a.t.group);
  }
  return cv.toDataURL('image/png');
}
/** a frame strip: one clip, many moments, man + woman, several views (to judge motion) */
async function strip({ clip, n = 12, views = ['side', 'front34'], bodies = ['male', 'female'], cell = [150, 220], title = '', times = null, items = null, camera = null }) {
  const rows = bodies.flatMap(b => views.map(v => [b, v]));
  const cv = document.createElement('canvas'); cv.width = cell[0] * n + 90; cv.height = cell[1] * rows.length + 34;
  const g = cv.getContext('2d'); g.fillStyle = '#16181d'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#ddd'; g.font = 'bold 17px sans-serif'; g.fillText(title, 10, 23);
  for (const [ri, [body, view]] of rows.entries()) {
    const a = await make(body, clip, items || undefined); scene.add(a.t.group);
    const D = durOf(a, clip), once = a.t._extra.clipFor(clip)?.userData.once ?? !/run/i.test(clip);
    for (let i = 0; i < n; i++) {
      const time = times ? times[i] : once ? D * i / (n - 1) : D * i / n;
      poseAt(a, clip, time);
      g.drawImage(shoot(view, cell[0], cell[1], camera ? V(...camera.target) : V(0, 0.95, 0), camera?.dist ?? 4.4), 90 + i * cell[0], 34 + ri * cell[1]);
      g.fillStyle = '#9aa'; g.font = '11px sans-serif'; g.fillText(`${time.toFixed(2)}s`, 90 + i * cell[0] + 5, 34 + ri * cell[1] + 14);
    }
    g.fillStyle = '#ddd'; g.font = '13px sans-serif'; g.fillText(body, 6, 34 + ri * cell[1] + cell[1] / 2); g.fillText(view, 6, 34 + ri * cell[1] + cell[1] / 2 + 16);
    scene.remove(a.t.group);
  }
  return cv.toDataURL('image/png');
}

/**
 * Weapon idles, old vs new (owner 2026-12-03): rows = body × [old idle, new idle] (or any clip list), columns = views.
 * items: the outfit + weapon worn. Returns a PNG data URL.
 */
async function compare({ items, clips = ['idleOld', 'idle'], bodies = ['male', 'female'], views = ['front', 'side', 'front34'], time = 0.8, cell = [230, 330], title = '', labels = {}, target = [0, 0.98, 0], dist = 3.6 }) {
  const rows = bodies.flatMap(b => clips.map(c => [b, c]));
  const cv = document.createElement('canvas'); cv.width = cell[0] * views.length + 120; cv.height = cell[1] * rows.length + 34;
  const g = cv.getContext('2d'); g.fillStyle = '#16181d'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#ddd'; g.font = 'bold 16px sans-serif'; g.fillText(title, 10, 23);
  for (const [ri, [body, clip]] of rows.entries()) {
    const a = await make(body, 'idle', items); scene.add(a.t.group);
    poseAt(a, clip, time);
    for (const [vi, view] of views.entries()) g.drawImage(shoot(view, cell[0], cell[1], V(...target), dist), 120 + vi * cell[0], 34 + ri * cell[1]);
    g.fillStyle = '#eee'; g.font = 'bold 13px sans-serif'; g.fillText(body, 6, 34 + ri * cell[1] + cell[1] / 2 - 10);
    g.fillStyle = '#aaa'; g.font = '12px sans-serif'; g.fillText(labels[clip] || clip, 6, 34 + ri * cell[1] + cell[1] / 2 + 8);
    g.fillText('(' + (a.t._extra.current || 'library idle') + ')', 6, 34 + ri * cell[1] + cell[1] / 2 + 24);
    scene.remove(a.t.group);
  }
  views.forEach((v, i) => { g.fillStyle = '#9aa'; g.font = '11px sans-serif'; g.fillText(v, 120 + i * cell[0] + 6, 34 + 13); });
  return cv.toDataURL('image/png');
}

/** build every extra clip on a body: time, IK misses, wrist limits, body clearance left over */
async function buildAll(body) {
  const out = [];
  for (const name of Object.keys(EXTRA)) {
    const a = await make(body, name);
    const t0 = performance.now(); let c, err = null;
    try { c = a.t._extra.clipFor(name); } catch (e) { err = e.message + ' ' + (e.stack || '').split('\n')[1]; }
    const ms = performance.now() - t0;
    const M = c?.userData.metrics || [];
    const mx = k => +(Math.max(0, ...M.map(m => +(m[k] || 0))) * (k.startsWith('wrist') ? 57.3 : 100)).toFixed(1);
    out.push({ name, ms: Math.round(ms), dur: c ? +c.duration.toFixed(2) : 0, err, legErrCm: mx('legErr'), reachLcm: mx('reachL'), reachCm: mx('reach'), wristRdeg: mx('wristR'), wristLdeg: mx('wristL'), clearRcm: mx('clearR'), clearLcm: mx('clearL'), missLcm: mx('missL') });
  }
  return out;
}

/**
 * Foot sliding on a looping gait: the planted contact point (heel or ball, whichever is lower) should move backwards at
 * the gait's own speed. For the new run that speed is authored (RUN.speed); the library walk has no root motion, so its
 * speed is taken as the planted point's mean backward speed (the best case for it) and the slide is what is left.
 */
async function slide(body, clip) {
  const a = await make(body, clip, BASE), t = a.t, S = t._extra.skeleton, R = S.rest;
  t.play(clip, 0); t.update(0);
  const dur = t.duration();
  const sole = {};
  for (const s of ['l', 'r']) {
    const inv = R['foot_' + s].q.clone().invert(), ank = R['foot_' + s].p, ball = R['ball_' + s].p;
    sole[s] = { heel: V(ank.x, 0, ank.z - 0.045).sub(ank).applyQuaternion(inv), ball: V(ball.x, 0, ball.z).sub(ank).applyQuaternion(inv) };
  }
  const N = Math.round(dur * 120), dt = dur / N;
  for (let f = 0; f < N; f++) t.update(dt);
  const samples = [];
  for (let f = 0; f <= N; f++) {
    if (f) t.update(dt);
    t.group.updateMatrixWorld(true);
    const s = {};
    for (const side of ['l', 'r']) { const M = t.bones['foot_' + side].matrixWorld; s[side] = { heel: sole[side].heel.clone().applyMatrix4(M), ball: sole[side].ball.clone().applyMatrix4(M) }; }
    s.pelvis = V().setFromMatrixPosition(t.bones.pelvis.matrixWorld); s.head = V().setFromMatrixPosition(t.bones.Head.matrixWorld);
    samples.push(s);
  }
  const authored = clip === 'run' ? t._extra.clipFor('run').userData.speed : null;
  const sides = {}; let vSum = 0, vN = 0;
  for (const side of ['l', 'r']) {
    const low = samples.map(s => s[side].heel.y < s[side].ball.y ? 'heel' : 'ball');
    const ys = samples.map((s, i) => s[side][low[i]].y), lo = Math.min(...ys);
    const planted = ys.map(y => y < lo + 0.012);
    sides[side] = { planted, low, lift: Math.max(...samples.map(s => s[side].ball.y)) - lo };
    for (let i = 1; i < samples.length; i++) if (planted[i] && planted[i - 1] && low[i] === low[i - 1]) { vSum += -(samples[i][side][low[i]].z - samples[i - 1][side][low[i]].z) / dt; vN++; }
  }
  const v = authored ?? vSum / Math.max(1, vN);
  const out = { body, clip, seconds: +dur.toFixed(3), speed: +v.toFixed(2), speedFrom: authored ? 'authored' : 'measured (no root motion)', stride: +(v * dur).toFixed(2), feet: {} };
  for (const side of ['l', 'r']) {
    const { planted, low } = sides[side]; let slideM = 0, worstStep = 0, worstAt = null, stances = 0, run = false;
    for (let i = 1; i < samples.length; i++) {
      if (planted[i] && planted[i - 1] && low[i] === low[i - 1]) {
        if (!run) stances++; run = true;
        const k = low[i], dz = samples[i][side][k].z - samples[i - 1][side][k].z + v * dt, dx = samples[i][side][k].x - samples[i - 1][side][k].x;
        const d = Math.hypot(dz, dx); slideM += d; if (d / dt > worstStep) { worstStep = d / dt; worstAt = +(i / N).toFixed(3) + ' ' + k + ' dz' + (dz * 100).toFixed(2) + ' dx' + (dx * 100).toFixed(2); }
      } else run = false;
    }
    out.feet[side] = { slideCmPerStep: +(slideM * 100 / Math.max(1, stances)).toFixed(2), worstSlipCmPerS: +(worstStep * 100).toFixed(1), worstAt, plantedShare: +(planted.filter(Boolean).length / planted.length).toFixed(2), liftCm: +(sides[side].lift * 100).toFixed(1) };
  }
  const py = samples.map(s => s.pelvis.y), hy = samples.map(s => s.head.y);
  out.hipBobCm = +((Math.max(...py) - Math.min(...py)) * 100).toFixed(1);
  out.headBobCm = +((Math.max(...hy) - Math.min(...hy)) * 100).toFixed(1);
  return out;
}

window.H = { make, sheet, strip, compare, buildAll, slide, gearFor, RUN, ready: true };
document.getElementById('out').textContent = 'ready';
