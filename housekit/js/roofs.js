// House Kit — roof SHAPES and roof dressings (2026-11-30). Owner: "For houses, can we add a few more roof styles? What
// about some cylindrical tile styles like from Jurassic Park when he's hanging from tiles and they're falling off. Or
// roofs with shallower slopes, or flat roofs with a patio on top. Just more variety especially when viewed from above."
//
// Pure (no three.js). A roof kind (styles.json `roofs`: clay, slate, … barrel, barrel-worn, sod, leadslate) is what a roof
// is MADE of; a roof shape (styles.json `roofShapes`: shallow, shallow-hip, flat, mansard, saltbox, cross, turret) is its
// FORM. describe.js asks roofShapeOf() which shape a house takes (its record's `roofShape`, its landmark / type's, its
// culture's weights — none = the classic gable / hip / pyramid it always had) and describeRoofShape() draws it; then
// roofDressing() lays the modelled barrel tiles and sod tufts over every roof slab, whatever the shape.
//
// Every slab is a closed box or prism whose local z runs DOWN its slope (so the dressing knows which way tiles run) and
// whose underside lies on the roof plane; ridges, hips and the mansard's break are capped by rolls / boards / a kerb; the
// gable ends are closed by gable triangles. tests/roofs.test.mjs checks every shape is closed and covers its house.

const r3 = v => Math.round(v * 1000) / 1000;
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(k => k / l); };
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** three.js Euler order 'YXZ' applied to v (z first, then x, then y) — the turn every part carries. */
export function turn([x, y, z], r) {
  if (!r) return [x, y, z];
  const [a, b, c] = r;
  if (c) { const C = Math.cos(c), S = Math.sin(c); [x, y] = [x * C - y * S, x * S + y * C]; }
  if (a) { const C = Math.cos(a), S = Math.sin(a); [y, z] = [y * C - z * S, y * S + z * C]; }
  if (b) { const C = Math.cos(b), S = Math.sin(b); [x, z] = [x * C + z * S, -x * S + z * C]; }
  return [x, y, z];
}
/** xorshift, as describe.js (a stream per key so adding one never reshuffles the rest). */
function rngFor(seed, key) {
  let h = 2166136261 ^ (seed >>> 0); for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = (h >>> 0) || 1; return () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return ((a >>> 0) % 10000) / 10000; };
}
function pickW(map, r) {
  const e = Object.entries(map || {}).filter(([k, w]) => !k.startsWith('_') && w > 0), tot = e.reduce((s, [, w]) => s + w, 0);
  if (!tot) return null; let x = r() * tot; for (const [k, w] of e) { x -= w; if (x < 0) return k; } return e[e.length - 1][0];
}
/** A rod (cylinder) from a to b. */
function rod(a, b, r, m, t, tag, n = 6) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
  return { s: 'cyl', m, t, rt: r3(r), rb: r3(r), h: r3(l), n, p: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2), r3((a[2] + b[2]) / 2)], r: [r3(Math.atan2(Math.hypot(dx, dz), dy)), r3(Math.atan2(dx, dz)), 0], tag };
}
/** A half-round tile from a to b (house frame): a semicircle of n segments bulging up out of the roof, its flat side down
 *  (closed: a prism). The roll axis lies on a → b; the flat side faces the slab (a roof slab's x stays level). */
function halfTube(a, b, r, n, m, t, tag) {
  const q = rod(a, b, r, m, t, tag);
  // in the rod's frame local x is level and local z points into the roof (its y is always below 0): bulge to -z
  const pts = [];
  for (let i = 0; i <= n; i++) { const th = Math.PI * i / n; pts.push([r3(r * Math.cos(th)), r3(-r * Math.sin(th))]); }
  return { s: 'prism', m, t, pts, h: q.h, p: q.p, r: q.r, tag };
}
/** A beam (box) from a to b, w across (level), h up. */
function beam(a, b, w, h, m, t, tag) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
  return { s: 'box', m, t, w: r3(w), h: r3(h), d: r3(l), p: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2), r3((a[2] + b[2]) / 2)], r: [r3(-Math.atan2(dy, Math.hypot(dx, dz))), r3(Math.atan2(dx, dz)), 0], tag };
}

/**
 * One sloped roof slab as a prism: its eave edge e0 → e1 (level) and its upper edge t0 → t1 (level, higher; t0 = t1 for a
 * hip end's triangle), given on the slab's UNDERSIDE. Local z runs down the slope, local y is the slab's normal, the slab
 * stands `th` thick above the plane. Returns the part (the caller adds it).
 */
export function slopeSlab(K, e0, e1, t0, t1, th, tag = 'roof', extra = {}) {
  const X = unit(sub(e1, e0)), M = e0.map((v, i) => (v + e1[i]) / 2), T = t0.map((v, i) => (v + t1[i]) / 2);
  const d = sub(M, T), along = dot(d, X), hz = [d[0] - X[0] * along, 0, d[2] - X[2] * along], hd = Math.hypot(hz[0], hz[2]);
  const a = Math.atan2(T[1] - M[1], hd), b = Math.atan2(hz[0] / hd, hz[2] / hd);
  const Xl = [Math.cos(b), 0, -Math.sin(b)], Zl = [Math.sin(b) * Math.cos(a), -Math.sin(a), Math.cos(b) * Math.cos(a)], Yl = [Math.sin(b) * Math.sin(a), Math.cos(a), Math.cos(b) * Math.sin(a)];
  const corners = [e0, e1, t1, t0].filter((p, i, A) => i === 0 || Math.hypot(...sub(p, A[i - 1])) > 1e-4);
  if (corners.length > 3 && Math.hypot(...sub(corners[corners.length - 1], corners[0])) < 1e-4) corners.pop();
  const O = [0, 1, 2].map(k => corners.reduce((s, p) => s + p[k], 0) / corners.length);
  const pts = corners.map(p => { const q = sub(p, O); return [r3(dot(q, Xl)), r3(dot(q, Zl))]; });
  const c = O.map((v, k) => v + Yl[k] * th / 2);
  return { s: 'prism', m: K.look, t: K.tint, under: K.under, edge: K.edge, pts, h: r3(th), p: c.map(r3), r: [r3(a), r3(b), 0], tag, ...extra };
}

