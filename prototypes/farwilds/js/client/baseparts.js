// Far Wilds — the base's own shapes, described as House Kit parts (painted from its one atlas; js/client/base.js builds
// them): the shelters you walk into, the farm pens, the beacon's stone work, rugs, the tanner's frame, the lamp stand.
// Everything else in data/base.json is a House Kit piece by its own name. Pure: no three.js.
//
//   partsOf(D, k, S) → { parts, boxes }     k: a piece of data/base.json or 'beacon'; S: the House Kit's styles
//     parts in the piece's own frame (front −z, feet at y 0); boxes: colliders [{ x, z, w, d, y0, y1, yaw }], a shelter's
//     with wall: true (they stand only as high as the cut walls while you are inside)
import { pen, railRun, hurdleRun, r3 } from '../../../../housekit/js/pen.js';
import { describeProp } from '../../../../housekit/js/describe.js';
import { tradePropBoxes } from '../../../../housekit/js/trades.js';
import { wallBoxes } from '../rules/base.js';

const LOOKS = {
  tent: { out: ['cloth', '#e6d9b8'], in: ['cloth', '#d9caa4'], roof: ['cloth', '#eadfc2'], under: 'cloth', trim: ['timber', '#c8a888'], floor: ['hide', '#e0c8a4'], roofT: 0.06, over: 0.12 },
  hut: { out: ['planks', '#d9b48c'], in: ['planks', '#ecd2ae'], roof: ['thatch', '#ecd49a'], under: 'planks', trim: ['timber', '#e8d2b8'], floor: ['planks', '#f0dcc4'], foot: ['fieldstone', '#c9c1b2'], roofT: 0.26, over: 0.5, shutter: '#7d8f62' },
  cottage: { out: ['plaster', '#f3e8d2'], in: ['plaster', '#f7ecd8'], roof: ['shingles', '#ffffff'], under: 'planks', trim: ['timber', '#eedccb'], floor: ['planks', '#f0dcc4'], foot: ['fieldstone', '#cfc6b8'], roofT: 0.16, over: 0.5, shutter: '#4f7a86', timber: true, chimney: true },
  hall: { out: ['planks', '#c79d74'], in: ['planks', '#e6c9a2'], roof: ['slate', '#ffffff'], under: 'planks', trim: ['timber', '#dcc4ac'], floor: ['flagstones', '#e0d8ca'], foot: ['dressed', '#d6cdbd'], roofT: 0.16, over: 0.6, shutter: '#8a4a3a', timber: true, chimney: true, posts: true },
};

