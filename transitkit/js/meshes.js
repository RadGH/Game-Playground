// Transit Kit — three.js meshes for tracks, bridges, tunnels, portals and stations. THREE is passed in (no import), so
// any copy of three.js works. Every surface is textured from code-painted canvases (paint.js); textures and materials are
// made once per THREE and shared (lessons 29: no shader builds mid-game — warm them with warmMaterials()).
//
//   trackMesh(THREE, { samples, ys, kinds, kind, quality, groundAt })   → Group (one mesh per material: ~3–7 draws a track)
//   tunnelLine(THREE, { samples, ys, kinds, groundAt, color })           → LineSegments, dashed over the tunnels
//   stationModel(THREE, kind, length)                                    → Group (along +x, centred, y 0 = track height)
//   rideHeight(kind)                                                      → height of a train's floor above the track's y
//   applyPose(obj, pose)                                                  → places a model built along +x on a runner pose
//   warmMaterials(THREE)                                                  → every shared material (compile them at load)
// Trains: trains.js (trainModel, createTrainLayer).

import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { makeCanvas, paintBallast, paintPaving, paintConcrete, paintStone, paintSteel, paintRail, paintTube, paintDark, paintRoof, paintFacade } from './paint.js';
import { kindOf } from './kinds.js';
import { TRACK_OFFSET } from './runner.js';

const caches = new WeakMap();
function cache(THREE) { if (!caches.has(THREE)) caches.set(THREE, { tex: new Map(), mat: new Map() }); return caches.get(THREE); }

