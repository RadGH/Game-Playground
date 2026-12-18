// Tabard mesh check (G21, artist feedback 2026-12-03): reads every prop's .glb straight from disk (no Blender, no
// browser) and counts the mesh faults a 3D artist sees at once in Blender:
//   flat     two faces on top of each other facing OPPOSITE ways (within 0.5 mm): a thick piece squashed flat, a
//            zero-thickness shell. Both sides draw (the material is double-sided), so they flicker (z-fighting).
//   stacked  two faces on top of each other facing the SAME way (within 0.5 mm): a duplicate layer. Flickers too.
//   thin     opposite-facing faces 0.5–1.5 mm apart: a shell so thin it can flicker from a distance.
//   degenerate  triangles with (almost) no area; sliver  triangles with an angle under 3° (long needles: shading
//            streaks and the "triangle pattern" in the bake).
//   nonManifold  edges shared by 3+ triangles; flipped  neighbours wound opposite ways; dupFaces  the same three corners twice.
//   open     boundary edges (an open shell — normal for a one-sheet helm, listed for information, not a fault).
// UV numbers too: islands (pieces of the texture layout), uvUsed (share of the square the layout covers), uvOverlap
// (share of the layout painted by two faces: mirrored halves are on purpose, the rest is a fault), texel density
// (texture pixels per metre on the model, from the prop's texture size).
//
//   node tests/qa-mesh.mjs                    every prop -> shots/mesh-clean/report.json + a table on stdout
//   node tests/qa-mesh.mjs <id…>              just these props (stdout only)
//   node tests/qa-mesh.mjs --json out.json [<id…>]   (tools/qa.sh: every prop -> build/qa_mesh.json, report key meshClean:
//                                                 EVERY prop has no fault, except data/relayout.json optOut ones)
// Faction copies and other recoloured reskins share their source's mesh: grouped by mesh (sameMeshAs) so the worst list
// names each mesh once.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseGlb, readAccessor } from '../js/glb.js';

const T = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROPS = JSON.parse(fs.readFileSync(path.join(T, 'data/props.json'), 'utf8')).props;

export const TOL = { layer: 0.0005, thin: 0.0015, parallel: Math.cos(10 * Math.PI / 180), sliverDeg: 3, degenArea: 1e-9 };

// ------------------------------------------------------------------ glb -> triangles in model space
function mat4FromNode(n) {
  if (n.matrix) return n.matrix.slice();
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, (2 * (x * y + z * w)) * sx, (2 * (x * z - y * w)) * sx, 0,
    (2 * (x * y - z * w)) * sy, (1 - 2 * (x * x + z * z)) * sy, (2 * (y * z + x * w)) * sy, 0,
    (2 * (x * z + y * w)) * sz, (2 * (y * z - x * w)) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

/** { pos: Float64Array (xyz per vertex), uv, tri: Uint32Array, node: per triangle node name } for every mesh node. */
export function loadGlb(file) {
  const g = parseGlb(fs.readFileSync(file)); const J = g.json;
  const P = [], U = [], I = [], N = [];
  const walk = (ni, parent) => {
    const n = J.nodes[ni]; const m = mul(parent, mat4FromNode(n));
    if (n.mesh != null) for (const pr of J.meshes[n.mesh].primitives) {
      if ((pr.mode ?? 4) !== 4) continue;
      const pos = readAccessor(g, pr.attributes.POSITION), base = P.length / 3;
      const uv = pr.attributes.TEXCOORD_0 != null ? readAccessor(g, pr.attributes.TEXCOORD_0) : new Float64Array(pos.length / 3 * 2);
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        P.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      }
      for (let i = 0; i < uv.length; i++) U.push(uv[i]);
      const idx = pr.indices != null ? readAccessor(g, pr.indices) : Float64Array.from({ length: pos.length / 3 }, (_, i) => i);
      for (let i = 0; i + 2 < idx.length; i += 3) { I.push(base + idx[i], base + idx[i + 1], base + idx[i + 2]); N.push(n.name || `#${ni}`); }
    }
    for (const c of n.children || []) walk(c, m);
  };
  const roots = J.scenes?.[J.scene || 0]?.nodes || J.nodes.map((_, i) => i);
  for (const r of roots) walk(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return { pos: Float64Array.from(P), uv: Float64Array.from(U), tri: Uint32Array.from(I), node: N };
}

// ------------------------------------------------------------------ the checks
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);

