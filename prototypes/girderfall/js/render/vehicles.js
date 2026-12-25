// Girderfall — the machines, drawn: built from shapes in code and painted with the site's own textures (worn yellow
// paint, steel, hazard stripes, lattice), with lit cab glass, headlights, a beacon, exhaust and track dust. The body
// follows its physics piece; the boom is laid between its foot and the head the physics moves (two-bone reach).
//   buildVehicle(kind, tex, def) -> { group, update(state, dt, time, fx), dispose() }
//   state: one entry of extras.vehicles (at, heading, head, headKind, busy, throttle, load, ...). Forward is +x.
import * as THREE from 'three';

const M = {};
function mats(tex) {
  if (M.paint) return M;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  M.paint = std({ map: tex.yellow.map, normalMap: tex.yellow.normalMap, roughnessMap: tex.yellow.roughnessMap, metalness: 0.35, roughness: 1, color: 0xd8d8d8 });
  M.orange = std({ map: tex.yellow.map, normalMap: tex.yellow.normalMap, roughnessMap: tex.yellow.roughnessMap, metalness: 0.35, roughness: 1, color: 0xff8a4a });
  M.white = std({ map: tex.yellow.map, normalMap: tex.yellow.normalMap, roughnessMap: tex.yellow.roughnessMap, metalness: 0.3, roughness: 1, color: 0x9fb4c8 });
  M.dark = std({ color: 0x1b1d21, roughness: 0.55, metalness: 0.6 });
  M.rubber = std({ color: 0x101113, roughness: 0.95 });
  M.steel = std({ map: tex.steel.map, normalMap: tex.steel.normalMap, roughnessMap: tex.steel.roughnessMap, metalness: 0.8, roughness: 1, color: 0x9aa0a8 });
  M.chrome = std({ color: 0xc8ccd2, roughness: 0.18, metalness: 1 });
  M.glass = std({ color: 0x15232c, roughness: 0.06, metalness: 0.85, envMapIntensity: 1.6 });
  M.hazard = std({ map: tex.hazard, roughness: 0.6, metalness: 0.2 });
  M.lamp = new THREE.MeshBasicMaterial({ color: 0xfff1c8, toneMapped: false });
  M.tail = new THREE.MeshBasicMaterial({ color: 0xff3a22, toneMapped: false });
  M.beacon = new THREE.MeshBasicMaterial({ color: 0xffa51e, toneMapped: false });
  const lat = tex.lattice.clone(); lat.needsUpdate = true; lat.repeat.set(8, 1);
  M.lattice = std({ map: lat, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.3, roughness: 0.6, color: 0xd0b060 });
  M.rubble = std({ map: tex.concrete.map, normalMap: tex.concrete.normalMap, roughness: 1, color: 0x9a9288 });
  return M;
}
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 18), CYLZ = new THREE.CylinderGeometry(0.5, 0.5, 1, 18).rotateX(Math.PI / 2), BALL = new THREE.SphereGeometry(0.5, 12, 8);

