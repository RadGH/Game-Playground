// Tree Kit — the leaf painter (round 3, 2026-11-30, owner: "many trees use the same leaf texture (oak, beech, birch
// all the same)"). Every picture a tree wears is PAINTED here on a canvas at load time, from the numbers in
// data/leaves.json — no downloaded images, nothing to license. Two pictures come out of it:
//
//   the TUFT atlas  (js/tufts.js) — round mounds of big leaves that face the camera: one kind per species family
//                   (oak lobes, beech, birch teeth, maple stars, willow blades, poplar hearts, apple + apples, needles
//                   of pine / spruce / fir / cedar, flowering bushes …), four looks each, plus fruit pictures
//   the CARD atlas  (js/cards.js) — pictures on flat cards: palm / fern fronds, fan leaves, willow curtains, single
//                   leaves (falling leaves, leaf piles), glow spots
//
// Painting is lazy: a kind is painted the first time a tree asks for it, so a game that plants three species pays for
// three. The style is the storybook one (lessons rule 74): few BIG leaves with a light top edge, a dark body behind so
// a tuft reads as one solid mass, and a dark outline — painted, not photographed.
//
//   paintKind(g, x0, y0, S, spec, look)   one cell (S × S px at x0, y0) of a tuft kind (spec from leaves.json)
//   paintCard(g, x0, y0, S, spec, look)   one cell of a card kind
//   leafPath(g, shape, len, w)            the outline of one leaf along +x (tests / other painters)
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
export function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rgb = (c, k = 1, a = 1) => `rgba(${Math.round(clamp(c[0] * k, 0, 255))},${Math.round(clamp(c[1] * k, 0, 255))},${Math.round(clamp(c[2] * k, 0, 255))},${a})`;
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------------------------------------------------------------------------------------------------------------------
// One leaf
// ---------------------------------------------------------------------------------------------------------------------
/** Half the width of a leaf at t (0 stalk … 1 tip), as a share of its length × w, for each shape. */
const HALF = {
  oval: t => Math.pow(Math.sin(Math.PI * t), 0.8) * 0.5,
  beech: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.75) * 0.5 * (1 + 0.07 * Math.sin(t * Math.PI * 9)),
  birch: t => (t < 0.32 ? Math.pow(t / 0.32, 0.7) : Math.pow((1 - t) / 0.68, 1.1)) * 0.52 * (1 - 0.13 * ((t * 13) % 1)),
  oak: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.7) * 0.55 * (0.5 + 0.5 * Math.pow(Math.abs(Math.sin(t * Math.PI * 4.5)), 0.6)),
  heart: t => Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)), 0.5) * (1.05 - 0.75 * t * t) * 0.52,
  lance: t => Math.pow(Math.sin(Math.PI * t), 0.9) * 0.5,
  round: t => Math.pow(Math.sin(Math.PI * t), 0.55) * 0.5,
  holly: t => Math.pow(Math.sin(Math.PI * t), 0.7) * 0.5 * (1 - 0.32 * ((t * 5 + 0.5) % 1)),
  tiny: t => Math.pow(Math.sin(Math.PI * t), 0.6) * 0.5,
};
/** The outline of one leaf along +x from -0.45 len (stalk) to +0.55 len (tip). Maple and feather are drawn their own way. */
export function leafPath(g, shape, len, w) {
  g.beginPath();
  if (shape === 'maple') {
    // five pointed lobes on a fan: the middle one longest
    const n = 60;
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI * 0.92 + (i / n) * Math.PI * 1.84;
      const lobe = Math.pow(Math.abs(Math.cos(a * 2.72)), 2.2), tooth = 1 - 0.08 * ((i * 7) % 2);
      const r = len * 0.5 * (0.42 + 0.58 * lobe) * tooth * (1 - 0.25 * Math.abs(a) / Math.PI);
      const x = Math.cos(a) * r, y = Math.sin(a) * r * (w / 0.6);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.lineTo(-len * 0.12, 0);
    g.closePath();
    return;
  }
  const H = HALF[shape] || HALF.oval, N = 26, x0 = -len * 0.45;
  g.moveTo(x0, 0);
  for (let i = 1; i <= N; i++) { const t = i / N; g.lineTo(x0 + t * len, -H(t) * len * w * 2); }
  for (let i = N - 1; i >= 1; i--) { const t = i / N; g.lineTo(x0 + t * len, H(t) * len * w * 2); }
  g.closePath();
}
/** Paint one leaf at x, y turned by a; colour c; with an outline, a middle vein and (some shapes) side veins. */
function leaf(g, x, y, a, len, w, c, o = {}) {
  g.save(); g.translate(x, y); g.rotate(a);
  if (o.flip) g.scale(1, -1);
  leafPath(g, o.shape || 'oval', len, w);
  const hw = len * w * 0.5;
  const grad = g.createLinearGradient(0, -hw, 0, hw);
  grad.addColorStop(0, rgb(c, o.light ?? 1.14)); grad.addColorStop(0.55, rgb(c, 1)); grad.addColorStop(1, rgb(c, o.dark ?? 0.78));
  g.fillStyle = grad; g.fill();
  if (o.sheen) { g.globalAlpha = o.sheen; g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(len * 0.05, -hw * 0.35, len * 0.28, hw * 0.22, 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
  g.lineWidth = Math.max(1, len * 0.022); g.strokeStyle = rgb(c, 0.42, 0.85); g.stroke();
  if (o.vein !== false) {
    g.beginPath(); g.moveTo(-len * 0.4, 0); g.quadraticCurveTo(len * 0.05, -hw * 0.1, len * 0.48, 0);
    g.lineWidth = Math.max(1, len * 0.02); g.strokeStyle = rgb(c, 1.35, 0.55); g.stroke();
    if (o.sideVeins) for (let k = 1; k <= o.sideVeins; k++) {
      const t = k / (o.sideVeins + 1), vx = -len * 0.4 + t * len * 0.85;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(vx, 0); g.lineTo(vx + len * 0.12, s * hw * 0.62 * Math.sin(Math.PI * t)); g.lineWidth = Math.max(1, len * 0.012); g.strokeStyle = rgb(c, 1.3, 0.4); g.stroke(); }
    }
  }
  g.restore();
}
/** A pinnate (feather) leaf: tiny leaflets in pairs along a midrib (acacia, mimosa, ash). */
function featherLeaf(g, x, y, a, len, c) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.moveTo(-len * 0.5, 0); g.lineTo(len * 0.5, 0); g.lineWidth = Math.max(1, len * 0.02); g.strokeStyle = rgb(c, 0.5); g.stroke();
  const n = 9;
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, lx = -len * 0.45 + t * len * 0.95, ll = len * 0.22 * (1 - 0.4 * t);
    for (const s of [-1, 1]) {
      g.save(); g.translate(lx, 0); g.rotate(s * 1.05);
      leafPath(g, 'lance', ll, 0.36); g.fillStyle = rgb(c, s < 0 ? 1.12 : 0.88); g.fill();
      g.lineWidth = 1; g.strokeStyle = rgb(c, 0.45, 0.6); g.stroke(); g.restore();
    }
  }
  g.restore();
}

