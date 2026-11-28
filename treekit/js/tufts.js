// Tree Kit — fluffy leaf tufts (moved here from Oathwild's js/client/render/tufts.js 2026-11-26; Oathwild imports this
// file by path). The stylized-tree technique used across games and the three.js community (owner 2026-11-24:
// "Trees look bad compared to Thousandvale … look at reddit and github for some procedurally generated trees and foliage
// instead of reinventing the wheel"). Sources this follows:
//   • Michael Dougall, "Creating fluffy trees with Three.js" (douges.dev/blog/threejs-trees-1), after Pontus Karlsson's
//     Unity method: foliage is many small quads; the vertex shader pushes each quad's corners out IN VIEW SPACE, so every
//     tuft turns to face the camera and the crown reads as a solid, soft ball from every side and distance.
//   • leoawen/fluffytree-threejs (MIT) and the three.js forum "Fluffy Tree - Anime Style": split the canopy into
//     clusters / tufts and light each one as a ball.
// Our own parts: the clumps come from build.js's plan (the trunk, limbs and colliders do not change), normals point
// out of each clump (a clump lights like one ball), the tuft picture is painted here (a dense round cluster of BIG leaves,
// lessons rule 74 — never a sparse sprig stretched over a house-sized card), and each tuft's size is in the tree's own
// units and grows with the instance's scale, so a 40 m giant has big leaves, not a few huge flat cards.
//
//   buildTufts(plan, { lod }) → BufferGeometry | null    (position = the tuft's centre; aCorner, aSize, aRot, aWind)
//   tuftAtlas() → { texture, cell(kind, i) → {u0,v0,u1,v1} }   painted once per page
//   tuftMaterials(atlas, { cheap, wind }) → { color, depth }   (the depth one casts tuft-shaped shadows)
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- the picture
// 4 × 4 cells: row 0 broadleaf tufts (4 looks), row 1 needle tufts (pine / spruce / cedar), row 2 autumn leaves (reds,
// oranges, golds — painted, because a colour multiplier on green leaves only gives olive), row 3 blossom (pink / white)
const COLS = 4, ROWS = 4, CELL = 256;
/** Which atlas row a tuft kind paints from (species leaves.picture → kind: js/species.js rowOf().tuftKind). */
export const TUFT_KINDS = Object.freeze({ leaf: 0, needle: 1, autumn: 2, blossom: 3 });
let atlasCache = null;
export function tuftAtlas() {
  if (atlasCache) return atlasCache;
  const cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = ROWS * CELL;
  const g = cv.getContext('2d');
  for (let i = 0; i < COLS; i++) {
    paintLeafTuft(g, i * CELL, 0, CELL, 101 + i * 17);
    paintNeedleTuft(g, i * CELL, CELL, CELL, 301 + i * 23);
    paintLeafTuft(g, i * CELL, CELL * 2, CELL, 501 + i * 29, AUTUMN[i]);
    paintBlossomTuft(g, i * CELL, CELL * 3, CELL, 701 + i * 31);
  }
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  const pad = 3 / (COLS * CELL), padV = 3 / (ROWS * CELL);
  const cell = (kind, i) => { const col = ((i % COLS) + COLS) % COLS, row = TUFT_KINDS[kind] ?? 0; return { u0: col / COLS + pad, u1: (col + 1) / COLS - pad, v0: 1 - (row + 1) / ROWS + padV, v1: 1 - row / ROWS - padV }; };
  atlasCache = { texture, cell, canvas: cv };
  return atlasCache;
}

