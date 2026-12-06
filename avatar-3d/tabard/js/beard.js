// Tabard beards with volume + hair extras (O15, 2026-12-06). Built INTO the hair layer's one mesh (js/hair.js build):
// the same strand picture, colour and shading as the head hair, no extra draw call, carried into the far mesh (js/lod.js)
// like the hair. Everything here writes head-space points (js/hair.js: origin inside the skull, θ from straight up,
// φ round from the face toward the character's left) through the hair builder's own helpers (`kit`).
//
// BEARDS (data/beards.json): fitted to THIS body's face from its landmarks (models/<body>_face.json `head`, the Head
// bone's frame → head space): the jaw line, the mouth corners, the lips, under the nose, the cheekbones, the sideburns.
//   shell    the beard on the face: from its top line (under the lower lip, round the mouth corners, up the cheek to the
//            sideburn — `cheek` says how high) down the skin to just under the jaw, thickening to `lift`; then hanging
//            `drop` below the jaw (most at the chin, `point` makes it pointed, 0 boxed) with ragged tips, an underside
//            back to the throat, and a strip of single hairs at its top edge (the painted roots on the face lie under it)
//   stache   the moustache: under the nose, over the top of the upper lip, drooping round the mouth (`droop`); `curl`
//            adds handlebar ends that turn up
//   chain    swinging strands from the chin (forked, braided): the hair layer's tails (physics, neck + chest colliders)
//   curtain  a swinging sheet from the jaw over the chest (long full beard)
// The lips stay clear (the painted talking mouth shows), and a beard never covers the eyes or the nose.
// O17 (2026-12-06): drawn with the beard picture (js/hair-paint.js `beard`: matte, no head-hair shine band — that lay
// across the cheeks as pale streaks under an open visor), the top edge's single hairs lifted to the beard's tone.
//
// EXTRAS (look.hairExtra { id, color }): ribbon, beads, flower, headband, braid rings — dyed by the vertex colour (tint 0:
// the picture's own light grey × the dye), placed on the style's tails when it has them, else at the temples / on the
// hair's outside. js/hair.js leaves out the ones a hat covers.
const DEG = Math.PI / 180, TAU = Math.PI * 2;

/** The landmarks the beards are fitted to, in head space (angles in degrees). Mirrored pairs are averaged (|φ|). */
export function beardLandmarks(F, Minv) {
  const H = F?.head; if (!H) return null;
  const e = Minv.elements;
  const tf = p => [e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]];
  const sph = p => { const r = Math.hypot(p[0], p[1], p[2]); return { r, th: Math.acos(Math.max(-1, Math.min(1, p[1] / r))) / DEG, ph: Math.atan2(p[0], p[2]) / DEG, p }; };
  const one = k => sph(tf(H[k]));
  const pair = k => { const a = one(k + '_l'), b = one(k + '_r'); return { th: (a.th + b.th) / 2, ph: (Math.abs(a.ph) + Math.abs(b.ph)) / 2, r: (a.r + b.r) / 2 }; };
  const jaw = s => H['jaw_' + s].map(q => sph(tf(q))).map(q => [Math.abs(q.ph), q.th]).sort((a, b) => a[0] - b[0]);
  return {
    sb: pair('sideburn_bottom'), mc: pair('mouth_corner'), cb: pair('cheekbone'), nos: pair('nostril'),
    sub: one('subnasale'), lu: one('lip_upper'), mo: one('mouth'), ll: one('lip_lower'), chin: one('chin'), cbot: one('chin_bottom'),
    jawL: jaw('l'), jawR: jaw('r'),
  };
}
const interp = (A, x) => {
  if (x <= A[0][0]) return A[0][1];
  for (let i = 1; i < A.length; i++) if (x <= A[i][0]) { const t = (x - A[i - 1][0]) / ((A[i][0] - A[i - 1][0]) || 1); return A[i - 1][1] + (A[i][1] - A[i - 1][1]) * t; }
  return A[A.length - 1][1];
};
const lerp = (a, b, t) => a + (b - a) * t;