export function buildVehicle(kind, tex, def) {
  const m = mats(tex), g = new THREE.Group(), [L, H, W] = def.size, y0 = -H / 2;
  const add = (parent, geo, mat, x, y, z, sx, sy, sz, shadow = true) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = shadow; o.receiveShadow = shadow; parent.add(o); return o; };
  const box = (p, mat, x, y, z, sx, sy, sz) => add(p, BOX, mat, x, y, z, sx, sy, sz);
  const lamps = [], wheels = [], rollers = [];
  /** A pair of tracks: belts with rounded ends, rollers that turn, a drive sprocket. */
  const tracks = (len, th, tw, gap) => {
    for (const s of [-1, 1]) {
      const z = s * (gap / 2 + tw / 2);
      box(g, m.rubber, 0, y0 + th / 2, z, len - th, th, tw);
      for (const e of [-1, 1]) add(g, CYLZ, m.rubber, e * (len - th) / 2, y0 + th / 2, z, th, th, tw);
      box(g, m.dark, 0, y0 + th / 2, z + s * 0.01, len - th * 1.1, th * 0.56, tw * 1.02);
      const n = Math.max(3, Math.round(len / (th * 0.9)));
      for (let i = 0; i < n; i++) rollers.push(add(g, CYLZ, m.steel, -(len - th) / 2 + (len - th) * i / (n - 1), y0 + th * 0.36, z + s * (tw / 2 + 0.02), th * 0.5, th * 0.5, 0.08, false));
      add(g, CYLZ, m.paint, -(len - th) / 2, y0 + th / 2, z + s * (tw / 2 + 0.04), th * 0.72, th * 0.72, 0.1, false);
    }
  };
  const cab = (x, y, z, sx, sy, sz, mat = m.paint) => {
    const c = new THREE.Group(); c.position.set(x, y, z); g.add(c);
    box(c, mat, 0, 0, 0, sx, sy, sz); box(c, m.glass, sx * 0.06, sy * 0.14, 0, sx * 0.92, sy * 0.56, sz * 1.02); box(c, m.glass, 0, sy * 0.14, 0, sx * 1.02, sy * 0.56, sz * 0.86);
    box(c, m.dark, 0, sy / 2 + 0.04, 0, sx * 1.08, 0.08, sz * 1.08);
    return c;
  };
  const light = (x, y, z, mat = m.lamp, s = 0.22) => { const o = add(g, BALL, mat, x, y, z, s, s, s * 0.9, false); if (mat === m.lamp) lamps.push(o); return o; };
  const stack = (x, y, z, h = 1.1) => { add(g, CYL, m.chrome, x, y + h / 2, z, 0.16, h, 0.16); add(g, CYL, m.dark, x, y + h + 0.06, z, 0.22, 0.14, 0.22); return [x, y + h + 0.2, z]; };
  let exhaust = [0, H / 2, 0], beacon = null, arm = null, bed = null, boomTip = null;
  const paint = kind === 'robot' ? m.orange : kind === 'truck' ? m.white : m.paint;

  if (kind === 'dozer') {
    tracks(L * 0.72, 1.05, 0.72, W * 0.42);
    box(g, paint, -0.5, y0 + 1.45, 0, L * 0.58, 0.95, W * 0.44); box(g, paint, 0.75, y0 + 1.75, 0, 1.6, 0.6, W * 0.4); box(g, m.dark, 1.56, y0 + 1.72, 0, 0.06, 0.5, W * 0.34);
    box(g, m.hazard, -L * 0.36 + 0.1, y0 + 1.3, 0, 0.12, 0.8, W * 0.46);
    cab(-1.15, y0 + 2.36, 0, 1.5, 1.2, W * 0.36);
    // the blade, on two push arms with rams
    box(g, m.steel, L / 2 - 0.22, y0 + 0.95, 0, 0.16, 1.55, W); box(g, m.steel, L / 2 - 0.05, y0 + 0.28, 0, 0.34, 0.2, W); box(g, paint, L / 2 - 0.34, y0 + 1.15, 0, 0.1, 1.05, W * 0.96);
    for (const s of [-1, 1]) { box(g, paint, L * 0.22, y0 + 0.62, s * W * 0.47, L * 0.46, 0.2, 0.16); const r = add(g, CYL, m.chrome, L * 0.3, y0 + 1.25, s * W * 0.3, 0.1, 1.5, 0.1); r.rotation.z = -1.1; }
    for (const s of [-1, 1]) { light(1.5, y0 + 2.1, s * W * 0.16); light(-L * 0.36 + 0.02, y0 + 1.75, s * W * 0.18, m.tail, 0.16); }
    exhaust = stack(0.9, y0 + 2.05, W * 0.12);
    beacon = light(-1.15, y0 + 3.06, 0, m.beacon, 0.2);
  } else if (kind === 'excavator' || kind === 'robot') {
    const sm = kind === 'robot', th = sm ? 0.5 : 0.95;
    tracks(L * (sm ? 0.9 : 0.95), th, sm ? 0.3 : 0.7, W * (sm ? 0.52 : 0.5));
    box(g, m.dark, 0, y0 + th * 0.8, 0, L * 0.5, th * 0.5, W * 0.56);
    if (sm) {
      box(g, paint, -0.1, y0 + 0.86, 0, L * 0.62, 0.46, W * 0.66); box(g, m.dark, -0.55, y0 + 0.95, 0, 0.5, 0.5, W * 0.5); box(g, m.hazard, -L * 0.41, y0 + 0.86, 0, 0.06, 0.4, W * 0.6);
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const o = box(g, m.steel, sx * L * 0.42, y0 + 0.3, sz * W * 0.62, 0.12, 0.5, 0.12); o.rotation.x = sz * 0.5; box(g, m.dark, sx * L * 0.42, y0 + 0.05, sz * W * 0.78, 0.3, 0.06, 0.3); }
      light(0.62, y0 + 1.0, 0.3, m.lamp, 0.12); light(0.62, y0 + 1.0, -0.3, m.lamp, 0.12); beacon = light(-0.5, y0 + 1.3, 0, m.beacon, 0.14); exhaust = [-0.9, y0 + 1.1, 0.3];
    } else {
      add(g, CYL, m.dark, 0, y0 + 1.2, 0, 2.2, 0.3, 2.2);
      box(g, paint, -0.7, y0 + 1.95, 0, L * 0.72, 1.2, W * 0.86); box(g, m.dark, -L * 0.42, y0 + 1.75, 0, 0.9, 1.05, W * 0.9); box(g, m.hazard, -L * 0.5 - 0.04, y0 + 1.75, 0, 0.06, 0.9, W * 0.8);
      cab(0.95, y0 + 2.5, W * 0.26, 1.6, 1.5, W * 0.34);
      for (const s of [-1, 1]) light(1.9, y0 + 1.7, s * W * 0.3); light(1.7, y0 + 3.35, W * 0.26);
      exhaust = stack(-1.5, y0 + 2.55, -W * 0.25); beacon = light(0.95, y0 + 3.42, W * 0.1, m.beacon, 0.2);
    }
    // the boom: two beams and a head, laid out each frame between the foot and where the physics has the head
    const A = def.arm, t = sm ? 0.22 : 0.5, l1 = A.max * 0.56, l2 = A.max * 0.5, pm = paint;
    const mk = (len, w, mat) => { const p = new THREE.Group(); const b = box(p, mat, len / 2, 0, 0, len, w, w * 0.8); const r = add(p, CYLZ, m.chrome, len * 0.3, w * 0.75, 0, len * 0.5, 0.5, 0.5, false); r.scale.set(w * 0.35, w * 0.35, len * 0.5); r.rotation.y = Math.PI / 2; add(p, CYLZ, m.dark, 0, 0, 0, w * 1.5, w * 1.5, w); g.add(p); return p; };
    const boom = mk(l1, t, pm), stick = mk(l2, t * 0.8, pm), head = new THREE.Group(); g.add(head);
    const hs = A.head, breaker = new THREE.Group(), shears = new THREE.Group(); head.add(breaker, shears);
    box(breaker, m.dark, 0, 0, 0, hs * 0.75, hs * 1.5, hs * 0.75); add(breaker, CYL, m.steel, 0, -hs * 1.25, 0, hs * 0.26, hs * 1.3, hs * 0.26); box(breaker, m.hazard, 0, hs * 0.5, 0, hs * 0.8, hs * 0.3, hs * 0.8);
    box(shears, m.dark, 0, hs * 0.1, 0, hs * 0.8, hs * 1.1, hs * 0.6);
    const jaws = [-1, 1].map(s => { const j = new THREE.Group(); j.position.set(s * hs * 0.2, -hs * 0.4, 0); box(j, m.steel, s * hs * 0.16, -hs * 0.6, 0, hs * 0.26, hs * 1.3, hs * 0.34); box(j, m.chrome, s * hs * 0.02, -hs * 0.65, 0, hs * 0.06, hs * 1.0, hs * 0.36); shears.add(j); return j; });
    arm = { A, boom, stick, head, breaker, shears, jaws, l1, l2, foot: new THREE.Vector3(A.base[0], y0 + A.base[1], 0), chisel: breaker.children[1], hit: 0 };
  } else if (kind === 'crawler') {
    tracks(L * 0.95, 1, 0.8, W * 0.5);
    box(g, m.dark, 0, y0 + 1.0, 0, L * 0.5, 0.4, W * 0.56); add(g, CYL, m.dark, 0, y0 + 1.25, 0, 2.6, 0.3, 2.6);
    box(g, paint, -0.9, y0 + 2.05, 0, L * 0.72, 1.4, W * 0.88); box(g, m.dark, -L * 0.42, y0 + 1.85, 0, 1.3, 1.3, W * 0.94); box(g, m.hazard, -L * 0.53, y0 + 1.85, 0, 0.06, 1.1, W * 0.84);
    cab(1.3, y0 + 2.5, W * 0.27, 1.5, 1.5, W * 0.32);
    // lattice boom from the front of the house to its tip, a mast and pendant lines behind it
    const C = def.crane, foot = new THREE.Vector3(1.6, y0 + 1.6, 0), tip = new THREE.Vector3(C.reach, y0 + C.height + 0.4, 0), d = tip.clone().sub(foot), bl = d.length();
    const b = box(g, m.lattice, (foot.x + tip.x) / 2, (foot.y + tip.y) / 2, 0, bl, 0.9, 0.8); b.rotation.z = Math.atan2(d.y, d.x);
    const mast = new THREE.Vector3(-1.4, y0 + 6.2, 0); for (const [p, q] of [[mast, tip], [mast, new THREE.Vector3(-L * 0.42, y0 + 2.6, 0)]]) { const dd = q.clone().sub(p), o = add(g, CYL, m.dark, (p.x + q.x) / 2, (p.y + q.y) / 2, 0, 0.07, dd.length(), 0.07, false); o.rotation.z = Math.atan2(dd.y, dd.x) - Math.PI / 2; }
    const ms = box(g, paint, -0.2, y0 + 4.3, 0, 0.3, 4.2, 0.3); ms.rotation.z = 0.28;
    add(g, CYLZ, m.dark, tip.x, tip.y, 0, 0.7, 0.7, 0.5);
    for (const s of [-1, 1]) light(2.1, y0 + 1.8, s * W * 0.3); exhaust = stack(-2, y0 + 2.75, -W * 0.28); beacon = light(1.3, y0 + 3.4, W * 0.27, m.beacon, 0.2); boomTip = tip;
  } else {                                                           // the dump truck
    const wr = 1.15;
    for (const x of [L * 0.3, -L * 0.16, -L * 0.36]) for (const s of [-1, 1]) { const w = add(g, CYLZ, m.rubber, x, y0 + wr / 2, s * (W / 2 - 0.3), wr, wr, 0.55); add(w, CYLZ, m.chrome, 0, 0, s * 0.3, 0.5, 0.5, 0.5, false); wheels.push(w); }
    box(g, m.dark, -0.2, y0 + 0.95, 0, L * 0.9, 0.3, W * 0.5);
    cab(L * 0.32, y0 + 1.95, 0, 1.9, 1.5, W * 0.84, paint); box(g, paint, L * 0.46, y0 + 1.35, 0, 0.7, 0.7, W * 0.84); box(g, m.steel, L * 0.5 + 0.06, y0 + 0.9, 0, 0.14, 0.6, W * 0.96);
    bed = new THREE.Group(); bed.position.set(-L * 0.15, y0 + 1.2, 0); g.add(bed);
    const bl = L * 0.62, bh = 1.25; box(bed, m.paint, 0, 0.06, 0, bl, 0.12, W * 0.96);
    for (const s of [-1, 1]) { box(bed, m.paint, 0, bh / 2, s * W * 0.47, bl, bh, 0.1); for (let i = 0; i < 5; i++) box(bed, m.dark, -bl / 2 + bl * (i + 0.5) / 5, bh / 2, s * (W * 0.47 + 0.07), 0.1, bh, 0.06); }
    box(bed, m.paint, bl / 2, bh * 0.7, 0, 0.1, bh * 1.4, W * 0.96); box(bed, m.paint, bl / 2 + 0.5, bh * 1.38, 0, 1.1, 0.1, W * 0.9); box(bed, m.hazard, -bl / 2, bh / 2, 0, 0.08, bh, W * 0.94);
    bed.load = box(bed, m.rubble, 0, 0.3, 0, bl * 0.9, 0.01, W * 0.84);
    for (const s of [-1, 1]) { light(L * 0.5 + 0.1, y0 + 1.25, s * W * 0.32); light(-L * 0.46, y0 + 1.3, s * W * 0.36, m.tail, 0.18); }
    exhaust = stack(L * 0.2, y0 + 2.7, W * 0.36, 0.7); beacon = light(L * 0.32, y0 + 2.86, 0, m.beacon, 0.2);
  }

  const V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Vector3(), last = { puff: 0, dust: 0 };
  const world = (x, y, z) => { V.set(x, y, z).applyQuaternion(g.quaternion).add(g.position); return [V.x, V.y, V.z]; };
  return {
    group: g, kind, boomTip,
    update(s, dt, time, fx) {
      const sp = s ? Math.abs(s.throttle || 0) : 0, on = !!s?.busy;
      if (beacon) beacon.visible = on ? Math.sin(time * 9) > 0 : Math.sin(time * 2.2) > 0.6;
      for (const r of rollers) r.rotation.z -= (s?.throttle || 0) * dt * 5;
      for (const w of wheels) w.rotation.z -= (s?.throttle || 0) * dt * 6;
      // exhaust while it works, dust off the tracks while it moves
      if (on && time - last.puff > 0.09) { last.puff = time; fx.puff({ at: world(...exhaust), vel: [(Math.random() - 0.5) * 0.6, 2.2 + Math.random(), (Math.random() - 0.5) * 0.6], size: 0.35, grow: 1.4, life: 1.3, color: [0.16, 0.16, 0.17], alpha: 0.5, rise: 0.9 }); }
      if (sp > 0.2 && time - last.dust > 0.12) { last.dust = time; for (const z of [-W * 0.4, W * 0.4]) fx.puff({ at: world(-L * 0.42 * Math.sign(s.throttle), y0 + 0.25, z), vel: [(Math.random() - 0.5), 0.5, (Math.random() - 0.5)], size: 0.7, grow: 1.6, life: 1.8, color: [0.62, 0.56, 0.48], alpha: 0.3, rise: 0.15 }); }
      if (bed && s) { const k = Math.min(1, s.load / def.bed); bed.load.scale.y = 0.01 + k * 1.5; bed.load.position.y = 0.12 + (0.01 + k * 1.5) / 2; bed.load.visible = k > 0; }
      if (arm && s?.head) {
        // the head in the body's own frame; the elbow above the line from foot to head
        Q.copy(g.quaternion).invert(); V.set(s.head[0], s.head[1], s.head[2]).sub(g.position).applyQuaternion(Q);
        const f = arm.foot, dx = V.x - f.x, dy = V.y + arm.A.head * 0.9 - f.y, d = Math.min(arm.l1 + arm.l2 - 0.01, Math.max(Math.abs(arm.l1 - arm.l2) + 0.01, Math.hypot(dx, dy)));
        const base = Math.atan2(dy, dx), a1 = base + Math.acos((arm.l1 * arm.l1 + d * d - arm.l2 * arm.l2) / (2 * arm.l1 * d));
        arm.boom.position.copy(f); arm.boom.rotation.z = a1;
        E.set(f.x + Math.cos(a1) * arm.l1, f.y + Math.sin(a1) * arm.l1, 0);
        arm.stick.position.copy(E); arm.stick.rotation.z = Math.atan2(f.y + dy - E.y, f.x + dx - E.x);
        arm.head.position.set(V.x, V.y, V.z);
        arm.breaker.visible = s.headKind !== 'shears'; arm.shears.visible = s.headKind === 'shears';
        arm.hit = Math.max(0, arm.hit - dt * 7);
        arm.chisel.position.y = -arm.A.head * (1.25 + 0.5 * arm.hit);
        const open = s.work ? 0.12 + 0.3 * Math.abs(Math.sin(time * 9)) : 0.35; arm.jaws[0].rotation.z = -open; arm.jaws[1].rotation.z = open;
      }
    },
    /** A blow landed: the chisel kicks. */
    strike() { if (arm) arm.hit = 1; },
    dispose() { g.traverse(o => { if (o.isMesh && ![BOX, CYL, CYLZ, BALL].includes(o.geometry)) o.geometry.dispose(); }); },
  };
}