/** One broadleaf tuft: ~30 big overlapping leaves in a round mound, dark ones behind, light ones in front and on top. */
// autumn tufts: each of the four looks leans to one colour (red, orange, gold, mixed), so a crown is patchy like a real one
const AUTUMN = [
  [[188, 58, 36], [206, 84, 40], [168, 44, 38], [222, 120, 46]],
  [[222, 116, 40], [236, 146, 52], [204, 92, 38], [196, 64, 36]],
  [[226, 168, 58], [238, 190, 76], [214, 140, 48], [172, 150, 60]],
  [[196, 62, 38], [228, 132, 44], [232, 178, 66], [150, 130, 58]],
];
function paintLeafTuft(g, x0, y0, S, seed, palette = null) {
  const r = rngOf(seed), cx = x0 + S / 2, cy = y0 + S / 2, R = S * 0.36;
  const leaves = [];
  const n = 34;
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = Math.sqrt(r()) * R;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.92;
    const out = Math.atan2(y - cy, x - cx) + (r() - 0.5) * 0.9;
    leaves.push({ x, y, a: out, len: S * lerp(0.15, 0.21, r()), w: lerp(0.5, 0.62, r()), depth: d / R + (y - cy) / R * 0.4 + r() * 0.3 });
  }
  // back to front: the outer, lower leaves first (darker), the top-front ones last (lighter)
  leaves.sort((a, b) => b.depth - a.depth);
  leaves.forEach((L, i) => {
    const t = i / (leaves.length - 1);                       // 0 back … 1 front
    const lit = clamp(lerp(0.62, 1.08, t) - (L.y - cy) / R * 0.12, 0.5, 1.15);
    const hue = r();
    const base = palette ? palette[Math.floor(r() * palette.length)].map(v => v * lit * lerp(0.92, 1.06, hue))
      : [lerp(92, 118, hue) * lit, lerp(146, 166, hue) * lit, lerp(62, 74, hue) * lit];
    leaf(g, L.x, L.y, L.a, L.len, L.w, base);
  });
}
function leaf(g, x, y, a, len, w, rgb) {
  g.save(); g.translate(x, y); g.rotate(a);
  const hw = len * w * 0.5;
  g.beginPath();
  g.moveTo(-len * 0.45, 0);
  g.bezierCurveTo(-len * 0.2, -hw * 1.25, len * 0.3, -hw * 1.1, len * 0.55, 0);
  g.bezierCurveTo(len * 0.3, hw * 1.1, -len * 0.2, hw * 1.25, -len * 0.45, 0);
  g.closePath();
  const grad = g.createLinearGradient(0, -hw, 0, hw);
  grad.addColorStop(0, `rgb(${rgb.map(v => Math.round(clamp(v * 1.12, 0, 255))).join(',')})`);
  grad.addColorStop(1, `rgb(${rgb.map(v => Math.round(clamp(v * 0.82, 0, 255))).join(',')})`);
  g.fillStyle = grad; g.fill();
  g.lineWidth = Math.max(1, len * 0.025); g.strokeStyle = `rgba(${Math.round(rgb[0] * 0.45)},${Math.round(rgb[1] * 0.5)},${Math.round(rgb[2] * 0.4)},0.85)`; g.stroke();
  // the middle vein
  g.beginPath(); g.moveTo(-len * 0.38, 0); g.quadraticCurveTo(len * 0.05, -hw * 0.12, len * 0.46, 0);
  g.lineWidth = Math.max(1, len * 0.02); g.strokeStyle = `rgba(${Math.round(clamp(rgb[0] * 1.3, 0, 255))},${Math.round(clamp(rgb[1] * 1.25, 0, 255))},${Math.round(clamp(rgb[2] * 1.2, 0, 255))},0.55)`; g.stroke();
  g.restore();
}
/** One needle tuft: a layered conifer bough seen side-on — a few twigs fanning out sideways and a little down, each a
 *  fishbone of short needles, over a dark irregular body; light on the top edge, dark underneath. Wider than tall, so
 *  tufts stack into soft horizontal layers (the old picture was a round starburst: a crown read as sea urchins). */
