// House Kit — trades, industry and farm pieces (2026-11-30). Owner: "Let us add more industry and profession shops.
// Blacksmith forge, charcoal hut, butcher stuff, farm stuff, things for the new farm models like troughs. Mostly for the
// house kit." Pure (no three.js, no imports): every piece is drawn from the kit's own shapes on the one atlas, and every
// piece knows its colliders — boxes laid from the SAME numbers that draw it (tests/trades.test.mjs checks every solid
// part stands inside a collider and every collider stands on something drawn: lessons rules 22 / 25).
//
//   TRADE_PROPS[kind](r, p)          → { parts, boxes }   local frame: x along the piece's front, −z its front, y up
//   tradePropBoxes(p, S, y)          → world colliders of a placed piece ({ kind, at, w, d, yaw, y0, y1 }) or null
//   industryList(S)                  → [{ id, label, group, trade, size, building, props }] what a town planner can place
//   planWorkyard(spec, S)            → { houses: [house specs], props: [{ kind, at, facing }], box, info } one workyard
//
// Sizes are for the Fauna Kit's farm animals (fal.ai cow / bull / ox ~2.3 m long, horse 2.4, pig 1.4, sheep / goat 1.2):
// troughs 2.2 m, a sty pen 5 × 4, a sheep fold 7 × 6, byre stalls 1.6 m wide.

const r3 = v => Math.round(v * 1000) / 1000;
const W_TINT = '#dcc4a8', W_DARK = '#c8a888', STONE = '#cfc6b8';

/** A little drawing kit for one piece: parts + colliders from the same numbers. */
function pen() {
  const parts = [], boxes = [];
  const P = (o, tag) => { o.tag = tag; parts.push(o); return o; };
  return {
    parts, boxes,
    box: (m, t, w, h, d, x, y, z, tag, extra = {}) => P({ s: 'box', m, t, w: r3(w), h: r3(h), d: r3(d), p: [r3(x), r3(y), r3(z)], ...extra }, tag),
    cyl: (m, t, rt, rb, h, x, y, z, tag, extra = {}) => P({ s: 'cyl', m, t, rt: r3(rt), rb: r3(rb), h: r3(h), n: extra.n || 10, p: [r3(x), r3(y), r3(z)], ...extra }, tag),
    cone: (m, t, rb, h, x, y, z, tag, extra = {}) => P({ s: 'cone', m, t, rb: r3(rb), h: r3(h), n: extra.n || 10, p: [r3(x), r3(y), r3(z)], ...extra }, tag),
    blob: (m, t, rad, x, y, z, tag, extra = {}) => P({ s: 'blob', m, t, rad: r3(rad), p: [r3(x), r3(y), r3(z)], ...extra }, tag),
    quad: (m, t, w, h, x, y, z, yaw, tag) => P({ s: 'quad', m, t, w: r3(w), h: r3(h), p: [r3(x), r3(y), r3(z)], r: [0, r3(yaw), 0] }, tag),
    prism: (m, t, pts, h, x, y, z, r, tag, extra = {}) => P({ s: 'prism', m, t, pts: pts.map(q => q.map(r3)), h: r3(h), p: [r3(x), r3(y), r3(z)], r, ...extra }, tag),
    beam: (a, b, w, h, m, t, tag) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
      return P({ s: 'box', m, t, w: r3(w), h: r3(h), d: r3(l), p: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2), r3((a[2] + b[2]) / 2)], r: [r3(-Math.atan2(dy, Math.hypot(dx, dz))), r3(Math.atan2(dx, dz)), 0] }, tag);
    },
    rod: (a, b, rad, m, t, tag, n = 6) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
      return P({ s: 'cyl', m, t, rt: r3(rad), rb: r3(rad), h: r3(l), n, p: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2), r3((a[2] + b[2]) / 2)], r: [r3(Math.atan2(Math.hypot(dx, dz), dy)), r3(Math.atan2(dx, dz)), 0] }, tag);
    },
    /** a collider: centre x, z, size w (x) × d (z), height h (from the ground), turned by yaw */
    solid: (x, z, w, d, h, yaw = 0) => boxes.push({ x: r3(x), z: r3(z), w: r3(w), d: r3(d), h: r3(h), yaw: r3(yaw) }),
  };
}
/** A plank-and-post fence run from a to b (local x, z) with `rails` rails, posts every ~1.5 m; returns its collider. */
function railRun(k, a, b, h, rails = 3, tint = W_TINT, gap = null) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), n = Math.max(1, Math.round(L / 1.5));
  for (let i = 0; i <= n; i++) { const t = i / n; k.box('timber', tint, 0.14, h + 0.1, 0.14, a[0] + dx * t, (h + 0.1) / 2, a[1] + dz * t, 'pen post'); }
  for (let j = 0; j < rails; j++) k.box('timber', '#ecd8bc', 0.06, 0.12, L, (a[0] + b[0]) / 2, h * (0.3 + 0.65 * j / Math.max(1, rails - 1)), (a[1] + b[1]) / 2, 'pen rail', { r: [0, r3(yaw), 0] });
  k.solid((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.2, L + 0.14, h + 0.1, yaw);
}
/** A woven hurdle panel from a to b (sheep folds): stakes and woven wattle bands. */
function hurdleRun(k, a, b, h) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), n = Math.max(2, Math.round(L / 0.45));
  for (let i = 0; i <= n; i++) { const t = i / n; k.box('timber', '#d8c0a0', 0.06, h + 0.12, 0.06, a[0] + dx * t, (h + 0.12) / 2, a[1] + dz * t, 'hurdle stake'); }
  for (let j = 0; j < 5; j++) k.box('planks', j % 2 ? '#c8a880' : '#d8b890', 0.07, 0.16, L, (a[0] + b[0]) / 2, 0.18 + j * (h - 0.25) / 4, (a[1] + b[1]) / 2, 'hurdle', { r: [0, r3(yaw), 0] });
  k.solid((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.16, L + 0.08, h + 0.12, yaw);
}
function barrel(k, x, y, z, side = false, tint = '#e0c4a0') {
  const ex = side ? { r: [0, 0, Math.PI / 2] } : {};
  k.cyl('planks', tint, 0.36, 0.36, 0.9, x, y, z, 'barrel', { n: 10, ...ex });
  for (const o of [-0.3, 0.3]) k.cyl('iron', '#b0b4b8', 0.375, 0.375, 0.06, side ? x + o : x, side ? y : y + o, z, 'barrel hoop', { n: 10, ...ex });
}
function log(k, x, y, z, len, rad, yaw = 0, tint = '#e0c8a8') { k.cyl('timber', tint, rad, rad, len, x, y, z, 'log', { n: 7, r: [Math.PI / 2, r3(yaw), 0] }); }

