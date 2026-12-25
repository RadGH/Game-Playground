// Girderfall — the machines, drawn. Every machine is built from shapes in code: extruded side profiles (dozer hood and
// blade, counterweights, jaws), rounded boxes, tubes and a welded lattice, then merged per material so a whole machine
// costs a handful of draws on a phone. Painted with its own worn fleet paint (chips, scratches, rain streaks, mud rising
// from the ground in the vertex colour), a fleet decal, a grille, tread on the tyres, track shoes that really run round
// their rollers (each side at its own speed when it turns), hydraulic rams that follow the boom, lit lamps with beams,
// a beacon, exhaust that turns black when it works hard, dust off the tracks and the tyres.
// The body follows its physics piece; the boom is laid between its foot and the head the physics moves (two-bone reach).
//   buildVehicle(kind, tex, def, opts) -> { group, update(state, dt, time, fx), strike(), dispose() }
//   state: one entry of extras.vehicles (at, heading, head, headKind, busy, throttle, load, work, ...). Forward is +x.
//   opts.low(): true on the Low picture setting (no lamp beams).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------- pictures painted in code (made once)
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function texOf(c, { repeat = true, srgb = true } = {}) { const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
/** Fleet paint: near white (the material tints it), fine grain, chips to the primer and bare steel, scratches, rain streaks. One repeat = 2 m. */
function paintPictures() {
  const S = 512, R = rnd(77);
  const col = canvas(S, S, (c) => {
    c.fillStyle = '#f2f0ea'; c.fillRect(0, 0, S, S);
    const img = c.getImageData(0, 0, S, S), d = img.data; for (let i = 0; i < d.length; i += 4) { const k = 1 - R() * 0.06; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } c.putImageData(img, 0, 0);
    for (let i = 0; i < 40; i++) {                                  // rain streaks from the top
      const x = R() * S, w = 2 + R() * 9, len = 40 + R() * 220, y = R() * S, g = c.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, `rgba(70,62,50,${0.06 + R() * 0.12})`); g.addColorStop(1, 'rgba(70,62,50,0)'); c.fillStyle = g; c.fillRect(x, y, w, len); if (y + len > S) c.fillRect(x, y - S, w, len);
    }
    for (let i = 0; i < 34; i++) {                                  // chips: dark primer with a bright steel core
      const x = R() * S, y = R() * S, r = 1.2 + R() * R() * 6; c.fillStyle = 'rgba(60,56,52,.85)'; c.beginPath();
      for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283, rr = r * (0.6 + R() * 0.7); c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.fill();
      if (r > 4) { c.fillStyle = 'rgba(170,170,168,.8)'; c.beginPath(); c.arc(x, y, r * 0.35, 0, 7); c.fill(); }
    }
    for (let i = 0; i < 46; i++) { const x = R() * S, y = R() * S, a = R() * 6.283, l = 8 + R() * 50; c.strokeStyle = `rgba(${R() < 0.5 ? '255,255,250' : '50,46,40'},${0.12 + R() * 0.2})`; c.lineWidth = 0.6 + R(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.3); c.stroke(); }
  });
  const rough = canvas(S, S, (c) => {
    c.fillStyle = '#9d9d9d'; c.fillRect(0, 0, S, S);
    const img = c.getImageData(0, 0, S, S), d = img.data; for (let i = 0; i < d.length; i += 4) { const v = 150 + R() * 40; d[i] = d[i + 1] = d[i + 2] = v; } c.putImageData(img, 0, 0);
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(230,230,230,${0.3 + R() * 0.4})`; c.beginPath(); c.arc(R() * S, R() * S, 2 + R() * 14, 0, 7); c.fill(); }
  });
  return { map: texOf(col), roughnessMap: texOf(rough, { srgb: false }) };
}
/** Diagonal hazard stripes, black on yellow, a little worn. One repeat = 0.8 m. */
function hazardPicture() {
  return texOf(canvas(256, 256, (c, S) => {
    c.fillStyle = '#f3b51c'; c.fillRect(0, 0, S, S); c.fillStyle = '#17171a';
    for (let k = -2; k < 3; k++) { c.beginPath(); c.moveTo(k * S / 2, 0); c.lineTo(k * S / 2 + S / 4, 0); c.lineTo(k * S / 2 + S / 4 + S, S); c.lineTo(k * S / 2 + S, S); c.fill(); }
    const R = rnd(5); for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(90,80,60,${0.2 + R() * 0.4})`; c.fillRect(R() * S, R() * S, 1 + R() * 5, 1 + R() * 3); }
  }));
}
/** Engine grille: louvres with dark gaps. One repeat = 0.5 m. */
function grillePicture() {
  return texOf(canvas(128, 128, (c, S) => {
    c.fillStyle = '#0c0d0f'; c.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 16) { const g = c.createLinearGradient(0, y, 0, y + 11); g.addColorStop(0, '#5a5d63'); g.addColorStop(1, '#202226'); c.fillStyle = g; c.fillRect(0, y + 2, S, 10); }
  }));
}
/** Tyre tread: chevron blocks across the width (u runs round the tyre: 1 repeat = one block pair). */
function treadPicture() {
  return texOf(canvas(64, 128, (c, w, h) => {
    c.fillStyle = '#0b0b0c'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a2a2c';
    c.beginPath(); c.moveTo(0, 6); c.lineTo(w * 0.7, h * 0.46); c.lineTo(w * 0.7, h * 0.46 + 14); c.lineTo(0, 26); c.fill();
    c.beginPath(); c.moveTo(w, h - 6); c.lineTo(w * 0.3, h * 0.54); c.lineTo(w * 0.3, h * 0.54 - 14); c.lineTo(w, h - 26); c.fill();
  }));
}
/** The pool of lamplight on the ground ahead of a working machine: bright in the middle, soft to nothing at the edge. */
function poolPicture() {
  return texOf(canvas(128, 128, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.45, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); }), { repeat: false });
}
/** The fleet decal on a machine's side: the company mark and the machine's own number. */
function decalPicture(code, ink) {
  return texOf(canvas(512, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = ink;
    // the mark: a falling girder in a square
    c.fillRect(8, 16, 96, 96); c.fillStyle = 'rgba(0,0,0,0)'; c.globalCompositeOperation = 'destination-out';
    c.save(); c.translate(56, 64); c.rotate(-0.5); c.fillRect(-36, -9, 72, 18); c.fillRect(-36, -20, 8, 40); c.fillRect(28, -20, 8, 40); c.restore();
    c.globalCompositeOperation = 'source-over'; c.fillStyle = ink;
    c.font = '800 54px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textBaseline = 'middle'; c.fillText('GIRDERFALL', 120, 48);
    c.font = '700 34px "Barlow Condensed", "Arial Narrow", sans-serif'; c.fillText(`DEMOLITION · ${code}`, 122, 98);
  }), { repeat: false });
}

