// Room at the back of head items (owner O10, 2026-12-05: from behind, the nape skin came out through a notch in the
// Duskhound pelt cap's back rim). The head items are built round the bind-pose head, but in the clips the nape skin
// follows the neck and comes out past the lower back of many caps and hats. data/hat-nape.json (tests/qa-hat-nape.mjs
// WRITE=1 measures it in idle / walk / run / attack, both bodies) says how many millimetres each prop needs there; when
// the item is put on, a copy of its model has its lower back flared out by that much (cached; the painting is untouched).
const TABLE = await fetch(new URL('../data/hat-nape.json', import.meta.url)).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
const cache = new Map();
const HUG = 0.125;   // m from the head's middle: the part of an item that hugs the head (a brim reaches farther)
const smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Millimetres of room the prop `pid` gets at its lower back on `body` (0 = none). */
export function napeRoom(body, pid) { return +(TABLE[body]?.[pid] || 0); }

/** The middle of a head prop and the lowest point of its back half, over all its meshes (the file's own frame). */
export function napeFrame(meshes) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const m of meshes) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; x0 = Math.min(x0, b.min.x); x1 = Math.max(x1, b.max.x); z0 = Math.min(z0, b.min.z); z1 = Math.max(z1, b.max.z); }
  const xc = (x0 + x1) / 2, zc = (z0 + z1) / 2, depth = Math.max(0.01, zc - z0);
  // the lowest point of the BACK half that hugs the head (a cap's back rim, a hood's nape) — not a cheek guard, an ear
  // flap or a brim (a brim's drooping back edge lay so low that a hat's crown band got no room)
  let y0 = Infinity;
  for (const m of meshes) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < zc - depth * 0.4 && Math.hypot(p.getX(i) - xc, p.getZ(i) - zc) < HUG) y0 = Math.min(y0, p.getY(i)); }
  if (y0 === Infinity) for (const m of meshes) y0 = Math.min(y0, m.geometry.boundingBox.min.y);
  return { xc, zc, y0 };
}

/**
 * A copy of a head prop's geometry (the file's own frame: Y up, the face toward +Z) with its lower back pushed out
 * sideways from the middle of the head (`frame`, napeFrame) by up to `mm`: full at the very back, nothing at the sides
 * and front; full over the lowest 2 cm of the back, easing out over the next 6 cm. Normals are kept (a few mm).
 */
export function napeFlare(geo, mm, { xc, zc, y0 }) {
  const key = `${geo.uuid}|${mm}`;
  if (cache.has(key)) return cache.get(key);
  const g = geo.clone(), p = g.attributes.position, k = mm / 1000;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), dx = x - xc, dz = z - zc, r = Math.hypot(dx, dz) || 1;
    const back = smooth((-dz / r - 0.2) / 0.7);              // how much this point faces the back
    const low = 1 - smooth((y - y0 - 0.02) / 0.06);
    const s = k * back * low * (1 - smooth((r - HUG) / 0.03)); if (s <= 0) continue;   // brims stay where they are
    p.setXYZ(i, x + dx / r * s, y, z + dz / r * s);
  }
  p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}






