// Spell Lab's practice ground (tools overhaul T5, free sources only: code + the Biome Kit, no fal.ai):
//   paintedGround(heightAt) — the Biome Kit's painted ground (the same textured ground the games walk on) over the lab's
//                             bumpy hills, a worn earth path to the dummies blended in
//   rangeProps(heightAt)    — Biome Kit rocks (textured, mossy, seated on the slope) and grass tufts round the edges
//   trainingDummy(heightAt, x, z, s) — a straw-and-sacking dummy built in code: a tapered stake on crossed feet, a lathe-
//                             turned straw body bound with rope, straw-stuffed sleeves on the cross-bar, a burlap head
//                             with a stitched face and a straw tuft, a painted target on a sacking bib. Faces the caster.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeGround, buildProps } from '../../../biomekit/js/build.js';
import { PROPS, LOOKS } from '../../../biomekit/js/data.js';
import { rngOf, seat, propFootprint, rockSetOf, rockLook } from '../../../biomekit/js/plan.js';

const TAU = Math.PI * 2;
/** the worn path from the caster toward the dummies (0 = grass, 1 = bare earth) */
export const pathAt = (x, z) => Math.exp(-((x * 0.9 - Math.sin(z * 0.3) * 1.2) ** 2) / 1.6) * (z > -2.5 && z < 12.5 ? 1 : 0);

export function paintedGround(heightAt) {
  const m = makeGround({ size: 64, center: [0, 4], groundAt: heightAt, biomeAt: (x, z) => (pathAt(x, z) > 0.45 ? 'badlands' : 'meadow'), res: 0.4, blend: 1.6 });
  m.name = 'ground';
  return m;
}

export function rangeProps(heightAt, { seed = 11 } = {}) {
  const r = rngOf(seed), set = rockSetOf('hills'), items = [], busy = [[0, 0, 2.2], [0, 7.5, 1.6], [2.6, 10, 1.6], [-2.6, 10.6, 1.6]];
  const free = (x, z, rr) => busy.every(([bx, bz, br]) => Math.hypot(bx - x, bz - z) > br + rr) && pathAt(x, z) < 0.25;
  const place = (kind, x, z, size) => {
    const P = PROPS.kinds[kind]; if (!P) return false;
    const look = Math.floor(r() * LOOKS), rot = r() * TAU, F = propFootprint(kind, look, size);
    if (!free(x, z, F.reach)) return false;
    const st = seat(heightAt, x, z, F.reach * 0.9, P.align);
    items.push({ kind, x, y: st.y, z, rot, scale: F.scale, look, normal: st.normal, tone: P.tone, b: 'hills', ...rockLook(kind, set, r()) });
    busy.push([x, z, F.reach]); return true;
  };
  // the old five stones' spots, now real rocks, then more round the edge of the range
  for (const [x, z, s, k] of [[-4, 6, 1.3, 'boulder'], [4.5, 3, 0.9, 'mossy_boulder'], [-2.5, 13, 1.7, 'rock_cluster'], [5.5, 10.5, 1.5, 'cracked_boulder'], [-5.5, 1, 0.8, 'boulder']]) place(k, x, z, s);
  for (let k = 0; k < 60 && items.length < 14; k++) { const a = r() * TAU, d = 9 + r() * 10; place(['boulder', 'mossy_boulder', 'rock_cluster', 'stone'][k % 4], Math.cos(a) * d, 5 + Math.sin(a) * d, 0.6 + r() * 1.6); }
  const tufts = ['grass_tuft', 'grass_tuft', 'dry_grass', 'flower_patch'].filter(k => PROPS.kinds[k]);
  for (let k = 0; k < 220 && tufts.length; k++) {
    const x = (r() - 0.5) * 30, z = 4 + (r() - 0.5) * 30;
    if (pathAt(x, z) > 0.2 || Math.hypot(x, z) < 1.4) continue;
    const kind = tufts[k % tufts.length], P = PROPS.kinds[kind], look = Math.floor(r() * LOOKS), F = propFootprint(kind, look, 0.6 + r() * 0.6);
    items.push({ kind, x, y: heightAt(x, z), z, rot: r() * TAU, scale: F.scale, look, tone: P.tone, b: 'meadow' });
  }
  return buildProps(items, { quality: 'medium' });
}