/** Which roof shape a house takes (null = the classic gable / hip / pyramid). Its look (`L.roofShape`) is rolled in houseLook. */
export function roofShapeOf(h, S, L, party, land) {
  const id = L.roofShape;
  if (!id || id === 'classic' || !S.roofShapes?.[id]) return null;
  const sh = S.roofShapes[id];
  // a terrace house (party walls) keeps its roof meeting the neighbours': shapes that cannot are swapped (styles.json)
  if (party.size && sh.party !== true) return sh.party ? (S.roofShapes[sh.party] ? sh.party : null) : null;
  if (land && h.kind === 'tower') return null;
  return id;
}
/** The shape a culture / landmark / type / record gives (houseLook calls this; 'classic' or null = none). */
export function pickRoofShape(h, S, land, typ, cul) {
  if (h.roofShape) return h.roofShape;
  if (land?.roofShape) return land.roofShape;
  if (typ?.roofShape) return typ.roofShape;
  if (land) return null;                                         // landmarks keep their own roofs unless they name one
  return cul?.roofShapes ? pickW(cul.roofShapes, rngFor(h.seed, 'roofShape')) : null;
}

/**
 * Draw a roof shape. c = { R (the roof rectangle, house frame), top (wall top y), roofK, st (the top storey's style), L,
 * add, S, h, party (Set), pitch, gableRoof, hipRoof, W, D, C, floorY, storeys, Q } → the roof description the chimney,
 * vane and dormers read ({ kind, alongX, len, span, rise, cx, cz, top, ang, e, th, slopeFront, gOver }).
 */
export function describeRoofShape(id, c) {
  const sh = c.S.roofShapes[id];
  const fn = SHAPES[sh.kind || id];
  if (!fn) throw new Error(`housekit: roof shape "${id}" has no builder (kind ${sh.kind})`);
  return fn(sh, c);
}
const lerp = (range, h) => range[0] + (range[1] - range[0]) * ((h.seed % 7) / 6);

const SHAPES = {
  /** A low-pitched gable with wide eaves (southern and warm cultures). */
  shallow(sh, c) {
    const K = { ...c.roofK, eave: sh.eave, gableOver: sh.gableOver };
    const W = c.R.x1 - c.R.x0, D = c.R.z1 - c.R.z0;
    return c.gableRoof(c.R, c.top, K, c.st, c.L, c.add, { front: !c.party.size && W < D, pitch: lerp(sh.pitch, c.h), party: [...c.party] });
  },
  /** A low-pitched hipped roof with wide eaves. */
  'shallow-hip'(sh, c) {
    const K = { ...c.roofK, eave: sh.eave };
    return c.hipRoof(c.R, c.top, K, c.st, c.L, c.add, { pitch: lerp(sh.pitch, c.h) });
  },
  flat: flatRoof,
  mansard: mansardRoof,
  saltbox: saltboxRoof,
  cross: crossRoof,
  turret: turretRoof,
};