/** One beard style (its pieces) into the builder: statics to B.st, swinging parts to B.dy (chains in Ph). */
export function buildBeard(B, K, L, style, kit, Ph, shape) {
  if (!L || !style?.pieces?.length) return;
  for (const P of style.pieces) {
    if (P.kind === 'shell') buildShell(B, K, L, P, kit);
    else if (P.kind === 'stache') buildStache(B, K, L, P, kit);
    else if (P.kind === 'chain') buildChains(B, K, L, P, kit, Ph, shape);
    else if (P.kind === 'curtain') buildCurtain(B, K, L, P, kit, Ph);
  }
}
const jawOf = L => ph => interp(ph >= 0 ? L.jawL : L.jawR, Math.abs(ph));

function buildShell(B, K, L, S, kit) {
  const { V3, vert, quad, regUV, smooth } = kit;
  const b = B.st, jawTh = jawOf(L), cheek = S.cheek ?? 1;
  const phSb = L.sb.ph, phMc = L.mc.ph;
  const phMax = S.spanMc ? phMc * S.spanMc : phSb * (S.span ?? 1), phMin = S.innerMc ? phMc * S.innerMc : 0;
  // the top line, |φ| → θ: under the lower lip, round the mouth corner, up the cheek to the sideburn
  const knots = [[0, L.ll.th + 2.5], [phMc * 0.72, L.ll.th + 2], [phMc * 1.12, L.mc.th - 1.5],
    [Math.max(phMc * 1.3, L.cb.ph), lerp(jawTh(L.cb.ph) - 3, L.cb.th + 8, cheek)], [Math.max(phMc * 1.5, phSb), lerp(jawTh(phSb) - 5, L.sb.th, cheek)]];
  for (let i = 1; i < knots.length; i++) if (knots[i][0] <= knots[i - 1][0]) knots[i][0] = knots[i - 1][0] + 1;
  const topTh = a => S.top === 'jaw' ? jawTh(a) - (S.band ?? 6) : interp(knots, a);
  const phDrop = S.spanMc ? phMax * 1.05 : phSb * 0.98;
  const dropAt = a => (S.drop || 0) * Math.pow(Math.cos(Math.min(1, a / phDrop) * Math.PI / 2), S.point ?? 1);
  // thinner toward the patch's own side edges (the sideburn end of a full beard meets the head hair's sideburn)
  const edgeW = a => { const d = Math.min(phMax - a, phMin ? a - phMin : Infinity); return 0.35 + 0.65 * smooth(d / Math.max(6, (phMax - phMin) * 0.22)); };
  const NS = S.rows || 5, NH = 3;
  /** one column: its points, v down the picture, shade */
  const column = ph => {
    const a = Math.abs(ph), top = topTh(a), jaw = Math.max(top + 5, jawTh(ph) + (S.under ?? 4));
    const lift = (S.lift || 0.006) * edgeW(a), dr = dropAt(a) * K.k;
    const pts = [], v = [], ao = [];
    for (let j = 0; j <= NS; j++) {
      const t = j / NS, th = top + (jaw - top) * t;
      pts.push(K.S(th, ph, lift * smooth(t / 0.55) + 0.0009 + 0.003 * smooth((th - 110) / 30))); v.push(0.04 + 0.56 * t); ao.push(0.95 + 0.05 * t);
    }
    const J = pts[NS], hz = V3.norm([J[0], 0, J[2]]), dir = V3.norm(V3.add([0, -1, 0], V3.mul(hz, S.fwd ?? 0.3)));
    for (let s = 1; s <= NH; s++) {
      const t = s / NH;
      let p = V3.add(V3.add(J, V3.mul(dir, dr * t)), V3.mul(hz, dr * 0.12 * Math.sin(Math.PI * t)));
      p = K.outside(p, lift * 0.6 + 0.002);
      pts.push(p); v.push(0.6 + 0.2 * t); ao.push(1 - 0.08 * t);
    }
    const bot = pts[pts.length - 1];
    const tip = K.outside(V3.add(bot, V3.mul(dir, (S.tips ?? 0.008) * K.k)), 0.0015);
    pts.push(tip); v.push(1); ao.push(0.8);
    // the underside, from the bottom back to the throat (only where it hangs)
    const N = K.S(jaw + (S.back ?? 24), ph, 0.003), mid = K.outside(V3.lerp(bot, N, 0.5), 0.004);
    return { pts, v, ao, under: [bot, mid, N], hang: dr, top, lift };
  };
  const grid = (ph0, ph1, nCols) => {
    const C = []; for (let c = 0; c < nCols; c++) C.push(column(ph0 + (ph1 - ph0) * c / (nCols - 1)));
    const per = S.per || 4, R = C[0].pts.length;
    for (let c0 = 0; c0 < nCols - 1; c0 += per) {
      const c1 = Math.min(nCols - 1, c0 + per), w = c1 - c0 + 1;
      // the beard
      let base = b.pos.length / 3;
      // normals lean up (a beard faces down and away from the key light: drawn with its own normals it read far darker
      // than the head hair of the same colour)
      for (let r = 0; r < R; r++) for (let c = c0; c <= c1; c++) { const q = C[c]; vert(b, q.pts[r], V3.norm(V3.add(V3.norm(q.pts[r]), [0, 0.7, 0])), regUV(S.tex || 'beard', (c - c0) / per, q.v[r]), q.ao[r] * (S.ao ?? 1)); }
      for (let r = 0; r < R - 1; r++) for (let c = 0; c + 1 < w; c++) { const a = base + r * w + c; quad(b, a, a + 1, a + w, a + w + 1); }
      // the underside (dark, under the hanging part)
      if (C.some(q => q.hang > 0.004)) {
        base = b.pos.length / 3;
        for (let r = 0; r < 3; r++) for (let c = c0; c <= c1; c++) { const p = C[c].under[r]; vert(b, p, V3.norm(V3.add(p, [0, -0.5, 0])), regUV('beard', (c - c0) / per, 0.3 + 0.12 * r), 0.55); }
        for (let r = 0; r < 2; r++) for (let c = 0; c + 1 < w; c++) { const a = base + r * w + c; quad(b, a, a + 1, a + w, a + w + 1); }
      }
      // single hairs at the top edge, up onto the cheek (short under the lip)
      base = b.pos.length / 3;
      for (let r = 0; r < 2; r++) for (let c = c0; c <= c1; c++) {
        const ph = ph0 + (ph1 - ph0) * c / (nCols - 1), a = Math.abs(ph), q = C[c];
        const len = S.top === 'jaw' ? 3 : a < phMc * 1.15 ? 1.2 : (S.edge ?? 5);
        const th = r === 0 ? q.top + 3 : q.top - len;
        // O17: lifted to the beard's own tone (the edge picture is the head hairline's dark roots: a near-black ragged band)
        vert(b, K.S(th, ph, 0.0005), V3.norm(K.S(th, ph, 0)), regUV('edge', (c - c0) / per, r), 1.3);
      }
      for (let c = 0; c + 1 < w; c++) { const a = base + c; quad(b, a, a + 1, a + w, a + w + 1); }
    }
  };
  const nCols = S.cols || Math.max(6, Math.round((phMax - phMin) / 7));
  if (phMin > 0) { grid(phMin, phMax, nCols); grid(-phMax, -phMin, nCols); }
  else grid(-phMax, phMax, S.cols || Math.max(9, Math.round(phMax * 2 / 7)));
}

