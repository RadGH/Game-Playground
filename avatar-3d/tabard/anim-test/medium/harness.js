// Test harness for tabard-anims.js: picture sheets and measurements. Driven by run.mjs (window.H.*).
import * as THREE from 'three';
import { createTabard, CLIPS } from '../../js/tabard.js';
import { bodyColliders } from '../../js/cloth.js';
import { addAnims } from './tabard-anims.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// what each test wears (Tabard items) and holds
const KITS = {
  twohand: { set: 'knight', drop: ['offhand'], main: 'fal:wraith-greatsword' },
  dual: { set: 'leather', drop: ['offhand'], main: 'sword_arming', offCopy: true },
  bow: { set: 'ranger', drop: ['back'], main: 'bow_horn' },
  run: { set: 'leather', drop: ['offhand', 'mainhand'] },
};
const actors = {};
async function make(body, kit) {
  const k = KITS[kit], key = body + ':' + kit;
  if (actors[key]) return actors[key];
  const D = await (await import('../../js/tabard.js')).loadTabardData();
  const items = D.items.sets[k.set].items.filter(id => !(k.drop || []).includes(D.items.items[id]?.slot) && D.items.items[id]?.slot !== 'mainhand');
  if (k.main) items.push(k.main);
  const t = await createTabard({ body, items, clip: 'idle', calm: 0.6, texSize: 1024 });
  const x = await addAnims(t);
  if (k.offCopy) x.offhandCopy(true);
  return actors[key] = { t, x };
}

// ---- rendering
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2a2e36);
scene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 1.3));
const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(2, 4, 3); scene.add(key);
const fill = new THREE.DirectionalLight(0xaaccff, 0.7); fill.position.set(-3, 2, -2); scene.add(fill);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshLambertMaterial({ color: 0x3a404b })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
const grid = new THREE.GridHelper(6, 30, 0x55607a, 0x47505f); grid.position.y = 0.001; scene.add(grid);
const cam = new THREE.PerspectiveCamera(30, 0.75, 0.05, 50);
function shoot(view, w, h, target = V(0, 1.0, 0), dist = 5.2) {
  renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  const dirs = { front: V(0.25, 0.12, 1), side: V(-1, 0.12, 0.05), back34: V(-0.7, 0.2, -0.7), front34: V(0.75, 0.15, 0.8) };
  cam.position.copy(target).addScaledVector(dirs[view].normalize(), dist); cam.lookAt(target);
  renderer.render(scene, cam);
  return renderer.domElement;
}
/** step an actor to `time` seconds into clip `name` (from its start; extra or library clip) */
function poseAt(a, name, time, lib = false) {
  if (lib) a.t.play(name, 0); else a.x.play(name, 0);
  a.t.update(0);
  let tt = 0; const dt = 1 / 60;
  while (tt + dt <= time + 1e-6) { a.t.update(dt); tt += dt; }
  if (time - tt > 1e-6) a.t.update(time - tt);
}

/**
 * One sheet: columns = moments across the clip, rows = (male, female) × (front, side). `clips` may hold a library
 * clip name with lib: true (the old run). Returns a PNG data URL.
 */
async function sheet({ times = null, kit, clip, n = times ? times.length : 8, lib = false, title = '', cell = [220, 300], bodies = ['male', 'female'], views = ['front', 'side'], dur = null, rows = null }) {
  const [cw, ch] = cell;
  const rowList = rows || bodies.flatMap(b => views.map(v => ({ body: b, view: v, kit, clip, lib, times })));
  const cv = document.createElement('canvas'); cv.width = cw * n + 90; cv.height = ch * rowList.length + 36;
  const g = cv.getContext('2d'); g.fillStyle = '#16181d'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#ddd'; g.font = 'bold 18px sans-serif'; g.fillText(title, 10, 24);
  for (const [ri, r] of rowList.entries()) {
    const a = await make(r.body, r.kit);
    scene.add(a.t.group);
    const d = r.dur || dur || (r.lib ? a.t.duration() || 0.8 : a.x.duration(r.clip));
    if (r.lib) { a.t.play(r.clip, 0); }
    const D = r.lib ? (a.t.play(r.clip, 0), a.t.duration()) : d;
    for (let i = 0; i < n; i++) {
      const time = r.times ? r.times[i] : (r.loop ?? (r.clip === 'run2' || r.lib)) ? D * i / n : D * i / (n - 1);
      poseAt(a, r.clip, time, r.lib);
      const img = shoot(r.view, cw, ch, V(0, 1.0, 0), r.dist || 4.4);
      g.drawImage(img, 90 + i * cw, 36 + ri * ch);
      g.fillStyle = '#9aa'; g.font = '12px sans-serif'; g.fillText(`${time.toFixed(2)}s`, 90 + i * cw + 6, 36 + ri * ch + 16);
    }
    g.fillStyle = '#ddd'; g.font = '13px sans-serif';
    const label = [r.label || `${r.body}`, r.view];
    label.forEach((s, k) => g.fillText(s, 6, 36 + ri * ch + ch / 2 + k * 16));
    scene.remove(a.t.group);
  }
  return cv.toDataURL('image/png');
}