// ---------------------------------------------------------------- flat roof: parapet, paving, a patio on top
function flatRoof(sh, c) {
  const { R, top, add, L, h, S } = c, st = c.st, P = sh.parapet, F = sh.deck;
  const W = R.x1 - R.x0, D = R.z1 - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, alongX = W >= D;
  const wallLook = st.wall, wallTint = st.wall === 'plaster' || st.wall === st.gable ? (st.groundTint || L.plaster) : '#ffffff';
  const y = top + F.h;                                           // the walked roof top
  add({ s: 'box', m: F.look, t: F.tint, under: 'planks', edge: [wallLook, wallTint], w: r3(W), h: r3(F.h + 0.02), d: r3(D), p: [r3(cx), r3(top + F.h / 2 - 0.01), r3(cz)] }, 'roof deck');
  // the parapet round it (inside the footprint; on a party wall only the -x house draws it, so two never share a plane)
  const t = P.t, ph = P.h, sides = [];
  const edge = (x0, x1, z0, z1, tag) => {
    add({ s: 'box', m: wallLook, t: wallTint, w: r3(x1 - x0), h: r3(ph), d: r3(z1 - z0), p: [r3((x0 + x1) / 2), r3(y + ph / 2 - 0.01), r3((z0 + z1) / 2)] }, tag);
    // the cap stands a little proud of the parapet, but never past a party wall
    const gx = x1 - x0 > z1 - z0 ? 0.02 : 0.04, gz = z1 - z0 > x1 - x0 ? 0.02 : 0.04;
    const cx0 = c.party.has(-1) ? Math.max(R.x0, x0 - gx) : x0 - gx, cx1 = c.party.has(1) ? Math.min(R.x1, x1 + gx) : x1 + gx;
    add({ s: 'box', m: P.cap[0], t: P.cap[1], w: r3(cx1 - cx0), h: P.capH, d: r3(z1 - z0 + 2 * gz), p: [r3((cx0 + cx1) / 2), r3(y + ph + P.capH / 2 - 0.01), r3((z0 + z1) / 2)] }, 'parapet cap');
  };
  edge(R.x0, R.x1, R.z0, R.z0 + t, 'parapet'); edge(R.x0, R.x1, R.z1 - t, R.z1, 'parapet');
  for (const sx of [-1, 1]) {
    if (c.party.has(sx) && sx > 0) continue;
    const x0 = sx < 0 ? R.x0 : R.x1 - t;
    edge(x0, x0 + t, R.z0 + t - 0.03, R.z1 - t + 0.03, 'parapet'); sides.push(sx);
  }
  // rain spouts through the parapet foot on the open sides
  for (const sx of [-1, 1]) if (!c.party.has(sx)) for (const f of P.spouts) {
    const z = R.z0 + D * f;
    add({ s: 'box', m: P.spout[0], t: P.spout[1], w: P.spoutLen, h: 0.12, d: 0.16, p: [r3(sx * (W / 2 + P.spoutLen / 2 - t / 2) + cx), r3(y + 0.06), r3(z)] }, 'rain spout');
  }
  // where the chimney will stand (describe.js puts it by a ridge end: along = ±(len/2 - 1.1), across = span × 0.12)
  const along = (h.seed % 2 ? 1 : -1) * ((alongX ? W : D) / 2 - 1.1), across = (alongX ? D : W) * 0.12;
  const chim = alongX ? [cx + along, cz + across] : [cx + across, cz + along];
  const inner = { x0: R.x0 + t + 0.05, x1: R.x1 - t - 0.05, z0: R.z0 + t + 0.05, z1: R.z1 - t - 0.05 };
  const taken = [{ x0: chim[0] - 0.75, x1: chim[0] + 0.75, z0: chim[1] - 0.75, z1: chim[1] + 0.75 }];
  const free = b => b.x0 >= inner.x0 - 1e-6 && b.x1 <= inner.x1 + 1e-6 && b.z0 >= inner.z0 - 1e-6 && b.z1 <= inner.z1 + 1e-6 && !taken.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.z0 < o.z1 && b.z1 > o.z0);
  const take = b => { taken.push(b); return b; };
  const IT = sh.patio, rr = k => rngFor(h.seed, 'patio:' + k)(), lowQ = c.Q?.deco < 1;
  // the stair house (a hatch up from the house below): the back corner farthest from the chimney
  const [sw, sd, sH] = IT.stair;
  const corners = [[inner.x0, inner.z1], [inner.x1, inner.z1], [inner.x0, inner.z0], [inner.x1, inner.z0]].sort((p, q) => Math.hypot(q[0] - chim[0], q[1] - chim[1]) - Math.hypot(p[0] - chim[0], p[1] - chim[1]));
  for (const [kx, kz] of corners) {
    const b = { x0: kx < cx ? kx : kx - sw, x1: kx < cx ? kx + sw : kx, z0: kz < cz ? kz : kz - sd, z1: kz < cz ? kz + sd : kz };
    if (!free(b)) continue;
    take({ ...b, z0: b.z0 - (kz > cz ? 1.1 : 0), z1: b.z1 + (kz > cz ? 0 : 1.1) });   // (its door needs a metre in front)
    const bx = (b.x0 + b.x1) / 2, bz = (b.z0 + b.z1) / 2, fz = kz > cz ? -1 : 1;     // its door faces the roof's middle
    add({ s: 'box', m: wallLook, t: wallTint, w: r3(sw), h: r3(sH), d: r3(sd), p: [r3(bx), r3(y + sH / 2), r3(bz)] }, 'stair house');
    add({ s: 'box', m: P.cap[0], t: P.cap[1], w: r3(sw + 0.24), h: 0.12, d: r3(sd + 0.24), p: [r3(bx), r3(y + sH + 0.06), r3(bz)] }, 'stair house');
    add({ s: 'box', m: 'door', t: L.door || '#7a4a2e', w: 0.86, h: 1.85, d: 0.06, p: [r3(bx), r3(y + 0.95), r3(bz + fz * (sd / 2 + 0.02))] }, 'stair house door');
    break;
  }
  // a pergola (timber posts, beams, slats, a vine) or a striped awning over the front half, a table and chairs under it
  const pw = Math.min(IT.shade[0], inner.x1 - inner.x0 - 0.2), pd = Math.min(IT.shade[1], (inner.z1 - inner.z0) * 0.6);
  if (pw > 1.8 && pd > 1.4 && rr('shade') < IT.odds.shade) {
    const b = { x0: cx - pw / 2, x1: cx + pw / 2, z0: inner.z0 + 0.55, z1: inner.z0 + 0.55 + pd };
    if (free(b)) {
      take(b);
      const H = IT.shadeH, cloth = rr('awning') < IT.odds.awning, ft = st.frameTint || '#d8c0a4';
      for (const [px, pz] of [[b.x0 + 0.08, b.z0 + 0.08], [b.x1 - 0.08, b.z0 + 0.08], [b.x0 + 0.08, b.z1 - 0.08], [b.x1 - 0.08, b.z1 - 0.08]])
        add({ s: 'box', m: 'timber', t: ft, w: 0.14, h: r3(H), d: 0.14, p: [r3(px), r3(y + H / 2), r3(pz)] }, 'pergola post');
      for (const pz of [b.z0 + 0.08, b.z1 - 0.08]) add({ s: 'box', m: 'timber', t: ft, w: r3(pw + 0.3), h: 0.16, d: 0.12, p: [r3(cx), r3(y + H + 0.08), r3(pz)] }, 'pergola beam');
      if (cloth) {
        const cols = IT.awnings[Math.floor(rr('awning colour') * IT.awnings.length)], n = Math.max(3, Math.round(pw / 0.5)), s = pw / n;
        for (let j = 0; j < n; j++) add({ s: 'box', m: 'cloth', t: cols[j % 2], w: r3(s), h: r3(0.04 + (j % 2) * 0.01), d: r3(pd + 0.2), p: [r3(b.x0 + s * (j + 0.5)), r3(y + H + 0.2), r3((b.z0 + b.z1) / 2)] }, 'awning');
      } else {
        const n = Math.max(3, Math.round(pd / 0.35));
        for (let j = 0; j < n; j++) add({ s: 'box', m: 'timber', t: ft, w: r3(pw + 0.2), h: 0.08, d: 0.08, p: [r3(cx), r3(y + H + 0.2), r3(b.z0 + 0.1 + (pd - 0.2) * (j + 0.5) / n)] }, 'pergola slat');
        if (!lowQ) for (let j = 0; j < 4; j++) add({ s: 'blob', m: 'ivy', t: j % 2 ? '#d8f0c0' : '#ffffff', rad: r3(0.35 + rr('vine' + j) * 0.2), p: [r3(b.x0 + pw * (0.15 + 0.7 * rr('vx' + j))), r3(y + H + 0.3), r3(b.z0 + pd * (0.2 + 0.6 * rr('vz' + j)))] }, 'vine');
        add({ s: 'box', m: 'ivy', t: '#e8f8d8', w: 0.3, h: r3(H), d: 0.1, p: [r3(b.x0 + 0.08), r3(y + H / 2), r3(b.z0 + 0.2)] }, 'vine');
      }
      if (rr('table') < IT.odds.table) {
        const tx = cx, tz = (b.z0 + b.z1) / 2;
        add({ s: 'cyl', m: 'planks', t: '#e8d0b0', rt: 0.5, rb: 0.5, h: 0.06, n: 10, p: [r3(tx), r3(y + 0.75), r3(tz)] }, 'table');
        add({ s: 'cyl', m: 'timber', t: '#c8a888', rt: 0.06, rb: 0.1, h: 0.72, n: 6, p: [r3(tx), r3(y + 0.36), r3(tz)] }, 'table');
        const nCh = pw > 2.6 ? 4 : 2;
        for (let k = 0; k < nCh; k++) {
          const a = (k / nCh) * Math.PI * 2 + (nCh === 2 ? Math.PI / 2 : Math.PI / 4), ox = Math.sin(a) * 0.85, oz = Math.cos(a) * 0.85;
          add({ s: 'box', m: 'planks', t: '#dcc0a0', w: 0.42, h: 0.06, d: 0.42, p: [r3(tx + ox), r3(y + 0.45), r3(tz + oz)], r: [0, r3(a), 0] }, 'chair');
          add({ s: 'box', m: 'planks', t: '#dcc0a0', w: 0.42, h: 0.5, d: 0.05, p: [r3(tx + Math.sin(a) * 1.05), r3(y + 0.72), r3(tz + Math.cos(a) * 1.05)], r: [0, r3(a), 0] }, 'chair');
          for (const [lx, lz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) { const q = turn([lx, 0, lz], [0, a, 0]); add({ s: 'box', m: 'timber', t: '#c8a888', w: 0.05, h: 0.42, d: 0.05, p: [r3(tx + ox + q[0]), r3(y + 0.21), r3(tz + oz + q[2])] }, 'chair'); }
        }
      }
    }
  }
  // planters along the front parapet
  if (rr('planters') < IT.odds.planters) {
    const n = Math.max(1, Math.floor((inner.x1 - inner.x0) / IT.planterEvery));
    for (let k = 0; k < n; k++) {
      const x = inner.x0 + (inner.x1 - inner.x0) * (k + 0.5) / n, b = { x0: x - 0.45, x1: x + 0.45, z0: inner.z0, z1: inner.z0 + 0.45 };
      if (!free(b)) continue; take(b);
      add({ s: 'box', m: 'planks', t: '#c89878', w: 0.9, h: 0.42, d: 0.4, p: [r3(x), r3(y + 0.21), r3(inner.z0 + 0.22)] }, 'roof planter');
      add({ s: 'blob', m: 'flowers', t: ['#ffffff', '#ffd8e0', '#fff0c0'][k % 3], rad: 0.3, p: [r3(x), r3(y + 0.55), r3(inner.z0 + 0.22)] }, 'roof planter');
    }
  }
  // clay pots with plants in the free corners
  if (!lowQ && rr('pots') < IT.odds.pots) for (const [kx, kz] of corners) {
    const x = kx < cx ? kx + 0.3 : kx - 0.3, z = kz < cz ? kz + 0.3 : kz - 0.3, b = { x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 };
    if (!free(b)) continue; take(b);
    add({ s: 'cyl', m: 'clay', t: '#d08a6a', rt: 0.25, rb: 0.18, h: 0.45, n: 8, p: [r3(x), r3(y + 0.22), r3(z)] }, 'roof pot');
    add({ s: 'blob', m: 'ivy', t: '#ffffff', rad: 0.32, p: [r3(x), r3(y + 0.62), r3(z)] }, 'roof pot');
  }
  // a washing line across the back
  if (rr('laundry') < IT.odds.laundry) {
    const len = Math.min(IT.lineLen, inner.x1 - inner.x0 - 0.3), lz = inner.z1 - 0.35;
    for (const x0 of [inner.x0 + 0.15, inner.x1 - 0.15 - len]) {
      const b = { x0, x1: x0 + len, z0: lz - 0.35, z1: lz + 0.25 };
      if (len < 1.6 || !free(b)) continue; take(b);
      for (const px of [x0 + 0.05, x0 + len - 0.05]) add({ s: 'box', m: 'timber', t: '#dcc4a8', w: 0.08, h: 1.8, d: 0.08, p: [r3(px), r3(y + 0.9), r3(lz)] }, 'washing line');
      add({ s: 'box', m: 'iron', t: '#d0d0d0', w: r3(len), h: 0.02, d: 0.02, p: [r3(x0 + len / 2), r3(y + 1.72), r3(lz)] }, 'washing line');
      const n = Math.max(2, Math.floor(len / 0.8));
      for (let k = 0; k < n; k++) add({ s: 'box', m: 'cloth', t: IT.washing[(k + h.seed) % IT.washing.length], w: 0.55, h: 0.65, d: 0.03, p: [r3(x0 + len * (k + 0.5) / n), r3(y + 1.36), r3(lz)] }, 'washing');
      break;
    }
  }
  return { kind: 'flat', alongX, len: alongX ? W : D, span: alongX ? D : W, rise: r3(F.h + ph), cx, cz, top, ang: 0, e: 0, th: F.h, slopeFront: false, gOver: 0 };
}