// ---------------------------------------------------------------------------------------------------------------------
// Flowers, fruit, berries (drawn into a tuft among the front leaves)
// ---------------------------------------------------------------------------------------------------------------------
function fivePetal(g, x, y, pr, c, petals = 5, centre = [236, 196, 92]) {
  const a0 = Math.atan2(y, x) * 3.1;
  for (let p = 0; p < petals; p++) {
    const a = a0 + (p / petals) * TAU;
    g.beginPath(); g.ellipse(x + Math.cos(a) * pr, y + Math.sin(a) * pr, pr * 0.95, pr * 0.68, a, 0, TAU);
    g.fillStyle = rgb(c); g.fill(); g.lineWidth = 1; g.strokeStyle = rgb(c, 0.62, 0.7); g.stroke();
  }
  g.beginPath(); g.arc(x, y, pr * 0.36, 0, TAU); g.fillStyle = rgb(centre); g.fill();
}
function rose(g, x, y, r, c) {
  for (let k = 0; k < 4; k++) {
    const rr = r * (1 - k * 0.22);
    g.beginPath(); g.arc(x + (k % 2 ? 1 : -1) * r * 0.06, y - k * r * 0.05, rr, 0, TAU);
    g.fillStyle = rgb(c, 0.78 + k * 0.12); g.fill(); g.lineWidth = Math.max(1, r * 0.08); g.strokeStyle = rgb(c, 0.5, 0.8); g.stroke();
  }
  g.beginPath(); g.arc(x - r * 0.1, y - r * 0.18, r * 0.2, Math.PI, TAU * 0.9); g.lineWidth = Math.max(1, r * 0.1); g.strokeStyle = rgb(c, 0.45, 0.9); g.stroke();
}
function floret(g, x, y, r, c, k) { fivePetal(g, x, y, r, c.map(v => v * k), 4, mixC(c, [255, 250, 220], 0.6)); }
function berry(g, x, y, r, c) {
  const grad = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  grad.addColorStop(0, rgb(c, 1.6)); grad.addColorStop(0.45, rgb(c, 1)); grad.addColorStop(1, rgb(c, 0.55));
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = grad; g.fill(); g.lineWidth = Math.max(1, r * 0.12); g.strokeStyle = rgb(c, 0.35, 0.9); g.stroke();
}
/** A fruit with a highlight, a stalk and (apples, pears) a leaf on it. form: round | pear | long */
function fruit(g, x, y, r, c, form = 'round', leafC = [96, 150, 66]) {
  g.save(); g.translate(x, y);
  g.beginPath();
  if (form === 'pear') { g.ellipse(0, r * 0.25, r * 0.95, r * 0.85, 0, 0, TAU); g.ellipse(0, -r * 0.45, r * 0.55, r * 0.6, 0, 0, TAU); }
  else if (form === 'long') g.ellipse(0, 0, r * 0.8, r * 1.05, 0.2, 0, TAU);
  else g.ellipse(0, 0, r, r * 0.92, 0, 0, TAU);
  const grad = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.08, 0, 0, r * 1.1);
  grad.addColorStop(0, rgb(c, 1.55)); grad.addColorStop(0.4, rgb(c, 1.05)); grad.addColorStop(1, rgb(c, 0.55));
  g.fillStyle = grad; g.fill(); g.lineWidth = Math.max(1, r * 0.09); g.strokeStyle = rgb(c, 0.35, 0.9); g.stroke();
  g.beginPath(); g.moveTo(0, -r * (form === 'pear' ? 1.0 : 0.8)); g.quadraticCurveTo(r * 0.1, -r * 1.25, r * 0.25, -r * 1.4);
  g.lineWidth = Math.max(1.5, r * 0.12); g.strokeStyle = 'rgb(70,48,28)'; g.stroke();
  if (form !== 'long') leaf(g, r * 0.55, -r * 1.25, -0.5, r * 1.2, 0.5, leafC, { vein: false });
  g.restore();
}

