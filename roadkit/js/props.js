// Road Kit — three.js models for the street furniture list (furniture.js): poles, cobra-head lights, high masts, signs
// on posts, street-name blades, signal mast arms and heads, walk heads, hydrants, mailboxes, delineators, guard rail,
// fences, bus shelters and street trees. Everything textured in code. Static pieces are merged into one mesh per
// material; signal lenses, walk heads and lamp glows are instanced so the simulation can light them.
//
//   const P = buildProps(THREE, items, { atlas, quality })
//   P.group · P.setSignals(fn(item, head) → 'red'|'yellow'|'green'|'off', fnPed(item) → 'walk'|'hand'|'off')
//   P.setNight(f 0..1)       lamps and glows on, walk / signal lenses brighter
//   P.stats → { draws, tris }
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { texture, roadMaterial } from './meshes.js';
import { paintLeaves, paintBark, paintSteelPlate } from './paint.js';
import { SIGN_SIZE } from './signs.js';

const UP = 0;
export function buildProps(THREE, items, { atlas, quality = 'high', leafColor = null } = {}) {
  const parts = new Map();          // material key → [geometry]
  const add = (key, geo, color = null) => {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    const col = color ? new THREE.Color(color) : new THREE.Color(1, 1, 1);
    for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push(g);
  };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();
  const place = (geo, x, y, z, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1) => {
    E.set(pitch, yaw, roll, 'YXZ'); Q.setFromEuler(E); S.set(sx, sy, sz); V.set(x, y, z);
    M4.compose(V, Q, S); geo.applyMatrix4(M4); return geo;
  };
  // three.js yaw for something built facing +z to face heading h (direction (cos h, sin h)): rotation.y = π/2 − h
  const yawOf = h => Math.PI / 2 - h;
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r0, r1, h, seg = 8) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, false);
  const signFace = (key, x, y, z, h, scale = 1) => {
    const f = atlas.face(key), [w, hh] = [f.w * scale, f.h * scale];
    const front = new THREE.PlaneGeometry(w, hh);
    const uv = front.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? f.u1 : f.u0, uv.getY(i) ? f.v1 : f.v0);
    const back = front.clone();
    back.rotateY(Math.PI); back.translate(0, 0, -0.012);
    add(f.big ? 'signBig' : 'sign', place(front, x, y, z, yawOf(h)));
    add('signBack', place(back, x, y, z, yawOf(h)));
    if (f.big) {
      // a real guide panel: an aluminium tray behind the face, horizontal stiffeners on the back, and a light bar below
      add('pole', place(box(w + 0.04, hh + 0.04, 0.08), x - Math.cos(h) * 0.05, y, z - Math.sin(h) * 0.05, yawOf(h)), '#b8bcbe');
      for (const dy of [-0.32, 0.32]) add('pole', place(box(w * 0.98, 0.12, 0.1), x - Math.cos(h) * 0.14, y + dy * hh, z - Math.sin(h) * 0.14, yawOf(h)), '#9ea3a5');
      for (const dx of [-0.3, 0, 0.3]) { const lx = Math.cos(h + Math.PI / 2) * dx * w, lz = Math.sin(h + Math.PI / 2) * dx * w; add('mast', place(box(0.08, 0.08, 0.5), x + lx + Math.cos(h) * 0.25, y - hh / 2 - 0.1, z + lz + Math.sin(h) * 0.25, yawOf(h)), '#7d8285'); add('lampless', place(box(0.5, 0.1, 0.22), x + lx + Math.cos(h) * 0.5, y - hh / 2 - 0.16, z + lz + Math.sin(h) * 0.5, yawOf(h)), '#cfd2d2'); }
    }
    return { w, h: hh };
  };
  const lenses = [], peds = [], lamps = [];
  const lensUnits = [];   // { item, head, color, pos, quat }
  const xFlash = [], xGates = [];   // level crossings: flashing lights and gate arms (lit / lowered by the trains)
  // -------------------------------------------------------------------------------------------- items
  for (const it of items) {
    switch (it.type) {
      case 'streetlight': {
        const H = 9.0, arm = it.arm || 2.6;
        add('pole', place(cyl(0.09, 0.15, H, 10), it.x, it.y + H / 2, it.z));
        add('pole', place(cyl(0.26, 0.3, 0.5, 10), it.x, it.y + 0.25, it.z), '#8d9192');
        // the arm rises a little toward the road, the cobra head at its end
        const dx = Math.cos(it.h), dz = Math.sin(it.h);
        const ax = it.x + dx * arm / 2, az = it.z + dz * arm / 2;
        add('pole', place(cyl(0.05, 0.06, arm + 0.2, 8), ax, it.y + H - 0.1, az, yawOf(it.h), Math.PI / 2 - 0.06));
        const hx = it.x + dx * (arm + 0.25), hz = it.z + dz * (arm + 0.25);
        const head = new THREE.SphereGeometry(0.35, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
        add('pole', place(head, hx, it.y + H, hz, yawOf(it.h), 0, 0, 0.75, 0.5, 1.5), '#c7cbcd');
        lamps.push({ x: hx, y: it.y + H - 0.08, z: hz, h: it.h, kind: 'cobra', groundY: it.y - 0.1 });
        break;
      }
      case 'highmast': {
        const H = 24;
        add('pole', place(cyl(0.18, 0.38, H, 10), it.x, it.y + H / 2, it.z));
        add('pole', place(new THREE.TorusGeometry(1.3, 0.08, 6, 16), it.x, it.y + H - 0.4, it.z, 0, Math.PI / 2));
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + it.h; const x = it.x + Math.cos(a) * 1.3, z = it.z + Math.sin(a) * 1.3; add('pole', place(box(0.5, 0.25, 0.6), x, it.y + H - 0.6, z, yawOf(a)), '#b8bcbe'); lamps.push({ x, y: it.y + H - 0.75, z, h: a, kind: 'mast', groundY: it.y }); }
        break;
      }
      case 'hydrant': {
        const c = '#c4291c';
        add('painted', place(cyl(0.14, 0.15, 0.55, 12), it.x, it.y + 0.28, it.z), c);
        add('painted', place(cyl(0.19, 0.19, 0.07, 12), it.x, it.y + 0.06, it.z), c);
        add('painted', place(new THREE.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), it.x, it.y + 0.55, it.z), '#e7c23a');
        add('painted', place(cyl(0.04, 0.04, 0.08, 8), it.x, it.y + 0.72, it.z), '#e7c23a');
        for (const s of [-1, 1, 0]) { const a = it.h + s * Math.PI / 2; add('painted', place(cyl(0.055, 0.06, 0.16, 8), it.x + Math.cos(a) * 0.17, it.y + 0.4, it.z + Math.sin(a) * 0.17, yawOf(a), Math.PI / 2), c); }
        break;
      }
      case 'mailbox': {
        add('wood', place(box(0.1, 1.05, 0.1), it.x, it.y + 0.52, it.z, yawOf(it.h)));
        const dx = Math.cos(it.h), dz = Math.sin(it.h);
        const g = new THREE.CylinderGeometry(0.12, 0.12, 0.48, 10, 1, false, 0, Math.PI);
        add('painted', place(g, it.x + dx * 0.05, it.y + 1.12, it.z + dz * 0.05, yawOf(it.h) + Math.PI / 2, 0, Math.PI / 2), '#2f3a36');
        add('painted', place(box(0.24, 0.13, 0.48), it.x + dx * 0.05, it.y + 1.06, it.z + dz * 0.05, yawOf(it.h)), '#2f3a36');
        add('painted', place(box(0.02, 0.16, 0.05), it.x - dz * 0.13, it.y + 1.2, it.z + dx * 0.13, yawOf(it.h)), '#c0302a');
        break;
      }
      case 'delineator': {
        add('painted', place(box(0.09, 1.2, 0.03), it.x, it.y + 0.6, it.z, yawOf(it.h)), '#e9e9e2');
        add('lampless', place(box(0.075, 0.18, 0.012), it.x + Math.cos(it.h) * 0.02, it.y + 1.0, it.z + Math.sin(it.h) * 0.02, yawOf(it.h)), '#e4a22a');
        break;
      }
      case 'plate': signFace(it.key, it.x, it.y, it.z, it.h, it.scale || 1); break;
      case 'sign': {
        const key = it.face === 'oneway' ? 'oneway:' + onewayArrow(it) : it.value != null ? it.face + ':' + it.value : it.face;
        const size = SIGN_SIZE[key.split(':')[0]] || [0.76, 0.76];
        const bottom = it.mount ?? 2.15, top = bottom + size[1] + (it.plaque ? 0.2 : 0);
        add('pole', place(box(0.05, top + 0.05, 0.05), it.x, it.y + (top + 0.05) / 2, it.z, yawOf(it.h)));
        const fx = Math.cos(it.h) * 0.04, fz = Math.sin(it.h) * 0.04;
        signFace(key, it.x + fx, it.y + bottom + size[1] / 2 + (it.plaque ? 0.2 : 0), it.z + fz, it.h);
        if (it.plaque) signFace(it.plaque, it.x + fx, it.y + bottom + 0.08, it.z + fz, it.h);
        if (it.plaque2) { const d = signFace('dir:' + it.plaque2, it.x + fx, it.y + top + 0.2, it.z + fz, it.h); add('pole', place(box(0.05, d.h + 0.2, 0.05), it.x, it.y + top + 0.2, it.z, yawOf(it.h))); }
        break;
      }
      case 'blades': {
        const top = 3.4;
        add('pole', place(cyl(0.035, 0.04, top, 8), it.x, it.y + top / 2, it.z));
        it.names.forEach((nm, k) => {
          const f = atlas.face('name:' + shortName(nm));
          const h = it.hs[k];
          // a blade runs along its street (both faces readable)
          const geo = new THREE.PlaneGeometry(f.w, f.h), uv = geo.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? f.u1 : f.u0, uv.getY(i) ? f.v1 : f.v0);
          const back = geo.clone(); back.rotateY(Math.PI);
          const y = it.y + top - 0.15 - k * 0.27;
          add('sign', place(geo, it.x, y, it.z, yawOf(h + Math.PI / 2)));
          add('sign', place(back, it.x, y, it.z, yawOf(h + Math.PI / 2)));
        });
        break;
      }
      case 'signal': {
        if (it.span) { spanWire(it); break; }
        const H = 7.2, armY = 6.4;
        add('mast', place(cyl(0.13, 0.2, H, 12), it.x, it.y + H / 2, it.z));
        add('mast', place(cyl(0.3, 0.34, 0.6, 12), it.x, it.y + 0.3, it.z), '#7c8081');
        const L = it.armLen, ax = it.arm.x, az = it.arm.z, ah = Math.atan2(az, ax);
        add('mast', place(cyl(0.07, 0.12, L, 10), it.x + ax * L / 2, it.y + armY, it.z + az * L / 2, yawOf(ah), Math.PI / 2));
        // a tie rod from the pole top to mid arm
        const tl = Math.hypot(L * 0.55, H - armY);
        add('mast', place(cyl(0.02, 0.02, tl, 6), it.x + ax * L * 0.275, it.y + (H + armY) / 2, it.z + az * L * 0.275, yawOf(ah), Math.atan2(L * 0.55, H - armY)));
        // a street-name sign on the arm, facing the approach
        if (it.name) {
          const f = atlas.face('bigname:' + shortName(it.name));
          const off = Math.min(L - f.w / 2 - 0.4, L * 0.38);
          const g = new THREE.PlaneGeometry(f.w * 0.7, f.h * 0.7), uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? f.u1 : f.u0, uv.getY(i) ? f.v1 : f.v0);
          const gb = g.clone().rotateY(Math.PI);   // cloned BEFORE place() moves g (a clone after it was flung across the map: R6 fix)
          add('sign', place(g, it.x + ax * off + Math.cos(it.h) * 0.12, it.y + armY + 0.45, it.z + az * off + Math.sin(it.h) * 0.12, yawOf(it.h)));
          add('signBack', place(gb, it.x + ax * off + Math.cos(it.h) * 0.11, it.y + armY + 0.45, it.z + az * off + Math.sin(it.h) * 0.11, yawOf(it.h)));
        }
        it.heads.forEach((hd, k) => {
          const hy = it.y + armY - 0.62;
          // housing (yellow), backplate (black with a yellow retroreflective edge), visors, three lenses
          add('painted', place(box(0.36, 1.08, 0.3), hd.x, hy, hd.z, yawOf(it.h)), '#d7aa1c');
          add('painted', place(box(0.58, 1.3, 0.02), hd.x - Math.cos(it.h) * 0.155, hy, hd.z - Math.sin(it.h) * 0.155, yawOf(it.h)), '#121212');
          add('lampless', place(box(0.7, 1.42, 0.012), hd.x - Math.cos(it.h) * 0.168, hy, hd.z - Math.sin(it.h) * 0.168, yawOf(it.h)), '#f0c419');   // 3-inch retroreflective border
          add('mast', place(cyl(0.03, 0.03, 0.5, 6), hd.x, it.y + armY - 0.0, hd.z));
          for (let j = 0; j < 3; j++) {
            const ly = hy + 0.34 - j * 0.34, fx = Math.cos(it.h) * 0.16, fz = Math.sin(it.h) * 0.16;
            const visor = new THREE.CylinderGeometry(0.17, 0.17, 0.26, 14, 1, true, -Math.PI / 2, Math.PI);
            add('painted', place(visor, hd.x + fx * 1.75, ly + 0.02, hd.z + fz * 1.75, yawOf(it.h), Math.PI / 2), '#1d1d1d');
            lensUnits.push({ item: it, head: k, color: ['red', 'yellow', 'green'][j], left: !!hd.left, x: hd.x + fx * 1.02, y: ly, z: hd.z + fz * 1.02, h: it.h });
          }
        });
        break;
      }
      case 'pedhead': {
        add('mast', place(cyl(0.05, 0.06, 3.2, 8), it.x, it.y + 1.6, it.z));
        add('painted', place(box(0.36, 0.36, 0.25), it.x + Math.cos(it.h) * 0.1, it.y + 2.75, it.z + Math.sin(it.h) * 0.1, yawOf(it.h)), '#d1a51f');
        add('painted', place(box(0.36, 0.12, 0.3), it.x + Math.cos(it.h) * 0.12, it.y + 2.98, it.z + Math.sin(it.h) * 0.12, yawOf(it.h), 0.3), '#1d1d1d');
        peds.push({ item: it, x: it.x + Math.cos(it.h) * 0.24, y: it.y + 2.75, z: it.z + Math.sin(it.h) * 0.24, h: it.h });
        // the push button
        add('painted', place(box(0.1, 0.16, 0.06), it.x + Math.cos(it.h) * 0.07, it.y + 1.05, it.z + Math.sin(it.h) * 0.07, yawOf(it.h)), '#c9c9c0');
        break;
      }
      case 'guardrail': {
        // W-beam on posts every 1.9 m
        const pts = it.pts;
        for (let k = 0; k < pts.length; k++) {
          const p = pts[k];
          if (k % 1 === 0) add('steelPost', place(box(0.1, 0.95, 0.15), p.x, p.y + 0.3, p.z, yawOf(p.h)));
        }
        const beam = ribbonAlong(THREE, pts, 0.32, 0.55, 0.78, it.side);
        if (beam) add('galv', beam);
        // flared, buried ends
        break;
      }
      case 'fence': {
        const pts = it.pts;
        for (let k = 0; k < pts.length; k++) add('wood', place(box(0.11, 1.3, 0.11), pts[k].x, pts[k].y + 0.55, pts[k].z, k * 0.7));
        for (const hy of [0.5, 0.85, 1.15]) { const w = wireAlong(THREE, pts, hy); if (w) add('wire', w); }
        break;
      }
      case 'busstop': {
        const dx = Math.cos(it.h), dz = Math.sin(it.h), rx = -dz, rz = dx;   // h faces the road
        const at = (a, b) => [it.x + dx * a + rx * b, it.z + dz * a + rz * b];
        for (const [a, b] of [[-0.6, -1.8], [-0.6, 1.8], [0.6, -1.8], [0.6, 1.8]]) { const [x, z] = at(a, b); add('mast', place(box(0.08, 2.5, 0.08), x, it.y + 1.25, z, yawOf(it.h)), '#3d4a52'); }
        const [rx0, rz0] = at(0, 0);
        add('mast', place(box(1.5, 0.08, 3.9), rx0, it.y + 2.52, rz0, yawOf(it.h), -0.05), '#3d4a52');
        const [bx, bz] = at(-0.62, 0);
        add('glass', place(box(0.03, 1.9, 3.6), bx, it.y + 1.3, bz, yawOf(it.h)));
        for (const s of [-1, 1]) { const [sx, sz] = at(0, s * 1.82); add('glass', place(box(1.1, 1.9, 0.03), sx, it.y + 1.3, sz, yawOf(it.h))); }
        const [cx, cz] = at(-0.35, 0);
        add('wood', place(box(0.4, 0.06, 2.2), cx, it.y + 0.45, cz, yawOf(it.h)));
        add('mast', place(box(0.36, 0.42, 0.06), cx, it.y + 0.23, cz, yawOf(it.h)), '#3d4a52');
        break;
      }
      case 'tree': {
        const s = it.size || 1, H = (it.kind === 'median' ? 13 : 12) * s;
        const tr = new THREE.CylinderGeometry(0.16 * s, 0.26 * s, H * 0.55, 8, 2);
        add('bark', place(tr, it.x, it.y + H * 0.275, it.z), '#b9ab98');
        // a round crown of overlapping clumps (leaves painted on alpha), denser and darker inside
        const r = mulberry(it.seed || 1);
        const n = quality === 'low' ? 7 : 13;
        for (let k = 0; k < n; k++) {
          const a = r() * Math.PI * 2, d = (k === 0 ? 0 : 1.0 + r() * 2.4) * s, y = H * (0.6 + r() * 0.3) - d * 0.25;
          const rad = (1.5 + r() * 1.1) * s;
          const g = new THREE.IcosahedronGeometry(rad, 1);
          jitter(g, r, 0.12);
          const sh = 0.75 + r() * 0.3;
          add('leaves', place(g, it.x + Math.cos(a) * d, it.y + y, it.z + Math.sin(a) * d, r() * 6), new THREE.Color(0.85 * sh, 1.0 * sh, 0.8 * sh));
        }
        // a few branches into the crown
        for (let k = 0; k < 4; k++) { const a = it.h + k * 1.57 + r(); add('bark', place(cyl(0.05 * s, 0.1 * s, H * 0.3, 5), it.x + Math.cos(a) * 0.6 * s, it.y + H * 0.58, it.z + Math.sin(a) * 0.6 * s, a, 0.6), '#b9ab98'); }
        break;
      }
      case 'gantry': {
        // two steel posts and a box truss across the carriageway, guide signs hung on its face
        const H = 7.9, ht = it.h - Math.PI, Rx = -Math.sin(ht), Rz = Math.cos(ht);
        const gy = (p) => it.groundAt ? it.groundAt(p.x, p.z) : it.y;
        for (const p of [it.a, it.b]) {
          const y0 = Math.min(it.y, gy(p)) - 0.5;
          add('mast', place(cyl(0.28, 0.32, H - y0 + it.y, 10), p.x, (y0 + it.y + H) / 2, p.z), '#9aa0a3');
          add('mast', place(box(1.1, 0.5, 1.1), p.x, y0 + 0.25, p.z), '#8a8f90');
        }
        const L = Math.hypot(it.b.x - it.a.x, it.b.z - it.a.z), ang = Math.atan2(it.b.z - it.a.z, it.b.x - it.a.x);
        const mx = (it.a.x + it.b.x) / 2, mz = (it.a.z + it.b.z) / 2, fx = Math.cos(ht) * 0.6, fz = Math.sin(ht) * 0.6;
        for (const [dy, d] of [[H - 0.2, 0.6], [H - 1.4, 0.6]]) for (const side of [-1, 1]) add('mast', place(cyl(0.08, 0.08, L, 6), mx + fx * side, it.y + dy, mz + fz * side, yawOf(ang), Math.PI / 2), '#a8adb0');
        const nV = Math.max(4, Math.round(L / 2));
        for (let k = 0; k <= nV; k++) { const t = k / nV - 0.5; for (const side of [-1, 1]) add('mast', place(cyl(0.04, 0.04, 1.2, 4), mx + Math.cos(ang) * L * t + fx * side, it.y + H - 0.8, mz + Math.sin(ang) * L * t + fz * side), '#a8adb0'); }
        add('mast', place(box(L, 0.08, 0.9), mx - fx * 1.4, it.y + H - 1.5, mz - fz * 1.4, yawOf(ang + Math.PI / 2)), '#7d8285');   // the catwalk
        for (const sg of it.signs) {
          const f = atlas.face(sg.key), cx = it.x + Rx * sg.o, cz = it.z + Rz * sg.o, front = { x: Math.cos(it.h) * 0.75, z: Math.sin(it.h) * 0.75 };
          const cy = it.y + 5.7 + f.h / 2;
          signFace(sg.key, cx + front.x, cy, cz + front.z, it.h);
          if (sg.tab) { const t = atlas.face(sg.tab); signFace(sg.tab, cx + front.x + Rx * -(f.w / 2 - t.w / 2), cy + f.h / 2 + t.h / 2 - 0.02, cz + front.z + Rz * -(f.w / 2 - t.w / 2), it.h); }
          if (sg.only) { const t = atlas.face('exitpanel:EXIT ONLY'); signFace('exitpanel:EXIT ONLY', cx + front.x + 0.01, cy - f.h / 2 + t.h / 2 + 0.05, cz + front.z + 0.01, it.h); }
        }
        break;
      }
      case 'soundwall': {
        const g = wallAlong(THREE, it.pts, 4.6);
        if (g) add('wall', g);
        for (let k = 0; k < it.pts.length; k += 1) { const p = it.pts[k]; if (k % 1 === 0) add('mast', place(box(0.35, 4.9, 0.35), p.x, p.y + 2.3, p.z, yawOf(p.h)), '#7d7a72'); }
        break;
      }
      case 'xing': {
        // a crossing signal: white mast, crossbuck, two red flashers on a cross arm, a bell, and (paved roads) a gate
        const H = 4.4, fx = Math.cos(it.h) * 0.06, fz = Math.sin(it.h) * 0.06;
        add('painted', place(cyl(0.1, 0.12, H, 10), it.x, it.y + H / 2, it.z), '#eeeeea');
        add('painted', place(box(0.6, 0.5, 0.6), it.x, it.y + 0.25, it.z), '#8d9192');
        for (const [rot, word] of [[0.785, 'xbuck:RAILROAD'], [-0.785, 'xbuck:CROSSING']]) {
          const f = atlas.face(word), g = new THREE.PlaneGeometry(f.w, f.h), uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? f.u1 : f.u0, uv.getY(i) ? f.v1 : f.v0);
          g.rotateZ(rot); const bk = g.clone(); bk.rotateY(Math.PI); bk.translate(0, 0, -0.01);
          add('sign', place(g, it.x + fx * 2, it.y + H - 0.45, it.z + fz * 2, yawOf(it.h)));
          add('signBack', place(bk, it.x + fx * 2, it.y + H - 0.45, it.z + fz * 2, yawOf(it.h)));
        }
        if (it.tracks) signFace('tracks:' + it.tracks + ' TRACKS', it.x + fx * 2, it.y + H - 1.25, it.z + fz * 2, it.h);
        const rx = -Math.sin(it.h), rz = Math.cos(it.h);
        add('painted', place(box(1.5, 0.12, 0.12), it.x + fx, it.y + 2.75, it.z + fz, yawOf(it.h)), '#1b1b1b');
        for (const sd of [-1, 1]) {
          const lx = it.x + rx * sd * 0.6 + fx * 2.5, lz = it.z + rz * sd * 0.6 + fz * 2.5;
          add('painted', place(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 16), lx, it.y + 2.75, lz, yawOf(it.h), Math.PI / 2), '#141414');
          const visor = new THREE.CylinderGeometry(0.2, 0.2, 0.22, 12, 1, true, -Math.PI / 2, Math.PI);
          add('painted', place(visor, lx + fx * 1.7, it.y + 2.77, lz + fz * 1.7, yawOf(it.h), Math.PI / 2), '#141414');
          xFlash.push({ id: it.crossing, side: sd, x: lx + fx * 0.6, y: it.y + 2.75, z: lz + fz * 0.6, h: it.h });
          // the same pair facing the other way (traffic leaving the tracks sees them too)
          add('painted', place(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 16), lx - fx * 1.0, it.y + 2.75, lz - fz * 1.0, yawOf(it.h), Math.PI / 2), '#141414');
          xFlash.push({ id: it.crossing, side: -sd, x: lx - fx * 1.6, y: it.y + 2.75, z: lz - fz * 1.6, h: it.h + Math.PI });
        }
        add('painted', place(new THREE.SphereGeometry(0.16, 10, 6), it.x, it.y + H + 0.1, it.z), '#2a2a2a');
        if (it.gate) {
          // the gate mechanism stands on the approach side of the mast; the arm pivots from its road-facing side
          const gx = it.x + fx * 9, gz = it.z + fz * 9;
          add('painted', place(box(0.42, 1.25, 0.42), gx, it.y + 0.62, gz, yawOf(it.h)), '#30343a');
          add('painted', place(box(0.5, 0.06, 0.5), gx, it.y + 1.28, gz, yawOf(it.h)), '#24272b');
          add('painted', place(box(0.7, 0.35, 0.7), gx, it.y + 0.18, gz, yawOf(it.h)), '#8d9192');
          xGates.push({ id: it.crossing, x: gx + it.armDir.x * 0.3, y: it.y + 1.05, z: gz + it.armDir.z * 0.3, h: it.h, len: it.gate, dir: it.armDir });
        }
        break;
      }
      case 'word': break;   // painted words are decals (meshes.js)
    }
  }
  /** Span-wire signals (country junctions): two wooden poles, a sagging wire, heads hanging from it. */
  function spanWire(it) {
    const H = 9.5, y0 = it.y;
    for (const p of [it, it.far]) { add('wood', place(cyl(0.14, 0.17, H, 8), p.x, y0 + H / 2, p.z)); add('wood', place(box(1.2, 0.12, 0.12), p.x, y0 + H - 0.5, p.z, yawOf(it.h))); }
    const wy = y0 + H - 0.8, L = Math.hypot(it.far.x - it.x, it.far.z - it.z), ah = Math.atan2(it.far.z - it.z, it.far.x - it.x);
    const sagAt = t => wy - 0.9 * 4 * t * (1 - t);
    const N = 8;
    for (let k = 0; k < N; k++) {
      const t0 = k / N, t1 = (k + 1) / N, x0 = it.x + (it.far.x - it.x) * t0, z0 = it.z + (it.far.z - it.z) * t0, x1 = it.x + (it.far.x - it.x) * t1, z1 = it.z + (it.far.z - it.z) * t1;
      const y0w = sagAt(t0), y1w = sagAt(t1), len = Math.hypot(L / N, y1w - y0w);
      add('wire', place(cyl(0.015, 0.015, len, 4), (x0 + x1) / 2, (y0w + y1w) / 2, (z0 + z1) / 2, yawOf(ah), Math.PI / 2 - Math.atan2(y1w - y0w, L / N) * 0 + Math.atan2(y0w - y1w, L / N)));
    }
    it.heads.forEach((hd, k) => {
      const t = Math.max(0, Math.min(1, ((hd.x - it.x) * (it.far.x - it.x) + (hd.z - it.z) * (it.far.z - it.z)) / (L * L)));
      const hy = sagAt(t) - 0.9;
      add('mast', place(cyl(0.02, 0.02, 0.4, 4), hd.x, hy + 0.75, hd.z));
      add('painted', place(box(0.36, 1.08, 0.3), hd.x, hy, hd.z, yawOf(it.h)), '#d7aa1c');
      for (let j = 0; j < 3; j++) {
        const ly = hy + 0.34 - j * 0.34, fx = Math.cos(it.h) * 0.16, fz = Math.sin(it.h) * 0.16;
        const visor = new THREE.CylinderGeometry(0.15, 0.15, 0.2, 12, 1, true, -Math.PI / 2, Math.PI);
        add('painted', place(visor, hd.x + fx * 1.55, ly + 0.02, hd.z + fz * 1.55, yawOf(it.h), Math.PI / 2), '#1d1d1d');
        lensUnits.push({ item: it, head: k, color: ['red', 'yellow', 'green'][j], left: !!hd.left, x: hd.x + fx * 1.02, y: ly, z: hd.z + fz * 1.02, h: it.h });
      }
    });
  }
  // -------------------------------------------------------------------------------------------- materials + merge
  const mats = propMaterials(THREE, atlas);
  const group = new THREE.Group(); group.name = 'props';
  let draws = 0, tris = 0;
  for (const [key, list] of parts) {
    const geo = mergeGeometries(list, false);
    if (!geo) continue;
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mats[key] || mats.pole);
    m.name = 'props-' + key; m.castShadow = key !== 'glass' && key !== 'wire';
    // thin round things (poles, masts, posts) shade themselves all over with a 12 cm shadow texel: they cast, not receive
    m.receiveShadow = !['pole', 'mast', 'steelPost', 'wood', 'painted', 'bark'].includes(key);
    group.add(m); draws++; tris += geo.attributes.position.count / 3;
  }
  // signal lenses: one instanced disc per lens; colour set by the sim (dark when off)
  const lensGeo = new THREE.CircleGeometry(0.15, 18);   // a 12-inch lens
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const lensMesh = new THREE.InstancedMesh(lensGeo, lensMat, Math.max(1, lensUnits.length));
  lensMesh.count = lensUnits.length; lensMesh.name = 'signal-lenses';
  const O = new THREE.Object3D();
  lensUnits.forEach((u, i) => { O.position.set(u.x, u.y, u.z); O.rotation.set(0, yawOf(u.h), 0); O.updateMatrix(); lensMesh.setMatrixAt(i, O.matrix); lensMesh.setColorAt(i, new THREE.Color(0.05, 0.05, 0.05)); });
  if (lensUnits.length) { lensMesh.instanceMatrix.needsUpdate = true; lensMesh.instanceColor.needsUpdate = true; group.add(lensMesh); draws++; }
  // a soft glow round each lit lens (camera-facing points, a fixed size on screen) so a signal reads from the overview
  // and at night; dark when the lens is off
  const haloPos = new Float32Array(lensUnits.length * 3), haloCol = new Float32Array(lensUnits.length * 3);
  lensUnits.forEach((u, i) => haloPos.set([u.x + Math.cos(u.h) * 0.08, u.y, u.z + Math.sin(u.h) * 0.08], i * 3));
  const haloGeo = new THREE.BufferGeometry(); haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPos, 3)); haloGeo.setAttribute('color', new THREE.BufferAttribute(haloCol, 3));
  const haloTex = texture(THREE, 'roadkit-halo', 64, 64, (ctx, w, h) => { const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }, { repeat: false });
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({ map: haloTex, size: 1.4, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  halos.name = 'signal-halos'; halos.frustumCulled = false; halos.renderOrder = 4;
  if (lensUnits.length) { group.add(halos); draws++; }
  // walk heads: a hand and a walking figure face each, lit by the sim
  const pedMeshes = ['hand', 'walk'].map(k => {
    const f = atlas.face(k), g = new THREE.PlaneGeometry(0.28, 0.28), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? f.u1 : f.u0, uv.getY(i) ? f.v1 : f.v0);
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: atlas.texture, toneMapped: false }), Math.max(1, peds.length));
    m.count = peds.length; m.name = 'ped-' + k;
    peds.forEach((p, i) => { O.position.set(p.x, p.y, p.z); O.rotation.set(0, yawOf(p.h), 0); O.updateMatrix(); m.setMatrixAt(i, O.matrix); m.setColorAt(i, new THREE.Color(0.08, 0.08, 0.08)); });
    if (peds.length) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; group.add(m); draws++; }
    return m;
  });
  // lamp heads (glowing lenses) and light pools on the ground at night
  const lampGeo = new THREE.CircleGeometry(0.22, 12); lampGeo.rotateX(Math.PI / 2);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x5a5852, toneMapped: false });
  const lampMesh = new THREE.InstancedMesh(lampGeo, lampMat, Math.max(1, lamps.length));
  lampMesh.count = lamps.length; lampMesh.name = 'lamps';
  lamps.forEach((l, i) => { O.position.set(l.x, l.y, l.z); O.rotation.set(0, 0, 0); O.scale.set(l.kind === 'mast' ? 1.4 : 1.2, 1, l.kind === 'mast' ? 1.4 : 2.0); O.rotation.y = yawOf(l.h); O.updateMatrix(); lampMesh.setMatrixAt(i, O.matrix); });
  O.scale.set(1, 1, 1);
  if (lamps.length) { group.add(lampMesh); draws++; }
  const poolTex = texture(THREE, 'roadkit-pool2', 128, 128, (ctx, w, h) => { const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,232,190,1)'); g.addColorStop(0.3, 'rgba(255,214,160,0.7)'); g.addColorStop(0.65, 'rgba(255,190,130,0.22)'); g.addColorStop(1, 'rgba(255,170,90,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }, { repeat: false });
  const poolGeo = new THREE.PlaneGeometry(1, 1); poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, Math.max(1, lamps.length));
  pools.count = lamps.length; pools.name = 'light-pools'; pools.renderOrder = 3; pools.visible = false;
  lamps.forEach((l, i) => { const sz = l.kind === 'mast' ? 46 : 26; O.position.set(l.x, l.groundY ?? (l.y - 8.9), l.z); O.rotation.set(0, 0, 0); O.scale.set(sz, 1, sz); O.updateMatrix(); pools.setMatrixAt(i, O.matrix); });
  if (lamps.length) group.add(pools);

  const COLORS = { red: new THREE.Color(1.0, 0.12, 0.08), yellow: new THREE.Color(1.0, 0.72, 0.1), green: new THREE.Color(0.15, 1.0, 0.55), off: new THREE.Color(0.06, 0.06, 0.06) };
  const OFF = { red: new THREE.Color(0.16, 0.03, 0.03), yellow: new THREE.Color(0.16, 0.12, 0.03), green: new THREE.Color(0.03, 0.13, 0.08) };
  let night = 0;
  const tmp = new THREE.Color();
  function setSignals(fn, fnPed = null) {
    lensUnits.forEach((u, i) => {
      const s = fn(u.item, u.head, u.left);
      const on = s === u.color || (s === 'flash-yellow' && u.color === 'yellow');
      tmp.copy(on ? COLORS[u.color] : OFF[u.color]);
      if (on) tmp.multiplyScalar(1.4 + night * 1.8);
      lensMesh.setColorAt(i, tmp);
      if (on) { tmp.multiplyScalar(0.25 + night * 0.25); haloCol.set([tmp.r, tmp.g, tmp.b], i * 3); } else haloCol.fill(0, i * 3, i * 3 + 3);
    });
    if (lensUnits.length) { lensMesh.instanceColor.needsUpdate = true; haloGeo.attributes.color.needsUpdate = true; }
    if (fnPed) peds.forEach((p, i) => {
      const s = fnPed(p.item);
      pedMeshes[0].setColorAt(i, tmp.set(s === 'hand' ? 0xff7a1a : 0x141414).multiplyScalar(s === 'hand' ? 1.2 + night : 1));
      pedMeshes[1].setColorAt(i, tmp.set(s === 'walk' ? 0xf2f6ff : 0x141414).multiplyScalar(s === 'walk' ? 1.2 + night : 1));
    });
    for (const m of pedMeshes) if (peds.length) m.instanceColor.needsUpdate = true;
  }
  function setNight(f) {
    night = f;
    lampMat.color.setRGB(0.35 + f * 1.9, 0.34 + f * 1.55, 0.32 + f * 1.0);
    poolMat.opacity = f * (poolMat.userData.wet ? 1.0 : 0.8);
    pools.visible = f > 0.02;
    mats.lampless.emissiveIntensity = f * 0.6;
    // signs read at night: retroreflective faces catch headlights, guide signs have their own lights
    mats.sign.emissiveIntensity = f * 0.22; mats.signBig.emissiveIntensity = f * 0.45;
    mats.glass.opacity = 0.35;
  }
  // crossing flashers (two per mast, alternating) and gate arms that swing down
  const flashMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.15, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), Math.max(1, xFlash.length));
  flashMesh.count = xFlash.length; flashMesh.name = 'crossing-flashers';
  O.scale.set(1, 1, 1);   // (the light pools above leave O scaled 26 × 26: that drew every flasher as a 7 m pink plank — R6 fix)
  xFlash.forEach((u, i) => { O.position.set(u.x, u.y, u.z); O.rotation.set(0, yawOf(u.h), 0); O.updateMatrix(); flashMesh.setMatrixAt(i, O.matrix); flashMesh.setColorAt(i, new THREE.Color(0.15, 0.02, 0.02)); });
  if (xFlash.length) { group.add(flashMesh); draws++; }
  // gate arms: aluminium tapering from the pivot, 45° red and white reflective stripes about 0.6 m wide, three red
  // lamps along the top (the tip one steady, two flashing), a counterweight on the short side
  const armTex = texture(THREE, 'roadkit-gatearm2', 128, 32, (ctx, w, h) => {
    ctx.fillStyle = '#f4f4ef'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c8211a';
    for (let k = -1; k < 2; k++) { ctx.beginPath(); ctx.moveTo(k * w + 0, h); ctx.lineTo(k * w + w * 0.5, h); ctx.lineTo(k * w + w * 0.5 + h, 0); ctx.lineTo(k * w + h, 0); ctx.closePath(); ctx.fill(); }
  }, { aniso: 16 });
  const armMat = new THREE.MeshStandardMaterial({ map: armTex, roughness: 0.4, metalness: 0.1 });
  const armLampMat = new THREE.MeshBasicMaterial({ color: 0x3a0806, toneMapped: false });
  const weightMat = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.6, metalness: 0.3 });
  const gateMeshes = xGates.map(gt => {
    const pivot = new THREE.Group(); pivot.position.set(gt.x, gt.y, gt.z); pivot.rotation.y = Math.atan2(-gt.dir.z, gt.dir.x);   // the arm reaches across the lanes
    const g = new THREE.BoxGeometry(gt.len, 0.14, 0.1, 8, 1, 1);
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) { const t = pos.getX(i) / gt.len + 0.5; pos.setY(i, pos.getY(i) * (1.15 - t * 0.55)); }
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * gt.len / 1.2);
    g.computeVertexNormals();
    const arm = new THREE.Mesh(g, armMat); arm.position.x = gt.len / 2 + 0.15; arm.castShadow = true;
    pivot.add(arm);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 12).rotateX(Math.PI / 2), weightMat); pivot.add(hub);
    const cw = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.06), weightMat); cw.position.x = -0.55; pivot.add(cw);
    const wt = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.32, 0.22), weightMat); wt.position.x = -0.95; pivot.add(wt);
    const lamps = [0.35, 0.65, 0.97].map(t => { const l = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 6), t > 0.9 ? armLampMat : armLampMat); l.position.set(0.15 + gt.len * t, 0.1 * (1.15 - t * 0.55) + 0.05, 0); pivot.add(l); return l; });
    group.add(pivot); return { ...gt, pivot, lamps };
  });
  const armLampOn = armLampMat.clone(); armLampOn.color.setRGB(2.4, 0.15, 0.08);
  function setCrossings(states, time = 0) {
    const C1 = new THREE.Color(2.6, 0.2, 0.12), C0 = new THREE.Color(0.14, 0.02, 0.02);
    const tick = Math.floor(time * 1.8) % 2;
    xFlash.forEach((u, i) => { const st = states[u.id]; flashMesh.setColorAt(i, st?.on && ((u.side > 0) === (tick === 0)) ? C1 : C0); });
    if (xFlash.length) flashMesh.instanceColor.needsUpdate = true;
    for (const g of gateMeshes) {
      const st = states[g.id], d = st?.gate ?? 0; g.pivot.rotation.z = (1 - d) * 1.45;
      g.lamps.forEach((l, k) => { l.material = st?.on && (k === 2 || (k % 2) === tick) ? armLampOn : armLampMat; });
    }
  }
  setNight(0);
  return { setCrossings, group, setSignals, setNight, lensUnits, peds, lamps, pools, stats: { draws, tris: Math.round(tris) } };
}
function onewayArrow(it) {
  // the sign faces h; looking at it, its right is (−sin(h+π)… ) → the arrow points right when 'along' is to the viewer's right
  const viewerRight = { x: Math.sin(it.h), z: -Math.cos(it.h) };
  const dot = Math.cos(it.along) * viewerRight.x + Math.sin(it.along) * viewerRight.z;
  return (dot * (it.arrow || 1)) >= 0 ? 'R' : 'L';
}
export function shortName(n) {
  return n.replace(/ Boulevard$/, ' Blvd').replace(/ Avenue$/, ' Ave').replace(/ Street$/, ' St').replace(/ Road$/, ' Rd').replace(/ Lane$/, ' Ln').replace(/ Alley$/, ' Aly').replace(/ Gravel Road$/, ' Rd');
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function jitter(g, r, amt) { const p = g.attributes.position; const n = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), L = Math.hypot(x, y, z) || 1; n[i * 3] = x / L; n[i * 3 + 1] = y / L; n[i * 3 + 2] = z / L; const k = 1 + (r() - 0.5) * amt / 2; p.setXYZ(i, x * k, y * k * 0.85, z * k); } g.setAttribute("normal", new g.attributes.position.constructor(n, 3)); }
/** A W-beam ribbon along a polyline at heights y0..y1, offset 'side' outward by `out`. */
function ribbonAlong(THREE, pts, out, y0, y1, side = 1) {
  if (pts.length < 2) return null;
  const pos = [], uv = [], idx = [];
  let acc = 0;
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k], q = pts[Math.min(pts.length - 1, k + 1)], o = pts[Math.max(0, k - 1)];
    const tx = q.x - o.x, tz = q.z - o.z, L = Math.hypot(tx, tz) || 1, nx = -tz / L * side, nz = tx / L * side;
    if (k) acc += Math.hypot(p.x - pts[k - 1].x, p.z - pts[k - 1].z);
    const x = p.x - nx * 0.12, z = p.z - nz * 0.12;
    pos.push(x, p.y + y0, z, x, p.y + y1, z); uv.push(acc / 4, 0, acc / 4, 1);
  }
  twoSided(pos, uv, idx, pts.length);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** Quads between vertex pairs, front faces and (on a copy of the vertices) back faces. */
