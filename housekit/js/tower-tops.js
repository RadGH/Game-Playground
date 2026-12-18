// House Kit — WEAPON TOPS for grid towers (Crownmarch R9, 2026-12-18; any strategy or defence game): fifteen tops a tower
// can carry, each readable at a glance from a strategy camera — gatling, machine gun, whirlwind, casemate cannon, rocket
// pods, laser, three hero-stopping emitter dishes (implosion, concussion, concussion2), three lightning coils and three
// anti-air launchers. Pure (no three.js): parts on the kit's one atlas, in the top's own frame — the platform's middle at
// the origin, y up, aiming along +z (a game turns a head with rotation.y = atan2(dx, dz) toward a target dx, dz).
//
//   towerTop(top)        → { base, head, pivot, muzzle, h, r }   base = the fixed mount, head = what turns (empty for the
//                           coils), pivot = [x, y, z] the head turns about (its parts are relative to it), muzzle = where
//                           shots leave (head frame), h = height over the platform, r = reach from the middle
//   TOWER_TOPS           → the fifteen ids
//   placeTop(parts, at, y, yaw, scale) → the parts moved to a tower: scaled (grids draw tops at 1.5), turned by yaw about +y,
//                           standing at (at[0], y, at[1])
// js/castle.js describeGridFort draws a top on any grid tower: towers: [[i, j, style, top, yaw]] (README "Crownmarch R9").
import { lateKit, coil } from './late.js';
import { r3 } from './pen.js';

const PI = Math.PI, TAU = PI * 2;
const GUN = '#5a6068', DARK = '#2e3238', STEEL = '#9aa2aa', OLIVE = '#7a8068', PLATE = '#8a9098';

/** a barrel cluster of n barrels round an axis along +z (from z0 to z1 at height y), radius rr apart */
function cluster(k, n, rr, rad, y, z0, z1, tag) {
  for (let i = 0; i < n; i++) { const a = i / n * TAU; k.rod('steel', DARK, [Math.cos(a) * rr, y + Math.sin(a) * rr, z0], [Math.cos(a) * rr, y + Math.sin(a) * rr, z1], rad, tag, 6); }
}
/** a mount ring the head turns on */
function ring(k, r, h, tint = GUN) { k.cyl('steel', tint, r, r * 1.08, h, 0, h / 2, 0, 'turret ring', { n: 12 }); }