function buildStache(B, K, L, S, kit) {
  const { V3, vert, quad, regUV, card } = kit;
  const b = B.st, phMc = L.mc.ph, phW = phMc * (S.span ?? 1.05), cols = S.cols || 12;
  const thS = L.sub.th + 1.2, thM = L.mo.th, thC = L.chin.th, mid = L.lu.th * 0.45 + thM * 0.55;
  const top = a => thS + Math.max(0, (L.mc.th - 2 - thS)) * 0.42 * Math.min(1.4, a / phMc) ** 2;
  const bot = a => Math.max(top(a) + 2.5, mid + (S.droop ?? 0.4) * Math.min(1, a / phW) ** 2.2 * (thC - thM) * 0.9 + 1.5 * Math.min(1, a / phMc) ** 2);
  const thick = (S.thick || 0.005);
  const w = a => 0.5 + 0.5 * Math.cos(Math.min(1, a / phW) * Math.PI / 2) ** 0.6;
  const rows = [[0, 0.0006, 0.22], [0.35, 0.9, 0.42], [0.75, 1, 0.66], [1, 0.75, 0.8], ['tip', 0.45, 1]];
  const per = 4;
  for (let c0 = 0; c0 < cols - 1; c0 += per) {
    const c1 = Math.min(cols - 1, c0 + per), n = c1 - c0 + 1, base = b.pos.length / 3;
    for (const [t, lk, v] of rows) for (let c = c0; c <= c1; c++) {
      const ph = -phW + 2 * phW * c / (cols - 1), a = Math.abs(ph), t0 = top(a), t1 = bot(a);
      const th = t === 'tip' ? t1 + 2.4 : t0 + (t1 - t0) * t, lift = t === 0 ? lk : thick * lk * w(a) + 0.0008;
      const p = K.S(th, ph, lift + 0.0008);
      vert(b, p, V3.norm(V3.add(V3.norm(p), [0, 0.35, 0])), regUV('beard', (c - c0) / per, v), t === 'tip' ? 0.85 : 1);
    }
    for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c + 1 < n; c++) { const a = base + r * n + c; quad(b, a, a + 1, a + n, a + n + 1); }
  }
  // handlebar ends: from each end, out along the face and turning up in a curl
  if (S.curl) for (const s of [-1, 1]) {
    const ph = s * phW, a = phW, th0 = (top(a) + bot(a)) / 2;
    const root = K.S(th0, ph, thick * 0.7);
    const out = V3.mul(K.eastT(ph), s), up = V3.norm(V3.cross(V3.norm(root), out).map(x => x * s));
    const upv = up[1] < 0 ? V3.mul(up, -1) : up;
    const Rr = S.curl * K.k * 0.42, pts = [];
    for (let i = 0; i <= 8; i++) {
      const ang = i / 8 * 230 * DEG;
      let p = V3.add(V3.add(root, V3.mul(out, Rr * Math.sin(ang) + Rr * 0.4 * (i / 8))), V3.mul(upv, Rr * (1 - Math.cos(ang)) - Rr * 0.25 * Math.sin(ang)));
      p = K.outside(p, thick * 0.6);
      pts.push(p);
    }
    card(b, pts, thick * 2.2 * K.k, 'lock', { taper: 0.25, bow: 0.3 });
  }
}