export function canvasTexture(THREE, key, w, h, paint, { repeat = true, aniso = 4 } = {}) {
  const c = cache(THREE);
  if (c.tex.has(key)) return c.tex.get(key);
  const cv = makeCanvas(w, h), ctx = cv.getContext('2d');
  paint(ctx, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  c.tex.set(key, t);
  return t;
}

/** The shared materials, by name. */
export function material(THREE, name, opts = {}) {
  const c = cache(THREE), key = name + (opts.accent || '');
  if (c.mat.has(key)) return c.mat.get(key);
  const T = (k, w, h, p) => canvasTexture(THREE, k, w, h, p);
  const std = o => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
  let m;
  switch (name) {
    case 'ballast': m = std({ map: T('ballast', 256, 256, (x, w, h) => paintBallast(x, w, h)) }); break;
    case 'ballastC': m = std({ map: T('ballastC', 256, 256, (x, w, h) => paintBallast(x, w, h, { concrete: true })) }); break;
    case 'paving': m = std({ map: T('paving', 256, 256, paintPaving) }); break;
    case 'concrete': m = std({ map: T('concrete', 256, 128, (x, w, h) => paintConcrete(x, w, h)) }); break;
    case 'beam': m = std({ map: T('beam', 256, 64, (x, w, h) => paintConcrete(x, w, h, { base: '#d9dcdc', seed: 3 })), roughness: 0.7 }); break;
    case 'stone': m = std({ map: T('stone', 256, 128, paintStone) }); break;
    case 'steel': m = std({ map: T('steel', 128, 128, (x, w, h) => paintSteel(x, w, h)), metalness: 0.5, roughness: 0.55 }); break;
    case 'rail': m = std({ map: T('rail', 32, 32, paintRail), metalness: 0.85, roughness: 0.32 }); break;
    case 'tube': m = std({ map: T('tube' + (opts.accent || ''), 128, 128, (x, w, h) => paintTube(x, w, h, opts.accent)), metalness: 0.3, roughness: 0.35, transparent: true, opacity: 0.5, depthWrite: false }); break;
    case 'dark': m = std({ map: T('dark', 32, 32, paintDark), roughness: 1 }); break;
    case 'roof': m = std({ map: T('roof' + (opts.accent || ''), 256, 128, (x, w, h) => paintRoof(x, w, h, { accent: opts.accent })) }); break;
    case 'facade': m = std({ map: T('facade' + (opts.accent || ''), 256, 128, (x, w, h) => paintFacade(x, w, h, { accent: opts.accent })) }); break;
    default: throw new Error('no material ' + name);
  }
  m.name = 'transitkit-' + key;
  c.mat.set(key, m);
  return m;
}

/** Every material a track or station can use, for a shader warm-up at load. */
export function warmMaterials(THREE) {
  const out = ['ballast', 'ballastC', 'paving', 'concrete', 'beam', 'stone', 'steel', 'rail', 'dark'].map(n => material(THREE, n));
  for (const k of ['tram', 'metro', 'regional', 'highspeed', 'maglev', 'hyperloop']) {
    const a = kindOf(k).color;
    out.push(material(THREE, 'roof', { accent: a }), material(THREE, 'facade', { accent: a }));
    if (k === 'hyperloop') out.push(material(THREE, 'tube', { accent: a }));
  }
  return out;
}

const LOOK_RIDE = { rails: 0.035, metro: 0.035, paved: 0.016, beam: 0.178, tube: 0.115 };
/** Height of the running surface above a profile's y (rail top, beam top, tube floor). */
export function rideHeight(kind) { return LOOK_RIDE[kindOf(kind).look] ?? 0.035; }

/** Place a model built along +x (origin on the track) on a runner pose. */
export function applyPose(obj, p) {
  obj.position.set(p.x, p.y, p.z);
  obj.rotation.set(p.roll || 0, -p.heading, p.pitch || 0, 'YZX');
  obj.visible = !p.hidden;
  return obj;
}

// ---------------------------------------------------------------------------------------------- geometry helpers
/**
 * Sweep a cross-section along points. prof: [[lateral, up, u]…] (u across the texture; repeat a point for a hard edge),
 * listed left-bottom → up → over → down the right (seen from behind) so faces point outward.
 * pts: [{ x, z, y, h, s }]. vLen: tiles per texture repeat along.
 */
function sweep(THREE, pts, prof, { lat = 0, vLen = 0.5, flipV = false } = {}) {
  const n = pts.length, m = prof.length;
  if (n < 2) return null;
  const pos = new Float32Array(n * m * 3), uv = new Float32Array(n * m * 2), idx = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], lx = -Math.sin(p.h), lz = Math.cos(p.h);
    for (let j = 0; j < m; j++) {
      const [a, up, u] = prof[j], k = i * m + j;
      pos[k * 3] = p.x + lx * (a + lat); pos[k * 3 + 1] = p.y + up; pos[k * 3 + 2] = p.z + lz * (a + lat);
      uv[k * 2] = u; uv[k * 2 + 1] = (flipV ? -1 : 1) * p.s / vLen;
    }
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < m; j++) {
    const a = i * m + j, b = a + 1, c = a + m, d = c + 1;
    if (prof[j][0] === prof[j + 1][0] && prof[j][1] === prof[j + 1][1]) continue;    // a repeated point: hard edge
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A polygon outline as a sweep profile with hard corners; u = distance round it (×2 per tile). */
function outline(points, closed = false) {
  const list = closed ? [...points, points[0]] : points, out = [];
  let u = 0;
  for (let i = 0; i < list.length; i++) {
    if (i) u += Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]) * 2;
    const p = [list[i][0], list[i][1], u];
    out.push(p);
    if (i > 0 && i < list.length - 1) out.push([p[0], p[1], u]);
  }
  return out;
}

/** A box (w along x, h up, d along z) placed at a point with a heading; uv scaled to its size so textures keep their grain. */
function box(THREE, w, h, d, x, y, z, heading = 0, { uvScale = 1, tilt = 0 } = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, nrm = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i));
    const sx = ax > 0.5 ? d : w, sy = ay > 0.5 ? d : h;
    uv.setXY(i, uv.getX(i) * sx * uvScale, uv.getY(i) * sy * uvScale);
  }
  const m = new THREE.Matrix4().makeRotationY(-heading);
  if (tilt) m.multiply(new THREE.Matrix4().makeRotationZ(tilt));
  m.setPosition(x, y, z);
  g.applyMatrix4(m);
  return g;
}

