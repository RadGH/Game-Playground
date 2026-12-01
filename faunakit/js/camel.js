// Fauna Kit — our procedural camel (pure: plain arrays + a bone list), the free option in the owner's camel comparison
// (2026-11-30). Smooth lofted body with a real hump, a U-shaped neck, a long drooping muzzle with heavy-lidded eyes,
// knobbly knees, wide two-toed pads, a tufted tail and a woven saddle cloth — painted in colour regions (sandy back,
// pale belly and legs, darker shaggy hump / neck hair) over the fur picture. Skinned to the same bone names as our free
// four-leg rig (quad_rig.py), so js/gait.js walks it exactly like the fal and CC0 camels.
// Faces +Z, left = +X, feet on y = 0, metres (2.1 m to the top of the hump).
import { MeshData, loft, oval, blade, bez, sstep, mix3, PART } from './geo.js';
import { makeRng, hex, jitter, clamp } from './rng.js';

export const CAMEL_BONES = [
  ['root', null, [0, 0, 0]],
  ['hips', 'root', [0, 1.3, -0.55]],
  ['spine_1', 'hips', [0, 1.32, -0.22]],
  ['spine_2', 'spine_1', [0, 1.34, 0.12]],
  ['spine_3', 'spine_2', [0, 1.36, 0.45]],
  ['neck', 'spine_3', [0, 1.42, 0.6]],
  ['head', 'neck', [0, 1.98, 1.14]],
  ['tail_1', 'hips', [0, 1.3, -0.86]],
  ['tail_2', 'tail_1', [0, 1.14, -0.93]],
  ['tail_3', 'tail_2', [0, 0.98, -0.96]],
  ['tail_4', 'tail_3', [0, 0.84, -0.97]],
  ['leg_fl_1', 'spine_3', [0.21, 1.28, 0.47]],
  ['leg_fl_2', 'leg_fl_1', [0.22, 0.63, 0.5]],
  ['leg_fl_3', 'leg_fl_2', [0.22, 0.13, 0.48]],
  ['leg_fr_1', 'spine_3', [-0.21, 1.28, 0.47]],
  ['leg_fr_2', 'leg_fr_1', [-0.22, 0.63, 0.5]],
  ['leg_fr_3', 'leg_fr_2', [-0.22, 0.13, 0.48]],
  ['leg_bl_1', 'hips', [0.2, 1.28, -0.6]],
  ['leg_bl_2', 'leg_bl_1', [0.21, 0.66, -0.74]],
  ['leg_bl_3', 'leg_bl_2', [0.21, 0.13, -0.64]],
  ['leg_br_1', 'hips', [-0.2, 1.28, -0.6]],
  ['leg_br_2', 'leg_br_1', [-0.21, 0.66, -0.74]],
  ['leg_br_3', 'leg_br_2', [-0.21, 0.13, -0.64]],
];
const BI = Object.fromEntries(CAMEL_BONES.map((b, i) => [b[0], i]));

export const CAMEL_LOOKS = {
  sand: { a: '#c98f52', b: '#e6bd86', c: '#94582e', cloth: '#a8322a', trim: '#e2a83c' },
  dark: { a: '#9c6436', b: '#c79566', c: '#5e3518', cloth: '#2f5a8a', trim: '#e6c36a' },
  pale: { a: '#dcc092', b: '#f0dcb4', c: '#a88458', cloth: '#6b3d7a', trim: '#e2b84a' },
};