function buildChains(B, K, L, S, kit, Ph, shape) {
  const jawTh = jawOf(L);
  for (const ph of S.at || [0]) {
    const th = jawTh(ph) + (S.dth ?? 4), s = Math.sign(ph), d = S.dir || [0.12, -1, 0.4];
    // hangs down and a little forward along the chest from under the beard; a stiff bend (no kink where it meets the
    // chest) and a weak pull to that shape, so it rests on the chest and only sways (lead review 2026-12-06)
    kit.buildTail(B, K, { kind: 'tail', at: [[th, ph]], style: S.style || 'tail', length: S.length || 0.12, width: S.width || 0.04, tie: false,
      dir: [s * d[0], d[1], d[2]], droop: S.droop ?? 0.04, lift: S.lift ?? 0.009, segs: S.segs || 7, pull: S.pull || [0.06, 0.012], bend: S.bend ?? 1 }, Ph, shape);
    Ph.chains[Ph.chains.length - 1].beard = true;
  }
}

function buildCurtain(B, K, L, S, kit, Ph) {
  const { V3, quad, regUV, addChain, dvert } = kit;
  const jawTh = jawOf(L), cols = S.cols || 9, rows = S.rows || 6, phC = L.sb.ph * (S.span ?? 0.6), b = B.dy, inner = 0.006;
  const first = Ph.chains.length;
  for (let c = 0; c < cols; c++) {
    const ph = -phC + 2 * phC * c / (cols - 1), wv = Math.cos(Math.abs(ph) / phC * Math.PI / 2) ** 0.7;
    const hz0 = V3.norm(K.S(90, ph, 0).map((x, i) => (i === 1 ? 0 : x)));
    // rooted inside the shell's hanging part (so the sheet carries on from it, no gap), then down over the chest
    const sd = (S.shellDrop ?? 0.02) * K.k * Math.cos(Math.min(1, Math.abs(ph) / (L.sb.ph * 0.98)) * Math.PI / 2);
    const root = K.outside(V3.add(K.S(jawTh(ph) + 3, ph, (S.lift ?? 0.008)), V3.mul(V3.norm(V3.add([0, -1, 0], V3.mul(hz0, 0.3))), sd * 0.6)), 0.006);
    // straight down and a little forward for every column (out along each column's own bearing it fanned out sideways)
    let dir = V3.norm([-Math.sin(ph * DEG) * 0.22, -1, 0.12]);   // the sides draw in toward a rounded point
    const seg = (S.length || 0.13) * K.k * (0.35 + 0.65 * wv) / (rows - 1), pts = [root];
    let p = root;
    for (let i = 1; i < rows; i++) { p = K.outside(V3.add(p, V3.mul(dir, seg)), 0.012); pts.push(p); dir = V3.norm(V3.add(dir, [0, -0.25, 0])); }
    addChain(Ph, pts, { pinned: 2, pull: [0.4, 0.1], rad: 0.012 * K.k, kind: 'col', side0: K.eastT(ph), bend: 0.4 });
    Ph.chains[Ph.chains.length - 1].beard = true;
  }
  for (let c = 0; c + 1 < cols; c++) {
    const A = Ph.chains[first + c].ids, Bc = Ph.chains[first + c + 1].ids;
    for (let r = 0; r < rows; r++) Ph.links.push([A[r], Bc[r], 0.6]);
  }
  for (let c = 0; c < cols; c++) Ph.chains[first + c].sheet = { first, cols, c };
  const per = 4, panels = Math.ceil((cols - 1) / per), sub = 2, R = (rows - 1) * sub;
  for (const [off, ao] of [[0, 1], [-inner, 0.6]]) for (let pn = 0; pn < panels; pn++) {
    const c0 = pn * per, c1 = Math.min(cols - 1, c0 + per), w = c1 - c0 + 1, base = b.pos.length / 3;
    for (let s = 0; s <= R; s++) for (let c = c0; c <= c1; c++) {
      const t = s / R;
      dvert(b, first + c, s / sub, 0, off * K.k, 0, 1, regUV('beard', (c - c0) / per, 0.1 + 0.9 * t), ao * (1 - 0.12 * t));
    }
    for (let s = 0; s < R; s++) for (let c = 0; c + 1 < w; c++) { const a = base + s * w + c; quad(b, a, a + 1, a + w, a + w + 1); }
  }
}