/** A box between two 3D points (a strut), cross-section s × s. */
function strut(THREE, a, b, s) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz);
  const g = new THREE.BoxGeometry(L, s, s);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L * 2, uv.getY(i) * 0.1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(dx / L, dy / L, dz / L));
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), q, new THREE.Vector3(1, 1, 1)));
  return g;
}

function merge(THREE, geos) { const list = geos.filter(Boolean); return list.length ? mergeGeometries(list, false) : null; }

// ---------------------------------------------------------------------------------------------- tracks
function spansOf(kinds) {
  const out = [];
  for (let i = 0; i < kinds.length; i++) {
    if (out.length && out[out.length - 1].kind === kinds[i]) out[out.length - 1].i1 = i;
    else out.push({ kind: kinds[i], i0: i, i1: i });
  }
  return out;
}

/**
 * A whole track: bed, rails / beams / tubes, bridges with piers (and a steel truss over long water spans), portals at
 * every tunnel mouth, nothing inside tunnels. One mesh per material, merged over the whole track.
 * opts: { samples, ys, kinds, kind, quality: 'low' | 'medium' | 'high', groundAt(x, z) (for piers), waterAt (for trusses),
 *         single (2026-12-27, map data: every mapped way is ONE track — one pair of rails on a narrower bed and deck) }
 */
