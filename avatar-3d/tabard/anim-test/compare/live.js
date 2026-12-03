// Blind A/B animation test, played live: the same clip on the same body, side by side, one shared camera.
// A and B are the two helpers' versions (which is which is kept out of this page on purpose).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createTabard, loadTabardData } from '../../js/tabard.js';
import { addAnims } from '../medium/tabard-anims.js';
import { addAnimTestClips } from '../xhigh/retarget.js';
import { wieldOffhand, rigBow } from '../xhigh/extras.js';
import { addAnims as addRound } from '../../js/anims-extra.js';

const $ = s => document.querySelector(s);
const D = await loadTabardData();
const gl = new GLTFLoader(), scenes = new Map();
const loadScene = body => { if (!scenes.has(body)) scenes.set(body, gl.loadAsync(new URL(`../../models/${body}.glb`, import.meta.url).href).then(g => g.scene)); return scenes.get(body); };

const LEATHER = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
const PLATE = ['cuirass_bulwark', 'gauntlets_bulwark', 'legplates_bulwark', 'sabatons_bulwark', 'pauldrons_bulwark'];
// what each test shows: gear, each side's clip name, whether it plays once (then again after a pause)
const TESTS = {
  twohand: { label: 'Two-handed swing', items: [...PLATE, 'fal:wraith-greatsword'], a: 'twohand', b: 'xh_twohand', once: true },
  dual: { label: 'Dual-wield cross', items: [...LEATHER, 'sword_arming'], a: 'dual', b: 'xh_dual', once: true, dual: true },
  dualR: { label: 'Dual: right cut', items: [...LEATHER, 'sword_arming'], a: 'dualR', b: 'xh_dual_r', once: true, dual: true },
  dualL: { label: 'Dual: left cut', items: [...LEATHER, 'sword_arming'], a: 'dualL', b: 'xh_dual_l', once: true, dual: true },
  bow: { label: 'Bow: draw, hold, release', items: [...LEATHER, 'bow_horn'], a: 'bow', b: 'xh_bow', once: true, bow: true },
  run: { label: 'New grounded run', items: LEATHER, a: 'run2', b: 'xh_run' },
  oldrun: { label: 'Old run (today\'s, same both sides)', items: LEATHER, a: null, b: null, lib: 'run' },
  // animation round (2026-12-03): the finished run and bow next to what they replace (not blind: each side is named)
  newRun: { label: 'Run: old vs NEW', items: LEATHER, sides: ['lib:run', 'round:run'], names: ['Old run (library)', 'New run'] },
  newRunB: { label: 'Run: test B vs NEW', items: LEATHER, sides: ['b:xh_run', 'round:run'], names: ['Test B run', 'New run'] },
  newBowA: { label: 'Bow: test A vs NEW', items: [...LEATHER, 'bow_horn'], sides: ['a:bow', 'round:bow'], names: ['Test A bow', 'New bow'], once: true, bow: true },
  newBowB: { label: 'Bow: test B vs NEW', items: [...LEATHER, 'bow_horn'], sides: ['b:xh_bow', 'round:bow'], names: ['Test B bow', 'New bow'], once: true, bow: true },
};
/** one side of a named comparison: 'lib:<clip>' library, 'a:<clip>' test A, 'b:<clip>' test B, 'round:<clip>' the finished clips */
async function makeNamed(body, test, i) {
  const T = TESTS[test], [kind, clip] = T.sides[i].split(':');
  if (kind === 'a') { const s = await makeA(body, test); return { ...s, dur: s.t._ax.duration(clip), play: () => s.t._ax.play(clip, 0) }; }
  if (kind === 'b') { const s = await makeB(body, test); return { ...s, dur: s.kit.clips[clip].duration, play: () => s.t.play(clip, 0) }; }
  const t = await createTabard({ body, items: T.items, clip: 'idle', calm: 0.6, texSize: 1024 });
  if (kind === 'lib') return { t, dur: null, play: () => t.play(clip, 0) };
  const x = await addRound(t); await x.preload([clip]);
  return { t, dur: x.duration(clip), play: () => t.play(clip, 0) };
}
const BODIES = { male: 'Man', female: 'Woman' };
const SPEEDS = [[1, 'Normal'], [0.5, 'Half'], [0.25, 'Quarter']];
const state = { test: 'twohand', body: 'male', speed: 1, paused: false };

// ---- the two sides
async function makeA(body, test) {
  const T = TESTS[test];
  const t = await createTabard({ body, items: T.items, clip: 'idle', calm: 0.6, texSize: 1024 });
  const x = await addAnims(t); t._ax = x;
  if (T.dual) x.offhandCopy(true);
  return {
    t, dur: T.lib || !T.a ? null : x.duration(T.a),
    play: () => (T.lib ? t.play(T.lib, 0) : x.play(T.a, 0)),
  };
}
async function makeB(body, test) {
  const T = TESTS[test];
  const t = await createTabard({ body, items: T.items, clip: 'idle', calm: 0.6, texSize: 1024 });
  const kit = await addAnimTestClips(t, { loadScene, sockets: D.sockets[body] });
  let bow = null;
  if (T.dual) await wieldOffhand(t, kit.weapons.xh_dual.off);
  if (T.bow) bow = rigBow(t, kit);
  const up = t.update; t.update = dt => { up(dt); bow?.update(); };
  return { t, kit, dur: T.lib || !T.b ? null : kit.clips[T.b].duration, play: () => t.play(T.lib || T.b, 0) };
}