/** A wall along x (at z, front or back) or along z (at x, a side): solid, with a hole for each opening { at, w, y0, y1 }. */
function wall(k, L, { along, at, len, h, t, face, openings = [] }) {
  const put = (m, tint, a0, a1, y0, y1, off, th, tag) => {
    if (a1 - a0 < 0.02 || y1 - y0 < 0.02) return;
    const c = (a0 + a1) / 2, y = (y0 + y1) / 2, p = at + off;
    if (along === 'x') k.box(m, tint, a1 - a0, y1 - y0, th, c, y, p, tag); else k.box(m, tint, th, y1 - y0, a1 - a0, p, y, c, tag);
  };
  const T1 = t * 0.6, T2 = t * 0.4;
  const skin = (a0, a1, y0, y1) => { put(L.out[0], L.out[1], a0, a1, y0, y1, face * (t / 2 - T1 / 2), T1, 'wall'); put(L.in[0], L.in[1], a0, a1, y0, y1, -face * (t / 2 - T2 / 2), T2, 'wall inside'); };
  const O = [...openings].sort((a, b) => a.at - b.at);
  let a = -len / 2;
  for (const o of O) { skin(a, o.at - o.w / 2, 0, h); if (o.y0 > 0) skin(o.at - o.w / 2, o.at + o.w / 2, 0, o.y0); skin(o.at - o.w / 2, o.at + o.w / 2, o.y1, h); a = o.at + o.w / 2; }
  skin(a, len / 2, 0, h);
  if (L.foot) { let b = -len / 2 - 0.03; for (const o of O.filter(q => q.y0 === 0)) { put(L.foot[0], L.foot[1], b, o.at - o.w / 2, -0.5, 0.42, face * 0.03, t + 0.08, 'footing'); b = o.at + o.w / 2; } put(L.foot[0], L.foot[1], b, len / 2 + 0.03, -0.5, 0.42, face * 0.03, t + 0.08, 'footing'); }
  // frames, a cross bar, a sill; shutters folded back on the outside
  for (const o of O) {
    const [m, tn] = L.trim, f = 0.1, th = t + 0.1;
    put(m, tn, o.at - o.w / 2 - f / 2, o.at - o.w / 2 + f / 2, o.y0, o.y1, 0, th, 'frame'); put(m, tn, o.at + o.w / 2 - f / 2, o.at + o.w / 2 + f / 2, o.y0, o.y1, 0, th, 'frame');
    put(m, tn, o.at - o.w / 2 - f, o.at + o.w / 2 + f, o.y1 - f / 2, o.y1 + f, 0, th + 0.02, 'frame');
    if (o.y0 > 0) {
      put(m, tn, o.at - o.w / 2 - f, o.at + o.w / 2 + f, o.y0 - f / 2, o.y0 + f / 2, face * 0.05, th + 0.12, 'sill');
      put(m, tn, o.at - 0.03, o.at + 0.03, o.y0, o.y1, 0, 0.06, 'window bar'); put(m, tn, o.at - o.w / 2, o.at + o.w / 2, (o.y0 + o.y1) / 2 - 0.03, (o.y0 + o.y1) / 2 + 0.03, 0, 0.05, 'window bar');
      if (L.shutter) for (const s of [-1, 1]) { const c = o.at + s * (o.w / 2 + f + o.w * 0.24); put('paint', L.shutter, c - o.w * 0.23, c + o.w * 0.23, o.y0 + 0.02, o.y1, face * (t / 2 + 0.04), 0.05, 'shutter'); for (const y of [0.22, 0.78]) put('paint', '#e9dfc8', c - o.w * 0.2, c + o.w * 0.2, o.y0 + (o.y1 - o.y0) * y - 0.035, o.y0 + (o.y1 - o.y0) * y + 0.035, face * (t / 2 + 0.07), 0.03, 'shutter'); }
    }
  }
}

