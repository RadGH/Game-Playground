// Road Kit review page — the town along the demo's streets (R6): suburban houses (lap siding, shuttered windows, a
// porch, an attached garage and its driveway, a shingled gable roof, a chimney), main-street buildings at the sidewalk
// (storefronts, lettered sign bands, striped awnings, brick or stucco upper floors, cornices) and strip shops behind
// their parking lots. Everything is painted in code on one atlas (paint.js paintTownAtlas) with a lit-window twin for
// night; one mesh, one material. Never on a road, a sidewalk or another building.
import { texture } from './meshes.js';
import { paintTownAtlas, rng } from './paint.js';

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
  const B = createBuf(THREE);
  let houses = 0, shopsN = 0, lots = 0;
  for (const e of edges) {
    if (!e.sec.sidewalk) continue;
    const mid = e.pts[Math.floor(e.pts.length / 2)];
    if (Math.hypot(mid.x - centre.x, mid.z - centre.z) > radius) continue;
    const core = e.kind === 'boulevard' || e.kind === 'avenue' || e.kind === 'oneway' || e.kind === 'collector';
    for (const side of [1, -1]) {
      let s = 10 + rand() * 6;
      while (s < e.length - 10) {
        const p = net.pointAt(e, s);
        const strip = core && rand() < 0.3;
        const w = strip ? 30 + rand() * 12 : core ? 12 + rand() * 10 : 12 + rand() * 4, d = strip ? 18 : core ? 16 + rand() * 8 : 9 + rand() * 3;
        const yard = strip ? 26 : core ? 0.6 : 7 + rand() * 4;               // a parking lot / the sidewalk / a front lawn
        const set = e.sec.half + yard + d / 2;
        const cx = p.x - Math.sin(p.heading) * set * side, cz = p.z + Math.cos(p.heading) * set * side;
        const facing = p.heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2);   // the front faces the street
        // the yard / lot in front must be clear too, up to 4 m short of the road's edge (the keep-out margin)
        const yd = Math.max(0, yard - 4), fx = cx + Math.cos(facing) * (d / 2 + yd / 2), fz = cz + Math.sin(facing) * (d / 2 + yd / 2);
        if (free(cx, cz, w / 2, d / 2, facing) && (yd < 1 || free(fx, fz, w / 2, yd / 2, facing))) {
          claim(cx, cz, w / 2, d / 2, facing); if (yd >= 1) claim(fx, fz, w / 2, yd / 2, facing);
          const gy = Math.min(groundAt(cx, cz), p.y + 0.15);
          const yaw = Math.PI / 2 - facing;
          B.begin(cx, gy, cz, yaw);
          if (strip) { stripMall(B, rand, w, d, yard); shopsN++; lots++; }
          else if (core) { mainStreet(B, rand, w, d); shopsN++; }
          else { house(B, rand, w, d, yard); houses++; }
          B.end();
        }
        s += w + (core ? 0.5 : 4) + rand() * (core ? 3 : 6);
      }
    }
  }
  const group = new THREE.Group(); group.name = 'town';
  const atlas = texture(THREE, 'rk-town-atlas', 1024, 1024, (c, w, h) => paintTownAtlas(c, w, h), { repeat: false, aniso: 8 });
  const lit = texture(THREE, 'rk-town-night', 1024, 1024, (c, w, h) => paintTownAtlas(c, w, h, { night: true }), { repeat: false, aniso: 8 });
  const mat = new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: lit, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const m = new THREE.Mesh(B.geometry(), mat); m.name = 'buildings'; m.castShadow = m.receiveShadow = true; group.add(m);
  return {
    group, count: houses + shopsN, houses, shops: shopsN, lots,
    setNight(f) { mat.emissiveIntensity = f * 0.95; },
  };
}

