// Review page + script hooks for the xhigh animation test. Live view (orbit) of one body playing one clip, and
// window.__xh = { ready, actor(body, clip), sheet(opts), measure(opts) } for tools/sheets.mjs and tools/measure.mjs.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createTabard, loadTabardData } from '../../js/tabard.js';
import { bodyColliders } from '../../js/cloth.js';
import { addAnimTestClips, CLIP_LIST, CLIP_LABELS, RUN, TWOHAND, BOW, BOW_PINCH, BOW_ANCHOR } from './retarget.js';
import { wieldOffhand, rigBow } from './extras.js';

const q = new URLSearchParams(location.search);
const $ = s => document.querySelector(s);
const X = window.__xh = { ready: false, errors: [] };
window.addEventListener('error', e => X.errors.push(String(e.message)));
window.addEventListener('unhandledrejection', e => X.errors.push(String(e.reason?.message || e.reason)));

const D = await loadTabardData();
const gl = new GLTFLoader(), scenes = new Map();
const loadScene = body => { if (!scenes.has(body)) scenes.set(body, gl.loadAsync(new URL(`../../models/${body}.glb`, import.meta.url).href).then(g => g.scene)); return scenes.get(body); };

// what each clip is shown wearing / holding
const LEATHER = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
const OUTFIT = {
  xh_twohand: ['cuirass_bulwark', 'gauntlets_bulwark', 'legplates_bulwark', 'sabatons_bulwark', 'pauldrons_bulwark', 'fal:wraith-greatsword'],
  xh_dual: [...LEATHER, 'sword_arming'], xh_dual_r: [...LEATHER, 'sword_arming'], xh_dual_l: [...LEATHER, 'sword_arming'],
  xh_bow: [...LEATHER, 'bow_horn'],
  xh_run: LEATHER, run: LEATHER,
};
const BODY_NAMES = { male: 'Man', female: 'Woman' };
const ONCE = /^xh_(twohand|dual|bow)/;

/** One Tabard with the clip's gear, the test clips and the extras (left-hand sword, drawn bow string). */
async function actor(body, clip, { items = null, calm = 0.6 } = {}) {
  const t = await createTabard({ body, items: items || OUTFIT[clip] || LEATHER, clip: 'idle', calm, texSize: 1024 });
  const kit = await addAnimTestClips(t, { loadScene, sockets: D.sockets[body] });
  const extra = {};
  if (/^xh_dual/.test(clip)) extra.off = await wieldOffhand(t, kit.weapons.xh_dual.off);
  if (clip === 'xh_bow') extra.bow = rigBow(t, kit);
  const up = t.update; t.update = dt => { up(dt); extra.bow?.update(); };
  t.update(0);
  return { t, kit, extra, body, clip };
}
X.actor = actor; X.CLIP_LIST = CLIP_LIST; X.RUN = RUN;