// ---------------------------------------------------------------------------------------------------------------------
// Tuft kinds
// ---------------------------------------------------------------------------------------------------------------------
/** A round mound of big leaves (and flowers / fruit / berries), dark ones behind, light ones in front and on top. */
function paintBroad(g, x0, y0, S, spec, seed) {
  const r = rngOf(seed), cx = x0 + S / 2, cy = y0 + S / 2, R = S * (spec.radius ?? 0.36);
  const pal = spec.palette;
  // the dark body: overlapping blobs, so nothing behind the tuft shows through its middle (a solid painted mass)
  if (spec.body !== false) {
    for (let k = 0; k < 7; k++) {
      const a = r() * TAU, d = r() * R * 0.35;
      g.beginPath(); g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, R * lerp(0.48, 0.62, r()), R * lerp(0.42, 0.55, r()), r() * TAU, 0, TAU);
      g.fillStyle = rgb(pick(r, pal), spec.bodyK ?? 0.5); g.fill();
    }
  }
  const leaves = [], n = spec.n ?? 32, len = spec.len || [0.15, 0.21];
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = Math.sqrt(r()) * R;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.9;
    const out = Math.atan2(y - cy, x - cx) + (r() - 0.5) * (spec.spin ?? 0.9) + (spec.droop ? 0.6 * Math.cos(Math.atan2(y - cy, x - cx)) * spec.droop : 0);
    leaves.push({ x, y, a: spec.hang ? Math.PI / 2 + (r() - 0.5) * 0.7 : out, len: S * lerp(len[0], len[1], r()), w: (spec.width ?? 0.56) * lerp(0.9, 1.1, r()), depth: d / R + (y - cy) / R * 0.4 + r() * 0.3, flip: r() < 0.5 });
  }
  leaves.sort((a, b) => b.depth - a.depth);
  const extras = [];
  for (const [key, list] of [['flowers', spec.flowers], ['fruit', spec.fruit], ['berries', spec.berries]]) {
    if (!list) continue;
    const m = Math.round((list.n ?? 8) * lerp(0.8, 1.2, r()));
    for (let k = 0; k < m; k++) { const a = r() * TAU, d = Math.sqrt(r()) * R * (list.reach ?? 0.92); extras.push({ key, spec: list, x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.9, at: lerp(list.from ?? 0.45, 1, r()) }); }
  }
  extras.sort((a, b) => a.at - b.at);
  let e = 0;
  leaves.forEach((L, i) => {
    const t = i / Math.max(1, leaves.length - 1);
    while (e < extras.length && extras[e].at <= t) drawExtra(g, extras[e++], S, r);
    const lit = clamp(lerp(0.62, 1.08, t) - (L.y - cy) / R * 0.12, 0.5, 1.15);
    const base = pick(r, pal).map(v => v * lit * lerp(0.93, 1.06, r()));
    if (spec.shape === 'feather') featherLeaf(g, L.x, L.y, L.a, L.len * 1.6, base);
    else leaf(g, L.x, L.y, L.a, L.len, L.w, base, { shape: spec.shape, sideVeins: spec.sideVeins, sheen: spec.sheen, flip: L.flip, light: spec.light, dark: spec.dark });
  });
  while (e < extras.length) drawExtra(g, extras[e++], S, r);
}
function drawExtra(g, ex, S, r) {
  const sp = ex.spec, c = pick(r, sp.colors), size = S * lerp(sp.size?.[0] ?? 0.03, sp.size?.[1] ?? 0.045, r());
  if (ex.key === 'fruit') return fruit(g, ex.x, ex.y, size, c, sp.form);
  if (ex.key === 'berries') {
    const m = sp.bunch ?? 3;
    for (let k = 0; k < m; k++) berry(g, ex.x + (r() - 0.5) * size * 2.2, ex.y + (r() - 0.5) * size * 2.2, size * lerp(0.8, 1.1, r()), c);
    return;
  }
  const form = sp.form || 'five';
  if (form === 'five') return fivePetal(g, ex.x, ex.y, size, c, sp.petals ?? 5, sp.centre);
  if (form === 'rose') return rose(g, ex.x, ex.y, size * 1.3, c);
  if (form === 'ball' || form === 'spike' || form === 'umbel') {
    // a head of tiny florets: a ball (hydrangea), a cone pointing up (lilac), a flat plate (elderflower)
    const m = form === 'ball' ? 16 : form === 'spike' ? 18 : 22;
    const W = size * (form === 'umbel' ? 3.2 : 2.4), Hh = size * (form === 'spike' ? 4.2 : form === 'umbel' ? 1.2 : 2.4);
    for (let k = 0; k < m; k++) {
      const t = r(), a = r() * TAU, d = Math.sqrt(r());
      let x = ex.x + Math.cos(a) * d * W * 0.5, y = ex.y + Math.sin(a) * d * Hh * 0.5;
      if (form === 'spike') { const along = r(); x = ex.x + (r() - 0.5) * W * (1 - along) * 0.9; y = ex.y + Hh * 0.45 - along * Hh; }
      floret(g, x, y, size * (form === 'umbel' ? 0.32 : 0.42), c, lerp(0.8, 1.12, t));
    }
    return;
  }
  if (form === 'pea') {   // gorse / broom: small yellow pea flowers along a sprig
    for (let k = 0; k < 4; k++) { const x = ex.x + (k - 1.5) * size * 0.9, y = ex.y + Math.sin(k * 1.7) * size * 0.5; g.beginPath(); g.ellipse(x, y, size * 0.55, size * 0.75, 0.4, 0, TAU); g.fillStyle = rgb(c, lerp(0.85, 1.1, r())); g.fill(); g.lineWidth = 1; g.strokeStyle = rgb(c, 0.55, 0.8); g.stroke(); }
    return;
  }
  if (form === 'bell') {  // heather: tiny bells along a stem
    for (let k = 0; k < 6; k++) { const y = ex.y - k * size * 0.8; berry(g, ex.x + Math.sin(k * 2.1) * size * 0.5, y, size * 0.45 * (1 - k * 0.08), c); }
    return;
  }
  if (form === 'trumpet') {   // rhododendron: a ball of big five-petal flowers
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + r(); fivePetal(g, ex.x + Math.cos(a) * size * 0.9, ex.y + Math.sin(a) * size * 0.8, size * 0.55, c.map(v => v * lerp(0.85, 1.1, r())), 5, mixC(c, [250, 240, 180], 0.4)); }
    fivePetal(g, ex.x, ex.y, size * 0.6, c, 5, [240, 220, 140]);
  }
}