// ------------------------------------------------------------------------------------------------ hair extras (O15c)
const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
/** '#rrggbb' → linear RGB (vertex colours are linear). */
export function linRGB(hex) { const n = parseInt(String(hex || '#ffffff').replace('#', ''), 16); return [lin((n >> 16) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)]; }
/** Dye the vertices [from, end) of a builder bucket (their shade already in col). */
function dye(b, from, rgb) { for (let i = from; i < b.pos.length / 3; i++) for (let c = 0; c < 3; c++) b.col[i * 4 + c] *= rgb[c]; for (let i = from; i < b.tint.length; i++) b.tint[i] = 0; }
const GOLD = [0.75, 0.52, 0.16], LEAF = [0.11, 0.3, 0.08];

/**
 * One extra into the builder. E = { id, rgb, outer(θ, φ) → the hair's outside radius there (head space, m), tails: the
 * style's hair tail chains [{ ci, n, w0, seg }], covered(p) → a hat lies over this point, line(φ) → the style's hairline θ }.
 */
export function buildExtra(B, K, E, kit) {
  const { V3 } = kit;
  const at = (th, ph, up = 0.002) => { const d = V3.norm(K.S(th, ph, 0)); return V3.mul(d, E.outer(th, ph) + up * K.k); };
  if (E.id === 'headband') return headband(B, K, E, kit, at);
  if (E.id === 'flower') { const p = at(64, 80, 0.004); if (!E.covered(p)) flower(B, K, E, kit, p); return; }
  if (E.id === 'ribbon') {
    const t = E.tails[0];
    if (t) { const root = t.root, p = V3.add(root, V3.mul(V3.norm(root), t.w0 * 0.35)); if (!E.covered(p)) bow(B, K, E, kit, p); return; }
    const p = at(96, 180, 0.004); if (!E.covered(p)) bow(B, K, E, kit, p); return;
  }
  if (E.id === 'beads' || E.id === 'rings') {
    if (E.tails.length) { for (const t of E.tails.slice(0, 4)) onTail(B, K, E, kit, t); return; }
    for (const s of [-1, 1]) templeBraid(B, K, E, kit, s, at);
  }
}

