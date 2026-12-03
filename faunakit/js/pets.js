// Fauna Kit — the code-built pet kit (pure: plain arrays + a bone list; Larkfield round 3, F5 — the fallback G6 names,
// and the variety the CC0 models can't give). One parametric four-legged body plan: shoulder height, body length, leg
// share, chest, snout, ears, tail and fluff per TYPE (plain words, no breed brand names — PLAN §2.9), painted in a COAT
// (solid, two-colour, black-and-tan, tricolour, merle, brindle, sable, spotted, blaze and socks; cats: tabby, tuxedo,
// calico, tortoiseshell, points). Skinned to our free four-leg rig's bone names (quad_rig), so js/gait.js walks it and
// js/poses.js poses it exactly like the fal and CC0 animals.
// Faces +Z, left = +X, feet on y = 0, metres.
//
//   import { buildPet, PET_TYPES, PET_COATS } from '<playground>/faunakit/js/pets.js';
//   const p = buildPet({ species: 'dog', type: 'collie', coat: { pattern: 'tricolour', base: 'black', second: 'white' }, size: 0.55, seed })
//   → { arrays, bones, colors: { a, b, c }, triangles, hip }      (three.js: js/pet-model.js loadPet(spec))
import { MeshData, loft, oval, blade, bez, sstep, mix3 } from './geo.js';
import { makeRng, hex, jitter, clamp } from './rng.js';