// ---------------------------------------------------------------------------------------------------- the pieces
const CELLS = { siding: [0, 0], brick: [1, 0], stucco: [2, 0], shingle: [3, 0], window: [0, 1], door: [1, 1], garage: [2, 1], store: [3, 1], awning: [0, 2], sign0: [1, 2], sign1: [2, 2], sign2: [3, 2], sign3: [0, 3], upper: [1, 3], lot: [2, 3], concrete: [3, 3] };
const SIDING = ['#f2f1ec', '#f2f1ec', '#e4dcc8', '#c9d2d8', '#b8c4b0', '#efe3b8', '#d6d4cf', '#9fb0bf', '#e8d6c4'];
const ROOFS = ['#4a4a4c', '#5a524c', '#3a3b3e', '#6b6259', '#2f3134'];
const BRICK = ['#ffffff', '#e8d2c4', '#c9a090', '#f2e8dc'];
/** One buffer for the whole town: textured quads in each building's own frame (x along the street, z toward it). */
function createBuf(THREE) {
  const pos = [], uv = [], col = [];
  let M = null; const V = new THREE.Vector3(), C = new THREE.Color();
  const api = {
    begin(x, y, z, yaw) { M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z); },
    end() { M = null; },
    /** a quad from corner o along unit ux (w) and uy (h), the cell tiled every tw × th metres (0 = stretched) */
    quad(o, ux, uy, w, h, cell, color = '#ffffff', tw = 0, th = 0) {
      const [ci, cj] = CELLS[cell], pad = 6 / 1024;
      const U0 = ci / 4 + pad, U1 = (ci + 1) / 4 - pad, V1 = 1 - cj / 4 - pad, V0 = 1 - (cj + 1) / 4 + pad;
      C.set(color);
      const nx = tw ? Math.max(1, Math.ceil(w / tw - 0.01)) : 1, ny = th ? Math.max(1, Math.ceil(h / th - 0.01)) : 1;
      const sw = tw || w, sh = th || h;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const a0 = i * sw, a1 = Math.min(w, (i + 1) * sw), b0 = j * sh, b1 = Math.min(h, (j + 1) * sh);
        const u1 = U0 + (U1 - U0) * ((a1 - a0) / sw), v1 = V0 + (V1 - V0) * ((b1 - b0) / sh);
        const P = (a, b) => { V.set(o[0] + ux[0] * a + uy[0] * b, o[1] + ux[1] * a + uy[1] * b, o[2] + ux[2] * a + uy[2] * b).applyMatrix4(M); return [V.x, V.y, V.z]; };
        const q = [[P(a0, b0), U0, V0], [P(a1, b0), u1, V0], [P(a1, b1), u1, v1], [P(a0, b1), U0, v1]];
        for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k][0]); uv.push(q[k][1], q[k][2]); col.push(C.r, C.g, C.b); }
      }
    },
    /** an upright wall facing local direction n = 'f' (+z) | 'b' | 'r' (+x) | 'l', its middle at (cx, y0, cz) */
    wall(face, cx, cz, w, y0, h, cell, color, tw = 2, th = 2) {
      const D = { f: [[1, 0, 0], [0, 0, 1]], b: [[-1, 0, 0], [0, 0, -1]], r: [[0, 0, -1], [1, 0, 0]], l: [[0, 0, 1], [-1, 0, 0]] }[face];
      const ux = D[0], o = [cx - ux[0] * w / 2, y0, cz - ux[2] * w / 2];
      api.quad(o, ux, [0, 1, 0], w, h, cell, color, tw, th);
    },
    /** a closed box (five faces, no bottom) */
    box(cx, y0, cz, w, h, d, cell, color, tw = 0, th = 0) {
      api.wall('f', cx, cz + d / 2, w, y0, h, cell, color, tw, th); api.wall('b', cx, cz - d / 2, w, y0, h, cell, color, tw, th);
      api.wall('r', cx + w / 2, cz, d, y0, h, cell, color, tw, th); api.wall('l', cx - w / 2, cz, d, y0, h, cell, color, tw, th);
      api.quad([cx - w / 2, y0 + h, cz + d / 2], [1, 0, 0], [0, 0, -1], w, d, cell, color, tw, tw);
    },
    /** a gable roof over w × d, ridge along x, eaves overhanging by ov; gable ends in the wall material */
    gable(cx, y0, cz, w, d, rise, ov, roofCol, wallCell, wallCol) {
      const hw = w / 2 + ov, hd = d / 2 + ov, sl = Math.hypot(hd, rise);
      const uyF = [0, rise / sl, -hd / sl], uyB = [0, rise / sl, hd / sl];
      api.quad([cx - hw, y0 - ov * rise / hd, cz + hd], [1, 0, 0], uyF, 2 * hw, sl + ov * 0.2, 'shingle', roofCol, 2, 2);
      api.quad([cx + hw, y0 - ov * rise / hd, cz - hd], [-1, 0, 0], uyB, 2 * hw, sl + ov * 0.2, 'shingle', roofCol, 2, 2);
      // gable triangles (as thin quads tapering: two triangles each, drawn as a quad with a collapsed top)
      for (const sx of [-1, 1]) {
        const x = cx + sx * w / 2, P = [[x, y0, cz - d / 2], [x, y0, cz + d / 2], [x, y0 + rise * (d / 2) / hd, cz]];
        const [ci, cj] = CELLS[wallCell], pad = 6 / 1024, U0 = ci / 4 + pad, V0 = 1 - (cj + 1) / 4 + pad, U1 = (ci + 1) / 4 - pad, V1 = 1 - cj / 4 - pad;
        C.set(wallCol);
        for (const [p, u, v] of [[P[0], U0, V0], [P[1], U1, V0], [P[2], (U0 + U1) / 2, V0 + (V1 - V0) * Math.min(1, rise / 2)]]) { V.set(...p).applyMatrix4(M); pos.push(V.x, V.y, V.z); uv.push(u, v); col.push(C.r, C.g, C.b); }
      }
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals(); return g;
    },
  };
  return api;
}
/** A suburban house: one or two storeys of lap siding, windows with shutters, a front door under a porch, an
 *  attached garage with its driveway to the street, a shingled gable roof, a brick chimney. */