// ---- the hem over the shoulders (O12, 2026-12-05). Hoods, mail coifs and great helms came down 1–5 cm INTO the
// shoulders and upper back, on both bodies (tests/qa-hat-nape.mjs: every item point below the skull against the posed
// body). A body tuck could hide a few mm, not 5 cm; lifting the hem notched it; the rest (bind) pose is no guide (the
// woman's shoulders sit 3–4 cm higher against her head in every clip than in it); a radial envelope from the head's
// middle cannot see the shoulder past the neck. So the test bakes a DEPTH FIELD per body (data/hat-nape.json
// `field`[body], ENVELOPE=1): on a 2 cm grid round the neck and shoulders, in head space (the body's rest axes, origin
// the head's middle, riding the Head bone), how deep inside the skin each cell is in the worst of the clip moments it
// checks (idle, walk, run, attack — played as the game plays them). When a head item is put on, every item point below
// the skull (θ ≥ 105° from the head's middle) deeper than −margin is pushed out along the field's slope until it is the
// margin outside the skin; the push is then spread to its neighbours (each keeps at least its own), so the hem stays one
// clean curve lying on the shoulders. Margin: 3 mm, plus data/hat-nape.json `hem`[body][prop] = 24 numbers (mm per 15°
// round the head, index 0 = straight back, toward the character's left; qa-hat-nape WRITE=1 adds what is still missing).
// A copy of the geometry, cached per body + item; painting and UVs untouched. Off (before pictures): __tabardO12Off='neck'.
const HEM_BINS = 24, BASE_MARGIN = 3, DEG = Math.PI / 180;
/** The extra margin (mm per direction) for the prop `pid` on `body`, or null. */
export function hemMargin(body, pid) { const a = TABLE.hem?.[body]?.[pid]; return Array.isArray(a) ? a : null; }
const fieldOf = new Map();
/** The baked depth field of `body` (or null): { min, step, dims, Minv (Head frame -> head space), d: Int8Array mm }. */
export function envelopeOf(body) {
  if (fieldOf.has(body)) return fieldOf.get(body);
  const F = TABLE.field?.[body]; let out = null;
  if (F) { const bin = atob(F.depth), d = new Int8Array(bin.length); for (let k = 0; k < bin.length; k++) d[k] = (bin.charCodeAt(k) << 24) >> 24; out = { ...F, d }; }
  fieldOf.set(body, out);
  return out;
}
function depthAt(F, x, y, z) {   // trilinear, mm (outside the grid: far outside)
  const [nx, ny, nz] = F.dims, fx = (x - F.min[0]) / F.step, fy = (y - F.min[1]) / F.step, fz = (z - F.min[2]) / F.step;
  if (fx < 0 || fy < 0 || fz < 0 || fx > nx - 1 || fy > ny - 1 || fz > nz - 1) return -127;
  const x0 = Math.min(nx - 2, Math.floor(fx)), y0 = Math.min(ny - 2, Math.floor(fy)), z0 = Math.min(nz - 2, Math.floor(fz)), u = fx - x0, v = fy - y0, w = fz - z0;
  const at = (a, b, c) => F.d[((x0 + a) * ny + (y0 + b)) * nz + (z0 + c)];
  return ((at(0, 0, 0) * (1 - w) + at(0, 0, 1) * w) * (1 - v) + (at(0, 1, 0) * (1 - w) + at(0, 1, 1) * w) * v) * (1 - u)
       + ((at(1, 0, 0) * (1 - w) + at(1, 0, 1) * w) * (1 - v) + (at(1, 1, 0) * (1 - w) + at(1, 1, 1) * w) * v) * u;
}
/**
 * Drape one mesh of a head item: `toHead` = THREE.Matrix4 from the mesh's own frame to the Head bone's frame (its place
 * on the bone), `F` = envelopeOf(body), `extra` = hemMargin(body, prop). Returns the geometry (the same when nothing moves).
 */