// h = shoulder height (m), len = body length / h, leg = leg share of h, chest = chest depth (1 = plain), wid = body width,
// head = skull radius / h, snout = snout length / skull, ears: prick | drop | fold | rose | cat | tuft, tail: up | curl |
// plume | straight | whip | bob | otter | cat, fluff = long coat (m of hair at h = 1)
export const PET_TYPES = {
  dog: {
    collie:      { label: 'Shepherd collie', h: 0.56, len: 1.15, leg: 0.55, chest: 1.1, wid: 0.7, head: 0.17, snout: 1.25, ears: 'fold', tail: 'plume', fluff: 0.07 },
    retriever:   { label: 'Retriever', h: 0.58, len: 1.12, leg: 0.53, chest: 1.15, wid: 0.8, head: 0.19, snout: 1.05, ears: 'drop', tail: 'plume', fluff: 0.05 },
    labrador:    { label: 'Labrador type', h: 0.57, len: 1.1, leg: 0.52, chest: 1.2, wid: 0.85, head: 0.2, snout: 1.0, ears: 'drop', tail: 'otter', fluff: 0 },
    spaniel:     { label: 'Spaniel', h: 0.42, len: 1.05, leg: 0.5, chest: 1.1, wid: 0.75, head: 0.2, snout: 0.9, ears: 'drop', tail: 'up', fluff: 0.05, longEars: true },
    terrier:     { label: 'Wire terrier', h: 0.3, len: 1.05, leg: 0.52, chest: 1.0, wid: 0.72, head: 0.22, snout: 1.0, ears: 'fold', tail: 'up', fluff: 0.03, beard: true },
    scottie:     { label: 'Scottie type', h: 0.26, len: 1.3, leg: 0.36, chest: 1.15, wid: 0.8, head: 0.24, snout: 1.15, ears: 'prick', tail: 'up', fluff: 0.05, beard: true },
    hound:       { label: 'Beagle-type hound', h: 0.38, len: 1.1, leg: 0.53, chest: 1.1, wid: 0.75, head: 0.21, snout: 1.0, ears: 'drop', tail: 'up', fluff: 0, longEars: true },
    long_hound:  { label: 'Long hound', h: 0.25, len: 2.0, leg: 0.3, chest: 1.2, wid: 0.75, head: 0.24, snout: 1.15, ears: 'drop', tail: 'straight', fluff: 0, longEars: true },
    low_herder:  { label: 'Low herder', h: 0.3, len: 1.7, leg: 0.32, chest: 1.15, wid: 0.85, head: 0.25, snout: 0.95, ears: 'prick', tail: 'bob', fluff: 0.03, bigEars: true },
    sheepdog:    { label: 'Shaggy sheepdog', h: 0.58, len: 1.05, leg: 0.5, chest: 1.1, wid: 0.95, head: 0.2, snout: 0.8, ears: 'drop', tail: 'bob', fluff: 0.16, shaggy: true },
    sled:        { label: 'Sled dog', h: 0.56, len: 1.1, leg: 0.55, chest: 1.05, wid: 0.75, head: 0.19, snout: 1.0, ears: 'prick', tail: 'curl', fluff: 0.07, mask: true },
    spitz:       { label: 'Spitz', h: 0.34, len: 1.0, leg: 0.5, chest: 1.05, wid: 0.8, head: 0.21, snout: 0.75, ears: 'prick', tail: 'curl', fluff: 0.1, ruff: true },
    snub:        { label: 'Snub-nosed', h: 0.3, len: 1.05, leg: 0.45, chest: 1.2, wid: 0.95, head: 0.27, snout: 0.3, ears: 'rose', tail: 'curl', fluff: 0 },
    curly:       { label: 'Curly', h: 0.45, len: 1.0, leg: 0.56, chest: 1.0, wid: 0.75, head: 0.19, snout: 1.15, ears: 'drop', tail: 'up', fluff: 0.08, curly: true },
    mastiff:     { label: 'Big mastiff type', h: 0.75, len: 1.15, leg: 0.5, chest: 1.3, wid: 1.0, head: 0.22, snout: 0.6, ears: 'drop', tail: 'straight', fluff: 0, jowls: true },
    greyhound:   { label: 'Greyhound type', h: 0.7, len: 1.05, leg: 0.62, chest: 1.3, wid: 0.55, head: 0.15, snout: 1.6, ears: 'rose', tail: 'whip', fluff: 0, tuck: true },
    mutt:        { label: 'Village mutt', h: 0.5, len: 1.12, leg: 0.53, chest: 1.08, wid: 0.75, head: 0.19, snout: 1.05, ears: 'fold', tail: 'up', fluff: 0.02 },
  },
  cat: {
    shorthair:   { label: 'Shorthair', h: 0.25, len: 1.6, leg: 0.55, chest: 1.0, wid: 0.75, head: 0.3, snout: 0.3, ears: 'cat', tail: 'cat', fluff: 0.01 },
    longhair:    { label: 'Longhair', h: 0.26, len: 1.55, leg: 0.5, chest: 1.0, wid: 0.85, head: 0.3, snout: 0.25, ears: 'cat', tail: 'cat', fluff: 0.06, ruff: true, plumeTail: true },
    big_longhair:{ label: 'Big longhair', h: 0.3, len: 1.65, leg: 0.52, chest: 1.05, wid: 0.9, head: 0.29, snout: 0.3, ears: 'tuft', tail: 'cat', fluff: 0.07, ruff: true, plumeTail: true },
    slim:        { label: 'Slim', h: 0.24, len: 1.6, leg: 0.6, chest: 0.95, wid: 0.65, head: 0.27, snout: 0.45, ears: 'cat', tail: 'cat', fluff: 0, bigEars: true },
    point:       { label: 'Colour-point', h: 0.24, len: 1.6, leg: 0.58, chest: 0.95, wid: 0.68, head: 0.27, snout: 0.42, ears: 'cat', tail: 'cat', fluff: 0, bigEars: true },
    bobtail:     { label: 'Bob-tail', h: 0.25, len: 1.5, leg: 0.55, chest: 1.0, wid: 0.8, head: 0.3, snout: 0.3, ears: 'cat', tail: 'bob', fluff: 0.02 },
    folded:      { label: 'Folded-ear', h: 0.24, len: 1.5, leg: 0.5, chest: 1.0, wid: 0.85, head: 0.32, snout: 0.25, ears: 'fold', tail: 'cat', fluff: 0.02 },
  },
};
/** Coat colours by plain name, and the patterns (how a, b and c are laid on the body). */
export const PET_COLOURS = { black: '#26221f', white: '#f2eee6', cream: '#ead8b4', red: '#b8582a', gold: '#d8a04a', tan: '#c08a52', brown: '#6a4228', chocolate: '#4e3020', grey: '#8a8784', blue: '#5c6470', fawn: '#c8a07a', sable: '#9a6a3a', ginger: '#d07a34', silver: '#b8b8b4' };
export const PET_COATS = {
  dog: ['solid', 'bicolour', 'black-and-tan', 'tricolour', 'merle', 'brindle', 'sable', 'spotted', 'blaze'],
  cat: ['solid', 'tabby', 'tuxedo', 'calico', 'tortoiseshell', 'points', 'bicolour'],
};

