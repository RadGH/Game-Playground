// Vehicle Kit — the three.js door. One painted atlas + one material for every vehicle; a model is one merged body mesh
// plus a mesh per wheel (spinning, the front ones steering) and per moving part (steering wheel, tiller rotor, reel).
//
//   import { buildModel, setLook, animateModel, vehicleMaterial, atlasTexture, CATALOG, PAINTS, modelStats } from '<playground>/vehiclekit/js/kit.js';
//   const m = buildModel('pickup', { paint: 'sage', trim: 'white', mud: 0 });   → THREE.Group (origin = footprint centre on the ground)
//   m.userData = { id, kind, sockets, dims, wheels, movers, implement }
//   setLook(m, { paint, trim, mud })          a swatch swap / mud (0..1) — rewrites vertex colours, never the picture
//   animateModel(m, { roll, steer, lowered, spin })   roll = metres travelled since last call (wheels turn by roll / r);
//                                             steer = front wheel angle (rad); lowered 0..1 (implements); spin = rotor turns
//   modelStats(m) → { tris, draws, textured, meshes }
// Paints: data/paints.json (id or '#rrggbb'). Sockets are in model metres (js/models.js header).
import * as THREE from 'three';
import { paintAtlas, ALPHA_CELLS } from './atlas.js';
import { createGeo } from './geo.js';
import { buildBody, buildWheel, buildMover } from './models.js';

async function fetchJson(url) {
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') { const { readFileSync } = await import('node:fs'); return JSON.parse(readFileSync(url, 'utf8')); }
  return (await fetch(url)).json();
}
export const CATALOG = await fetchJson(new URL('../data/vehicles.json', import.meta.url));
export const PAINTS = await fetchJson(new URL('../data/paints.json', import.meta.url));
export const ids = kind => Object.keys(CATALOG).filter(k => !k.startsWith('_') && (!kind || CATALOG[k].kind === kind));

let TEX = null, MAT = null;
/** The one atlas texture (code-painted; a Codex paint-over can be swapped in with setAtlasImage). */
export function atlasTexture() {
  if (TEX) return TEX;
  const A = paintAtlas(512);
  TEX = new THREE.DataTexture(A.data, A.size, A.size, THREE.RGBAFormat);
  TEX.colorSpace = THREE.SRGBColorSpace; TEX.magFilter = THREE.LinearFilter; TEX.minFilter = THREE.LinearMipmapLinearFilter;
  TEX.generateMipmaps = true; TEX.anisotropy = 4; TEX.needsUpdate = true; TEX.name = 'vehiclekit atlas';
  return TEX;
}
/** Swap the code-painted atlas for a painted picture (same 8 × 8 grid). */
export function setAtlasImage(image) { const t = new THREE.Texture(image); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.needsUpdate = true; vehicleMaterial().map = t; vehicleMaterial().needsUpdate = true; }
export function vehicleMaterial() {
  if (MAT) return MAT;
  MAT = new THREE.MeshLambertMaterial({ map: atlasTexture(), vertexColors: true, alphaTest: 0.5 });
  MAT.name = 'vehiclekit';
  MAT.userData.kind = 'vehicle';
  return MAT;
}
void ALPHA_CELLS;

const hexOf = c => { const h = PAINTS[c]?.hex || (typeof c === 'string' && c.startsWith('#') ? c : '#cccccc'); const col = new THREE.Color(h); col.convertSRGBToLinear(); return [col.r, col.g, col.b]; };
const MUD = (() => { const c = new THREE.Color('#6b5236'); c.convertSRGBToLinear(); return [c.r, c.g, c.b]; })();

function toGeometry(o) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(o.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(o.normal, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(o.uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(o.color.length), 3));
  geo.userData = { roles: o.role, tints: o.color, parts: o.parts, tris: o.tris };
  geo.computeBoundingSphere();
  return geo;
}
/** colour = role paint / trim / the part's own tint, then mud toward the bottom (yBase = the mesh's height above ground) */
function colour(geo, paint, trim, mud, yBase = 0) {
  const { roles, tints } = geo.userData, pos = geo.attributes.position.array, col = geo.attributes.color.array;
  for (let i = 0, v = 0; v < roles.length; v++, i += 3) {
    const r = roles[v], base = r === 1 ? paint : r === 2 ? trim : null;
    let c0 = base ? base[0] * tints[i] : tints[i], c1 = base ? base[1] * tints[i + 1] : tints[i + 1], c2 = base ? base[2] * tints[i + 2] : tints[i + 2];
    if (mud > 0) { const y = pos[i + 1] + yBase, k = Math.min(1, Math.max(0, (0.8 - y) / 0.6)) * mud * 0.85; c0 += (MUD[0] - c0) * k; c1 += (MUD[1] - c1) * k; c2 += (MUD[2] - c2) * k; }
    col[i] = c0; col[i + 1] = c1; col[i + 2] = c2;
  }
  geo.attributes.color.needsUpdate = true;
}