function headband(B, K, E, kit, at) {
  const { V3, vert, quad, regUV } = kit;
  const b = B.st, N = 48, per = 6, band = ph => 57 + 33 * (1 - Math.cos(ph * DEG)) / 2;
  if (E.covered(at(band(0), 0)) || E.covered(at(band(90), 90)) || E.covered(at(band(-90), -90))) return;   // under a hat
  const from = b.pos.length / 3;
  const ring = [];
  for (let i = 0; i <= N; i++) {
    const ph = -180 + 360 * i / N, th = band(ph);
    const r = Math.max(E.outer(th - 4, ph), E.outer(th, ph), E.outer(th + 4, ph)) + 0.0015 * K.k;
    ring.push([th, ph, r]);
  }
  for (let p0 = 0; p0 < N; p0 += per) {
    const base = b.pos.length / 3;
    for (let i = p0; i <= p0 + per; i++) for (let j = 0; j < 2; j++) {
      const [th, ph, r] = ring[i], t = th + (j ? 3.4 : -3.4), d = V3.norm(K.S(t, ph, 0));
      vert(b, V3.mul(d, r), d, regUV('band', (i - p0) / per, j), 1, 1, 0);
    }
    for (let i = 0; i < per; i++) { const a = base + i * 2; quad(b, a, a + 2, a + 1, a + 3); }
  }
  dye(b, from, E.rgb);
}

/** A small closed blob (bead / ring) round centre c along `axis`: rings of radius r(t) — static. */
function blob(b, kit, c, axis, len, rad, prof, reg, sides = 6) {
  const { V3, vert, quad, regUV } = kit;
  const ax = V3.norm(axis), s0 = V3.norm(V3.cross(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), s1 = V3.cross(ax, s0);
  const base = b.pos.length / 3;
  prof.forEach(([t, k], j) => {
    for (let i = 0; i <= sides; i++) {
      const a = i / sides * TAU, d = V3.add(V3.mul(s0, Math.cos(a)), V3.mul(s1, Math.sin(a)));
      vert(b, V3.add(V3.add(c, V3.mul(ax, (t - 0.5) * len)), V3.mul(d, rad * k)), d, regUV(reg, i / sides, j / (prof.length - 1)), 1, 1, 0);
    }
  });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < sides; i++) { const a = base + j * (sides + 1) + i; quad(b, a, a + 1, a + sides + 1, a + sides + 2); }
}
const BEAD = [[0, 0.2], [0.2, 0.8], [0.5, 1], [0.8, 0.8], [1, 0.2]], RING = [[0, 1], [0.5, 1.08], [1, 1]];

