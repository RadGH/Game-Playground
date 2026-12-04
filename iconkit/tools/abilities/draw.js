// Icon Kit — ability library drawing helpers (round 4, 2026-12-04).
//
// Every ability icon is ONE bold picture on a 100 x 100 box, centred, made of flat shapes:
//   - a thick dark outline around the whole silhouette (drawn first, under everything),
//   - each shape filled with three hard bands of its material (light top-left, base, shadow bottom-right),
//   - thin dark lines only where two shapes meet.
// No texture, no gradients that blur, nothing thinner than ~2 units (about 1 px on a 40 px button).
// See docs/icon-style.md for the why.
//
// A part is one of:
//   P(d, mat, { rule })       a filled path
//   S(d, mat, width)          a stroked line (rounded ends), its outline is width + OUT
//   C(cx, cy, r, mat)         a filled circle
//   at(parts, { x, y, s, r, fx, fy })   a group moved / scaled / turned (outline widths stay the same)

/** outline width around every silhouette (half of it shows outside the shape) */
export const OUT = 6.5;
/** the thin line between shapes inside the silhouette */
export const INNER = 1.8;
export const INK = '#170d0a';

/** Materials: [light, base, shadow]. A material with one colour is flat. */
export const MAT = {
  steel: ['#f4f8fc', '#b9c6d3', '#6d7c8c'],
  silver: ['#ffffff', '#d8e2ec', '#8a9aac'],
  iron: ['#a4abba', '#596070', '#262a34'],
  gold: ['#fff4b8', '#f2c23e', '#b07416'],
  wood: ['#dca46a', '#a0652e', '#663a16'],
  leather: ['#cc8f58', '#8c5629', '#553016'],
  bone: ['#fffdf0', '#e9ddb6', '#a8976c'],
  skin: ['#ffdcb8', '#eaa978', '#a86a44'],
  stone: ['#dcd4c8', '#9c9282', '#5c5446'],
  fire: ['#fff3a0', '#ff9c1e', '#d43c16'],
  core: ['#ffffff', '#fff6b0', '#ffd24a'],
  lava: ['#ffe68a', '#ff6c18', '#9e2410'],
  ice: ['#ffffff', '#9ee6ff', '#3c96dc'],
  frostblue: ['#d8f4ff', '#58b8f0', '#1e64b4'],
  arcane: ['#f6dcff', '#b66cff', '#6626c8'],
  holy: ['#ffffff', '#ffe474', '#dc9e1c'],
  shadow: ['#efe0ff', '#a872f0', '#5a2ca8'],
  void: ['#5e4290', '#28143e', '#10061c'],
  nature: ['#dcff9c', '#6ec83c', '#2c7820'],
  leaf: ['#b8f070', '#4ea830', '#22621a'],
  poison: ['#f0ffa0', '#a2e22e', '#4a9616'],
  bolt: ['#ffffff', '#fff064', '#e2a81c'],
  storm: ['#dcf2ff', '#62b6ff', '#2a62d0'],
  blood: ['#ffa0a0', '#d82a2a', '#781010'],
  cloud: ['#ffffff', '#ccd8e4', '#8494a8'],
  darkcloud: ['#a2a8c8', '#5c6284', '#2e3248'],
  smoke: ['#eeeef4', '#a4a4b4', '#5c5c6c'],
  sound: ['#dcfff6', '#46e0c0', '#178a80'],
  time: ['#fff2cc', '#e2b062', '#8a5e1e'],
  star: ['#ffffff', '#c0d6ff', '#5a78d8'],
  spirit: ['#ecfffa', '#82f2d4', '#2a9c8a'],
  wolf: ['#eef0f4', '#a6aebb', '#5a6272'],
  bear: ['#c08a56', '#7c4c24', '#4a2a10'],
  cat: ['#ffd27a', '#e08c2e', '#8e4e14'],
  red: ['#ff8a7a', '#e0402c', '#8c1a10'],
  glass: ['#ffffff', '#dcf0fa', '#8cb2c8'],
  dragon: ['#ffb07a', '#d8501e', '#7c1e0a'],
  // flat colours
  ink: ['#170d0a'], white: ['#ffffff'], dark: ['#2a1a14'], hole: ['#3a2418'], pink: ['#ff9ab4'], yellow: ['#ffe14a'],
  green: ['#7cff5a'], violet: ['#d8a8ff'], cyan: ['#b8f4ff'], orange: ['#ffb040'], redflat: ['#ff3a2a'],
};

let uid = 0;
export const P = (d, m, o = {}) => ({ t: 'p', d, m, ...o });
export const S = (d, m, w = 6, o = {}) => ({ t: 's', d, m, w, ...o });
export const C = (cx, cy, r, m) => P(circ(cx, cy, r), m);
export const E = (cx, cy, rx, ry, m, rot = 0) => at([P(ell(50, 50, rx, ry), m)], { x: cx, y: cy, r: rot });
export const at = (parts, { x = 50, y = 50, s = 1, r = 0, fx = false, fy = false, sx = null, sy = null } = {}) =>
  ({ t: 'g', parts: [].concat(parts), x, y, sx: (sx ?? s) * (fx ? -1 : 1), sy: (sy ?? s) * (fy ? -1 : 1), r });

