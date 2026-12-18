// Vehicle Kit — the three.js door. Every vehicle is a hand-painted model (K2, 2026-12-04: chunky Tabard-style shapes,
// painted over a clay sheet, projected onto clean UVs — vehiclekit/tools/) on ONE atlas with ONE material. A model is
// a body mesh plus a mesh per wheel (spinning, the front ones steering) and per moving part (steering wheel, tiller
// rotor, harvester reel).
//
//   import { buildModel, setLook, animateModel, vehicleMaterial, atlasTexture, CATALOG, PAINTS, modelStats } from '<playground>/vehiclekit/js/kit.js';
//   const m = buildModel('pickup', { paint: 'sage', trim: 'white', mud: 0 });   → THREE.Group (origin = footprint centre on the ground)
//   m.userData = { id, kind, sockets, dims, wheels, movers, implement, holder }
//   setLook(m, { paint, trim, mud })          a swatch swap / mud (0..1) — rewrites vertex colours, never the picture
//   animateModel(m, { roll, steer, lowered, spin })   roll = metres travelled since last call (wheels turn by roll / r);
//                                             steer = front wheel angle (rad); lowered 0..1 (implements); spin = rotor turns
//   modelStats(m) → { tris, draws, textured, meshes }   (shown meshes only: hidden marks are not counted)
//   setMarks(m, ['rack', 'plating'])          H7: show these module marks (optional parts: rack, plating, mast, drone,
//                                             engine — markNames(id) lists a model's), hide the rest → the names shown
//   steerModel / animateModel turn a motorbike's fork (kind 'fork') about its raked axis; its lower legs ride on the
//   front wheel's pivot (they follow its suspension and steering); its swingarm (kind 'swingarm') follows the back wheel
//   with suspendModel(m, { wheel_r: dy }) (Drive Kit does this from the physics).
// Crownmarch R9 (2026-12-18) — the late-age war machines (kinds 'machine' and 'air'):
//   animateModel(m, { aim, spin, walk })     aim = turret yaw (rad, 0 = straight ahead) for every mover of kind 'turret';
//                                             spin = turns this frame for kind 'spin' movers (rotors, a radar dish: each
//                                             turns about its own axis at its own rate); walk = the stride phase (rad,
//                                             2π = one full stride cycle) for 'leg' movers: two-bone legs placed by IK
//                                             (planted feet, the body bobs). Advance it by 2π · metres / spec.gait.cycle.
//   standModel(m)                             legs back to their rest pose, no bob
//   muzzlePoints(m) → [THREE.Vector3]         where each gun / emitter fires from (world space, turret turned)
//   A mover with `on` rides on another mover (a radar dish on its turret, a shin on its thigh, a foot on its shin).
// Paints: data/paints.json (id or '#rrggbb'). Sockets are in model metres (data/contract.json, js/spec.js).
import * as THREE from 'three';
import { PACK, BIN, CONTRACT, modelSpec } from './spec.js';
import { markPainted } from '../../shared/texfilter.js';   // O9: Crisp / Smooth texture setting

async function fetchJson(url) {
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') { const { readFileSync } = await import('node:fs'); return JSON.parse(readFileSync(url, 'utf8')); }
  return (await fetch(url)).json();
}
export const CATALOG = await fetchJson(new URL('../data/vehicles.json', import.meta.url));
export const PAINTS = await fetchJson(new URL('../data/paints.json', import.meta.url));
export const ids = kind => Object.keys(CATALOG).filter(k => !k.startsWith('_') && (!kind || CATALOG[k].kind === kind));