export const TRADE_PROPS = {
  // ------------------------------------------------------------------ the blacksmith's open forge
  /** An open forge: a stone hearth with glowing coals under a hood, a tall chimney (its mouth glows), leather bellows,
   *  a lean-to shingle roof on four posts over the work floor (walk in under it). */
  'forge-hearth'(r) {
    const k = pen(), W = 4.4, D = 3.6, hx = 0, hz = D / 2 - 0.75;
    k.box('cobbles', '#b8b0a4', W - 0.2, 0.08, D - 0.2, 0, 0.04, 0, 'forge floor');
    k.box('stone', STONE, 1.9, 0.95, 1.3, hx, 0.475, hz, 'forge hearth');
    k.box('charcoal', '#ffffff', 1.5, 0.08, 0.9, hx, 0.98, hz - 0.05, 'forge coals');
    k.blob('glass', '#ffb050', 0.22, hx, 1.03, hz - 0.05, 'forge glow', { sc: [2.4, 0.4, 1.6] });
    k.box('stone', '#c0b8ac', 1.7, 0.9, 1.0, hx, 2.0, hz + 0.12, 'forge hood');
    k.prism('stone', '#c8c0b4', [[-0.85, -0.5], [0.85, -0.5], [0.4, 0.45], [-0.4, 0.45]], 1.0, hx, 1.45, hz + 0.12, [r3(-Math.PI / 2), 0, 0], 'forge hood');
    k.box('stone', '#b8b0a4', 0.9, 3.0, 0.9, hx, 3.95, hz + 0.25, 'forge chimney');
    k.box('stone', '#a89e92', 1.05, 0.16, 1.05, hx, 5.5, hz + 0.25, 'forge chimney');
    k.box('glass', '#ffa040', 0.5, 0.06, 0.5, hx, 5.6, hz + 0.25, 'forge glow');
    // bellows: two leather-covered boards (a wedge) on a frame beside the hearth, a pole to work them
    const bx = hx + 1.45;
    k.box('timber', W_DARK, 0.7, 0.7, 0.7, bx, 0.35, hz + 0.1, 'bellows frame');
    k.box('hide', '#ffffff', 0.6, 0.26, 0.95, bx, 0.86, hz + 0.1, 'bellows', { r: [0.12, 0, 0] });
    k.box('timber', W_DARK, 0.66, 0.05, 0.98, bx, 1.0, hz + 0.1, 'bellows', { r: [0.12, 0, 0] });
    k.beam([bx, 1.0, hz - 0.2], [bx, 1.7, hz - 0.33], 0.06, 0.06, 'timber', W_TINT, 'bellows pole');
    k.solid(hx, hz + 0.1, 1.9, 1.5, 5.62); k.solid(bx, hz + 0.1, 0.8, 0.9, 1.72);
    // the lean-to roof: posts at the front, the back on the hearth's side
    const yb = 3.2, yf = 2.6;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (W / 2 - 0.15), z = sz * (D / 2 - 0.15), h = sz < 0 ? yf : yb;
      k.box('timber', W_TINT, 0.22, h, 0.22, x, h / 2, z, 'forge post'); k.solid(x, z, 0.26, 0.26, h);
    }
    const a = Math.atan2(yb - yf, D), sl = (D + 0.6) / Math.cos(a);
    k.box('shingles', '#ffffff', W + 0.5, 0.14, sl, 0, (yb + yf) / 2 + 0.12, 0, 'forge roof', { r: [r3(-a), 0, 0], under: 'planks', edge: ['timber', '#e4cdb4'] });
    for (const sz of [-1, 1]) k.box('timber', W_DARK, W, 0.2, 0.2, 0, (sz < 0 ? yf : yb) - 0.05, sz * (D / 2 - 0.15), 'forge beam');
    return k;
  },
  /** An anvil on its oak stump, a hammer resting on it. */
  anvil() {
    const k = pen();
    k.cyl('timber', '#d8bc98', 0.32, 0.36, 0.5, 0, 0.25, 0, 'anvil stump', { n: 9 });
    k.box('iron', '#ffffff', 0.32, 0.18, 0.26, 0, 0.59, 0, 'anvil');
    k.box('iron', '#e8e8e8', 0.62, 0.14, 0.24, 0.04, 0.75, 0, 'anvil');
    k.cone('iron', '#e8e8e8', 0.11, 0.3, -0.42, 0.76, 0, 'anvil', { n: 6, r: [0, 0, r3(Math.PI / 2)] });
    k.box('timber', W_TINT, 0.36, 0.04, 0.04, 0.15, 0.84, 0.05, 'hammer', { r: [0, 0.4, 0] });
    k.box('iron', '#c8c8c8', 0.08, 0.08, 0.14, 0.31, 0.85, 0.12, 'hammer', { r: [0, 0.4, 0] });
    k.solid(-0.1, 0, 1.0, 0.74, 0.88);
    return k;
  },
  /** A stone quench trough with water. */
  'quench-trough'() {
    const k = pen(), w = 1.4, d = 0.62, h = 0.62;
    k.box('stone', STONE, w, h, d, 0, h / 2, 0, 'quench trough');
    k.box('water', '#6a8aa0', w - 0.2, 0.04, d - 0.2, 0, h - 0.08, 0, 'water');
    k.box('iron', '#d0d0d0', 0.06, 0.6, 0.04, 0.45, h + 0.15, 0.05, 'tongs', { r: [0, 0, 0.5] });
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** A tool rack against a post: tongs, hammers and files hanging from a rail. */
  'tool-rack'() {
    const k = pen(), w = 1.6;
    for (const sx of [-1, 1]) k.box('timber', W_TINT, 0.12, 1.7, 0.12, sx * (w / 2 - 0.06), 0.85, 0, 'tool rack');
    for (const y of [1.55, 0.45]) k.box('timber', '#ecd8bc', w, 0.08, 0.1, 0, y, 0, 'tool rack');
    for (let i = 0; i < 5; i++) {
      const x = -w / 2 + 0.3 + i * (w - 0.6) / 4;
      k.box('iron', i % 2 ? '#e0e0e0' : '#c8c8c8', 0.05, 0.75, 0.04, x, 1.1, -0.06, 'tool');
      k.box(i % 2 ? 'iron' : 'timber', i % 2 ? '#ffffff' : W_DARK, i % 2 ? 0.16 : 0.08, 0.12, 0.08, x, 0.72, -0.06, 'tool');
    }
    k.solid(0, 0, w, 0.35, 1.7);
    return k;
  },
  /** A heap of charcoal and two sacks of it. */
  'coal-heap'(r) {
    const k = pen();
    k.cone('charcoal', '#ffffff', 0.9, 0.62, 0, 0.31, 0, 'coal heap', { n: 9 });
    k.blob('charcoal', '#e0e0e0', 0.4, 0.3, 0.3, 0.1, 'coal heap');
    for (const sx of [-1, 1]) k.blob('cloth', '#b8a080', 0.32, sx * 0.85, 0.3, 0.55, 'coal sack', { sc: [1, 1.4, 0.9] });
    k.solid(0, 0.08, 2.2, 1.9, 0.64);
    return k;
  },
  // ------------------------------------------------------------------ the charcoal burner
  /** The earth kiln (a charcoal clamp): a low turf-covered mound over the stacked wood, vent holes round its foot and
   *  a smoke hole on top (`smoke` in its parts: tag 'kiln smoke'). */
  'charcoal-kiln'() {
    const k = pen(), R = 2.1, H = 1.5;
    k.cyl('soil', '#8a6a50', R, R + 0.15, 0.5, 0, 0.25, 0, 'kiln mound', { n: 14 });
    k.cone('sod', '#d8d0b8', R, H - 0.4, 0, 0.5 + (H - 0.5) / 2 - 0.05, 0, 'kiln mound', { n: 14 });
    k.cyl('charcoal', '#ffffff', 0.25, 0.3, 0.12, 0, H - 0.08, 0, 'kiln smoke');
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      k.box('charcoal', '#ffffff', 0.22, 0.16, 0.08, Math.sin(a) * (R + 0.1), 0.22, Math.cos(a) * (R + 0.1), 'kiln vent', { r: [0, r3(a), 0] });
    }
    k.solid(0, 0, 2 * R + 0.3, 2 * R + 0.3, H);
    return k;
  },
  /** A stack of cut logs (cordwood) between end posts. */
  'log-stack'(r) {
    const k = pen(), len = 2.8, rows = 3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_TINT, 0.12, 1.3, 0.12, sx * (len / 2 - 0.15), 0.65, sz * 0.48, 'log stack post');
    for (let j = 0; j < rows; j++) for (let i = 0; i < 4 - (j === rows - 1 ? 1 : 0); i++)
      log(k, -len / 2 + 0.55 + i * 0.6 + (j % 2) * 0.3, 0.2 + j * 0.36, 0, 1.0, 0.18, 0, ['#e8d0b0', '#dcc4a0', '#f0dcc0'][Math.floor(r() * 3)]);
    k.solid(0, 0, len + 0.05, 1.1, 1.3);
    return k;
  },
  /** The charcoal burner's hut: a cone of poles under turf, a doorway on its front. */
  'charcoal-hut'() {
    const k = pen(), R = 1.6, H = 3.1;
    k.cone('sod', '#e0dcc8', R, H, 0, H / 2, 0, 'charcoal hut', { n: 10 });
    // the doorway lies on the cone's slope (its radius at the door's middle), leaning in with it
    const lean = Math.atan2(R, H), rz = R * (1 - 0.75 / H) + 0.03;
    k.box('door', '#4a3428', 0.8, 1.55, 0.05, 0, 0.75, -rz, 'hut door', { r: [r3(lean), 0, 0] });
    for (const sx of [-1, 1]) k.beam([sx * 0.48, 0, -R - 0.02], [sx * 0.2, 1.6, -R * (1 - 1.6 / H) - 0.02], 0.1, 0.1, 'timber', W_DARK, 'hut door frame');
    for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * Math.PI * 2; k.rod([Math.sin(a) * 0.2, H - 0.3, Math.cos(a) * 0.2], [Math.sin(a) * 0.45, H + 0.35, Math.cos(a) * 0.45], 0.05, 'timber', W_TINT, 'hut pole'); }
    k.solid(0, -0.05, 2 * R, 2 * R + 0.1, H);
    return k;
  },
  // ------------------------------------------------------------------ the butcher
  /** A meat rack: two posts and a beam with iron hooks, sides of meat and hams hanging. */
  'meat-rack'(r) {
    const k = pen(), w = 2.4, h = 2.2;
    for (const sx of [-1, 1]) k.box('timber', W_TINT, 0.16, h, 0.16, sx * (w / 2 - 0.08), h / 2, 0, 'meat rack');
    k.box('timber', W_DARK, w, 0.14, 0.14, 0, h - 0.07, 0, 'meat rack');
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + 0.45 + i * (w - 0.9) / 3, big = i % 2 === 0;
      k.box('iron', '#d0d0d0', 0.03, 0.3, 0.03, x, h - 0.3, 0, 'meat hook');
      k.blob('clay', big ? '#e08070' : '#d89070', big ? 0.26 : 0.2, x, h - (big ? 0.85 : 0.68), 0, 'meat', { sc: [0.8, big ? 1.9 : 1.4, 0.6] });
    }
    k.solid(0, 0, w, 0.5, h);
    return k;
  },
  /** A chopping block (a thick round of oak) with a cleaver bitten into it. */
  'chop-block'() {
    const k = pen();
    k.cyl('timber', '#e0c8a8', 0.38, 0.42, 0.78, 0, 0.39, 0, 'chopping block', { n: 10 });
    k.box('iron', '#ffffff', 0.04, 0.2, 0.3, 0.08, 0.86, 0, 'cleaver');
    k.box('timber', W_DARK, 0.04, 0.05, 0.22, 0.08, 0.92, 0.25, 'cleaver');
    k.solid(0, 0.02, 0.86, 0.9, 0.95);
    return k;
  },
  /** A smokehouse: a small stone hut with a plank door, a pitched roof and a smoke vent in its ridge. */
  smokehouse() {
    const k = pen(), w = 2.2, d = 2.2, h = 2.2, rise = 0.9;
    k.box('fieldstone', '#d0c8bc', w, h, d, 0, h / 2, 0, 'smokehouse');
    k.box('door', '#7a5232', 0.8, 1.6, 0.06, 0, 0.8, -d / 2 - 0.03, 'smokehouse door');
    k.prism('fieldstone', '#d0c8bc', [[-w / 2, 0], [w / 2, 0], [0, rise]], d - 0.02, 0, h, 0, [r3(-Math.PI / 2), 0, 0], 'smokehouse gable');
    const a = Math.atan2(rise, w / 2), sl = (w / 2 + 0.3) / Math.cos(a);
    for (const sx of [-1, 1]) k.box('shingles', '#ffffff', sl, 0.12, d + 0.4, sx * (Math.cos(a) * sl / 2 - 0.15) + sx * 0.01, h + rise - Math.sin(a) * sl / 2 + 0.12, 0, 'smokehouse roof', { r: [0, 0, r3(-sx * a)], under: 'planks', edge: ['timber', '#e4cdb4'] });
    k.box('timber', W_DARK, 0.5, 0.35, 0.5, 0, h + rise + 0.2, 0, 'smoke vent');
    k.box('shingles', '#ffffff', 0.7, 0.08, 0.7, 0, h + rise + 0.42, 0, 'smoke vent');
    k.solid(0, 0, w, d + 0.06, h + rise);
    return k;
  },
  // ------------------------------------------------------------------ the tanner
  /** Hides stretched on pole frames to dry. */
  'hide-rack'(r) {
    const k = pen(), n = 2, fw = 1.3;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * (fw + 0.2);
      for (const sx of [-1, 1]) k.box('timber', W_TINT, 0.1, 2.0, 0.1, x + sx * fw / 2, 1.0, 0, 'hide frame');
      for (const y of [0.35, 1.9]) k.box('timber', W_DARK, fw + 0.1, 0.08, 0.08, x, y, 0, 'hide frame');
      k.box('hide', ['#ffffff', '#f0dcc8'][i % 2], fw - 0.25, 1.3, 0.04, x, 1.12, 0, 'hide');
    }
    k.solid(0, 0, n * (fw + 0.2), 0.4, 2.0);
    return k;
  },
  /** Tanning vats: three stone-rimmed pits of dark liquor in a row. */
  'tan-vats'(r) {
    const k = pen();
    ['#8a6a40', '#7a5a38', '#9a7848'].forEach((t, i) => {
      const x = (i - 1) * 1.2;
      k.cyl('stone', STONE, 0.55, 0.58, 0.55, x, 0.27, 0, 'tan vat', { n: 12 });
      k.cyl('mud', t, 0.45, 0.45, 0.04, x, 0.5, 0, 'tan liquor', { n: 12 });
    });
    k.beam([-1.6, 0.9, 0.25], [1.6, 0.6, -0.2], 0.08, 0.08, 'timber', W_TINT, 'vat pole');
    k.solid(0, 0, 3.6, 1.2, 0.6);
    return k;
  },
  // ------------------------------------------------------------------ the carpenter
  /** A saw pit: a timber-lined pit, a log on cross-bearers over it, sawdust round the edge. */
  sawpit(r) {
    const k = pen(), L = 4, W = 1.4;
    k.box('soil', '#6a5040', L - 0.3, 0.06, W - 0.3, 0, -0.02, 0, 'saw pit');
    for (const sz of [-1, 1]) k.box('timber', W_DARK, L, 0.24, 0.22, 0, 0.12, sz * (W / 2 - 0.11), 'saw pit edge');
    for (const sx of [-1, 1]) k.box('timber', W_DARK, 0.22, 0.24, W - 0.44, sx * (L / 2 - 0.11), 0.12, 0, 'saw pit edge');
    for (const x of [-1.1, 1.1]) k.box('timber', W_TINT, 0.18, 0.18, W + 0.3, x, 0.33, 0, 'saw pit bearer');
    log(k, 0, 0.62, 0, 3.6, 0.22, Math.PI / 2);
    k.box('iron', '#e0e0e0', 0.04, 1.4, 0.3, 0.6, 0.9, 0, 'pit saw');
    for (let i = 0; i < 3; i++) k.blob('planks', '#f4e4c8', 0.3, -1.6 + i * 1.5, 0.05, W / 2 + 0.25, 'sawdust', { sc: [1.4, 0.25, 0.8] });
    k.solid(0, 0, L, W + 0.3, 0.9);
    return k;
  },
  /** Sawn planks stacked on bearers to season, a sawhorse beside them. */
  'lumber-stack'(r) {
    const k = pen(), L = 3;
    for (const x of [-1.1, 0, 1.1]) k.box('timber', W_DARK, 0.14, 0.14, 1.1, x, 0.07, 0, 'lumber bearer');
    for (let j = 0; j < 5; j++) k.box('planks', ['#f0dcc0', '#e8d0b0', '#f4e4cc'][j % 3], L - (j % 2) * 0.1, 0.08, 1.0, 0, 0.18 + j * 0.1, 0, 'lumber');
    for (const sx of [-1, 1]) k.beam([L / 2 + 0.6 + sx * 0.25, 0, -0.3], [L / 2 + 0.6, 0.7, 0], 0.07, 0.07, 'timber', W_TINT, 'sawhorse'), k.beam([L / 2 + 0.6 + sx * 0.25, 0, 0.3], [L / 2 + 0.6, 0.7, 0], 0.07, 0.07, 'timber', W_TINT, 'sawhorse');
    k.box('timber', W_DARK, 0.12, 0.1, 0.9, L / 2 + 0.6, 0.72, 0, 'sawhorse');
    k.solid(0, 0, L, 1.1, 0.64); k.solid(L / 2 + 0.6, 0, 0.6, 0.9, 0.78);
    return k;
  },
  // ------------------------------------------------------------------ the cooper
  /** Finished barrels stacked three and two, a few hoops leaning against them. */
  'barrel-stack'(r) {
    const k = pen();
    for (let i = 0; i < 3; i++) barrel(k, (i - 1) * 0.76, 0.37, 0, true, ['#e0c4a0', '#e8d0b0', '#d8bc98'][i]);
    for (let i = 0; i < 2; i++) barrel(k, (i - 0.5) * 0.76, 1.0, 0, true, '#e8ccaa');
    for (const x of [1.35, 1.45]) k.cyl('iron', '#a8acb0', 0.4, 0.4, 0.04, x, 0.4, -0.2, 'hoop', { n: 12, r: [0, 0, r3(Math.PI / 2 - 0.25)] });
    k.solid(0.25, -0.1, 3.0, 1.3, 1.4);
    return k;
  },
  // ------------------------------------------------------------------ the potter
  /** A bottle kiln: a round brick body, a tapering neck, a glowing fire mouth at its foot. */
  'pottery-kiln'() {
    const k = pen(), R = 1.25;
    k.cyl('clay', '#e0b8a0', R, R + 0.1, 1.8, 0, 0.9, 0, 'pottery kiln', { n: 14 });
    k.cyl('clay', '#d8b098', 0.5, R, 1.4, 0, 2.5, 0, 'pottery kiln', { n: 14 });
    k.cyl('clay', '#c89c88', 0.55, 0.55, 0.3, 0, 3.35, 0, 'pottery kiln', { n: 12 });
    k.box('glass', '#ff9a40', 0.55, 0.5, 0.06, 0, 0.35, -R - 0.08, 'kiln fire');
    k.box('stone', STONE, 0.85, 0.75, 0.2, 0, 0.42, -R - 0.02, 'kiln mouth');
    k.solid(0, 0, 2 * R + 0.25, 2 * R + 0.3, 3.5);
    return k;
  },
  /** A potter's wheel on its low bench, a pot on the wheel. */
  'potters-wheel'() {
    const k = pen();
    k.box('planks', '#e0c8a8', 1.1, 0.45, 0.6, 0, 0.225, 0.25, 'potters bench');
    k.cyl('stone', '#d8d0c4', 0.42, 0.42, 0.1, 0, 0.2, -0.25, 'potters wheel', { n: 12 });
    k.cyl('timber', W_DARK, 0.06, 0.06, 0.5, 0, 0.45, -0.25, 'potters wheel');
    k.cyl('timber', '#e0c8a8', 0.3, 0.3, 0.06, 0, 0.72, -0.25, 'potters wheel', { n: 12 });
    k.cyl('clay', '#d89878', 0.15, 0.2, 0.3, 0, 0.9, -0.25, 'pot');
    k.solid(0, -0.06, 1.15, 1.3, 1.05);
    return k;
  },
  /** A shelf of finished pots and jugs. */
  'pot-shelf'(r) {
    const k = pen(), w = 2;
    for (const sx of [-1, 1]) k.box('timber', W_TINT, 0.1, 1.3, 0.45, sx * (w / 2 - 0.05), 0.65, 0, 'pot shelf');
    for (const y of [0.1, 0.65, 1.2]) k.box('planks', '#ecd8bc', w, 0.06, 0.45, 0, y, 0, 'pot shelf');
    for (const y of [0.13, 0.68]) for (let i = 0; i < 4; i++) { const big = (i + (y > 0.5 ? 1 : 0)) % 2; k.cyl('clay', ['#d89878', '#c8886a', '#e0a888'][(i + 2) % 3], big ? 0.17 : 0.12, big ? 0.13 : 0.1, big ? 0.38 : 0.28, -0.7 + i * 0.47, y + (big ? 0.19 : 0.14), 0, 'pot'); }
    k.solid(0, 0, w, 0.5, 1.3);
    return k;
  },
  // ------------------------------------------------------------------ the weaver and dyer
  /** Dye vats: three wooden tubs of blue, red and yellow dye, a stirring pole. */
  'dye-vats'() {
    const k = pen();
    ['#3f5f9a', '#a83a30', '#d8a830'].forEach((t, i) => {
      const x = (i - 1) * 1.2;
      k.cyl('planks', '#d8bc98', 0.52, 0.48, 0.85, x, 0.425, 0, 'dye vat', { n: 12 });
      k.cyl('iron', '#a8acb0', 0.535, 0.535, 0.06, x, 0.7, 0, 'dye vat hoop', { n: 12 });
      k.cyl('water', t, 0.46, 0.46, 0.04, x, 0.81, 0, 'dye');
    });
    k.beam([0.9, 1.6, 0.1], [1.3, 0.6, 0], 0.06, 0.06, 'timber', W_TINT, 'dye pole');
    k.solid(0, 0, 3.5, 1.1, 0.9);
    return k;
  },
  /** Lines of freshly dyed cloth hanging to dry between posts. */
  'cloth-lines'(r) {
    const k = pen(), L = 4;
    const cols = ['#3f5f9a', '#a83a30', '#d8a830', '#4f8a5a', '#7a4a8a', '#e8e0d0'];
    for (const z of [-0.5, 0.5]) {
      for (const sx of [-1, 1]) { k.box('timber', W_TINT, 0.12, 2.4, 0.12, sx * L / 2, 1.2, z, 'cloth line post'); k.solid(sx * L / 2, z, 0.16, 0.16, 2.4); }
      k.box('iron', '#d0d0d0', L, 0.02, 0.02, 0, 2.3, z, 'cloth line');
      for (let i = 0; i < 3; i++) k.box('cloth', cols[(i + (z > 0 ? 3 : 0)) % cols.length], 1.05, 1.3, 0.03, -L / 2 + 0.75 + i * 1.25, 1.62, z, 'dyed cloth');
    }
    return k;
  },
  // ------------------------------------------------------------------ the baker and brewer
  /** A bread oven: a clay dome on a stone base, a dark mouth with a wooden door leaning beside it, a little flue. */
  'bread-oven'() {
    const k = pen(), R = 0.95;
    k.box('stone', STONE, 2.1, 0.8, 2.1, 0, 0.4, 0, 'oven base');
    k.blob('clay', '#e8c0a0', R, 0, 0.85, 0.05, 'oven dome', { sc: [1.05, 1.0, 1.05] });
    k.box('stone', '#c0b8ac', 0.7, 0.55, 0.3, 0, 1.08, -R + 0.12, 'oven mouth');
    k.box('charcoal', '#ffffff', 0.45, 0.32, 0.06, 0, 1.03, -R - 0.05, 'oven fire');
    k.box('planks', '#d8bc98', 0.5, 0.42, 0.05, 0.62, 1.0, -1.08, 'oven door', { r: [0.2, 0, 0] });
    k.cyl('clay', '#d0a890', 0.12, 0.14, 0.5, 0.25, 1.85, 0.35, 'oven flue', { n: 8 });
    k.solid(0, 0, 2.1, 2.3, 1.8);
    return k;
  },
  /** A mash tun: a great wooden vat on a low platform with steps, a paddle in it. */
  'mash-tun'() {
    const k = pen(), R = 0.95;
    k.box('planks', '#d8bc98', 2.2, 0.3, 2.2, 0, 0.15, 0, 'brew platform');
    k.cyl('planks', '#e0c4a0', R, R - 0.05, 1.2, 0, 0.9, 0, 'mash tun', { n: 14 });
    for (const y of [0.55, 1.3]) k.cyl('iron', '#a8acb0', R + 0.01, R + 0.01, 0.07, 0, y, 0, 'mash tun hoop', { n: 14 });
    k.cyl('mud', '#c8a060', R - 0.1, R - 0.1, 0.04, 0, 1.45, 0, 'mash');
    k.beam([0.2, 1.1, 0.1], [0.55, 2.2, -0.2], 0.08, 0.08, 'timber', W_TINT, 'mash paddle');
    for (let i = 0; i < 2; i++) k.box('planks', '#d8bc98', 0.8, 0.15, 0.3, 0, 0.075 + i * 0.15, -1.25 - (1 - i) * 0.3, 'brew step');
    k.solid(0, -0.3, 2.2, 2.8, 1.6);
    return k;
  },
  /** A rack of barrels on their sides (ale ageing), chocks under them. */
  'brew-barrels'(r) {
    const k = pen(), n = 4;
    k.box('timber', W_DARK, 3.3, 0.16, 0.25, 0, 0.08, -0.3, 'barrel rack'); k.box('timber', W_DARK, 3.3, 0.16, 0.25, 0, 0.08, 0.3, 'barrel rack');
    for (let i = 0; i < n; i++) barrel(k, -1.2 + i * 0.8, 0.52, 0, false, ['#e0c4a0', '#e8d0b0'][i % 2]);
    k.solid(0, 0, 3.3, 0.9, 1.0);
    return k;
  },
  // ------------------------------------------------------------------ the farm
  /** A water trough: planked, on low legs, 2.2 m long (a cow or horse drinks at it). */
  'trough-water'() {
    const k = pen(), L = 2.2, d = 0.62, h = 0.6;
    k.box('planks', '#dcc4a4', L, h - 0.12, d, 0, (h - 0.12) / 2 + 0.12, 0, 'water trough');
    for (const sx of [-1, 1]) k.box('timber', W_DARK, 0.14, 0.14, d + 0.12, sx * (L / 2 - 0.25), 0.07, 0, 'trough foot');
    k.box('water', '#7aa0c0', L - 0.14, 0.04, d - 0.14, 0, h - 0.06, 0, 'water');
    k.solid(0, 0, L, d + 0.12, h);
    return k;
  },
  /** A feed trough: a V of boards on trestle legs, hay and grain in it. */
  'trough-feed'() {
    const k = pen(), L = 2.2, h = 0.62;
    k.prism('planks', '#dcc4a4', [[-0.34, 0.24], [0.34, 0.24], [0.08, -0.06], [-0.08, -0.06]], L, 0, h - 0.2, 0, [r3(-Math.PI / 2), 0, r3(Math.PI / 2)], 'feed trough');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.beam([sx * (L / 2 - 0.2), 0, sz * 0.3], [sx * (L / 2 - 0.2), h - 0.25, 0], 0.07, 0.07, 'timber', W_TINT, 'trough leg');
    k.box('thatch', '#f0dca0', L - 0.12, 0.08, 0.36, 0, h - 0.02, 0, 'feed');
    k.solid(0, 0, L, 0.74, h + 0.05);
    return k;
  },
  /** A pig sty: a low stone shelter at the back of a railed pen of mud, a trough at the front (pen 5 × 4 m). */
  pigsty() {
    const k = pen(), W = 5, D = 4, sh = 1.4;
    k.box('mud', '#ffffff', W - 0.3, 0.05, D - 0.3, 0, 0.02, 0, 'sty mud');
    k.box('fieldstone', '#d0c8bc', 2.4, sh, 1.6, -W / 2 + 1.4, sh / 2, D / 2 - 0.95, 'sty shelter');
    k.box('slate', '#ffffff', 2.7, 0.14, 2.0, -W / 2 + 1.4, sh + 0.15, D / 2 - 0.9, 'sty roof', { r: [0.2, 0, 0], under: 'planks' });
    k.box('door', '#3a2a20', 0.7, 0.8, 0.05, -W / 2 + 1.4, 0.4, D / 2 - 1.77, 'sty opening');
    k.solid(-W / 2 + 1.4, D / 2 - 0.9, 2.7, 2.0, sh + 0.3);
    railRun(k, [-W / 2, -D / 2], [W / 2, -D / 2], 1.0); railRun(k, [-W / 2, D / 2], [W / 2, D / 2], 1.0);
    railRun(k, [-W / 2, -D / 2 + 0.15], [-W / 2, D / 2 - 0.15], 1.0); railRun(k, [W / 2, -D / 2 + 0.15], [W / 2, D / 2 - 0.15], 1.0);
    k.box('planks', '#c8b090', 1.4, 0.3, 0.4, 1.2, 0.15, -D / 2 + 0.45, 'sty trough'); k.solid(1.2, -D / 2 + 0.45, 1.4, 0.4, 0.32);
    return k;
  },
  /** A sheep fold: woven hurdles round a 7 × 6 m pen, a gap with a hurdle gate swung open. */
  sheepfold() {
    const k = pen(), W = 7, D = 6, h = 1.05, g = 1.4;
    hurdleRun(k, [-W / 2, D / 2], [W / 2, D / 2], h);
    hurdleRun(k, [-W / 2, -D / 2 + 0.1], [-W / 2, D / 2 - 0.1], h); hurdleRun(k, [W / 2, -D / 2 + 0.1], [W / 2, D / 2 - 0.1], h);
    hurdleRun(k, [-W / 2, -D / 2], [-g / 2, -D / 2], h); hurdleRun(k, [g / 2, -D / 2], [W / 2, -D / 2], h);
    hurdleRun(k, [g / 2 + 0.1, -D / 2 - 0.1], [g / 2 + 0.2, -D / 2 - 1.35], h);       // the gate hurdle, swung out
    return k;
  },
  /** A hen house on legs with a ramp, and a wire run beside it. */
  'hen-run'() {
    const k = pen(), W = 3.6, D = 2.4;
    const hx = -W / 2 + 0.8;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_TINT, 0.1, 0.5, 0.1, hx + sx * 0.6, 0.25, sz * 0.55, 'hen house leg');
    k.box('planks', '#f0dcc4', 1.4, 0.9, 1.3, hx, 0.95, 0, 'hen house');
    k.box('shingles', '#ffffff', 1.6, 0.08, 1.6, hx, 1.5, 0, 'hen house roof', { r: [0.25, 0, 0], under: 'planks' });
    k.beam([hx + 0.8, 0.02, -0.2], [hx + 0.2, 0.55, -0.2], 0.3, 0.04, 'planks', '#e0c8a8', 'hen ramp');
    k.solid(hx, 0, 1.6, 1.6, 1.6);
    const x0 = hx + 0.75, x1 = W / 2, H = 1.1;
    for (const [a, b] of [[[x0, -D / 2], [x1, -D / 2]], [[x0, D / 2], [x1, D / 2]], [[x1, -D / 2], [x1, D / 2]]]) {
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
      for (let i = 0; i <= Math.round(L / 1.1); i++) { const t = i / Math.round(L / 1.1); k.box('timber', W_TINT, 0.08, H, 0.08, a[0] + dx * t, H / 2, a[1] + dz * t, 'hen run post'); }
      for (const y of [0.1, H / 2, H - 0.05]) k.box('iron', '#c8ccd0', 0.025, 0.025, L, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, 'hen run wire', { r: [0, r3(yaw), 0] });
      for (let i = 1; i < Math.round(L / 0.25); i++) { const t = i / Math.round(L / 0.25); k.box('iron', '#c8ccd0', 0.02, H - 0.1, 0.02, a[0] + dx * t, H / 2, a[1] + dz * t, 'hen run wire'); }
      k.solid((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.12, L + 0.08, H, yaw);
    }
    return k;
  },
  /** A hay rack: a slatted V of rails on legs, full of hay (cattle and horses feed from both sides). */
  'hay-rack'() {
    const k = pen(), L = 2.2, h = 1.6;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_TINT, 0.12, h, 0.12, sx * (L / 2 - 0.08), h / 2, sz * 0.35, 'hay rack');
    for (const sz of [-1, 1]) for (let i = 0; i < 6; i++) k.beam([-L / 2 + 0.25 + i * (L - 0.5) / 5, 0.65, sz * 0.05], [-L / 2 + 0.25 + i * (L - 0.5) / 5, h - 0.05, sz * 0.38], 0.05, 0.05, 'timber', '#ecd8bc', 'hay rack');
    k.box('timber', W_DARK, L, 0.1, 0.1, 0, 0.62, 0, 'hay rack');
    k.box('thatch', '#f0dca0', L - 0.3, 0.65, 0.5, 0, 1.15, 0, 'hay');
    k.blob('thatch', '#f4e0a8', 0.45, 0, 1.55, 0, 'hay', { sc: [2.0, 0.6, 0.9] });
    k.solid(0, 0, L, 0.86, h + 0.05);
    return k;
  },
  /** A dung heap in a three-sided plank bay, a fork stuck in it. */
  'dung-heap'() {
    const k = pen(), W = 2.4, D = 2;
    k.blob('mud', '#e8d8c8', 0.9, 0, 0.35, 0.1, 'dung heap', { sc: [1.25, 0.6, 1.0] });
    k.blob('thatch', '#c8a870', 0.35, 0.4, 0.55, -0.1, 'dung heap', { sc: [1.2, 0.4, 1] });
    for (const [x, z, w, d] of [[0, D / 2 - 0.05, W, 0.1], [-W / 2 + 0.05, 0, 0.1, D], [W / 2 - 0.05, 0, 0.1, D]]) k.box('planks', '#c8b090', w, 0.8, d, x, 0.4, z, 'dung bay');
    k.beam([0.3, 0.4, 0.2], [0.6, 1.5, 0.4], 0.04, 0.04, 'timber', W_TINT, 'fork');
    k.solid(0, 0, W, D, 0.9);
    return k;
  },
  /** A farm well: a low stone ring with a bucket on its rope, and a sweep pole (a counterweighted lever) to draw it. */
  'well-sweep'() {
    const k = pen();
    k.cyl('fieldstone', '#d8d0c4', 0.75, 0.8, 0.75, 0, 0.375, 0, 'well ring', { n: 12 });
    k.cyl('water', '#5a7a90', 0.6, 0.6, 0.04, 0, 0.7, 0, 'well water', { n: 12 });
    k.box('timber', W_TINT, 0.2, 2.4, 0.2, 1.2, 1.2, 0, 'sweep post');
    k.beam([2.6, 1.0, 0], [-0.1, 3.4, 0], 0.1, 0.1, 'timber', '#e8d0b0', 'sweep pole');
    k.box('stone', '#b8b0a4', 0.4, 0.4, 0.4, 2.55, 0.9, 0, 'sweep weight');
    k.box('iron', '#c0c0c0', 0.02, 2.2, 0.02, -0.05, 2.25, 0, 'well rope');
    k.cyl('planks', '#d8bc9c', 0.17, 0.14, 0.3, -0.05, 1.05, 0, 'bucket');
    k.solid(0, 0, 1.6, 1.6, 0.8); k.solid(1.2, 0, 0.3, 0.3, 2.4); k.solid(2.55, 0, 0.5, 0.5, 1.15);
    return k;
  },
  /** A hay cart: two big wheels, a bed piled with hay, shafts resting on the ground. */
  haycart(r) {
    const k = pen(), L = 2.6, W = 1.5;
    k.box('planks', '#dcc4a4', W, 0.12, L, 0, 0.85, 0, 'cart bed');
    for (const sx of [-1, 1]) {
      k.box('planks', '#d0b898', 0.08, 0.5, L, sx * (W / 2 - 0.04), 1.12, 0, 'cart side');
      k.cyl('timber', '#c8a880', 0.62, 0.62, 0.1, sx * (W / 2 + 0.12), 0.62, 0.2, 'cart wheel', { n: 12, r: [0, 0, r3(Math.PI / 2)] });
      k.cyl('iron', '#a0a4a8', 0.14, 0.14, 0.16, sx * (W / 2 + 0.12), 0.62, 0.2, 'cart hub', { r: [0, 0, r3(Math.PI / 2)] });
      k.beam([sx * 0.45, 0.85, -L / 2], [sx * 0.4, 0.08, -L / 2 - 1.5], 0.08, 0.08, 'timber', W_TINT, 'cart shaft');
    }
    k.box('thatch', '#f0dca0', W - 0.1, 0.8, L - 0.2, 0, 1.55, 0, 'hay load');
    k.blob('thatch', '#f4e0a8', 0.7, 0, 1.95, 0, 'hay load', { sc: [1.0, 0.45, 1.7] });
    k.solid(0, -0.55, W + 0.5, L + 1.9, 2.15);
    return k;
  },
  /** A wooden plough: a beam with an iron share, two handles. */
  plough() {
    const k = pen();
    k.beam([0, 0.55, -1.2], [0, 0.25, 0.4], 0.12, 0.12, 'timber', '#d8bc98', 'plough beam');
    k.prism('iron', '#e0e0e0', [[0, 0], [0.5, 0], [0.1, 0.25]], 0.24, 0, 0.12, 0.45, [r3(-Math.PI / 2), r3(Math.PI / 2), 0], 'plough share');
    for (const sx of [-1, 1]) k.beam([sx * 0.06, 0.25, 0.45], [sx * 0.32, 0.95, 1.2], 0.06, 0.06, 'timber', W_TINT, 'plough handle');
    k.solid(0, 0, 0.8, 2.6, 1.0);
    return k;
  },
  /** A scarecrow: a pole and cross-arm, a sack head with a straw hat, an old coat, straw at the cuffs. */
  scarecrow() {
    const k = pen();
    k.box('timber', W_TINT, 0.1, 2.0, 0.1, 0, 1.0, 0, 'scarecrow');
    k.box('timber', W_TINT, 1.5, 0.08, 0.08, 0, 1.55, 0, 'scarecrow');
    k.blob('cloth', '#d8c8a0', 0.22, 0, 2.08, 0, 'scarecrow head');
    k.cone('thatch', '#f0dca0', 0.34, 0.35, 0, 2.38, 0, 'scarecrow hat', { n: 8 });
    k.box('cloth', '#7a6a8a', 0.6, 0.75, 0.22, 0, 1.4, 0, 'scarecrow coat');
    k.box('cloth', '#6a5a7a', 1.3, 0.2, 0.2, 0, 1.55, 0, 'scarecrow coat');
    for (const sx of [-1, 1]) k.blob('thatch', '#f4e0a8', 0.1, sx * 0.72, 1.5, 0, 'straw');
    k.solid(0, 0, 1.55, 0.46, 2.0);
    return k;
  },
  /** Beehives: three straw skeps on a plank bench. */
  beehives() {
    const k = pen(), L = 2.4;
    for (const sx of [-1, 1]) k.box('timber', W_TINT, 0.12, 0.5, 0.45, sx * (L / 2 - 0.15), 0.25, 0, 'bee bench');
    k.box('planks', '#e8d0b0', L, 0.08, 0.55, 0, 0.53, 0, 'bee bench');
    for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.75; k.blob('thatch', '#f0d898', 0.34, x, 0.78, 0, 'skep', { sc: [1, 1.2, 1] }); k.box('door', '#3a2a20', 0.1, 0.06, 0.04, x, 0.6, -0.32, 'skep door'); }
    k.solid(0, 0, L, 0.7, 1.05);
    return k;
  },
  /** A raised vegetable bed: plank sides round dark soil, rows of greens, cabbages and carrots. */
  'veg-plot'(r) {
    const k = pen(), L = 3.2, W = 1.4;
    k.box('soil', '#6a4a34', L - 0.1, 0.3, W - 0.1, 0, 0.15, 0, 'veg bed');
    for (const sz of [-1, 1]) k.box('planks', '#c8a880', L, 0.34, 0.06, 0, 0.17, sz * (W / 2 - 0.03), 'veg bed edge');
    for (const sx of [-1, 1]) k.box('planks', '#c8a880', 0.06, 0.34, W - 0.12, sx * (L / 2 - 0.03), 0.17, 0, 'veg bed edge');
    for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
      const x = -L / 2 + 0.3 + i * (L - 0.6) / 5, z = -W / 2 + 0.3 + row * (W - 0.6) / 2;
      k.blob(row === 1 ? 'ivy' : 'flowers', row === 1 ? '#e0f0c8' : (row ? '#ffd090' : '#c8e0a0'), row === 1 ? 0.17 : 0.12, x, 0.36, z, 'vegetables');
    }
    k.solid(0, 0, L, W, 0.36);
    return k;
  },
  /** Spare hurdles stacked against a stake. */
  'hurdle-stack'() {
    const k = pen();
    k.box('timber', W_TINT, 0.1, 1.4, 0.1, 0, 0.7, 0.35, 'hurdle stake');
    for (let i = 0; i < 4; i++) {
      const z = 0.25 - i * 0.12;
      for (let j = 0; j < 5; j++) k.box('planks', j % 2 ? '#c8a880' : '#d8b890', 1.8, 0.16, 0.06, 0, 0.18 + j * 0.2, z, 'hurdle', { r: [r3(-0.12 - i * 0.02), 0, 0] });
    }
    k.solid(0, 0.05, 1.85, 0.75, 1.3);
    return k;
  },

  // ------------------------------------------------------------------ farm and village pieces (2026-12-01, settlement presets)
  /** A grain silo: a tall plastered drum on a stone footing with iron hoops, a domed iron cap and vent, a ladder up the
   *  front with a cage. 5 m across, 9.4 m to the top of the cap. */
  silo() {
    const k = pen(), R = 2.5, H = 8.0;
    k.cyl('stone', STONE, R + 0.15, R + 0.2, 0.5, 0, 0.25, 0, 'silo footing', { n: 16 });
    k.cyl('plaster', '#e4ded2', R, R, H - 0.5, 0, 0.5 + (H - 0.5) / 2, 0, 'silo', { n: 16 });
    for (let i = 1; i <= 5; i++) k.cyl('iron', '#a8aeb4', R + 0.04, R + 0.04, 0.12, 0, 0.5 + i * (H - 0.5) / 6, 0, 'silo hoop', { n: 16 });
    k.cone('iron', '#b8bec4', R + 0.15, 1.3, 0, H + 0.65, 0, 'silo cap', { n: 16 });
    k.cyl('iron', '#9aa0a8', 0.3, 0.36, 0.5, 0, H + 1.4, 0, 'silo vent', { n: 8 });
    // the ladder up the front (−z) and the chute at its foot
    for (const sx of [-1, 1]) k.box('iron', '#9aa0a8', 0.06, H - 1.2, 0.06, sx * 0.25, 1.0 + (H - 1.2) / 2, -R - 0.18, 'silo ladder');
    for (let i = 0; i < 18; i++) k.box('iron', '#9aa0a8', 0.5, 0.04, 0.04, 0, 1.2 + i * (H - 1.6) / 17, -R - 0.18, 'silo ladder');
    k.beam([0.9, 2.2, -R + 0.1], [1.3, 0.9, -R - 0.7], 0.4, 0.3, 'iron', '#b0b6bc', 'silo chute');
    k.solid(0, 0, 2 * R + 0.4, 2 * R + 0.4, H + 1.65);
    k.solid(1.1, -R - 0.45, 1.2, 1.5, 2.3);
    return k;
  },
  /** A walk-in chicken coop: a plank house on short legs (2.4 × 2.0 m) with a nesting box out the side, a door, a ramp
   *  down to the yard; hens are a game's own. Bigger than the yard `coop` (a hutch) and the `hen-run`'s house. */
  'chicken-coop'() {
    const k = pen(), W = 2.4, D = 2.0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_DARK, 0.14, 0.4, 0.14, sx * (W / 2 - 0.1), 0.2, sz * (D / 2 - 0.1), 'coop leg');
    k.box('planks', '#f0dcc4', W, 1.6, D, 0, 1.2, 0, 'coop');
    k.box('door', '#8a6040', 0.7, 1.2, 0.05, 0.5, 1.1, -D / 2 - 0.03, 'coop door');
    k.box('planks', '#e0c8a8', 0.5, 0.5, 0.25, -0.6, 1.3, -D / 2 - 0.03, 'coop hatch');
    k.box('planks', '#e8d0b0', 0.55, 0.55, D - 0.4, W / 2 + 0.27, 1.05, 0, 'nest box');
    k.box('shingles', '#ffffff', 0.7, 0.06, D - 0.2, W / 2 + 0.3, 1.38, 0, 'nest box roof', { r: [0, 0, -0.3], under: 'planks' });
    for (const sz of [-1, 1]) k.box('shingles', '#ffffff', W + 0.3, 0.08, D / 2 + 0.3, 0, 2.25, sz * (D / 4 + 0.05), 'coop roof', { r: [r3(sz * 0.45), 0, 0], under: 'planks' });
    k.beam([-0.6, 1.05, -D / 2 - 0.05], [-0.6, 0.02, -D / 2 - 1.1], 0.35, 0.04, 'planks', '#e0c8a8', 'coop ramp');
    k.solid(0.22, 0, 3.5, D + 0.5, 2.5);
    k.solid(-0.6, -D / 2 - 0.55, 0.4, 1.1, 1.05);
    return k;
  },
  /** A fuel pump island: a raised concrete kerb with two pump cabinets (hose on a hook, a price board on top), a bin
   *  and bollards at the ends. Vehicles pull up along both long sides (its x). 4.0 × 1.3 m. */
  'fuel-pump'() {
    const k = pen(), L = 4.0, D = 1.3;
    k.box('stone', '#d8d8d4', L, 0.18, D, 0, 0.09, 0, 'pump island');
    for (const sx of [-1, 1]) {
      const x = sx * 0.85;
      k.box('paint', '#c84a3a', 0.8, 1.7, 0.55, x, 0.18 + 0.85, 0, 'fuel pump');
      k.box('glass', '#e8f0f4', 0.5, 0.35, 0.03, x, 1.35, -0.29, 'pump dial');
      k.box('glass', '#e8f0f4', 0.5, 0.35, 0.03, x, 1.35, 0.29, 'pump dial');
      k.box('paint', '#f4e8c8', 0.84, 0.32, 0.6, x, 2.04, 0, 'pump board');
      k.cyl('iron', '#30343a', 0.04, 0.04, 0.8, x + 0.44, 1.1, 0, 'pump hose', { n: 5 });
      k.box('iron', '#30343a', 0.08, 0.2, 0.12, x + 0.44, 1.55, 0, 'pump nozzle');
    }
    for (const sx of [-1, 1]) k.cyl('paint', '#f0c840', 0.1, 0.1, 0.9, sx * (L / 2 - 0.15), 0.18 + 0.45, 0, 'bollard', { n: 8 });
    k.cyl('iron', '#5a6a5a', 0.2, 0.18, 0.6, 0, 0.48, 0, 'pump bin', { n: 8 });
    k.solid(0, 0, L, D, 2.2);
    return k;
  },
  /** A fuel station canopy: four steel posts and a flat roof 4.6 m up (a truck drives under), lamps under it, a sign
   *  band round the edge. 12 × 8 m; only the posts block. Put pump islands under it along its x. */
  'fuel-canopy'() {
    const k = pen(), W = 12, D = 8, H = 4.6;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (W / 2 - 1.5), z = sz * (D / 2 - 1.2);
      k.box('stone', '#d8d8d4', 0.6, 0.3, 0.6, x, 0.15, z, 'canopy post');
      k.box('iron', '#e8e8e4', 0.34, H, 0.34, x, H / 2, z, 'canopy post');
      k.solid(x, z, 0.6, 0.6, H);
    }
    k.box('plaster', '#f4f2ec', W, 0.5, D, 0, H + 0.25, 0, 'canopy roof');
    k.box('paint', '#c84a3a', W + 0.1, 0.3, D + 0.1, 0, H + 0.2, 0, 'canopy band');
    for (const sx of [-1, 0, 1]) k.box('glass', '#fff4d0', 1.2, 0.05, 0.3, sx * 3.5, H - 0.02, 0, 'canopy lamp');
    return k;
  },
  /** A roadside mailbox on a post (its door to the road, the piece's −z), a little red flag up. */
  mailbox() {
    const k = pen();
    k.box('timber', W_TINT, 0.12, 1.1, 0.12, 0, 0.55, 0, 'mailbox post');
    k.box('timber', W_DARK, 0.3, 0.06, 0.55, 0, 1.12, -0.05, 'mailbox post');
    k.box('iron', '#8a9aa8', 0.26, 0.24, 0.5, 0, 1.27, -0.05, 'mailbox');
    k.cyl('iron', '#8a9aa8', 0.13, 0.13, 0.5, 0, 1.39, -0.05, 'mailbox', { n: 8, r: [Math.PI / 2, 0, 0] });
    k.box('paint', '#c83a2a', 0.03, 0.22, 0.06, 0.15, 1.5, 0.05, 'mailbox flag');
    k.solid(0, -0.05, 0.36, 0.6, 1.53);
    return k;
  },
  /** A driveway gate: two square stone pillars with caps and a pair of five-bar gates swung open (inward, +z), 4.8 m
   *  clear between the pillars — a car, a tractor and a truck (2.6 m) pass. Its −z faces the road. */
  'drive-gate'() {
    const k = pen(), G = 4.8, px = G / 2 + 0.3;
    for (const sx of [-1, 1]) {
      k.box('stone', STONE, 0.6, 1.6, 0.6, sx * px, 0.8, 0, 'gate pillar');
      k.box('stone', '#b8b0a4', 0.72, 0.12, 0.72, sx * px, 1.66, 0, 'gate pillar cap');
      k.solid(sx * px, 0, 0.74, 0.74, 1.72);
      // the leaf, swung open 90° against the inside of the pillar line
      const L = G / 2 - 0.1, hx = sx * (G / 2 - 0.05);
      for (let i = 0; i < 5; i++) k.box('timber', '#ecd8bc', 0.06, 0.09, L, hx, 0.25 + i * 0.22, 0.4 + L / 2, 'gate bar');
      for (const z of [0.42, 0.4 + L / 2, 0.38 + L]) k.box('timber', '#e0c8ac', 0.07, 1.15, 0.1, hx, 0.7, z, 'gate stile');
      k.solid(hx, 0.4 + L / 2, 0.14, L + 0.1, 1.25);
    }
    return k;
  },
  /** The farm's shipping bin: a big lidded plank crate on a pallet by the drive (a game's "sell what you put in here"
   *  spot), a slate with chalk marks on the front. 1.6 × 1.1 m. */
  'shipping-bin'() {
    const k = pen(), W = 1.6, D = 1.1;
    k.box('planks', '#c8a880', W + 0.1, 0.14, D + 0.1, 0, 0.07, 0, 'pallet');
    k.box('planks', '#e0c4a0', W, 0.8, D, 0, 0.14 + 0.4, 0, 'shipping bin');
    k.box('planks', '#d4b490', W + 0.08, 0.08, D + 0.08, 0, 0.98, 0.02, 'bin lid', { r: [-0.06, 0, 0] });
    for (const sx of [-1, 1]) k.box('iron', '#8a8e94', 0.06, 0.82, D + 0.04, sx * (W / 2 - 0.12), 0.55, 0, 'bin strap');
    k.box('slate', '#5a6068', 0.5, 0.32, 0.03, 0, 0.6, -D / 2 - 0.02, 'bin slate');
    k.solid(0, 0, W + 0.12, D + 0.12, 1.04);
    return k;
  },
  /** A loading dock: a plank platform on a stone footing at truck-bed height (1.1 m) with steps at one end and a few
   *  sacks on it; a truck backs up to its long front (−z). 6 × 2.4 m. */
  'loading-dock'() {
    const k = pen(), W = 6, D = 2.4, H = 1.1;
    k.box('stone', STONE, W, H - 0.12, D, 0, (H - 0.12) / 2, 0, 'dock footing');
    k.box('planks', '#e0c8a8', W + 0.1, 0.12, D + 0.1, 0, H - 0.06, 0, 'dock deck');
    k.box('timber', W_DARK, W, 0.2, 0.2, 0, H - 0.3, -D / 2 - 0.1, 'dock bumper');
    for (let i = 0; i < 3; i++) k.box('stone', '#c8c0b4', 1.0, (i + 1) * H / 4, 0.4, W / 2 + 0.5, (i + 1) * H / 8, D / 2 - 0.2 - i * 0.4, 'dock step');
    for (let i = 0; i < 3; i++) k.blob('cloth', '#e4d4b0', 0.32, -1.6 + i * 0.75, H + 0.25, 0.5, 'sacks', { sc: [1, 0.75, 0.8] });
    k.solid(0, 0, W + 0.1, D + 0.3, H + 0.4);
    k.solid(W / 2 + 0.5, D / 2 - 0.6, 1.0, 1.2, H * 0.75);
    return k;
  },
  /** A town notice board: two posts, a little shingle roof, a cork board of papers. */
  'notice-board'() {
    const k = pen(), W = 1.8;
    for (const sx of [-1, 1]) k.box('timber', W_TINT, 0.14, 2.3, 0.14, sx * (W / 2 + 0.05), 1.15, 0, 'board post');
    k.box('planks', '#c8a880', W, 1.1, 0.08, 0, 1.45, 0, 'notice board');
    for (let i = 0; i < 5; i++) k.box('paint', i % 2 ? '#f4ecd8' : '#f8f4e8', 0.32, 0.42, 0.02, -0.65 + i * 0.32, 1.45 + (i % 2 ? 0.12 : -0.1), -0.05, 'notice');
    k.box('shingles', '#ffffff', W + 0.5, 0.06, 0.6, 0, 2.38, 0, 'board roof', { r: [-0.2, 0, 0], under: 'planks' });
    k.solid(0, 0, W + 0.3, 0.3, 2.3);
    return k;
  },
  // ------------------------------------------------------------------ era town pieces (2026-12-01, Larkfield: "somewhat modern but before cell phones")
  /** A red public telephone box: a glazed cabinet on a plinth, a sign crown (blank pictogram panels, no text), a domed
   *  lid, the telephone inside. 1.05 × 1.05 m, 2.9 m tall; its door (−z) opens to the street. */
  'phone-box'() {
    const k = pen(), W = 1.05, H = 2.3, RED = '#c8302a';
    k.box('stone', STONE, W + 0.16, 0.12, W + 0.16, 0, 0.06, 0, 'phone box plinth');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('paint', RED, 0.12, H, 0.12, sx * (W / 2 - 0.06), 0.12 + H / 2, sz * (W / 2 - 0.06), 'phone box post');
    for (const [x, z, alongX] of [[0, -W / 2 + 0.03, true], [0, W / 2 - 0.03, true], [-W / 2 + 0.03, 0, false], [W / 2 - 0.03, 0, false]]) {
      const w = alongX ? W - 0.24 : 0.04, d = alongX ? 0.04 : W - 0.24, bw = alongX ? W - 0.24 : 0.07, bd = alongX ? 0.07 : W - 0.24;
      k.box('glass', '#d8e8f0', w, 1.5, d, x, 0.67 + 0.75, z, 'phone box glass');
      for (let i = 1; i < 4; i++) k.box('paint', RED, bw, 0.05, bd, x, 0.67 + i * 0.375, z, 'phone box glazing bar');
      k.box('paint', RED, bw, 0.55, bd, x, 0.12 + 0.275, z, 'phone box panel');
    }
    k.box('paint', RED, W + 0.06, 0.28, W + 0.06, 0, 0.12 + H + 0.14, 0, 'phone box crown');
    for (const [x, z, w, d] of [[0, -W / 2 - 0.05, 0.7, 0.02], [0, W / 2 + 0.05, 0.7, 0.02], [-W / 2 - 0.05, 0, 0.02, 0.7], [W / 2 + 0.05, 0, 0.02, 0.7]]) k.box('paint', '#f4ecd8', w, 0.16, d, x, 0.12 + H + 0.14, z, 'phone box sign');
    k.box('paint', RED, W + 0.14, 0.08, W + 0.14, 0, 0.12 + H + 0.32, 0, 'phone box lid');
    k.blob('paint', RED, 0.5, 0, 0.12 + H + 0.38, 0, 'phone box dome', { sc: [1.1, 0.32, 1.1] });
    k.box('iron', '#30302e', 0.22, 0.3, 0.12, 0, 1.35, W / 2 - 0.14, 'telephone');
    k.solid(0, 0, W + 0.2, W + 0.2, 0.12 + H + 0.5);
    return k;
  },
  /** A country bus stop: a timber shelter with a shingle roof, a back wall and a bench inside, and a sign pole with a
   *  round plate (a bus pictogram) beside it. 3.2 × 1.5 m; the open side (−z) faces the road. */
  'bus-stop'() {
    const k = pen(), W = 3.2, D = 1.5, H = 2.3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_TINT, 0.14, H, 0.14, sx * (W / 2 - 0.07), H / 2, sz * (D / 2 - 0.07), 'shelter post');
    k.box('planks', '#d8bc98', W - 0.28, H - 0.3, 0.08, 0, (H - 0.3) / 2 + 0.15, D / 2 - 0.14, 'shelter back');
    for (const sx of [-1, 1]) k.box('planks', '#d0b490', 0.08, H - 0.9, D - 0.5, sx * (W / 2 - 0.16), (H - 0.9) / 2 + 0.6, 0.12, 'shelter side');
    k.box('shingles', '#ffffff', W + 0.4, 0.12, D + 0.6, 0, H + 0.12, 0.05, 'shelter roof', { r: [0.14, 0, 0], under: 'planks' });
    k.box('planks', '#e4cca8', W - 0.6, 0.07, 0.42, 0, 0.46, D / 2 - 0.4, 'bench');
    for (const sx of [-1, 1]) k.box('timber', W_DARK, 0.08, 0.42, 0.36, sx * (W / 2 - 0.5), 0.21, D / 2 - 0.4, 'bench leg');
    k.cyl('iron', '#c8c8c8', 0.04, 0.04, 2.6, W / 2 + 0.5, 1.3, -D / 2 + 0.2, 'bus stop pole', { n: 6 });
    k.cyl('paint', '#e8d84a', 0.3, 0.3, 0.04, W / 2 + 0.5, 2.45, -D / 2 + 0.17, 'bus stop plate', { n: 14, r: [Math.PI / 2, 0, 0] });
    k.box('paint', '#2a5a8a', 0.34, 0.16, 0.03, W / 2 + 0.5, 2.45, -D / 2 + 0.13, 'bus stop pictogram');
    k.solid(0, 0, W, D, H + 0.04); k.solid(W / 2 + 0.5, -D / 2 + 0.2, 0.62, 0.2, 2.6);
    return k;
  },
  /** A bandstand: an octagonal stone-and-plank stage 0.8 m up with steps at the front (−z), eight slim iron columns, a
   *  rail between them (open at the steps) and an octagonal shingle roof with a gilt finial. 8.4 m across. */
  bandstand() {
    const k = pen(), R = 4.2, Hs = 0.8, Hc = 3.0, n = 8, IRON = '#3c4a44';
    k.cyl('stone', STONE, R, R + 0.1, Hs - 0.1, 0, (Hs - 0.1) / 2, 0, 'bandstand base', { n });
    k.cyl('planks', '#e0c8a8', R - 0.05, R - 0.05, 0.1, 0, Hs - 0.05, 0, 'bandstand floor', { n });
    for (let i = 0; i < 3; i++) k.box('stone', '#c8c0b4', 2.2, (i + 1) * Hs / 4, 0.4, 0, (i + 1) * Hs / 8, -R + 0.05 - (2 - i) * 0.4 - 0.3, 'bandstand step');
    const col = i => { const a = (i + 0.5) / n * Math.PI * 2; return [Math.sin(a) * (R - 0.25), Math.cos(a) * (R - 0.25)]; };
    for (let i = 0; i < n; i++) {
      const [x, z] = col(i), [x2, z2] = col(i + 1);
      k.cyl('iron', IRON, 0.08, 0.1, Hc, x, Hs + Hc / 2, z, 'bandstand column', { n: 6 });
      if (!((z + z2) / 2 < -R * 0.8)) k.beam([x, Hs + 0.9, z], [x2, Hs + 0.9, z2], 0.06, 0.06, 'iron', IRON, 'bandstand rail');   // open at the steps
    }
    k.cone('shingles', '#ffffff', R + 0.5, 1.6, 0, Hs + Hc + 0.8, 0, 'bandstand roof', { n, under: 'planks' });
    k.cyl('iron', '#c8a030', 0.05, 0.02, 0.8, 0, Hs + Hc + 2.0, 0, 'bandstand finial', { n: 6 });
    k.solid(0, 0, 2 * R * 0.93, 2 * R * 0.93, Hs + 0.9); k.solid(0, 0, 2 * R * 0.66, 2 * R + 0.2, Hs + 0.9); k.solid(0, 0, 2 * R + 0.2, 2 * R * 0.66, Hs + 0.9);
    k.solid(0, -R - 0.5, 2.3, 1.7, Hs * 0.75);
    return k;
  },
  /** The flower clock: a round bed with a stone kerb, twelve hour stones, two iron hands on a centre post. p.look 'bare'
   *  (bare earth, a few weeds: before the project) or 'planted' (rings of flowers). 7 m across. */
  'flower-clock'(r, p = {}) {
    const k = pen(), R = 3.5, planted = p.look === 'planted';
    k.cyl('stone', STONE, R, R + 0.05, 0.3, 0, 0.15, 0, 'clock kerb', { n: 24 });
    k.cyl('soil', planted ? '#e8d8c8' : '#d8c4a8', R - 0.2, R - 0.2, 0.06, 0, 0.32, 0, 'flower bed soil', { n: 24 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box('stone', '#e8e0d4', 0.26, 0.12, 0.26, Math.sin(a) * (R - 0.45), 0.41, -Math.cos(a) * (R - 0.45), 'hour stone'); }
    if (planted) for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 10 + ring * 6; i++) {
      const a = (i + ring * 0.5) / (10 + ring * 6) * Math.PI * 2, rr = 0.8 + ring * 0.8;
      k.blob('flowers', ['#ffffff', '#f0d0e0', '#f8e8a0'][ring], 0.2, Math.sin(a) * rr, 0.44, Math.cos(a) * rr, 'flower bed soil', { sc: [1, 0.6, 1] });
    } else for (let i = 0; i < 7; i++) { const a = r() * Math.PI * 2, rr = 0.6 + r() * 2.2; k.blob('ivy', '#a8b878', 0.14, Math.sin(a) * rr, 0.38, Math.cos(a) * rr, 'flower bed soil', { sc: [1, 0.5, 1] }); }
    k.cyl('iron', '#3c3c3a', 0.08, 0.1, 0.9, 0, 0.75, 0, 'clock post', { n: 8 });
    k.box('iron', '#2e2e2c', 0.12, 0.06, 1.6, -0.36, 1.12, -0.7, 'clock hand', { r: [0, 0.5, 0] });
    k.box('iron', '#2e2e2c', 0.12, 0.06, 2.4, 0.82, 1.18, 0.74, 'clock hand', { r: [0, 2.3, 0] });
    k.solid(0, 0, 2 * R * 0.98, 2 * R * 0.98, 0.47); k.solid(0, 0, 2 * R * 0.98, 2 * R * 0.98, 0.47, Math.PI / 4); k.solid(0, 0, 2 * R * 0.72, 2 * R * 0.72, 1.21);
    return k;
  },
  /** A pavement chalkboard: an A-frame of two framed slate boards with chalk lines (no words — pictures only). */
  chalkboard() {
    const k = pen(), W = 0.7, H = 1.1, a = 0.22;
    for (const sz of [-1, 1]) {
      const zc = sz * (H / 2 * Math.sin(a) + 0.03);
      k.box('timber', W_TINT, W, H, 0.05, 0, H / 2 * Math.cos(a), zc, 'chalkboard frame', { r: [sz * a, 0, 0] });
      k.box('slate', '#3a4046', W - 0.12, H - 0.16, 0.03, 0, H / 2 * Math.cos(a), zc + sz * 0.035, 'chalkboard', { r: [sz * a, 0, 0] });
      for (let i = 0; i < 4; i++) { const y = 0.35 + i * 0.16; k.box('paint', '#f0f0e8', 0.3 + (i % 2) * 0.15, 0.025, 0.01, -0.05, y, sz * (y * Math.tan(a) + 0.075), 'chalk', { r: [sz * a, 0, 0] }); }
    }
    k.solid(0, 0, W + 0.04, 2 * H * Math.sin(a) + 0.2, H * Math.cos(a) + 0.02);
    return k;
  },
  /** An era street lamp: a cast-iron post on a round base, a cross arm, a glass lantern (its glass is the lamp) under a cap. 4.5 m. */
  'lamp-post'() {
    const k = pen(), H = 3.8, IRON = '#2e3a36';
    k.cyl('iron', IRON, 0.16, 0.2, 0.5, 0, 0.25, 0, 'lamp base', { n: 8 });
    k.cyl('iron', IRON, 0.07, 0.09, H, 0, 0.5 + H / 2, 0, 'lamp post', { n: 8 });
    k.box('iron', IRON, 0.5, 0.05, 0.05, 0, 0.5 + H - 0.3, 0, 'lamp arm');
    k.cyl('glass', '#ffe6b0', 0.16, 0.12, 0.42, 0, 0.5 + H + 0.18, 0, 'lamp glass', { n: 6 });
    k.cone('iron', IRON, 0.24, 0.22, 0, 0.5 + H + 0.5, 0, 'lamp cap', { n: 6 });
    k.solid(0, 0, 0.42, 0.42, 0.5 + H + 0.61);
    return k;
  },
  // ------------------------------------------------------------------ "before" barriers and looks (town projects)
  /** Fallen trees across a road (the Mill Road before its project): three big trunks (0.6-0.75 m thick — trees are big,
   *  lessons rule 74) lying across, a torn-up root plate, snapped branches and dead leaf clumps. 16 × 8 m; blocks the way. */
  'fallen-trees'(r) {
    const k = pen(), BARK = '#b89a78';
    const trunks = [[-1.6, 0.75, 14, 0.06], [1.7, 0.62, 13, -0.1], [0.1, 0.68, 12, 0.02]];
    trunks.forEach(([z, rad, len, yaw], i) => {
      const y = i === 2 ? rad + 0.55 : rad;
      log(k, 0, y, z, len, rad, Math.PI / 2 + yaw, BARK);
      if (i === 0) {                                     // the root plate stood up at the east end
        const ex = len / 2 + 0.3;
        k.cyl('mud', '#ffffff', rad * 2.4, rad * 2.4, 0.5, ex, rad * 2.4, z, 'root plate', { n: 9, r: [0, 0, Math.PI / 2] });
        for (let j = 0; j < 5; j++) k.rod([ex + 0.2, rad * 2.4, z], [ex + 0.8, rad * 2.4 + (r() - 0.5) * 2.4, z + (r() - 0.5) * 2.4], 0.08, 'timber', '#c8a888', 'root');
      }
      for (let j = 0; j < 3; j++) {
        const t = (j / 2 - 0.5) * len * 0.7, side = (i + j) % 2 ? 1 : -1, bz = z + side * 0.4;
        k.rod([t, y + rad * 0.6, z], [t + (r() - 0.5), y + 1.2 + r() * 0.6, bz + side * 0.8], 0.1, 'timber', BARK, 'branch');
        k.blob('ivy', '#9a8a58', 0.7, t, y + 1.5, bz + side * 0.9, 'dead leaves', { sc: [1.3, 0.55, 1.0] });
      }
    });
    k.solid(0, 0, 14.6, 7.2, 2.6); k.solid(7.6, -1.6, 1.4, 3.8, 3.6);
    return k;
  },
  /** A washed-out road (the upper road before its project): the tarmac broken off in slabs into a gully of mud and
   *  stones, a striped wooden barrier in front (−z). 12 × 8 m; blocks the way. */
  'road-washout'(r) {
    const k = pen();
    k.box('mud', '#ffffff', 12, 0.08, 4.5, 0, 0.03, 0.5, 'washout');
    for (let i = 0; i < 9; i++) k.blob('stone', ['#c8c0b4', '#b0a89c', '#d0c8bc'][i % 3], 0.35 + r() * 0.3, -5 + i * 1.25, 0.15, 0.4 + (r() - 0.5) * 2.4, 'washout stones', { sc: [1.2, 0.6, 1] });
    for (let i = 0; i < 5; i++) k.box('slate', '#4a4c50', 1.8, 0.14, 1.3, -4.8 + i * 2.4, 0.22, -1.6, 'broken slab', { r: [0.22, (r() - 0.5) * 0.4, (r() - 0.5) * 0.2] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', W_TINT, 0.08, 1.0, 0.08, sx * 2.2, 0.48, -3.9 + sz * 0.18, 'barrier leg', { r: [sz * 0.2, 0, 0] });
    for (let i = 0; i < 6; i++) k.box('paint', i % 2 ? '#f0ece0' : '#c83a2a', 0.75, 0.22, 0.06, -1.875 + i * 0.75, 0.9, -3.9, 'barrier board');
    k.solid(0, -0.05, 12, 5.7, 0.5); k.solid(0, -3.9, 4.8, 0.6, 1.02);
    return k;
  },
  /** The beached ferry (before the lake ferry project): a flat plank barge with a little wheelhouse, run up the shore and
   *  listing, its ramp (−z) down on the sand, a coil of rope. 12 × 5 m. */
  'ferry-beached'() {
    const k = pen(), L = 12, W = 5, list = 0.06;
    k.box('planks', '#c8a880', W, 0.9, L, 0, 0.45, 0, 'ferry hull', { r: [0, 0, list] });
    k.box('planks', '#e0c8a8', W + 0.1, 0.1, L - 0.4, 0, 0.95, 0, 'ferry deck', { r: [0, 0, list] });
    for (const sx of [-1, 1]) k.box('timber', W_DARK, 0.14, 0.5, L - 1, sx * (W / 2 - 0.07), 1.25 + sx * W / 2 * list, 0, 'ferry rail');
    k.box('planks', '#e8e0d0', 2.2, 2.0, 2.2, 0.8, 2.0, 3.0, 'wheelhouse');
    k.box('glass', '#c8d8e0', 1.8, 0.6, 0.06, 0.8, 2.5, 1.86, 'wheelhouse window');
    k.box('slate', '#6a7078', 2.5, 0.1, 2.5, 0.8, 3.05, 3.0, 'wheelhouse roof');
    k.box('planks', '#c0a07c', W - 0.6, 0.12, 2.6, 0, 0.45, -L / 2 - 1.2, 'ferry ramp', { r: [-0.32, 0, 0] });
    k.cyl('cloth', '#d8c8a0', 0.4, 0.4, 0.2, -1.4, 1.1, -2.5, 'rope coil', { n: 10 });
    k.solid(0, 0, W + 0.4, L, 3.1); k.solid(0, -L / 2 - 1.2, W - 0.6, 2.6, 0.9);
    return k;
  },
  /** Boards over a building's front (shut or boarded up before its project): planks nailed across its door and windows,
   *  a few askew. p.w = the front's width in metres (default 9). Place it on the front wall, 6 cm proud (rule 83). */
  boarded(r, p = {}) {
    const k = pen(), W = p.w || 9, n = Math.max(2, Math.round(W / 3));
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + W / n * (i + 0.5), door = i === Math.floor(n / 2), y0 = door ? 0.3 : 1.1, rows = door ? 5 : 3;
      for (let j = 0; j < rows; j++) k.box('planks', ['#d4b48c', '#c8a880', '#dcc0a0'][j % 3], 1.4, 0.2, 0.05, x, y0 + j * 0.42, -0.06, 'boards', { r: [0, 0, (r() - 0.5) * 0.3] });
      k.box('planks', '#c0a07c', 1.6, 0.2, 0.05, x, y0 + (rows - 1) * 0.21, -0.12, 'boards', { r: [0, 0, i % 2 ? 0.55 : -0.55] });
    }
    k.solid(0, -0.09, W, 0.18, 2.1);
    return k;
  },
  /** The radio mast on Beacon Hill: a lattice tower of three legs with cross bracing on a concrete pad, three guy anchors.
   *  p.look 'old' (before its project: rusty, a snapped top section hanging) or 'new' (18 m, an aerial and a red lamp). */
  'radio-mast'(r, p = {}) {
    const k = pen(), old = p.look !== 'new', H = old ? 15 : 18, base = 1.4, top = 0.35, STEEL = old ? '#b88a6a' : '#d8d8d4';
    k.box('stone', '#d0ccc4', base * 2 + 0.8, 0.3, base * 2 + 0.8, 0, 0.15, 0, 'mast pad');
    const legs = [0, 1, 2].map(i => i / 3 * Math.PI * 2);
    const at = (a, y) => { const rr = base + (top - base) * y / H; return [Math.sin(a) * rr, y + 0.3, Math.cos(a) * rr]; };
    for (const a of legs) k.rod(at(a, 0), at(a, H), 0.06, 'iron', STEEL, 'mast leg');
    for (let s = 0; s < 6; s++) {
      const y0 = s * H / 6, y1 = (s + 1) * H / 6;
      legs.forEach((a, i) => { const b = legs[(i + 1) % 3]; k.rod(at(a, y0), at(b, y1), 0.025, 'iron', STEEL, 'mast brace'); k.rod(at(a, y1), at(b, y1), 0.025, 'iron', STEEL, 'mast brace'); });
    }
    if (old) { const t = at(0, H); k.rod(t, [t[0] + 0.6, t[1] - 2.4, t[2] + 0.3], 0.04, 'iron', STEEL, 'mast broken top'); }
    else { k.cyl('iron', '#e8e8e4', 0.04, 0.04, 3, 0, H + 1.8, 0, 'mast aerial', { n: 6 }); k.blob('glass', '#ff5040', 0.14, 0, H + 3.4, 0, 'mast lamp'); }
    for (const a of legs) { const x = Math.sin(a + 0.6) * 7, z = Math.cos(a + 0.6) * 7; k.box('stone', '#c8c4bc', 0.6, 0.4, 0.6, x, 0.2, z, 'guy anchor'); k.solid(x, z, 0.6, 0.6, 0.4); }
    k.solid(0, 0, base * 2 + 0.8, base * 2 + 0.8, H + 0.3);
    return k;
  },
  /** The old glasshouse ruin on the farm (project 7 restores it): a low stone sill wall round a 12 × 6 m floor (a doorway
   *  in the front, −z), the iron frame half standing (ribs, a ridge bar, a few panes left), weeds inside. */
  'glasshouse-ruin'(r) {
    const k = pen(), W = 12, D = 6, h = 0.7, RIB = '#5a6a64';
    for (const sx of [-1, 1]) { k.box('stone', '#c8a898', W / 2 - 0.6, h, 0.3, sx * (W / 4 + 0.3), h / 2, -D / 2, 'glasshouse sill'); k.solid(sx * (W / 4 + 0.3), -D / 2, W / 2 - 0.6, 0.3, h); }
    k.box('stone', '#c8a898', W, h, 0.3, 0, h / 2, D / 2, 'glasshouse sill'); k.solid(0, D / 2, W, 0.3, h);
    for (const sx of [-1, 1]) { k.box('stone', '#c8a898', 0.3, h, D, sx * W / 2, h / 2, 0, 'glasshouse sill'); k.solid(sx * W / 2, 0, 0.3, D, h); }
    for (let i = 0; i <= 6; i++) {
      if (i === 4 || i === 5) continue;                  // fallen ribs
      const x = -W / 2 + W * i / 6;
      for (const sz of [-1, 1]) k.rod([x, h, sz * D / 2], [x, 2.2, sz * D / 2], 0.04, 'iron', RIB, 'glasshouse rib');
      k.rod([x, 2.2, -D / 2], [x, 3.4, 0], 0.04, 'iron', RIB, 'glasshouse rafter'); k.rod([x, 3.4, 0], [x, 2.2, D / 2], 0.04, 'iron', RIB, 'glasshouse rafter');
    }
    k.rod([-W / 2, 3.4, 0], [0, 3.4, 0], 0.05, 'iron', RIB, 'glasshouse ridge');
    for (let i = 0; i < 4; i++) k.box('glass', '#d0e0dc', 1.9, 1.2, 0.03, -W / 2 + 1 + i * 2, 1.5, D / 2 - 0.05, 'glasshouse pane');
    for (let i = 0; i < 8; i++) k.blob('ivy', '#90a860', 0.4 + r() * 0.3, -W / 2 + 1 + r() * (W - 2), 0.2, -D / 2 + 0.8 + r() * (D - 1.6), 'weeds', { sc: [1.2, 0.7, 1.2] });
    for (const sz of [-1, 1]) for (let i = 0; i <= 6; i++) if (i !== 4 && i !== 5) k.solid(-W / 2 + W * i / 6, sz * D / 2, 0.3, 0.3, 2.24);
    return k;
  },
};

