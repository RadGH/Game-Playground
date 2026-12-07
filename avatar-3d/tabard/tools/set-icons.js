// Set-piece item icons from the real Tabard models (P2b, 2026-12-04; lessons rule 20: an item's icon is drawn from the
// worn model). A plain matte mannequin (the man, grey skin, no hair) wears ONLY the pieces one game item puts on — a
// helmet alone, the chest with its shoulder guards and belt, the gloves with their bracers, the legs, the boots — and
// the body is cut to that part with a box of clipping planes, so nothing else shows. One light set for every icon, one
// camera direction per slot; the picture is cropped to what was drawn and centred with the same margin.
//   window.renderSetIcon({ slot: 'head'|'chest'|'hands'|'legs'|'feet', items: [tabard ids] })
//   (2026-12-07, Deepmark D5: also 'shoulders'|'waist'|'wrists'|'back' — a piece worn as a prop shows alone, like a helmet;
//   one painted on the body is cut to its own band of the body; the five old slots draw exactly as before)
//     → { png: 256 px PNG data URL, webp: 256 px WebP, webpSmall: 64 px WebP }
import * as THREE from 'three';
import { createTabard } from '../js/tabard.js';

const PX = 512, OUT = 256, MARGIN = 0.88;                  // render size, icon size, share of the icon the art fills
const MANNEQUIN = { skin: { color: '#b9b2a6' }, hair: { id: 'bald', color: '#3b2618' }, facialHair: { id: 'none' }, extras: { id: 'none' }, brows: { id: 'straight' }, eyes: { id: 'round', color: '#5a3a22' } };
// where the camera looks from (yaw round the character from its front, toward its left; pitch up) per slot
const VIEW = { head: [0.55, 0.16], chest: [0.42, 0.1], legs: [0.18, 0.06], hands: [-1.15, 0.12], feet: [0.5, 0.3],
  shoulders: [0.5, 0.35], waist: [0.3, 0.12], wrists: [-1.15, 0.12], back: [Math.PI - 0.35, 0.12] };
const ALONE = new Set(['shoulders', 'waist', 'wrists', 'back']);   // the later slots: a prop piece is drawn alone

const canvas = document.createElement('canvas'); canvas.width = canvas.height = PX; document.body.append(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(PX, PX, false);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.setClearColor(0x000000, 0); renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3028, 1.5));
const key = new THREE.DirectionalLight(0xfff1dc, 2.6); key.position.set(-2.5, 4, 4); scene.add(key);
const rim = new THREE.DirectionalLight(0x9fc4ff, 1.6); rim.position.set(3, 2.5, -4); scene.add(rim);
const fill = new THREE.DirectionalLight(0xffc89a, 0.55); fill.position.set(3, 0.5, 3); scene.add(fill);
const camera = new THREE.PerspectiveCamera(24, 1, 0.01, 50);

const wp = (b, out = new THREE.Vector3()) => b.getWorldPosition(out);
/** The box (world space) the slot's part of the body lives in. */
function partBox(slot, B) {
  const box = new THREE.Box3();
  const add = (p, r) => box.union(new THREE.Box3(p.clone().subScalar(r), p.clone().addScalar(r)));
  const pel = wp(B.pelvis), neck = wp(B.neck_01);
  if (slot === 'chest') {
    box.set(new THREE.Vector3(-0.33, pel.y - 0.05, -0.3), new THREE.Vector3(0.33, neck.y + 0.035, 0.3));
  } else if (slot === 'legs') {
    const foot = wp(B.foot_l);
    box.set(new THREE.Vector3(-0.21, foot.y + 0.1, -0.25), new THREE.Vector3(0.21, pel.y + 0.1, 0.25));
  } else if (slot === 'hands') {
    const el = wp(B.lowerarm_r), ha = wp(B.hand_r), dir = ha.clone().sub(el);
    add(el.clone().lerp(ha, 0.35), 0.075); add(ha, 0.08); add(ha.clone().addScaledVector(dir, 0.5), 0.085);
  } else if (slot === 'shoulders') {
    const ua = wp(B.upperarm_l), ub = wp(B.upperarm_r);
    box.set(new THREE.Vector3(Math.min(ua.x, ub.x) - 0.16, Math.min(ua.y, ub.y) - 0.2, -0.28), new THREE.Vector3(Math.max(ua.x, ub.x) + 0.16, neck.y + 0.1, 0.28));
  } else if (slot === 'waist') {
    box.set(new THREE.Vector3(-0.27, pel.y - 0.1, -0.24), new THREE.Vector3(0.27, pel.y + 0.2, 0.24));
  } else if (slot === 'wrists') {
    const el = wp(B.lowerarm_r), ha = wp(B.hand_r);
    add(el.clone().lerp(ha, 0.3), 0.08); add(el.clone().lerp(ha, 0.9), 0.08);
  } else if (slot === 'back') {
    const foot = wp(B.foot_l);
    box.set(new THREE.Vector3(-0.5, foot.y + 0.25, -0.5), new THREE.Vector3(0.5, neck.y + 0.15, 0.32));
  } else if (slot === 'feet') {
    for (const s of ['l', 'r']) { const f = wp(B['foot_' + s]), c = wp(B['calf_' + s]); add(f, 0.1); add(B['ball_' + s] ? wp(B['ball_' + s]) : f, 0.08); add(c.clone().lerp(f, 0.55), 0.08); }
    box.min.y = Math.min(box.min.y, -0.05);
  }
  return box;
}
const planesOf = box => [
  new THREE.Plane(new THREE.Vector3(1, 0, 0), -box.min.x), new THREE.Plane(new THREE.Vector3(-1, 0, 0), box.max.x),
  new THREE.Plane(new THREE.Vector3(0, 1, 0), -box.min.y), new THREE.Plane(new THREE.Vector3(0, -1, 0), box.max.y),
  new THREE.Plane(new THREE.Vector3(0, 0, 1), -box.min.z), new THREE.Plane(new THREE.Vector3(0, 0, -1), box.max.z),
];