function house(B, rand, w, d, yard) {
  const two = rand() < 0.4, H = two ? 5.6 : 2.9, sid = SIDING[Math.floor(rand() * SIDING.length)], roof = ROOFS[Math.floor(rand() * ROOFS.length)];
  const gw = 6.4, gSide = rand() < 0.5 ? -1 : 1, bw = w - gw;                        // the garage on one end
  const bx = -gSide * gw / 2;                                                       // the house body's middle
  B.box(bx, -0.5, 0, bw, H + 0.5, d, 'siding', sid, 2, 2);
  B.wall('f', bx, d / 2 + 0.01, bw, -0.5, 0.75, 'concrete', '#b9b4aa', 2, 1);       // the foundation showing
  // windows: front, back and sides, per storey
  for (let fl = 0; fl < (two ? 2 : 1); fl++) {
    const y = 0.75 + fl * 2.8, n = Math.max(2, Math.floor(bw / 3.2));
    for (let k = 0; k < n; k++) {
      const x = bx - bw / 2 + (k + 0.5) * bw / n;
      if (fl === 0 && k === Math.floor(n / 2)) continue;                            // the door's bay
      B.wall('f', x, d / 2 + 0.03, 2.1, y, 1.85, 'window', sid);
      B.wall('b', x, -d / 2 - 0.03, 2.1, y, 1.85, 'window', sid);
    }
    B.wall(gSide > 0 ? 'l' : 'r', bx - gSide * (bw / 2 + 0.03), 0, 2.1, y, 1.85, 'window', sid);
  }
  const dx = bx - bw / 2 + (Math.floor(Math.max(2, Math.floor(bw / 3.2)) / 2) + 0.5) * bw / Math.max(2, Math.floor(bw / 3.2));
  B.wall('f', dx, d / 2 + 0.03, 1.25, 0.25, 2.45, 'door', '#ffffff');
  // the porch: a slab, posts, a shed roof
  const pw = Math.min(bw - 1, 5.2);
  B.box(dx, -0.3, d / 2 + 1.1, pw, 0.55, 2.2, 'concrete', '#c9c5bb');
  for (const t of [-0.5, 0, 0.5]) if (t !== 0 || pw > 4) B.box(dx + t * (pw - 0.4), 0.25, d / 2 + 2.0, 0.18, 2.5, 0.18, 'siding', '#ffffff');
  B.quad([dx - pw / 2 - 0.2, 2.75, d / 2 + 2.35], [1, 0, 0], [0, 0.45, -0.89], pw + 0.4, 2.6, 'shingle', roof, 2, 2);
  // the garage: a lower box set a little forward, its door, its own gable, the driveway
  const gx = gSide * (bw / 2), gd = Math.min(d, 7), gz = d / 2 - gd / 2 + 0.6;
  B.box(gx, -0.5, gz, gw, 3.2, gd, 'siding', sid, 2, 2);
  B.wall('f', gx, gz + gd / 2 + 0.03, 5.0, 0.0, 2.25, 'garage', '#ffffff');
  B.gable(gx, 2.7, gz, gw, gd, 1.4, 0.35, roof, 'siding', sid);
  B.quad([gx - 2.7, 0.05, yard + d / 2 + 0.2], [1, 0, 0], [0, 0, -1], 5.4, yard + d / 2 + 0.2 - (gz + gd / 2), 'concrete', '#d4d0c6', 2.7, 3);
  B.quad([dx - 0.6, 0.06, yard + d / 2 + 0.2], [1, 0, 0], [0, 0, -1], 1.2, yard - 2.0, 'concrete', '#d4d0c6', 1.2, 2);   // the front walk
  // the main roof and the chimney
  B.gable(bx, H, 0, bw, d, two ? 2.4 : 2.8, 0.5, roof, 'siding', sid);
  const cx = bx + gSide * -(bw / 2 - 0.9);
  B.box(cx, H - 1, -d * 0.15, 1.0, (two ? 2.4 : 2.8) + 1.8, 1.0, 'brick', BRICK[Math.floor(rand() * BRICK.length)], 1, 1);
}
/** A main-street building at the sidewalk: storefront bays, a lettered sign band, a striped awning, brick or
 *  stucco upper floors with windows, a cornice and a flat roof with a rooftop unit. */