// ---- drawing: one renderer, two halves, one camera
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
renderer.setScissorTest(true);
const stage = $('#stage'); stage.prepend(renderer.domElement);
function makeScene() {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x1c2029);
  s.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.1), new THREE.AmbientLight(0xfff4e6, 1.0));
  const k = new THREE.DirectionalLight(0xffffff, 2.2); k.position.set(2.5, 5, 3); s.add(k);
  const f = new THREE.DirectionalLight(0x99bbff, 0.6); f.position.set(-3, 2, -2); s.add(f);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 64), new THREE.MeshLambertMaterial({ color: 0x2b3039 }));
  floor.rotation.x = -Math.PI / 2; s.add(floor);
  const grid = new THREE.PolarGridHelper(3, 8, 6, 64, 0x3a4150, 0x3a4150); grid.position.y = 0.002; s.add(grid);
  return s;
}
const sides = [{ scene: makeScene(), make: makeA, a: null }, { scene: makeScene(), make: makeB, a: null }];
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50); camera.position.set(-2.4, 1.6, 3.8);
const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(0, 1.0, 0); controls.update();

const tall = () => stage.clientHeight > stage.clientWidth * 1.1;   // phone portrait: A on top, B below
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false);
  camera.aspect = tall() ? w / (h / 2) : (w / 2) / h; camera.updateProjectionMatrix();
  const labels = document.querySelectorAll('.side-label');
  labels[0].style.cssText = 'left:12px;top:10px'; labels[1].style.cssText = tall() ? `left:12px;top:${h / 2 + 10}px` : `left:${w / 2 + 12}px;top:10px`;
}
new ResizeObserver(resize).observe(stage);

let clock = 0, wait = 0;
function restart() { clock = 0; wait = 0; for (const s of sides) if (s.a) { s.a.play(); s.a.t.update(0); } }
let loading = 0;
async function load() {
  const my = ++loading; $('#status').textContent = 'Loading…';
  const T = TESTS[state.test];
  const made = await Promise.all(sides.map((s, i) => T.sides ? makeNamed(state.body, state.test, i) : s.make(state.body, state.test)));
  document.querySelectorAll('.side-label').forEach((el, i) => { el.textContent = T.names ? T.names[i] : 'AB'[i]; });
  if (my !== loading) { made.forEach(m => m.t.dispose?.()); return; }
  sides.forEach((s, i) => { if (s.a) { s.scene.remove(s.a.t.group); s.a.t.dispose?.(); } s.a = made[i]; s.scene.add(made[i].t.group); });
  restart(); $('#status').textContent = ''; drawUI();
}

const tick = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const raw = Math.min(0.05, tick.getDelta()), dt = state.paused ? 0 : raw * state.speed;
  const T = TESTS[state.test], ready = sides.every(s => s.a);
  if (ready && dt > 0) {
    // one-shots: both sides restart together once the longer one has finished and a short pause has passed
    if (T.once) {
      const end = Math.max(...sides.map(s => s.a.dur || 0));
      clock += dt;
      if (clock > end) { wait += dt; if (wait > 0.7) restart(); }
    }
    for (const s of sides) s.a.t.update(dt);
  }
  controls.update();
  const w = stage.clientWidth, h = stage.clientHeight, t = tall();
  sides.forEach((s, i) => {
    const r = t ? [0, i === 0 ? h / 2 : 0, w, h / 2] : [i * w / 2, 0, w / 2, h];   // WebGL y is from the bottom
    renderer.setViewport(...r); renderer.setScissor(...r); renderer.render(s.scene, camera);
  });
});

// ---- controls
function chips(el, list, cur, set) {
  el.replaceChildren(...list.map(([v, l]) => {
    const b = document.createElement('button'); b.textContent = l; b.className = v === cur ? 'on' : '';
    b.onclick = () => set(v); return b;
  }));
}
function drawUI() {
  chips($('#tests'), Object.entries(TESTS).map(([k, v]) => [k, v.label]), state.test, v => { state.test = v; drawUI(); load(); });
  chips($('#bodies'), Object.entries(BODIES), state.body, v => { state.body = v; drawUI(); load(); });
  chips($('#speeds'), SPEEDS, state.speed, v => { state.speed = v; drawUI(); });
  $('#pause').textContent = state.paused ? 'Play' : 'Pause';
}
$('#pause').onclick = () => { state.paused = !state.paused; drawUI(); };
$('#again').onclick = restart;
window.addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); state.paused = !state.paused; drawUI(); } });
drawUI(); resize(); load();
window.__ab = { sides, state, ready: () => sides.every(s => s.a) };
