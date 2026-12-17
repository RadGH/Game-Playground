// The kit-built giants on their own (js/render/giants.js), for looking at by eye while they are made:
//   tests/render/giants.html?g=serpent|undermaw|roothand&mood=wrath|mad|ally&anim=idle|attack|talk|roar|hit&view=street|side|front&t=2&q=low
// window.giant = { ready, body }
import * as THREE from 'three';
import { buildGiant } from '../../js/render/giants.js';
const q = new URLSearchParams(location.search);
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#8aa0c0'); scene.fog = new THREE.Fog('#8aa0c0', 40, 160);
scene.add(new THREE.HemisphereLight('#d8e4ff', '#6a5a48', 1.2));
const sun = new THREE.DirectionalLight('#fff0d8', 2.4); sun.position.set(-8, 16, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -6, near: 1, far: 60 }); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6a6a58', roughness: 1 })); ground.receiveShadow = true; scene.add(ground);
const road = new THREE.Mesh(new THREE.PlaneGeometry(80, 6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8a7a68', roughness: 1 })); road.position.set(0, 0.01, 3.5); road.receiveShadow = true; scene.add(road);
const man = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.15, 4, 8), new THREE.MeshStandardMaterial({ color: '#c8a070' })); man.position.set(2.5, 0.87, 3); scene.add(man);   // a person for scale
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const VIEWS = { street: [[0, 4.2, 18], [0, 3, -2]], side: [[18, 6, 2], [0, 3, -3]], front: [[3, 4, 9], [0, 4, -1]], back: [[-6, 10, -20], [0, 2, -4]] };
const [pos, at] = VIEWS[q.get('view') || 'street']; camera.position.set(...pos); camera.lookAt(...at);
const body = await buildGiant({ giant: q.get('g') || 'serpent', mood: q.get('mood') || 'wrath' }, { low: q.get('q') === 'low' });
const H = { serpent: 7, undermaw: 6, roothand: 4.5 }[q.get('g') || 'serpent'] || 7;
body.obj.scale.setScalar(H / body.h); body.obj.traverse(o => { if (o.isMesh) o.castShadow = true; });
body.obj.position.set(0, 0, q.get('g') === 'roothand' ? -2 : -3.4 + 1.4 - (body.front || 1.5) * H / body.h);
scene.add(body.obj);
const anim = q.get('anim') || 'idle';
if (anim === 'idle' || anim === 'talk') body.loop(anim); else body.play(anim, { dur: 1.2 });
const tAt = +(q.get('t') || 1.5);
let last = performance.now(), t = 0;
window.giant = { ready: false, body };
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (t < tAt) { t += dt; body.update(dt); }
  renderer.render(scene, camera);
  if (t >= tAt) window.giant.ready = true;
  document.getElementById('info').textContent = `${q.get('g') || 'serpent'} · ${anim} · ${renderer.info.render.calls} draws · ${Math.round(renderer.info.render.triangles / 1000)}k triangles`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
