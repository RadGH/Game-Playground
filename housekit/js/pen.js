// House Kit — the little drawing kit every placed piece is built with (moved out of js/trades.js, 2026-12-02, so the
// farm, town and project piece files share it without importing each other). Pure: no three.js, no imports.
//   pen() → { parts, boxes, box, cyl, cone, blob, quad, prism, beam, rod, solid }   parts + colliders from the same numbers
//   railRun / hurdleRun / barrel / log / shelfGoods   shared shapes;  fsize(p, w, d, h) a furniture piece's size from its data
export const r3 = v => Math.round(v * 1000) / 1000;
export const W_TINT = '#dcc4a8', W_DARK = '#c8a888', STONE = '#cfc6b8';

/** A little drawing kit for one piece: parts + colliders from the same numbers. */
export function pen() {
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
export function railRun(k, a, b, h, rails = 3, tint = W_TINT, gap = null) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), n = Math.max(1, Math.round(L / 1.5));
  for (let i = 0; i <= n; i++) { const t = i / n; k.box('timber', tint, 0.14, h + 0.1, 0.14, a[0] + dx * t, (h + 0.1) / 2, a[1] + dz * t, 'pen post'); }
  for (let j = 0; j < rails; j++) k.box('timber', '#ecd8bc', 0.06, 0.12, L, (a[0] + b[0]) / 2, h * (0.3 + 0.65 * j / Math.max(1, rails - 1)), (a[1] + b[1]) / 2, 'pen rail', { r: [0, r3(yaw), 0] });
  k.solid((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.2, L + 0.14, h + 0.1, yaw);
}
/** A woven hurdle panel from a to b (sheep folds): stakes and woven wattle bands. */
export function hurdleRun(k, a, b, h) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), n = Math.max(2, Math.round(L / 0.45));
  for (let i = 0; i <= n; i++) { const t = i / n; k.box('timber', '#d8c0a0', 0.06, h + 0.12, 0.06, a[0] + dx * t, (h + 0.12) / 2, a[1] + dz * t, 'hurdle stake'); }
  for (let j = 0; j < 5; j++) k.box('planks', j % 2 ? '#c8a880' : '#d8b890', 0.07, 0.16, L, (a[0] + b[0]) / 2, 0.18 + j * (h - 0.25) / 4, (a[1] + b[1]) / 2, 'hurdle', { r: [0, r3(yaw), 0] });
  k.solid((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.16, L + 0.08, h + 0.12, yaw);
}
export function barrel(k, x, y, z, side = false, tint = '#e0c4a0') {
  const ex = side ? { r: [0, 0, Math.PI / 2] } : {};
  k.cyl('planks', tint, 0.36, 0.36, 0.9, x, y, z, 'barrel', { n: 10, ...ex });
  for (const o of [-0.3, 0.3]) k.cyl('iron', '#b0b4b8', 0.375, 0.375, 0.06, side ? x + o : x, side ? y : y + o, z, 'barrel hoop', { n: 10, ...ex });
}
export function log(k, x, y, z, len, rad, yaw = 0, tint = '#e0c8a8') { k.cyl('timber', tint, rad, rad, len, x, y, z, 'log', { n: 7, r: [Math.PI / 2, r3(yaw), 0] }); }

export const FW = '#d8bc98', FD = '#b08a68', CLOTH = ['#c8d8e8', '#e8d0c0', '#d0c8e0'];
export const fsize = (p, w, d, h) => [p?.size?.[0] ?? w, p?.size?.[1] ?? d, p?.h ?? h];
/** Goods on a shelf board from x0 to x1 at height y: tins, boxes and bottles in shop colours. */
export function shelfGoods(k, x0, x1, y, z, depth, r) {
  const cols = ['#c84a3a', '#e8c860', '#4a7ab0', '#e8e0d0', '#6a9a4a', '#b87a3a'];
  let x = x0 + 0.06;
  while (x < x1 - 0.12) {
    const kind = Math.floor(r() * 3), c = cols[Math.floor(r() * cols.length)];
    if (kind === 0) { const rad = 0.06 + r() * 0.03, h = 0.12 + r() * 0.08; k.cyl('paint', c, rad, rad, h, x + rad, y + h / 2, z, 'goods', { n: 8 }); x += rad * 2 + 0.03; }
    else if (kind === 1) { const w = 0.14 + r() * 0.12, h = 0.16 + r() * 0.14; k.box('paint', c, w, h, Math.min(depth, 0.22), x + w / 2, y + h / 2, z, 'goods'); x += w + 0.03; }
    else { const h = 0.2 + r() * 0.08; k.cyl('glass', '#d8e8e0', 0.05, 0.05, h, x + 0.05, y + h / 2, z, 'goods', { n: 6 }); x += 0.13; }
  }
}