export function trackMesh(THREE, { samples, ys, kinds, kind = 'regional', quality = 'high', groundAt = () => 0, waterAt = () => false, single = false } = {}) {
  const W = single ? 0.55 : 1, TRACKS = single ? [0] : [-TRACK_OFFSET, TRACK_OFFSET];
  const wide = prof => (W === 1 ? prof : prof.map(q => [q[0] * W, ...q.slice(1)]));
  const K = kindOf(kind), look = K.look;
  const pts = samples.map((p, i) => ({ x: p.x, z: p.z, y: ys[i], h: p.heading, s: p.s }));
  const n = pts.length;
  const parts = {};
  const add = (mat, g) => { if (g) (parts[mat] ||= []).push(g); };
  const spans = spansOf(kinds);
  const visible = k => k !== 'tunnel';
  const slice = (i0, i1) => pts.slice(Math.max(0, i0), Math.min(n, i1 + 1));

  // runs of visible track (surface + bridge), extended one sample so neighbours meet without a gap
  const runs = [];
  for (const sp of spans) {
    if (!visible(sp.kind)) continue;
    const last = runs[runs.length - 1];
    if (last && last.i1 >= sp.i0 - 1) last.i1 = sp.i1; else runs.push({ i0: sp.i0, i1: sp.i1 });
  }
  for (const r of runs) {
    const P = slice(r.i0 - (r.i0 > 0 ? 1 : 0), r.i1 + (r.i1 < n - 1 ? 1 : 0));
    if (look === 'rails' || (look === 'metro')) {
      add('ballast', sweep(THREE, P, wide([[-0.345, -0.075, 0], [-0.34, -0.07, 0.0], [-0.24, 0.02, 0.147], [0.24, 0.02, 0.853], [0.34, -0.07, 1], [0.345, -0.075, 1]]), { vLen: 0.5 }));
      for (const c of TRACKS) for (const rr of [-0.045, 0.045]) add('rail', sweep(THREE, P, [[-0.008, 0.015, 0], [-0.008, 0.035, 0.3], [0.008, 0.035, 0.6], [0.008, 0.015, 1]], { lat: c + rr, vLen: 1 }));
    } else if (look === 'paved') {
      add('paving', sweep(THREE, P, [[-0.32, -0.05, 0], [-0.3, 0.012, 0.0], [0.3, 0.012, 1], [0.32, -0.05, 1]], { vLen: 0.6 }));
      for (const c of [-TRACK_OFFSET, TRACK_OFFSET]) for (const rr of [-0.045, 0.045]) add('rail', sweep(THREE, P, [[-0.006, 0.01, 0], [-0.006, 0.016, 0.3], [0.006, 0.016, 0.6], [0.006, 0.01, 1]], { lat: c + rr, vLen: 1 }));
    } else if (look === 'beam') {
      for (const c of [-TRACK_OFFSET, TRACK_OFFSET]) {
        add('beam', sweep(THREE, P, outline([[-0.06, 0.085], [-0.06, 0.17], [0.06, 0.17], [0.06, 0.085]], true), { lat: c, vLen: 1 }));
        add('steel', sweep(THREE, P, [[-0.05, 0.168, 0], [-0.05, 0.178, 0.2], [0.05, 0.178, 0.8], [0.05, 0.168, 1]], { lat: c, vLen: 1 }));
      }
    } else if (look === 'tube') {
      const ring = [];
      for (let k = 0; k <= 12; k++) { const a = -k / 12 * Math.PI * 2; ring.push([Math.cos(a) * 0.075, 0.19 + Math.sin(a) * 0.075, k / 12]); }
      for (const c of [-TRACK_OFFSET, TRACK_OFFSET]) {
        add('tube', sweep(THREE, P, ring, { lat: c, vLen: 1 }));
        add('rail', sweep(THREE, P, [[-0.03, 0.112, 0], [-0.03, 0.118, 0.5], [0.03, 0.118, 1]], { lat: c, vLen: 1 }));
      }
    }
  }

  // supports for elevated looks (maglev beams, hyperloop tubes): a column every 1.5 tiles down to the ground
  const supportEvery = 1.5;
  if (look === 'beam' || look === 'tube') {
    for (const sp of spans) {
      if (!visible(sp.kind)) continue;
      for (let s = Math.ceil(pts[sp.i0].s / supportEvery) * supportEvery; s <= pts[sp.i1].s; s += supportEvery) {
        const p = interp(pts, s), gy = groundAt(p.x, p.z);
        const top = p.y + (look === 'beam' ? 0.04 : 0.06), h = top - gy + 0.15;
        if (h > 0.02) add('concrete', box(THREE, 0.09, h, 0.09, p.x, gy - 0.15 + h / 2, p.z, p.h, { uvScale: 2 }));
        add(look === 'beam' ? 'beam' : 'concrete', box(THREE, 0.08, look === 'beam' ? 0.05 : 0.05, 0.42, p.x, top + 0.024, p.z, p.h, { uvScale: 2 }));
      }
    }
  }

  // bridges for the ground-level looks: a deck, piers, abutments and a truss over long water spans
  if (look === 'rails' || look === 'paved' || look === 'metro') {
    for (const sp of spans) {
      if (sp.kind !== 'bridge') continue;
      const P = slice(sp.i0 - (sp.i0 > 0 ? 1 : 0), sp.i1 + (sp.i1 < n - 1 ? 1 : 0));
      const dTop = look === 'paved' ? -0.045 : -0.065;
      // deck slab with parapets (a closed profile: parapet tops stand 0.07 proud of the ballast)
      add('concrete', sweep(THREE, P, outline(wide([[-0.39, dTop - 0.08], [-0.39, 0.07], [-0.34, 0.07], [-0.34, dTop], [0.34, dTop], [0.34, 0.07], [0.39, 0.07], [0.39, dTop - 0.08]]), true), { vLen: 2 }));
      // the water stretches inside this bridge decide the truss spans
      const wet = [];
      for (let i = sp.i0; i <= sp.i1; i++) { const w = waterAt(pts[i].x, pts[i].z) !== false; if (w) { if (wet.length && wet[wet.length - 1].i1 === i - 1) wet[wet.length - 1].i1 = i; else wet.push({ i0: i, i1: i }); } }
      const trussSpans = [];
      for (const w of wet) {
        const s0 = pts[w.i0].s - 0.4, s1 = pts[w.i1].s + 0.4, L = s1 - s0;
        if (L <= 6) continue;
        const k = Math.ceil(L / 8);
        for (let j = 0; j < k; j++) trussSpans.push([s0 + L * j / k, s0 + L * (j + 1) / k]);
      }
      // piers: every 1.5 tiles, except under trusses (only at their ends)
      const s0 = pts[sp.i0].s, s1 = pts[sp.i1].s;
      const pierAt = [];
      for (let s = s0 + 0.75; s < s1 - 0.4; s += 1.5) if (!trussSpans.some(([a, b]) => s > a + 0.2 && s < b - 0.2)) pierAt.push(s);
      for (const [a, b] of trussSpans) pierAt.push(a, b);
      for (const s of pierAt) {
        const p = interp(pts, s), gy = groundAt(p.x, p.z), top = p.y + dTop - 0.075, h = top - gy + 0.2;
        if (h > 0.03) add('concrete', box(THREE, 0.12, h, 0.5, p.x, top - h / 2, p.z, p.h, { uvScale: 2 }));
        add('concrete', box(THREE, 0.16, 0.05, 0.62, p.x, top - 0.02, p.z, p.h, { uvScale: 2 }));
      }
      // abutments at both ends, sunk into the bank
      for (const i of [sp.i0, sp.i1]) {
        if (i === 0 || i === n - 1) continue;
        const p = pts[i], gy = groundAt(p.x, p.z), top = p.y + dTop, h = Math.max(0.1, top - gy + 0.3);
        add('concrete', box(THREE, 0.22, h, 0.84, p.x, top - h / 2 - 0.002, p.z, p.h, { uvScale: 2 }));
      }
      for (const [a, b] of trussSpans) addTruss(THREE, add, pts, a, b, quality);
    }
  }

  // portals at every tunnel mouth (where a tunnel meets the open air)
  for (let j = 0; j < spans.length; j++) {
    const sp = spans[j];
    if (sp.kind !== 'tunnel') continue;
    if (sp.i0 > 0) addPortal(THREE, add, pts, sp.i0, -1, look, groundAt);
    if (sp.i1 < n - 1) addPortal(THREE, add, pts, sp.i1, +1, look, groundAt);
  }

  const group = new THREE.Group();
  group.name = 'transitkit-track';
  for (const [mat, geos] of Object.entries(parts)) {
    const g = merge(THREE, geos);
    if (!g) continue;
    const mesh = new THREE.Mesh(g, material(THREE, mat, { accent: K.color }));
    mesh.name = 'track-' + mat;
    mesh.castShadow = mat !== 'ballast' && mat !== 'paving' && mat !== 'rail';
    mesh.receiveShadow = true;
    if (mat === 'tube') mesh.renderOrder = 2;
    group.add(mesh);
    for (const q of geos) q.dispose();
  }
  return group;
}