// ------------------------------------------------------------------ rendering
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
function makeScene(bg = 0x1c2029) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(bg);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.1), new THREE.AmbientLight(0xfff4e6, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2.5, 5, 3); scene.add(key);
  const fill = new THREE.DirectionalLight(0x99bbff, 0.6); fill.position.set(-3, 2, -2); scene.add(fill);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshLambertMaterial({ color: 0x2b3039 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  return scene;
}

// ------------------------------------------------------------------ live view
const stage = $('#stage'); stage.append(renderer.domElement);
const scene = makeScene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50); camera.position.set(-2.6, 1.6, 3.6);
const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(0, 1.05, 0); controls.update();
const live = { body: q.get('body') || 'male', clip: q.get('clip') || 'xh_twohand', speed: 1, a: null, wait: 0 };
function resize() { const w = stage.clientWidth || 600, h = stage.clientHeight || 500; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(stage); resize();
async function showLive() {
  if (live.a) { scene.remove(live.a.t.group); live.a.t.dispose(); }
  live.a = null;
  const a = await actor(live.body, live.clip); live.a = a; scene.add(a.t.group); a.t.play(live.clip, 0.2); live.wait = 0;
  drawUI();
}
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta()) * live.speed, a = live.a;
  if (a && !X.busy) {
    a.t.update(dt);
    // one-shots: play again after a short pause
    if (ONCE.test(live.clip)) { const act = a.t._mixer.existingAction(a.kit.clips[live.clip]); if (act && !act.isRunning()) { live.wait += dt; if (live.wait > 0.6) { a.t.play(live.clip, 0.15); live.wait = 0; } } }
  }
  if (!X.busy) { controls.update(); renderer.render(scene, camera); }
});
function chips(el, list, isOn, pick) {
  el.replaceChildren(...list.map(([id, label]) => { const b = document.createElement('button'); b.textContent = label; b.className = isOn(id) ? 'on' : ''; b.onclick = () => pick(id); return b; }));
}
function drawUI() {
  chips($('#bodies'), Object.entries(BODY_NAMES), id => id === live.body, id => { live.body = id; showLive(); });
  chips($('#clips'), [...CLIP_LIST.map(c => [c, CLIP_LABELS[c]]), ['run', 'Library run (old)']], id => id === live.clip, id => { live.clip = id; showLive(); });
  chips($('#speed'), [[1, 'Normal'], [0.35, 'Slow'], [0.1, 'Very slow']], s => s === live.speed, s => { live.speed = s; drawUI(); });
  $('#note').textContent = live.clip === 'xh_run' ? `The new run is made for ${RUN.speed.toFixed(1)} m/s: played in place, the planted foot slides back at exactly that speed.` : '';
}
await showLive();

// ------------------------------------------------------------------ sheets: frames across a clip, front + side, both bodies
/** Advance an actor to clip time `to` (s) from `from` in 1/60 s steps (the runtime path: t.update). */
function advance(a, from, to) { let t = from; while (t < to - 1e-6) { const d = Math.min(1 / 60, to - t); a.t.update(d); t += d; } return to; }
const VIEWS = { front: [0, 0, 1], side: [-1, 0, 0], back: [0, 0, -1], three: [-0.7, 0, 0.7] };
/**
 * sheet({ rows: [{ body, clip, view, label }], n, cell: [w, h], yRange: [y0, y1], title, guides })
 * Renders each row's clip at n moments into one picture; returns a PNG data URL.
 */