/** bones (quad_rig names) for a body plan, in metres. */
function bonesFor(P) {
  const { h, L, legH, rh, zf, zh, xf, xh, nb, hb, tail } = P;
  const y = legH + rh;
  return [
    ['root', null, [0, 0, 0]],
    ['hips', 'root', [0, y, zh]],
    ['spine_1', 'hips', [0, y + rh * 0.05, zh + (zf - zh) * 0.33]],
    ['spine_2', 'spine_1', [0, y + rh * 0.08, zh + (zf - zh) * 0.66]],
    ['spine_3', 'spine_2', [0, y + rh * 0.1, zf]],
    ['neck', 'spine_3', nb],
    ['head', 'neck', hb],
    ['tail_1', 'hips', tail(0)], ['tail_2', 'tail_1', tail(0.33)], ['tail_3', 'tail_2', tail(0.66)], ['tail_4', 'tail_3', tail(0.95)],
    ['leg_fl_1', 'spine_3', [xf, legH + rh * 0.35, zf]], ['leg_fl_2', 'leg_fl_1', [xf, legH * 0.48, zf + h * 0.02]], ['leg_fl_3', 'leg_fl_2', [xf, h * 0.06, zf]],
    ['leg_fr_1', 'spine_3', [-xf, legH + rh * 0.35, zf]], ['leg_fr_2', 'leg_fr_1', [-xf, legH * 0.48, zf + h * 0.02]], ['leg_fr_3', 'leg_fr_2', [-xf, h * 0.06, zf]],
    ['leg_bl_1', 'hips', [xh, legH + rh * 0.35, zh]], ['leg_bl_2', 'leg_bl_1', [xh, legH * 0.45, zh - h * 0.09]], ['leg_bl_3', 'leg_bl_2', [xh, h * 0.06, zh - h * 0.02]],
    ['leg_br_1', 'hips', [-xh, legH + rh * 0.35, zh]], ['leg_br_2', 'leg_br_1', [-xh, legH * 0.45, zh - h * 0.09]], ['leg_br_3', 'leg_br_2', [-xh, h * 0.06, zh - h * 0.02]],
  ];
}

/**
 * spec: { species: 'dog' | 'cat', type, coat: { pattern, base, second, third? }, size (shoulder height m; default the
 *        type's), eyes, seed, quality } → { arrays, bones, colors, triangles, hip, type }
 */