// ---- measurements
const tmp = V(), tmp2 = V();
const palm = side => side === 'r' ? V(-0.034, 0.0765, 0.010) : V(0.034, 0.0765, 0.010);
function segDist(p, a, b) { const ab = b.clone().sub(a); const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return p.distanceTo(a.clone().addScaledVector(ab, t)); }
function capDist(p, c) { return segDist(p, V(...c.a), V(...c.b)) - c.r; }

/** every frame of a clip on one body: hand-to-grip, poke-through, wrist / reach notes */
async function measure(body, kit, clip) {
  const a = await make(body, kit), t = a.t;
  scene.add(t.group);
  let bodyMesh = null; t.root.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') bodyMesh = o; });
  const cols = bodyColliders(bodyMesh, t.bones, ['torso', 'pelvis', 'thighs', 'calves', 'arms', 'neck', 'shoulders']);
  const dur = a.x.duration(clip), N = Math.round(dur * 60);
  a.x.play(clip, 0); t.update(0);
  const wr = a.x.weaponInfo('r'), wl = a.x.weaponInfo('l');
  // weapon sample points (holder-local), every ~3 cm along the weapon's bounding box middle line + its outline points
  const wpts = w => { if (!w) return []; const pts = []; w.holder.updateWorldMatrix(true, true); const inv = w.holder.matrixWorld.clone().invert();
    w.holder.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position, mm = inv.clone().multiply(m.matrixWorld); const step = Math.max(1, Math.floor(p.count / 300));
      for (let i = 0; i < p.count; i += step) pts.push(V().fromBufferAttribute(p, i).applyMatrix4(mm)); }); return pts; };
  const W = { r: wpts(wr), l: wpts(wl) };
  const res = { body, kit, clip, frames: N + 1, grip: { r: [], l: [] }, poke: { weaponFrames: 0, weaponPts: 0, armFrames: 0, armPts: 0, worst: 0, worstAt: null, where: {} }, meta: [] };
  const head = () => { const c = V(0, 0.09, 0.02).applyMatrix4(t.bones.Head.matrixWorld); return { a: c.toArray(), b: c.toArray(), r: 0.105 }; };
  for (let f = 0; f <= N; f++) {
    if (f) t.update(1 / 60);
    t.group.updateMatrixWorld(true); cols.update();
    const H = head();
    const all = [...cols.list.map(c => ({ ...c, name: c.src.bone })), { ...H, name: 'Head' }];
    // hands to grips
    const pr = palm('r').applyMatrix4(t.bones.hand_r.matrixWorld), pl = palm('l').applyMatrix4(t.bones.hand_l.matrixWorld);
    if (kit === 'twohand' && wr) {
      const M = wr.holder.matrixWorld, s = wr.scale;
      res.grip.r.push(pr.distanceTo(V().setFromMatrixPosition(M)));
      const a0 = V(0, 0, wr.butt).applyMatrix4(M), a1 = V(0, 0, 0.03 / s).applyMatrix4(M);
      const mm = a.x.clipFor(clip).userData.metrics[Math.min(f, N)];
      if ((mm.wL ?? 0) >= 0.99) res.grip.l.push(segDist(pl, a0, a1)); else (res.gripLoose ||= []).push(+(segDist(pl, a0, a1) * 100).toFixed(1));
    } else if (kit === 'dual') {
      if (wr) res.grip.r.push(pr.distanceTo(V().setFromMatrixPosition(wr.holder.matrixWorld)));
      if (wl) res.grip.l.push(pl.distanceTo(V().setFromMatrixPosition(wl.holder.matrixWorld)));
    } else if (kit === 'bow' && wl) {
      res.grip.l.push(pl.distanceTo(V().setFromMatrixPosition(wl.holder.matrixWorld)));
      const m = a.x.clipFor(clip).userData.metrics[Math.min(f, N)];
      if (m.draw && m.draw.k > 0.02 && !m.draw.released) {
        // the draw hand vs the string point it should hold (body frame -> world)
        const want = m.draw.onString.clone().applyMatrix4(t.group.matrixWorld);
        res.grip.r.push(pr.distanceTo(want));
      }
    }
    // poke-through: weapon points inside the body (away from the hand holding it), forearms / hands inside the trunk
    let pokeW = 0, pokeA = 0, worst = 0, where = null;
    for (const [side, w] of [['r', wr], ['l', wl]]) {
      if (!w || !W[side].length) continue;
      const M = w.holder.matrixWorld, origin = V().setFromMatrixPosition(M);
      for (const lp of W[side]) {
        const p = tmp.copy(lp).applyMatrix4(M); if (p.distanceTo(origin) < 0.13) continue;
        for (const c of all) {
          if ((c.name === 'upperarm_' + side)) continue;
          const d = capDist(p, c); if (d < -0.01) { pokeW++; if (-d > worst) { worst = -d; where = 'weapon ' + side + ' in ' + c.name; } break; }
        }
      }
    }
    for (const side of ['l', 'r']) {
      const e = V().setFromMatrixPosition(t.bones['lowerarm_' + side].matrixWorld), h = V().setFromMatrixPosition(t.bones['hand_' + side].matrixWorld);
      const knuck = palm(side).multiplyScalar(1.6).applyMatrix4(t.bones['hand_' + side].matrixWorld);
      const pts = [0.25, 0.5, 0.75, 1].map(k => e.clone().lerp(h, k)).concat([knuck]);
      for (const p of pts) for (const c of all) {
        if (c.name === 'upperarm_' + side || c.name === 'clavicle_' + side) continue;
        const d = capDist(p, c) - 0.035; if (d < -0.012) { pokeA++; if (-d > worst) { worst = -d; where = 'arm ' + side + ' in ' + c.name; } break; }
      }
    }
    if (pokeW) { res.poke.weaponFrames++; res.poke.weaponPts += pokeW; }
    if (pokeA) { res.poke.armFrames++; res.poke.armPts += pokeA; }
    if (where) res.poke.where[where] = (res.poke.where[where] || 0) + 1;
    if (worst > res.poke.worst) { res.poke.worst = worst; res.poke.worstAt = +(f / 60).toFixed(2); }
  }
  const m = a.x.clipFor(clip).userData.metrics;
  res.meta = { wristLimitMaxDeg: Math.max(0, ...m.map(x => Math.max(x.wristR || 0, x.wristL || 0))) * 57.3, reachErrMax: Math.max(0, ...m.map(x => Math.max(x.reachL || 0, x.draw?.err || 0, x.reach || 0))) };
  const stat = arr => arr.length ? { mean: +(arr.reduce((s, x) => s + x, 0) / arr.length * 100).toFixed(2), max: +(Math.max(...arr) * 100).toFixed(2), n: arr.length } : null;
  res.gripCm = { r: stat(res.grip.r), l: stat(res.grip.l) }; delete res.grip;
  res.poke.worst = +(res.poke.worst * 100).toFixed(1);
  scene.remove(t.group);
  return res;
}