const ATLAS_URL = new URL('../models/' + PACK.atlas.file, import.meta.url);
let TEX = null, MAT = null;
/** The one painted atlas (models/vehicles.png). In Node (tests) a texture without a picture. */
export function atlasTexture() {
  if (TEX) return TEX;
  TEX = typeof document === 'undefined' ? new THREE.Texture() : new THREE.TextureLoader().load(ATLAS_URL.href);
  TEX.colorSpace = THREE.SRGBColorSpace; TEX.magFilter = THREE.LinearFilter; TEX.minFilter = THREE.LinearMipmapLinearFilter;
  TEX.generateMipmaps = true; TEX.anisotropy = 4; TEX.name = 'vehiclekit atlas'; markPainted(TEX);
  return TEX;
}
/** Swap the atlas for another picture of the same layout (a repaint under review). */
export function setAtlasImage(image) { const t = new THREE.Texture(image); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; markPainted(t); vehicleMaterial().map = t; vehicleMaterial().needsUpdate = true; }
export function vehicleMaterial() {
  if (MAT) return MAT;
  MAT = new THREE.MeshLambertMaterial({ map: atlasTexture(), vertexColors: true });
  MAT.name = 'vehiclekit';
  MAT.userData.kind = 'vehicle';
  return MAT;
}

const hexOf = c => { const h = PAINTS[c]?.hex || (typeof c === 'string' && c.startsWith('#') ? c : '#cccccc'); const col = new THREE.Color(h); col.convertSRGBToLinear(); return [col.r, col.g, col.b]; };
const MUD = (() => { const c = new THREE.Color('#6b5236'); c.convertSRGBToLinear(); return [c.r, c.g, c.b]; })();

// one set of shared attributes per piece (position, normal, uv); every model gets its own colours
const SHARED = new Map();
function pieceAttrs(id, key) {
  const k = id + '|' + key; if (SHARED.has(k)) return SHARED.get(k);
  const p = PACK.models[id].pieces[key]; let o = BIN.byteOffset + p.off;
  const take = (Ctor, n) => { const a = new Ctor(BIN.buffer.slice(o, o + n * Ctor.BYTES_PER_ELEMENT)); o += Math.ceil(n * Ctor.BYTES_PER_ELEMENT / 4) * 4; return a; };
  const pos = take(Float32Array, p.v * 3), n8 = take(Int8Array, p.v * 4), uv16 = take(Uint16Array, p.v * 2), role = take(Uint8Array, p.v), idx = take(Uint16Array, p.t * 3);
  const nrm = new Float32Array(p.v * 3), uv = new Float32Array(p.v * 2);
  for (let i = 0; i < p.v; i++) {
    const x = n8[i * 4] / 127, y = n8[i * 4 + 1] / 127, z = n8[i * 4 + 2] / 127, l = Math.hypot(x, y, z) || 1;
    nrm[i * 3] = x / l; nrm[i * 3 + 1] = y / l; nrm[i * 3 + 2] = z / l;
    uv[i * 2] = uv16[i * 2] / 65535; uv[i * 2 + 1] = uv16[i * 2 + 1] / 65535;
  }
  const out = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nrm, 3), uv: new THREE.BufferAttribute(uv, 2), index: new THREE.BufferAttribute(idx, 1), role, tris: p.t, parts: p.parts };
  SHARED.set(k, out);
  return out;
}
function geometry(id, key) {
  const A = pieceAttrs(id, key), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', A.position); geo.setAttribute('normal', A.normal); geo.setAttribute('uv', A.uv); geo.setIndex(A.index);
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(A.role.length * 3), 3));
  geo.userData = { roles: A.role, parts: A.parts, tris: A.tris };
  geo.computeBoundingSphere();
  return geo;
}
/** colour = the role's swatch (paint / trim) or white, then mud toward the bottom (yBase = the mesh's height above ground) */
function colour(geo, paint, trim, mud, yBase = 0) {
  const { roles } = geo.userData, pos = geo.attributes.position.array, col = geo.attributes.color.array;
  for (let v = 0, i = 0; v < roles.length; v++, i += 3) {
    const r = roles[v], base = r === 1 ? paint : r === 2 ? trim : null;
    let c0 = base ? base[0] : 1, c1 = base ? base[1] : 1, c2 = base ? base[2] : 1;
    if (mud > 0) { const y = pos[i + 1] + yBase, k = Math.min(1, Math.max(0, (0.8 - y) / 0.6)) * mud * 0.85; c0 += (MUD[0] - c0) * k; c1 += (MUD[1] - c1) * k; c2 += (MUD[2] - c2) * k; }
    col[i] = c0; col[i + 1] = c1; col[i + 2] = c2;
  }
  geo.attributes.color.needsUpdate = true;
}

