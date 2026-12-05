// Planet Kit: the player's skyship — a code-built Blender model (tools/ship/ship_build.py) with one hand-painted texture
// (models/ship.png). Model space: metres, y up, the nose along +z, +x = the pilot's left, the origin on the ground between
// the four landing feet (feet at y = 0).
//   const { group, sockets, size, tris } = await loadShip({ quality: 'high' | 'low' });
//   group.userData.setFlame(main 0..1, lift 0..1)   // the rear plume and the four downward lift plumes (hidden at 0)
// Sockets (model metres): engines [{ at, dir }], lifts [{ at, dir }] × 4, feet [[x, y, z]] × 4, cockpit [x, y, z]
// (the pilot's eyes), hatch [x, y, z] (on the ground by the left-side hatch), bounds { min, max }.
import * as THREE from 'three';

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

/** build the ship from its data; texture is optional (the node tests have none) */
export function shipFromData(json, buffer, texture = null) {
  const geometry = shipGeometry(json, buffer);
  const material = new THREE.MeshStandardMaterial({ map: texture, color: texture ? 0xffffff : 0xd8cfb8, roughness: 0.7, metalness: 0.2 });
  material.name = 'ship';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'ship hull'; mesh.castShadow = true; mesh.receiveShadow = true;
  const group = new THREE.Group(); group.name = 'ship'; group.add(mesh);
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
  group.userData.ship = { mesh, flames: { main: mains, lift: lifts } };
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