/** a run on one body: ball (sole) track, planted detection, sliding per stride, lift, hip bob, stride. */
async function runStats(body, which) {
  const a = await make(body, 'run'), t = a.t, R = a.x.skeleton.rest;
  const lib = which === 'old';
  if (lib) t.play('run', 0); else a.x.play('run2', 0);
  t.update(0);
  const dur = lib ? t.duration() : a.x.duration('run2');
  // the sole's two contact points in the foot bone's own frame: heel (under and behind the ankle) and ball (under the ball joint)
  const sole = {};
  for (const s of ['l', 'r']) {
    const inv = R['foot_' + s].q.clone().invert(), ank = R['foot_' + s].p, ball = R['ball_' + s].p;
    sole[s] = { heel: V(ank.x, 0, ank.z - 0.045).sub(ank).applyQuaternion(inv), ball: V(ball.x, 0, ball.z).sub(ank).applyQuaternion(inv) };
  }
  const N = Math.round(dur * 60), dt = dur / N;
  for (let f = 0; f < N; f++) t.update(dt);                 // one loop to settle, measure the second
  const samples = [];
  for (let f = 0; f <= N; f++) {
    if (f) t.update(dt);
    t.group.updateMatrixWorld(true);
    const s = {};
    for (const side of ['l', 'r']) {
      const M = t.bones['foot_' + side].matrixWorld;
      s[side] = { heel: sole[side].heel.clone().applyMatrix4(M), ball: sole[side].ball.clone().applyMatrix4(M), ank: V().setFromMatrixPosition(M) };
    }
    s.pelvis = V().setFromMatrixPosition(t.bones.pelvis.matrixWorld);
    samples.push(s);
  }
  const out = { body, which, duration: +dur.toFixed(3) };
  // planted = the lower of heel / ball within 1.5 cm of the lowest the sole gets in the loop; that point is the contact
  const sides = {};
  let vSum = 0, vN = 0;
  for (const side of ['l', 'r']) {
    const low = samples.map(s => s[side].heel.y < s[side].ball.y ? 'heel' : 'ball');
    const ys = samples.map((s, i) => s[side][low[i]].y), lo = Math.min(...ys);
    const planted = ys.map(y => y < lo + 0.015);
    sides[side] = { planted, low, liftMax: Math.max(...samples.map(s => s[side].ball.y)) - lo, ankleRise: Math.max(...samples.map(s => s[side].ank.y)) - Math.min(...samples.map(s => s[side].ank.y)) };
    for (let i = 1; i < samples.length; i++) if (planted[i] && planted[i - 1]) { const k = low[i]; vSum += -(samples[i][side][k].z - samples[i - 1][side][k].z) / dt; vN++; }
  }
  const v = lib ? vSum / Math.max(1, vN) : a.x.clipFor('run2').userData.speed;
  out.speed = +v.toFixed(2); out.speedNote = lib ? 'old run has no root motion: speed = mean backward speed of the planted contact point (best case for it)' : 'authored speed';
  out.stride = +(v * dur).toFixed(2);
  for (const side of ['l', 'r']) {
    const { planted, low } = sides[side]; let slide = 0, stances = 0, run = false;
    for (let i = 1; i < samples.length; i++) {
      if (planted[i] && planted[i - 1]) {
        if (!run) stances++; run = true;
        const k = low[i], dz = samples[i][side][k].z - samples[i - 1][side][k].z + v * dt, dx = samples[i][side][k].x - samples[i - 1][side][k].x;
        slide += Math.hypot(dz, dx);
      } else run = false;
    }
    sides[side].slide = +(slide * 100 / Math.max(1, stances)).toFixed(2);
    sides[side].plantedShare = +(planted.filter(Boolean).length / planted.length).toFixed(2);
  }
  out.feet = Object.fromEntries(Object.entries(sides).map(([k, s]) => [k, { slideCmPerStride: s.slide, plantedShare: s.plantedShare, ballLiftCm: +(s.liftMax * 100).toFixed(1), ankleRiseCm: +(s.ankleRise * 100).toFixed(1) }]));
  const py = samples.map(s => s.pelvis.y);
  out.hipBobCm = +((Math.max(...py) - Math.min(...py)) * 100).toFixed(1);
  out.flightShare = +(samples.filter((s, i) => !sides.l.planted[i] && !sides.r.planted[i]).length / samples.length).toFixed(2);
  return out;
}