/** Point at distance s (pts ascending, roughly uniform). */
function interp(pts, s) {
  let lo = 0, hi = pts.length - 1;
  if (s <= pts[0].s) return pts[0];
  if (s >= pts[hi].s) return pts[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].s <= s) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi], t = (s - a.s) / (b.s - a.s || 1);
  let dh = b.h - a.h; if (dh > Math.PI) dh -= Math.PI * 2; if (dh < -Math.PI) dh += Math.PI * 2;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, h: a.h + dh * t, s };
}

/** A through truss along [s0, s1] (Warren with verticals, sloped end posts), both sides; bracing over the top. */
function addTruss(THREE, add, pts, s0, s1, quality) {
  const L = s1 - s0, panels = Math.max(3, Math.round(L / 0.6)), H = 0.42, side = 0.375, base = -0.02, mem = 0.026;
  const at = (s, lat, up) => { const p = interp(pts, s); return { x: p.x - Math.sin(p.h) * lat, y: p.y + up, z: p.z + Math.cos(p.h) * lat }; };
  for (const lat of [-side, side]) {
    for (let k = 0; k < panels; k++) {
      const a = s0 + L * k / panels, b = s0 + L * (k + 1) / panels;
      add('steel', strut(THREE, at(a, lat, base), at(b, lat, base), mem));                                     // bottom chord
      if (k > 0 && k < panels - 1) add('steel', strut(THREE, at(a, lat, H), at(b, lat, H), mem * 1.2));       // top chord
      if (k > 0) add('steel', strut(THREE, at(a, lat, base), at(a, lat, H), mem * 0.8));                       // vertical
      // diagonals (and the sloped end posts)
      if (k === 0) add('steel', strut(THREE, at(a, lat, base), at(b, lat, H), mem * 1.2));
      else if (k === panels - 1) add('steel', strut(THREE, at(a, lat, H), at(b, lat, base), mem * 1.2));
      else add('steel', k % 2 ? strut(THREE, at(a, lat, H), at(b, lat, base + 0.03), mem * 0.8) : strut(THREE, at(a, lat, base + 0.03), at(b, lat, H), mem * 0.8));
    }
  }
  if (quality === 'low') return;
  for (let k = 1; k < panels; k++) {
    const s = s0 + L * k / panels;
    add('steel', strut(THREE, at(s, -side, H), at(s, side, H), mem * 0.7));
    if (k < panels - 1 && k % 2 === 1) add('steel', strut(THREE, at(s, -side, H), at(s0 + L * (k + 1) / panels, side, H), mem * 0.5));
  }
}

