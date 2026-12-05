// Planet Kit: the player's skyship — a code-built Blender model (tools/ship/ship_build.py) with one hand-painted texture
// (models/ship.png). Model space: metres, y up, the nose along +z, +x = the pilot's left, the origin on the ground between
// the four landing feet (feet at y = 0).
//   const { group, sockets, size, tris } = await loadShip({ quality: 'high' | 'low' });
//   group.userData.setFlame(main 0..1, lift 0..1)   // the rear plume and the four downward lift plumes (hidden at 0)
// Sockets (model metres): engines [{ at, dir }], lifts [{ at, dir }] × 4, feet [[x, y, z]] × 4, cockpit [x, y, z]
// (the pilot's eyes), hatch [x, y, z] (on the ground by the left-side hatch), bounds { min, max }.
//   group.userData.setGangway(u, fit)   // the hatch door and the telescoping gangway (js/gangway.js): u 0 shut … 1 open;
//                                       // fit = fitRamp(...) (its slope and slide; null = the default slope)
import * as THREE from 'three';
import { GANGWAY, gangwayPose, isDoorTriangle } from './gangway.js';

const BASE = new URL('../models/', import.meta.url);
const TYPES = { f32: Float32Array, u16: Uint16Array, u32: Uint32Array };

/** the ship's geometry from ship.json + ship.bin (no network, no textures: also used by the node tests) */
export function shipGeometry(json, buffer) {
  const take = (k) => { const L = json.layout[k]; return new TYPES[L.type](buffer, L.off, L.count * L.size); };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(take('position'), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(take('normal'), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(take('uv'), 2));
  g.setIndex(new THREE.BufferAttribute(take('index'), 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** one glowing plume: an open cone, bright at the nozzle and fading to nothing at its tip (additive, so dark = clear) */
function plume(radius, length, color, opacity) {
  const geo = new THREE.ConeGeometry(radius, length, 18, 4, true);
  geo.rotateX(Math.PI); geo.translate(0, -length / 2, 0);            // base at the nozzle (y = 0), tip along -y
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(color);
  for (let i = 0; i < pos.count; i++) {
    const t = 1 + pos.getY(i) / length;                              // 1 at the nozzle, 0 at the tip
    const k = Math.pow(Math.max(0, t), 1.6);
    col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 10; m.frustumCulled = false;
  return m;
}

/** a flame at a socket: an orange outer plume round a pale-blue core, pointing along the socket's dir */
function flame(socket, radius, length) {
  const g = new THREE.Group(); g.name = 'flame';
  g.add(plume(radius, length, 0xff8a3a, 0.75), plume(radius * 0.55, length * 0.6, 0xbfe8ff, 0.9));
  g.position.fromArray(socket.at);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3().fromArray(socket.dir).normalize());
  g.visible = false;
  return g;
}

/** the hull's index split in two: the painted hatch door's triangles and the rest */
function splitDoor(geometry) {
  const idx = geometry.index.array, P = geometry.attributes.position.array, hull = [], door = [];
  const v = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let t = 0; t < idx.length; t += 3) (isDoorTriangle(v(idx[t]), v(idx[t + 1]), v(idx[t + 2])) ? door : hull).push(idx[t], idx[t + 1], idx[t + 2]);
  const T = P.length / 3 > 65535 ? Uint32Array : Uint16Array;
  return { hull: new T(hull), door: new T(door) };
}

/** a rounded rectangle (width along local x, height along y, centred) */
function roundRect(w, h, r, path = new THREE.Shape()) {
  const x = -w / 2, y = -h / 2;
  path.moveTo(x + r, y); path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r); path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
  return path;
}

/** The hatch: the door (swings on its hinge), the dark doorway and its frame behind it, and the four gangway planks
 *  (stowed flat under the hatch step; they swing down and slide out). Poses come from js/gangway.js. */
function buildGangway(hullGeo, doorIndex, hullMat) {
  const G = GANGWAY, root = new THREE.Group(); root.name = 'gangway';
  // the door: the painted triangles about the hinge's vertical axis
  const doorGeo = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) doorGeo.setAttribute(k, hullGeo.attributes[k]);
  doorGeo.setIndex(new THREE.BufferAttribute(doorIndex, 1));
  const [hx, hz] = G.door.hinge;
  const doorPivot = new THREE.Group(); doorPivot.name = 'hatch door'; doorPivot.position.set(hx, 0, hz);
  const door = new THREE.Mesh(doorGeo, hullMat); door.position.set(-hx, 0, -hz); door.castShadow = true;
  // its back (the builder dropped the face hidden in the hull): a plain plate
  const trim = new THREE.MeshStandardMaterial({ color: 0x6d5a3f, roughness: 0.65, metalness: 0.35 });
  const D = G.doorway, dw = D.z[1] - D.z[0], dh = D.y[1] - D.y[0], dyc = (D.y[0] + D.y[1]) / 2, dzc = (D.z[0] + D.z[1]) / 2;
  const back = new THREE.Mesh(new THREE.ShapeGeometry(roundRect(dw - 0.04, dh - 0.04, D.r)), trim);
  back.rotation.y = -Math.PI / 2; back.position.set(1.6 - hx, dyc, dzc - hz);
  doorPivot.add(door, back);
  // the doorway: dark inside (a warm glow low down), in a frame deep enough to meet the curved hull
  const dg = new THREE.ShapeGeometry(roundRect(dw, dh, D.r), 6), col = [], dp = dg.attributes.position;
  for (let i = 0; i < dp.count; i++) { const t = (dp.getY(i) + dh / 2) / dh; col.push(0.16 - 0.1 * t, 0.11 - 0.075 * t, 0.07 - 0.05 * t); }
  dg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const doorway = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ vertexColors: true }));
  doorway.name = 'doorway'; doorway.rotation.y = Math.PI / 2; doorway.position.set(D.x, dyc, dzc);
  const ring = roundRect(dw + 0.14, dh + 0.14, D.r + 0.07); ring.holes.push(roundRect(dw, dh, D.r, new THREE.Path()));
  const fg = new THREE.ExtrudeGeometry(ring, { depth: 0.3, bevelEnabled: false, curveSegments: 6 });
  const frame = new THREE.Mesh(fg, trim); frame.name = 'door frame';
  frame.rotation.y = Math.PI / 2; frame.position.set(D.x + 0.035 - 0.3, dyc, dzc);
  // the planks: plank k lies under plank k−1 (its top 5 cm lower), a little narrower, sliding out along it
  const steel = new THREE.MeshStandardMaterial({ color: 0xa3a49c, roughness: 0.6, metalness: 0.15 });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0x8a8b84, roughness: 0.65, metalness: 0.15 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc19650, roughness: 0.45, metalness: 0.3 });
  const pivot = new THREE.Group(); pivot.name = 'gangway planks'; pivot.position.fromArray(G.pivot);
  const planks = [];
  for (let k = 0; k < G.planks; k++) {
    const w = G.width - G.narrow * k, p = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(G.len, G.thick, w), k % 2 ? steelDark : steel);
    slab.position.set(G.len / 2, -G.thick / 2, 0); slab.castShadow = true; slab.receiveShadow = true; p.add(slab);
    // brass edge strips along both sides (inside the plank's own top: the walking surface stays the slab's top)
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(G.len, G.thick * 0.6, 0.04), brass); e.position.set(G.len / 2, -G.thick / 2, s * (w / 2 - 0.02 + 0.001)); p.add(e); }
    p.position.y = -G.thick * k;
    pivot.add(p); planks.push(p);
  }
  root.add(doorPivot, doorway, frame, pivot);
  doorway.visible = frame.visible = false;
  function set(u, fit) {
    const P = gangwayPose(u, fit);
    doorPivot.rotation.y = P.door;
    doorway.visible = frame.visible = P.door > 0.01;
    pivot.rotation.z = P.theta;
    for (let k = 0; k < planks.length; k++) planks[k].position.x = k * P.st;
    root.updateMatrixWorld(true);
    return P;
  }
  set(0, null);
  return { group: root, set, door: doorPivot, planks, pivot, doorway };
}