// ------------------------------------------------------------------ interior furniture (2026-12-02, for Larkfield's cutaway
// interiors; usable by any game). Era: "somewhat modern but before cell phones" — a CRT television, a wooden valve radio, a
// fridge, a shop till. Each piece takes its footprint from the placement: p.size = [w along its front, d deep] and p.h
// (metres; a game's interior data gives them), with a sensible default; local −z is its front (the side you use it from).
// One collider = the footprint at the piece's drawn height (tests/trades.test.mjs: colliders = drawn).
const FW = '#d8bc98', FD = '#b08a68', CLOTH = ['#c8d8e8', '#e8d0c0', '#d0c8e0'];
const fsize = (p, w, d, h) => [p?.size?.[0] ?? w, p?.size?.[1] ?? d, p?.h ?? h];
/** Goods on a shelf board from x0 to x1 at height y: tins, boxes and bottles in shop colours. */
function shelfGoods(k, x0, x1, y, z, depth, r) {
  const cols = ['#c84a3a', '#e8c860', '#4a7ab0', '#e8e0d0', '#6a9a4a', '#b87a3a'];
  let x = x0 + 0.06;
  while (x < x1 - 0.12) {
    const kind = Math.floor(r() * 3), c = cols[Math.floor(r() * cols.length)];
    if (kind === 0) { const rad = 0.06 + r() * 0.03, h = 0.12 + r() * 0.08; k.cyl('paint', c, rad, rad, h, x + rad, y + h / 2, z, 'goods', { n: 8 }); x += rad * 2 + 0.03; }
    else if (kind === 1) { const w = 0.14 + r() * 0.12, h = 0.16 + r() * 0.14; k.box('paint', c, w, h, Math.min(depth, 0.22), x + w / 2, y + h / 2, z, 'goods'); x += w + 0.03; }
    else { const h = 0.2 + r() * 0.08; k.cyl('glass', '#d8e8e0', 0.05, 0.05, h, x + 0.05, y + h / 2, z, 'goods', { n: 6 }); x += 0.13; }
  }
}
const FURNITURE = {
  /** A double bed: a timber frame on legs, a headboard at the back (+z), a white mattress, a patchwork quilt over the
   *  lower two thirds and two pillows. Default 1.6 × 2.1 m. */
  bed(r, p) {
    const k = pen(), [w, d] = fsize(p, 1.6, 2.1, 0.6), q = CLOTH[Math.floor(r() * CLOTH.length)];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', FD, 0.1, 0.3, 0.1, sx * (w / 2 - 0.05), 0.15, sz * (d / 2 - 0.05), 'bed leg');
    k.box('timber', FW, w, 0.14, d, 0, 0.32, 0, 'bed frame');
    k.box('timber', FD, w, 0.9, 0.08, 0, 0.45, d / 2 - 0.04, 'bed head');
    k.box('cloth', '#f4f0e8', w - 0.1, 0.16, d - 0.16, 0, 0.47, -0.04, 'mattress');
    k.box('cloth', q, w - 0.04, 0.06, (d - 0.2) * 0.66, 0, 0.57, -d / 2 + 0.06 + (d - 0.2) * 0.33, 'quilt');
    for (let i = 0; i < 4; i++) k.box('cloth', ['#b86a5a', '#6a8ab8', '#d8b060', '#7aa86a'][i], (w - 0.1) / 4, 0.065, 0.3, -w / 2 + 0.05 + (w - 0.1) / 8 * (2 * i + 1), 0.575, -d / 2 + 0.25, 'quilt patch');
    for (const sx of [-1, 1]) k.box('cloth', '#ffffff', w * 0.38, 0.12, 0.34, sx * w * 0.23, 0.6, d / 2 - 0.3, 'pillow');
    k.solid(0, 0, w, d, 0.9);
    return k;
  },
  /** A chest of drawers: three drawers with knobs, a lace runner, a lamp and a framed photo on top. 1.0 × 0.5 m. */
  dresser(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 1.0, 0.5, 1.0), top = h - 0.3;
    k.box('timber', FW, w, top, d, 0, top / 2, 0, 'dresser');
    for (let i = 0; i < 3; i++) { const y = 0.12 + (i + 0.5) * (top - 0.14) / 3; k.box('planks', '#e4c8a4', w - 0.08, (top - 0.14) / 3 - 0.04, 0.02, 0, y, -d / 2 - 0.01, 'drawer'); for (const sx of [-1, 1]) k.cyl('iron', '#d8c080', 0.025, 0.025, 0.03, sx * w * 0.25, y, -d / 2 - 0.03, 'knob', { n: 6, r: [Math.PI / 2, 0, 0] }); }
    k.box('cloth', '#f4f0e8', w * 0.8, 0.01, d * 0.7, 0, top + 0.005, 0, 'runner');
    k.cyl('clay', '#c8886a', 0.07, 0.09, 0.16, -w * 0.3, top + 0.08, 0, 'lamp base', { n: 8 });
    k.cone('cloth', '#f0e0b0', 0.14, 0.14, -w * 0.3, top + 0.16, 0, 'lamp shade', { n: 8 });
    k.box('timber', FD, 0.16, 0.2, 0.03, w * 0.25, top + 0.1, d * 0.1, 'photo frame', { r: [0.2, 0, 0] });
    k.solid(0, 0, w, d, top + 0.23);
    return k;
  },
  /** A kitchen stove: an enamelled range with four hob rings, an oven door and a handle. 0.9 × 0.8 m. */
  'kitchen-stove'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 0.9, 0.8, 0.95);
    k.box('paint', '#e8e4d8', w, h - 0.03, d, 0, (h - 0.03) / 2, 0, 'stove');
    k.box('iron', '#3a3a3a', w - 0.04, 0.03, d - 0.04, 0, h - 0.015, 0, 'hob');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl('iron', '#5a5a5a', 0.11, 0.11, 0.02, sx * w * 0.24, h + 0.01, sz * d * 0.22, 'hob ring', { n: 10 });
    k.box('glass', '#3a3a40', w * 0.7, h * 0.42, 0.02, 0, h * 0.32, -d / 2 - 0.01, 'oven door');
    k.box('iron', '#d0d0d0', w * 0.6, 0.03, 0.03, 0, h * 0.58, -d / 2 - 0.03, 'oven handle');
    k.solid(0, 0, w, d, h + 0.02);
    return k;
  },
  /** A rounded cream fridge with chrome handles. 0.8 × 0.7 m, 1.8 m. */
  fridge(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 0.8, 0.7, 1.8);
    k.box('paint', '#f0ece0', w, h - 0.06, d, 0, (h - 0.06) / 2, 0, 'fridge');
    k.box('paint', '#f4f0e6', w - 0.06, 0.06, d - 0.06, 0, h - 0.03, 0, 'fridge top');
    k.box('paint', '#d8d4c8', w - 0.04, 0.015, 0.02, 0, h * 0.66, -d / 2 - 0.005, 'fridge seam');
    k.box('iron', '#e0e0e8', 0.04, 0.3, 0.05, w / 2 - 0.1, h * 0.8, -d / 2 - 0.03, 'fridge handle');
    k.box('iron', '#e0e0e8', 0.04, 0.4, 0.05, w / 2 - 0.1, h * 0.42, -d / 2 - 0.03, 'fridge handle');
    k.solid(0, -0.03, w, d + 0.06, h);
    return k;
  },
  /** A kitchen worktop: cupboards with doors, a pale stone top, a sink with a tap, a bread bin and jars. 1.5 × 0.7 m. */
  worktop(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 1.5, 0.7, 0.92);
    k.box('timber', '#c8dcc8', w, h - 0.04, d, 0, (h - 0.04) / 2, 0, 'cupboard');
    const n = Math.max(2, Math.round(w / 0.5));
    for (let i = 0; i < n; i++) k.box('planks', '#d8e8d4', w / n - 0.06, h - 0.2, 0.02, -w / 2 + w / n * (i + 0.5), (h - 0.04) / 2, -d / 2 - 0.01, 'cupboard door');
    k.box('stone', '#e8e4dc', w, 0.04, d, 0, h - 0.02, 0, 'worktop');
    k.box('iron', '#c8ccd0', 0.5, 0.03, 0.36, -w * 0.18, h + 0.005, 0, 'sink');
    k.cyl('iron', '#d0d4d8', 0.015, 0.015, 0.22, -w * 0.18, h + 0.11, d / 2 - 0.1, 'tap', { n: 6 });
    k.box('paint', '#c84a3a', 0.3, 0.18, 0.22, w * 0.3, h + 0.09, d * 0.1, 'bread bin');
    for (let i = 0; i < 3; i++) k.cyl('glass', '#e8dcc0', 0.05, 0.05, 0.14, w * 0.08 + i * 0.12, h + 0.07, d / 2 - 0.12, 'jar', { n: 6 });
    k.solid(0, 0, w, d, h + 0.22);
    return k;
  },
  /** A kitchen table with a checked cloth, a jug of flowers and a chair at each end; the footprint holds the chairs
   *  (the table is 1 m shorter than the footprint). Default 2.4 × 0.9 m. */
  'dining-table'(r, p) {
    const k = pen(), [w, d] = fsize(p, 2.4, 0.9, 0.76), tw = Math.max(0.8, w - 1.0), h = 0.76;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', FD, 0.07, h - 0.04, 0.07, sx * (tw / 2 - 0.08), (h - 0.04) / 2, sz * (d / 2 - 0.08), 'table leg');
    k.box('planks', FW, tw, 0.04, d, 0, h - 0.02, 0, 'table top');
    k.box('cloth', '#e8d8c8', tw * 0.7, 0.01, d * 0.9, 0, h + 0.005, 0, 'tablecloth');
    for (let i = 0; i < 4; i++) k.box('cloth', '#c85a4a', tw * 0.7 / 8, 0.012, d * 0.9, -tw * 0.35 + tw * 0.7 / 8 * (2 * i + 0.5), h + 0.006, 0, 'tablecloth check');
    k.cyl('clay', '#e0e8f0', 0.06, 0.07, 0.18, 0, h + 0.1, 0, 'jug', { n: 8 });
    k.blob('flowers', '#f0d060', 0.1, 0, h + 0.24, 0, 'flowers');
    for (const sx of [-1, 1]) {
      const cx = sx * (tw / 2 + 0.3);
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('timber', FD, 0.05, 0.45, 0.05, cx + a * 0.17, 0.225, b * 0.17, 'chair leg');
      k.box('planks', FW, 0.42, 0.04, 0.42, cx, 0.46, 0, 'chair seat');
      k.box('timber', FD, 0.05, 0.5, 0.42, cx + sx * 0.19, 0.73, 0, 'chair back');
    }
    k.solid(0, 0, tw + 1.0, d, h + 0.25);
    return k;
  },
  /** A deep armchair: cloth seat, back and rolled arms, a cushion and an antimacassar. 0.9 × 0.9 m, its seat faces −z. */
  armchair(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 0.9, 0.9, 1.0), C = ['#8a5a4a', '#5a7a5a', '#6a6a9a'][Math.floor(r() * 3)];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', FD, 0.06, 0.1, 0.06, sx * (w / 2 - 0.08), 0.05, sz * (d / 2 - 0.08), 'chair foot');
    k.box('cloth', C, w - 0.24, 0.32, d - 0.2, 0, 0.26, -0.06, 'armchair seat');
    k.box('cloth', '#e8dcc0', w - 0.3, 0.1, d - 0.34, 0, 0.47, -0.1, 'cushion');
    k.box('cloth', C, w, h - 0.1, 0.22, 0, (h - 0.1) / 2 + 0.1, d / 2 - 0.11, 'armchair back');
    k.box('cloth', '#f4f0e8', w * 0.45, 0.22, 0.02, 0, h - 0.2, d / 2 - 0.23, 'antimacassar');
    for (const sx of [-1, 1]) k.box('cloth', C, 0.12, 0.62, d, sx * (w / 2 - 0.06), 0.41, 0, 'armchair arm');
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** A television on a low cabinet: a boxy wood-cased set with a grey-glass screen on its front (−z), dials, and a pair
   *  of rabbit-ear aerials. 0.9 × 0.5 m. */
  'tv-set'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 0.9, 0.5, 1.0), cab = 0.45, tw = Math.min(w - 0.1, 0.7), th = h - cab - 0.1;
    k.box('timber', FD, w, cab, d, 0, cab / 2, 0, 'tv cabinet');
    k.box('planks', '#c8a080', w - 0.1, cab - 0.12, 0.02, 0, cab / 2, -d / 2 - 0.01, 'tv cabinet door');
    k.box('timber', '#8a5a3a', tw, th, d - 0.06, 0, cab + th / 2, 0.02, 'television');
    k.box('glass', '#6a7a84', tw * 0.68, th * 0.72, 0.02, -tw * 0.1, cab + th / 2, -d / 2 + 0.02, 'tv screen');
    for (let i = 0; i < 2; i++) k.cyl('iron', '#d8d0b8', 0.025, 0.025, 0.03, tw * 0.36, cab + th * (0.35 + i * 0.3), -d / 2 + 0.02, 'tv dial', { n: 6, r: [Math.PI / 2, 0, 0] });
    for (const sx of [-1, 1]) k.rod([sx * 0.04, cab + th, 0.05], [sx * 0.2, cab + th + 0.08, 0.1], 0.008, 'iron', '#d0d0d0', 'aerial');
    k.solid(0, 0, w, d, cab + th + 0.08);
    return k;
  },
  /** A wooden valve radio on a little side table: fabric speaker grille, a lit dial window, two knobs. 0.5 × 0.5 m. */
  'radio-set'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 0.5, 0.5, 0.9), tab = h - 0.3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('timber', FD, 0.04, tab - 0.03, 0.04, sx * (w / 2 - 0.05), (tab - 0.03) / 2, sz * (d / 2 - 0.05), 'side table leg');
    k.box('planks', FW, w, 0.03, d, 0, tab - 0.015, 0, 'side table');
    const rw = Math.min(w - 0.06, 0.42), rd = Math.min(d - 0.1, 0.22);
    k.box('timber', '#9a6a40', rw, 0.28, rd, 0, tab + 0.14, 0, 'radio');
    k.box('cloth', '#d8c8a0', rw * 0.5, 0.18, 0.01, -rw * 0.18, tab + 0.15, -rd / 2 - 0.005, 'radio grille');
    k.box('glass', '#f0d890', rw * 0.3, 0.06, 0.01, rw * 0.25, tab + 0.2, -rd / 2 - 0.005, 'radio dial');
    for (let i = 0; i < 2; i++) k.cyl('iron', '#3a2a1a', 0.022, 0.022, 0.025, rw * (0.15 + i * 0.2), tab + 0.07, -rd / 2 - 0.01, 'radio knob', { n: 6, r: [Math.PI / 2, 0, 0] });
    k.solid(0, 0, w, d, tab + 0.28);
    return k;
  },
  /** A shop counter: panelled front (−z, the customers' side), a polished top, an iron till, a bell, a jar of sweets
   *  and a ledger. Default 3 × 0.8 m. */
  'shop-counter'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 3, 0.8, 1.0);
    k.box('timber', FW, w, h - 0.05, d, 0, (h - 0.05) / 2, 0, 'counter');
    const n = Math.max(2, Math.round(w / 0.8));
    for (let i = 0; i < n; i++) k.box('planks', '#e4c8a4', w / n - 0.1, h - 0.3, 0.02, -w / 2 + w / n * (i + 0.5), (h - 0.05) / 2, -d / 2 - 0.01, 'counter panel');
    k.box('planks', '#b08060', w, 0.05, d, 0, h - 0.025, 0, 'counter top');
    k.box('iron', '#a0a4a8', 0.42, 0.24, 0.36, w * 0.28, h + 0.12, 0.05, 'till');
    k.box('iron', '#d0b060', 0.38, 0.05, 0.12, w * 0.28, h + 0.27, -0.06, 'till keys', { r: [0.4, 0, 0] });
    k.cyl('glass', '#f0e0e8', 0.1, 0.1, 0.22, -w * 0.2, h + 0.11, 0, 'sweet jar', { n: 8 });
    for (let i = 0; i < 6; i++) k.blob('paint', ['#e84a4a', '#f0c040', '#5ab05a'][i % 3], 0.03, -w * 0.2 + (i % 3 - 1) * 0.05, h + 0.06 + Math.floor(i / 3) * 0.06, (i % 2) * 0.04 - 0.02, 'sweets');
    k.box('paint', '#f4ecd8', 0.3, 0.03, 0.22, -w * 0.38, h + 0.015, 0.1, 'ledger');
    k.cyl('iron', '#d8c060', 0.05, 0.06, 0.06, w * 0.05, h + 0.03, -0.15, 'bell', { n: 8 });
    k.solid(0, 0, w, d, h + 0.3);
    return k;
  },
  /** Shop shelving: uprights, a back, three or four boards and goods on every board (tins, boxes, bottles). Default 2 × 0.5 m. */
  'shop-shelf'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 2, 0.5, 2), boards = h >= 1.7 ? 4 : 3;
    for (const sx of [-1, 1]) k.box('timber', FD, 0.06, h, d, sx * (w / 2 - 0.03), h / 2, 0, 'shelf side');
    k.box('planks', '#c8a880', w - 0.12, h - 0.1, 0.02, 0, h / 2, d / 2 - 0.01, 'shelf back');
    for (let i = 0; i < boards; i++) { const y = 0.08 + i * (h - 0.2) / (boards - 1); k.box('planks', FW, w - 0.12, 0.03, d - 0.04, 0, y, 0, 'shelf board'); if (y < h - 0.35) shelfGoods(k, -w / 2 + 0.08, w / 2 - 0.08, y + 0.015, -0.02, d - 0.08, r); }
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** A rack of radios for sale: a stepped stand with three rows of wooden and cream sets. 1.6 × 0.6 m. */
  'radio-rack'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 1.6, 0.6, 1.4);
    for (let i = 0; i < 3; i++) {
      const y = 0.3 + i * (h - 0.5) / 2, z = (d - 0.3) / 2 - (2 - i) * (d - 0.3) / 4;
      k.box('planks', FW, w - 0.1, 0.04, 0.26, 0, y, z, 'rack step');
      for (let j = 0; j < 3; j++) { const c = ['#9a6a40', '#e8e0c8', '#6a4a30'][(i + j) % 3]; k.box('timber', c, w / 3 - 0.14, 0.2, 0.18, -w / 3 + j * w / 3, y + 0.12, z, 'radio'); k.box('cloth', '#d8c8a0', 0.1, 0.12, 0.01, -w / 3 + j * w / 3 - 0.06, y + 0.12, z - 0.095, 'radio grille'); }
    }
    for (const sx of [-1, 1]) k.box('timber', FD, 0.05, h, d - 0.04, sx * (w / 2 - 0.025), h / 2, 0, 'rack side');
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** A seed rack: a stand of ledges with seed packets (a picture of the crop in each packet's colour), a price card at
   *  the top. Default 2.6 × 0.6 m. */
  'seed-rack'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 2.6, 0.6, 1.8), rows = Math.max(3, Math.round(h / 0.32)), cols = ['#d84a3a', '#e8b83a', '#5a9a3a', '#e07a2a', '#8a5aa8', '#3a7ab8', '#e8e0c8'];
    for (const sx of [-1, 1]) k.box('timber', FD, 0.06, h, d, sx * (w / 2 - 0.03), h / 2, 0, 'rack side');
    k.box('planks', '#c8a880', w - 0.12, h - 0.15, 0.03, 0, (h - 0.15) / 2 + 0.1, d / 2 - 0.08, 'rack back');
    for (let i = 0; i < rows; i++) {
      const y = 0.25 + i * (h - 0.55) / (rows - 1), z = -d / 2 + 0.12 + i * (d - 0.3) / rows;
      k.box('planks', FW, w - 0.12, 0.03, 0.14, 0, y - 0.02, z, 'rack ledge');
      const n = Math.max(3, Math.floor((w - 0.16) / 0.16));
      for (let j = 0; j < n; j++) { const x = -w / 2 + 0.1 + (j + 0.5) * (w - 0.2) / n; k.box('paint', '#f4ecd8', 0.12, 0.18, 0.015, x, y + 0.08, z + 0.02, 'seed packet', { r: [-0.25, 0, 0] }); k.box('paint', cols[Math.floor(r() * cols.length)], 0.09, 0.08, 0.016, x, y + 0.06, z + 0.015, 'seed picture', { r: [-0.25, 0, 0] }); }
    }
    k.box('paint', '#2a3a2a', w * 0.5, 0.18, 0.02, 0, h - 0.1, d / 2 - 0.12, 'price card');
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** A platform scale for feed sacks: an iron deck, a column with a round dial and a sack on the deck. 0.8 × 0.8 m. */
  'feed-scale'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 0.8, 0.8, 1.2);
    k.box('iron', '#6a7078', w, 0.12, d, 0, 0.06, 0, 'scale deck');
    k.box('iron', '#5a6068', 0.1, h - 0.3, 0.1, 0, 0.12 + (h - 0.3) / 2, d / 2 - 0.08, 'scale column');
    k.cyl('paint', '#f4ecd8', 0.15, 0.15, 0.04, 0, h - 0.15, d / 2 - 0.08, 'scale dial', { n: 14, r: [Math.PI / 2, 0, 0] });
    k.blob('cloth', '#e4d4b0', 0.24, 0, 0.32, -0.05, 'sack', { sc: [1.1, 0.85, 0.9] });
    k.solid(0, 0, w, d, h);
    return k;
  },
  /** Stacked hay bales: a row of straw bales with twine, one on top. Default 2 × 1 m. */
  'hay-bales'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 2, 1, 1.1), bh = Math.min(0.45, h / 2.2), n = Math.max(1, Math.round(w / 0.9));
    for (let i = 0; i < n; i++) { const x = -w / 2 + w / n * (i + 0.5); k.box('thatch', '#f0dca0', w / n - 0.04, bh, d - 0.04, x, bh / 2, 0, 'hay bale'); for (const o of [-0.2, 0.2]) k.box('cloth', '#c8a060', 0.02, bh + 0.01, d - 0.03, x + o * (w / n), bh / 2, 0, 'bale twine'); }
    k.box('thatch', '#f4e0a8', w / n - 0.04, bh, d - 0.04, -w / 2 + w / n / 2 + (n > 1 ? 0.2 : 0), bh * 1.5, 0, 'hay bale');
    k.solid(0, 0, w, d, bh * 2);
    return k;
  },
  /** Feed sacks on a pallet: hessian sacks side by side and a second row on top. Default 2.2 × 1 m. */
  'feed-sacks'(r, p) {
    const k = pen(), [w, d, h] = fsize(p, 2.2, 1, 1);
    k.box('timber', FD, w, 0.12, d, 0, 0.06, 0, 'pallet');
    const nx = Math.max(1, Math.round(w / 0.7)), nz = Math.max(1, Math.round(d / 0.55)), sx = Math.min(1, w / nx / 0.62), sz = Math.min(1, d / nz / 0.62);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.blob('cloth', (i + j) % 2 ? '#e4d4b0' : '#d8c49c', 0.3, -w / 2 + w / nx * (i + 0.5), 0.3, -d / 2 + d / nz * (j + 0.5), 'sack', { sc: [sx, 0.6, sz] });
    for (let i = 0; i < Math.max(1, nx - 1); i++) k.blob('cloth', '#e8d8b8', 0.28, nx > 1 ? -w / 2 + w / nx * (i + 1) : 0, 0.6, 0, 'sack', { sc: [sx, 0.55, Math.min(1, d / 0.6)] });
    k.solid(0, 0, w, d, 0.7);
    return k;
  },
};
Object.assign(TRADE_PROPS, FURNITURE);
/** The interior furniture pieces (a game's interior data names them). */
export const FURNITURE_KINDS = Object.freeze(Object.keys(FURNITURE));