const TOPS = {
  /** a rotary gun: a squat housing on a ring, six barrels round a spindle, an ammo drum on its side */
  gatling(k, head) {
    ring(k, 0.95, 0.35);
    head.box('steel', GUN, 1.1, 0.8, 1.3, 0, 0.45, -0.1, 'gun housing');
    head.box('steel', DARK, 1.16, 0.14, 1.36, 0, 0.88, -0.1, 'gun housing');
    head.cyl('steel', OLIVE, 0.36, 0.36, 0.55, 0.75, 0.5, -0.2, 'ammo drum', { n: 10, r: [0, 0, PI / 2] });
    head.cyl('steel', DARK, 0.3, 0.3, 0.35, 0, 0.5, 0.72, 'barrel clamp', { n: 10, r: [PI / 2, 0, 0] });
    cluster(head, 6, 0.17, 0.065, 0.5, 0.6, 2.3, 'gatling barrel');
    head.cyl('steel', DARK, 0.3, 0.3, 0.12, 0, 0.5, 1.9, 'barrel clamp', { n: 10, r: [PI / 2, 0, 0] });
    return { muzzle: [0, 0.5, 2.3], h: 1.3 };
  },
  /** a pintle machine gun: a post, twin barrels on a cradle, a slanted shield plate with a sight slot, an ammo box */
  machinegun(k, head) {
    k.cyl('steel', GUN, 0.5, 0.6, 0.25, 0, 0.125, 0, 'gun base', { n: 10 });
    head.cyl('steel', GUN, 0.12, 0.12, 0.8, 0, 0.4, 0, 'pintle', { n: 6 });
    head.box('steel', DARK, 0.5, 0.3, 0.9, 0, 0.92, 0.05, 'gun body');
    for (const sx of [-0.1, 0.1]) head.rod('steel', DARK, [sx, 0.95, 0.4], [sx, 0.95, 1.7], 0.045, 'gun barrel', 5);
    head.box('steel', PLATE, 1.4, 0.95, 0.08, 0, 0.95, 0.62, 'gun shield', { r: [-0.2, 0, 0] });
    head.box('steel', DARK, 0.34, 0.1, 0.1, 0, 1.05, 0.58, 'shield slot', { r: [-0.2, 0, 0] });
    head.box('steel', OLIVE, 0.36, 0.3, 0.5, 0.42, 0.75, -0.15, 'ammo box');
    head.box('steel', DARK, 0.2, 0.36, 0.08, 0, 0.62, -0.5, 'gun grip');
    return { muzzle: [0, 0.95, 1.7], h: 1.45 };
  },
  /** a future turret: a dome on a drum with a glowing band, a block of six short barrels, fins */
  whirlwind(k, head) {
    k.cyl('steel', '#3a4048', 1.05, 1.15, 0.4, 0, 0.2, 0, 'turret drum', { n: 14 });
    k.torus('glow', '#7ce8ff', 1.07, 0.06, 0, 0.36, 0, 'turret glow', { n: 14, seg: 3 });
    head.sphere('steel', '#c8ccd2', 0.9, 0, 0.4, 0, 'turret dome', { half: true, n: 14, rings: 4 });
    head.box('steel', '#3a4048', 1.0, 0.62, 0.5, 0, 0.75, 0.72, 'barrel block');
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) head.cyl('steel', DARK, 0.085, 0.085, 0.9, -0.3 + i * 0.3, 0.6 + j * 0.3, 1.3, 'whirlwind barrel', { n: 6, r: [PI / 2, 0, 0] });
    head.box('glow', '#7ce8ff', 0.9, 0.06, 0.04, 0, 0.98, 0.98, 'barrel glow');
    for (const sx of [-1, 1]) head.box('steel', '#3a4048', 0.08, 0.5, 0.7, sx * 0.7, 0.75, -0.35, 'fin');
    return { muzzle: [0, 0.75, 1.75], h: 1.35 };
  },
  /** a casemate cannon: an armoured box, its front sloped back, one thick barrel through a mantlet, a muzzle brake */
  cannon(k, head) {
    ring(k, 1.05, 0.3, '#4a5058');
    head.profile('steel', PLATE, [[-0.9, 0.3], [0.85, 0.3], [0.85, 0.75], [0.35, 1.3], [-0.9, 1.3]], 1.7, 0, 0, 0, 'z', 'casemate', { top: ['steel', '#7c848c'] });
    head.box('steel', DARK, 0.62, 0.5, 0.3, 0, 0.82, 0.86, 'mantlet', { r: [-0.6, 0, 0] });
    head.cyl('steel', GUN, 0.17, 0.21, 2.3, 0, 0.84, 2.0, 'cannon barrel', { n: 10, r: [PI / 2, 0, 0] });
    head.box('steel', DARK, 0.5, 0.36, 0.36, 0, 0.84, 3.1, 'muzzle brake');
    head.box('steel', DARK, 0.5, 0.2, 0.5, -0.4, 1.4, -0.5, 'hatch');
    return { muzzle: [0, 0.84, 3.3], h: 1.45 };
  },
  /** missile pods: two boxy pods either side of a post, each with six tube mouths and red missile noses, tipped up */
  rocket(k, head) {
    ring(k, 0.8, 0.3);
    head.box('steel', GUN, 0.4, 0.9, 0.6, 0, 0.75, 0, 'pod mount');
    head.box('steel', DARK, 1.9, 0.14, 0.3, 0, 1.05, 0, 'pod axle');
    for (const sx of [-1, 1]) {
      const x = sx * 0.72, tilt = -0.25;
      head.box('steel', OLIVE, 0.62, 0.74, 1.4, x, 1.05, 0.1, 'missile pod', { r: [tilt, 0, 0] });
      for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
        const lx = x - 0.15 + i * 0.3, ly = 0.83 + j * 0.22, lz = 0.81;
        const y = 1.05 + (ly - 1.05) * Math.cos(tilt) + (lz - 0.1) * -Math.sin(tilt), z = 0.1 + (lz - 0.1) * Math.cos(tilt) + (ly - 1.05) * Math.sin(tilt);
        head.cyl('steel', DARK, 0.1, 0.1, 0.06, lx, y, z, 'pod tube', { n: 8, r: [PI / 2 + tilt, 0, 0] });
        if ((i + j) % 2 === 0) head.cone('steel', '#c8483e', 0.085, 0.2, lx, y - 0.02 * 0, z + 0.06, 'missile nose', { n: 6, r: [PI / 2 + tilt, 0, 0] });
      }
    }
    return { muzzle: [0, 1.2, 0.9], h: 1.6 };
  },
  /** a laser: a pedestal, a long tapering tube with cooling fins, a big glowing lens, a power box behind */
  laser(k, head) {
    k.cyl('steel', '#3a4048', 0.7, 0.85, 0.3, 0, 0.15, 0, 'laser base', { n: 12 });
    head.box('steel', '#3a4048', 0.45, 0.6, 0.45, 0, 0.6, 0, 'laser yoke');
    head.cyl('steel', '#d4d8de', 0.28, 0.42, 2.0, 0, 1.0, 0.45, 'laser tube', { n: 12, r: [PI / 2, 0, 0] });
    for (const z of [-0.15, 0.2, 0.55]) head.cyl('steel', '#5a6068', 0.55, 0.55, 0.06, 0, 1.0, z, 'cooling fin', { n: 12, r: [PI / 2, 0, 0] });
    head.cyl('steel', '#3a4048', 0.38, 0.38, 0.14, 0, 1.0, 1.45, 'lens ring', { n: 12, r: [PI / 2, 0, 0] });
    head.cyl('glow', '#7cf4ff', 0.3, 0.3, 0.08, 0, 1.0, 1.53, 'laser lens', { n: 12, r: [PI / 2, 0, 0] });
    head.box('steel', '#3a4048', 0.6, 0.5, 0.5, 0, 1.0, -0.8, 'power box');
    head.box('glow', '#7cf4ff', 0.05, 0.05, 1.3, 0.3, 1.2, 0.2, 'laser conduit');
    return { muzzle: [0, 1.0, 1.6], h: 1.45 };
  },
  implosion: (k, head) => dish(k, head, 0.8, '#b07cff', 0, false),
  concussion: (k, head) => dish(k, head, 1.05, '#ffb35a', 2, false),
  concussion2: (k, head) => dish(k, head, 1.3, '#ffcf5a', 3, true),
  coil1: k => { coil(k, 0, 0, 0, 2.0, 0.28, 0.6, '#a8d8ff', 'coil'); return { muzzle: [0, 2.85, 0], h: 3.0 }; },
  coil2: k => { coil(k, 0, 0, 0, 2.8, 0.34, 0.78, '#a8d8ff', 'coil'); k.torus('steel', '#c8ccd2', 0.55, 0.12, 0, 1.9, 0, 'coil torus', { n: 14, seg: 5 }); return { muzzle: [0, 3.9, 0], h: 4.1 }; },
  coil3: k => {
    coil(k, 0, 0, 0, 3.6, 0.4, 0.98, '#c4e6ff', 'coil');
    for (const y of [1.6, 2.7]) k.torus('steel', '#c8ccd2', y < 2 ? 0.75 : 0.65, 0.14, 0, y, 0, 'coil torus', { n: 14, seg: 5 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; k.rod('steel', '#8a5a2a', [Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95], [Math.cos(a) * 0.45, 1.2, Math.sin(a) * 0.45], 0.06, 'coil strut', 5); }
    return { muzzle: [0, 5.0, 0], h: 5.2 };
  },
  flak1: (k, head) => flak(k, head, 2, false),
  flak2: (k, head) => flak(k, head, 4, false),
  flak3: (k, head) => flak(k, head, 4, true),
};