// ---------------------------------------------------------------- mansard: steep lower slopes, a low hipped top
function mansardRoof(sh, c) {
  const { R, top, add, roofK, L } = c, K = roofK, M = sh;
  const W = R.x1 - R.x0, D = R.z1 - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  const e = M.eave, lh = Math.min(M.lowerH, Math.min(W, D) * 0.42), ins = lh / M.lowerPitch;
  const yE = top - e * M.lowerPitch, yT = top + lh, th = K.thick;
  const o = { x0: R.x0 - e, x1: R.x1 + e, z0: R.z0 - e, z1: R.z1 + e }, i = { x0: R.x0 + ins, x1: R.x1 - ins, z0: R.z0 + ins, z1: R.z1 - ins };
  const P = (x, y, z) => [x, y, z];
  add(slopeSlab(K, P(o.x1, yE, o.z0), P(o.x0, yE, o.z0), P(i.x1, yT, i.z0), P(i.x0, yT, i.z0), th), 'roof');      // front
  add(slopeSlab(K, P(o.x0, yE, o.z1), P(o.x1, yE, o.z1), P(i.x0, yT, i.z1), P(i.x1, yT, i.z1), th), 'roof');      // back
  add(slopeSlab(K, P(o.x0, yE, o.z0), P(o.x0, yE, o.z1), P(i.x0, yT, i.z0), P(i.x0, yT, i.z1), th), 'roof');      // left
  add(slopeSlab(K, P(o.x1, yE, o.z1), P(o.x1, yE, o.z0), P(i.x1, yT, i.z1), P(i.x1, yT, i.z0), th), 'roof');      // right
  // hip rolls up the four corners (they cover where the slabs meet), a kerb round the break
  const lift = th + 0.05, rr = K.ridge === 'thick' ? 0.24 : 0.13;
  for (const [ox, oz, ix, iz] of [[o.x0, o.z0, i.x0, i.z0], [o.x1, o.z0, i.x1, i.z0], [o.x0, o.z1, i.x0, i.z1], [o.x1, o.z1, i.x1, i.z1]]) {
    const a = [ox, yE + lift, oz], b = [ix, yT + lift, iz];
    add(K.ridge === 'board' ? beam(a, b, 0.26, 0.18, K.ridgeLook, K.ridgeTint, 'hip') : rod(a, b, rr, K.ridgeLook, K.ridgeTint, 'hip'), 'hip');
  }
  const kl = M.kerb, kt = K.look === 'slate' ? M.kerbTint : c.st.frameTint;
  const kw = 0.22;
  add({ s: 'box', m: kl, t: kt, w: r3(i.x1 - i.x0 + 2 * kw), h: 0.18, d: kw, p: [r3(cx), r3(yT + 0.06), r3(i.z0 - kw / 2 + 0.06)] }, 'mansard kerb');
  add({ s: 'box', m: kl, t: kt, w: r3(i.x1 - i.x0 + 2 * kw), h: 0.18, d: kw, p: [r3(cx), r3(yT + 0.06), r3(i.z1 + kw / 2 - 0.06)] }, 'mansard kerb');
  for (const sx of [-1, 1]) add({ s: 'box', m: kl, t: kt, w: kw, h: 0.17, d: r3(i.z1 - i.z0 + 2 * kw - 0.02), p: [r3(sx < 0 ? i.x0 - kw / 2 + 0.06 : i.x1 + kw / 2 - 0.06), r3(yT + 0.06), r3(cz)] }, 'mansard kerb');
  // the low hipped top on the inner rectangle
  const Ri = { x0: i.x0, x1: i.x1, z0: i.z0, z1: i.z1 };
  const upper = c.hipRoof(Ri, yT, { ...K, eave: M.upperEave }, c.st, L, add, { pitch: M.upperPitch });
  // dormers in the steep front slope (a mansard's attic windows)
  const n = Math.max(0, Math.floor((W - 1) / M.dormerEvery));
  for (let k = 0; k < n; k++) {
    const x = R.x0 + W * (k + 0.5) / n, dw = M.dormer[0], dh = M.dormer[1], z = R.z0 + 0.1, y0 = top + 0.1;
    const st = c.st, wt = st.wall === 'plaster' ? L.plaster : (st.groundTint || '#ffffff');
    const dd = r3((y0 + dh - yE) / M.lowerPitch - e + 0.15);       // reaches back into the slope
    add({ s: 'box', m: st.wall, t: wt, w: dw, h: dh, d: dd, p: [r3(x), r3(y0 + dh / 2), r3(z + dd / 2)] }, 'dormer');
    add({ s: 'quad', m: 'glass', t: c.S.glassTint, w: r3(dw * 0.6), h: r3(dh * 0.62), p: [r3(x), r3(y0 + dh * 0.48), r3(z - 0.02)], r: [0, Math.PI, 0] }, 'dormer window');
    for (const sx of [-1, 1]) add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.1, h: r3(dh * 0.74), d: 0.08, p: [r3(x + sx * dw * 0.32), r3(y0 + dh * 0.48), r3(z - 0.05)] }, 'dormer');
    add({ s: 'box', m: 'timber', t: st.frameTint, w: r3(dw * 0.74), h: 0.1, d: 0.1, p: [r3(x), r3(y0 + 0.1), r3(z - 0.06)] }, 'dormer');
    // its little roof: a wedge (triangle outline stood up, run back into the slope)
    const rh = 0.5;
    add({ s: 'prism', m: K.look, t: K.tint, under: K.under, edge: K.edge, pts: [[r3(-dw / 2 - 0.12), 0], [r3(dw / 2 + 0.12), 0], [0, rh]], h: r3(dd + 0.15), p: [r3(x), r3(y0 + dh - 0.02), r3(z + dd / 2 - 0.08)], r: [r3(-Math.PI / 2), 0, 0] }, 'dormer roof');
  }
  return { kind: 'mansard', alongX: upper.alongX, len: W, span: D, rise: r3(lh + upper.rise), cx, cz, top, ang: upper.ang, e, th, slopeFront: false, gOver: 0, rl: upper.rl };
}