/** The colliders of a placed trade / farm piece in the world ({ kind, at, w, d, yaw, y0, y1 }), or null when the kind is not one of these. */
export function tradePropBoxes(p, y = 0) {
  const f = TRADE_PROPS[p.kind];
  if (!f) return null;
  const k = f(() => 0.5, p), yaw = p.facing || 0, c = Math.cos(yaw), s = Math.sin(yaw);
  return k.boxes.map(b => ({ kind: p.kind, at: [r3(p.at[0] + b.x * c + b.z * s), r3(p.at[1] - b.x * s + b.z * c)], w: b.w, d: b.d, yaw: r3(yaw + b.yaw), y0: r3(y), y1: r3(y + b.h) }));
}

/** Every workyard (styles.json industry): what a town planner can place, its plot size and what stands on it. */
export function industryList(S) {
  return Object.entries(S.industry || {}).filter(([k]) => !k.startsWith('_')).map(([id, w]) => ({
    id, label: w.label, group: w.group, trade: w.trade || null, size: w.size, building: w.building || null,
    props: (w.props || []).map(([kind]) => kind),
  }));
}

/**
 * One workyard on its plot: the building (a house spec for js/layout.js houseRecord, its door to the plot's front = the
 * road side, local −z) and its yard pieces, from styles.json industry. spec = { kind, at, facing, seed, culture } (facing
 * as a house's). Returns { houses: [spec], props: [{ kind, at, facing }], box (the plot, a layout box), info }.
 */
export function planWorkyard(spec, S) {
  const W = S.industry?.[spec.kind];
  if (!W) throw new Error(`housekit: no workyard "${spec.kind}" (styles.json industry)`);
  const at = spec.at || [0, 0], f = spec.facing || 0, c = Math.cos(f), s = Math.sin(f);
  const T = (x, z) => [r3(at[0] + x * c + z * s), r3(at[1] - x * s + z * c)];
  const houses = [];
  if (W.building) houses.push({ ...W.building, at: T(...W.buildingAt), facing: r3(f + (W.building.turn || 0)), seed: (spec.seed ?? 1) >>> 0, ...(spec.culture ? { culture: spec.culture } : {}) });
  for (const h of houses) delete h.turn;
  const props = (W.props || []).map(([kind, [x, z], yaw = 0]) => ({ kind, at: T(x, z), facing: r3(f + yaw) }));
  return { houses, props, box: { kind: 'workyard', at, w: W.size[0], d: W.size[1], yaw: r3(f) }, info: { id: spec.kind, label: W.label, trade: W.trade || null, at, facing: f, size: W.size } };
}