/** quality: 'high' | 'medium' | 'low' (fewer rings, same outline). → { arrays, bones, colors, triangles } */
export function buildCamel({ quality = 'high', look = 'sand', seed = 1, cloth = true } = {}) {
  const Q = { high: 1, medium: 0.7, low: 0.45 }[quality] || 1;
  const R = n => Math.max(4, Math.round(n * Q));
  const rng = makeRng(seed);
  const L = CAMEL_LOOKS[look] || CAMEL_LOOKS.sand;
  const colors = { a: jitter(hex(L.a), rng, 0.05), b: hex(L.b), c: hex(L.c) };
  const CLOTH = hex(L.cloth), TRIM = hex(L.trim), EYE = hex('#24160e'), NAIL = hex('#4a3222'), NOSE = hex('#6e4a30'), LID = hex('#7a4a28');
  const md = new MeshData();
  const bonesZ = [['hips', -0.55], ['spine_1', -0.22], ['spine_2', 0.12], ['spine_3', 0.45]];
  const alongSpine = z => {        // torso weights: linear between the spine bones by z
    if (z <= bonesZ[0][1]) return [[BI.hips, 1]];
    for (let i = 0; i < bonesZ.length - 1; i++) {
      const [n0, z0] = bonesZ[i], [n1, z1] = bonesZ[i + 1];
      if (z <= z1) { const t = (z - z0) / (z1 - z0); return [[BI[n0], 1 - t], [BI[n1], t]]; }
    }
    return [[BI.spine_3, 1]];
  };

  // ---- torso with the hump and the saddle cloth
  const hump = t => 0.4 * Math.pow(Math.max(0, 1 - ((t - 0.47) / 0.3) ** 2), 1.6);
  const cy = t => 1.3 + 0.03 * Math.sin(Math.PI * t) - 0.04 * t;
  md.with({
    skin: p => alongSpine(p[2]),
    paint: ({ t, sa = 0, ca = 0 }) => {
      if (t == null) return { paint: [1, 0, 0, 0] };
      const belly = sstep(0.1, -0.75, sa);
      const hair = sstep(0.62, 0.92, sa) * sstep(0.22, 0.38, t) * sstep(0.74, 0.58, t);   // shaggy hump top
      if (cloth && t > 0.3 && t < 0.66 && sa > -0.42 && sa < 0.74) {
        const edge = Math.min(t - 0.3, 0.66 - t, sa + 0.42, 0.74 - sa);
        const dmd = Math.abs((t - 0.48) / 0.075) + Math.abs((sa - 0.18) / 0.22);
        const trim = edge < 0.035 || (edge > 0.06 && edge < 0.08) || (dmd < 1 && dmd > 0.55);
        return { paint: [0, 0, 0, 1], col: trim ? TRIM : CLOTH };
      }
      return { paint: mix3(belly * 0.85, hair * 0.9) };
    },
  }, () => loft(md, {
    rings: R(40), segs: R(36), uScale: 4, vScale: 4,
    path: t => [0, cy(t), -0.86 + 1.6 * t],
    radius: (t, a) => {
      const e = Math.pow(Math.sin(Math.PI * (0.03 + 0.94 * t)), 0.42);
      const sa = Math.sin(a);
      const rw = (0.27 + 0.07 * Math.sin(Math.PI * t) + (t > 0.75 ? 0.03 : 0)) * e;
      let rh = (0.31 + 0.05 * Math.sin(Math.PI * t)) * e;
      if (sa > 0) rh += hump(t) * (1 - Math.pow(1 - sa, 2.2));
      else rh *= 1 + 0.12 * Math.sin(Math.PI * t) * -sa;    // round barrel belly
      return [rw, rh];
    },
  }));

  // ---- neck: down from the chest, then up to the head (the camel's U)
  const neckPath = bez([0, 1.4, 0.36], [0, 1.28, 1.06], [0, 1.66, 1.4], [0, 2.0, 1.2]);
  md.with({
    skin: (p, { t = 0 }) => t < 0.18 ? [[BI.spine_3, 1 - t / 0.18], [BI.neck, t / 0.18]] : t > 0.9 ? [[BI.neck, (1 - t) / 0.1], [BI.head, 1 - (1 - t) / 0.1]] : [[BI.neck, 1]],
    paint: ({ t = 0, sa = 0, ca = 0 }) => {
      const throatHair = sstep(-0.3, -0.8, sa) * sstep(0.05, 0.3, t) * sstep(0.85, 0.55, t);   // shaggy throat beard
      const mane = sstep(0.55, 0.9, sa) * sstep(0.15, 0.35, t);
      return { paint: mix3(sstep(0.2, -0.7, sa) * 0.5, Math.max(throatHair, mane) * 0.85) };
    },
  }, () => loft(md, {
    rings: R(20), segs: R(16), uScale: 2, vScale: 3, capStart: true, capEnd: false,
    path: neckPath,
    radius: (t, a) => { const r = 0.24 * (1 - sstep(0, 0.25, t)) + (0.15 - 0.065 * t) * sstep(0, 0.25, t) + 0.015 * Math.sin(Math.PI * t * 0.9); const sa = Math.sin(a); return [r * 0.82, r * (1 + 0.15 * Math.max(0, -sa) * Math.sin(Math.PI * t))]; },
  }));

  // ---- head: skull to a long drooping muzzle
  const headPath = bez([0, 2.03, 1.08], [0, 2.03, 1.36], [0, 1.92, 1.6]);
  md.with({
    skin: () => [[BI.head, 1]],
    paint: ({ t = 0, sa = 0 }) => ({ paint: mix3(sstep(0.0, -0.8, sa) * 0.6 + sstep(0.7, 1, t) * 0.4, sstep(0.75, 0.95, sa) * sstep(0.3, 0.05, t) * 0.7) }),
  }, () => loft(md, {
    rings: R(16), segs: R(16), uScale: 1.5, vScale: 1.5,
    path: headPath,
    radius: (t, a) => {
      const sa = Math.sin(a);
      const e = Math.pow(Math.sin(Math.PI * (0.08 + 0.9 * t)), 0.35);
      let rw = (0.105 - 0.03 * t + 0.02 * sstep(0.75, 0.95, t)) * e, rh = (0.12 - 0.045 * t + 0.015 * sstep(0.7, 0.92, t)) * e;
      if (sa < 0 && t > 0.6) rh *= 1 + 0.25 * sstep(0.6, 0.9, t) * -sa;   // the drooping lower lip
      return [rw, rh];
    },
  }));
  // eyes under heavy lids, nostrils, ears
  for (const s of [1, -1]) {
    md.with({ skin: () => [[BI.head, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: EYE }) }, () => oval(md, [s * 0.088, 2.055, 1.22], [0.014, 0.019, 0.022], { rings: R(6), segs: R(8) }));
    md.with({ skin: () => [[BI.head, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: LID }) }, () => oval(md, [s * 0.084, 2.072, 1.215], [0.022, 0.012, 0.03], { rings: R(6), segs: R(8) }));
    md.with({ skin: () => [[BI.head, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: NOSE }) }, () => oval(md, [s * 0.04, 1.97, 1.6], [0.012, 0.01, 0.02], { rings: 4, segs: 6 }));
    md.with({ skin: () => [[BI.head, 1]], paint: ({ face }) => ({ paint: face > 0 ? [0.4, 0, 0.6, 0] : [0, 1, 0, 0] }) },
      () => blade(md, { root: [s * 0.07, 2.1, 1.08], dir: [s * 0.55, 0.75, -0.4], normal: [s * 0.3, 0.2, 1], length: 0.085, width: t => 0.055 * Math.sin(Math.PI * Math.min(1, 0.15 + t)), rings: 3, cols: 2, thickness: 0.01, ridge: -0.3 }));
  }

  // ---- legs: lofted along hip → knee → ankle, with knobbly knees and wide padded two-toed feet
  const legs = [['fl', 1, 0.21, 0.47, true], ['fr', -1, -0.21, 0.47, true], ['bl', 1, 0.2, -0.6, false], ['br', -1, -0.2, -0.6, false]];
  for (const [key, s, x, z, fore] of legs) {
    const b1 = BI[`leg_${key}_1`], b2 = BI[`leg_${key}_2`], b3 = BI[`leg_${key}_3`];
    const P = CAMEL_BONES.filter(b => b[0].startsWith(`leg_${key}_`)).map(b => b[2]);
    const top = [P[0][0] * 0.5, 1.46, P[0][2] + (fore ? -0.03 : 0.0)];
    const pts = [top, P[0], P[1], P[2], [P[2][0], 0.045, P[2][2] + 0.02]];
    // a smooth path through the joints (Catmull-Rom), t evenly over the segments
    const path = t => {
      const n = pts.length - 1, f = Math.min(n - 1e-6, t * n), i = Math.floor(f), u = f - i;
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
      return [0, 1, 2].map(k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u));
    };
    const tK = 2 / 4, tA = 3 / 4;     // the knee and ankle along the path
    const thick = fore ? 0.12 : 0.155;
    md.with({
      skin: (p, { t = 0 }) => {
        const w2 = sstep(tK - 0.06, tK + 0.06, t), w3 = sstep(tA - 0.04, tA + 0.05, t), w0 = sstep(0.3, 0.12, t);
        const body = fore ? BI.spine_3 : BI.hips;
        return [[body, w0], [b1, (1 - w2) * (1 - w0)], [b2, w2 * (1 - w3)], [b3, w3]];
      },
      paint: ({ t = 0, sa = 0, ca = 0 }) => {
        const knee = Math.exp(-(((t - tK) / 0.035) ** 2)) * (fore ? 1 : 0.6);
        const thighHair = fore ? sstep(0.32, 0.22, t) * 0.8 : 0;
        return { paint: mix3(sstep(0.28, 0.5, t) * 0.75, Math.max(knee * 0.8, thighHair)) };
      },
    }, () => loft(md, {
      rings: R(26), segs: R(12), uScale: 1.5, vScale: 3, capStart: true,
      path,
      radius: t => {
        let r = t < tK ? thick * (0.7 + 0.3 * sstep(0, 0.2, t)) + (0.06 - thick) * sstep(0.12, tK, t) : 0.046 + 0.004 * Math.sin(Math.PI * (t - tK) / (tA - tK));
        r += 0.026 * Math.exp(-(((t - tK) / 0.03) ** 2));                // the knobbly knee
        r += 0.012 * Math.exp(-(((t - tA) / 0.03) ** 2));                // fetlock
        if (t > tA) r = Math.max(r, 0.05 + 0.02 * sstep(tA, 1, t));
        return [r * (t < 0.3 ? 0.8 : 1), r * (t < tK ? 1.15 : 1)];
      },
    }));
    // the pad: wide, soft, two toes with dark nails
    md.with({ skin: () => [[b3, 1]], paint: ({ sa = 0 }) => ({ paint: mix3(0.8, sstep(-0.2, -0.8, sa) * 0.6) }) }, () => oval(md, [P[2][0], 0.04, P[2][2] + 0.06], [0.085, 0.045, 0.12], { rings: R(8), segs: R(12) }));
    for (const tx of [1, -1]) {
      md.with({ skin: () => [[b3, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: NAIL }) }, () => oval(md, [P[2][0] + tx * 0.035, 0.035, P[2][2] + 0.165], [0.026, 0.022, 0.026], { rings: 5, segs: 8 }));
    }
  }

  // ---- tail with a dark tuft
  const tailPath = bez([0, 1.34, -0.82], [0, 1.2, -0.97], [0, 0.95, -0.98], [0, 0.78, -0.95]);
  const tailBone = t => { const f = Math.min(3, t * 4), i = Math.floor(f), u = f - i; return i >= 3 ? [[BI.tail_4, 1]] : [[BI['tail_' + (i + 1)], 1 - u], [BI['tail_' + (i + 2)], u]]; };
  md.with({ skin: (p, { t = 0 }) => tailBone(t), paint: ({ t = 0 }) => ({ paint: mix3(0, sstep(0.6, 0.9, t)) }) }, () => loft(md, {
    rings: R(10), segs: R(8), path: tailPath, radius: t => { const r = 0.06 - 0.03 * t + 0.03 * sstep(0.7, 0.95, t) * Math.sin(Math.PI * (t - 0.7) / 0.3 * 0.9); return [r, r]; },
  }));
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 1.1;
    md.with({ skin: () => [[BI.tail_4, 1]], paint: () => ({ paint: [0, 0, 1, 0] }) }, () => blade(md, {
      root: [Math.sin(a) * 0.02, 0.86, -0.955], dir: [Math.sin(a) * 0.35, -1, -0.12 + Math.cos(a) * 0.05], normal: [Math.cos(a), 0, Math.sin(a)], length: 0.17 + 0.04 * Math.cos(a * 2),
      width: t => 0.04 * (1 - t) + 0.004, rings: 3, cols: 1, thickness: 0.006,
    }));
  }
  const arrays = md.finish({ shadeTop: 1.12, shadeBottom: 0.68, crease: 0.12 }).arrays();
  return { arrays, bones: CAMEL_BONES, colors, triangles: arrays.triangles };
}