/** A tunnel mouth at sample i, facing out (dir +1: the open side is ahead along s, −1: behind). */
function addPortal(THREE, add, pts, i, dir, look, groundAt) {
  const p = pts[i], q = pts[Math.max(0, Math.min(pts.length - 1, i + dir))];
  const s = (p.s + q.s) / 2, c = interp(pts, s);
  const h = c.h, fx = Math.cos(h) * dir, fz = Math.sin(h) * dir;           // outward
  const elevated = look === 'beam' || look === 'tube';
  const half = 0.36, openH = elevated ? 0.34 : 0.4, faceW = 1.1, depth = 0.14, baseY = c.y - 0.08;
  const g = groundAt(c.x, c.z), topY = Math.max(c.y + openH + 0.2, g + 0.1);
  const lat = (a, f = 0) => ({ x: c.x - Math.sin(h) * a + fx * f, z: c.z + Math.cos(h) * a + fz * f });
  // face: two side blocks and a lintel around the opening
  const sideW = (faceW / 2 - half);
  for (const sgn of [-1, 1]) {
    const m = lat(sgn * (half + sideW / 2), depth / 2);
    add('stone', box(THREE, depth, topY - baseY, sideW, m.x, (topY + baseY) / 2, m.z, h, { uvScale: 2 }));
    // wing walls angled back into the slope
    const w = lat(sgn * (faceW / 2 + 0.17), -0.05);
    add('stone', box(THREE, 0.1, (topY - baseY) * 0.75, 0.38, w.x, baseY + (topY - baseY) * 0.375, w.z, h + sgn * dir * 0.5, { uvScale: 2 }));
  }
  const top = lat(0, depth / 2);
  add('stone', box(THREE, depth, topY - (c.y + openH), half * 2 + 0.002, top.x, (topY + c.y + openH) / 2, top.z, h, { uvScale: 2 }));
  // coping standing proud of the face (lessons 83)
  const cp = lat(0, depth / 2 + 0.01);
  add('concrete', box(THREE, depth + 0.06, 0.05, faceW + 0.08, cp.x, topY + 0.02, cp.z, h, { uvScale: 2 }));
  // the dark inside: a short box just behind the face (its mouth 3 cm back), no taller than the opening, so it never
  // shows through a thin hill
  const d = lat(0, -0.11 - 0.03);
  add('dark', box(THREE, 0.22, openH + 0.06, half * 2 - 0.004, d.x, baseY + (openH + 0.06) / 2, d.z, h));
}