const M = {};
function mats(tex) {
  if (M.dark) return M;
  const P = paintPictures();
  const std = o => new THREE.MeshStandardMaterial(o);
  M.paintPics = P;
  M.paint = {};                                                     // fleet paint by colour (made as they are needed)
  M.dark = std({ color: 0x23252a, roughness: 0.62, metalness: 0.55, vertexColors: true }); M.dark.userData.tile = 1;
  M.iron = std({ map: tex.steel.map, normalMap: tex.steel.normalMap, roughnessMap: tex.steel.roughnessMap, color: 0x6c7078, metalness: 0.85, roughness: 1, vertexColors: true }); M.iron.userData.tile = 1;
  M.steel = std({ map: tex.steel.map, normalMap: tex.steel.normalMap, roughnessMap: tex.steel.roughnessMap, color: 0xb3b8bf, metalness: 0.9, roughness: 0.8, vertexColors: true }); M.steel.userData.tile = 1;
  M.chrome = std({ color: 0xd8dce2, roughness: 0.14, metalness: 1 });
  M.rubber = std({ color: 0x141416, roughness: 0.92, metalness: 0, vertexColors: true });
  M.tread = std({ map: treadPicture(), color: 0xffffff, roughness: 0.95, metalness: 0 }); M.tread.map.repeat.set(18, 1);
  M.glass = std({ color: 0x1d3442, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.8, transparent: true, opacity: 0.78 });
  M.inside = std({ color: 0x15161a, roughness: 0.9 });
  M.hazard = std({ map: hazardPicture(), roughness: 0.55, metalness: 0.2, vertexColors: true }); M.hazard.userData.tile = 1 / 0.8;
  M.grille = std({ map: grillePicture(), roughness: 0.6, metalness: 0.6 }); M.grille.userData.tile = 2;
  M.lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0cc).multiplyScalar(0.85), toneMapped: false });
  M.tail = new THREE.MeshBasicMaterial({ color: 0xff2a14, toneMapped: false });
  M.amber = new THREE.MeshBasicMaterial({ color: 0xffa51e, toneMapped: false });
  M.beam = new THREE.MeshBasicMaterial({ map: poolPicture(), color: 0xffe2a8, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });
  M.rubble = std({ map: tex.concrete.map, normalMap: tex.concrete.normalMap, roughness: 1, color: 0x9a9288 });
  M.brick = std({ map: tex.concrete.map, roughness: 1, color: 0x8a5a44 });
  return M;
}
function paintOf(color) {
  if (!M.paint[color]) { const m = M.paint[color] = new THREE.MeshStandardMaterial({ map: M.paintPics.map, roughnessMap: M.paintPics.roughnessMap, color, metalness: 0.12, roughness: 1, vertexColors: true }); m.userData.tile = 0.5; }
  return M.paint[color];
}

// ---------------------------------------------------------------- shapes
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 18), CYL8 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8), BALL = new THREE.SphereGeometry(0.5, 14, 10);
const ROCK = new THREE.IcosahedronGeometry(0.5, 0);
/** Plain white vertex colour (instanced shapes drawn with the vertex-coloured materials). */
const white = geo => { geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3)); return geo; };
const RAM = white(new THREE.CylinderGeometry(0.5, 0.5, 1, 14));
const UP = new THREE.Vector3(0, 1, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const rounded = new Map();
function roundBox(sx, sy, sz, r) { const k = `${sx.toFixed(2)}:${sy.toFixed(2)}:${sz.toFixed(2)}:${r}`; if (!rounded.has(k)) rounded.set(k, new RoundedBoxGeometry(sx, sy, sz, 2, Math.min(r, sx / 2.05, sy / 2.05, sz / 2.05))); return rounded.get(k); }
/** A side profile [[x, y], ...] (counter-clockwise) extruded across the width, centred on z. */
function profile(pts, width, bevel = 0.04) {
  const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, width - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -(width - bevel * 2) / 2); return g;
}

/** Geometry gathered per material and merged into one mesh each when done. tile materials get box UVs in metres. */
function batch(parent, dirt = null) {
  const lists = new Map();
  const B = {
    geo(geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.clearGroups();
      _e.set(rx, ry, rz); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)); g.applyMatrix4(_m);
      if (!lists.has(mat)) lists.set(mat, []); lists.get(mat).push(g); return g;
    },
    box(mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) { return B.geo(BOX, mat, x, y, z, sx, sy, sz, rx, ry, rz); },
    rbox(mat, x, y, z, sx, sy, sz, r = 0.08, rx = 0, ry = 0, rz = 0) { return B.geo(roundBox(sx, sy, sz, r), mat, x, y, z, 1, 1, 1, rx, ry, rz); },
    /** A cylinder along an axis ('x', 'y' or 'z'). */
    cyl(mat, x, y, z, r, h, axis = 'y', geo = CYL) { return B.geo(geo, mat, x, y, z, r * 2, h, r * 2, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0); },
    /** A round bar from a to b. */
    tube(mat, a, b, r, geo = CYL8) { _a.set(...a); _b.set(...b); const d = _b.clone().sub(_a), l = d.length(); _q.setFromUnitVectors(UP, d.normalize()); _e.setFromQuaternion(_q); return B.geo(geo, mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r * 2, l, r * 2, _e.x, _e.y, _e.z); },
    prof(mat, pts, width, z = 0, bevel = 0.04) { const g = profile(pts, width, bevel); const out = B.geo(g, mat, 0, 0, z); g.dispose(); return out; },
    done() {
      const out = [];
      for (const [mat, list] of lists) {
        const geo = mergeGeometries(list, false); for (const g of list) g.dispose(); if (!geo) continue;
        const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
        if (mat.userData.tile) {                                    // box UVs in metres, so every part shares one texel size
          const uv = geo.attributes.uv, k = mat.userData.tile;
          for (let i = 0; i < n; i++) { const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i)), x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (ay >= ax && ay >= az) uv.setXY(i, x * k, z * k); else if (ax >= az) uv.setXY(i, z * k, y * k); else uv.setXY(i, x * k, y * k); }
        }
        if (mat.vertexColors) {                                     // mud and dust rising from the ground, and a darker underside
          const c = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) {
            const y = pos.getY(i), under = nor.getY(i) < -0.5 ? 0.6 : 1;
            const m = dirt == null ? 0 : Math.pow(Math.max(0, Math.min(1, 1 - (y - dirt) / 1.25)), 1.6) * 0.62;
            c[i * 3] = (1 - m * 0.42) * under; c[i * 3 + 1] = (1 - m * 0.5) * under; c[i * 3 + 2] = (1 - m * 0.6) * under;
          }
          geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
        }
        const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = !mat.transparent; mesh.receiveShadow = !mat.transparent && !mat.isMeshBasicMaterial; parent.add(mesh); out.push(mesh);
      }
      lists.clear(); return out;
    },
  };
  return B;
}