function paintNeedleTuft(g, x0, y0, S, seed) {
  const r = rngOf(seed), cx = x0 + S / 2, cy = y0 + S * 0.5, R = S * 0.38;
  g.save(); g.lineCap = 'round';
  // the body: a few overlapping dark blobs, wider than tall, so nothing behind shows through the middle
  for (let k = 0; k < 9; k++) {
    const bx = cx + (r() - 0.5) * R * 0.95, by = cy + (r() - 0.45) * R * 0.6;
    g.beginPath(); g.ellipse(bx, by, R * lerp(0.28, 0.4, r()), R * lerp(0.2, 0.28, r()), 0, 0, TAU);
    g.fillStyle = `rgb(${Math.round(lerp(34, 44, r()))},${Math.round(lerp(70, 84, r()))},${Math.round(lerp(50, 60, r()))})`; g.fill();
  }
  // the twigs: back layer dark and low, front layer light and high; each points left or right, drooping a little
  for (let layer = 0; layer < 4; layer++) {
    const n = [8, 8, 7, 5][layer], lit = [0.72, 0.9, 1.06, 1.24][layer];
    for (let k = 0; k < n; k++) {
      const side = (k % 2 ? 1 : -1), a = (side > 0 ? 0 : Math.PI) + side * lerp(0.05, 0.75, r()) * (r() < 0.35 ? -0.7 : 1);
      const bx = cx + (r() - 0.5) * R * 0.5, by = cy + (r() - 0.5) * R * 0.75 + (1.5 - layer) * R * 0.1;
      const len = R * lerp(0.55, 0.95, r()) * (layer === 3 ? 0.7 : 1);
      const hue = r(), col = [lerp(50, 66, hue) * lit, lerp(102, 120, hue) * lit, lerp(70, 84, hue) * lit];
      const steps = 14;
      for (let j = 0; j <= steps; j++) {
        const f = j / steps, droop = f * f * len * 0.22;
        const px = bx + Math.cos(a) * len * f, py = by + Math.sin(a) * len * f + droop;
        const nl = R * lerp(0.2, 0.08, f) * lerp(0.85, 1.15, r());
        for (const up of [-1, 1]) {
          const na = a + up * lerp(0.9, 1.15, r());
          const ex = px + (Math.cos(na) * 0.55 + Math.cos(a) * 0.45) * nl, ey = py + (Math.sin(na) * 0.55 + Math.sin(a) * 0.45) * nl + nl * 0.15;
          const shade = ey < py ? 1.1 : 0.86;   // the top row of needles catches the light
          g.beginPath(); g.moveTo(px, py); g.lineTo(ex, ey);
          g.lineWidth = Math.max(1.4, S * lerp(0.007, 0.011, r()));
          g.strokeStyle = `rgb(${col.map(v => Math.round(clamp(v * shade * lerp(0.9, 1.12, r()), 0, 255))).join(',')})`; g.stroke();
        }
      }
      g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + Math.cos(a) * len * 0.5, by + Math.sin(a) * len * 0.5, bx + Math.cos(a) * len, by + Math.sin(a) * len + len * 0.22);
      g.lineWidth = Math.max(1.2, S * 0.006); g.strokeStyle = `rgb(${Math.round(col[0] * 0.55)},${Math.round(col[1] * 0.5)},${Math.round(col[2] * 0.45)})`; g.stroke();
    }
  }
  // the top fringe: short sunlit sprigs standing up out of the body, so the top edge is needles too, not a smooth blob
  for (let k = 0; k < 13; k++) {
    const f = (k + r() * 0.8) / 13 * 2 - 1, bx = cx + f * R * 0.75, by = cy - R * (0.32 - 0.2 * f * f) + r() * R * 0.08;
    const a = -Math.PI / 2 + f * 1.0 + (r() - 0.5) * 0.4, len = R * lerp(0.22, 0.36, r());
    const hue = r(), col = [lerp(58, 72, hue) * 1.2, lerp(112, 128, hue) * 1.2, lerp(76, 88, hue) * 1.2];
    for (let j = 0; j <= 7; j++) {
      const t = j / 7, px = bx + Math.cos(a) * len * t, py = by + Math.sin(a) * len * t, nl = R * lerp(0.11, 0.05, t);
      for (const up of [-1, 1]) {
        const na = a + up * 0.85;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl);
        g.lineWidth = Math.max(1.3, S * 0.008); g.strokeStyle = `rgb(${col.map(v => Math.round(clamp(v * lerp(0.9, 1.1, r()), 0, 255))).join(',')})`; g.stroke();
      }
    }
  }
  g.restore();
}

