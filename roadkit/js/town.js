// Road Kit review page — simple buildings along the town's streets, for scale and context (the real town pieces live in
// the House Kit; this is only a backdrop): houses with gable roofs on the residential streets, two- to four-storey
// shops near the middle. Facades and roofs painted in code; lit windows at night. Never on a road, a sidewalk or
// another building.
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { texture } from './meshes.js';
import { paintFacade, paintFacadeNight, paintRoofing, rng } from './paint.js';

export function buildTown(THREE, net, { groundAt, seed = 9, centre, radius = 500 } = {}) {
  const rand = rng(seed);
  const edges = net.edges();
  // keep-out: every road's full width plus a margin, sampled
  const cell = 8, block = new Map();
  const key = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell);
  for (const e of edges) {
    const r = e.sec.half + 2.5;
    for (const p of e.pts) {
      for (let dx = -r; dx <= r; dx += cell / 2) for (let dz = -r; dz <= r; dz += cell / 2) if (dx * dx + dz * dz <= r * r) block.set(key(p.x + dx, p.z + dz), 1);
    }
  }
  for (const n of net.nodes()) if (n.legs >= 3 || n.type === 'roundabout') { const r = (n.r || 0) + 30; for (let dx = -r; dx <= r; dx += 4) for (let dz = -r; dz <= r; dz += 4) if (dx * dx + dz * dz <= r * r) block.set(key(n.x + dx, n.z + dz), 1); }
  const free = (cx, cz, hw, hd, h) => {
    const c = Math.cos(h), s = Math.sin(h);
    for (let a = -hw; a <= hw; a += 3) for (let b = -hd; b <= hd; b += 3) { const x = cx + c * b - s * a, z = cz + s * b + c * a; if (block.get(key(x, z))) return false; }
    return true;
  };
  const claim = (cx, cz, hw, hd, h) => { const c = Math.cos(h), s = Math.sin(h); for (let a = -hw - 1; a <= hw + 1; a += 2) for (let b = -hd - 1; b <= hd + 1; b += 2) block.set(key(cx + c * b - s * a, cz + s * b + c * a), 1); };
  const walls = [], shops = [], roofs = [], flat = [];
  const place = (geo, x, y, z, yaw) => { geo.rotateY(yaw); geo.translate(x, y, z); return geo; };
  for (const e of edges) {
    if (!e.sec.sidewalk) continue;
    const mid = e.pts[Math.floor(e.pts.length / 2)];
    if (Math.hypot(mid.x - centre.x, mid.z - centre.z) > radius) continue;
    const core = e.kind === 'boulevard' || e.kind === 'avenue' || e.kind === 'oneway' || e.kind === 'collector';
    for (const side of [1, -1]) {
      let s = 10 + rand() * 6;
      while (s < e.length - 10) {
        const p = net.pointAt(e, s);
        const w = core ? 14 + rand() * 10 : 11 + rand() * 5, d = core ? 16 + rand() * 8 : 10 + rand() * 4;
        const set = e.sec.half + (core ? 0.6 : 4 + rand() * 3) + d / 2;
        const cx = p.x - Math.sin(p.heading) * set * side, cz = p.z + Math.cos(p.heading) * set * side;
        const facing = p.heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2);   // the front faces the street
        if (free(cx, cz, w / 2, d / 2, facing)) {
          claim(cx, cz, w / 2, d / 2, facing);
          const gy = Math.min(groundAt(cx, cz), p.y + 0.15);
          const yaw = Math.PI / 2 - facing;
          if (core) {
            const floors = 2 + Math.floor(rand() * 3), H = floors * 3.6 + 0.6;
            const g = boxUV(THREE, w, H, d, 4, 3.6); place(g, cx, gy + H / 2 - 0.4, cz, yaw); shops.push(tint(THREE, g, rand));
            const top = new THREE.BoxGeometry(w + 0.3, 0.5, d + 0.3); place(top, cx, gy + H - 0.4 + 0.25, cz, yaw); flat.push(top);
          } else {
            const floors = rand() < 0.35 ? 2 : 1, H = floors * 3.1 + 0.5;
            const g = boxUV(THREE, w, H, d, 4, 3.1); place(g, cx, gy + H / 2 - 0.4, cz, yaw); walls.push(tint(THREE, g, rand));
            const r = gable(THREE, w + 0.8, d + 0.8, 2.2 + rand() * 1.2); place(r, cx, gy + H - 0.4, cz, yaw); roofs.push(r);
          }
        }
        s += w + 3 + rand() * 6;
      }
    }
  }
  const group = new THREE.Group(); group.name = 'town';
  const facadeMat = (k, opts) => new THREE.MeshStandardMaterial({ map: texture(THREE, k, 128, 128, (x, w, h) => paintFacade(x, w, h, opts)), emissiveMap: texture(THREE, k + '-n', 128, 128, paintFacadeNight), emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: 0.85 });
  const mats = {
    house: facadeMat('rk-house', { wall: '#d8cdb8', trim: '#f3efe6', seed: 401 }),
    shop: facadeMat('rk-shop', { wall: '#a8664c', trim: '#ddd3c2', seed: 402, brick: true }),
    roof: new THREE.MeshStandardMaterial({ map: texture(THREE, 'rk-roof', 128, 128, paintRoofing), roughness: 0.9, side: THREE.DoubleSide }),
    flat: new THREE.MeshStandardMaterial({ color: 0x6b6862, roughness: 0.95 }),
  };
  const add = (list, mat, name) => { if (!list.length) return; const g = mergeGeometries(list.map(x => x.index ? x.toNonIndexed() : x).map(clean), false); const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = m.receiveShadow = true; group.add(m); };
  add(walls, mats.house, 'houses'); add(shops, mats.shop, 'shops'); add(roofs, mats.roof, 'roofs'); add(flat, mats.flat, 'flat-roofs');
  return {
    group, count: walls.length + shops.length,
    setNight(f) { mats.house.emissiveIntensity = f * 0.9; mats.shop.emissiveIntensity = f * 1.0; },
  };
}
function clean(g) {
  if (!g.attributes.color) { const c = new Float32Array(g.attributes.position.count * 3).fill(1); g.setAttribute('color', new g.attributes.position.constructor(c, 3)); }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
/** A box whose side UVs repeat one window bay (bw) × one storey (bh); roof / floor faces get a plain spot. */
function boxUV(THREE, w, h, d, bw, bh) {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(ny) > 0.5) { uv.setXY(i, 0.02, 0.02); continue; }
    const u = Math.abs(nx) > 0.5 ? z : x;
    uv.setXY(i, (u + w) / bw, (y + h / 2) / bh);
  }
  return g;
}
function gable(THREE, w, d, rise) {
  // a ridge along the width (w), eaves on the long sides; two slopes + two gable ends
  const hw = w / 2, hd = d / 2;
  const v = [
    [-hw, 0, -hd], [hw, 0, -hd], [hw, rise, 0], [-hw, rise, 0],     // back slope
    [hw, 0, hd], [-hw, 0, hd], [-hw, rise, 0], [hw, rise, 0],       // front slope
  ];
  const pos = [], uv = [];
  const quad = (a, b, c, dd) => { for (const q of [a, b, c, a, c, dd]) pos.push(...v[q]); uv.push(0, 0, w / 4, 0, w / 4, 1.5, 0, 0, w / 4, 1.5, 0, 1.5); };
  quad(0, 3, 2, 1); quad(4, 7, 6, 5);
  // gable ends
  pos.push(-hw, 0, hd, -hw, rise, 0, -hw, 0, -hd, hw, 0, -hd, hw, rise, 0, hw, 0, hd);
  uv.push(0, 0, 0.5, 1, 1, 0, 0, 0, 0.5, 1, 1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
function tint(THREE, g, rand) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  const k = 0.78 + rand() * 0.3, hue = rand();
  const col = new THREE.Color().setHSL(0.08 + hue * 0.08, 0.15 + rand() * 0.2, 0.5).multiplyScalar(k * 1.6);
  for (let i = 0; i < n; i++) { c[i * 3] = Math.min(1.2, col.r); c[i * 3 + 1] = Math.min(1.2, col.g); c[i * 3 + 2] = Math.min(1.2, col.b); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