/** A conifer bough seen side-on: twigs fanning out sideways and a little down, each a fishbone of needles (style
 *  'bough'), or fans of overlapping scales (style 'scale': cedar, cypress, juniper); light top edge, dark underneath. */
function paintNeedle(g, x0, y0, S, spec, seed) {
  const r = rngOf(seed), cx = x0 + S / 2, cy = y0 + S * 0.5, R = S * 0.38;
  const pal = spec.palette, body = spec.bodyColor || [38, 76, 54], nk = spec.needle ?? 1, droop = spec.droop ?? 0.22;
  g.save(); g.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    const bx = cx + (r() - 0.5) * R * 0.95, by = cy + (r() - 0.45) * R * 0.6;
    g.beginPath(); g.ellipse(bx, by, R * lerp(0.28, 0.4, r()), R * lerp(0.2, 0.28, r()), 0, 0, TAU);
    g.fillStyle = rgb(body, lerp(0.9, 1.1, r())); g.fill();
  }
  const scale = spec.style === 'scale';
  for (let layer = 0; layer < 4; layer++) {
    const n = [8, 8, 7, 5][layer], lit = [0.72, 0.9, 1.06, 1.24][layer];
    for (let k = 0; k < n; k++) {
      const side = (k % 2 ? 1 : -1), a = (side > 0 ? 0 : Math.PI) + side * lerp(0.05, 0.75, r()) * (r() < 0.35 ? -0.7 : 1);
      const bx = cx + (r() - 0.5) * R * 0.5, by = cy + (r() - 0.5) * R * 0.75 + (1.5 - layer) * R * 0.1;
      const len = R * lerp(0.55, 0.95, r()) * (layer === 3 ? 0.7 : 1);
      const col = pick(r, pal).map(v => v * lit);
      const steps = scale ? 9 : 14;
      for (let j = 0; j <= steps; j++) {
        const f = j / steps, dr = f * f * len * droop;
        const px = bx + Math.cos(a) * len * f, py = by + Math.sin(a) * len * f + dr;
        if (scale) {
          // a fan of flat overlapping scales (a cedar spray): small leaf-shaped scales either side of the twig
          const sl = R * lerp(0.16, 0.07, f) * lerp(0.85, 1.15, r());
          for (const up of [-1, 1]) {
            g.save(); g.translate(px, py); g.rotate(a + up * 0.7);
            leafPath(g, 'lance', sl * 1.6, 0.55); g.fillStyle = rgb(col, up < 0 ? 1.12 : 0.88); g.fill();
            g.lineWidth = 1; g.strokeStyle = rgb(col, 0.55, 0.7); g.stroke(); g.restore();
          }
          continue;
        }
        const nl = R * lerp(0.2, 0.08, f) * lerp(0.85, 1.15, r()) * nk;
        for (const up of [-1, 1]) {
          const na = a + up * lerp(0.9, 1.15, r()) * (spec.spread ?? 1);
          const ex = px + (Math.cos(na) * 0.55 + Math.cos(a) * 0.45) * nl, ey = py + (Math.sin(na) * 0.55 + Math.sin(a) * 0.45) * nl + nl * 0.15;
          const shade = ey < py ? (spec.topLight ?? 1.1) : (spec.underLight ?? 0.86);
          g.beginPath(); g.moveTo(px, py); g.lineTo(ex, ey);
          g.lineWidth = Math.max(1.4, S * lerp(0.007, 0.011, r()) * (spec.thick ?? 1));
          g.strokeStyle = rgb(col, shade * lerp(0.9, 1.12, r())); g.stroke();
        }
      }
      g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + Math.cos(a) * len * 0.5, by + Math.sin(a) * len * 0.5, bx + Math.cos(a) * len, by + Math.sin(a) * len + len * droop);
      g.lineWidth = Math.max(1.2, S * 0.006); g.strokeStyle = rgb(col, 0.5); g.stroke();
    }
  }
  // the top fringe: short sunlit sprigs standing up out of the body
  for (let k = 0; k < 13; k++) {
    const f = (k + r() * 0.8) / 13 * 2 - 1, bx = cx + f * R * 0.75, by = cy - R * (0.32 - 0.2 * f * f) + r() * R * 0.08;
    const a = -Math.PI / 2 + f * 1.0 + (r() - 0.5) * 0.4, len = R * lerp(0.22, 0.36, r()) * nk;
    const col = pick(r, pal).map(v => v * 1.2);
    for (let j = 0; j <= 7; j++) {
      const t = j / 7, px = bx + Math.cos(a) * len * t, py = by + Math.sin(a) * len * t, nl = R * lerp(0.11, 0.05, t) * nk;
      for (const up of [-1, 1]) {
        const na = a + up * 0.85;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl);
        g.lineWidth = Math.max(1.3, S * 0.008); g.strokeStyle = rgb(col, lerp(0.9, 1.1, r())); g.stroke();
      }
    }
  }
  if (spec.berries) for (let k = 0; k < (spec.berries.n ?? 8); k++) { const a = r() * TAU, d = Math.sqrt(r()) * R * 0.8; berry(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.6, S * 0.026, pick(r, spec.berries.colors)); }
  g.restore();
}