/** One blossom tuft: a mound of five-petal flowers (pink, rose, white) over a few dark leaves. */
function paintBlossomTuft(g, x0, y0, S, seed) {
  const r = rngOf(seed), cx = x0 + S / 2, cy = y0 + S / 2, R = S * 0.36;
  for (let k = 0; k < 12; k++) {   // leaves behind the flowers
    const a = r() * TAU, d = Math.sqrt(r()) * R * 0.95;
    leaf(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.92, a, S * lerp(0.13, 0.17, r()), 0.55, [lerp(70, 92, r()), lerp(110, 130, r()), lerp(56, 66, r())]);
  }
  const pal = [[244, 176, 204], [250, 214, 230], [232, 138, 176], [252, 238, 244]];
  const fl = [];
  for (let k = 0; k < 42; k++) { const a = r() * TAU, d = Math.sqrt(r()) * R; fl.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.92, depth: d / R + r() * 0.4 }); }
  fl.sort((a, b) => b.depth - a.depth);
  fl.forEach((f, i) => {
    const t = i / (fl.length - 1), lit = lerp(0.7, 1.05, t), c = pal[Math.floor(r() * pal.length)].map(v => clamp(v * lit, 0, 255));
    const pr = S * lerp(0.03, 0.042, r()), a0 = r() * TAU;
    for (let p = 0; p < 5; p++) {
      const a = a0 + p / 5 * TAU;
      g.beginPath(); g.ellipse(f.x + Math.cos(a) * pr, f.y + Math.sin(a) * pr, pr * 0.95, pr * 0.7, a, 0, TAU);
      g.fillStyle = `rgb(${c.map(Math.round).join(',')})`; g.fill();
      g.lineWidth = 1; g.strokeStyle = `rgba(${Math.round(c[0] * 0.7)},${Math.round(c[1] * 0.55)},${Math.round(c[2] * 0.65)},0.7)`; g.stroke();
    }
    g.beginPath(); g.arc(f.x, f.y, pr * 0.35, 0, TAU); g.fillStyle = 'rgb(236,196,92)'; g.fill();
  });
}

// ---------------------------------------------------------------- the geometry
/** Tufts per clump by detail level: near trees get more, but even the far set is a full, round crown. */
// (Medium 15 → 12 and Low 7 → 5, with tufts 6 % / 12 % bigger, on 2026-11-28 when crowns got their spreading skirts —
// so Medium and Low cost about what they did; High, the desktop level, got the extra leaves)
const PER_CLUMP = [26, 12, 5];
const GROW = [1, 1.06, 1.12];

/**
 * A conifer's skirts as tuft clumps: a ring round each skirt's rim (drooping a little) and a puff on the top one, so a
 * pine or spruce reads as soft stacked tiers of needles rather than flat paper cones.
 */