window.H = { make, sheet, measure, runStats, ready: true };
document.getElementById('out').textContent = 'ready';
/** one big picture of one moment, several views (debug / close looks) */
window.H.still = async ({ body = 'male', kit, clip, time, lib = false, views = ['front', 'side', 'front34', 'back34'], size = [420, 560], dist = 3.6, y = 1.0 }) => {
  const a = await make(body, kit); scene.add(a.t.group);
  poseAt(a, clip, time, lib);
  const cv = document.createElement('canvas'); cv.width = size[0] * views.length; cv.height = size[1];
  const g = cv.getContext('2d');
  views.forEach((v, i) => g.drawImage(shoot(v, size[0], size[1], V(0, y, 0), dist), i * size[0], 0));
  scene.remove(a.t.group);
  return cv.toDataURL('image/png');
};
/** blends: idle -> clip -> idle (and run -> run2 -> run) at 60 fps; the biggest one-frame turn of any watched bone */
window.H.glitch = async (body, kit, clip) => {
  const a = await make(body, kit), t = a.t;
  const watch = ['pelvis', 'spine_02', 'Head', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r'];
  const snap = () => { t.group.updateMatrixWorld(true); return watch.map(n => t.bones[n].getWorldQuaternion(new THREE.Quaternion())); };
  const base = clip === 'run2' ? 'run' : 'idle';
  t.play(base, 0); for (let i = 0; i < 30; i++) t.update(1 / 60);
  let prev = snap(), worst = { deg: 0 }, minSum = 1;
  const seq = [[clip, a.x.duration(clip) + 0.1, true], [base, 0.6, false]];
  for (const [c, secs, extra] of seq) {
    if (extra) a.x.play(c, 0.2); else t.play(c, 0.25);
    for (let f = 0; f < Math.round(secs * 60); f++) {
      t.update(1 / 60);
      const sum = t._mixer._actions.filter(x => x.isScheduled() && x.enabled).reduce((s, x) => s + x.getEffectiveWeight(), 0); minSum = Math.min(minSum, sum);
      const s = snap(); s.forEach((q, i) => { const d = q.angleTo(prev[i]) * 57.3; if (d > worst.deg) worst = { deg: +d.toFixed(1), bone: watch[i], clip: c, frame: f }; }); prev = s;
    }
  }
  return { body, clip, worstTurnPerFrame: worst, lowestWeightSum: +minSum.toFixed(3) };
};