/** Build a model. */
export function buildModel(id, { paint, trim, mud = 0 } = {}) {
  const P = PACK.models[id], C = CONTRACT[id];
  if (!P || !C) throw new Error(`Vehicle Kit: no model "${id}"`);
  const row = CATALOG[id] || {};
  const root = new THREE.Group(); root.name = `vehicle ${id}`;
  const mat = vehicleMaterial(), meshes = [];
  const body = new THREE.Mesh(geometry(id, 'body'), mat); body.name = 'body'; body.castShadow = true; body.receiveShadow = true;
  const holder = new THREE.Group(); holder.name = 'frame'; root.add(holder); holder.add(body); meshes.push({ mesh: body, y: 0 });
  const wheels = [];
  for (const w of C.wheels) {
    const inst = P.scene.find(s => s.wheel === w.name);
    const mesh = new THREE.Mesh(geometry(id, inst.piece), mat); mesh.name = w.name; mesh.castShadow = true;
    const pivot = new THREE.Group(); pivot.name = w.name + ' pivot'; pivot.position.set(...w.at);
    const spin = new THREE.Group(); spin.name = w.name + ' spin';
    if (w.kind === 'spare') { spin.rotation.y = Math.PI / 2; } else if (w.side < 0) mesh.rotation.y = Math.PI;   // the outer face out on both sides
    spin.add(mesh); pivot.add(spin); holder.add(pivot);
    wheels.push({ ...w, pivot, spin }); meshes.push({ mesh, y: w.at[1] });
  }
  const movers = [];
  for (const m of C.movers) {
    const inst = P.scene.find(s => s.mover === m.name);
    if (!inst) { movers.push({ ...m, node: null }); continue; }
    const mesh = new THREE.Mesh(geometry(id, inst.piece), mat); mesh.name = m.name; mesh.castShadow = true;
    const pivot = new THREE.Group(); pivot.name = m.name + ' pivot'; pivot.position.set(...m.at);
    if (m.tilt) pivot.rotation.x = m.tilt;
    // H7: a fork's lower legs ride on their wheel's pivot (suspension + steering), placed relative to the wheel
    const onWheel = m.kind === 'fork_lower' && wheels.find(w => w.name === m.wheel);
    const onMover = m.on && movers.find(x => x.name === m.on && x.node);   // R9: rides on another moving part
    if (onWheel) { pivot.position.set(m.at[0] - onWheel.at[0], m.at[1] - onWheel.at[1], m.at[2] - onWheel.at[2]); onWheel.pivot.add(pivot); }
    else if (onMover) { pivot.position.set(m.at[0] - onMover.at[0], m.at[1] - onMover.at[1], m.at[2] - onMover.at[2]); onMover.node.add(pivot); }
    else holder.add(pivot);
    pivot.add(mesh); movers.push({ ...m, node: mesh, rest: m.axis ? new THREE.Vector3(...m.axis).normalize() : null }); meshes.push({ mesh, y: m.at[1] });
  }
  // H7: module marks — model-space meshes, hidden until setMarks shows them; one riding on a moving part hangs under it
  const marks = {};
  for (const mk of P.marks || []) {
    const mesh = new THREE.Mesh(geometry(id, mk.piece), mat); mesh.name = 'mark ' + mk.mark; mesh.visible = false; mesh.castShadow = true;
    const host = mk.on && movers.find(m => m.name === mk.on && m.node);
    if (host) { mesh.position.set(-host.at[0], -host.at[1], -host.at[2]); host.node.add(mesh); } else holder.add(mesh);
    marks[mk.mark] = mesh; meshes.push({ mesh, y: 0 });
  }
  root.userData = { id, kind: row.kind || (C.implement ? 'implement' : 'vehicle'), sockets: C.sockets, dims: C.dims, wheels, movers, marks, implement: C.implement, meshes, holder, roll: 0, look: {}, gait: gaitOf(C, movers) };
  setLook(root, { paint: paint || row.paint, trim: trim || row.trim, mud });
  return root;
}