function flower(B, K, E, kit, p0) {
  const { V3, vert, quad, regUV } = kit;
  const b = B.st, n = V3.norm(p0), e = V3.norm(V3.cross([0, 1, 0], n)), u = V3.cross(n, e), s = 0.022 * K.k;
  let from = b.pos.length / 3;
  for (const [k, r0, cnt, off, lift] of [[0, 1, 6, 0, 0.002], [1, 0.72, 5, 0.5, 0.006]]) {
    for (let i = 0; i < cnt; i++) {
      const a = (i + off) / cnt * TAU, dir = V3.add(V3.mul(e, Math.cos(a)), V3.mul(u, Math.sin(a))), side = V3.cross(n, dir);
      const L = s * r0, W = L * 0.42, c = V3.add(p0, V3.mul(n, lift * K.k));
      const tip = V3.add(V3.add(c, V3.mul(dir, L)), V3.mul(n, L * (0.25 + 0.2 * k)));
      const base = b.pos.length / 3;
      for (const [q, uu, vv] of [[V3.add(c, V3.mul(side, -W * 0.25)), 0.35, 1], [V3.add(c, V3.mul(side, W * 0.25)), 0.65, 1],
        [V3.add(V3.add(c, V3.mul(dir, L * 0.55)), V3.mul(side, -W)), 0, 0.45], [V3.add(V3.add(c, V3.mul(dir, L * 0.55)), V3.mul(side, W)), 1, 0.45],
        [V3.add(tip, V3.mul(side, -W * 0.5)), 0.15, 0.02], [V3.add(tip, V3.mul(side, W * 0.5)), 0.85, 0.02]]) vert(b, q, n, regUV('petal', uu, vv), 1 - 0.12 * k, 1, 0);
      quad(b, base, base + 1, base + 2, base + 3); quad(b, base + 2, base + 3, base + 4, base + 5);
    }
  }
  dye(b, from, E.rgb);
  from = b.pos.length / 3;
  blob(b, kit, V3.add(p0, V3.mul(n, 0.009 * K.k)), n, 0.008 * K.k, 0.006 * K.k, BEAD, 'bead');
  dye(b, from, GOLD);
  from = b.pos.length / 3;
  for (const a of [200, 250]) {   // two leaves tucked behind, pointing back and down
    const dir = V3.add(V3.mul(e, Math.cos(a * DEG)), V3.mul(u, Math.sin(a * DEG))), side = V3.cross(n, dir), L = s * 1.25, W = L * 0.35, base = b.pos.length / 3;
    for (const [q, uu, vv] of [[V3.add(p0, V3.mul(side, -W * 0.2)), 0.4, 1], [V3.add(p0, V3.mul(side, W * 0.2)), 0.6, 1],
      [V3.add(V3.add(p0, V3.mul(dir, L * 0.5)), V3.mul(side, -W)), 0, 0.5], [V3.add(V3.add(p0, V3.mul(dir, L * 0.5)), V3.mul(side, W)), 1, 0.5],
      [V3.add(p0, V3.mul(dir, L)), 0.45, 0], [V3.add(p0, V3.mul(dir, L)), 0.55, 0]]) vert(b, q, n, regUV('leaf', uu, vv), 0.9, 1, 0);
    quad(b, base, base + 1, base + 2, base + 3); quad(b, base + 2, base + 3, base + 4, base + 5);
  }
  dye(b, from, LEAF);
}

