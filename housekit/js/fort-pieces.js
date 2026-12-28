// House Kit — fort and guild-town pieces (2026-12-28, Far Wilds C5; reusable by any game): what stands in front of a
// combat hall (a straw training dummy, a weapon rack, an archery target) and a travelling merchant's covered wagon a
// game parks on a road as a shop. Pure (no three.js); colliders from the same numbers as the parts
// (tests/trades.test.mjs: colliders = drawn). Merged into TRADE_PROPS by js/trades.js, so `hk.build({ props })`,
// `describeProp`, `tradePropBoxes`, `hk.names().props` and the review page take them.
//
//   training-dummy   a straw dummy on a post with a crossbar for arms, a sack head, on crossed plank feet (1.3 × 0.95 m, 1.9 m)
//   weapon-rack      a wooden rack: two uprights, a top rail with pegs, a foot rail; swords, a spear, an axe and a mace
//                    leaning in it (2.0 × 0.7 m)
//   archery-target   a round straw butt with painted rings on a three-legged stand (1.4 × 1.25 m, 1.9 m)
//   merchant-wagon   a covered trader's wagon: four iron-shod wheels, a canvas hood over hoops, crates, sacks and a
//                    barrel in the back, a lantern on a hook pole, a counter folded down on its −z side with goods on it,
//                    the draw shaft at −x. 5.0 m long (with the shaft) × 2.2 m wide, 2.7 m tall. Knob: colour (the canvas).
//
// Every piece: origin on the ground, −z = the side you walk up to (the wagon's counter side). Sizes against a 1.8 m person.
import { r3, W_TINT, W_DARK, pen } from './pen.js';

const IRON = '#3a3a3e', STRAW = '#e8d090', SACK = '#d8c8a0';