/** an emitter dish facing +z and up: a post, the dish, a spike with a glowing ball; prongs round it; the biggest has a ring */
function dish(k, head, R, glow, prongs, outer) {
  k.cyl('steel', '#3a4048', 0.6 + R * 0.2, 0.7 + R * 0.2, 0.3, 0, 0.15, 0, 'emitter base', { n: 12 });
  head.cyl('steel', '#3a4048', 0.14, 0.18, 0.7, 0, 0.6, 0, 'emitter post', { n: 8 });
  const tilt = 0.55, cy = 0.95 + R * 0.35, a = PI / 2 - tilt;              // the dish's axis: +z tipped up by tilt
  const ax = [0, Math.sin(tilt), Math.cos(tilt)];
  head.cyl('steel', '#d8dce2', R, 0.16, R * 0.38, 0, cy, 0, 'emitter dish', { n: 14, r: [a, 0, 0] });
  head.torus('steel', '#5a6068', R, 0.05, 0, cy + ax[1] * R * 0.19, ax[2] * R * 0.19, 'dish rim', { n: 14, seg: 3, r: [a, 0, 0] });
  const tip = [0, cy + ax[1] * R * 1.05, ax[2] * R * 1.05];
  head.rod('steel', '#5a6068', [0, cy, 0], tip, 0.05, 'emitter spike', 5);
  head.sphere('glow', glow, 0.12 + R * 0.12, tip[0], tip[1], tip[2], 'emitter ball', { n: 8, rings: 4 });
  for (let i = 0; i < prongs; i++) {
    const b = i / prongs * TAU + PI / 2, ux = Math.cos(b), uy = Math.sin(b) * Math.cos(tilt), uz = -Math.sin(b) * Math.sin(tilt);
    const from = [ux * R * 0.85, cy + uy * R * 0.85 + ax[1] * R * 0.2, uz * R * 0.85 + ax[2] * R * 0.2];
    head.rod('steel', '#5a6068', from, [tip[0] + ux * 0.2, tip[1] + uy * 0.2, tip[2] + uz * 0.2], 0.04, 'emitter prong', 5);
  }
  if (outer) head.torus('glow', glow, R * 0.6, 0.05, 0, cy + ax[1] * R * 0.55, ax[2] * R * 0.55, 'emitter halo', { n: 14, seg: 3, r: [a, 0, 0] });
  return { muzzle: tip, h: tip[1] + 0.3 };
}