/** A pair of crawler tracks: frames, sprockets, idlers, rollers (static) and shoes that run round the loop (instanced). */
function crawlerTracks(g, B, { x = 0, len, th, tw, z, y0, frame }) {
  const r = th / 2 - 0.04, yc = y0 + th / 2, a = len / 2 - r - 0.02, P = 4 * a + 2 * Math.PI * r, pitch = Math.max(0.16, th * 0.24), n = Math.round(P / pitch), step = P / n;
  for (const s of [-1, 1]) {
    const zz = s * z;
    B.rbox(frame, x, yc, zz, len - th * 0.9, th * 0.52, tw * 0.62, 0.06);                        // the track frame
    B.cyl(M.iron, x - a, yc, zz, r * 0.9, tw * 0.72, 'z'); B.cyl(M.dark, x - a, yc, zz, r * 0.5, tw * 0.9, 'z'); // the drive sprocket and its hub
    for (let k = 0; k < 11; k++) { const t = k / 11 * Math.PI * 2; B.box(M.iron, x - a + Math.cos(t) * r * 0.92, yc + Math.sin(t) * r * 0.92, zz, r * 0.18, r * 0.18, tw * 0.5, 0, 0, t); }
    B.cyl(M.iron, x + a, yc, zz, r * 0.86, tw * 0.66, 'z'); B.cyl(M.steel, x + a, yc, zz, r * 0.32, tw * 0.86, 'z'); // the idler
    const rollers = Math.max(3, Math.round(2 * a / (th * 0.62)));
    for (let k = 1; k < rollers; k++) { const xx = x - a + 2 * a * k / rollers; B.cyl(M.iron, xx, y0 + 0.1 + th * 0.12, zz, th * 0.15, tw * 0.6, 'z'); }
    for (const f of [-0.33, 0.33]) B.cyl(M.iron, x + a * f, y0 + th - 0.12, zz, th * 0.09, tw * 0.5, 'z');      // carrier rollers
    B.box(M.hazard, x, yc + th * 0.08, zz + s * tw * 0.32, len * 0.34, th * 0.16, 0.02);           // a warning band on the frame
  }
  // the shoes: one plate with a grouser bar, run round the loop
  const plate = mergeGeometries([new THREE.BoxGeometry(step * 0.9, 0.06, tw).toNonIndexed(), new THREE.BoxGeometry(step * 0.2, 0.07, tw).translate(0, -0.06, 0).toNonIndexed()], false);
  white(plate); const shoes = new THREE.InstancedMesh(plate, M.dark, n * 2); shoes.castShadow = true; shoes.receiveShadow = true; shoes.frustumCulled = false; g.add(shoes);
  const off = [0, 0], mat = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), ZA = new THREE.Vector3(0, 0, 1);
  const at = (s, out) => {
    s = ((s % P) + P) % P; let px, py, th2;
    if (s < 2 * a) { px = -a + s; py = yc - r; th2 = 0; }
    else if (s < 2 * a + Math.PI * r) { const f = -Math.PI / 2 + (s - 2 * a) / r; px = a + r * Math.cos(f); py = yc + r * Math.sin(f); th2 = f + Math.PI / 2; }
    else if (s < 4 * a + Math.PI * r) { px = a - (s - 2 * a - Math.PI * r); py = yc + r; th2 = Math.PI; }
    else { const f = Math.PI / 2 + (s - 4 * a - Math.PI * r) / r; px = -a + r * Math.cos(f); py = yc + r * Math.sin(f); th2 = f + Math.PI / 2; }
    out.x = px; out.y = py; out.t = th2;
  };
  const o = {};
  const place = () => {
    for (let side = 0; side < 2; side++) for (let i = 0; i < n; i++) { at(i * step + off[side], o); q.setFromAxisAngle(ZA, o.t); mat.compose(v.set(x + o.x, o.y, (side ? 1 : -1) * z), q, one); shoes.setMatrixAt(side * n + i, mat); }
    shoes.instanceMatrix.needsUpdate = true;
  };
  place();
  return { mesh: shoes, run(vl, vr, dt) { if (Math.abs(vl) < 0.01 && Math.abs(vr) < 0.01) return; off[0] -= vl * dt; off[1] -= vr * dt; place(); } };
}

/** Hydraulic rams: barrels and polished rods between two moving points (two instanced meshes for every ram of a machine). */
function ramSet(g, count, paint, r = 0.12) {
  const barrels = new THREE.InstancedMesh(RAM, paint, count), rods = new THREE.InstancedMesh(RAM, M.chrome, count);
  for (const m of [barrels, rods]) { m.castShadow = true; m.frustumCulled = false; g.add(m); }
  const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), d = new THREE.Vector3(), p = new THREE.Vector3(), s = new THREE.Vector3();
  return {
    set(i, a, b) {
      d.subVectors(b, a); const l = d.length(); d.divideScalar(l || 1); q.setFromUnitVectors(UP, d);
      const bl = l * 0.56; p.copy(a).addScaledVector(d, bl / 2); mt.compose(p, q, s.set(r * 2, bl, r * 2)); barrels.setMatrixAt(i, mt);
      const rl = l * 0.5; p.copy(b).addScaledVector(d, -rl / 2); mt.compose(p, q, s.set(r * 1.1, rl, r * 1.1)); rods.setMatrixAt(i, mt);
    },
    flush() { barrels.instanceMatrix.needsUpdate = rods.instanceMatrix.needsUpdate = true; },
  };
}

/** A cab: pillars, roof, glass all round, a seat and a dash inside, wipers, a mirror. Its floor is at y. */
function cabin(B, paint, x, y, z, sx, sy, sz) {
  const p = 0.09;
  B.box(M.inside, x, y + sy * 0.4, z, sx * 0.96, sy * 0.8, sz * 0.96);                              // the dark inside (seen through the glass)
  B.rbox(paint, x - sx * 0.2, y + sy * 0.25, z, sx * 0.3, sy * 0.24, sz * 0.5, 0.05);               // the seat
  B.rbox(paint, x - sx * 0.32, y + sy * 0.52, z, sx * 0.1, sy * 0.42, sz * 0.46, 0.04);             // its back
  B.box(M.dark, x + sx * 0.36, y + sy * 0.32, z, sx * 0.18, sy * 0.18, sz * 0.86);                  // the dash
  for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.box(paint, x + cx * (sx / 2 - p / 2), y + sy / 2, z + cz * (sz / 2 - p / 2), p, sy, p);
  B.box(paint, x, y + 0.08, z, sx, 0.16, sz);                                                       // the sill
  B.rbox(paint, x, y + sy + 0.06, z, sx + 0.14, 0.14, sz + 0.14, 0.05);                             // the roof
  B.box(M.glass, x + sx / 2 - 0.02, y + sy * 0.58, z, 0.03, sy * 0.78, sz - p * 2);                 // windscreen
  B.box(M.glass, x - sx / 2 + 0.02, y + sy * 0.58, z, 0.03, sy * 0.78, sz - p * 2);
  for (const s of [-1, 1]) B.box(M.glass, x, y + sy * 0.58, z + s * (sz / 2 - 0.02), sx - p * 2, sy * 0.78, 0.03);
  B.box(M.dark, x + sx / 2 + 0.01, y + sy * 0.3, z - sz * 0.15, 0.02, 0.04, sz * 0.5, 0.5, 0, 0);    // a wiper
  return [x + sx * 0.38 + 0.1, y + sy + 0.2];
}
/** A rail of round bar along points (posts at every point). */
function rail(B, pts, h = 0.9, r = 0.025) { for (let i = 0; i < pts.length; i++) { const p = pts[i]; B.tube(M.chrome, p, [p[0], p[1] + h, p[2]], r); if (i) { const q = pts[i - 1]; B.tube(M.chrome, [q[0], q[1] + h, q[2]], [p[0], p[1] + h, p[2]], r); B.tube(M.chrome, [q[0], q[1] + h / 2, q[2]], [p[0], p[1] + h / 2, p[2]], r * 0.8); } } }
/** A lamp: a dark housing and a bright lens facing +x (or -x with back). Returns where its beam starts. */
function lamp(B, x, y, z, s = 0.2, back = false, mat = M.lamp) { const d = back ? -1 : 1; B.box(M.dark, x - d * s * 0.3, y, z, s * 0.7, s, s * 1.2); B.cyl(mat, x + d * s * 0.06, y, z, s * 0.34, 0.04, 'x'); return [x + d * 0.08, y, z]; }
/** An exhaust stack with a rain cap; returns its mouth. */
function stack(B, x, y, z, h = 1.1, r = 0.09) { B.cyl(M.dark, x, y + h / 2, z, r, h); B.cyl(M.chrome, x, y + h * 0.3, z, r * 1.5, h * 0.35); B.box(M.dark, x - r * 0.6, y + h + 0.04, z, r * 2.6, 0.03, r * 2.4, 0, 0, 0.35); return [x, y + h + 0.1, z]; }