// ---------------------------------------------------------------- saltbox: the ridge toward the street, a long back slope
function saltboxRoof(sh, c) {
  const { R, top, add, roofK: K, L, st } = c;
  const W = R.x1 - R.x0, D = R.z1 - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  const f = sh.ridge, front = D * f, back = D - front, rise = front * sh.pitch, zr = R.z0 + front, e = K.eave, th = K.thick;
  const tf = rise / front, tb = rise / back;
  const party = c.party, ext = sx => party.has(sx) ? -0.01 : K.gableOver;
  const xl = R.x0 - ext(-1), xr = R.x1 + ext(1);
  // front (short, steep) and back (long, low) slabs; their undersides through the wall tops at the eave lines
  add(slopeSlab(K, [xr, top - e * tf, R.z0 - e], [xl, top - e * tf, R.z0 - e], [xr, top + rise, zr], [xl, top + rise, zr], th), 'roof');
  add(slopeSlab(K, [xl, top - e * tb, R.z1 + e], [xr, top - e * tb, R.z1 + e], [xl, top + rise + 0.005, zr - 0.01], [xr, top + rise + 0.005, zr - 0.01], th), 'roof');
  // the ridge cap
  const ry = top + rise + th * 0.7, a = [xl - (party.has(-1) ? -0.03 : 0.05), ry, zr], b = [xr + (party.has(1) ? -0.03 : 0.05), ry, zr];
  if (K.ridge === 'board') add(beam(a, b, 0.36, 0.24, K.ridgeLook, K.ridgeTint, 'ridge'), 'ridge');
  else add(rod(a, b, K.ridge === 'thick' ? 0.34 : 0.17, K.ridgeLook, K.ridgeTint, 'ridge', K.ridge === 'thick' ? 8 : 6), 'ridge');
  // gable triangles at both ends (the wall closes up to the ridge), bargeboards on the open ends
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 0.06) + cx;
    add({ s: 'tri', m: st.gable, t: st.gable === st.wall ? L.plaster : '#ffffff', pts: [[r3(x), r3(top), r3(R.z0)], [r3(x), r3(top), r3(R.z1)], [r3(x), r3(top + rise), r3(zr)]] }, 'gable');
    if (party.has(sx) || !K.barge || !L.deco.bargeboards) continue;
    const bb = K.barge, bx = sx * (W / 2 + K.gableOver + bb.w / 2 + 0.03) + cx, up = th + bb.lift - bb.h / 2;
    add(beam([bx, top - e * tf + up, R.z0 - e], [bx, top + rise + up, zr], bb.w, bb.h, bb.look, bb.tint || st.frameTint, 'bargeboard'), 'bargeboard');
    add(beam([bx + sx * bb.w * 0.6, top + rise + up, zr], [bx + sx * bb.w * 0.6, top - e * tb + up, R.z1 + e], bb.w, bb.h, bb.look, bb.tint || st.frameTint, 'bargeboard'), 'bargeboard');
  }
  return { kind: 'saltbox', alongX: true, len: W, span: D, rise, cx, cz: zr, top, ang: Math.atan(tf), e, th, slopeFront: false, gOver: K.gableOver };
}

