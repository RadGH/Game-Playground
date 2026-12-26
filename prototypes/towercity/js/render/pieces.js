// Tower City — a piece's 3D model, built from its cells (4 m x 3.6 m storeys, 14 m deep) in the piece's own frame (its
// centre of mass at the origin). Solid kinds are boxes wearing their painted fronts; open kinds (garden floors, water
// tanks, trusses, outriggers, the damper) are slabs, columns and what stands between them, so you can see what they are.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const DEPTH = 14, BASE_DEPTH = 18;

/** A box whose UVs count storey cells (4 m across, 3.6 m up, 4 m deep), so a painted cell repeats without stretching.
 *  Groups: 0 +x, 1 -x, 2 top, 3 bottom, 4 front (+z), 5 back. */
export function cellBox(w, h, d, cw = 4, ch = 3.6) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, pos = g.attributes.position, nrm = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const x = pos.getX(i) + w / 2, y = pos.getY(i) + h / 2, z = pos.getZ(i) + d / 2, nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
    if (nx > 0.5) uv.setXY(i, (nrm.getX(i) > 0 ? d - z : z) / cw, y / ch);
    else if (ny > 0.5) uv.setXY(i, x / cw, z / cw);
    else uv.setXY(i, (nrm.getZ(i) > 0 ? x : w - x) / cw, y / ch);
  }
  return g;
}

/** Materials shared by every piece (one set per look), made once. */
export function pieceMaterials(T) {
  const std = (t, extra = {}) => new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, emissiveMap: t.emissiveMap, emissive: t.emissiveMap ? 0xffffff : 0x000000, emissiveIntensity: 0, roughness: 1, metalness: 0, ...extra });
  const M = {
    home: T.home.map(t => std(t)), homeGreen: T.homeGreen.map(t => std(t)), office: T.office.map(t => std(t, { metalness: 0.35, roughness: 0.6, envMapIntensity: 1.6 })), shop: T.shop.map(t => std(t)),
    concrete: std(T.concrete), concreteDark: std(T.concreteDark), core: std(T.core), power: std(T.power),
    steel: std(T.steel, { metalness: 0.45, roughness: 0.65 }), steelGrey: std(T.steelGrey, { metalness: 0.55, roughness: 0.5 }), tank: std(T.tank, { metalness: 0.5, roughness: 0.45 }),
    roof: std(T.roof), grass: std(T.grass), deck: std(T.deck), stone: std(T.stone),
    leaves: new THREE.MeshStandardMaterial({ map: T.leaves, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fc4d6, metalness: 0.2, roughness: 0.08, transparent: true, opacity: 0.28, depthWrite: false }),
  };
  M.lit = [];                                                      // everything with lit windows: its glow follows the hour
  for (const k of ['home', 'homeGreen', 'office', 'shop']) M.lit.push(...M[k]);
  M.lit.push(M.core, M.power);
  return M;
}

const FACE = (front, side = front, top, bottom) => [side, side, top, bottom, front, front];

/** A box's six faces regrouped by material: faces wearing the same material become one group (one draw, not six). */
function regroup(geo, mats) {
  const idx = geo.index.array, uniq = [...new Set(mats)], out = [], groups = [];
  for (const m of uniq) { const start = out.length; geo.groups.forEach((g, i) => { if (mats[i] === m) for (let k = g.start; k < g.start + g.count; k++) out.push(idx[k]); }); groups.push({ start, count: out.length - start, materialIndex: groups.length }); }
  geo.setIndex(out); geo.clearGroups(); for (const g of groups) geo.addGroup(g.start, g.count, g.materialIndex);
  return { geo, mats: uniq };
}
/** Every part of a piece that wears one material merged into one mesh (a garden floor was 20 draws, now 4). */
function compact(group) {
  const buckets = new Map();
  for (const m of [...group.children]) { if (Array.isArray(m.material) || !m.isMesh) continue; m.updateMatrix(); const b = buckets.get(m.material) || []; b.push(m); buckets.set(m.material, b); }
  for (const [mat, list] of buckets) {
    if (list.length < 2) continue;
    const geos = list.map(m => { let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrix); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; });
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    for (const m of list) group.remove(m);
    const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  }
  return group;
}