X.sheet = async ({ rows, n = 8, cell = [210, 300], yRange = [-0.08, 2.72], title = '', guides = false, times = null }) => {
  X.busy = true;
  const [cw, ch] = cell, lab = 150, head = title ? 64 : 34;
  const out = document.createElement('canvas'); out.width = lab + cw * n; out.height = head + ch * rows.length;
  const g = out.getContext('2d'); g.fillStyle = '#12141a'; g.fillRect(0, 0, out.width, out.height);
  g.fillStyle = '#e6e2d8'; g.font = 'bold 22px system-ui'; if (title) g.fillText(title, 12, 30);
  renderer.setPixelRatio(1); renderer.setSize(cw, ch, false);
  const sc = makeScene(0x1f232b);
  const actors = new Map();
  for (const r of rows) {
    const key = r.body + '|' + r.clip;
    if (!actors.has(key)) { const a = await actor(r.body, r.clip, { items: r.items }); actors.set(key, a); }
  }
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
  for (const [ri, r] of rows.entries()) {
    const a = actors.get(r.body + '|' + r.clip); sc.add(a.t.group);
    const lib = !/^xh_/.test(r.clip);
    a.t.play(r.clip, 0);
    const dur = lib ? a.t.duration() : a.kit.clips[r.clip].duration;
    const once = ONCE.test(r.clip);
    let now = 0; a.t.update(0);
    const yr = r.yRange || yRange, h = r.zoom || (yr[1] - yr[0]), w = h * cw / ch;
    const dir = new THREE.Vector3(...VIEWS[r.view]);
    ortho.left = -w / 2; ortho.right = w / 2; ortho.top = h / 2; ortho.bottom = -h / 2; ortho.updateProjectionMatrix();
    const aimCam = () => {   // fixed framing, or following a point between bones (close-ups of the hands)
      const c = r.follow ? r.follow.map(n => a.t.bones[n].getWorldPosition(new THREE.Vector3())).reduce((p, q2) => p.add(q2), new THREE.Vector3()).divideScalar(r.follow.length) : new THREE.Vector3(0, (yr[0] + yr[1]) / 2, 0);
      ortho.position.set(c.x + dir.x * 6, c.y + dir.y * 6, c.z + dir.z * 6); ortho.lookAt(c);
    };
    for (let k = 0; k < n; k++) {
      const u = times ? times[k] : once ? k / (n - 1) : k / n;
      now = advance(a, now, Math.min(dur * 0.9999, u * dur));
      a.t.group.updateMatrixWorld(true); aimCam();
      renderer.render(sc, ortho);
      const x0 = lab + k * cw, y0 = head + ri * ch;
      g.drawImage(renderer.domElement, x0, y0, cw, ch);
      if (guides) {     // height lines every 10 cm (lowest 40 cm) + the hip height of this frame
        const py = y => y0 + (yr[1] - y) / h * ch;
        g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 1;
        for (const y of [0, 0.1, 0.2, 0.3, 0.4]) { g.beginPath(); g.moveTo(x0, py(y)); g.lineTo(x0 + cw, py(y)); g.stroke(); }
        const pel = a.t.bones.pelvis.getWorldPosition(new THREE.Vector3()).y;
        g.strokeStyle = '#e0604a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, py(pel)); g.lineTo(x0 + 14, py(pel)); g.stroke();
      }
      g.strokeStyle = '#12141a'; g.lineWidth = 2; g.strokeRect(x0, y0, cw, ch);
      if (ri === 0) { g.fillStyle = '#9aa0ac'; g.font = '15px system-ui'; g.fillText(`${(u * dur).toFixed(2)} s`, x0 + 8, head - 10); }
    }
    g.fillStyle = '#e6e2d8'; g.font = 'bold 16px system-ui';
    const lines = (r.label || `${BODY_NAMES[r.body]} · ${r.view}`).split('\n');
    lines.forEach((s, i) => g.fillText(s, 10, head + ri * ch + ch / 2 - 10 + i * 20));
    sc.remove(a.t.group);
  }
  for (const a of actors.values()) a.t.dispose();
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); resize();
  X.busy = false;
  return out.toDataURL('image/png');
};

// ------------------------------------------------------------------ measuring (tools/measure.mjs)
const V = () => new THREE.Vector3();
/** The palm's middle (where a handle sits in a closed fist), from the hand's own bones: between the wrist and the
 *  middle knuckle, 2.5 cm toward the palm. Independent of any socket. */
function palm(t, s) {
  const h = t.bones['hand_' + s], k = t.bones['middle_01_' + s];
  const a = h.getWorldPosition(V()), b = k.getWorldPosition(V());
  const n = new THREE.Vector3(s === 'r' ? -1 : 1, 0, 0).transformDirection(h.matrixWorld);   // palm side: hand_r -X, hand_l +X
  return a.lerp(b, 0.55).addScaledVector(n, 0.025);
}
/** Distance from p to the segment a-b, and where along it (0..1). */
function toSeg(p, a, b) { const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return { d: p.distanceTo(a.clone().addScaledVector(ab, t)), t }; }
function fileFrame(o) { let m = null; o.traverse(x => { if (!m && x.isMesh) m = x; }); return m.matrixWorld; }
/** Weapon points inside the body: weapon vertices (a sample) inside the body's capsules (cloth.js bodyColliders),
 *  skipping the capsules of the arm holding it. */