// ---------------------------------------------------------------- cross gable: a gabled wing over the door
function crossRoof(sh, c) {
  const { R, top, add, roofK: K, L, st, h } = c;
  const W = R.x1 - R.x0, D = R.z1 - R.z0;
  const alongX = c.party.size > 0 || W >= D;
  const pitch = c.pitch;
  const main = c.gableRoof(R, top, K, st, L, add, { front: !alongX, pitch, party: [...c.party] });
  const tanA = main.rise / (main.span / 2);
  const ww = Math.min(sh.wing, main.len * 0.5), riseW = Math.min(ww / 2 * sh.pitch, main.rise - 0.45);
  if (riseW < 0.8) return main;
  const s = (main.rise - riseW) / tanA - 0.25;                    // from the main ridge out to where the wing's ridge meets the slope
  let wing;
  if (alongX) {
    const mid = (R.x0 + R.x1) / 2, doorX = R.x0 + c.C * (h.door.cell + 0.5) - mid;
    // (a terrace house: the wing's eaves and bargeboards stay clear of a party wall — js/envelope.js, roads & roofs round;
    // the wing slides away from the party side, and a house too narrow for that keeps the plain gable)
    const pad = (K.eave ?? 0.5) + 0.45, lo = -(W / 2 - ww / 2 - 0.3 - (c.party.has(-1) ? pad : 0)), hi = W / 2 - ww / 2 - 0.3 - (c.party.has(1) ? pad : 0);
    if (hi < lo) return main;
    const x = Math.max(lo, Math.min(hi, doorX)) + mid;
    wing = { x0: x - ww / 2, x1: x + ww / 2, z0: R.z0, z1: main.cz - s };
    c.gableRoof(wing, top, K, st, L, add, { front: true, pitch: riseW / (ww / 2), ends: [-1], braces: true });
    gableWindow(add, c.S, st, x, top + riseW * 0.4, R.z0 + 0.06, 0);
  } else {
    const z = main.cz;
    wing = { x0: main.cx + s, x1: R.x1, z0: z - ww / 2, z1: z + ww / 2 };
    c.gableRoof(wing, top, K, st, L, add, { front: false, pitch: riseW / (ww / 2), ends: [1], braces: true });
    gableWindow(add, c.S, st, R.x1 - 0.06, top + riseW * 0.4, z, Math.PI / 2);
  }
  return { ...main, kind: 'gable', slopeFront: false };
}
/** A small window in a wing's gable face (glass and a frame). yaw 0 = facing -z. */
function gableWindow(add, S, st, x, y, z, yaw) {
  const o = (d) => yaw ? [x + d, y, z] : [x, y, z - d];
  add({ s: 'quad', m: 'glass', t: S.glassTint, w: 0.7, h: 0.8, p: o(0.03).map(r3), r: [0, r3(yaw ? Math.PI / 2 : Math.PI), 0] }, 'gable window');
  for (const sx of [-1, 1]) { const q = yaw ? [x + 0.06, y, z + sx * 0.4] : [x + sx * 0.4, y, z - 0.06]; add({ s: 'box', m: 'timber', t: st.frameTint, w: yaw ? 0.08 : 0.1, h: 0.96, d: yaw ? 0.1 : 0.08, p: q.map(r3) }, 'gable window'); }
  for (const sy of [-1, 1]) { const q = yaw ? [x + 0.07, y + sy * 0.45, z] : [x, y + sy * 0.45, z - 0.07]; add({ s: 'box', m: 'timber', t: st.frameTint, w: yaw ? 0.1 : 0.94, h: 0.1, d: yaw ? 0.94 : 0.1, p: q.map(r3) }, 'gable window'); }
}