function mainStreet(B, rand, w, d) {
  const floors = 1 + Math.floor(rand() * 3), brick = rand() < 0.6, wallCell = brick ? 'brick' : 'stucco', wallCol = brick ? BRICK[Math.floor(rand() * BRICK.length)] : ['#f2ead8', '#e4d6bc', '#d9dfe0'][Math.floor(rand() * 3)];
  const H = 4.6 + (floors - 1) * 3.3, sign = 'sign' + Math.floor(rand() * 4);
  B.box(0, -0.4, 0, w, H + 0.4, d, wallCell, wallCol, 2, 2);
  const bays = Math.max(2, Math.round(w / 3));
  B.wall('f', 0, d / 2 + 0.03, w - 0.6, -0.1, 3.4, 'store', '#ffffff', w / bays, 0);
  B.wall('f', 0, d / 2 + 0.05, Math.min(w - 1, 6.4), 3.45, 0.95, sign, '#ffffff');
  // the awning: a sloped striped skin out over the sidewalk
  B.quad([-w / 2 + 0.4, 2.65, d / 2 + 1.5], [1, 0, 0], [0, 0.55, -0.83], w - 0.8, 1.8, 'awning', '#ffffff', 2, 0);
  B.quad([-w / 2 + 0.4, 2.65, d / 2 + 1.5], [1, 0, 0], [0, -1, 0], w - 0.8, 0.35, 'awning', '#ffffff', 2, 0);
  for (let fl = 1; fl < floors; fl++) {
    const n = Math.max(2, Math.round(w / 2.6));
    for (let k = 0; k < n; k++) B.wall('f', -w / 2 + (k + 0.5) * w / n, d / 2 + 0.03, 2.2, 4.6 + (fl - 1) * 3.3 + 0.3, 2.7, 'upper', wallCol);
    for (let k = 0; k < Math.max(2, Math.round(d / 3.2)); k++) { const z = -d / 2 + (k + 0.5) * d / Math.max(2, Math.round(d / 3.2)); B.wall('r', w / 2 + 0.03, z, 2.2, 4.6 + (fl - 1) * 3.3 + 0.3, 2.7, 'upper', wallCol); B.wall('l', -w / 2 - 0.03, z, 2.2, 4.6 + (fl - 1) * 3.3 + 0.3, 2.7, 'upper', wallCol); }
  }
  B.box(0, H, d / 2 - 0.2, w + 0.3, 0.6, 0.8, 'stucco', '#d9d4c8', 2, 1);          // the cornice
  B.box(0, H - 0.4, 0, w - 0.4, 0.45, d - 0.6, 'concrete', '#6e6b66', 3, 3);        // the roof deck behind the parapet
  B.box(w * 0.15, H + 0.05, -d * 0.2, 2.2, 1.3, 1.6, 'concrete', '#a9adb0', 2, 1);  // a rooftop unit
}
/** A strip of shops set back behind its parking lot: one storey, a unit per 8 m with its sign, a canopy, the lot
 *  with painted stalls and a drive aisle out to the street. */