function shelter(S) {
  const k = pen(), L = LOOKS[S.look], { w, d, h, wall: t, door, ridge, pitch } = S, tent = S.look === 'tent';
  const doorH = tent ? h : Math.min(2.25, h - 0.2), win = (at, ww = 0.95) => ({ at, w: ww, y0: 1.05, y1: Math.min(2.1, h - 0.25) });
  const front = [{ at: 0, w: door, y0: 0, y1: doorH }], back = [], left = [], right = [];
  if (!tent) {
    const fx = (w / 2 + door / 2) / 2 + 0.25;
    if (w > 7) { front.push(win(-fx - 0.4, 0.8), win(fx)); back.push(win(-w / 4), win(w / 4)); if (w > 10) { left.push(win(0)); back.push(win(0)); } } else { left.push(win(0.2)); right.push(win(0.2)); }
  }
  const span = ridge === 'z' ? w : d, rise = span / 2 * pitch, len = ridge === 'z' ? d : w;
  k.box(L.floor[0], L.floor[1], w - 0.04, 0.5, d - 0.04, 0, -0.11, 0, 'floor');
  if (!tent) k.box('stone', '#c9c0b0', door + 0.5, 0.3, 0.8, 0, -0.1, -d / 2 - 0.36, 'door step');
  if (tent) {
    for (const s of [-1, 1]) k.box(L.out[0], L.out[1], t, h, d, s * (w / 2 - t / 2), h / 2, 0, 'wall');
    k.box(L.out[0], L.out[1], w, h, t, 0, h / 2, d / 2 - t / 2, 'wall');
    for (const s of [-1, 1]) {
      const fw = (w - door) / 2; k.box(L.out[0], L.out[1], fw, h, t, s * (door / 2 + fw / 2), h / 2, -d / 2 + t / 2, 'wall');
      // the door cloth tied back, a rope round it
      k.box('cloth', '#cdbb92', 0.32, h - 0.1, 0.16, s * (door / 2 + 0.12), h / 2, -d / 2 - 0.08, 'door cloth'); k.box('cloth', '#9a3f32', 0.36, 0.09, 0.2, s * (door / 2 + 0.12), 1, -d / 2 - 0.08, 'door tie');
    }
  } else {
    wall(k, L, { along: 'x', at: -d / 2 + t / 2, len: w, h, t, face: -1, openings: front }); wall(k, L, { along: 'x', at: d / 2 - t / 2, len: w, h, t, face: 1, openings: back });
    wall(k, L, { along: 'z', at: -w / 2 + t / 2, len: d - 2 * t, h, t, face: -1, openings: left }); wall(k, L, { along: 'z', at: w / 2 - t / 2, len: d - 2 * t, h, t, face: 1, openings: right });
    // corner posts, wall plates, and a timber frame across the plaster
    const [m, tn] = L.trim;
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(m, tn, t + 0.12, h + 0.02, t + 0.12, x * (w / 2 - t / 2), h / 2, z * (d / 2 - t / 2), 'corner post');
    for (const z of [-1, 1]) k.box(m, tn, w + 0.1, 0.2, t + 0.08, 0, h - 0.06, z * (d / 2 - t / 2), 'wall plate');
    for (const x of [-1, 1]) k.box(m, tn, t + 0.08, 0.2, d + 0.1, x * (w / 2 - t / 2), h - 0.06, 0, 'wall plate');
    if (L.timber) {
      for (const x of [-1, 1]) { for (const z of [-1, 0, 1]) if (z || !left.length) k.box(m, tn, 0.06, h, 0.17, x * (w / 2 + 0.01), h / 2, z * d / 4.2, 'stud'); for (const z of [-1, 1]) k.beam([x * (w / 2 + 0.008), 0.42, z * (d / 2 - 0.25)], [x * (w / 2 + 0.008), h - 0.15, z * d / 4.2], 0.05, 0.15, m, tn, 'brace'); }
      for (const [z, list] of [[-1, front], [1, back]]) for (const x of [-w / 2 + 0.75, w / 2 - 0.75]) if (!list.some(o => Math.abs(o.at - x) < o.w)) k.box(m, tn, 0.17, h, 0.06, x, h / 2, z * (d / 2 + 0.01), 'stud');
    }
    // the door, folded back against the wall
    k.box('door', '#a8b48c', door * 0.88, doorH - 0.08, 0.08, -door / 2 - 0.1 - door * 0.44, doorH / 2, -d / 2 - 0.14, 'door leaf');
  }
  // the gables and the roof
  const G = (at, face) => {
    const tri = [[-span / 2 + 0.01, 0], [span / 2 - 0.01, 0], [0, rise]], yaw = ridge === 'z' ? 0 : Math.PI / 2, off = at - face * t / 2;
    const at3 = o => (ridge === 'z' ? [0, h, off + o] : [off + o, h, 0]);
    k.prism(L.out[0], L.out[1], tri, t * 0.6, ...at3(face * t * 0.2), [r3(-Math.PI / 2), yaw, 0], 'gable'); k.prism(L.in[0], L.in[1], tri, t * 0.4, ...at3(-face * t * 0.3), [r3(-Math.PI / 2), yaw, 0], 'gable inside');
  };
  G(-len / 2, -1); G(len / 2, 1);
  const a = Math.atan(pitch), e = L.over, run = span / 2 + e, sl = run / Math.cos(a), th = L.roofT;
  for (const s of [-1, 1]) {
    const o = s * run / 2 + s * Math.sin(a) * th / 2, y = h + rise - run / 2 * pitch + Math.cos(a) * th / 2, ex = { under: L.under, edge: [L.trim[0], L.trim[1]] };
    if (ridge === 'z') k.box(L.roof[0], L.roof[1], sl, th, len + e * 1.6, o, y, 0, 'roof', { ...ex, r: [0, 0, r3(-s * a)] }); else k.box(L.roof[0], L.roof[1], len + e * 1.6, th, sl, 0, y, o, 'roof', { ...ex, r: [r3(s * a), 0, 0] });
    if (!tent) { const y1 = h - e * pitch, q = s * (span / 2 + e); if (ridge === 'z') k.box(L.trim[0], L.trim[1], 0.08, 0.22, len + e * 1.6 + 0.04, q, y1 + 0.04, 0, 'eaves board'); else k.box(L.trim[0], L.trim[1], len + e * 1.6 + 0.04, 0.22, 0.08, 0, y1 + 0.04, q, 'eaves board'); }
  }
  const ry = h + rise + th * 0.9, rl = len + e * 1.6 + 0.1, [rm, rt] = tent ? L.trim : S.look === 'hut' ? ['thatch', '#d9bd7e'] : L.trim, rr = S.look === 'hut' ? 0.42 : 0.2;
  if (ridge === 'z') k.box(rm, rt, rr, tent ? 0.1 : 0.2, rl, 0, ry, 0, 'ridge'); else k.box(rm, rt, rl, 0.2, rr, 0, ry, 0, 'ridge');
  if (tent) {
    for (const z of [-1, 1]) { k.cyl('timber', '#e8d2b8', 0.06, 0.07, h + rise + 0.4, 0, (h + rise + 0.4) / 2, z * (d / 2 + (z < 0 ? -0.02 : -0.2)), 'tent pole', { n: 7 }); k.blob('iron', '#e8c070', 0.1, 0, h + rise + 0.46, z * (d / 2 + (z < 0 ? -0.02 : -0.2)), 'pole knob'); }
    for (const x of [-1, 1]) for (const z of [-1, 0, 1]) { const g = [x * (w / 2 + 0.95), 0.04, z * d / 2.3]; k.rod([x * w / 2, h, z * d / 2.3], g, 0.016, 'cloth', '#c8b48a', 'rope', 4); k.box('timber', '#e8d2b8', 0.06, 0.24, 0.06, g[0], 0.08, g[2], 'peg'); }
    for (let i = 0; i < 9; i++) for (const x of [-1, 1]) k.box('cloth', i % 2 ? '#b0503e' : '#eadfc2', 0.03, 0.26, (d + 0.16) / 9 + 0.004, x * (w / 2 + 0.1), h - 0.12, -d / 2 - 0.08 + (i + 0.5) * (d + 0.16) / 9, 'valance');
  } else {
    // tie beams under the open roof; the hall's rest on posts
    const n = S.look === 'hall' ? 3 : 2;
    for (let i = 0; i < n; i++) { const q = -len / 2 + (i + 1) * len / (n + 1); if (ridge === 'z') k.box(L.trim[0], L.trim[1], w - t, 0.2, 0.2, 0, h - 0.02, q, 'tie beam'); else k.box(L.trim[0], L.trim[1], 0.2, 0.2, d - t, q, h - 0.02, 0, 'tie beam'); k.box(L.trim[0], L.trim[1], 0.18, rise - 0.1, 0.18, ridge === 'z' ? 0 : q, h + rise / 2 - 0.05, ridge === 'z' ? q : 0, 'king post'); }
    if (L.chimney) { const x = w / 2 + 0.36, top = h + rise + 0.7; k.box('fieldstone', '#cfc6b8', 0.8, h - 0.4, 1.5, x, (h - 0.4) / 2 - 0.2, 0.9, 'chimney'); k.box('fieldstone', '#cfc6b8', 0.66, top - h + 0.8, 0.9, x, (top + h - 0.8) / 2, 0.9, 'chimney'); k.box('stone', '#b8b0a4', 0.84, 0.16, 1.08, x, top, 0.9, 'chimney cap'); for (const z of [0.7, 1.1]) k.cyl('clay', '#d08a62', 0.12, 0.15, 0.4, x, top + 0.26, z, 'chimney pot', { n: 8 }); }
  }
  const boxes = wallBoxes(S).map(b => ({ ...b, yaw: 0, y0: -0.4, y1: h, wall: true }));
  if (L.chimney) boxes.push({ x: w / 2 + 0.36, z: 0.9, w: 0.8, d: 1.5, yaw: 0, y0: -0.4, y1: h + rise });
  return { parts: k.parts, boxes };
}