// ---- path helpers ----
const f = n => +n.toFixed(2);
export const circ = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}A${r} ${r} 0 1 0 ${f(cx + r)} ${f(cy)}A${r} ${r} 0 1 0 ${f(cx - r)} ${f(cy)}Z`;
export const ell = (cx, cy, rx, ry) => `M${f(cx - rx)} ${f(cy)}A${rx} ${ry} 0 1 0 ${f(cx + rx)} ${f(cy)}A${rx} ${ry} 0 1 0 ${f(cx - rx)} ${f(cy)}Z`;
export const rrect = (x, y, w, h, r = 3) => `M${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h - r)}Q${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)}H${f(x + r)}Q${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}Z`;
/** a ring (annulus): fill it with rule evenodd */
export const ring = (cx, cy, r1, r2) => circ(cx, cy, r1) + circ(cx, cy, r2);
/** a star / spiky burst with n points */
export function star(cx, cy, n, ro, ri, rot = -90) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = (rot + (i * 180) / n) * Math.PI / 180, r = i % 2 ? ri : ro;
    d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * r) + ' ' + f(cy + Math.sin(a) * r);
  }
  return d + 'Z';
}
/** a cog with n teeth */
export function cog(cx, cy, n, ro, ri) {
  let d = '';
  const step = 360 / n;
  for (let i = 0; i < n; i++) {
    const a0 = i * step, pts = [[a0 - step * 0.22, ri], [a0 - step * 0.14, ro], [a0 + step * 0.14, ro], [a0 + step * 0.22, ri]];
    for (const [a, r] of pts) { const t = a * Math.PI / 180; d += (d ? 'L' : 'M') + f(cx + Math.cos(t) * r) + ' ' + f(cy + Math.sin(t) * r); }
  }
  return d + 'Z';
}
/** a tapered crescent from p1 to p2, bowed to one side by `bow`, `w` wide in the middle */
export function crescent(x1, y1, x2, y2, bow, w) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  const c1 = [mx + nx * (bow + w), my + ny * (bow + w)], c2 = [mx + nx * (bow - w), my + ny * (bow - w)];
  return `M${f(x1)} ${f(y1)}Q${f(c1[0])} ${f(c1[1])} ${f(x2)} ${f(y2)}Q${f(c2[0])} ${f(c2[1])} ${f(x1)} ${f(y1)}Z`;
}
/** an arc stroke (degrees, 0 = right, clockwise) */
export function arc(cx, cy, r, a0, a1) {
  const p = a => [f(cx + Math.cos(a * Math.PI / 180) * r), f(cy + Math.sin(a * Math.PI / 180) * r)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0, sweep = a1 > a0 ? 1 : 0;
  return `M${x0} ${y0}A${r} ${r} 0 ${large} ${sweep} ${x1} ${y1}`;
}
/** an arrowhead triangle at (x, y) pointing at angle deg */
export function head(x, y, deg, size = 9) {
  const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  const pt = (a, b) => `${f(x + a * c - b * s)} ${f(y + a * s + b * c)}`;
  return `M${pt(size, 0)}L${pt(-size * 0.7, size * 0.85)}L${pt(-size * 0.7, -size * 0.85)}Z`;
}

// ---- rendering ----
function renderParts(parts, scale, out) {
  for (const p of parts) {
    if (!p) continue;
    if (Array.isArray(p)) { renderParts(p, scale, out); continue; }
    if (p.t === 'g') {
      const tf = `translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.r)}) scale(${f(p.sx)} ${f(p.sy)}) translate(-50 -50)`;
      const sub = { outline: [], fill: [], used: out.used };
      renderParts(p.parts, scale * Math.abs(p.sx), sub);
      out.outline.push(`<g transform="${tf}">${sub.outline.join('')}</g>`);
      out.fill.push(`<g transform="${tf}">${sub.fill.join('')}</g>`);
      continue;
    }
    const k = 1 / scale;
    const mat = MAT[p.m] || MAT.steel;
    const rule = p.rule ? ` fill-rule="${p.rule}"` : '';
    const op = p.op != null ? ` opacity="${p.op}"` : '';
    if (p.t === 'p') {
      if (!p.noline) out.outline.push(`<path d="${p.d}"${rule} fill="${INK}" stroke="${INK}" stroke-width="${f(OUT * k)}" stroke-linejoin="round"${op}/>`);
      const fill = mat.length === 1 ? mat[0] : `url(#m-${p.m})`;
      out.used.add(p.m);
      out.fill.push(`<path d="${p.d}"${rule} fill="${fill}"${p.noline ? '' : ` stroke="${INK}" stroke-width="${f(INNER * k)}" stroke-linejoin="round"`}${op}/>`);
    } else if (p.t === 's') {
      const cap = p.cap || 'round';
      if (!p.noline) out.outline.push(`<path d="${p.d}" fill="none" stroke="${INK}" stroke-width="${f(p.w + OUT * k)}" stroke-linecap="${cap}" stroke-linejoin="round"${op}/>`);
      const col = mat.length === 1 ? mat[0] : mat[p.hi ? 0 : 1];
      out.fill.push(`<path d="${p.d}" fill="none" stroke="${col}" stroke-width="${f(p.w)}" stroke-linecap="${cap}" stroke-linejoin="round"${op}/>`);
    }
  }
}

/** The SVG for one icon: transparent background, 100-unit box, `px` wide. */
export function svgFor(parts, { px = 256, title = '' } = {}) {
  const out = { outline: [], fill: [], used: new Set() };
  renderParts(parts, 1, out);
  const defs = [...out.used].filter(m => (MAT[m] || []).length === 3).map(m => {
    const [hi, base, sh] = MAT[m];
    return `<linearGradient id="m-${m}" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset="0.34" stop-color="${hi}"/><stop offset="0.34" stop-color="${base}"/><stop offset="0.7" stop-color="${base}"/><stop offset="0.7" stop-color="${sh}"/><stop offset="1" stop-color="${sh}"/></linearGradient>`;
  }).join('');
  uid++;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${px}" height="${px}">${title ? `<title>${title}</title>` : ''}<defs>${defs}</defs><g>${out.outline.join('')}</g><g>${out.fill.join('')}</g></svg>\n`;
}