// fleet colours and numbers
const LOOK = {
  dozer: { paint: 0xf0ad1c, code: 'DZ-04' },
  excavator: { paint: 0xf2b11f, code: 'HR-11' },
  robot: { paint: 0xe2561a, code: 'RB-02' },
  crawler: { paint: 0xe8e4da, trim: 0xc23a2a, code: 'CC-07' },
  truck: { paint: 0xf0ad1c, code: 'DT-19' },
};

export function buildVehicle(kind, tex, def, opts = {}) {
  mats(tex);
  const g = new THREE.Group(), [L, H, W] = def.size, y0 = -H / 2, look = LOOK[kind] || LOOK.dozer, paint = paintOf(look.paint), trim = look.trim ? paintOf(look.trim) : paint;
  const B = batch(g, y0), lamps = [], extra = [];
  let tracks = null, exhaust = [0, H / 2, 0], beacon = null, arm = null, bed = null, wheels = null, rams = null;
  const beams = new THREE.Group(); g.add(beams);
  /** A beam out of a lamp (a soft additive cone, hidden on Low). */
  /** Lamplight on the ground ahead (one soft pool per machine, from its front lamps; hidden on Low and while it stands idle). */
  const beam = (p, len = 7, spread = 1.4) => { if (beams.children.length) return; const c = new THREE.Mesh(new THREE.PlaneGeometry(len, spread * 3.2), M.beam); c.rotation.x = -Math.PI / 2; c.position.set(p[0] + len * 0.55, y0 + 0.03, 0); c.renderOrder = 3; beams.add(c); extra.push(c.geometry); };
  /** The fleet decal on both sides at (x, y), width w, on the faces at ±z. */
  const decal = (x, y, z, w) => {
    const mat = new THREE.MeshStandardMaterial({ map: decalPicture(look.code, kind === 'robot' ? '#f4efe6' : '#1b1b1d'), transparent: true, roughness: 0.7, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), mat); m.position.set(x, y, s * (z + 0.012)); if (s < 0) m.rotation.y = Math.PI; g.add(m); extra.push(m.geometry); }
    extra.push(mat.map, mat);
  };

  if (kind === 'dozer') {
    const th = 1.05, tw = 0.66, tz = W / 2 - tw / 2 - 0.42;
    tracks = crawlerTracks(g, B, { x: -0.3, len: L * 0.74, th, tw, z: tz, y0, frame: M.dark });
    B.rbox(M.dark, -0.3, y0 + th * 0.85, 0, L * 0.62, 0.36, tz * 2 - tw * 0.4, 0.06);                         // main frame
    for (const s of [-1, 1]) { B.box(paint, -0.4, y0 + th + 0.06, s * tz, L * 0.62, 0.08, tw + 0.16); B.box(M.hazard, -0.4 - L * 0.31, y0 + th - 0.08, s * tz, 0.04, 0.24, tw + 0.14); }  // track guards
    // the engine hood: a sloped side profile across its width, the grille in its nose, louvres on its flank
    B.prof(paint, [[-0.55, y0 + 1.0], [1.72, y0 + 1.0], [1.86, y0 + 1.5], [1.62, y0 + 2.02], [-0.55, y0 + 2.08]], 1.75, 0, 0.08);
    B.box(M.grille, 1.84, y0 + 1.5, 0, 0.06, 0.62, 1.3, 0, 0, -0.35);
    for (const s of [-1, 1]) B.box(M.grille, -0.1, y0 + 1.5, s * 0.88, 0.8, 0.45, 0.02);
    B.rbox(paint, -1.95, y0 + 1.5, 0, 0.9, 0.95, tz * 2 + tw * 0.6, 0.1);                                    // the rear housing / fuel tank
    B.box(M.hazard, -2.41, y0 + 1.5, 0, 0.02, 0.5, tz * 2);
    const roof = cabin(B, paint, -1.0, y0 + 2.0, 0, 1.55, 1.35, 1.9);
    for (const s of [-1, 1]) { lamps.push(lamp(B, roof[0], roof[1], s * 0.57, 0.2)); beam(lamps[lamps.length - 1], 10, 2, 1, 0.22); }
    exhaust = stack(B, 0.95, y0 + 2.0, 0.42, 1.25); B.cyl(M.dark, 0.6, y0 + 2.3, -0.45, 0.16, 0.5); B.cyl(M.chrome, 0.6, y0 + 2.62, -0.45, 0.22, 0.18);  // stack, air precleaner
    // the blade: a curved moldboard, end bits, a cutting edge, ribs behind, push arms to the frame and the lift rams
    const bx = L / 2 - 0.42, bh = 1.5, bw = W, arc = []; for (let i = 0; i <= 8; i++) { const t = i / 8, a = -0.9 + t * 1.9; arc.push([bx + 0.3 - Math.cos(a) * 0.38, y0 + 0.08 + t * bh]); }
    B.prof(M.iron, [...arc, ...arc.slice().reverse().map(([x, y]) => [x - 0.13, y])], bw, 0, 0.02);
    B.box(M.steel, bx + 0.2, y0 + 0.08, 0, 0.18, 0.14, bw + 0.02);
    for (const s of [-1, 1]) { B.prof(paint, [[bx - 0.15, y0 + 0.05], [bx + 0.24, y0 + 0.05], [bx + 0.2, y0 + bh], [bx - 0.15, y0 + bh]], 0.08, s * (bw / 2 - 0.04), 0.01); }
    for (const zz of [-1.2, -0.4, 0.4, 1.2]) B.box(paint, bx - 0.24, y0 + 0.78, zz, 0.2, 1.25, 0.1);
    B.box(paint, bx - 0.28, y0 + 1.42, 0, 0.18, 0.12, bw * 0.96);
    for (const s of [-1, 1]) { B.tube(paint, [bx - 0.3, y0 + 0.5, s * (W / 2 - 0.1)], [-1.1, y0 + 0.62, s * (W / 2 - 0.1)], 0.11); B.cyl(M.steel, -1.1, y0 + 0.62, s * (W / 2 - 0.1), 0.16, 0.2, 'z'); }
    rams = ramSet(g, 2, paint, 0.1);
    for (const [i, s] of [[0, -1], [1, 1]]) rams.set(i, new THREE.Vector3(1.55, y0 + 1.95, s * 0.98), new THREE.Vector3(bx - 0.3, y0 + 1.05, s * 0.98)); rams.flush();
    // the ripper at the back: a beam on two arms and a tooth into the ground
    B.box(M.iron, -L / 2 + 0.05, y0 + 0.95, 0, 0.28, 0.32, 2.0); for (const s of [-1, 1]) B.tube(paint, [-2.25, y0 + 1.2, s * 0.7], [-L / 2 + 0.05, y0 + 0.95, s * 0.7], 0.1);
    B.prof(M.iron, [[-L / 2 - 0.05, y0 + 1.0], [-L / 2 + 0.15, y0 + 1.0], [-L / 2 + 0.05, y0 + 0.2], [-L / 2 + 0.25, y0 + 0.02], [-L / 2 - 0.05, y0 + 0.12]], 0.16, 0, 0.01);
    for (const s of [-1, 1]) { lamps.push(lamp(B, 1.72, y0 + 2.02, s * 0.6, 0.2)); lamp(B, -2.42, y0 + 1.85, s * 0.85, 0.16, true, M.tail); }
    beam(lamps[2], 8, 1.6, 1, 0.1); beam(lamps[3], 8, 1.6, 1, 0.1);
    rail(B, [[-1.95, y0 + 1.97, -1.05], [-1.95, y0 + 1.97, 1.05]], 0.7);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) B.box(M.iron, -2.0 + k * 0.05, y0 + 0.55 + k * 0.42, s * (tz + tw / 2 + 0.12), 0.3, 0.04, 0.22);   // steps
    decal(1.0, y0 + 1.72, 0.875, 1.1);
    beacon = new THREE.Mesh(BALL, M.amber); beacon.scale.set(0.2, 0.24, 0.2); beacon.position.set(-1.3, y0 + 3.55, 0.4); g.add(beacon); B.cyl(M.dark, -1.3, y0 + 3.45, 0.4, 0.12, 0.1);
  } else if (kind === 'excavator' || kind === 'robot') {
    const sm = kind === 'robot', A = def.arm, th = sm ? 0.42 : 0.95, tw = sm ? 0.3 : 0.7, tz = W / 2 - tw / 2 - (sm ? 0.05 : 0.02);
    tracks = crawlerTracks(g, B, { x: 0, len: L * (sm ? 0.9 : 0.98), th, tw, z: tz, y0, frame: sm ? M.dark : M.dark });
    B.rbox(M.dark, 0, y0 + th * 0.8, 0, L * 0.5, th * 0.5, tz * 2 - tw * 0.3, 0.05);                            // the car body between the tracks
    if (sm) {
      // the robot: a low tracked turret, four outrigger legs down on pads, a short three-part arm, no cab (it is driven by remote)
      B.cyl(M.iron, 0, y0 + th + 0.04, 0, 0.5, 0.1);
      B.rbox(paint, -0.15, y0 + th + 0.3, 0, L * 0.6, 0.46, W * 0.62, 0.08);
      B.rbox(M.dark, -0.62, y0 + th + 0.32, 0, 0.42, 0.44, W * 0.5, 0.05); B.box(M.grille, -0.84, y0 + th + 0.32, 0, 0.02, 0.32, W * 0.4);
      B.box(M.hazard, -0.15, y0 + th + 0.57, 0, L * 0.5, 0.03, 0.18);
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {                                         // the outriggers
        const foot = [sx * L * 0.46, y0 + 0.05, sz * (W / 2 + 0.12)], hip = [sx * L * 0.25, y0 + th + 0.18, sz * W * 0.3];
        B.tube(paint, hip, [foot[0], foot[1] + 0.32, foot[2]], 0.06); B.tube(M.chrome, [foot[0], foot[1] + 0.34, foot[2]], foot, 0.035); B.cyl(M.dark, foot[0], foot[1] + 0.02, foot[2], 0.14, 0.05);
      }
      lamps.push(lamp(B, L * 0.18, y0 + th + 0.62, 0.32, 0.13)); lamps.push(lamp(B, L * 0.18, y0 + th + 0.62, -0.32, 0.13));
      beam(lamps[0], 5, 1, 1, 0.18); beam(lamps[1], 5, 1, 1, 0.18);
      B.tube(M.dark, [-0.5, y0 + th + 0.55, -0.4], [-0.5, y0 + th + 1.25, -0.4], 0.012);                     // the radio mast
      exhaust = [-0.75, y0 + th + 0.55, 0.38]; B.cyl(M.dark, ...exhaust, 0.04, 0.12);
      beacon = new THREE.Mesh(BALL, M.amber); beacon.scale.set(0.13, 0.16, 0.13); beacon.position.set(-0.45, y0 + th + 0.62, 0.32); g.add(beacon);
      decal(-0.15, y0 + th + 0.3, W * 0.31, 0.95);
    } else {
      // the house: slew ring, an upper frame, the engine deck with louvres, a curved counterweight with stripes, the cab on the left
      B.cyl(M.iron, 0, y0 + th + 0.12, 0, 1.15, 0.24, 'y', CYL);
      B.rbox(paint, -0.55, y0 + th + 0.72, 0, 3.4, 0.98, W * 0.86, 0.08);
      B.prof(paint, [[-2.25, y0 + th + 0.26], [-1.6, y0 + th + 0.24], [-1.6, y0 + th + 1.3], [-2.2, y0 + th + 1.3], [-2.55, y0 + th + 1.0], [-2.6, y0 + th + 0.55]], W * 0.9, 0, 0.06);
      B.box(M.hazard, -2.58, y0 + th + 0.78, 0, 0.06, 0.28, W * 0.8, 0, 0, 0.2);
      B.box(M.grille, -1.0, y0 + th + 1.22, -0.55, 1.4, 0.02, 1.2);
      B.box(paint, 0.9, y0 + th + 0.32, -0.2, 1.0, 0.25, 1.6);                                                   // the boom foot's housing
      const roof = cabin(B, paint, 0.75, y0 + th + 1.15, 0.92, 1.6, 1.55, 1.0);
      lamps.push(lamp(B, roof[0], roof[1], 0.92 + 0.3, 0.18)); lamps.push(lamp(B, roof[0], roof[1], 0.92 - 0.3, 0.18));
      lamps.push(lamp(B, 1.85, y0 + th + 0.55, 1.1, 0.18));
      for (const p of lamps) beam(p, 11, 2, 1, 0.2);
      exhaust = stack(B, -1.75, y0 + th + 1.25, -0.9, 0.7, 0.07);
      rail(B, [[-2.1, y0 + th + 1.25, -1.45], [-0.2, y0 + th + 1.25, -1.45]], 0.6);
      for (const s of [-1, 1]) lamp(B, -2.6, y0 + th + 1.05, s * 1.25, 0.14, true, M.tail);
      decal(-0.6, y0 + th + 0.85, W * 0.43, 1.6);
      beacon = new THREE.Mesh(BALL, M.amber); beacon.scale.set(0.2, 0.24, 0.2); beacon.position.set(0.4, y0 + th + 2.92, 0.92); g.add(beacon);
    }
    // the boom and the stick: tapered box beams with plates, pins and hoses; laid out each frame between the foot and the head
    const t = sm ? 0.24 : 0.62, l1 = A.max * 0.56, l2 = A.max * 0.5;
    const beam2 = (len, w, heel) => {
      const p = new THREE.Group(); g.add(p); const b = batch(p);
      b.prof(paint, [[-heel, -w * 0.4], [len * 0.45, -w * 0.5], [len, -w * 0.3], [len, w * 0.3], [len * 0.45, w * 0.5], [-heel, w * 0.4]], w * 0.72, 0, Math.min(0.05, w * 0.1));
      b.box(M.iron, len * 0.45, 0, 0, len * 0.5, w * 0.16, w * 0.74);                                       // side plates
      for (const s of [-1, 1]) b.tube(M.rubber, [0, w * 0.52, s * w * 0.18], [len, w * 0.36, s * w * 0.18], Math.max(0.018, w * 0.045));  // hoses
      b.cyl(M.steel, 0, 0, 0, w * 0.42, w * 0.9, 'z'); b.cyl(M.steel, len, 0, 0, w * 0.32, w * 0.84, 'z');   // pins
      b.done(); return p;
    };
    const boom = beam2(l1, t, t * 0.6), stick = beam2(l2, t * 0.78, sm ? 0.35 : 1.4);
    const head = new THREE.Group(); g.add(head);
    const hs = A.head, breaker = new THREE.Group(), shears = new THREE.Group(); head.add(breaker, shears);
    { const b = batch(breaker); b.rbox(M.dark, 0, -hs * 0.1, 0, hs * 0.78, hs * 1.5, hs * 0.72, hs * 0.08); b.box(M.hazard, 0, hs * 0.45, 0, hs * 0.82, hs * 0.26, hs * 0.76); b.box(paint, 0, hs * 0.8, 0, hs * 0.5, hs * 0.3, hs * 0.9); b.cyl(M.steel, 0, -hs * 0.9, 0, hs * 0.22, hs * 0.2); b.done(); }
    const chisel = new THREE.Group(); breaker.add(chisel); { const b = batch(chisel); b.cyl(M.steel, 0, -hs * 1.35, 0, hs * 0.14, hs * 0.9); b.geo(new THREE.ConeGeometry(0.5, 1, 10), M.steel, 0, -hs * 1.92, 0, hs * 0.28, hs * 0.3, hs * 0.28, Math.PI, 0, 0); b.done(); }
    { const b = batch(shears); b.rbox(M.dark, 0, hs * 0.15, 0, hs * 0.9, hs * 1.0, hs * 0.7, hs * 0.08); b.cyl(M.steel, 0, -hs * 0.3, 0, hs * 0.2, hs * 0.85, 'z'); b.box(paint, 0, hs * 0.7, 0, hs * 0.5, hs * 0.2, hs * 0.9); b.done(); }
    const jaws = [-1, 1].map(s => {
      const j = new THREE.Group(); j.position.set(s * hs * 0.12, -hs * 0.3, 0); shears.add(j); const b = batch(j);
      const pts = [[0, 0], [s * hs * 0.28, -hs * 0.25], [s * hs * 0.32, -hs * 0.9], [s * hs * 0.08, -hs * 1.4], [s * hs * 0.02, -hs * 1.2], [s * hs * 0.1, -hs * 0.9], [s * hs * 0.0, -hs * 0.6]];
      b.prof(M.iron, s > 0 ? pts : pts.slice().reverse(), hs * 0.4, 0, 0.01);
      for (let k = 0; k < 3; k++) b.box(M.steel, s * hs * 0.06, -hs * (0.75 + k * 0.18), 0, hs * 0.1, hs * 0.08, hs * 0.42);
      b.done(); return j;
    });
    rams = ramSet(g, sm ? 2 : 3, paint, sm ? 0.045 : 0.13);
    arm = { A, boom, stick, head, breaker, shears, jaws, chisel, l1, l2, t, foot: new THREE.Vector3(A.base[0], y0 + A.base[1], 0), mount: new THREE.Vector3(sm ? 0.75 : 1.3, sm ? y0 + th + 0.2 : y0 + th + 0.45, 0), hit: 0, sm };
  } else if (kind === 'crawler') {
    const th = 1.0, tw = 0.8, tz = W / 2 - tw / 2;
    tracks = crawlerTracks(g, B, { x: 0, len: L * 0.96, th, tw, z: tz, y0, frame: M.dark });
    B.rbox(M.dark, 0, y0 + th * 0.85, 0, L * 0.5, 0.4, tz * 2 - tw * 0.3, 0.05); B.cyl(M.iron, 0, y0 + th + 0.15, 0, 1.35, 0.3);
    // the house: a long rounded deck, the engine with louvres, a counterweight of stacked slabs, the cab on the left front
    B.rbox(paint, -0.6, y0 + th + 0.85, 0, 4.2, 1.2, W * 0.86, 0.1);
    B.box(trim, -0.6, y0 + th + 0.62, 0, 4.24, 0.18, W * 0.87);
    for (const s of [-1, 1]) B.box(M.grille, -1.8, y0 + th + 1.0, s * (W * 0.43 + 0.005), 0.9, 0.55, 0.02);
    for (let k = 0; k < 4; k++) B.rbox(k % 2 ? M.dark : M.iron, -2.95, y0 + th + 0.45 + k * 0.36, 0, 0.7, 0.32, W * 0.82, 0.05);
    B.box(M.hazard, -3.31, y0 + th + 1.0, 0, 0.02, 1.2, W * 0.78);
    const roof = cabin(B, paint, 1.15, y0 + th + 0.3, 1.1, 1.5, 1.6, 0.95);
    for (const s of [-1, 1]) lamps.push(lamp(B, roof[0], roof[1], 1.1 + s * 0.28, 0.18)); lamps.push(lamp(B, 1.9, y0 + th + 0.5, -0.9, 0.2));
    for (const p of lamps) beam(p, 10, 1.8, 1, 0.2);
    exhaust = stack(B, -1.9, y0 + th + 1.45, -1.0, 0.8, 0.08);
    rail(B, [[-2.5, y0 + th + 1.45, -1.5], [-0.6, y0 + th + 1.45, -1.5]], 0.6);
    // the lattice boom: four chords, lacing on every face, from the foot pins to the head sheaves
    const C = def.crane, foot = new THREE.Vector3(1.6, y0 + th + 0.7, 0), tip = new THREE.Vector3(C.reach, y0 + C.height + 0.4, 0), d = tip.clone().sub(foot), bl = d.length(), ang = Math.atan2(d.y, d.x);
    const toW = (u, v, w) => [foot.x + Math.cos(ang) * u - Math.sin(ang) * v, foot.y + Math.sin(ang) * u + Math.cos(ang) * v, w];
    const half = u => { const f = u / bl; return 0.5 * (f < 0.15 ? 0.45 + f / 0.15 * 0.55 : f > 0.85 ? 1 - (f - 0.85) / 0.15 * 0.45 : 1); };
    const bays = Math.round(bl / 1.25);
    for (let k = 0; k < bays; k++) {
      const u0 = bl * k / bays, u1 = bl * (k + 1) / bays, h0 = half(u0), h1 = half(u1);
      for (const [sv, sw] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.tube(trim, toW(u0, sv * h0, sw * h0), toW(u1, sv * h1, sw * h1), 0.07);
      for (const sv of [-1, 1]) { B.tube(M.chrome, toW(u0, sv * h0, -h0), toW(u1, sv * h1, h1), 0.028); }
      for (const sw of [-1, 1]) { B.tube(M.chrome, toW(u0, -h0, sw * h0), toW(u1, h1, sw * h1), 0.028); }
      for (const sv of [-1, 1]) B.tube(M.chrome, toW(u0, sv * h0, -h0), toW(u0, sv * h0, h0), 0.025);
    }
    B.box(M.hazard, ...toW(bl * 0.5, half(bl * 0.5) + 0.02, 0), bl * 0.12, 0.03, 0.9, 0, 0, ang);
    for (const s of [-1, 1]) B.cyl(M.steel, foot.x, foot.y, s * 0.3, 0.2, 0.3, 'z');
    B.rbox(trim, tip.x, tip.y, 0, 0.9, 0.7, 0.7, 0.08, 0, 0, ang); for (const s of [-0.18, 0.18]) B.cyl(M.iron, tip.x + 0.3, tip.y + 0.1, s, 0.42, 0.12, 'z');
    // the gantry, the pendant lines to the tip, the backstay
    const apex = [-0.9, y0 + th + 4.6, 0];
    for (const s of [-1, 1]) { B.tube(trim, [-0.2, y0 + th + 1.45, s * 0.9], apex, 0.09); B.tube(trim, [-2.4, y0 + th + 1.45, s * 0.9], apex, 0.08); B.tube(M.dark, apex, [tip.x - 0.3, tip.y + 0.3, s * 0.25], 0.03); }
    B.cyl(M.iron, apex[0], apex[1], 0, 0.22, 0.6, 'z');
    beacon = new THREE.Mesh(BALL, M.amber); beacon.scale.set(0.2, 0.24, 0.2); beacon.position.set(tip.x + 0.1, tip.y + 0.5, 0); g.add(beacon);
    decal(-0.3, y0 + th + 1.0, W * 0.43, 1.3);
    for (const s of [-1, 1]) lamp(B, -3.32, y0 + th + 1.35, s * 1.3, 0.14, true, M.tail);
  } else {                                                         // the dump truck: a rigid hauler, cab on the left of the deck
    const wr = 0.78, ww = 0.58, front = L * 0.3, rear = -L * 0.26, wz = W / 2 - ww / 2;
    B.rbox(M.dark, -0.2, y0 + 1.0, 0, L * 0.92, 0.34, W * 0.5, 0.05);                                        // chassis rails
    B.rbox(paint, front + 0.6, y0 + 1.45, 0, 1.9, 1.0, W * 0.58, 0.12);                                      // the engine
    B.box(M.grille, L / 2 - 0.12, y0 + 1.45, 0, 0.04, 0.8, W * 0.5);
    B.rbox(M.iron, L / 2 - 0.05, y0 + 0.82, 0, 0.3, 0.36, W * 0.96, 0.06);                                    // bumper
    B.box(paint, front + 0.65, y0 + 2.0, 0, 2.0, 0.08, W * 0.98);                                            // the deck
    rail(B, [[L / 2 - 0.25, y0 + 2.04, -W * 0.47], [L / 2 - 0.25, y0 + 2.04, W * 0.47]], 0.75);
    for (let k = 0; k < 4; k++) B.box(M.iron, L / 2 - 0.3, y0 + 0.55 + k * 0.38, -W * 0.38, 0.06, 0.04, 0.4);  // ladder
    const roof = cabin(B, paint, front + 0.45, y0 + 2.04, W * 0.24, 1.5, 1.35, 1.25);
    for (const s of [-1, 1]) { lamps.push(lamp(B, L / 2 - 0.14, y0 + 1.25, s * W * 0.36, 0.22)); lamp(B, -L / 2 + 0.05, y0 + 1.25, s * W * 0.4, 0.18, true, M.tail); }
    lamps.push(lamp(B, roof[0], roof[1], W * 0.24, 0.16)); for (const p of lamps.slice(0, 2)) beam(p, 12, 2, 1, 0.08);
    exhaust = stack(B, front - 0.1, y0 + 2.04, -W * 0.38, 0.9, 0.08);
    for (const s of [-1, 1]) B.box(M.dark, front + 1.15, y0 + 2.75, s * W * 0.5, 0.05, 0.35, 0.22);           // mirrors
    // the bed: a sloped floor, ribbed sides, a canopy over the cab, a heap of rubble that grows as it is loaded
    bed = new THREE.Group(); bed.position.set(-L / 2 + 0.25, y0 + 1.25, 0); g.add(bed);
    const bl = L * 0.66, bh = 1.35, b = batch(bed);
    b.prof(paint, [[0, 0], [bl, 0.25], [bl, 0.4], [0, 0.15]], W * 0.98, 0, 0.02);
    for (const s of [-1, 1]) { b.prof(paint, [[0, 0.1], [bl, 0.3], [bl + 0.1, bh + 0.25], [0.15, bh]], 0.1, s * W * 0.47, 0.01); for (let k = 0; k < 6; k++) b.box(paint, 0.3 + k * bl / 6, bh * 0.55, s * (W * 0.49 + 0.04), 0.1, bh * 0.85, 0.08); b.box(M.hazard, bl * 0.5, bh - 0.05, s * (W * 0.49 + 0.01), bl * 0.9, 0.14, 0.02); }
    b.box(paint, bl, bh * 0.65 + 0.25, 0, 0.12, bh * 0.85, W * 0.98); b.prof(paint, [[bl - 0.1, bh + 0.2], [bl + 1.75, bh + 0.55], [bl + 1.75, bh + 0.65], [bl - 0.1, bh + 0.35]], W * 0.98, 0, 0.02);
    b.box(M.iron, 0.05, 0.4, 0, 0.12, 0.5, W * 0.96);
    b.done();
    const heap = new THREE.InstancedMesh(ROCK, M.rubble, 42); heap.castShadow = true; heap.count = 0; bed.add(heap);
    { const R = rnd(9), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); for (let i = 0; i < 42; i++) { const lay = Math.floor(i / 14), sz = 0.45 + R() * 0.4, x = 0.4 + R() * (bl - 0.8), z = (R() - 0.5) * (W * 0.75 - lay * 0.5); e.set(R() * 3, R() * 3, R() * 3); mt.compose(new THREE.Vector3(x, 0.35 + x / bl * 0.25 + lay * 0.32 + sz * 0.3, z), q.setFromEuler(e), new THREE.Vector3(sz, sz * 0.8, sz)); heap.setMatrixAt(i, mt); heap.setColorAt(i, new THREE.Color().setHSL(0.07, 0.12 + R() * 0.2, 0.4 + R() * 0.25)); } }
    bed.heap = heap;
    // the wheels: tyres with tread, rims, hubs with nuts (one instanced mesh per material; duals at the back)
    const tyre = new THREE.CylinderGeometry(wr, wr, ww, 28, 1, true).rotateX(Math.PI / 2), wall = new THREE.RingGeometry(wr * 0.58, wr, 28), rim = new THREE.CylinderGeometry(wr * 0.6, wr * 0.6, ww * 0.9, 16).rotateX(Math.PI / 2), hub = new THREE.CylinderGeometry(wr * 0.24, wr * 0.3, ww * 1.06, 10).rotateX(Math.PI / 2);
    const wallBoth = mergeGeometries([wall.clone().translate(0, 0, ww / 2).toNonIndexed(), wall.clone().rotateY(Math.PI).translate(0, 0, -ww / 2).toNonIndexed()], false);
    const spots = [[front, -wz], [front, wz], [rear, -wz], [rear, wz], [rear, -wz + ww + 0.04], [rear, wz - ww - 0.04]];
    const parts = [[tyre, M.tread], [white(wallBoth), M.rubber], [white(rim), paint], [white(hub), M.steel]].map(([geo, mat]) => { const m = new THREE.InstancedMesh(geo, mat, spots.length); m.castShadow = true; m.frustumCulled = false; g.add(m); extra.push(geo); return m; });
    wall.dispose();
    for (const s of [-1, 1]) { B.rbox(paint, front, y0 + wr * 2 + 0.06, s * wz, wr * 2.2, 0.1, ww + 0.3, 0.04); B.rbox(paint, rear, y0 + wr * 2 + 0.06, s * (wz - 0.3), wr * 2.4, 0.1, ww * 2 + 0.3, 0.04); }   // mudguards
    wheels = { spots, parts, spin: 0, r: wr, mt: new THREE.Matrix4(), q: new THREE.Quaternion(), ZA: new THREE.Vector3(0, 0, 1), one: new THREE.Vector3(1, 1, 1) };
    decal(front + 0.6, y0 + 1.6, W * 0.29, 1.4);
    beacon = new THREE.Mesh(BALL, M.amber); beacon.scale.set(0.2, 0.24, 0.2); beacon.position.set(roof[0] - 0.9, roof[1] + 0.05, W * 0.24); g.add(beacon);
  }
  B.done();
  const placeWheels = () => { if (!wheels) return; const w = wheels; w.q.setFromAxisAngle(w.ZA, w.spin); for (let i = 0; i < w.spots.length; i++) { w.mt.compose(_p.set(w.spots[i][0], y0 + w.r, w.spots[i][1]), w.q, w.one); for (const m of w.parts) m.setMatrixAt(i, w.mt); } for (const m of w.parts) m.instanceMatrix.needsUpdate = true; };
  placeWheels();

  const V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Vector3(), F = new THREE.Vector3(), last = { puff: 0, dust: 0, pos: null, yaw: 0, load: -1, hard: 0 };
  const world = (x, y, z) => { V.set(x, y, z).applyQuaternion(g.quaternion).add(g.position); return [V.x, V.y, V.z]; };
  const onBoom = (u, v, out) => out.set(arm.foot.x + Math.cos(arm.a1) * u - Math.sin(arm.a1) * v, arm.foot.y + Math.sin(arm.a1) * u + Math.cos(arm.a1) * v, 0);
  const onStick = (u, v, out) => out.set(arm.elbow.x + Math.cos(arm.a2) * u - Math.sin(arm.a2) * v, arm.elbow.y + Math.sin(arm.a2) * u + Math.cos(arm.a2) * v, 0);
  return {
    group: g, kind,
    update(s, dt, time, fx) {
      const on = !!s?.busy, low = !!opts.low?.();
      // how fast it really moves (from where it is drawn): forward speed and turn rate, for the tracks and the tyres
      F.set(1, 0, 0).applyQuaternion(g.quaternion); const yaw = Math.atan2(F.z, F.x);
      let fwd = 0, turn = 0;
      if (last.pos && dt > 0) { const dx = g.position.x - last.pos.x, dz = g.position.z - last.pos.z; fwd = (dx * F.x + dz * F.z) / dt; let dy = yaw - last.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); turn = dy / dt; if (Math.abs(fwd) > 30) fwd = 0; }
      (last.pos ||= new THREE.Vector3()).copy(g.position); last.yaw = yaw;
      if (tracks) { const z = W / 2; tracks.run(fwd + z * turn, fwd - z * turn, dt); }
      if (wheels && Math.abs(fwd) > 0.01) { wheels.spin -= fwd / wheels.r * dt; placeWheels(); }
      if (beacon) { const k = on ? Math.sin(time * 9) > 0 : Math.sin(time * 2.2) > 0.6; beacon.visible = k; }
      beams.visible = !low && on;
      // exhaust: a grey breath while it idles, black and thick when it pulls or works hard
      const hard = Math.abs(s?.throttle || 0) > 0.2 || !!s?.work || Math.abs(fwd) > 1.2;
      if (hard && !last.hard) for (let k = 0; k < 4; k++) fx.puff({ at: world(...exhaust), vel: [(Math.random() - 0.5) * 0.8, 3 + Math.random() * 1.5, (Math.random() - 0.5) * 0.8], size: 0.32, grow: 2, life: 1.6, color: [0.08, 0.08, 0.09], alpha: 0.75, rise: 1.2 });
      last.hard = hard;
      const every = hard ? 0.07 : 0.22;
      if ((on || hard) && time - last.puff > every) { last.puff = time; fx.puff({ at: world(...exhaust), vel: [(Math.random() - 0.5) * 0.6, (hard ? 2.6 : 1.6) + Math.random(), (Math.random() - 0.5) * 0.6], size: hard ? 0.36 : 0.24, grow: hard ? 1.6 : 1.2, life: hard ? 1.5 : 1.1, color: hard ? [0.12, 0.12, 0.13] : [0.42, 0.42, 0.44], alpha: hard ? 0.55 : 0.28, rise: 0.9 }); }
      // dust off the tracks / tyres while it moves, thrown out behind
      const sp = Math.abs(fwd);
      if (sp > 0.6 && time - last.dust > (wheels ? 0.07 : 0.11)) { last.dust = time; const back = -Math.sign(fwd) * L * 0.44; for (const z of [-W * 0.38, W * 0.38]) fx.puff({ at: world(back, y0 + 0.25, z), vel: [-F.x * fwd * 0.3 + (Math.random() - 0.5), 0.5 + sp * 0.08, -F.z * fwd * 0.3 + (Math.random() - 0.5)], size: 0.6 + sp * 0.05, grow: 1.8, life: 1.8, color: [0.62, 0.56, 0.48], alpha: Math.min(0.42, 0.18 + sp * 0.03), rise: 0.15 }); }
      if (bed && s && s.load !== last.load) { last.load = s.load; bed.heap.count = Math.min(42, Math.ceil(Math.min(1, s.load / def.bed) * 42)); if (bed.heap.instanceColor) bed.heap.instanceColor.needsUpdate = true; }
      if (arm && s?.head) {
        // the head in the body's own frame; the elbow above the line from foot to head
        Q.copy(g.quaternion).invert(); V.set(s.head[0], s.head[1], s.head[2]).sub(g.position).applyQuaternion(Q);
        const f = arm.foot, dx = V.x - f.x, dy = V.y + arm.A.head * 0.9 - f.y, d = Math.min(arm.l1 + arm.l2 - 0.01, Math.max(Math.abs(arm.l1 - arm.l2) + 0.01, Math.hypot(dx, dy)));
        const base = Math.atan2(dy, dx), a1 = base + Math.acos((arm.l1 * arm.l1 + d * d - arm.l2 * arm.l2) / (2 * arm.l1 * d));
        arm.a1 = a1; arm.boom.position.copy(f); arm.boom.rotation.z = a1;
        E.set(f.x + Math.cos(a1) * arm.l1, f.y + Math.sin(a1) * arm.l1, 0); arm.elbow = E;
        arm.a2 = Math.atan2(f.y + dy - E.y, f.x + dx - E.x);
        arm.stick.position.copy(E); arm.stick.rotation.z = arm.a2;
        arm.head.position.set(V.x, V.y, V.z);
        arm.breaker.visible = s.headKind !== 'shears'; arm.shears.visible = s.headKind === 'shears';
        arm.hit = Math.max(0, arm.hit - dt * 7);
        arm.chisel.position.y = -arm.A.head * 0.45 * arm.hit;
        if (s.work && s.headKind !== 'shears') arm.breaker.position.set((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03, 0); else arm.breaker.position.set(0, 0, 0);
        const open = s.work ? 0.08 + 0.32 * Math.abs(Math.sin(time * 8)) : 0.34; arm.jaws[0].rotation.z = -open; arm.jaws[1].rotation.z = open;
        // rams: boom lift (from the house to under the boom), the stick ram on top of the boom, the tool ram on the stick
        const t = arm.t, a = new THREE.Vector3(), b = new THREE.Vector3();
        if (arm.sm) {
          rams.set(0, arm.mount, onBoom(arm.l1 * 0.4, -t * 0.5, b)); rams.set(1, onBoom(arm.l1 * 0.55, t * 0.5, a), onStick(-0.3, t * 0.4, b));
        } else {
          rams.set(0, arm.mount, onBoom(arm.l1 * 0.36, -t * 0.5, b)); rams.set(1, onBoom(arm.l1 * 0.6, t * 0.55, a), onStick(-1.3, t * 0.4, b)); rams.set(2, onStick(arm.l2 * 0.25, t * 0.45, a), onStick(arm.l2 * 0.92, t * 0.4, b));
        }
        rams.flush();
      }
    },
    /** A blow landed: the chisel kicks. */
    strike() { if (arm) arm.hit = 1; },
    dispose() { g.traverse(o => { if ((o.isMesh || o.isInstancedMesh) && ![BOX, CYL, CYL8, BALL, ROCK, RAM].includes(o.geometry)) o.geometry.dispose(); }); for (const x of extra) x.dispose?.(); },
  };
}