export function checkMesh(M, texSize = 512, debug = false) {
  const { pos, uv, tri } = M; const nT = tri.length / 3;
  const V = i => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
  // weld by position (the exporter splits points along UV seams and hard edges)
  const key = new Map(), wid = new Int32Array(pos.length / 3);
  for (let i = 0; i < wid.length; i++) {
    const k = `${Math.round(pos[3 * i] * 1e5)},${Math.round(pos[3 * i + 1] * 1e5)},${Math.round(pos[3 * i + 2] * 1e5)}`;
    if (!key.has(k)) key.set(k, key.size); wid[i] = key.get(k);
  }
  const T3 = [], nrm = [], area = [], bad = new Uint8Array(nT);
  let degenerate = 0, sliver = 0, worldArea = 0;
  for (let t = 0; t < nT; t++) {
    const a = V(tri[3 * t]), b = V(tri[3 * t + 1]), c = V(tri[3 * t + 2]); T3.push([a, b, c]);
    const cr = cross(sub(b, a), sub(c, a)); const A = len(cr) / 2; area.push(A); worldArea += A;
    nrm.push(A > 0 ? cr.map(x => x / (2 * A)) : [0, 0, 0]);
    if (A < TOL.degenArea || new Set([wid[tri[3 * t]], wid[tri[3 * t + 1]], wid[tri[3 * t + 2]]]).size < 3) { degenerate++; bad[t] = 1; continue; }
    const e = [len(sub(b, c)), len(sub(c, a)), len(sub(a, b))];
    // smallest angle (opposite the shortest edge), law of cosines
    const s = e.indexOf(Math.min(...e)), o1 = e[(s + 1) % 3], o2 = e[(s + 2) % 3];
    const ang = Math.acos(Math.max(-1, Math.min(1, (o1 * o1 + o2 * o2 - e[s] * e[s]) / (2 * o1 * o2)))) * 180 / Math.PI;
    if (ang < TOL.sliverDeg) sliver++;
  }
  // edges (welded)
  const edges = new Map(); let dupFaces = 0; const faceKeys = new Set();
  for (let t = 0; t < nT; t++) {
    if (bad[t]) continue;
    const w = [wid[tri[3 * t]], wid[tri[3 * t + 1]], wid[tri[3 * t + 2]]];
    const fk = [...w].sort((x, y) => x - y).join(','); if (faceKeys.has(fk)) dupFaces++; faceKeys.add(fk);
    for (let k = 0; k < 3; k++) {
      const u = w[k], v = w[(k + 1) % 3], ek = u < v ? `${u},${v}` : `${v},${u}`;
      const r = edges.get(ek) || { n: 0, fw: 0 }; r.n++; if (u < v) r.fw++; edges.set(ek, r);
    }
  }
  let nonManifold = 0, open = 0, flipped = 0;
  for (const r of edges.values()) { if (r.n > 2) nonManifold++; else if (r.n === 1) open++; else if (r.fw !== 1) flipped++; }
  // overlapping layers: a spatial grid of triangles, each pair tested at 4 sample points
  // (2026-12-17, for the Vehicle Kit's airship: a 9 m curved envelope of big triangles filled tens of millions of 1 cm
  // cells) the grid's cell grows with the triangles — a third of their mean size, never under 1 cm. Bigger cells only add
  // candidate pairs (each still tested exactly), so the result is the same; Tabard's small props keep 1 cm.
  let ext = 0, nExt = 0;
  for (let t = 0; t < nT; t++) { if (bad[t]) continue; const [a, b, c] = T3[t]; ext += Math.max(...[0, 1, 2].map(k => Math.max(a[k], b[k], c[k]) - Math.min(a[k], b[k], c[k]))); nExt++; }
  const cell = Math.max(0.01, nExt ? ext / nExt / 3 : 0.01), grid = new Map();
  const ck = (x, y, z) => `${x},${y},${z}`;
  for (let t = 0; t < nT; t++) {
    if (bad[t]) continue; const [a, b, c] = T3[t];
    const lo = [0, 1, 2].map(k => Math.floor((Math.min(a[k], b[k], c[k]) - TOL.thin) / cell));
    const hi = [0, 1, 2].map(k => Math.floor((Math.max(a[k], b[k], c[k]) + TOL.thin) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const k = ck(x, y, z); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(t);
    }
  }
  const flat = new Uint8Array(nT), stacked = new Uint8Array(nT), thin = new Uint8Array(nT);
  const samples = t => { const [a, b, c] = T3[t]; const m = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3);
    return [m, ...[a, b, c].map(p => [0, 1, 2].map(k => (m[k] + p[k]) / 2))]; };
  const inside = (p, t) => {
    const [a, b, c] = T3[t]; const v0 = sub(c, a), v1 = sub(b, a), v2 = sub(p, a);
    const d00 = dot(v0, v0), d01 = dot(v0, v1), d02 = dot(v0, v2), d11 = dot(v1, v1), d12 = dot(v1, v2);
    const den = d00 * d11 - d01 * d01; if (!den) return false;
    const u = (d11 * d02 - d01 * d12) / den, v = (d00 * d12 - d01 * d02) / den; return u >= -0.02 && v >= -0.02 && u + v <= 1.02;
  };
  const seen = new Set();
  for (const l of grid.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const A = l[i], B = l[j]; const pk = A < B ? A * nT + B : B * nT + A; if (seen.has(pk)) continue; seen.add(pk);
    const nd = dot(nrm[A], nrm[B]); if (Math.abs(nd) < TOL.parallel) continue;
    const wa = [wid[tri[3 * A]], wid[tri[3 * A + 1]], wid[tri[3 * A + 2]]], wb = [wid[tri[3 * B]], wid[tri[3 * B + 1]], wid[tri[3 * B + 2]]];
    if (wa.some(x => wb.includes(x))) continue;             // neighbours on one surface
    for (const [X, Y] of [[A, B], [B, A]]) {
      let near = Infinity;
      for (const s of samples(X)) { const d = Math.abs(dot(nrm[Y], sub(s, T3[Y][0]))); if (d < TOL.thin && inside(s, Y)) near = Math.min(near, d); }
      if (near === Infinity) continue;
      if (near <= TOL.layer) { if (nd < 0) { flat[X] = 1; flat[Y] = 1; } else { stacked[X] = 1; stacked[Y] = 1; } }
      else if (nd < 0) { thin[X] = 1; thin[Y] = 1; }
      break;
    }
  }
  const sumA = f => { let s = 0; for (let t = 0; t < nT; t++) if (f[t]) s += area[t]; return s; };
  const cnt = f => f.reduce((s, x) => s + x, 0);
  // UV: islands (triangles joined where they share a corner with the same place AND the same UV — the exporter also
  // splits points at hard shading edges, which are not UV cuts), used / overlapping share at 256 px
  const ukey = new Map(), uid = new Int32Array(pos.length / 3);
  for (let i = 0; i < uid.length; i++) {
    const k = `${wid[i]},${Math.round(uv[2 * i] * 1e5)},${Math.round(uv[2 * i + 1] * 1e5)}`;
    if (!ukey.has(k)) ukey.set(k, ukey.size); uid[i] = ukey.get(k);
  }
  const par = Int32Array.from({ length: ukey.size }, (_, i) => i);
  const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let t = 0; t < nT; t++) { const a = find(uid[tri[3 * t]]); for (let k = 1; k < 3; k++) { const b = find(uid[tri[3 * t + k]]); if (a !== b) par[b] = a; } }
  const islands = new Set(); for (let t = 0; t < nT; t++) islands.add(find(uid[tri[3 * t]]));
  const R = 256, cov = new Uint16Array(R * R); let uvArea = 0;
  for (let t = 0; t < nT; t++) {
    const q = [0, 1, 2].map(k => [uv[2 * tri[3 * t + k]] * R, uv[2 * tri[3 * t + k] + 1] * R]);
    uvArea += Math.abs((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1])) / 2 / (R * R);
    const x0 = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0]))), x1 = Math.min(R - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1]))), y1 = Math.min(R - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])));
    const ed = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    const s0 = Math.sign(ed(q[0], q[1], q[2][0], q[2][1]));
    if (!s0) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      if (ed(q[0], q[1], px, py) * s0 >= 0 && ed(q[1], q[2], px, py) * s0 >= 0 && ed(q[2], q[0], px, py) * s0 >= 0) cov[y * R + x]++;
    }
  }
  let used = 0, over = 0; for (const c of cov) { if (c) used++; if (c > 1) over++; }
  const r3 = x => Math.round(x * 1000) / 1000;
  return {
    tris: nT, verts: pos.length / 3, weldedVerts: key.size, areaM2: r3(worldArea * 1000) / 1000,
    flat: cnt(flat), stacked: cnt(stacked), thin: cnt(thin),
    overlapCm2: Math.round((sumA(flat) + sumA(stacked)) * 1e4 * 10) / 10,
    degenerate, sliver, nonManifold, flipped, dupFaces, open,
    islands: islands.size, uvUsed: r3(used / (R * R)), uvOverlap: r3(used ? over / used : 0),
    texelPerM: Math.round(Math.sqrt(uvArea * texSize * texSize / Math.max(worldArea, 1e-9))),
    texSize, ...(debug ? { _flags: { flat, stacked, thin } } : {}),
  };
}