export function drapeHem(geo, toHead, F, extra, tag = '') {
  if (!F) return geo;
  const key = `${geo.uuid}|drape|${tag}|${toHead.elements.map(x => x.toFixed(5)).join(',')}|${extra ? extra.join(',') : ''}`;
  if (cache.has(key)) return cache.get(key);
  const M = F.Minv, pos = geo.attributes.position, n = pos.count, Q = new Float32Array(n * 3), e = toHead.elements;
  for (let i = 0; i < n; i++) {   // into head space
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const hx = e[0] * x + e[4] * y + e[8] * z + e[12], hy = e[1] * x + e[5] * y + e[9] * z + e[13], hz = e[2] * x + e[6] * y + e[10] * z + e[14];
    for (let r = 0; r < 3; r++) Q[i * 3 + r] = M[r] * hx + M[4 + r] * hy + M[8 + r] * hz + M[12 + r];
  }
  // weld the item's own points (UV seams, hard edges) so a seam never opens
  const wk = new Map(), grp = new Int32Array(n);
  for (let i = 0; i < n; i++) { const kk = `${Math.round(Q[i * 3] * 1e4)},${Math.round(Q[i * 3 + 1] * 1e4)},${Math.round(Q[i * 3 + 2] * 1e4)}`; let g = wk.get(kk); if (g == null) wk.set(kk, g = wk.size); grp[i] = g; }
  const G = wk.size, first = new Int32Array(G).fill(-1); for (let i = 0; i < n; i++) if (first[grp[i]] < 0) first[grp[i]] = i;
  const req = new Float32Array(G * 3), need = new Float32Array(G), h = F.step * 0.5;
  let any = false;
  for (let g = 0; g < G; g++) {
    const i = first[g]; let x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2];
    const r = Math.hypot(x, y, z) || 1, th = Math.acos(Math.max(-1, Math.min(1, y / r))) / DEG; if (th < 105) continue;
    const below = smooth((th - 105) / 10);
    const b = ((Math.atan2(x, -z) / (Math.PI * 2) * HEM_BINS) + HEM_BINS) % HEM_BINS, b0 = Math.floor(b) % HEM_BINS, f = b - Math.floor(b);
    const margin = BASE_MARGIN + (extra ? extra[b0] * (1 - f) + extra[(b0 + 1) % HEM_BINS] * f : 0);
    const x0 = x, y0 = y, z0 = z;
    for (let it = 0; it < 4; it++) {   // walk out along the slope (the field is only near-linear over a cell)
      const d = depthAt(F, x, y, z) + margin; if (d <= 0.2) break;
      let gx = depthAt(F, x + h, y, z) - depthAt(F, x - h, y, z), gy = depthAt(F, x, y + h, z) - depthAt(F, x, y - h, z), gz = depthAt(F, x, y, z + h) - depthAt(F, x, y, z - h);
      const gl = Math.hypot(gx, gy, gz); if (!gl) break;
      const k = d / 1000 * below; x -= gx / gl * k; y -= gy / gl * k; z -= gz / gl * k;   // depth falls toward the outside
    }
    const dx = x - x0, dy = y - y0, dz = z - z0, l = Math.hypot(dx, dy, dz); if (!(l > 1e-5)) continue;
    need[g] = l; req[g * 3] = dx; req[g * 3 + 1] = dy; req[g * 3 + 2] = dz; any = true;
  }
  if (!any) { cache.set(key, geo); return geo; }
  // spread: each point takes its neighbours' mean push, but never less than its own (along its own push)
  const nb = Array.from({ length: G }, () => new Set()), idx = geo.index ? geo.index.array : null, tri = idx ? idx.length : n;
  for (let t = 0; t < tri; t += 3) { const a = grp[idx ? idx[t] : t], b = grp[idx ? idx[t + 1] : t + 1], c = grp[idx ? idx[t + 2] : t + 2]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  let D = Float32Array.from(req);
  for (let it = 0; it < 24; it++) {
    const D2 = new Float32Array(G * 3);
    for (let g = 0; g < G; g++) {
      let sx = 0, sy = 0, sz = 0, m = 0; for (const q of nb[g]) { sx += D[q * 3]; sy += D[q * 3 + 1]; sz += D[q * 3 + 2]; m++; }
      let x = m ? (sx / m) * 0.92 : 0, y = m ? (sy / m) * 0.92 : 0, z = m ? (sz / m) * 0.92 : 0;   // 0.92: the spread fades out
      if (need[g] > 0) {   // keep at least its own push
        const ux = req[g * 3] / need[g], uy = req[g * 3 + 1] / need[g], uz = req[g * 3 + 2] / need[g], along = x * ux + y * uy + z * uz;
        if (along < need[g]) { x += ux * (need[g] - along); y += uy * (need[g] - along); z += uz * (need[g] - along); }
      }
      D2[g * 3] = x; D2[g * 3 + 1] = y; D2[g * 3 + 2] = z;
    }
    D = D2;
  }
  // back: head space -> Head frame -> the mesh's own frame
  const back = new toHead.constructor().fromArray(M).invert().premultiply(toHead.clone().invert()).elements;
  const g2 = geo.clone(), p = g2.attributes.position;
  for (let i = 0; i < n; i++) {
    const g = grp[i]; if (!D[g * 3] && !D[g * 3 + 1] && !D[g * 3 + 2]) continue;
    const x = Q[i * 3] + D[g * 3], y = Q[i * 3 + 1] + D[g * 3 + 1], z = Q[i * 3 + 2] + D[g * 3 + 2];
    p.setXYZ(i, back[0] * x + back[4] * y + back[8] * z + back[12], back[1] * x + back[5] * y + back[9] * z + back[13], back[2] * x + back[6] * y + back[10] * z + back[14]);
  }
  p.needsUpdate = true; g2.computeBoundingBox(); g2.computeBoundingSphere();
  cache.set(key, g2);
  return g2;
}

// ---- room at the crown (O12, 2026-12-05): the woman's crown came 2.6 mm through the top of the Nightjar head wrap
// (tests/qa-hat-nape.mjs). data/hat-nape.json `crown`[body][prop] = mm (WRITE=1 adds what is missing): the item's top
// 6 cm is lifted by that much at the very top, easing to nothing at its lower edge. A copy, cached.
/** Millimetres of room the prop `pid` gets at its crown on `body` (0 = none). */
export function crownRoom(body, pid) { return +(TABLE.crown?.[body]?.[pid] || 0); }
export function crownLift(geo, mm, meshes) {
  const key = `${geo.uuid}|crown|${mm}`;
  if (cache.has(key)) return cache.get(key);
  let y1 = -Infinity; for (const m of meshes) { m.geometry.computeBoundingBox(); y1 = Math.max(y1, m.geometry.boundingBox.max.y); }
  const g = geo.clone(), p = g.attributes.position, k = mm / 1000;
  for (let i = 0; i < p.count; i++) { const s = k * smooth((p.getY(i) - (y1 - 0.06)) / 0.05); if (s > 0) p.setY(i, p.getY(i) + s); }
  p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}