export function tierClumps(plan, lod = 0) {
  const out = [], ring = [12, 9, 6][clamp(lod, 0, 2)], CR = plan.canopy?.R || plan.S?.crownR || 4;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  // each clump its own shade of the needle colour (leaves.vary), like a broadleaf crown's clumps
  const v = plan.S?.vary ?? 0.3, rr = rngOf(plan.seed * 389 + 31);
  const tint = () => { const warm = rr() * 2 - 1, lit = rr() * 2 - 1; return [(1 + 0.16 * v * lit) * (1 + 0.25 * v * warm), (1 + 0.16 * v * lit), (1 + 0.16 * v * lit) * (1 - 0.25 * v * warm)]; };
  if (plan.form === 'crown') {
    // a pine: soft cloud PADS round the top of the trunk (a few big irregular puffs per tier, a dome on top) — not rings
    // of balls ("bubble wrap", seen on the Tree Kit page 2026-11-28)
    const pr = rngOf(plan.seed * 613 + 17);
    plan.tiers.forEach((tr, i) => {
      const last = i === plan.tiers.length - 1, m = last ? 3 : Math.max(3, Math.round([5, 4, 3][clamp(lod, 0, 2)] * clamp(tr.R / CR + 0.25, 0.6, 1.2)));
      const a0 = tr.a;
      for (let k = 0; k < m; k++) {
        const a = a0 + (k + 0.5 * pr()) / m * TAU, d = tr.R * lerp(0.42, 0.68, pr());
        out.push({ c: V3(Math.cos(a) * d, tr.y + tr.H * lerp(0.1, 0.32, pr()), Math.sin(a) * d), r: Math.max(tr.R * lerp(0.4, 0.5, pr()), CR * 0.2), ph: tr.ph, flat: 0.5, tk: tint() });
      }
      out.push({ c: V3(0, tr.y + tr.H * 0.38, 0), r: Math.max(tr.R * 0.5, CR * 0.24), ph: tr.ph, flat: last ? 0.62 : 0.5, tk: tint() });
    });
    return out;
  }
  // a fir / spruce: every skirt a cone of tufts — a drooping rim ring, a ring half-way in and up, and a puff round the
  // trunk — with a floor on the size, so the narrow top tiers are as full as the wide ones (the spruce's top half used
  // to be a bare pole with a few dots on it)
  plan.tiers.forEach((tr, i) => {
    const m = Math.max(5, Math.round(ring * clamp(tr.R / 3, 0.6, 1.3))), inner = Math.max(3, Math.round(m / 2));
    const rimR = Math.max(tr.R * 0.3, CR * 0.2), midR = Math.max(tr.R * 0.34, CR * 0.22), coreR = Math.max(tr.R * 0.42, CR * 0.26);
    for (let k = 0; k < m; k++) {
      const a = tr.a + (k + 0.5 * (i % 2)) / m * TAU;   // the rim, drooping a little
      out.push({ c: V3(Math.cos(a) * tr.R * 0.8, tr.y + tr.H * 0.04, Math.sin(a) * tr.R * 0.8), r: rimR, ph: tr.ph, flat: 0.55, tk: tint() });
    }
    for (let k = 0; k < inner; k++) {
      const a = tr.a + (k + 0.25) / inner * TAU;         // the middle of the skirt, higher up (no see-through tiers)
      out.push({ c: V3(Math.cos(a) * tr.R * 0.4, tr.y + tr.H * 0.3, Math.sin(a) * tr.R * 0.4), r: midR, ph: tr.ph, flat: 0.6, tk: tint() });
    }
    out.push({ c: V3(0, tr.y + tr.H * 0.5, 0), r: coreR, ph: tr.ph, flat: 0.8, tk: tint() });   // round the trunk: no pole shows between tiers
    if (i === plan.tiers.length - 1) {   // the crown's point: a puff, then a small one at the very tip so no bare trunk shows
      out.push({ c: V3(0, tr.y + tr.H * 0.72, 0), r: Math.max(tr.R * 0.42, CR * 0.14), ph: tr.ph, tk: tint() });
      out.push({ c: V3(0, tr.y + tr.H * 1.02, 0), r: Math.max(tr.R * 0.26, CR * 0.1), ph: tr.ph, flat: 1.3, tk: tint() });
      // the trunk runs on above the top tier: needles up the rest of it (Tree Kit 2026-11-26)
      const top = plan.trunk?.ctrl?.[plan.trunk.ctrl.length - 1];
      if (top) {
        const from = tr.y + tr.H * 1.02, gap = top.y - from, step = Math.max(tr.R * 0.45, CR * 0.1);
        for (let k = 1; gap > step * 0.4 && k <= Math.ceil(gap / step); k++) {
          const f = Math.min(1, k * step / gap), p = V3(0, from + gap * f, 0).lerp(V3(top.x, top.y, top.z), f * f);
          out.push({ c: p, r: Math.max(tr.R * (0.26 - 0.1 * f), CR * (0.1 - 0.04 * f)), ph: tr.ph, flat: 1.3, tk: tint() });
        }
      }
    }
  });
  return out;
}