/** an anti-air mount: n barrels pitched steeply up between two side plates on a ring; the biggest carries a radar dish */
function flak(k, head, n, radar) {
  const big = n > 2;
  ring(k, big ? 1.1 : 0.9, 0.3, '#4a5058');
  head.box('steel', OLIVE, big ? 1.5 : 1.15, 0.3, 1.2, 0, 0.45, -0.1, 'flak deck');
  for (const sx of [-1, 1]) head.box('steel', OLIVE, 0.12, 1.0, 1.0, sx * (big ? 0.62 : 0.5), 1.0, -0.05, 'flak plate');
  const pitch = 0.95, piv = [0, 1.05, 0], L = big ? 2.4 : 2.0, d = [0, Math.sin(pitch), Math.cos(pitch)];
  head.box('steel', GUN, big ? 0.95 : 0.7, 0.5, 0.7, 0, 1.05, 0.05, 'flak cradle', { r: [-pitch * 0.5, 0, 0] });
  const xs = n === 2 ? [-0.16, 0.16] : [-0.33, -0.11, 0.11, 0.33];
  for (const x of xs) {
    const a = [x, piv[1], piv[2]], b = [x, piv[1] + d[1] * L, piv[2] + d[2] * L];
    head.rod('steel', DARK, a, b, 0.06, 'flak barrel', 6);
    head.rod('steel', DARK, [x, piv[1] + d[1] * (L - 0.35), piv[2] + d[2] * (L - 0.35)], b, 0.09, 'flak flash hider', 6);
  }
  head.box('steel', DARK, 0.3, 0.4, 0.3, big ? 0.85 : 0.7, 0.85, -0.4, 'gunner seat');
  if (radar) {
    head.cyl('steel', GUN, 0.05, 0.05, 1.3, -0.7, 1.25, -0.55, 'radar mast', { n: 5 });
    head.box('steel', '#d8dce2', 1.1, 0.4, 0.06, -0.7, 2.0, -0.55, 'radar dish', { r: [-0.3, 0.4, 0] });
    head.box('glow', '#ff4a3a', 0.12, 0.12, 0.12, -0.7, 2.28, -0.55, 'radar light');
  }
  return { muzzle: [0, piv[1] + d[1] * L, d[2] * L], h: r3(Math.max(radar ? 2.4 : 0, piv[1] + d[1] * L + 0.1)) };
}

export const TOWER_TOPS = Object.freeze(Object.keys(TOPS));
const CACHE = new Map();

/** One top in its own frame: base (fixed) + head (turns about pivot; its parts relative to the pivot), muzzle, height, reach. */
export function towerTop(top) {
  if (!TOPS[top]) throw new Error(`housekit: no tower top "${top}" (${TOWER_TOPS.join(' / ')})`);
  if (CACHE.has(top)) return CACHE.get(top);
  const k = lateKit(), head = lateKit();
  const info = TOPS[top](k, head) || {};
  // the head's pivot: the middle of its mount (y = its lowest part's foot): its parts are made relative to it
  const pivot = [0, head.parts.length ? 0 : 0, 0];
  let reach = 0;
  for (const p of [...k.parts, ...head.parts]) if (p.p) reach = Math.max(reach, Math.hypot(p.p[0], p.p[2]) + Math.max(p.w || 0, p.d || 0, (p.rb || 0) * 2, (p.R || 0) + (p.rad || 0), p.rad || 0) / 2);
  const out = { top, base: k.parts, head: head.parts, pivot, muzzle: info.muzzle || [0, info.h || 1, 0], h: r3(info.h || 1.5), r: r3(Math.min(1.9, reach)) };
  CACHE.set(top, out);
  return out;
}

/** parts (a top's frame) → turned by yaw about +y and set at (at[0], y, at[1]) (world). Rotations compose exactly: the
 *  kit's turn is three's rotation.y (the part's own euler is YXZ, so a turn about +y adds to its y angle). */
export function placeTop(parts, at, y, yaw = 0, k = 1) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return parts.map(o => {
    if (o.s === 'tri') return { ...o, pts: o.pts.map(([x, py, z]) => [r3(at[0] + k * (x * c + z * s)), r3(y + k * py), r3(at[1] + k * (-x * s + z * c))]) };
    const [x, py, z] = o.p, r = o.r || [0, 0, 0], sc = o.sc || [1, 1, 1];
    return { ...o, p: [r3(at[0] + k * (x * c + z * s)), r3(y + k * py), r3(at[1] + k * (-x * s + z * c))], r: [r[0], r3(r[1] + yaw), r[2]], ...(k !== 1 ? { sc: sc.map(v => r3(v * k)) } : {}) };
  });
}