export const FORT_PIECES = {
  /** A straw training dummy: a post on crossed plank feet, a crossbar for arms, a bound straw body and a sack head. */
  'training-dummy'(r) {
    const k = pen();
    for (const yaw of [0, Math.PI / 2]) k.box('planks', '#b89870', 0.9, 0.1, 0.16, 0, 0.05, 0, 'dummy foot', { r: [0, r3(yaw), 0] });
    k.box('timber', W_DARK, 0.12, 1.75, 0.12, 0, 0.1 + 0.875, 0, 'dummy post');
    k.cyl('thatch', STRAW, 0.3, 0.34, 0.75, 0, 1.2, 0, 'dummy body', { n: 9 });
    for (const y of [0.92, 1.2, 1.48]) k.cyl('cloth', '#8a6a48', 0.35, 0.35, 0.05, 0, y, 0, 'dummy rope', { n: 9 });
    k.box('timber', W_TINT, 1.2, 0.1, 0.1, 0, 1.42, 0, 'dummy arms');
    for (const sx of [-1, 1]) k.blob('thatch', STRAW, 0.1, sx * 0.56, 1.42, 0, 'dummy hand', { sc: [1, 1.2, 1] });
    k.blob('cloth', SACK, 0.2, 0, 1.75, 0, 'dummy head', { sc: [1, 1.05, 1] });
    k.box('cloth', '#8a6a48', 0.42, 0.04, 0.42, 0, 1.6, 0, 'dummy rope');
    k.solid(0, 0, 1.3, 0.95, 1.89);
    void r;
    return k;
  },
  /** A weapon rack: two uprights on a foot rail, a top rail with pegs; two swords, a spear, an axe and a mace lean in it. */
  'weapon-rack'(r) {
    const k = pen(), W = 1.8, H = 1.5;
    for (const sx of [-1, 1]) {
      k.box('timber', W_DARK, 0.12, H, 0.12, sx * W / 2, H / 2, 0.15, 'rack upright');
      k.box('timber', W_DARK, 0.14, 0.1, 0.62, sx * W / 2, 0.05, 0.05, 'rack foot');
    }
    k.box('timber', W_TINT, W + 0.12, 0.1, 0.1, 0, H - 0.1, 0.15, 'rack rail');
    k.box('planks', '#b89870', W + 0.12, 0.08, 0.36, 0, 0.12, 0, 'rack shelf');
    for (let i = 0; i < 5; i++) k.box('timber', W_DARK, 0.04, 0.04, 0.16, -0.72 + i * 0.36, H - 0.1, 0.05, 'rack peg');
    // the weapons lean from the foot shelf (front, z −0.1) to the top rail (z 0.12)
    const lean = (x, top, w, d) => { k.beam([x, 0.16, -0.12], [x, top, 0.1], w, d, 'iron', '#d8dce0', 'blade'); };
    // two swords: blade, a cross guard, a leather grip, a pommel
    for (const x of [-0.72, -0.36]) {
      lean(x, 1.12, 0.07, 0.02);
      k.box('iron', '#a8a8ac', 0.26, 0.05, 0.05, x, 1.16, 0.11, 'sword guard');
      k.box('hide', '#6a4a30', 0.045, 0.22, 0.045, x, 1.3, 0.12, 'sword grip');
      k.blob('iron', '#a8a8ac', 0.04, x, 1.43, 0.12, 'sword pommel');
    }
    // a spear: a long shaft with an iron head
    k.rod([0.02, 0.16, -0.12], [0.06, 2.0, 0.16], 0.025, 'timber', '#b89060', 'spear shaft');
    k.cone('iron', '#d0d4d8', 0.05, 0.24, 0.065, 2.1, 0.17, 'spear head', { n: 6 });
    // an axe: a haft, a wedge head at the top
    k.rod([0.38, 0.16, -0.12], [0.38, 1.2, 0.1], 0.03, 'timber', '#a88050', 'axe haft');
    k.box('iron', '#b8bcc0', 0.06, 0.2, 0.22, 0.38, 1.14, 0.0, 'axe head');
    // a mace: a haft, a round flanged head
    k.rod([0.72, 0.16, -0.12], [0.72, 1.05, 0.1], 0.03, 'timber', '#a88050', 'mace haft');
    k.blob('iron', '#8a8a90', 0.1, 0.72, 1.08, 0.1, 'mace head');
    k.solid(0, 0.03, 2.0, 0.7, 2.22);
    void r;
    return k;
  },
  /** An archery target: a round straw butt with painted rings (white, black, blue, red, gold) on a three-legged stand. */
  'archery-target'(r) {
    const k = pen(), R = 0.6, cy = 1.2, z0 = 0;
    // the stand: two front legs splayed, one back leg, a cross bar the butt sits on
    for (const sx of [-1, 1]) k.rod([sx * 0.62, 0, -0.18], [sx * 0.3, 1.25, 0.1], 0.04, 'timber', W_DARK, 'target leg');
    k.rod([0, 0, 0.62], [0, 1.4, 0.16], 0.04, 'timber', W_DARK, 'target leg');
    k.box('timber', W_TINT, 1.1, 0.08, 0.1, 0, 0.6, -0.05, 'target bar');
    // the butt (its face looks along −z) and the rings painted on it
    k.cyl('thatch', STRAW, R, R, 0.3, 0, cy, z0, 'target butt', { n: 16, r: [r3(Math.PI / 2), 0, 0] });
    [[0.56, '#f4f0e8'], [0.45, '#3a3a3e'], [0.34, '#3f6faa'], [0.23, '#c03a30'], [0.11, '#e8c040']].forEach(([rad, t], i) =>
      k.cyl('paint', t, rad, rad, 0.02, 0, cy, z0 - 0.16 - i * 0.006, 'target ring', { n: 16, r: [r3(Math.PI / 2), 0, 0] }));
    // two arrows stuck in it
    for (const [x, y] of [[0.12, 0.08], [-0.2, -0.15]]) k.rod([x, cy + y, -0.16], [x - 0.04, cy + y + 0.03, -0.45], 0.012, 'timber', '#c8a070', 'arrow', 4);
    k.solid(0, 0.1, 1.4, 1.2, 1.81);
    void r;
    return k;
  },
  /** A travelling merchant's covered wagon (a shop on a road): a plank bed on four iron-shod wheels, a canvas hood over
   *  hoops, crates, sacks and a barrel in the back, a lantern on a hook pole at the front corner, a counter folded down
   *  on the −z side on two chains with goods on it, the draw shaft and its bar at −x. Knob: colour (the canvas). */
  'merchant-wagon'(r, p = {}) {
    const k = pen(), oak = '#9a7650', dark = '#6a4e34', canvas = p.colour || '#e8dcc0';
    const bl = 3.6, bw = 1.7, bedY = 0.95, x0 = -bl / 2;
    k.box('planks', oak, bl, 0.12, bw, 0, bedY, 0, 'wagon bed');
    for (const sz of [-1, 1]) k.box('planks', oak, bl, 0.45, 0.08, 0, bedY + 0.28, sz * (bw / 2 - 0.04), 'wagon side');
    for (const sx of [-1, 1]) k.box('planks', dark, 0.08, 0.45, bw, sx * (bl / 2 - 0.04), bedY + 0.28, 0, 'wagon board');
    // wheels: four, the back pair bigger, iron tyres, hubs, axles across the bed
    for (const [x, R] of [[x0 + 0.75, 0.5], [bl / 2 - 0.75, 0.62]]) {
      k.box('timber', dark, 0.14, 0.14, bw + 0.42, x, R, 0, 'wagon axle');
      for (const sz of [-1, 1]) {
        k.cyl('timber', '#7a5a3a', R, R, 0.1, x, R, sz * (bw / 2 + 0.14), 'wagon wheel', { n: 14, r: [r3(Math.PI / 2), 0, 0] });
        k.cyl('iron', IRON, R + 0.03, R + 0.03, 0.07, x, R, sz * (bw / 2 + 0.14), 'wagon tyre', { n: 14, r: [r3(Math.PI / 2), 0, 0] });
        k.cyl('timber', dark, 0.12, 0.12, 0.22, x, R, sz * (bw / 2 + 0.17), 'wagon hub', { n: 8, r: [r3(Math.PI / 2), 0, 0] });
      }
    }
    // the hood: canvas panels round an arch over the bed (the −z side rolled up over the counter), hoops at four places
    const hy = bedY + 0.5, HR = bw / 2 + 0.06, HH = 1.15, N = 8;
    const arc = i => { const a = Math.PI * i / N; return [Math.cos(a) * HR, hy + Math.sin(a) * HH]; };    // [z, y] — i 0 = +z side
    for (let i = 0; i < N; i++) {
      if (i >= N - 2) continue;                                                     // the counter side's lower panels rolled up
      const [za, ya] = arc(i), [zb, yb] = arc(i + 1), len = Math.hypot(zb - za, yb - ya);
      k.box('cloth', canvas, bl - 0.3, 0.04, len + 0.02, 0, (ya + yb) / 2, (za + zb) / 2, 'wagon hood', { r: [r3(-Math.atan2(yb - ya, zb - za)), 0, 0] });
    }
    { const [z, y] = arc(N - 2); k.cyl('cloth', canvas, 0.09, 0.09, bl - 0.3, 0, y, z, 'wagon hood roll', { n: 8, r: [0, 0, r3(Math.PI / 2)] }); }
    for (const x of [-1.5, -0.5, 0.5, 1.5]) for (let i = 0; i < N; i++) {
      const [za, ya] = arc(i), [zb, yb] = arc(i + 1), s = 1.03;
      k.rod([x, hy + (ya - hy) * s, za * s], [x, hy + (yb - hy) * s, zb * s], 0.025, 'timber', dark, 'wagon hoop', 5);
    }
    // the load: crates, sacks, a barrel at the back (+x)
    k.box('planks', '#b8925e', 0.6, 0.5, 0.6, 1.2, bedY + 0.31, 0.35, 'wagon crate');
    k.box('planks', '#a8824e', 0.5, 0.42, 0.5, 1.25, bedY + 0.77, 0.35, 'wagon crate');
    k.cyl('planks', '#8a6a48', 0.28, 0.28, 0.62, 0.45, bedY + 0.37, 0.45, 'wagon barrel', { n: 10 });
    for (const [x, z] of [[-0.4, 0.4], [-0.95, 0.35], [1.25, -0.35]]) k.blob('cloth', SACK, 0.26, x, bedY + 0.3, z, 'wagon sack', { sc: [1, 0.8, 1.1] });
    // the counter: a board folded down off the −z side on two chains, goods laid on it
    const cz = -bw / 2 - 0.26, cy = bedY + 0.22;
    k.box('planks', '#c8a070', 2.4, 0.06, 0.5, 0, cy, cz, 'wagon counter');
    for (const sx of [-1, 1]) k.rod([sx * 1.1, cy, cz - 0.22], [sx * 1.1, bedY + 0.48, -bw / 2], 0.015, 'iron', '#5a5a5e', 'counter chain', 4);
    const cols = ['#c84a3a', '#e8c860', '#4a7ab0', '#6a9a4a', '#b87a3a'];
    for (let i = 0; i < 6; i++) {
      const x = -1.0 + i * 0.4, c = cols[Math.floor(r() * cols.length)];
      if (i % 2) k.cyl('glass', '#d8e8e0', 0.06, 0.06, 0.2, x, cy + 0.13, cz, 'counter goods', { n: 6 });
      else k.box('paint', c, 0.22, 0.16, 0.22, x, cy + 0.11, cz, 'counter goods');
    }
    // a lantern on a hook pole at the front corner
    k.box('timber', dark, 0.08, 1.4, 0.08, x0 + 0.3, bedY + 0.76, -bw / 2 + 0.1, 'lantern pole');
    k.box('timber', dark, 0.36, 0.06, 0.06, x0 + 0.3 - 0.14, bedY + 1.44, -bw / 2 + 0.1, 'lantern arm');
    k.box('glass', '#ffd890', 0.18, 0.24, 0.18, x0 + 0.3 - 0.28, bedY + 1.27, -bw / 2 + 0.1, 'wagon lantern');
    k.box('iron', IRON, 0.22, 0.05, 0.22, x0 + 0.3 - 0.28, bedY + 1.42, -bw / 2 + 0.1, 'wagon lantern');
    // the draw shaft and its cross bar at the front (−x), at hand height
    k.rod([x0 + 0.2, 0.62, 0], [x0 - 1.2, 0.85, 0], 0.06, 'timber', oak, 'wagon shaft', 6);
    k.box('timber', dark, 0.1, 0.1, 1.3, x0 - 1.15, 0.86, 0, 'wagon bar');
    // colliders: the body (wheels, hood and the counter), the shaft
    k.solid(0, -0.115, bl + 0.3, 2.52, r3(hy + HH * 1.03 + 0.03));
    k.solid(x0 - 0.62, 0, 1.28, 1.36, 0.91);
    return k;
  },
};