// ---------------------------------------------------------------- a round corner turret with a cone roof
function turretRoof(sh, c) {
  const { R, top, add, roofK: K, L, st, h } = c;
  const main = c.gableRoof(R, top, K, st, L, add, { front: !c.party.size && (R.x1 - R.x0) < (R.z1 - R.z0), pitch: c.pitch, party: [...c.party] });
  const wc = h.cells[0];
  let sx = h.door.cell < wc / 2 ? 1 : -1;
  if (c.party.has(sx)) sx = -sx;
  if (c.party.has(sx)) return main;
  const T = sh, r = T.r, x = (sx < 0 ? R.x0 : R.x1) - sx * T.inset, z = R.z0 + T.inset;
  const yb = c.floorY + (c.storeys > 1 ? c.C : T.foot), yt = top + T.above, n = T.sides;
  const wl = st.wall, wt = wl === 'plaster' ? L.plaster : (st.groundTint || '#ffffff');
  add({ s: 'cyl', m: wl, t: wt, rt: r, rb: r, h: r3(yt - yb), n, p: [r3(x), r3((yt + yb) / 2), r3(z)] }, 'turret');
  add({ s: 'cone', m: st.quoin || 'stone', t: st.quoinTint || '#d8d0c4', rb: r3(r + 0.02), h: T.corbel, n, p: [r3(x), r3(yb - T.corbel / 2 + 0.01), r3(z)], r: [Math.PI, 0, 0] }, 'turret corbel');
  add({ s: 'cyl', m: 'timber', t: st.frameTint, rt: r3(r + 0.06), rb: r3(r + 0.06), h: 0.16, n, p: [r3(x), r3(yb + 0.08), r3(z)] }, 'turret band');
  add({ s: 'cyl', m: 'timber', t: st.frameTint, rt: r3(r + 0.06), rb: r3(r + 0.06), h: 0.16, n, p: [r3(x), r3(yt - 0.08), r3(z)] }, 'turret band');
  // windows on its outer faces
  for (const a of [sx * Math.PI / 2, Math.PI + sx * Math.PI / 4]) {
    const wy = Math.max(yb + 0.9, (yb + yt) / 2), ox = Math.sin(a) * (r + 0.015), oz = Math.cos(a) * (r + 0.015);
    add({ s: 'quad', m: 'glass', t: c.S.glassTint, w: 0.46, h: 0.7, p: [r3(x + ox), r3(wy), r3(z + oz)], r: [0, r3(a), 0] }, 'turret window');
    add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.62, h: 0.1, d: 0.1, p: [r3(x + ox * 1.02), r3(wy - 0.4), r3(z + oz * 1.02)], r: [0, r3(a), 0] }, 'turret window');
  }
  // the cone roof and its finial
  const rb = r + T.eave, ch = rb * T.cone;
  add({ s: 'cone', m: K.look, t: K.tint, rb: r3(rb), h: r3(ch), n, p: [r3(x), r3(yt + ch / 2 - 0.02), r3(z)] }, 'turret roof');
  add({ s: 'cyl', m: K.look, t: K.tint, rt: r3(rb), rb: r3(rb), h: 0.06, n, p: [r3(x), r3(yt - 0.05), r3(z)] }, 'turret roof');
  add({ s: 'cyl', m: 'iron', t: '#ffffff', rt: 0.03, rb: 0.06, h: 0.9, n: 6, p: [r3(x), r3(yt + ch + 0.4), r3(z)] }, 'finial');
  add({ s: 'blob', m: 'iron', t: '#e8c070', rad: 0.11, p: [r3(x), r3(yt + ch + 0.86), r3(z)] }, 'finial');
  return main;
}