/** build the ship from its data; texture is optional (the node tests have none) */
export function shipFromData(json, buffer, texture = null) {
  const geometry = shipGeometry(json, buffer);
  const material = new THREE.MeshStandardMaterial({ map: texture, color: texture ? 0xffffff : 0xd8cfb8, roughness: 0.7, metalness: 0.2 });
  material.name = 'ship';
  // the painted hatch door (its own triangles, cut out of the hull) becomes a mesh of its own that swings open
  const { hull: hullIndex, door: doorIndex } = splitDoor(geometry);
  geometry.setIndex(new THREE.BufferAttribute(hullIndex, 1));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'ship hull'; mesh.castShadow = true; mesh.receiveShadow = true;
  const group = new THREE.Group(); group.name = 'ship'; group.add(mesh);
  const gw = buildGangway(geometry, doorIndex, material);
  group.add(gw.group);
  /** the hatch door and gangway: u 0 shut … 1 open; fit from js/gangway.js fitRamp (null: the default slope) */
  group.userData.setGangway = (u = 0, fit = null) => gw.set(u, fit);
  const S = json.sockets;
  const mains = S.engines.map(e => flame(e, (e.r || 1) * 0.85, 4.5));
  const lifts = S.lifts.map(l => flame(l, (l.r || 0.4) * 0.85, 2.2));
  for (const f of [...mains, ...lifts]) group.add(f);
  /** main and lift: 0..1 (0 hides the plume); a plume grows longer and a little wider with its throttle */
  group.userData.setFlame = (main = 0, lift = 0) => {
    for (const [list, v] of [[mains, main], [lifts, lift]]) {
      const t = Math.min(1, Math.max(0, v));
      for (const f of list) { f.visible = t > 0.001; const w = 0.55 + 0.45 * t; f.scale.set(w, 0.25 + 0.75 * t, w); }
    }
  };
  group.userData.ship = { mesh, flames: { main: mains, lift: lifts }, gangway: gw };
  return { group, sockets: S, size: json.size, tris: json.tris };
}

/** fetch the model + its painted texture; quality 'low' takes the half-size texture */
export async function loadShip({ quality = 'high' } = {}) {
  const json = await (await fetch(new URL('ship.json', BASE))).json();
  const [buffer, texture] = await Promise.all([
    fetch(new URL(json.bin, BASE)).then(r => r.arrayBuffer()),
    new THREE.TextureLoader().loadAsync(new URL(quality === 'low' ? json.textureLow : json.texture, BASE).href),
  ]);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = quality === 'low' ? 2 : 8;
  return shipFromData(json, buffer, texture);
}