/**
 * The tufts for every leaf clump in a story-tree plan. A tuft is one quad whose 4 corners share its centre; the shader
 * spreads them by aCorner × aSize (in the tree's own units) facing the camera.
 * `shade(p, clump)` colours (the canopy light: darker inside and underneath), `kind` 'leaf' | 'needle'.
 */
export function buildTufts(plan, { lod = 0, shade, kind = 'leaf', atlas, per = 1, size: sizeK = 1 } = {}) {
  if (!plan.clumps?.length) return null;
  const rng = rngOf(plan.seed * 131 + 7 || 7);
  const pos = [], nor = [], uv = [], col = [], wind = [], corner = [], size = [], rot = [], idx = [];
  const n = PER_CLUMP[clamp(lod, 0, 2)] * per;
  let maxSize = 0, top = 0, reach = 0;
  plan.clumps.forEach((cl, ci) => {
    const count = Math.max(per < 1 ? 4 : lod >= 2 ? 5 : 6, Math.round(n * clamp(0.7 + cl.r / 6, 0.75, 1.25)));
    for (let k = 0; k < count; k++) {
      // a fibonacci sphere (even cover), squashed a little, the shell thick enough that no gap shows through
      const t = (k + 0.5) / count, y = 1 - 2 * t, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.39996 + ci * 1.3;
      const shell = k % 5 === 0 ? lerp(0.15, 0.4, rng()) : lerp(0.55, 0.82, rng());
      const d = new THREE.Vector3(Math.cos(a) * rr, y * (cl.flat ?? 0.86), Math.sin(a) * rr);
      const p = cl.c.clone().addScaledVector(d, cl.r * shell);
      const nn = d.clone().add(new THREE.Vector3(0, 0.3, 0)).normalize();
      const s = cl.r * lerp(0.5, 0.66, rng()) * (cl.flat ? 1.15 : 1) * (shell < 0.5 ? 1.15 : 1) * sizeK * GROW[clamp(lod, 0, 2)];
      maxSize = Math.max(maxSize, s); top = Math.max(top, p.y + s * 0.8); reach = Math.max(reach, Math.hypot(p.x, p.z) + s * 0.8);
      const c0 = shade(p, cl), deep = shell < 0.5 ? 0.74 : 1;   // the tufts deep inside a clump are in its shade
      const c = deep === 1 ? c0 : c0.map(x => x * deep);
      const cell = atlas.cell(kind, Math.floor(rng() * 4));
      const r0 = kind === 'needle' ? (rng() - 0.5) * 0.5 : rng() * TAU, w = clamp(0.45 + 0.5 * (p.clone().sub(cl.c).length() / cl.r), 0.45, 0.95), ph = cl.ph ?? rng();
      const base = pos.length / 3;
      for (const [cx, cy, u, v] of [[-1, -1, cell.u0, cell.v0], [1, -1, cell.u1, cell.v0], [1, 1, cell.u1, cell.v1], [-1, 1, cell.u0, cell.v1]]) {
        pos.push(p.x, p.y, p.z); nor.push(nn.x, nn.y, nn.z); uv.push(u, v); col.push(c[0], c[1], c[2]);
        wind.push(w, ph); corner.push(cx, cy); size.push(s); rot.push(r0);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aWind', new THREE.Float32BufferAttribute(wind, 2));
  geo.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  geo.setAttribute('aRot', new THREE.Float32BufferAttribute(rot, 1));
  geo.setIndex(idx);
  // the corners reach past the centres: grow the bounds so a tree at the screen's edge is not culled early
  geo.computeBoundingSphere(); geo.boundingSphere.radius += maxSize * 1.5;
  geo.computeBoundingBox(); geo.boundingBox.expandByScalar(maxSize * 1.5);
  geo.userData.top = top; geo.userData.reach = reach;   // how tall / wide the drawn crown is (the tree's height includes it)
  return geo;
}

// ---------------------------------------------------------------- the shader
// project_vertex replaced: the tuft's centre goes through the instance + view as usual, then its corner is pushed out
// in view space (so it faces the camera), scaled by the instance's own scale.
const PROJECT = `
  vec4 mvPosition = vec4( transformed, 1.0 );
  float tuftScale = length( modelMatrix[0].xyz );   // a plain mesh scaled to its height has big leaves too (kit.js makeTree)
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    tuftScale *= length( instanceMatrix[0].xyz );
  #endif
  mvPosition = modelViewMatrix * mvPosition;
  float tuftC = cos( aRot ), tuftS = sin( aRot );
  vec2 tuftCorner = vec2( tuftC * aCorner.x - tuftS * aCorner.y, tuftS * aCorner.x + tuftC * aCorner.y );
  mvPosition.xy += tuftCorner * aSize * tuftScale;
  gl_Position = projectionMatrix * mvPosition;`;

// backlit leaves (environment round): looking toward the sun through a crown, the leaves glow with the sun's colour —
// strongest at the thin edge of a clump, never on the side the sun lights directly
const TRANSLUCENT = `
  #if NUM_DIR_LIGHTS > 0
  {
    float tBack = max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0);
    outgoingLight += directionalLights[0].color * diffuseColor.rgb * pow(tBack, 6.0) * 0.42;
  }
  #endif
  #include <opaque_fragment>`;
// leaves right in front of the camera dissolve (owner 2026-11-26: low conifer skirts "block view of enemies"): a tuft
// closer than NEAR_FADE_M to the camera is thinned with a screen-door pattern, gone by a third of that — so a crown on
// a downhill slope or one the camera backs into never hides the hero or the fight. Shadows are untouched.
export const NEAR_FADE_M = 7;
const NEAR_FADE = `
  if (vTuftDepth < ${NEAR_FADE_M.toFixed(1)}) {
    float tuftK = clamp((vTuftDepth - ${(NEAR_FADE_M / 3).toFixed(2)}) / ${(NEAR_FADE_M * 2 / 3).toFixed(2)}, 0.0, 1.0);
    float tuftN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (tuftN > tuftK) discard;
  }`;
function tuftShader(material, key) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    if (prev) prev(shader, r);
    const see = !material.isMeshDepthMaterial;   // the see-through fade is for the player's camera, never the sun's shadow pass
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCorner; attribute float aSize; attribute float aRot;' + (see ? '\nvarying float vTuftDepth;' : ''))
      .replace('#include <project_vertex>', PROJECT + (see ? '\n  vTuftDepth = -mvPosition.z;' : ''));
    if (see) shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTuftDepth;')
      .replace('#include <alphatest_fragment>', NEAR_FADE + '\n#include <alphatest_fragment>')
      .replace('#include <opaque_fragment>', TRANSLUCENT);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/** The tufts' colour material and the depth material that makes their shadows. `wind(material, amount)` adds the sway. */
export function tuftMaterials(atlas, { cheap = false, wind = m => m } = {}) {
  const common = { map: atlas.texture, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true };
  const color = cheap
    ? new THREE.MeshLambertMaterial({ ...common, emissive: '#1a2610', emissiveMap: atlas.texture, emissiveIntensity: 0.45 })
    : new THREE.MeshStandardMaterial({ ...common, roughness: 0.9, emissive: '#1a2610', emissiveMap: atlas.texture, emissiveIntensity: 0.5 });
  wind(color, 0.45);
  tuftShader(color, cheap ? 'ow-tuft-lambert' : 'ow-tuft-std');
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas.texture, alphaTest: 0.42, side: THREE.DoubleSide });
  wind(depth, 0.45);
  tuftShader(depth, 'ow-tuft-depth');
  return { color, depth };
}