export function setLook(model, { paint, trim, mud } = {}) {
  const L = model.userData.look;
  if (paint !== undefined) L.paint = paint; if (trim !== undefined) L.trim = trim; if (mud !== undefined) L.mud = mud;
  const p = hexOf(L.paint), t = hexOf(L.trim ?? L.paint);
  for (const { mesh, y } of model.userData.meshes) colour(mesh.geometry, p, t, L.mud || 0, y);
}

/** H7: the module marks a model has (contract order). */
export const markNames = id => (PACK.models[id]?.marks || []).map(m => m.mark);
/** H7: show exactly these module marks (unknown names are ignored) → the names now shown. */
export function setMarks(model, names = []) {
  const want = new Set(names), shown = [];
  for (const [k, mesh] of Object.entries(model.userData.marks || {})) { mesh.visible = want.has(k); if (mesh.visible) shown.push(k); }
  return shown;
}
/** H7: a motorbike's fork turned by the steering angle (about its raked axis; the lower legs turn with the wheel). */
function turnFork(m, steer) { if (m.rest) m.node.quaternion.setFromAxisAngle(m.rest, steer); }
/** H7: wheels moved up (+) / down (-) from rest by their suspension, in metres { wheel_r: 0.05 }: the wheel pivots and a
 *  swingarm riding on one follow (Drive Kit moves the pivots itself and calls this for the swingarm only). */
export function suspendModel(model, travel = {}, { wheels = true } = {}) {
  const U = model.userData;
  for (const w of U.wheels) if (wheels && travel[w.name] != null) w.pivot.position.y = w.at[1] + travel[w.name];
  for (const m of U.movers) {
    if (m.kind !== 'swingarm' || !m.node || travel[m.wheel] == null) continue;
    const w = U.wheels.find(x => x.name === m.wheel), L = Math.hypot(w.at[1] - m.at[1], w.at[2] - m.at[2]);
    const a0 = Math.atan2(w.at[1] - m.at[1], -(w.at[2] - m.at[2])), a1 = Math.asin(Math.max(-1, Math.min(1, (w.at[1] - m.at[1] + travel[m.wheel]) / L)));
    m.node.rotation.x = a1 - a0;   // the arm swings about its pivot so its back end follows the axle
  }
}

// ------------------------------------------------------------------ R9: walking legs
const angDown = (dz, dy) => Math.atan2(dz, -dy);   // a direction's angle from straight down, toward +z (the front)
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** the contract's gait with each leg's bones measured in its side plane (legs turn about x only, so a splayed leg keeps
 *  its splay and only its side-view lengths matter) */