/** Crop the render to what was drawn, centre it in a square with the same margin, soft drop shadow. */
function crop() {
  const c = document.createElement('canvas'); c.width = c.height = PX;
  const g = c.getContext('2d'); g.drawImage(canvas, 0, 0);
  const d = g.getImageData(0, 0, PX, PX).data;
  let x0 = PX, y0 = PX, x1 = -1, y1 = -1;
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) if (d[(y * PX + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) throw new Error('nothing drawn');
  const w = x1 - x0 + 1, h = y1 - y0 + 1, side = Math.max(w, h) / MARGIN;
  const o = document.createElement('canvas'); o.width = o.height = OUT;
  const q = o.getContext('2d'), s = OUT / side;
  q.shadowColor = 'rgba(0,0,0,0.55)'; q.shadowBlur = OUT * 0.035; q.shadowOffsetY = OUT * 0.015;
  q.imageSmoothingQuality = 'high';
  q.drawImage(c, x0, y0, w, h, (OUT - w * s) / 2, (OUT - h * s) / 2, w * s, h * s);
  const small = document.createElement('canvas'); small.width = small.height = 64;
  const sg = small.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(o, 0, 0, 64, 64);
  return { png: o.toDataURL('image/png'), webp: o.toDataURL('image/webp', 0.92), webpSmall: small.toDataURL('image/webp', 0.92), filled: +(Math.max(w, h) / side).toFixed(3) };
}

window.renderSetIcon = async ({ slot, items, body = 'male' }) => {
  const t = await createTabard({ body, items, look: { body, ...MANNEQUIN }, clip: 'idle' });
  try {
    scene.add(t.group);
    t._mixer.stopAllAction(); t.play('idle', 0); t._mixer.setTime(0);
    for (let i = 0; i < 30; i++) t.update(1 / 60);
    t.group.updateMatrixWorld(true);
    let box;
    // a later slot's piece worn as a prop (a holder named '<prop>@<bone>'): drawn alone, as a helmet is
    const asProp = ALONE.has(slot) && (() => { let n = 0; t.group.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) { let p = o; while (p && p !== t.group) { if (p.name.includes('@')) { n++; break; } p = p.parent; } } }); return n > 0; })();
    if (slot === 'head' || asProp) {
      box = new THREE.Box3();
      t.group.traverse(o => {
        if (!o.isMesh) return;
        // only the worn prop: its mesh hangs under a holder named '<prop>@<bone>' (the eyes, hair and body do not)
        let p = o, prop = false; while (p && p !== t.group) { if (p.name.includes('@')) { prop = true; break; } p = p.parent; }
        if (o.isSkinnedMesh || !prop) { o.visible = false; return; }
        box.expandByObject(o);
      });
    } else {
      box = partBox(slot, t.bones);
      const planes = planesOf(box);
      t.group.traverse(o => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        o.material = Array.isArray(o.material) ? mats.map(m => { const c = m.clone(); c.clippingPlanes = planes; return c; }) : (() => { const c = mats[0].clone(); c.clippingPlanes = planes; return c; })();
      });
    }
    const centre = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2;
    const [yaw, pitch] = VIEW[slot];
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2) * 1.05;
    camera.position.copy(centre).addScaledVector(dir, dist); camera.near = Math.max(0.01, dist - radius * 3); camera.far = dist + radius * 4;
    camera.lookAt(centre); camera.updateProjectionMatrix();
    renderer.clear(); renderer.render(scene, camera);
    return crop();
  } finally {
    scene.remove(t.group); t.dispose?.();
  }
};
window.setIconsReady = true;