function bow(B, K, E, kit, p0) {
  const { V3, card, vert, quad, regUV } = kit;
  const b = B.st, n = V3.norm(p0), e = V3.norm(V3.cross([0, 1, 0], n)), u = V3.cross(n, e), s = 0.026 * K.k, w = 0.011 * K.k;
  const from = b.pos.length / 3;
  for (const sd of [-1, 1]) {   // two loops: a teardrop outline lying on the hair
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const a = i / 10 * TAU, x = (1 - Math.cos(a)) / 2 * s, y = Math.sin(a) * s * 0.42 * (1 - Math.cos(a)) / 2 * 1.6;
      pts.push(V3.add(V3.add(V3.add(p0, V3.mul(e, sd * x)), V3.mul(u, y + x * 0.25)), V3.mul(n, 0.003 * K.k * Math.sin(a / 2))));
    }
    card(b, pts, w, 'ribbon', { taper: 1, bow: 0.05 });
  }
  for (const sd of [-1, 1]) {   // two tails hanging down
    const pts = [];
    for (let i = 0; i <= 4; i++) { const t = i / 4; pts.push(V3.add(V3.add(V3.add(p0, V3.mul(u, -s * 1.9 * t)), V3.mul(e, sd * s * 0.45 * t)), V3.mul(n, 0.002 * K.k * t))); }
    card(b, pts, w * 0.9, 'ribbon', { taper: 0.8, bow: 0.05 });
  }
  const base = b.pos.length / 3, k = w * 0.6, c = V3.add(p0, V3.mul(n, 0.002 * K.k));   // the knot
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) vert(b, V3.add(V3.add(c, V3.mul(e, x * k)), V3.mul(u, y * k)), n, regUV('ribbon', (x + 1) / 2, 0.3 + (y + 1) * 0.1), 0.85, 1, 0);
  quad(b, base, base + 1, base + 2, base + 3);
  dye(b, from, E.rgb);
}

/** Beads or rings along one swinging tail (bound to its chain: they swing with it). */
function onTail(B, K, E, kit, t) {
  const { dvert, quad, regUV } = kit;
  const b = B.dy, from = b.pos.length / 3, rings = E.id === 'rings';
  // a cuff round the strand: rings snug, beads a little fatter and longer (wooden / glass tube beads)
  const r = rings ? t.w0 * 0.36 : t.w0 * 0.4, sides = rings ? 8 : 7;
  const prof = rings ? RING : BEAD, hl = (rings ? 0.008 : 0.016) * K.k / t.seg / 2;
  for (const f0 of rings ? [0.3, 0.62] : [0.38, 0.58, 0.78]) {
    const f = f0 * t.n, base = b.pos.length / 3;
    prof.forEach(([q, k], j) => {
      for (let i = 0; i <= sides; i++) {
        const a = i / sides * TAU, ca = Math.cos(a), sa = Math.sin(a);
        dvert(b, t.ci, Math.max(0, Math.min(t.n, f + (q - 0.5) * 2 * hl)), ca * r * k, sa * r * k, ca, sa, regUV(rings ? 'metal' : 'bead', i / sides, j / (prof.length - 1)), 1, 0);
      }
    });
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < sides; i++) { const a = base + j * (sides + 1) + i; quad(b, a, a + 1, a + sides + 1, a + sides + 2); }
  }
  dye(b, from, E.rgb);
}

/** No tails: a thin braid at each temple (the hair's colour) carrying the beads or rings. */
function templeBraid(B, K, E, kit, s, at) {
  const { V3, card } = kit;
  const b = B.st, ph = s * 72, th0 = Math.max(70, (E.line ? E.line(ph) : 80) - 6);
  const root = at(th0, ph, 0.001);
  if (E.covered(root)) return;
  const pts = [root]; let p = root;
  for (let i = 1; i <= 5; i++) { const th = th0 + i * 5.5; p = at(th, ph + s * i * 0.8, 0.002 + 0.0008 * i); pts.push(p); }
  card(b, pts, 0.014 * K.k, 'braid', { taper: 0.6, bow: 0.4 });
  const from = b.pos.length / 3, rings = E.id === 'rings';
  for (const f of rings ? [0.45, 0.8] : [0.5, 0.72, 0.94]) {
    const i0 = Math.min(pts.length - 2, Math.floor(f * (pts.length - 1))), tt = f * (pts.length - 1) - i0;
    const c = V3.lerp(pts[i0], pts[i0 + 1], tt), ax = V3.sub(pts[i0 + 1], pts[i0]);
    blob(b, kit, c, ax, (rings ? 0.006 : 0.01) * K.k, (rings ? 0.0055 : 0.0062) * K.k, rings ? RING : BEAD, rings ? 'metal' : 'bead', rings ? 8 : 6);
  }
  dye(b, from, E.rgb);
}