// ---------------------------------------------------------------- the dummy's painted textures (canvas, made once)
let TEX = null;
function canvasTex(w, h, paint, repeat = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 4;
  return t;
}
function textures() {
  if (TEX) return TEX;
  const r = rngOf(42);
  const straw = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b8953f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {   // stalks running down the bundle, in golds and dry browns
      const x = r() * w, y = r() * h, l = 18 + r() * 60, tone = r();
      g.strokeStyle = tone < 0.15 ? 'rgba(110, 80, 34, .7)' : tone < 0.6 ? `rgba(${214 + r() * 30}, ${176 + r() * 30}, ${86 + r() * 30}, .8)` : `rgba(${160 + r() * 30}, ${124 + r() * 20}, ${52 + r() * 20}, .75)`;
      g.lineWidth = 1 + r() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + l); g.stroke();
      if (y + l > h) { g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + (r() - 0.5) * 6, y + l - h); g.stroke(); }
    }
  }, [3, 1.5]);
  const burlap = (face) => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#a88e68'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(80, 60, 36, ${0.18 + r() * 0.12})`; g.fillRect(0, y, w, 1.6); }
    for (let x = 0; x < w; x += 4) { g.fillStyle = `rgba(250, 230, 190, ${0.08 + r() * 0.08})`; g.fillRect(x, 0, 1.6, h); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(70, 50, 30, ${0.05 + r() * 0.08})`; g.beginPath(); g.arc(r() * w, r() * h, 6 + r() * 26, 0, TAU); g.fill(); }
    if (face) {   // a stitched face on the front half (u 0.25..0.75 is the side facing +z after the lathe turn)
      g.strokeStyle = '#2e2216'; g.lineWidth = 5; g.lineCap = 'round';
      for (const ex of [0.44, 0.56]) { const cx = ex * w, cy = h * 0.46; g.beginPath(); g.moveTo(cx - 8, cy - 8); g.lineTo(cx + 8, cy + 8); g.moveTo(cx + 8, cy - 8); g.lineTo(cx - 8, cy + 8); g.stroke(); }
      g.lineWidth = 3.5; g.beginPath(); g.moveTo(w * 0.43, h * 0.64); g.lineTo(w * 0.57, h * 0.64); g.stroke();
      for (let k = 0; k < 6; k++) { const x = w * (0.44 + k * 0.026); g.beginPath(); g.moveTo(x, h * 0.61); g.lineTo(x, h * 0.67); g.stroke(); }
    }
  });
  const target = canvasTex(256, 256, (g, w, h) => {
    g.drawImage(burlap(false).image, 0, 0);
    const cx = w / 2, cy = h / 2;
    for (const [rad, col] of [[104, '#8a2a1e'], [82, '#d9c9a4'], [60, '#8a2a1e'], [38, '#d9c9a4'], [16, '#8a2a1e']]) { g.fillStyle = col; g.globalAlpha = 0.85; g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(168, 142, 104, ${0.15 + r() * 0.2})`; g.fillRect(r() * w, r() * h, 2, 2); }   // paint worn into the weave
  });
  const wood = canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = '#6e4c2e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '40, 26, 14' : '150, 110, 70'}, ${0.25 + r() * 0.3})`; g.lineWidth = 1 + r() * 2; const x = r() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 8, h * 0.3, x + (r() - 0.5) * 8, h * 0.7, x, h); g.stroke(); }
  }, [1, 1]);
  const rope = canvasTex(64, 16, (g, w, h) => { g.fillStyle = '#6b5434'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(30, 20, 10, .6)'; g.lineWidth = 2; for (let x = -h; x < w; x += 6) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); } }, [8, 1]);
  const M = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, ...extra });
  TEX = { straw: M(straw), sack: M(burlap(false)), face: M(burlap(true)), target: M(target), wood: M(wood, { roughness: 0.85 }), rope: M(rope) };
  return TEX;
}