export function buildPet(spec = {}) {
  const species = spec.species === 'cat' ? 'cat' : 'dog', T = PET_TYPES[species][spec.type] || Object.values(PET_TYPES[species])[0];
  const Q = { high: 1, medium: 0.7, low: 0.45 }[spec.quality || 'high'] || 1, R = n => Math.max(4, Math.round(n * Q));
  const rng = makeRng(spec.seed ?? 1);
  const h = spec.size || T.h, L = h * T.len, legH = h * T.leg, rh = (h - legH) * 0.5, rw = rh * T.wid * 1.05, fl = T.fluff * h;
  const zf = L * 0.36, zh = -L * 0.38, xf = rw * 0.55, xh = rw * 0.6, cat = species === 'cat';
  const coat = spec.coat || { pattern: 'solid', base: cat ? 'grey' : 'tan' };
  const col = n => hex(PET_COLOURS[n] || n || '#8a6a4a');
  const colors = { a: jitter(col(coat.base), rng, 0.04), b: col(coat.second || (cat ? 'white' : 'cream')), c: col(coat.third || (coat.pattern === 'black-and-tan' ? 'tan' : coat.pattern === 'points' ? 'brown' : 'black')) };
  const EYE = hex(spec.eyes === 'blue' ? '#4a8ad8' : spec.eyes === 'amber' ? '#c8902a' : spec.eyes === 'green' ? '#5aa04a' : cat ? '#c8b03a' : '#3a2414'), NOSE = hex(cat ? '#c87a80' : '#1e1a18'), PUPIL = hex('#0e0c0a');
  // the head: up from the chest on a short neck, the skull, the snout forward
  const hr = h * T.head, nb = [0, legH + rh * 1.55, zf + rh * 0.35], hb = [0, h + hr * (cat ? 0.35 : 0.55), zf + rh * 0.75 + hr * 0.4];
  const tailLen = { up: 0.55, curl: 0.5, plume: 0.75, straight: 0.6, whip: 0.85, bob: 0.08, otter: 0.6, cat: 1.05 }[T.tail] * h * (cat ? 1.15 : 1);
  const tailCurve = (() => {
    const s = [0, legH + rh * 1.6, -L / 2 - rh * 0.1];
    const C = { up: [[0, 0.45, -0.35], [0, 0.85, -0.45], [0, 1.0, -0.25]], curl: [[0, 0.6, -0.15], [0, 1.0, 0.1], [0.15, 0.75, 0.35]], plume: [[0, -0.2, -0.45], [0, -0.55, -0.6], [0, -0.5, -0.85]],
      straight: [[0, -0.15, -0.45], [0, -0.45, -0.65], [0, -0.7, -0.75]], whip: [[0, -0.35, -0.3], [0, -0.85, -0.45], [0, -0.85, -0.7]], bob: [[0, 0.3, -0.5], [0, 0.4, -0.7], [0, 0.45, -0.9]],
      otter: [[0, -0.1, -0.45], [0, -0.35, -0.7], [0, -0.5, -0.9]], cat: [[0, -0.35, -0.35], [0, -0.55, -0.7], [0, -0.35, -0.98]] }[T.tail];
    const P = C.map(c => [s[0] + c[0] * tailLen, s[1] + c[1] * tailLen, s[2] + c[2] * tailLen]);
    return bez(s, P[0], P[1], P[2]);
  })();
  const bones = bonesFor({ h, L, legH, rh, zf, zh, xf, xh, nb, hb, tail: tailCurve });
  const BI = Object.fromEntries(bones.map((b, i) => [b[0], i]));
  const md = new MeshData();
  const pat = coat.pattern || 'solid';
  const mark = (u, v, k) => { const s = Math.sin(u * 37.1 + k * 3.3) * Math.sin(v * 23.7 + k * 1.7) + Math.sin(u * 13.3 - v * 9.1 + k) * 0.6; return s; };
  // coat paint by where on the body (t along it 0 = back end, sa = up / down, ca = side) → weights a / b / c
  const coatAt = (part, t, sa, ca) => {
    const belly = sstep(-0.1, -0.7, sa), up = sstep(0.2, 0.8, sa);
    switch (pat) {
      case 'bicolour': return mix3(Math.max(belly, part === 'leg' ? sstep(0.45, 0.65, t) : 0, part === 'head' ? sstep(0.6, 0.85, t) * sstep(0.3, -0.2, sa) : 0), 0);
      case 'black-and-tan': return mix3(0, part === 'leg' ? sstep(0.35, 0.55, t) : part === 'head' ? sstep(0.55, 0.8, t) * 0.9 + sstep(0, -0.5, sa) * 0.6 : belly * 0.9);
      case 'tricolour': case 'calico': return mix3(Math.max(belly, part === 'leg' ? sstep(0.5, 0.7, t) : 0), (part === 'torso' || part === 'head' ? up : 0) * (pat === 'calico' ? (mark(t, ca, 3) > 0.2 ? 1 : 0) : 0.9));
      case 'merle': case 'spotted': case 'tortoiseshell': return mix3(pat === 'spotted' ? 0.85 : belly * 0.5, mark(t * 2, sa + ca, pat.length) > (pat === 'merle' ? 0.55 : 0.75) ? 1 : 0);
      case 'brindle': case 'tabby': return mix3(belly * 0.6, Math.sin((part === 'torso' ? t * 40 : part === 'tail' ? t * 24 : t * 18) + sa * 3) > 0.35 ? (pat === 'tabby' ? 0.9 : 0.55) * (1 - belly * 0.7) : 0);
      case 'sable': return mix3(belly * 0.7, up * 0.8);
      case 'blaze': return mix3(Math.max(belly * 0.8, part === 'leg' ? sstep(0.65, 0.8, t) : 0, part === 'head' ? sstep(0.5, 0.75, t) * sstep(-0.1, 0.4, Math.abs(ca) < 0.3 ? 1 : 0) : 0), 0);
      case 'tuxedo': return mix3(Math.max(sstep(0, -0.6, sa) * (part === 'torso' ? sstep(0.4, 0.75, t) : 0), part === 'leg' ? sstep(0.7, 0.85, t) : 0, part === 'head' ? sstep(0.75, 0.9, t) * sstep(0, -0.5, sa) : 0), 0);
      case 'points': return mix3(belly * 0.4, part === 'leg' ? sstep(0.5, 0.8, t) : part === 'tail' ? sstep(0.2, 0.6, t) : part === 'head' ? sstep(0.65, 0.9, t) : part === 'ear' ? 1 : 0);
      default: return mix3(belly * 0.35, 0);
    }
  };
  const spineSkin = z => { const S = [['hips', zh], ['spine_1', zh + (zf - zh) * 0.33], ['spine_2', zh + (zf - zh) * 0.66], ['spine_3', zf]]; if (z <= S[0][1]) return [[BI.hips, 1]]; for (let i = 0; i < 3; i++) { const [n0, z0] = S[i], [n1, z1] = S[i + 1]; if (z <= z1) { const u = (z - z0) / (z1 - z0); return [[BI[n0], 1 - u], [BI[n1], u]]; } } return [[BI.spine_3, 1]]; };

  // ---- torso: a deep chest, a tuck-up toward the loin (most on a greyhound)
  md.with({ skin: p => spineSkin(p[2]), paint: ({ t = 0, sa = 0, ca = 0 }) => ({ paint: coatAt('torso', t, sa, ca) }) }, () => loft(md, {
    rings: R(26), segs: R(22), uScale: 3, vScale: 3,
    path: t => [0, legH + rh + rh * 0.12 * Math.sin(Math.PI * t) * (cat ? 1.6 : 0.4), -L / 2 + L * t],
    radius: (t, a) => {
      const e = Math.pow(Math.sin(Math.PI * (0.04 + 0.92 * t)), 0.45), sa = Math.sin(a);
      const chest = 1 + (T.chest - 1) * sstep(0.35, 0.8, t), tuck = T.tuck ? 1 - 0.35 * sstep(0.55, 0.25, t) * sstep(0.1, 0.3, t) : 1;
      let r1 = rh * e * (sa < 0 ? chest * tuck : 1);
      if (T.ruff && t > 0.75 && sa > -0.5) r1 += fl * 1.4 * sstep(0.75, 0.95, t);
      return [rw * e * (0.9 + 0.1 * t) + fl * e, r1 + fl * e * (T.shaggy ? 1.3 : 1)];
    },
  }));
  // ---- neck
  md.with({ skin: (p, { t = 0 }) => t < 0.3 ? [[BI.spine_3, 1 - t / 0.3], [BI.neck, t / 0.3]] : t > 0.85 ? [[BI.neck, (1 - t) / 0.15], [BI.head, 1 - (1 - t) / 0.15]] : [[BI.neck, 1]], paint: ({ t = 0, sa = 0, ca = 0 }) => ({ paint: coatAt('torso', 0.85 + t * 0.15, sa, ca) }) }, () => loft(md, {
    rings: R(10), segs: R(14), capEnd: false, path: bez([0, legH + rh * 1.15, zf - rh * 0.1], nb, [0, hb[1] - hr * 0.3, hb[2] - hr * 0.6]),
    radius: t => { const r = rh * (0.85 - 0.25 * t) + fl * (T.ruff ? 2 : 1) * (1 - t * 0.5); return [r * 0.9, r]; },
  }));
  // ---- head: skull and snout (a cat's is round with a short muzzle; a greyhound's long)
  const sn = hr * T.snout, sk = hb;
  md.with({ skin: () => [[BI.head, 1]], paint: ({ t = 0, sa = 0, ca = 0 }) => ({ paint: coatAt('head', t, sa, ca) }) }, () => loft(md, {
    rings: R(16), segs: R(16), uScale: 1.5, vScale: 1.5,
    path: t => [0, sk[1] - hr * 0.25 * sstep(0.45, 1, t), sk[2] - hr * 0.9 + (hr * 1.8 + sn) * t],
    radius: (t, a) => {
      const sa = Math.sin(a), u = (hr * 1.8 + sn) * t;   // metres from the back of the skull
      const skull = Math.sqrt(Math.max(0, 1 - ((u - hr) / hr) ** 2)), muz = u > hr * 1.2 ? (cat ? 0.55 : 0.5) * (1 - 0.35 * (u - hr * 1.2) / Math.max(1e-6, sn)) : 0;
      let r = Math.max(skull * (cat ? 1.05 : 0.95), muz) * hr + 0.002;
      if (t > 0.97) r *= (1 - t) / 0.03;
      const jowl = T.jowls && sa < 0 && u > hr ? 1.25 : 1, beard = T.beard && sa < 0 && u > hr ? 1.3 : 1;
      return [r * (cat ? 1.12 : 0.95) * (T.snout < 0.5 ? 1.1 : 1), r * jowl * beard * (sa > 0 && u > hr * 1.1 ? (cat ? 0.75 : 0.85) : 1)];
    },
  }));
  const snoutTip = [0, sk[1] - hr * 0.2, sk[2] + hr * 0.9 + sn];
  md.with({ skin: () => [[BI.head, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: NOSE }) }, () => oval(md, [0, snoutTip[1] + hr * 0.08, snoutTip[2] - hr * 0.05], [hr * (cat ? 0.12 : 0.2), hr * (cat ? 0.09 : 0.14), hr * 0.12], { rings: R(5), segs: R(8) }));
  for (const s of [1, -1]) {
    const ex = s * hr * (cat ? 0.48 : 0.42), ey = sk[1] + hr * 0.15, ez = sk[2] + hr * (cat ? 0.62 : 0.55);
    md.with({ skin: () => [[BI.head, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: EYE }) }, () => oval(md, [ex, ey, ez], [hr * (cat ? 0.2 : 0.13), hr * (cat ? 0.2 : 0.13), hr * 0.1], { rings: R(6), segs: R(8) }));
    md.with({ skin: () => [[BI.head, 1]], paint: () => ({ paint: [0, 0, 0, 1], col: PUPIL }) }, () => oval(md, [ex * 1.04, ey, ez + hr * 0.06], [hr * (cat ? 0.05 : 0.08), hr * (cat ? 0.15 : 0.08), hr * 0.05], { rings: 4, segs: 6 }));
    // ears
    const big = T.bigEars ? 1.35 : 1, base = [s * hr * 0.55, sk[1] + hr * 0.6, sk[2] - hr * 0.1];
    const E = {
      prick: { dir: [s * 0.25, 1, -0.1], len: hr * 1.0 * big, w: hr * 0.55 * big },
      cat: { dir: [s * 0.35, 1, 0.05], len: hr * 0.75 * big, w: hr * 0.6 * big },
      tuft: { dir: [s * 0.3, 1, 0], len: hr * 0.9, w: hr * 0.55 },
      fold: { dir: [s * 0.45, 0.6, 0.65], len: hr * 0.75, w: hr * 0.55 },
      rose: { dir: [s * 0.9, 0.3, -0.6], len: hr * 0.6, w: hr * 0.4 },
      drop: { dir: [s * 0.35, -1, 0.05], len: hr * (T.longEars ? 1.5 : 1.05), w: hr * 0.7, from: [s * hr * 0.78, sk[1] + hr * 0.35, sk[2] - hr * 0.05] },
    }[T.ears];
    md.with({ skin: () => [[BI.head, 1]], paint: ({ face }) => ({ paint: face > 0 && (T.ears === 'cat' || T.ears === 'prick' || T.ears === 'tuft') ? [0.3, 0.7, 0, 0] : coatAt('ear', 1, 0.5, 0) }) },
      () => blade(md, { root: E.from || base, dir: E.dir, normal: [s, 0, 0.4], length: E.len, width: u => E.w * (T.ears === 'drop' ? Math.sin(Math.PI * Math.min(1, 0.25 + u * 0.8)) : 1 - u * 0.95), rings: R(4), cols: 2, thickness: hr * 0.08, ridge: T.ears === 'drop' ? 0.3 : -0.2 }));
  }
  // ---- legs: shoulder / thigh down through the elbow / hock to the paw
  for (const [key, s, fore] of [['fl', 1, true], ['fr', -1, true], ['bl', 1, false], ['br', -1, false]]) {
    const b1 = BI[`leg_${key}_1`], b2 = BI[`leg_${key}_2`], b3 = BI[`leg_${key}_3`];
    const P = bones.filter(b => b[0].startsWith(`leg_${key}_`)).map(b => b[2]);
    const top = [P[0][0] * 0.6, legH + rh * 1.2, P[0][2] + (fore ? 0 : rh * 0.15)];
    const tK = 0.5, tA = 0.75, thick = rh * (fore ? 0.42 : 0.55) * (T.wid / 0.75) ** 0.5 + fl * 0.6;
    const pts = [top, P[0], P[1], P[2], [P[2][0], Math.max(h * 0.03, thick * 0.42 + 0.004), P[2][2] + h * 0.03]];   // (the end ring stays above the ground)
    const path = t => { const n = pts.length - 1, f = Math.min(n - 1e-6, t * n), i = Math.floor(f), u = f - i; const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)]; return [0, 1, 2].map(k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u)); };
    // (tK, tA, thick above)
    md.with({
      skin: (p, { t = 0 }) => { const w2 = sstep(tK - 0.08, tK + 0.06, t), w3 = sstep(tA - 0.05, tA + 0.05, t), w0 = sstep(0.28, 0.08, t); return [[fore ? BI.spine_3 : BI.hips, w0], [b1, (1 - w2) * (1 - w0)], [b2, w2 * (1 - w3)], [b3, w3]]; },
      paint: ({ t = 0, sa = 0, ca = 0 }) => ({ paint: coatAt('leg', t, sa, ca) }),
    }, () => loft(md, { rings: R(18), segs: R(10), capStart: true, path, radius: t => { const r = t < tK ? thick * (1 - 0.45 * sstep(0.1, tK, t)) : thick * (0.5 - 0.08 * sstep(tK, 1, t)); return [r * 0.85, r * (t < 0.3 ? 1.2 : 1)]; } }));
    md.with({ skin: () => [[b3, 1]], paint: ({ sa = 0 }) => ({ paint: coatAt('leg', 1, sa, 0) }) }, () => oval(md, [P[2][0], h * 0.035, P[2][2] + h * 0.04], [thick * 0.62, h * 0.04, thick * 0.85], { rings: R(6), segs: R(10) }));
  }
  // ---- tail
  const tailSkin = t => { const f = Math.min(3, t * 4), i = Math.floor(f), u = f - i; return i >= 3 ? [[BI.tail_4, 1]] : [[BI['tail_' + (i + 1)], 1 - u], [BI['tail_' + (i + 2)], u]]; };
  if (T.tail !== 'bob' || true) md.with({ skin: (p, { t = 0 }) => tailSkin(t), paint: ({ t = 0, sa = 0, ca = 0 }) => ({ paint: coatAt('tail', t, sa, ca) }) }, () => loft(md, {
    rings: R(14), segs: R(10), capEnd: true, path: tailCurve,
    radius: t => { const base = rh * ({ otter: 0.42, plume: 0.3, curl: 0.3, cat: 0.2, whip: 0.15 }[T.tail] || 0.22); const r = base * (1 - 0.7 * t) + (T.tail === 'plume' || T.plumeTail || T.tail === 'curl' ? fl * 2.2 * Math.sin(Math.PI * Math.min(1, t * 1.1)) : fl * 0.6) + 0.003; return [r, r]; },
  }));
  const arrays = md.finish({ shadeTop: 1.12, shadeBottom: 0.7, crease: 0.12 }).arrays();
  return { arrays, bones, colors, triangles: arrays.triangles, hip: legH + rh, h, type: spec.type || Object.keys(PET_TYPES[species])[0], species, label: T.label };
}