function stripMall(B, rand, w, d, yard) {
  const H = 5.2, wallCol = ['#e9dfca', '#ddd3c0', '#d2cfc8'][Math.floor(rand() * 3)];
  B.box(0, -0.4, 0, w, H + 0.4, d, 'stucco', wallCol, 2, 2);
  const units = Math.max(2, Math.round(w / 8)), uw = w / units;
  for (let k = 0; k < units; k++) {
    const x = -w / 2 + (k + 0.5) * uw;
    B.wall('f', x, d / 2 + 0.03, uw - 0.8, -0.1, 3.3, 'store', '#ffffff', (uw - 0.8) / 2, 0);
    B.wall('f', x, d / 2 + 1.82, Math.min(uw - 1.2, 5.2), 3.55, 0.9, 'sign' + ((k + Math.floor(rand() * 4)) % 4), '#ffffff');
  }
  B.box(0, 3.4, d / 2 + 0.9, w, 0.15, 1.8, 'stucco', '#cfc8b8', 2, 1);              // the canopy over the walk
  B.box(0, 3.55, d / 2 + 1.75, w, 1.1, 0.1, 'stucco', '#e6dfd0', 2, 1);              // the canopy's fascia
  for (let k = 0; k <= units; k++) B.box(-w / 2 + k * uw, -0.1, d / 2 + 1.6, 0.25, 3.55, 0.25, 'stucco', '#e6dfd0');
  B.box(0, H, 0, w, 0.7, d, 'stucco', wallCol, 2, 1);                                // the parapet
  B.quad([-w / 2, 0.04, d / 2 + 2.2], [1, 0, 0], [0, 0, 1], w, 2.4, 'concrete', '#cfcbc2', 2, 2);   // the walk in front
  // the lot: stalls along both sides of a drive aisle, nose-in toward the shops and toward the street
  B.quad([-w / 2, 0.05, d / 2 + 4.6 + 5.4], [1, 0, 0], [0, 0, -1], w, 5.4, 'lot', '#ffffff', 5.4, 5.4);
  B.quad([-w / 2, 0.05, d / 2 + 4.6 + 5.4 + 6.6], [1, 0, 0], [0, 0, -1], w, 6.6, 'concrete', '#55534f', 3, 3);
  B.quad([w / 2, 0.05, d / 2 + 4.6 + 5.4 + 6.6], [-1, 0, 0], [0, 0, 1], w, 5.4, 'lot', '#ffffff', 5.4, 5.4);
  B.quad([-w / 2, 0.045, d / 2 + yard], [1, 0, 0], [0, 0, -1], w, Math.max(0, yard - 4.6 - 17.4), 'concrete', '#55534f', 3, 3);
  B.quad([-w / 2, 0.05, d / 2 + 4.6], [1, 0, 0], [0, 0, -1], w, 2.4, 'concrete', '#55534f', 3, 3);
}

