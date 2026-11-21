// Pose sheet: one hero frozen in many clips, side by side, to review how a clip holds what is in the hands.
//   tests/render/poses.html?cls=vanguard&weapon=lantern_iron_vanguard_weapon&clips=idle,walk,slash&u=0.35&yaw=0.9&cols=6
// cls + weapon (an item id) dress the hero; clips: the game's clip names (two-handers play their w2_ strike); u: how far
// into each clip (0..1); yaw: turn toward the camera (0 = side on, facing right). window.posesReady when drawn.
import * as THREE from 'three';
import { buildChibi } from '../../js/render/actors.js';
import { starterGear, dressedLook } from '../../js/sim/items.js';
import { CHIBI2_CLIP_SECONDS } from '../../../../avatar-3d/js/chibi2-motion.js';

const q = new URLSearchParams(location.search);
const base = new URL('../../data/', import.meta.url);
const data = Object.fromEntries(await Promise.all(['classes', 'items'].map(async k => [k, await (await fetch(new URL(k + '.json', base))).json()])));
const cls = q.get('cls') || 'vanguard', gear = starterGear(data.items, cls);
if (q.get('weapon')) { const it = data.items.items.find(i => i.id === q.get('weapon')); if (it) gear.weapon = { uid: 'w', base: it.id, rarity: 'common', bonus: [] }; }
const look = dressedLook(data.classes, data.items, { cls, look: { body: { form: q.get('form') || 'masc' } }, gear });
const clips = (q.get('clips') || 'idle,walk,run,ready,guard,jump,hit,slash,slashBack,overhead,sweep,slam,lunge').split(',');
const u = +(q.get('u') || 0.4), yaw = +(q.get('yaw') || 0.75);
document.getElementById('sheet').style.setProperty('--cols', q.get('cols') || 6);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#4a423a');
scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x6a5040, 1.4));
const key = new THREE.DirectionalLight(0xffe2b8, 2.4); key.position.set(-2.5, 4, 4); scene.add(key);
const cam = new THREE.PerspectiveCamera(30, 3 / 4, 0.1, 50); cam.position.set(0, 1.1, 5.6); cam.lookAt(0, 0.95, 0);
const body = await buildChibi(look, {});
body.obj.scale.setScalar(1.75 / body.h); body.obj.rotation.y = q.get('face') === 'left' ? -Math.PI / 2 + yaw : Math.PI / 2 - yaw; scene.add(body.obj);
for (const name of clips) {
  const fig = document.createElement('figure'), cv = document.createElement('canvas'), cap = document.createElement('figcaption');
  cap.textContent = `${name} @ ${u}`;
  window.lastClip = name; fig.append(cv, cap); document.getElementById('sheet').append(fig);
  body.play(name, { dur: 0, fade: 0 });
  const len = CHIBI2_CLIP_SECONDS[name] || 1;
  for (let t = 0; t < len * u; t += 1 / 30) body.update(1 / 30);
  renderer.setSize(300, 400, false); renderer.render(scene, cam);
  cv.width = 300; cv.height = 400; cv.getContext('2d').drawImage(renderer.domElement, 0, 0);
}
window.posesReady = true;