/** Another House Kit piece set down inside this one. */
const add = (k, S, kind, x, z, f = 0, more = {}) => { for (const p of describeProp({ kind, at: [x, z], facing: f, y: 0, ...more }, S) || []) k.parts.push(p); for (const b of tradePropBoxes({ kind, at: [x, z], facing: f, ...more }) || []) k.boxes.push({ x: b.at[0], z: b.at[1], w: b.w, d: b.d, h: b.y1, yaw: b.yaw }); };
const OWN = {
  pasture(k, S, [w, d]) {
    const x = w / 2 - 0.1, z = d / 2 - 0.1, g = 1.1;
    railRun(k, [-x, -z], [-g, -z], 1.15); railRun(k, [g, -z], [x, -z], 1.15); railRun(k, [x, -z], [x, z], 1.15); railRun(k, [x, z], [-x, z], 1.15); railRun(k, [-x, z], [-x, -z], 1.15);
    add(k, S, 'gate-rail', 0, -z); add(k, S, 'trough-feed', -x + 1.5, -z + 0.75); add(k, S, 'trough-water', x - 1.6, -z + 0.75); add(k, S, 'hay-rack', 0, z - 0.8);
  },
  henyard(k, S, [w, d]) {
    const x = w / 2 - 0.1, z = d / 2 - 0.1, g = 1.1;
    hurdleRun(k, [-x, -z], [-g, -z], 0.95); hurdleRun(k, [g, -z], [x, -z], 0.95); hurdleRun(k, [x, -z], [x, z], 0.95); hurdleRun(k, [x, z], [-x, z], 0.95); hurdleRun(k, [-x, z], [-x, -z], 0.95);
    add(k, S, 'gate-rail', 0, -z); for (const p of describeProp({ kind: 'coop', at: [x - 1.1, z - 0.9], facing: 0, y: 0 }, S)) k.parts.push(p); k.solid(x - 1.1, z - 0.9, 1.3, 1, 1.1); add(k, S, 'grain-sack', x - 2.2, z - 0.5); add(k, S, 'egg-basket', x - 0.4, z - 1.9);
    k.box('timber', '#c8a888', 1.5, 0.16, 0.36, -x + 1.2, 0.12, -z + 0.6, 'trough'); k.box('soil', '#d8b060', 1.36, 0.05, 0.22, -x + 1.2, 0.2, -z + 0.6, 'grain');
  },
  rug(k) {
    k.box('cloth', '#7d2f2a', 2.6, 0.03, 1.7, 0, 0.065, 0, 'rug'); k.box('cloth', '#d9b25f', 2.34, 0.012, 1.44, 0, 0.084, 0, 'rug'); k.box('cloth', '#27424c', 2.22, 0.012, 1.32, 0, 0.09, 0, 'rug');
    for (const x of [-0.72, 0, 0.72]) { k.box('cloth', '#d9b25f', 0.46, 0.01, 0.46, x, 0.098, 0, 'rug', { r: [0, 0.785, 0] }); k.box('cloth', '#9a3f32', 0.28, 0.01, 0.28, x, 0.106, 0, 'rug', { r: [0, 0.785, 0] }); }
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) k.box('cloth', '#e8d9b0', 0.1, 0.02, 0.05, s * 1.35, 0.06, -0.77 + i * 0.14, 'fringe');
  },
  'hide-rug'(k) { k.prism('hide', '#e8cfa8', [[-0.55, -0.45], [-0.85, -0.62], [-0.72, -0.2], [-0.62, 0.25], [-0.84, 0.6], [-0.4, 0.5], [0.42, 0.52], [0.85, 0.62], [0.66, 0.2], [0.7, -0.22], [0.82, -0.62], [0.4, -0.48]], 0.035, 0, 0.07, 0, [0, 0, 0], 'hide'); },
  'floor-lamp'(k) {
    k.cyl('iron', '#6e7278', 0.18, 0.21, 0.05, 0, 0.075, 0, 'lamp foot', { n: 10 }); k.cyl('iron', '#7e8288', 0.025, 0.03, 1.25, 0, 0.7, 0, 'lamp stem', { n: 6 }); k.cyl('iron', '#6e7278', 0.14, 0.1, 0.04, 0, 1.33, 0, 'lamp dish', { n: 10 });
    k.cyl('plaster', '#fff4d8', 0.05, 0.055, 0.2, 0, 1.45, 0, 'candle', { n: 8 }); k.blob('glow', '#ffcf6a', 0.05, 0, 1.6, 0, 'flame', { sc: [0.8, 1.7, 0.8] }); k.solid(0, 0, 0.4, 0.4, 1.6);
  },
  alchemy(k) {
    k.box('planks', '#c99f72', 2.1, 0.08, 0.8, 0, 0.9, 0, 'bench top'); for (const x of [-0.95, 0.95]) for (const z of [-0.32, 0.32]) k.box('timber', '#e8d2b8', 0.1, 0.88, 0.1, x, 0.44, z, 'bench leg'); k.box('planks', '#b98f68', 1.9, 0.05, 0.62, 0, 0.28, 0, 'bench shelf');
    for (const x of [-1, 1]) k.box('timber', '#e8d2b8', 0.08, 0.7, 0.08, x * 0.98, 1.26, 0.34, 'rack'); k.box('planks', '#b98f68', 2.05, 0.05, 0.24, 0, 1.5, 0.3, 'rack shelf');
    const C = ['#e05a4a', '#5aa0e0', '#8fd46a', '#e0b04a', '#b07ae0', '#5ad0c0'];
    for (let i = 0; i < 6; i++) { const x = -0.82 + i * 0.33; k.cyl('paint', C[i], 0.06, 0.08, 0.16, x, 1.61, 0.3, 'bottle', { n: 8 }); k.cyl('paint', '#e9dfc8', 0.025, 0.025, 0.08, x, 1.72, 0.3, 'bottle neck', { n: 6 }); }
    k.cyl('iron', '#4a4e55', 0.24, 0.17, 0.26, -0.5, 1.1, -0.05, 'cauldron', { n: 12 }); k.cyl('glow', '#7fe08a', 0.2, 0.2, 0.03, -0.5, 1.22, -0.05, 'brew', { n: 12 }); k.cyl('stone', '#d8d0c4', 0.13, 0.09, 0.14, 0.1, 1.01, -0.12, 'mortar', { n: 10 }); k.rod([0.1, 1.02, -0.12], [0.2, 1.24, -0.18], 0.02, 'stone', '#b8b0a4', 'pestle');
    k.cyl('paint', '#5aa0e0', 0.05, 0.15, 0.24, 0.55, 1.06, 0, 'flask', { n: 10 }); k.cyl('plaster', '#e9f2f4', 0.035, 0.035, 0.16, 0.55, 1.25, 0, 'flask neck', { n: 8 }); k.box('cloth', '#e8dcc0', 0.36, 0.05, 0.28, 0.84, 0.965, -0.16, 'book', { r: [0, 0.3, 0] });
    for (const x of [-0.6, 0, 0.55]) k.blob('ivy', '#c8e0a0', 0.15, x, 0.42, 0, 'herbs', { sc: [1.3, 0.8, 1] }); k.solid(0, 0, 2.1, 0.8, 1.55);
  },
  leather(k, S) {
    add(k, S, 'hide-rack', 0, 0.42); k.box('planks', '#c99f72', 1.3, 0.07, 0.5, -0.7, 0.8, -0.42, 'cutting bench'); for (const x of [-1.25, -0.15]) k.box('timber', '#e8d2b8', 0.09, 0.78, 0.4, x, 0.39, -0.42, 'bench leg');
    k.box('hide', '#e0b088', 0.8, 0.03, 0.36, -0.72, 0.85, -0.42, 'hide', { r: [0, 0.12, 0] }); k.rod([-1.1, 0.87, -0.5], [-0.86, 0.87, -0.36], 0.018, 'iron', '#c8ccd0', 'knife'); k.cyl('planks', '#b98f68', 0.36, 0.33, 0.6, 0.75, 0.3, -0.4, 'dye tub', { n: 12 }); k.cyl('water', '#8a5a3a', 0.31, 0.31, 0.03, 0.75, 0.57, -0.4, 'dye', { n: 12 });
    k.solid(-0.7, -0.42, 1.3, 0.5, 0.85); k.solid(0.75, -0.4, 0.72, 0.72, 0.6);
  },
  fence(k) { railRun(k, [-1.5, 0], [1.5, 0], 1); },
  beacon(k) {
    // three worn steps, four leaning horns round the crystal, a band of metal round each
    k.cyl('fieldstone', '#b8b0a2', 1.7, 1.85, 0.55, 0, -0.08, 0, 'step', { n: 10 }); k.cyl('dressed', '#d2c9b8', 1.3, 1.4, 0.26, 0, 0.32, 0, 'step', { n: 10 }); k.cyl('dressed', '#c2b8a6', 0.72, 0.95, 0.42, 0, 0.62, 0, 'plinth', { n: 8 });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), P = (r, y) => [c * r, y, s * r]; k.beam(P(1.02, 0.35), P(1.12, 1.5), 0.36, 0.3, 'dressed', '#d8cfbe', 'horn'); k.beam(P(1.12, 1.42), P(0.86, 2.35), 0.27, 0.23, 'dressed', '#d8cfbe', 'horn'); k.beam(P(0.88, 2.28), P(0.5, 2.85), 0.17, 0.15, 'dressed', '#e2d9c8', 'horn'); k.beam(P(1.105, 1.32), P(1.125, 1.52), 0.42, 0.36, 'iron', '#d8a850', 'band'); }
    k.boxes.push({ x: 0, z: 0, w: 2.5, d: 2.5, h: 2.6, yaw: 0 });
  },
};

export function partsOf(D, kind, S) {
  const def = D.base.pieces[kind], size = def?.size || D.base.beacon.size;
  if (def?.shape) return shelter(def.shape);
  const k = pen();
  if (OWN[kind]) OWN[kind](k, S, size);
  else {
    const hk = def.kind || (kind === 'forge' ? 'forge-hearth' : kind);
    add(k, S, hk, 0, 0, 0);
    if (kind === 'forge') { add(k, S, 'anvil', 1.35, -0.75, 0.3); }
    if (!k.boxes.length && !def.flat) k.solid(0, 0, size[0], size[1], size[2]);
  }
  return { parts: k.parts, boxes: k.boxes.map(b => ({ x: b.x, z: b.z, w: b.w, d: b.d, yaw: b.yaw || 0, y0: b.y0 ?? -0.3, y1: b.y1 ?? b.h })) };
}