let hits = {};
function insideCount(cols, pts, skip) {
  let n = 0;
  const A = V(), B = V(), P = V();
  for (const p of pts) for (const c of cols.list) {
    if (skip(c)) continue;
    A.fromArray(c.a); B.fromArray(c.b); const ab = B.clone().sub(A), t = THREE.MathUtils.clamp(P.copy(p).sub(A).dot(ab) / (ab.lengthSq() || 1), 0, 1);
    if (p.distanceTo(A.clone().addScaledVector(ab, t)) < c.r * 0.92) { n++; const k = c.src?.bone || c.name || '?'; hits[k] = (hits[k] || 0) + 1; break; }
  }
  return n;
}
function propPoints(obj, every = 3) {
  const out = []; obj.updateMatrixWorld(true);
  obj.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += every) out.push(V().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); });
  return out;
}
X.measure = async ({ body, clip, hz = 120, items = null }) => {
  X.busy = true;
  const a = await actor(body, clip, { items }); const t = a.t;
  // cloth.js capsules (torso, pelvis, legs, upper arms, neck) + the skull as a short capsule in the Head's frame
  const hw = D.sockets[body]._head_halfwidth || 0.098;
  const head = { a: [0, 0, 0], b: [0, 0, 0], r: hw * 0.95, src: null, name: 'Head', update(c) { const H = t.bones.Head; const p0 = new THREE.Vector3(0, 0.05, 0.02).applyMatrix4(H.matrixWorld), p1 = new THREE.Vector3(0, 0.13, 0.02).applyMatrix4(H.matrixWorld); c.a = p0.toArray(); c.b = p1.toArray(); } };
  const cols = bodyColliders(t.root.getObjectByProperty('name', 'Body') || (() => { let b; t.root.traverse(o => { if (o.isSkinnedMesh && !b && !/^geo_|face_layer/.test(o.name)) b = o; }); return b; })(), t.bones, ['torso', 'pelvis', 'thighs', 'calves', 'arms', 'neck'], [head]);
  t.play(clip, 0); t.update(0); hits = {};
  const lib = !/^xh_/.test(clip), dur = lib ? t.duration() : a.kit.clips[clip].duration;
  const N = Math.round(dur * hz), rows = [];
  const held = s => { const out = []; t.bones['hand_' + s].traverse(o => { if (o !== t.bones['hand_' + s] && /@hand_|xh-offhand/.test(o.name)) out.push(o); }); return out[0] || null; };
  const main = held('r') || held('l'), off = a.extra.off || null;
  for (let i = 0; i <= N; i++) {
    if (i) t.update(dur / N * (i === N ? 0.9999 : 1));
    t.group.updateMatrixWorld(true); cols.update();
    const r = { t: i / N * dur };
    const P = n => t.bones[n].getWorldPosition(V());
    r.pelvis = P('pelvis').toArray(); r.ankle = { l: P('foot_l').toArray(), r: P('foot_r').toArray() }; r.ball = { l: P('ball_l').toArray(), r: P('ball_r').toArray() };
    r.toe = { l: P('ball_leaf_l').toArray(), r: P('ball_leaf_r').toArray() };
    r.knee = { l: P('calf_l').toArray(), r: P('calf_r').toArray() }; r.hip = { l: P('thigh_l').toArray(), r: P('thigh_r').toArray() };
    if (clip === 'xh_twohand' && main) {
      const F = fileFrame(main), a0 = V().set(0, TWOHAND.handle[0], 0).applyMatrix4(F), a1 = V().set(0, TWOHAND.handle[1], 0).applyMatrix4(F);
      r.grip = { r: toSeg(palm(t, 'r'), a0, a1), l: toSeg(palm(t, 'l'), a0, a1) };
      const pts = propPoints(main, 2);
      r.pokeWeapon = insideCount(cols, pts, c => /hand_|lowerarm_/.test(c.src?.bone || '')); r.weaponPts = pts.length;
    }
    if (/^xh_dual/.test(clip) && main && off) {
      for (const [s, o] of [['r', main], ['l', off]]) {
        const F = fileFrame(o), a0 = V().set(0, -0.12, 0).applyMatrix4(F), a1 = V().set(0, 0.04, 0).applyMatrix4(F);
        (r.grip ||= {})[s] = toSeg(palm(t, s), a0, a1);
      }
      const pr = propPoints(main, 2), pl = propPoints(off, 2);
      r.pokeWeapon = insideCount(cols, pr, c => /_r$/.test(c.src?.bone || '') && /hand|lowerarm/.test(c.src?.bone || '')) + insideCount(cols, pl, c => /_l$/.test(c.src?.bone || '') && /hand|lowerarm/.test(c.src?.bone || ''));
      r.weaponPts = pr.length + pl.length;
    }
    if (clip === 'xh_bow' && main) {
      const st = a.extra.bow.state, F = fileFrame(main);
      const gripC = V().set(BOW.riserX, 0, 0).applyMatrix4(F);
      r.bow = { lPalm: palm(t, 'l').distanceTo(gripC), drawn: st.drawn, arrow: st.arrow,
        pinch: st.pinch.toArray(), nock: st.nock.toArray(), rest: st.rest.toArray(), string: st.string.toArray(),
        head: P('Head').toArray(), anchor: BOW_ANCHOR.clone().applyQuaternion(t.bones.Head.getWorldQuaternion(new THREE.Quaternion())).add(P('Head')).toArray() };
      const pts = propPoints(main, 2);
      r.pokeWeapon = insideCount(cols, pts, c => /_l$/.test(c.src?.bone || '') && /hand|lowerarm/.test(c.src?.bone || '')); r.weaponPts = pts.length;
    }
    // hands / forearms inside the torso or head (an arm through the chest): skin points of each forearm + hand bone
    r.armPoke = 0;
    {
      const A = V(), B = V();
      for (const s of ['l', 'r']) for (const bn of ['lowerarm_', 'hand_']) {
        const b = t.bones[bn + s], c = b.children.find(x => x.isBone) || null;
        const p0 = b.getWorldPosition(V()), p1 = c ? c.getWorldPosition(V()) : p0.clone();
        for (let k = 0; k <= 4; k++) {
          const p = p0.clone().lerp(p1, k / 4);
          for (const cc of cols.list) { const nm = cc.src?.bone || cc.name || ''; if (!/spine|pelvis|neck|Head/.test(nm)) continue;
            A.fromArray(cc.a); B.fromArray(cc.b); const ab = B.clone().sub(A), tt = THREE.MathUtils.clamp(p.clone().sub(A).dot(ab) / (ab.lengthSq() || 1), 0, 1);
            if (p.distanceTo(A.clone().addScaledVector(ab, tt)) < cc.r * 0.8) { r.armPoke++; break; } }
        }
      }
    }
    rows.push(r);
  }
  const ankleY = 0;
  t.dispose(); X.busy = false;
  return { body, clip, duration: dur, hz, rows, runSpeed: RUN.speed, bowPinch: BOW_PINCH.toArray(), pokeHits: hits };
};
/**
 * Body through a swap-in piece while a clip plays — tests/qa-poke.mjs's method (rays from the piece's axis out through
 * each body point the piece covers, each point counted once): robe (cloth set) for runs, the plate glove cuff for the
 * weapon clips (forearm twist). Returns the worst share of covered points through, and the mean.
 */