function twoSided(pos, uv, idx, n) {
  const base = pos.length / 3;
  for (let k = 0; k < n * 2; k++) { pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); if (uv.length) uv.push(uv[k * 2], uv[k * 2 + 1]); }
  for (let k = 0; k + 1 < n; k++) { const a = k * 2, b = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2, b, b + 3, b + 1, b, b + 2, b + 3); }
}
function wallAlong(THREE, pts, H) {
  if (pts.length < 2) return null;
  const pos = [], uv = [], idx = [];
  let acc = 0;
  for (let k = 0; k < pts.length; k++) { const p = pts[k]; if (k) acc += Math.hypot(p.x - pts[k - 1].x, p.z - pts[k - 1].z); pos.push(p.x, p.y, p.z, p.x, p.y + H, p.z); uv.push(acc / 4, 0, acc / 4, 1); }
  twoSided(pos, uv, idx, pts.length);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function wireAlong(THREE, pts, hy) {
  const pos = [], idx = [], uv = [];
  for (let k = 0; k < pts.length; k++) { const p = pts[k]; pos.push(p.x, p.y + hy, p.z, p.x, p.y + hy + 0.02, p.z); }
  twoSided(pos, uv, idx, pts.length);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const matCache = new WeakMap();
export function propMaterials(THREE, atlas) {
  if (matCache.has(atlas)) return matCache.get(atlas);
  const std = o => new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, vertexColors: true, ...o });
  const galvTex = texture(THREE, 'galvpole', 64, 256, (ctx, w, h) => paintSteelPlate(ctx, w, h, { base: '#9ea3a5', seed: 7 }));
  const mastTex = texture(THREE, 'mastpole2', 64, 256, (ctx, w, h) => paintSteelPlate(ctx, w, h, { base: '#b4b8b9', seed: 8 }));
  const back = std({ map: atlas.texture, alphaTest: 0.5, roughness: 0.6, metalness: 0.4 });
  back.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = vec3(0.6, 0.62, 0.63);'); };
  back.customProgramCacheKey = () => 'roadkit-signback';
  const m = {
    pole: std({ map: galvTex, roughness: 0.5, metalness: 0.2 }),
    mast: std({ map: mastTex, roughness: 0.55, metalness: 0.15 }),
    painted: std({ roughness: 0.55 }),
    steelPost: std({ map: galvTex, roughness: 0.5, metalness: 0.5 }),
    galv: roadMaterial(THREE, 'galv'),
    wall: roadMaterial(THREE, 'wall'),
    wood: std({ map: texture(THREE, 'bark', 64, 128, paintBark), roughness: 0.95 }),
    bark: std({ map: texture(THREE, 'bark', 64, 128, paintBark), roughness: 0.95 }),
    leaves: std({ map: texture(THREE, 'leaves', 256, 256, paintLeaves), roughness: 0.9 }),
    sign: std({ map: atlas.texture, alphaTest: 0.5, roughness: 0.5, side: THREE.FrontSide, emissive: 0xffffff, emissiveMap: atlas.texture, emissiveIntensity: 0 }),
    signBig: std({ map: atlas.bigTexture, alphaTest: 0.5, roughness: 0.5, side: THREE.FrontSide, emissive: 0xffffff, emissiveMap: atlas.bigTexture, emissiveIntensity: 0 }),
    signBack: back,
    glass: new THREE.MeshStandardMaterial({ color: 0xb8d0dc, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.2, depthWrite: false }),
    wire: std({ color: 0x777777, metalness: 0.6, roughness: 0.5 }),
    lampless: std({ emissive: 0xe4a22a, emissiveIntensity: 0 }),
  };
  matCache.set(atlas, m);
  return m;
}
void UP;