/** Build the model of a piece. info: { kind, base?, boxes (sim boxes), w, h, variant (0..), upgrades: Set } */
export function buildPiece(info, M) {
  const group = new THREE.Group(), k = info.kind, v = info.variant || 0, add = (geo, mat, x = 0, y = 0, z = 0) => { if (Array.isArray(mat)) { const r = regroup(geo, mat); geo = r.geo; mat = r.mats; } const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; group.add(m); return m; };
  const box = (q, mats, d = DEPTH) => { const r = regroup(cellBox(q.hx * 2 - 0.04, q.hy * 2 - 0.02, d), mats); return add(r.geo, r.mats, q.ox, q.oy, 0); };
  if (info.base) {
    const mat = k.endsWith('ruin') ? M.stone : k.endsWith('pier') ? M.deck : M.concreteDark;
    for (const q of info.boxes) box(q, FACE(mat, mat, k.endsWith('pier') ? M.deck : M.roof, M.concreteDark), BASE_DEPTH);
    return compact(group);
  }
  const slabTop = 0.35, slabBot = 0.45;
  const openStorey = (q, inner) => {
    // floor slab, roof slab, corner columns; inner(x, y0, w) dresses each cell
    add(cellBox(q.hx * 2 - 0.04, slabBot, DEPTH), FACE(M.concrete, M.concrete, M.grass, M.concrete), q.ox, q.oy - q.hy + slabBot / 2);
    add(cellBox(q.hx * 2 - 0.04, slabTop, DEPTH), FACE(M.concrete, M.concrete, M.roof, M.concrete), q.ox, q.oy + q.hy - slabTop / 2);
    const n = Math.round(q.hx * 2 / 4);
    for (let i = 0; i <= n; i++) for (const z of [-DEPTH / 2 + 0.3, DEPTH / 2 - 0.3]) add(cellBox(0.4, q.hy * 2 - slabTop - slabBot, 0.4), M.concrete, q.ox - q.hx + 0.2 + i * (q.hx * 2 - 0.4) / Math.max(1, n), q.oy + (slabBot - slabTop) / 2, z);
    for (let i = 0; i < n; i++) inner(q.ox - q.hx + i * 4 + 2, q.oy - q.hy + slabBot, q.hy * 2 - slabBot - slabTop);
  };
  if (k === 'garden') {
    for (const q of info.boxes) openStorey(q, (x, y0, h) => {
      for (const [dx, dz, s] of [[-1, -4, 1.4], [1.1, 0.5, 1.2], [-0.6, 4.2, 1.3], [1.2, -2.6, 0.9]]) {
        add(new THREE.CylinderGeometry(0.75, 0.6, 0.6, 10), M.concreteDark, x + dx, y0 + 0.3, dz);
        const c = add(new THREE.IcosahedronGeometry(s, 1), M.leaves, x + dx, y0 + 0.6 + s * 0.8, dz); c.scale.y = 0.85;
      }
      add(new THREE.BoxGeometry(3.9, 1.05, 0.06), M.glass, x, y0 + 0.55, DEPTH / 2 - 0.1);
    });
  } else if (k === 'tank') {
    for (const q of info.boxes) openStorey(q, (x, y0, h) => {
      add(new THREE.CylinderGeometry(1.65, 1.65, h - 0.4, 24, 1), M.tank, x, y0 + (h - 0.4) / 2 + 0.1, 0);
      add(new THREE.CylinderGeometry(1.75, 1.75, 0.18, 24), M.steelGrey, x, y0 + h - 0.25, 0);
      for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.5, 0.05, 0.05), M.steelGrey, x + 1.85, y0 + 0.3 + i * 0.45, 1.2);
    });
  } else if (k === 'truss' || k === 'outrigger') {
    for (const q of info.boxes) {
      const w = q.hx * 2 - 0.04, h = q.hy * 2, n = Math.round(w / 4), mat = M.steel;
      for (const z of [-DEPTH / 2 + 0.5, DEPTH / 2 - 0.5]) {
        add(cellBox(w, 0.55, 0.6), mat, q.ox, q.oy - q.hy + 0.275, z); add(cellBox(w, 0.55, 0.6), mat, q.ox, q.oy + q.hy - 0.275, z);
        for (let i = 0; i <= n; i++) add(cellBox(0.45, h - 1.1, 0.5), mat, q.ox - w / 2 + 0.22 + i * (w - 0.44) / n, q.oy, z);
        for (let i = 0; i < n; i++) for (const sgn of [1, -1]) { const len = Math.sqrt(16 + (h - 1.1) ** 2), m = add(cellBox(len, 0.32, 0.4), mat, q.ox - w / 2 + 2 + i * 4, q.oy, z); m.rotation.z = sgn * Math.atan2(h - 1.1, 4); }
      }
      add(cellBox(w, 0.25, DEPTH - 1), M.steelGrey, q.ox, q.oy - q.hy + 0.15, 0);   // deck plate
      add(cellBox(w, 0.25, DEPTH - 1), M.steelGrey, q.ox, q.oy + q.hy - 0.15, 0);
    }
  } else if (k === 'damper') {
    for (const q of info.boxes) openStorey(q, (x, y0, h) => {
      const ball = add(new THREE.SphereGeometry(1.25, 24, 16), M.steelGrey, x, y0 + 1.35, 0);
      for (const dz of [-0.8, 0.8]) add(new THREE.CylinderGeometry(0.05, 0.05, h - 2.4, 6), M.steelGrey, x, y0 + h - (h - 2.4) / 2, dz);
      add(new THREE.BoxGeometry(3.9, h - 0.1, 0.06), M.glass, x, y0 + (h - 0.1) / 2, DEPTH / 2 - 0.1);
      group.userData.ball = ball;
    });
  } else {
    const front = k === 'office' || k === 'cantilever' || k === 'stepped' ? M.office[v % 2] : k === 'shop' ? M.shop[v % 3] : k === 'power' ? M.power : k === 'core' ? M.core : k === 'plinth' ? M.concrete
      : info.green ? M.homeGreen[v % 4] : M.home[v % 4];
    const side = k === 'office' || k === 'cantilever' || k === 'stepped' ? front : k === 'shop' ? M.home[(v + 2) % 4] : front;
    for (const q of info.boxes) box(q, FACE(front, side, M.roof, M.concrete));
  }
  return compact(group);
}

/** A sign board with words on it (merged parts get one): a canvas picture on a thin box. */
export function signBoard(text, { w = 7, h = 1.1, bg = '#1d2229', fg = '#ffd27a', glow = true } = {}) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(6, 6, c.width - 12, c.height - 12);
  g.fillStyle = fg; g.font = `600 ${Math.round(c.height * 0.56)}px 'Barlow Condensed', 'Arial Narrow', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text.toUpperCase(), c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: glow ? t : null, emissive: glow ? 0xffffff : 0, emissiveIntensity: glow ? 0.6 : 0, roughness: 0.6 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.15), m); mesh.castShadow = true;
  return mesh;
}