/** One score per prop for the worst list: faces in flickering layers count most, then slivers and broken edges. */
export const score = r => r.flat + r.stacked + 0.5 * r.thin + 0.25 * r.sliver + r.degenerate + 2 * r.nonManifold + r.flipped + 2 * r.dupFaces;

/** What counts as a fault on a cleaned prop: faces on top of each other (either way), slivers, faces with no area, edges
 *  shared by 3+ faces, neighbours wound opposite ways, repeated faces. (Thin layers 0.5–1.5 mm and open edges are
 *  listed, not failed: a hat brim or a mail curtain is one sheet on purpose.) */
export const faultOf = r => !r || r.error ? { error: r?.error || 'missing' } : Object.fromEntries(['flat', 'stacked', 'sliver', 'degenerate', 'nonManifold', 'flipped', 'dupFaces'].filter(k => r[k]).map(k => [k, r[k]]));
export const fault = r => Object.keys(faultOf(r)).length > 0;

/** The props that must be clean: all of them, minus data/relayout.json optOut (and copies of those) and, during the
 *  rollout only, the shapes in `pending`. */
export function cleanSet(ids) {
  const RL = JSON.parse(fs.readFileSync(path.join(T, 'data/relayout.json'), 'utf8'));
  const src = id => PROPS[id]?.reskinOf || PROPS[id]?.trimOf?.from || null;
  const root = id => { let k = id; for (let n = 0; n < 4 && src(k); n++) k = src(k); return k; };
  const shape = id => PROPS[root(id)]?.build?.shape || root(id);
  const pending = new Set(RL.pending?.shapes || []);
  return ids.filter(id => PROPS[id] && !RL.optOut?.[id] && !RL.optOut?.[root(id)] && !pending.has(shape(id)));
}