// ---------------------------------------------------------------- dressings over every slab: barrel tiles, sod tufts
/**
 * Modelled barrel tiles (roofK.tubes) and turf tufts (roofK.tufts) over the roof slabs added since parts[from]. Barrel
 * tiles: rows of half-round tiles (a cylinder half sunk in the slab, so its ends are closed) running down each slope;
 * a worn roof (tubes.worn) breaks the last courses at the eaves into single tiles, some missing, some slipped.
 */
export function roofDressing(parts, from, K, h, quality, add) {
  const T = K.tubes, U = K.tufts;
  if (!T && !U) return;
  const slabs = parts.slice(from).filter(p => p.tag === 'roof' && (p.s === 'box' || p.s === 'prism'));
  const r = rngFor(h.seed, 'roof dressing');
  const low = quality === 'low';
  for (const p of slabs) {
    const outline = p.s === 'box' ? [[-p.w / 2, -p.d / 2], [p.w / 2, -p.d / 2], [p.w / 2, p.d / 2], [-p.w / 2, p.d / 2]] : p.pts;
    const xs = outline.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), y = p.h / 2;
    const toHouse = (lx, ly, lz) => { const q = turn([lx, ly, lz], p.r); return [q[0] + p.p[0], q[1] + p.p[1], q[2] + p.p[2]]; };
    const span = x => {                                         // where a line along z at x crosses the outline
      const zs = [];
      for (let i = 0; i < outline.length; i++) {
        const [ax, az] = outline[i], [bx, bz] = outline[(i + 1) % outline.length];
        if ((ax <= x && bx > x) || (bx <= x && ax > x)) zs.push(az + (bz - az) * (x - ax) / (bx - ax));
      }
      return zs.length >= 2 ? [Math.min(...zs), Math.max(...zs)] : null;
    };
    if (T) {
      const every = T.every * (low ? T.lowEvery : 1), rows = Math.floor((x1 - x0 - 2 * T.r) / every), n = Math.max(2, T.n - (low ? 1 : 0));
      const lift = y + T.r * T.lift;
      for (let k = 0; k <= rows; k++) {
        const x = x0 + T.r + (x1 - x0 - 2 * T.r - rows * every) / 2 + k * every, s = span(x);
        if (!s || s[1] - s[0] < T.r * 3) continue;
        let za = s[0] + 0.03, zb = s[1] - 0.03;
        // which end is the eave (the lower one in the house frame)
        const ya = toHouse(x, lift, za)[1], yb = toHouse(x, lift, zb)[1], eaveAtB = yb < ya, tint = T.tints[Math.floor(r() * T.tints.length)];
        if (T.worn && !low) {
          const W_ = T.worn, single = Math.min(W_.courses, Math.floor((zb - za) / T.tile) - 1);
          const cut = eaveAtB ? zb - single * T.tile : za + single * T.tile;
          for (let j = 0; j < single; j++) {
            const ta = eaveAtB ? cut + j * T.tile : cut - (j + 1) * T.tile, tb = ta + T.tile - 0.02;
            const roll = r();
            if (roll < W_.missing * (j + 1) / single) continue;            // gone: the bare channel shows (more near the eave)
            let a = [x, lift, ta], b = [x, lift, tb];
            if (roll < (W_.missing + W_.slipped) * (j + 1) / single) {       // slipped: slid down the slope, its lower end lifted
              const sl = W_.slip * (0.5 + r()), dz = eaveAtB ? sl : -sl;
              a = [x + (r() - 0.5) * 0.1, lift + (eaveAtB ? 0 : 0.06), ta + dz]; b = [x + (r() - 0.5) * 0.1, lift + (eaveAtB ? 0.06 : 0), tb + dz];
            }
            add(halfTube(toHouse(...a), toHouse(...b), T.r, n, K.tubeLook, tint, 'roof tile'), 'roof tile');
          }
          if (eaveAtB) zb = cut - 0.02; else za = cut + 0.02;
        }
        if (zb - za > 0.1) add(halfTube(toHouse(x, lift, za), toHouse(x, lift, zb), T.r, n, K.tubeLook, tint, 'roof tiles'), 'roof tiles');
      }
    }
    if (U) {
      const every = U.every * (low ? 1.6 : 1);
      for (let gx = x0 + every / 2; gx < x1; gx += every) {
        const s = span(gx); if (!s) continue;
        for (let gz = s[0] + every / 2; gz < s[1] - 0.2; gz += every) {
          const rad = U.r[0] + (U.r[1] - U.r[0]) * r(), jx = Math.max(x0 + rad, Math.min(x1 - rad, gx + (r() - 0.5) * every * 0.6)), sj = span(jx); if (!sj || gz < sj[0] + 0.25 || gz > sj[1] - 0.25) continue;
          const flower = r() < U.flowers;
          add({ s: 'blob', m: flower ? 'flowers' : K.look, t: flower ? '#ffffff' : U.tints[Math.floor(r() * U.tints.length)], rad: r3(rad), p: toHouse(jx, y - 0.02, gz).map(r3) }, flower ? 'sod flowers' : 'sod tuft');
        }
      }
    }
  }
}