/** one training dummy at (x, z), s = scale; its group's origin is on the ground, its front faces the caster at (0, 0) */
export function trainingDummy(heightAt, x, z, s = 1) {
  const T = textures(), g = new THREE.Group();
  g.position.set(x, heightAt(x, z), z);
  g.rotation.y = Math.atan2(-x, -z);
  g.name = 'training dummy';
  const add = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // feet: two crossed planks, the stake through them
  add(new THREE.BoxGeometry(1.1, 0.09, 0.16), T.wood, 0, 0.05, 0, 0, Math.PI / 4);
  add(new THREE.BoxGeometry(1.1, 0.09, 0.16), T.wood, 0, 0.06, 0, 0, -Math.PI / 4);
  add(new THREE.CylinderGeometry(0.055, 0.085, 2.0, 10), T.wood, 0, 1.0, 0);
  // body: a straw bale turned on a lathe — narrow waist, full chest, bound in three places
  const prof = [[0.0, 0.55], [0.2, 0.56], [0.27, 0.66], [0.31, 0.85], [0.33, 1.08], [0.33, 1.26], [0.29, 1.42], [0.2, 1.52], [0.0, 1.55]].map(([rr, y]) => new THREE.Vector2(rr, y));
  add(new THREE.LatheGeometry(prof, 18), T.straw, 0, 0, 0).scale.set(1, 1, 0.82);
  for (const [y, rr] of [[0.68, 0.27], [1.0, 0.33], [1.36, 0.31]]) add(new THREE.TorusGeometry(rr, 0.022, 6, 24), T.rope, 0, y, 0, Math.PI / 2).scale.set(1, 0.82, 1);
  // a sacking bib with a painted target, tied over the chest
  add(new THREE.PlaneGeometry(0.42, 0.42), T.target, 0, 1.12, 0.285, -0.08);
  // arms: the cross-bar, its ends stuffed into straw sleeves bound at the wrist
  add(new THREE.CylinderGeometry(0.035, 0.035, 1.34, 8), T.wood, 0, 1.36, 0, 0, 0, Math.PI / 2);
  for (const sx of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.085, 0.36, 4, 10), T.straw, sx * 0.48, 1.36, 0, 0, 0, Math.PI / 2);
    add(new THREE.TorusGeometry(0.088, 0.016, 6, 16), T.rope, sx * 0.62, 1.36, 0, 0, Math.PI / 2);
    for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.006, 0.01, 0.16, 4), T.straw, sx * (0.71 + k * 0.004), 1.36 + (k - 2) * 0.025, (k % 2 - 0.5) * 0.05, 0, 0, sx * (Math.PI / 2 + (k - 2) * 0.12));
  }
  // head: a burlap sack, a stitched face, tied at the neck, straw poking from the top
  add(new THREE.SphereGeometry(0.2, 18, 14), T.face, 0, 1.76, 0, 0, -Math.PI / 2, 0).scale.set(1, 1.08, 0.94);
  add(new THREE.TorusGeometry(0.1, 0.02, 6, 16), T.rope, 0, 1.58, 0, Math.PI / 2);
  for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; add(new THREE.CylinderGeometry(0.006, 0.012, 0.18, 4), T.straw, Math.cos(a) * 0.05, 1.98, Math.sin(a) * 0.05, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); }
  // one mesh per material (6 draws a dummy, not ~30)
  const byMat = new Map();
  for (const m of g.children) { m.updateMatrix(); const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); geo.applyMatrix4(m.matrix); for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k); (byMat.get(m.material) || byMat.set(m.material, []).get(m.material)).push(geo); }
  g.clear();
  for (const [mat, list] of byMat) { const mesh = new THREE.Mesh(mergeGeometries(list, false), mat); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); for (const x of list) x.dispose(); }
  g.scale.setScalar(s);
  return g;
}