/** A conifer's tip: a narrow upright spire of needles (the leader), so a spruce or fir ends in a point, not a puff. */
function paintSpire(g, x0, y0, S, spec, seed) {
  const r = rngOf(seed), cx = x0 + S / 2, top = y0 + S * 0.06, bot = y0 + S * 0.96, pal = spec.palette;
  g.save(); g.lineCap = 'round';
  // the body: a dark narrow cone
  g.beginPath(); g.moveTo(cx, top + S * 0.04); g.lineTo(cx + S * 0.2, bot); g.lineTo(cx - S * 0.2, bot); g.closePath();
  g.fillStyle = rgb(spec.bodyColor || [38, 76, 54]); g.fill();
  // tiers of short boughs, shorter toward the point, drooping
  const tiers = 9;
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1), y = lerp(bot - S * 0.03, top + S * 0.1, t), w = lerp(S * 0.26, S * 0.04, t);
    for (const side of [-1, 1]) {
      const col = pick(r, pal).map(v => v * lerp(0.85, 1.2, t));
      const steps = 8;
      for (let j = 0; j <= steps; j++) {
        const f = j / steps, px = cx + side * w * f, py = y + f * f * w * 0.35, nl = S * lerp(0.05, 0.022, f);
        for (const up of [-1, 1]) {
          g.beginPath(); g.moveTo(px, py); g.lineTo(px + side * nl * 0.5, py + up * nl * 0.8 + nl * 0.2);
          g.lineWidth = Math.max(1.3, S * 0.009); g.strokeStyle = rgb(col, (up < 0 ? 1.1 : 0.85) * lerp(0.9, 1.1, r())); g.stroke();
        }
      }
    }
  }
  // the leader shoot itself
  for (let j = 0; j <= 10; j++) {
    const f = j / 10, py = lerp(top + S * 0.16, top, f), nl = S * lerp(0.035, 0.012, f);
    for (const side of [-1, 1]) { g.beginPath(); g.moveTo(cx, py); g.lineTo(cx + side * nl, py + nl * 0.6); g.lineWidth = Math.max(1.2, S * 0.008); g.strokeStyle = rgb(pal[0], 1.25); g.stroke(); }
  }
  g.restore();
}

