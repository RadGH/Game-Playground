// Browser-only pieces the test clips need on a live Tabard (tabard.js has no off-hand blade slot and its bow has a
// painted-on string): a second one-handed sword on the left hand (Tabard's own socket, mirrored), and a bow whose
// string is drawn by the hand plus an arrow on the string. All of it hangs off the Tabard instance; nothing in
// tabard.js changes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BOW } from './retarget.js';

const loader = new GLTFLoader();
const TAB = new URL('../../', import.meta.url);                       // avatar-3d/tabard/
const glbs = new Map();
const glb = url => { if (!glbs.has(url)) glbs.set(url, loader.loadAsync(url)); return glbs.get(url); };

/** A Tabard prop (models/props/<id>.glb) in the LEFT hand, on the mirrored grip the clip was built with. */
export async function wieldOffhand(t, grip, propId = 'sword_arming') {
  const g = await glb(new URL(`models/props/${propId}.glb`, TAB).href);
  const holder = new THREE.Group(); holder.name = 'xh-offhand@hand_l'; holder.matrixAutoUpdate = false;
  holder.matrix.compose(grip.p, grip.q, new THREE.Vector3(grip.scale, grip.scale, grip.scale));
  const inner = g.scene.clone(true);
  inner.traverse(m => {
    if (!m.isMesh) return;
    m.frustumCulled = false; const src = m.material;
    m.material = new THREE.MeshLambertMaterial({ map: src.map, alphaTest: 0.5, side: THREE.DoubleSide });
    if (m.material.map) m.material.map.colorSpace = THREE.SRGBColorSpace;
  });
  holder.add(inner); t.bones.hand_l.add(holder);
  return holder;
}

/** The bow prop tabard.js attached (fal:bow on hand_l): its painted string cut out, a drawn string + arrow added. */
export function rigBow(t, kit) {
  let holder = null; t.bones.hand_l.traverse(o => { if (!holder && /^fal:bow@/.test(o.name)) holder = o; });
  if (!holder) return null;
  let mesh = null; holder.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
  // cut the painted string: thin triangles on the string side between the limb tips (file x > 0.15, |y| < 0.52)
  const g = mesh.geometry.clone(), pos = g.attributes.position, idx = g.index ? Array.from(g.index.array) : [...Array(pos.count).keys()];
  const keep = [];
  for (let i = 0; i < idx.length; i += 3) {
    const tri = [idx[i], idx[i + 1], idx[i + 2]];
    if (tri.every(k => pos.getX(k) > 0.15 && Math.abs(pos.getY(k)) < 0.52)) continue;
    keep.push(...tri);
  }
  g.setIndex(keep); mesh.geometry = g;
  const mat = new THREE.MeshLambertMaterial({ color: 0xd9cfb8 });
  const seg = () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 1, 5, 1), mat); m.frustumCulled = false; m.matrixAutoUpdate = false; return m; };
  const strings = [seg(), seg()];
  const arrow = new THREE.Group(); arrow.matrixAutoUpdate = false;
  {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.72, 6), new THREE.MeshLambertMaterial({ color: 0x8a6a44 }));
    shaft.position.y = 0.36; arrow.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.05, 6), new THREE.MeshLambertMaterial({ color: 0x9aa3ab }));
    head.position.y = 0.745; arrow.add(head);
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.08), new THREE.MeshLambertMaterial({ color: 0xc8483a, side: THREE.DoubleSide }));
      f.position.set(Math.cos(k * 2.094) * 0.01, 0.07, Math.sin(k * 2.094) * 0.01); f.rotation.y = -k * 2.094; arrow.add(f);
    }
    arrow.traverse(o => { o.frustumCulled = false; });
  }
  const world = new THREE.Group(); world.name = 'xh-bowstring'; world.add(...strings, arrow);
  t.group.add(world);
  const inner = mesh;   // its matrixWorld = the bow file frame in the world
  const frames = kit.frames.xh_bow, dur = kit.clips.xh_bow.duration;
  const pinchLocal = kit.bowPinch;
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _inv = new THREE.Matrix4();
  function place(m, a, b) {
    const d = _c.copy(b).sub(a), len = d.length();
    _q.setFromUnitVectors(_up, d.divideScalar(len || 1));
    m.matrix.compose(_a.copy(a).add(b).multiplyScalar(0.5), _q, new THREE.Vector3(1, len, 1));
  }
  const state = { drawn: false, arrow: false, string: new THREE.Vector3(), pinch: new THREE.Vector3(), tipTop: new THREE.Vector3(), tipBot: new THREE.Vector3(), rest: new THREE.Vector3(), nock: new THREE.Vector3() };
  function update() {
    t.group.updateMatrixWorld(true);
    _inv.copy(t.group.matrixWorld).invert();
    const F = inner.matrixWorld, toGroup = p => p.applyMatrix4(F).applyMatrix4(_inv);
    const top = toGroup(new THREE.Vector3(BOW.stringX, BOW.tipY, 0)), bot = toGroup(new THREE.Vector3(BOW.stringX, -BOW.tipY, 0));
    const nock = toGroup(new THREE.Vector3(BOW.stringX, BOW.restY, 0)), rest = toGroup(new THREE.Vector3(BOW.riserX, BOW.restY, 0.02));
    const act = t._mixer.existingAction(kit.clips.xh_bow), on = act && act.isRunning() && act.getEffectiveWeight() > 0.5;
    const i = on ? Math.min(frames.length - 1, Math.round(act.time / dur * (frames.length - 1))) : -1, f = i >= 0 ? frames[i].info : null;
    const pinch = pinchLocal.clone().applyMatrix4(t.bones.hand_r.matrixWorld).applyMatrix4(_inv);
    state.drawn = !!f?.drawn; state.arrow = !!f?.arrow;
    const sp = state.drawn ? pinch : nock;
    place(strings[0], top, sp); place(strings[1], bot, sp);
    arrow.visible = state.arrow;
    if (state.arrow) {
      const nk = state.drawn ? pinch : nock, dir = rest.clone().sub(nk).normalize();
      _q.setFromUnitVectors(_up, dir); arrow.matrix.compose(nk, _q, new THREE.Vector3(1, 1, 1));
    }
    Object.assign(state, { string: sp.clone(), pinch, tipTop: top, tipBot: bot, rest, nock });
  }
  return { update, state, strings, arrow };
}