function gaitOf(C, movers) {
  const G = C.gait; if (!G) return null;
  const by = n => movers.find(m => m.name === n);
  const legs = G.legs.map(L => {
    const th = by(L.thigh), sh = by(L.shin), ft = L.foot ? by(L.foot) : null, H = th.at, K = sh.at, A = L.ankle;
    const a1r = angDown(K[2] - H[2], K[1] - H[1]), a2r = angDown(A[2] - K[2], A[1] - K[1]), atr = angDown(A[2] - H[2], A[1] - H[1]);
    return { ...L, th, sh, ft, H, A, a1r, a2r, bend: Math.sign(wrap(a1r - atr)) || 1,
      L1: Math.hypot(K[1] - H[1], K[2] - H[2]), L2: Math.hypot(A[1] - K[1], A[2] - K[2]) };
  });
  return { ...G, legs, cycle: G.stride / G.duty };
}
function walkLegs(U, phase) {
  const G = U.gait, bob = G.bob * Math.cos(2 * phase);        // highest twice a stride, as each leg passes under the body
  U.holder.position.y = bob;
  for (const L of G.legs) {
    let p = (phase / (2 * Math.PI) + L.phase) % 1; if (p < 0) p += 1;
    let dz, lift = 0;
    if (p < G.duty) dz = G.stride * (0.5 - p / G.duty);         // stance: the foot planted, the body passing over it
    else { const t = (p - G.duty) / (1 - G.duty); dz = G.stride * (-0.5 + (1 - Math.cos(Math.PI * t)) / 2); lift = G.lift * Math.sin(Math.PI * t); }
    const Tz = L.A[2] + dz - L.H[2], Ty = L.A[1] + lift - (L.H[1] + bob);
    const d = Math.min(L.L1 + L.L2 - 1e-4, Math.max(Math.abs(L.L1 - L.L2) + 1e-4, Math.hypot(Tz, Ty)));
    const alpha = Math.acos(Math.max(-1, Math.min(1, (L.L1 * L.L1 + d * d - L.L2 * L.L2) / (2 * L.L1 * d))));
    const a1 = angDown(Tz, Ty) + L.bend * alpha, Kz = L.L1 * Math.sin(a1), Ky = -L.L1 * Math.cos(a1);
    const a2 = angDown(Tz - Kz, Ty - Ky);
    const t1 = -(a1 - L.a1r), t2 = -(a2 - L.a2r) - t1;            // about x: +angle swings a bone toward -z
    if (L.th.node) L.th.node.rotation.x = t1;
    if (L.sh.node) L.sh.node.rotation.x = t2;
    if (L.ft?.node) L.ft.node.rotation.x = -(t1 + t2) + (p >= G.duty ? -0.25 * Math.sin(Math.PI * (p - G.duty) / (1 - G.duty)) : 0);   // flat, toes up a little in the air
  }
}
/** R9: legs back to their rest pose, no bob. */
export function standModel(model) {
  const U = model.userData; if (!U.gait) return;
  U.holder.position.y = 0;
  for (const m of U.movers) if (m.kind === 'leg' && m.node) m.node.rotation.x = 0;
}
/** R9: where each gun / emitter fires from, in world space (turrets turned, the body's bob included). */
export function muzzlePoints(model) {
  const U = model.userData; model.updateMatrixWorld(true);
  return (U.sockets.muzzles || []).map(z => {
    const host = z.on && U.movers.find(m => m.name === z.on && m.node);
    return host ? host.node.localToWorld(new THREE.Vector3(z.at[0] - host.at[0], z.at[1] - host.at[1], z.at[2] - host.at[2])) : U.holder.localToWorld(new THREE.Vector3(...z.at));
  });
}

/** Wheels roll with distance, front wheels steer, implements lower, rotors spin; R9: turrets aim, legs walk. */
export function animateModel(model, { roll = 0, steer = 0, lowered = null, spin = 0, row = null, aim = null, walk = null } = {}) {
  const U = model.userData;
  for (const w of U.wheels) {
    if (w.fixed) continue;
    w.spin.rotation.x += roll / w.r;
    w.pivot.rotation.y = w.steer ? steer : 0;
  }
  for (const m of U.movers) {
    if (!m.node) continue;
    if (m.kind === 'steering_wheel') m.node.rotation.y = -steer * 6;
    else if (m.kind === 'fork') turnFork(m, steer);
    else if (m.kind === 'rotor' || m.kind === 'reel') m.node.rotation.x -= spin;
    else if (m.kind === 'prop') m.node.rotation.z += spin * 3;          // (Crownmarch R5: an airship's propellers turn about the length)
    else if (m.kind === 'turret' && aim != null) m.node.rotation.y = aim;                    // R9: turrets (and the walkers' torsos)
    else if (m.kind === 'spin') m.node.rotation[m.axis || 'y'] += spin * (m.rate ?? 1);       // R9: rotors, a radar dish
    // T6: a rowboat's oars — row = the stroke's phase (radians): swung out from trailing, sweeping, blade dipped on the pull
    else if (m.kind === 'oar' && row != null) { m.node.rotation.y = -m.side * (1.2 + 0.42 * Math.sin(row)); m.node.rotation.z = -m.side * (0.2 + 0.11 * Math.cos(row)); }   // blades dipped on the pull, lifted on the way back
  }
  if (lowered != null && U.implement) U.holder.position.y = (1 - lowered) * 0.35;
  if (walk != null && U.gait) walkLegs(U, walk);
}

export function modelStats(model) {
  let tris = 0, draws = 0, textured = true, meshes = 0;
  const shown = o => { for (let p = o; p && p !== model; p = p.parent) if (!p.visible) return false; return true; };
  model.traverse(o => { if (!o.isMesh || !shown(o)) return; meshes++; draws++; tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; const m = o.material; if (!m.map || !o.geometry.attributes.uv) textured = false; });
  return { tris, draws, textured, meshes };
}
export { modelSpec };