/** One fruit per cell, big and round (the 3D-looking fruit that hang on fruit trees; a camera-facing sprite). */
function paintFruitCell(g, x0, y0, S, spec, look) {
  const f = spec.looks[look % spec.looks.length];
  fruit(g, x0 + S / 2, y0 + S * 0.56, S * 0.3, f.color, f.form, f.leaf || [96, 150, 66]);
}

/** Paint one cell of a TUFT kind (data/leaves.json "tufts"). */
export function paintKind(g, x0, y0, S, spec0, look) {
  const seed = (spec0.seed ?? 101) + look * 17;
  const spec = spec0.looks && spec0.painter !== 'fruit' ? { ...spec0, ...spec0.looks[look % spec0.looks.length] } : spec0;
  g.save(); g.beginPath(); g.rect(x0, y0, S, S); g.clip();
  if (spec.painter === 'needle') paintNeedle(g, x0, y0, S, spec, seed);
  else if (spec.painter === 'spire') paintSpire(g, x0, y0, S, spec, seed);
  else if (spec.painter === 'fruit') paintFruitCell(g, x0, y0, S, spec, look);
  else paintBroad(g, x0, y0, S, spec, seed);
  g.restore();
}

// ---------------------------------------------------------------------------------------------------------------------
// Card kinds (fronds, fan leaves, willow curtains, single leaves, glow spots). A card's picture runs from its base
// (the bottom of the cell — where the card is attached) to its tip (the top).
// ---------------------------------------------------------------------------------------------------------------------
function paintFrond(g, x0, y0, S, spec, seed) {
  const r = rngOf(seed), cx = x0 + S / 2, base = y0 + S * 0.98, tip = y0 + S * 0.03, pal = spec.palette;
  g.save(); g.lineCap = 'round';
  const n = spec.pairs ?? 22, rachis = pal[0].map(v => v * 0.7);
  const xAt = t => cx + Math.sin(t * 2.2) * S * 0.03;
  for (let k = 0; k < n; k++) {
    const t = lerp(0.06, 0.97, k / (n - 1)), y = lerp(base, tip, t), x = xAt(t);
    const L = S * 0.46 * Math.sin(Math.PI * lerp(0.12, 1, t)) * (spec.taper === 'triangle' ? (1 - t * 0.85) * 1.25 : 1);
    for (const side of [-1, 1]) {
      const col = pick(r, pal).map(v => v * lerp(0.85, 1.12, r()) * (side < 0 ? 1.06 : 0.94));
      const a = -Math.PI / 2 + side * lerp(1.05, 0.62, t) * (spec.sweep ?? 1);
      if (spec.bipinnate) {
        // a fern pinna: a small rachis with leaflets either side
        const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L + L * 0.15;
        g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.lineWidth = Math.max(1, S * 0.004); g.strokeStyle = rgb(col, 0.6); g.stroke();
        const m = 6;
        for (let j = 0; j < m; j++) {
          const f = (j + 0.4) / m, px = lerp(x, ex, f), py = lerp(y, ey, f), ll = L * 0.36 * (1 - f * 0.55);
          for (const s2 of [-1, 1]) leaf(g, px + Math.cos(a + s2 * 0.9) * ll * 0.4, py + Math.sin(a + s2 * 0.9) * ll * 0.4, a + s2 * 0.9, ll, 0.3, col.map(v => v * (s2 < 0 ? 1.08 : 0.92)), { shape: 'lance', vein: false });
        }
      } else {
        leaf(g, x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.5 + L * 0.08, a, L, spec.leafletW ?? 0.16, col, { shape: 'lance', vein: false });
      }
    }
  }
  g.beginPath(); g.moveTo(cx, base); for (let k = 1; k <= 20; k++) { const t = k / 20; g.lineTo(xAt(t), lerp(base, tip, t)); }
  g.lineWidth = Math.max(2, S * 0.014); g.strokeStyle = rgb(rachis); g.stroke();
  if (spec.curl) {   // a fiddlehead's coiled tip
    g.beginPath(); g.arc(xAt(1), tip + S * 0.05, S * 0.04, 0, TAU * 0.8); g.lineWidth = Math.max(2, S * 0.012); g.strokeStyle = rgb(pal[0], 0.8); g.stroke();
  }
  g.restore();
}
/** A palmate fan leaf (fan palm): a stalk, then many pleated blades radiating from one point. */
function paintFan(g, x0, y0, S, spec, seed) {
  const r = rngOf(seed), cx = x0 + S / 2, base = y0 + S * 0.98, hub = y0 + S * 0.55, pal = spec.palette;
  g.save(); g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx, base); g.lineTo(cx, hub); g.lineWidth = Math.max(3, S * 0.022); g.strokeStyle = rgb(pal[0], 0.6); g.stroke();
  const n = spec.blades ?? 26;
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1), a = -Math.PI / 2 + lerp(-1.45, 1.45, t), L = S * 0.46 * (1 - 0.25 * Math.abs(t - 0.5));
    const col = pick(r, pal).map(v => v * (k % 2 ? 1.1 : 0.85));
    leaf(g, cx + Math.cos(a) * L * 0.5, hub + Math.sin(a) * L * 0.5, a, L, 0.12, col, { shape: 'lance', vein: k % 2 === 0, dark: 0.7 });
    // split, drooping tips
    g.beginPath(); g.moveTo(cx + Math.cos(a) * L * 0.98, hub + Math.sin(a) * L * 0.98); g.lineTo(cx + Math.cos(a + 0.05) * L * 1.06, hub + Math.sin(a + 0.05) * L * 1.06 + S * 0.03);
    g.lineWidth = Math.max(1, S * 0.006); g.strokeStyle = rgb(col, 0.8); g.stroke();
  }
  g.restore();
}
/** A willow curtain: thin hanging streamers of narrow leaves (attached at the bottom of the cell = the top of the strand). */
function paintStrand(g, x0, y0, S, spec, seed) {
  const r = rngOf(seed), pal = spec.palette;
  g.save(); g.lineCap = 'round';
  for (let s = 0; s < 6; s++) {
    const bx = x0 + S * lerp(0.15, 0.85, (s + r() * 0.6) / 6), sway = (r() - 0.5) * S * 0.12;
    const top = y0 + S * 0.99, end = y0 + S * lerp(0.02, 0.25, r());
    const xAt = t => bx + sway * t * t;
    g.beginPath(); g.moveTo(bx, top); for (let k = 1; k <= 12; k++) { const t = k / 12; g.lineTo(xAt(t), lerp(top, end, t)); }
    g.lineWidth = Math.max(1, S * 0.005); g.strokeStyle = rgb(pal[0], 0.55); g.stroke();
    for (let k = 0; k < 16; k++) {
      const t = (k + r() * 0.5) / 16, x = xAt(t), y = lerp(top, end, t), side = k % 2 ? 1 : -1;
      const col = pick(r, pal).map(v => v * lerp(0.82, 1.12, r()));
      leaf(g, x + side * S * 0.025, y - S * 0.02, Math.PI / 2 + side * 0.5, S * 0.09, 0.26, col, { shape: 'lance', vein: false });
    }
  }
  g.restore();
}
/** One big single leaf (falling leaves, leaf piles), its stalk at the cell's middle. */
function paintSingle(g, x0, y0, S, spec, look) {
  const L = spec.looks[look % spec.looks.length];
  leaf(g, x0 + S * 0.52, y0 + S * 0.5, -Math.PI / 2 + 0.25, S * 0.8, L.width ?? 0.6, L.color, { shape: L.shape || 'oval', sideVeins: 4 });
}
/** A soft round spot (a glowing accent; moss; a petal) — mostly alpha, bright middle. */
function paintSpot(g, x0, y0, S, spec, look) {
  const L = spec.looks[look % spec.looks.length], cx = x0 + S / 2, cy = y0 + S / 2;
  if (L.form === 'petal') { fivePetal(g, cx, cy, S * 0.2, L.color); return; }
  const grad = g.createRadialGradient(cx, cy, 0, cx, cy, S * 0.46);
  grad.addColorStop(0, rgb(L.color, 1.25)); grad.addColorStop(0.45, rgb(L.color, 1, 0.95)); grad.addColorStop(1, rgb(L.color, 0.8, 0));
  g.fillStyle = grad; g.fillRect(x0, y0, S, S);
}

/** Paint one cell of a CARD kind (data/leaves.json "cards"). */
export function paintCard(g, x0, y0, S, spec, look) {
  const seed = (spec.seed ?? 401) + look * 23;
  g.save(); g.beginPath(); g.rect(x0, y0, S, S); g.clip();
  const lk = spec.looks?.[look % (spec.looks?.length || 1)] || {};
  const sp = { ...spec, ...lk };
  if (sp.painter === 'frond') paintFrond(g, x0, y0, S, sp, seed);
  else if (sp.painter === 'fan') paintFan(g, x0, y0, S, sp, seed);
  else if (sp.painter === 'strand') paintStrand(g, x0, y0, S, sp, seed);
  else if (sp.painter === 'single') paintSingle(g, x0, y0, S, spec, look);
  else if (sp.painter === 'spot') paintSpot(g, x0, y0, S, spec, look);
  g.restore();
}