X.poke = async ({ body, clip, items, piece, N = 24 }) => {
  X.busy = true;
  const a = await actor(body, clip, { items }); const t = a.t;
  let geo = null, bodyM = null; t.root.traverse(o => { if (o.name === piece) geo = o; if (o.isSkinnedMesh && o.name === 'Body') bodyM = o; });
  if (!bodyM) t.root.traverse(o => { if (!bodyM && o.isSkinnedMesh && !/^geo_|face_layer/.test(o.name)) bodyM = o; });
  t.play(clip, 0); t.update(0);
  const want = piece === 'geo_robe' ? /^(thigh|calf)_/ : /^lowerarm_r/;
  const bn = bodyM.skeleton.bones.map(b => b.name), sw = bodyM.geometry.attributes.skinWeight, si = bodyM.geometry.attributes.skinIndex, posA = bodyM.geometry.attributes.position, seen = new Set(), pts = [];
  for (let i = 0; i < sw.count; i++) { const key = [posA.getX(i), posA.getY(i), posA.getZ(i)].map(x => Math.round(x * 1e5)).join(','); if (seen.has(key)) continue; seen.add(key); let best = 0, bi = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > best) { best = sw.getComponent(i, k); bi = si.getComponent(i, k); } if (want.test(bn[bi])) pts.push(i); }
  const posed = (m, i, v) => { m.getVertexPosition(i, v); return v.applyMatrix4(m.matrixWorld); };
  const ray = new THREE.Raycaster(), mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const dur = /^xh_/.test(clip) ? a.kit.clips[clip].duration : t.duration();
  const pel = t.bones.pelvis, fore = t.bones.lowerarm_r;
  let worst = 0, sum = 0;
  for (let s = 0; s < N; s++) {
    t.update(s === 0 ? 0.001 : dur / N); t.group.updateMatrixWorld(true);
    const rp = geo.geometry.attributes.position; let rtop = -1e9; for (let i = 0; i < rp.count; i++) rtop = Math.max(rtop, rp.getY(i));
    const keepV = i => piece !== 'geo_robe' || rp.getY(i) < rtop - 0.03;
    const gpos = new Float32Array(rp.count * 3), v = V(); let ymin = 1e9, ymax = -1e9;
    for (let i = 0; i < rp.count; i++) { posed(geo, i, v); gpos.set([v.x, v.y, v.z], i * 3); if (keepV(i)) { ymin = Math.min(ymin, v.y); ymax = Math.max(ymax, v.y); } }
    const gi = geo.geometry.index.array, idx = []; for (let k = 0; k < gi.length; k += 3) if (keepV(gi[k]) && keepV(gi[k + 1]) && keepV(gi[k + 2])) idx.push(gi[k], gi[k + 1], gi[k + 2]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(gpos, 3)); g.setIndex(idx);
    const shell = new THREE.Mesh(g, mat);
    const A = V(), Bv = V(); if (piece === 'geo_robe') pel.getWorldPosition(A); else { fore.getWorldPosition(A); fore.children.find(c => c.isBone)?.getWorldPosition(Bv); }
    let out = 0, n = 0; const p = V(), o = V(), d = V();
    for (const i of pts) {
      posed(bodyM, i, p); if (p.y > ymax || p.y < ymin) continue;
      if (piece === 'geo_robe') o.set(A.x, p.y, A.z); else { const ax = Bv.clone().sub(A); const tt = Math.max(0, Math.min(1, p.clone().sub(A).dot(ax) / ax.lengthSq())); o.copy(A).addScaledVector(ax, tt); }
      d.copy(p).sub(o); const len = d.length(); if (len < 1e-4) continue; d.divideScalar(len);
      ray.set(o, d); ray.far = len + 0.5; const hit = ray.intersectObject(shell, false)[0]; if (!hit) continue;
      ray.set(o, d.clone().negate()); ray.far = 1; if (!ray.intersectObject(shell, false).length) continue;
      n++; if (hit.distance < len - 0.004) out++;
    }
    const share = n ? out / n : 0; sum += share; worst = Math.max(worst, share); g.dispose();
  }
  t.dispose(); X.busy = false;
  return { body, clip, piece, worst, mean: sum / N };
};
X.ready = true;