function geoHash(M) { return crypto.createHash('sha1').update(Buffer.from(M.pos.buffer)).update(Buffer.from(M.tri.buffer)).digest('hex').slice(0, 12); }

export function checkProp(id, file = path.join(T, 'models/props', id + '.glb')) {
  const M = loadGlb(file); const r = checkMesh(M, PROPS[id]?.texture || 512);
  const byNode = {}; for (const n of M.node) byNode[n] = (byNode[n] || 0) + 1;
  return { ...r, nodes: byNode, mesh: geoHash(M) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2); let out = null;
  const ji = a.indexOf('--json'); if (ji >= 0) { out = a[ji + 1]; a.splice(ji, 2); }
  const ids = a.length ? a : fs.readdirSync(path.join(T, 'models/props')).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4)).sort();
  const res = {}; const t0 = Date.now();
  for (const id of ids) { try { res[id] = checkProp(id); } catch (e) { res[id] = { error: String(e.message || e) }; } }
  // group identical meshes (faction copies, recoloured reskins)
  const first = {};
  for (const [id, r] of Object.entries(res)) { if (r.error) continue; if (first[r.mesh]) r.sameMeshAs = first[r.mesh]; else first[r.mesh] = id; }
  const uniq = Object.entries(res).filter(([, r]) => !r.error && !r.sameMeshAs);
  const worst = uniq.map(([id, r]) => [id, score(r)]).filter(([, s]) => s > 0).sort((x, y) => y[1] - x[1]);
  const tot = k => uniq.reduce((s, [, r]) => s + r[k], 0);
  const summary = {
    props: ids.length, uniqueMeshes: uniq.length, ms: Date.now() - t0,
    withFlat: uniq.filter(([, r]) => r.flat).length, withStacked: uniq.filter(([, r]) => r.stacked).length,
    withThin: uniq.filter(([, r]) => r.thin).length, withSlivers: uniq.filter(([, r]) => r.sliver).length,
    withNonManifold: uniq.filter(([, r]) => r.nonManifold).length, withFlipped: uniq.filter(([, r]) => r.flipped).length,
    totals: Object.fromEntries(['tris', 'flat', 'stacked', 'thin', 'sliver', 'degenerate', 'nonManifold', 'flipped', 'dupFaces'].map(k => [k, tot(k)])),
    medianIslands: uniq.map(([, r]) => r.islands).sort((x, y) => x - y)[Math.floor(uniq.length / 2)],
    worst: worst.slice(0, 25).map(([id, s]) => ({ id, score: Math.round(s), ...Object.fromEntries(['tris', 'flat', 'stacked', 'thin', 'sliver', 'degenerate', 'nonManifold', 'flipped', 'islands'].map(k => [k, res[id][k]])) })),
  };
  // G21 (owner 2026-12-04: the cleanup is part of every prop's build): EVERY prop must be clean — no layers on top of
  // each other, no slivers, no broken triangles / edges — except one data/relayout.json optOut names (with its reason;
  // copies of it too). While the rollout ran, relayout.json `pending` listed the shapes not reached yet.
  const cleanIds = cleanSet(ids);
  const cleanBad = cleanIds.filter(id => fault(res[id]));
  const clean = { ids: cleanIds, ok: !cleanBad.length, bad: cleanBad, faults: Object.fromEntries(cleanBad.map(id => [id, faultOf(res[id])])) };
  const rep = { _doc: 'Written by tests/qa-mesh.mjs (see its header for what each count means). sameMeshAs: a recoloured copy with the same mesh. clean: the props in data/relayout.json (G21 cleanup) - ok when none has a fault.', tol: TOL, clean, summary, props: res };
  const file = out || (a.length ? null : path.join(T, 'shots/mesh-clean/report.json'));
  if (file) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(rep, null, 1)); }
  const pad = (s, n) => String(s).padEnd(n);
  console.log(pad('prop', 34), 'tris  flat stack thin sliver degen nonman flip islands uvOver texel/m');
  for (const id of (a.length ? ids : summary.worst.map(w => w.id))) {
    const r = res[id]; if (r.error) { console.log(pad(id, 34), 'ERROR', r.error); continue; }
    console.log(pad(id, 34), pad(r.tris, 5), pad(r.flat, 4), pad(r.stacked, 5), pad(r.thin, 4), pad(r.sliver, 6), pad(r.degenerate, 5), pad(r.nonManifold, 6), pad(r.flipped, 4), pad(r.islands, 7), pad(r.uvOverlap, 6), r.texelPerM);
  }
  if (!a.length) console.log('mesh check:', JSON.stringify({ ...summary, worst: undefined }), file ? '-> ' + path.relative(T, file) : '');
  console.log('meshClean', clean.ok ? `OK (${clean.ids.length} cleaned props)` : 'FAIL ' + clean.bad.join(', '));
}