/** Dashed lines on the ground over every tunnel (a "show tunnels" view). */
export function tunnelLine(THREE, { samples, kinds, groundAt = () => 0, color = '#ffd36b' } = {}) {
  const pos = [];
  for (let i = 0; i + 1 < samples.length; i++) {
    if (kinds[i] !== 'tunnel' || kinds[i + 1] !== 'tunnel') continue;
    const a = samples[i], b = samples[i + 1];
    pos.push(a.x, groundAt(a.x, a.z) + 0.06, a.z, b.x, groundAt(b.x, b.z) + 0.06, b.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const line = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color, dashSize: 0.4, gapSize: 0.25, depthTest: false, transparent: true, opacity: 0.9 }));
  line.computeLineDistances();
  line.renderOrder = 5;
  line.name = 'transitkit-tunnel-line';
  return line;
}

// ---------------------------------------------------------------------------------------------- stations
/**
 * A station for a kind, along +x, centred, y 0 = the track profile's height: side platforms outside both tracks,
 * canopies with painted roofs, a footbridge and a station building (metro: two street entrances; tram: low platforms
 * and shelters). Roofs carry the kind's colour so a line reads from above.
 */
export function stationModel(THREE, kind = 'regional', length = null) {
  const K = kindOf(kind), L = length || K.stationLength, look = K.look, accent = K.color;
  const parts = {};
  const add = (mat, g) => (parts[mat] ||= []).push(g);
  const ride = rideHeight(kind === 'freight' ? 'regional' : kind);
  if (kind === 'freight') {
    // a goods yard (2026-12-23, Railbloom R7): a low loading dock each side of the tracks, a long shed with a
    // loading canopy on one side, stacked containers on the other, a gantry crane over both tracks
    const platTop = ride + 0.02, inner = TRACK_OFFSET + 0.115, wid = 0.24;
    for (const sgn of [-1, 1]) add('concrete', box(THREE, L, platTop + 0.1, wid, 0, (platTop - 0.1) / 2, sgn * (inner + wid / 2), 0, { uvScale: 2 }));
    const sz = inner + wid + 0.3, sl = L * 0.55, sh = 0.34;
    add('facade', box(THREE, sl, sh, 0.5, -L * 0.18, sh / 2 - 0.02, sz, 0));
    add('roof', box(THREE, sl + 0.1, 0.05, 0.62, -L * 0.18, sh + 0.01, sz, 0));
    add('roof', box(THREE, sl * 0.8, 0.02, 0.2, -L * 0.18, sh - 0.08, sz - 0.36, 0));
    for (const dx of [-0.5, 0, 0.5]) add('dark', box(THREE, sl * 0.18, sh * 0.62, 0.02, -L * 0.18 + dx * sl * 0.62, sh * 0.31, sz - 0.255, 0));
    // containers: rows of two and three high (roof = the painted, ribbed sheet; steel = bare)
    const cz = -(inner + wid / 2), cw = 0.36, ch = 0.11, cd = 0.15;
    for (let k = 0, x = -L / 2 + 0.35; x < L / 2 - 0.3; x += cw + 0.05, k++) {
      const high = 1 + ((k * 7 + 3) % 3);
      for (let j = 0; j < high; j++) add((k + j) % 3 === 1 ? 'steel' : j % 2 ? 'facade' : 'roof', box(THREE, cw, ch, cd, x, platTop + ch / 2 + j * (ch + 0.004), cz - 0.02, 0));
    }
    // the gantry: two legs and a beam across both tracks, a trolley under it
    const gx = L * 0.3, gh = platTop + 0.5, span = 2 * (inner + wid) + 0.1;
    for (const sgn of [-1, 1]) for (const dx of [-0.12, 0.12]) add('steel', box(THREE, 0.035, gh - platTop, 0.035, gx + dx, (gh + platTop) / 2, sgn * (span / 2 - 0.03), 0));
    add('steel', box(THREE, 0.3, 0.05, span, gx, gh + 0.025, 0, 0));
    add('roof', box(THREE, 0.14, 0.07, 0.16, gx, gh - 0.04, 0.12, 0));
  } else if (look === 'metro') {
    // underground platforms: on the street, two entrance pavilions and a vent strip
    for (const sx of [-L / 2 + 0.4, L / 2 - 0.4]) {
      add('facade', box(THREE, 0.4, 0.16, 0.3, sx, 0.08, 0.55, 0));
      add('roof', box(THREE, 0.48, 0.03, 0.38, sx, 0.175, 0.55, 0));
      add('dark', box(THREE, 0.2, 0.12, 0.02, sx, 0.06, 0.39, 0));
    }
    add('steel', box(THREE, L * 0.6, 0.01, 0.14, 0, 0.005, 0.55, 0, { uvScale: 2 }));
  } else {
    const platTop = look === 'paved' ? 0.04 : ride + 0.04;
    const inner = TRACK_OFFSET + (look === 'tube' ? 0.1 : 0.115), wid = look === 'paved' ? 0.12 : 0.17;
    const base = look === 'beam' || look === 'tube' ? platTop - 0.08 : -0.1;
    for (const sgn of [-1, 1]) {
      const zc = sgn * (inner + wid / 2);
      add('concrete', box(THREE, L, platTop - base, wid, 0, (platTop + base) / 2, zc, 0, { uvScale: 2 }));
      // the yellow edge line stands 5 mm proud of the platform
      add('roof', box(THREE, L, 0.006, 0.014, 0, platTop + 0.003, sgn * (inner + 0.012), 0));
      // canopy: columns and a painted roof
      const cl = L * (look === 'paved' ? 0.45 : 0.75), ch = platTop + (look === 'paved' ? 0.16 : 0.2);
      for (let k = 0; k <= Math.max(1, Math.round(cl / 1.2)); k++) {
        const x = -cl / 2 + k * cl / Math.max(1, Math.round(cl / 1.2));
        add('steel', box(THREE, 0.025, ch - platTop, 0.025, x, (ch + platTop) / 2, sgn * (inner + wid * 0.65), 0));
      }
      add('roof', box(THREE, cl, 0.025, wid + 0.06, 0, ch + 0.012, zc, 0));
    }
    if (look !== 'paved') {
      // footbridge over the tracks, stairs as dark slots on the platforms
      const fy = platTop + 0.34, span = 2 * (inner + wid);
      add('concrete', box(THREE, 0.16, 0.06, span, L * 0.3, fy, 0, 0, { uvScale: 2 }));
      add('facade', box(THREE, 0.16, 0.12, span - 0.02, L * 0.3, fy + 0.09, 0, 0));
      for (const sgn of [-1, 1]) add('concrete', box(THREE, 0.1, fy - platTop, 0.1, L * 0.3, (fy + platTop) / 2, sgn * (inner + wid * 0.6), 0, { uvScale: 2 }));
      // station building beside the far platform
      const bz = inner + wid + 0.22, bh = 0.32, bl = Math.min(L * 0.4, 2.4);
      const by0 = look === 'beam' || look === 'tube' ? platTop - 0.08 : -0.1;
      add('facade', box(THREE, bl, bh + (platTop - by0), 0.4, -L * 0.15, by0 + (bh + platTop - by0) / 2, bz, 0));
      add('roof', box(THREE, bl + 0.08, 0.04, 0.48, -L * 0.15, platTop + bh + 0.02, bz, 0));
    }
  }
  const group = new THREE.Group();
  group.name = 'transitkit-station-' + kind;
  for (const [mat, geos] of Object.entries(parts)) {
    const mesh = new THREE.Mesh(merge(THREE, geos), material(THREE, mat, { accent }));
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
    for (const q of geos) q.dispose();
  }
  return group;
}

export { sweep, box, strut, interp };