/** Build a model. */
export function buildModel(id, { paint, trim, mud = 0 } = {}) {
  const row = CATALOG[id] || {};
  const g = createGeo(), b = buildBody(id, g);
  const root = new THREE.Group(); root.name = `vehicle ${id}`;
  const mat = vehicleMaterial(), meshes = [];
  const body = new THREE.Mesh(toGeometry(g.out()), mat); body.name = 'body'; body.castShadow = true; body.receiveShadow = true;
  const holder = new THREE.Group(); holder.name = 'frame'; root.add(holder); holder.add(body); meshes.push({ mesh: body, y: 0 });
  const wheels = [];
  for (const w of b.wheels) {
    const gw = createGeo(); buildWheel(w.kind, w.r, w.width, gw);
    const mesh = new THREE.Mesh(toGeometry(gw.out()), mat); mesh.name = w.name; mesh.castShadow = true;
    const pivot = new THREE.Group(); pivot.name = w.name + ' pivot'; pivot.position.set(...w.at);
    const spin = new THREE.Group(); spin.name = w.name + ' spin';
    if (w.kind === 'spare') { spin.rotation.y = Math.PI / 2; } else if (w.side < 0) mesh.rotation.y = Math.PI;   // the outer face out on both sides
    spin.add(mesh); pivot.add(spin); holder.add(pivot);
    wheels.push({ ...w, pivot, spin }); meshes.push({ mesh, y: w.at[1] });
  }
  const movers = [];
  for (const m of b.movers) {
    const gm = createGeo(); buildMover(m, gm); const o = gm.out(); if (!o.tris) { movers.push({ ...m, node: null }); continue; }
    const mesh = new THREE.Mesh(toGeometry(o), mat); mesh.name = m.name;
    const pivot = new THREE.Group(); pivot.name = m.name + ' pivot'; pivot.position.set(...m.at);
    if (m.tilt) pivot.rotation.x = m.tilt;
    pivot.add(mesh); holder.add(pivot); movers.push({ ...m, node: mesh }); meshes.push({ mesh, y: m.at[1] });
  }
  root.userData = { id, kind: row.kind || (b.implement ? 'implement' : 'vehicle'), sockets: b.sockets, dims: b.dims, wheels, movers, implement: b.implement, meshes, holder, roll: 0, look: {} };
  setLook(root, { paint: paint || row.paint, trim: trim || row.trim, mud });
  return root;
}

export function setLook(model, { paint, trim, mud } = {}) {
  const L = model.userData.look;
  if (paint !== undefined) L.paint = paint; if (trim !== undefined) L.trim = trim; if (mud !== undefined) L.mud = mud;
  const p = hexOf(L.paint), t = hexOf(L.trim ?? L.paint);
  for (const { mesh, y } of model.userData.meshes) colour(mesh.geometry, p, t, L.mud || 0, y);
}

/** Wheels roll with distance, front wheels steer, implements lower, rotors spin. */
export function animateModel(model, { roll = 0, steer = 0, lowered = null, spin = 0 } = {}) {
  const U = model.userData;
  for (const w of U.wheels) {
    if (w.fixed) continue;
    w.spin.rotation.x += roll / w.r;
    w.pivot.rotation.y = w.steer ? steer : 0;
  }
  for (const m of U.movers) {
    if (!m.node) continue;
    if (m.kind === 'steering_wheel') m.node.rotation.y = -steer * 6;
    else if (m.kind === 'rotor' || m.kind === 'reel') m.node.rotation.x -= spin;
  }
  if (lowered != null && U.implement) U.holder.position.y = (1 - lowered) * 0.35;
}

export function modelStats(model) {
  let tris = 0, draws = 0, textured = true, meshes = 0;
  model.traverse(o => { if (!o.isMesh) return; meshes++; draws++; tris += o.geometry.attributes.position.count / 3; const m = o.material; if (!m.map || !o.geometry.attributes.uv) textured = false; });
  return { tris, draws, textured, meshes };
}
