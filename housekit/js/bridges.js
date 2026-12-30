// House Kit — the extra bridge kinds (owner 2026-11-30: "I want to use the bridges from the House Kit, but add more
// varieties of similar style"). Pure (no three.js): describeBridge(b, S) in js/describe.js hands any kind other than
// 'wood' / 'stone' to describeMoreBridge here, so a game keeps ONE call. Numbers: js/bridge-data.js (a game's
// styles.json `bridges.<kind>` overrides them).
//
//   covered    planked deck under a shingled gable roof, boarded sides with a window strip, stone abutments
//   trestle    tall narrow deck on battered timber bents, ties + X braces each tier
//   footbridge narrow sagging plank walk on two logs, rope hand-lines from four posts
//   stepping   stepping stones a stride apart (their tops are the walked line)
//   ford       a paved bed across shallow water, marker stakes
//   viaduct    many tall arches on piers with cutwaters both ways, parapets
//   humpback   one steep stone arch with a voussoir ring
//   drawbridge plank leaf hinged between two pillars, chains; raised: true stands it up (the way is shut)
//   culvert    the road over a small stream on a stone fill with one low arch through it, kerb stones
//   flat-timber   (2026-12-08) a level plank deck on square timber bents, square rails
//   flat-stone    (2026-12-08) level stone slabs on square stone piers, a straight parapet, square end pillars
//   multi-arch    (2026-12-08) 3-5 round arches (by span) with voussoir rings, cutwaters, a gentle hump
//   long-trestle  (2026-12-08) a long level trestle-and-beam bridge: girders on four-post pile piers, knee braces
//   wide-road     (2026-12-08) a two-cart stone road bridge: segmental arches by span, footways, lamps
//
// Sizes follow the span (piers / arches per metre) and the width asked for (`width`, e.g. the road's + a margin).
// `lod: 1` leaves out the small parts (braces, rings, lamps… js/bridge-data.js BRIDGE_DETAIL); colliders never change.
//
// Every kind returns what describeBridge returns: { parts, boxes, deck: [[x, y, z]…] (the walked centre line, ends at
// ya / yb), width, length, clear } + { kind, label }. The deck line is exactly the drawn walking surface; every box is
// round a drawn part (lessons: deck heights = walked heights, colliders = drawn).
import { BRIDGE_KINDS, BRIDGE_DETAIL } from './bridge-data.js';
import { beam, rng, bridgeGroundClear, describeBridge } from './describe.js';

const r3 = v => Math.round(v * 1000) / 1000;
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

/** The numbers for a kind: the data module, then the game's styles.json bridges.<kind> on top. */
export function bridgeKind(kind, S = null) {
  const base = BRIDGE_KINDS[kind];
  return base ? { ...base, ...(S?.bridges?.[kind] || {}) } : null;
}
export const isMoreBridge = kind => !!BRIDGE_KINDS[kind];

/**
 * Does a collider meet a body whose feet are at `footY` (the walked height where it stands)? A box under the feet (its
 * top at most `step` above them: a bridge's abutments and piles under its deck, a kerb) or wholly over the head does
 * not. The one rule for walking a layout's boxes where a bridge is: on a deck footY = the deck line's height
 * (L.bridges), elsewhere the ground's. Every `under: true` box passes this on its own deck. A 2D walker that cannot
 * measure heights skips `under` boxes on deck cells and keeps them everywhere else.
 */
export function bodyMeets(box, footY, { step = 0.3, body = 1.8 } = {}) {
  return (box.y1 ?? Infinity) > footY + step && (box.y0 ?? -Infinity) < footY + body;
}

/**
 * A frame along the bridge: u = metres from a toward b, lat = metres to the right (+), y up. `prof(u)` = the walked
 * deck height (defaults: a straight line ya → yb plus `hump`·sin).
 */
function frameOf(b, B, prof = null) {
  const [ax, az] = b.a, dx = b.b[0] - ax, dz = b.b[1] - az, L = Math.hypot(dx, dz) || 0.01;
  const ya = b.ya ?? b.y ?? 0, yb = b.yb ?? b.y ?? ya, W = b.width ?? B.width, hump = b.arch ?? B.arch ?? 0;
  const yaw = Math.atan2(dx, dz), ux = dx / L, uz = dz / L, px = uz, pz = -ux;
  const yAt = prof ? u => prof(u, { L, ya, yb }) : u => ya + (yb - ya) * (u / L) + hump * Math.sin(Math.PI * u / L);
  const at = (lat, y, u) => [r3(ax + ux * u + px * lat), r3(y), r3(az + uz * u + pz * lat)];
  const n = Math.max(6, Math.ceil(L / 1.0)), us = Array.from({ length: n + 1 }, (_, i) => L * i / n);
  const parts = [], boxes = [];
  const add = (o, tag) => { o.tag = tag; parts.push(o); return o; };
  // the profile-in-(u, y) prism stood across the bridge, `thick` wide, centred at `lat`
  const R = [-Math.PI / 2, r3(yaw - Math.PI / 2), 0];
  const prism = (pts, thick, lat, look, tag, extra = {}) => add({ s: 'prism', m: look[0], t: look[1], pts, h: r3(thick), p: at(lat, 0, 0), r: R, ...extra }, tag);
  // an outline in (lat, y) stood along the road, `thick` long, at u
  const Rx = [-Math.PI / 2, r3(yaw), 0];
  const across = (pts, thick, u, look, tag, extra = {}) => add({ s: 'prism', m: look[0], t: look[1], pts, h: r3(thick), p: at(0, 0, u), r: Rx, ...extra }, tag);
  const band = (lo, hi, u0 = 0, u1 = L, inset = 0) => {
    const u2 = [u0 + inset, ...us.filter(u => u > u0 + inset + 0.01 && u < u1 - inset - 0.01), u1 - inset];
    return [...u2.map(u => [r3(u), r3(yAt(u) + hi)]), ...u2.slice().reverse().map(u => [r3(u), r3(yAt(u) + lo)])];
  };
  const railBoxes = (lat, thick, lo, hi, u0 = 0, u1 = L, kind = 'bridge rail') => {
    const m = Math.max(1, Math.ceil((u1 - u0) / 1.2));
    for (let i = 0; i < m; i++) {
      const a = u0 + (u1 - u0) * i / m, c = u0 + (u1 - u0) * (i + 1) / m, [cx, , cz] = at(lat, 0, (a + c) / 2);
      boxes.push({ kind, at: [cx, cz], w: r3(thick), d: r3(c - a), yaw: r3(yaw), y0: r3(Math.min(yAt(a), yAt(c)) + lo), y1: r3(Math.max(yAt(a), yAt(c)) + hi) });
    }
  };
  // A box whose top stays under the walked deck over its whole length (abutments, piers, piles, bents) is marked
  // `under: true`: a body walking ON the deck passes over it; one on the ground or in the water beneath still meets it
  // (2026-12-09, Deepmark D10: a walker that read the boxes against the ground saw the flat-timber / long-trestle /
  // flat-stone / covered abutments and pile rows as walls straight across the deck). See bodyMeets below.
  const box = (kind, lat, u, w, d, y0, y1) => {
    const [cx, , cz] = at(lat, 0, u), cu = v => Math.max(0, Math.min(L, v));
    const deckLow = Math.min(yAt(cu(u - d / 2)), yAt(cu(u)), yAt(cu(u + d / 2)));
    const under = Math.abs(lat) - w / 2 < W / 2 && y1 <= deckLow + 0.02;
    boxes.push({ kind, at: [cx, cz], w: r3(w), d: r3(d), yaw: r3(yaw), y0: r3(y0), y1: r3(y1), ...(under ? { under: true } : {}) });
  };
  const base = b.base ?? Math.min(ya, yb) - B.depth;
  return { L, W, ya, yb, hump, yaw, ux, uz, px, pz, yAt, at, us, parts, boxes, add, prism, across, band, railBoxes, box, base, R };
}

/**
 * A ramp from a bridge's end down to the ground (2026-12-29, Far Wilds 366: a deck that starts above the bank had a step
 * nobody could climb). r = { at: the deck end [x, z], dir: outward [x, z], y: the deck's height there, len, y1: the
 * height at the foot, ground: [[metres out, ground height] …], width }. A solid wedge that reaches down into the ground
 * all along, topped with planks for a timber bridge and cobbles for a stone one, a low kerb down each side.
 * It has no colliders: the walker's ground is its top (realmkit/js/decks.js).
 */
export function describeBridgeRamp(r, { timber = true } = {}) {
  const F = frameOf({ a: r.at, b: [r.at[0] + r.dir[0] * r.len, r.at[1] + r.dir[1] * r.len], ya: r.y, yb: r.y1, width: r.width, arch: 0 }, { width: r.width, depth: 1 });
  const top = u => r.y + (r.y1 - r.y) * u / r.len, under = r.ground.map(([u, y]) => [r3(u), r3(Math.min(top(u) - 0.12, y - 0.45))]).reverse();
  const look = timber ? ['fieldstone', '#cfc6b8'] : ['stone', '#c8c0b2'], deck = timber ? ['planks', '#f0dcc4'] : ['cobbles', '#c8beae'], kerb = timber ? ['timber', '#e6d2bc'] : ['stone', '#d8d0c2'];
  F.prism([[0, r3(r.y)], [r3(r.len), r3(r.y1)], ...under], r3(r.width - 0.02), 0, look, 'bridge ramp', { top: deck });
  // (the kerbs stop where the ramp's foot runs into the ground)
  const kl = Math.max(0.5, r.len - 0.6);
  for (const s of [-1, 1]) F.prism([[0.03, r3(top(0.03) + 0.13)], [r3(kl), r3(top(kl) + 0.13)], [r3(kl), r3(top(kl) - 0.1)], [0.03, r3(top(0.03) - 0.1)]], 0.16, s * (r.width / 2 - 0.06), kerb, 'bridge ramp kerb');
  return F.parts;
}

const DETAIL = new Set(BRIDGE_DETAIL);
function finish(F, b, kind, B, extra = {}) {
  const deck = extra.deck ?? F.us.map(u => F.at(0, F.yAt(u), u));
  const parts = (b.lod ?? 0) >= 1 ? F.parts.filter(p => !DETAIL.has(p.tag)) : F.parts;
  return { parts, boxes: F.boxes, deck, width: F.W, length: r3(F.L), clear: bridgeGroundClear({ a: b.a, b: b.b, width: F.W, ya: F.ya, yb: F.yb }), kind, label: B.label, ...extra, deck };
}

/**
 * Arched stone body between u0 and u1: the deck line on top, `spans` arches cut out of the bottom down to `base`. Each
 * arch is as tall as it can be while staying `crown` m under the deck everywhere over it (a humped deck gets a tall
 * arch). → [{ ul, ur, mid, spring, rise }] for rings / cutwaters.
 */
function archBody(F, { u0 = 0, u1 = F.L, spans, pier, abut, crown, look, top, thick, lat = 0, tag = 'bridge', riseK = 1.15 }) {
  const ow = (u1 - u0 - 2 * abut - (spans - 1) * pier) / spans, out = [];
  const prof = [...F.us.filter(u => u >= u0 - 1e-6 && u <= u1 + 1e-6)];
  if (prof[0] > u0 + 1e-6) prof.unshift(u0);
  if (prof[prof.length - 1] < u1 - 1e-6) prof.push(u1);
  const pts = prof.map(u => [r3(u), r3(F.yAt(u))]);
  pts.push([r3(u1), r3(F.base)]);
  for (let j = spans - 1; j >= 0; j--) {
    const ul = u0 + abut + j * (ow + pier), ur = ul + ow, mid = (ul + ur) / 2, hw = ow / 2;
    const deckMin = u => F.yAt(u) - crown;
    // the tallest ellipse (half-width hw, rise ar, springing at sp) under the deck: sp + ar·sqrt(1-t²) ≤ deck(u) - crown
    let ar = Math.min(hw * riseK, deckMin(mid) - F.base - 0.3), sp = Infinity;
    for (let k = 0; k <= 16; k++) { const t = -1 + k / 8, u = mid + t * hw; sp = Math.min(sp, deckMin(u) - ar * Math.sqrt(Math.max(0, 1 - t * t))); }
    if (sp < F.base + 0.15) { ar -= F.base + 0.15 - sp; sp = F.base + 0.15; }
    if (ow < 0.6 || ar < 0.3) continue;
    pts.push([r3(ur), r3(F.base)], [r3(ur), r3(sp)]);
    const m = 12;
    for (let k = 1; k < m; k++) { const th = Math.PI * k / m; pts.push([r3(mid + hw * Math.cos(th)), r3(sp + ar * Math.sin(th))]); }
    pts.push([r3(ul), r3(sp)], [r3(ul), r3(F.base)]);
    out.push({ ul, ur, mid, spring: sp, rise: ar, hw });
  }
  pts.push([r3(u0), r3(F.base)]);
  F.prism(pts, thick, lat, look, tag, { top });
  return out;
}

/** A ring of voussoir stones round an arch on one face (a half-annulus, 3 cm proud of the body's face). */
function archRing(F, A, ringW, lat, look, tag = 'arch ring') {
  const m = 12, outer = [], inner = [];
  for (let k = 0; k <= m; k++) {
    const th = Math.PI * k / m, c = Math.cos(th), s = Math.sin(th);
    outer.push([r3(A.mid + (A.hw + ringW) * c), r3(A.spring + (A.rise + ringW) * s)]);
    inner.push([r3(A.mid + A.hw * c), r3(A.spring + A.rise * s)]);
  }
  F.prism([...outer, ...inner.reverse()], 0.06, lat, look, tag);
}

/** Stone parapets with a cap, both sides, the whole length; their colliders. */
function parapets(F, B, inset = 0.04) {
  const pt = B.pthick;
  for (const s of [-1, 1]) {
    const lat = s * (F.W / 2 - pt / 2 + 0.04);
    F.prism(F.band(-0.06, B.rail, 0, F.L, inset), pt, lat, B.parapet, 'parapet');
    F.prism(F.band(B.rail, B.rail + 0.12, 0, F.L, inset), pt + 0.14, lat, B.cap, 'parapet cap');
    F.railBoxes(lat, pt + 0.14, -0.06, B.rail + 0.12);
  }
}

/** Pointed cutwaters on every pier between arches (both faces), a cap stone each, a collider per pier. → arches by u. */
function cutwaters(F, B, arches, W) {
  const sorted = arches.slice().sort((p, q) => p.mid - q.mid);
  for (let j = 0; j < sorted.length - 1; j++) {
    const ul = sorted[j].ur, ur = sorted[j + 1].ul, mid = (ul + ur) / 2, top = Math.min(sorted[j].spring, sorted[j + 1].spring) - B.cutTop + 0.6;
    const h = top - F.base;
    if (h < 0.5) continue;
    for (const s of [-1, 1]) {
      const a = F.at(s * W / 2 - s * 0.05, 0, ul), c = F.at(s * W / 2 - s * 0.05, 0, ur), tip = F.at(s * (W / 2 + B.cut), 0, mid);
      const pts = [[a[0], a[2]], [c[0], c[2]], [tip[0], tip[2]]].map(([x, z]) => [r3(x), r3(z)]);
      F.add({ s: 'prism', m: B.cutwater[0], t: B.cutwater[1], pts, h: r3(h), p: [0, r3(F.base + h / 2), 0] }, 'cutwater');
      // a cap stone: the same nose outline a hand wider, a slab on top
      const a2 = F.at(s * W / 2 - s * 0.05, 0, ul - 0.12), c2 = F.at(s * W / 2 - s * 0.05, 0, ur + 0.12), t2 = F.at(s * (W / 2 + B.cut + 0.15), 0, mid);
      F.add({ s: 'prism', m: B.cap[0], t: B.cap[1], pts: [[a2[0], a2[2]], [c2[0], c2[2]], [t2[0], t2[2]]].map(([x, z]) => [r3(x), r3(z)]), h: 0.22, p: [0, r3(top + 0.11), 0] }, 'cutwater cap');
      F.box('cutwater', s * (W / 2 + B.cut / 2), mid, B.cut, ur - ul, F.base, top);
    }
    F.box('pier', 0, mid, W, ur - ul, F.base, Math.min(sorted[j].spring, sorted[j + 1].spring));
  }
  return sorted;
}
const archInfo = arches => arches.map(a => ({ ul: r3(a.ul), ur: r3(a.ur), spring: r3(a.spring), rise: r3(a.rise) }));

/** Square-sawn timber rails both sides: posts every `railEvery`, a top rail and a mid rail, their colliders. */
function squareRails(F, B, lat0 = 0.08) {
  const { L } = F, rp = Math.max(2, Math.round(L / B.railEvery)), rw = B.railW ?? 0.14;
  for (const s of [-1, 1]) {
    const lat = s * (F.W / 2 - lat0), ph = B.rail + 0.12;
    for (let i = 0; i <= rp; i++) { const u = 0.1 + (L - 0.2) * i / rp; F.add({ s: 'box', m: B.post[0], t: B.post[1], w: r3(rw + 0.04), h: r3(ph + 0.1), d: r3(rw + 0.04), p: F.at(lat, F.yAt(u) - 0.1 + (ph + 0.1) / 2, u), r: [0, r3(F.yaw), 0] }, 'rail post'); }
    F.prism(F.band(B.rail - rw / 2, B.rail + rw / 2, 0, L, 0.06), rw, lat, B.beam, 'rail');
    F.prism(F.band(B.rail * 0.5 - rw * 0.4, B.rail * 0.5 + rw * 0.4, 0, L, 0.06), rw * 0.8, lat, B.beam, 'mid rail');
    F.railBoxes(lat, rw + 0.04, 0, B.rail + rw / 2 + 0.02);
  }
}

/** Stone abutment blocks at both ends (down to the base, up to `top(u)`), and their colliders. */
function abutments(F, top, look) {
  for (const u of [0.6, F.L - 0.6]) {
    const t = top(u);
    if (t - F.base < 0.2) continue;
    F.add({ s: 'box', m: look[0], t: look[1], w: r3(F.W + 0.3), h: r3(t - F.base), d: 1.2, p: F.at(0, (t + F.base) / 2, u), r: [0, r3(F.yaw), 0] }, 'abutment');
    F.box('abutment', 0, u, F.W + 0.3, 1.2, F.base, t);
  }
}

/** How many arches a span gets: data `arches` [min, max] by the span per arch, never an opening under `minArch` m. */
export function archCount(L, B, given = null) {
  if (given) return given;
  const [lo, hi] = B.arches, room = L - 2 * B.abut + B.pier;
  const fit = Math.round(room / (B.span + B.pier)), most = Math.max(1, Math.floor(room / ((B.minArch ?? 2) + B.pier)));
  return Math.max(1, Math.min(most, Math.max(lo, Math.min(hi, fit))));
}

// ---------------------------------------------------------------- the kinds
const KINDS = {
  covered(b, B) {
    const F = frameOf(b, B), { W, L } = F, th = B.thick;
    F.prism(F.band(-th, 0), W, 0, B.deck, 'bridge deck', { top: B.top, down: 'planks' });
    for (const s of [-1, 1]) F.prism(F.band(-th - B.stringer, -th + 0.02, 0, L, 0.05), 0.3, s * (W / 2 - 0.4), B.beam, 'stringer');
    // abutments at both ends, piers between on a long one (stone, down to the base)
    const piers = Math.max(0, Math.round(L / B.spacing) - 1);
    const stops = [0.7, ...Array.from({ length: piers }, (_, i) => L * (i + 1) / (piers + 1)), L - 0.7];
    stops.forEach((u, i) => {
      const top = F.yAt(u) - th - B.stringer, len = i === 0 || i === stops.length - 1 ? 1.4 : 1.2;
      if (top - F.base < 0.2) return;
      F.add({ s: 'box', m: B.abut[0], t: B.abut[1], w: r3(W + 0.3), h: r3(top - F.base), d: len, p: F.at(0, (top + F.base) / 2, u), r: [0, r3(F.yaw), 0] }, i === 0 || i === stops.length - 1 ? 'abutment' : 'pier');
      F.box(i === 0 || i === stops.length - 1 ? 'abutment' : 'pier', 0, u, W + 0.3, len, F.base, top);
    });
    // walls: posts, low boards, a window strip, upper boards, a top plate
    const np = Math.max(2, Math.round(L / B.postEvery));
    for (const s of [-1, 1]) {
      const latB = s * (W / 2 + 0.05);
      F.prism(F.band(-th - 0.06, B.sill), 0.08, latB, B.boards, 'side boards');
      F.prism(F.band(B.sill + B.window, B.wall), 0.08, latB, B.boards, 'side boards');
      F.prism(F.band(B.sill - 0.05, B.sill + 0.06), 0.14, s * (W / 2 + 0.03), B.trim, 'window sill');
      F.prism(F.band(B.wall - 0.16, B.wall + 0.04), 0.24, s * (W / 2 - 0.04), B.beam, 'top plate');
      for (let i = 0; i <= np; i++) { const u = 0.12 + (L - 0.24) * i / np; F.add({ s: 'box', m: B.post[0], t: B.post[1], w: 0.18, h: r3(B.wall), d: 0.18, p: F.at(s * (W / 2 - 0.06), F.yAt(u) + B.wall / 2 - 0.02, u), r: [0, r3(F.yaw), 0] }, 'wall post'); }
      F.railBoxes(s * (W / 2 - 0.02), 0.2, -0.05, B.wall);
    }
    // the gable roof: two shingled slabs along the bridge, gable boards at both ends, a ridge board
    const hw = W / 2 + 0.1, rise = hw * B.pitch, ang = Math.atan2(rise, hw), slope = (hw + B.eave) / Math.cos(ang);
    const pitchAlong = -Math.atan2(F.yb - F.ya, L), yMid = (F.ya + F.yb) / 2 + B.wall;
    for (const s of [-1, 1]) {
      const cLat = s * (hw + B.eave) / 2, cy = yMid + rise - Math.tan(ang) * Math.abs(cLat) + B.roofThick / 2 / Math.cos(ang);
      F.add({ s: 'box', m: B.roof[0], t: B.roof[1], w: r3(slope), h: B.roofThick, d: r3(L + 2 * B.eave), p: F.at(cLat, cy, L / 2), r: [r3(pitchAlong), r3(F.yaw), r3(-s * ang)] }, 'roof');
    }
    F.add({ s: 'box', m: B.ridge[0], t: B.ridge[1], w: 0.3, h: 0.2, d: r3(L + 2 * B.eave + 0.1), p: F.at(0, yMid + rise + B.roofThick + 0.04, L / 2), r: [r3(pitchAlong), r3(F.yaw), 0] }, 'ridge');
    for (const u of [0.05, L - 0.05]) {
      const y0 = F.yAt(u) + B.wall;
      F.across([[-hw, r3(y0)], [hw, r3(y0)], [0, r3(y0 + rise)]], 0.08, u, B.boards, 'gable');
      F.across([[-hw, r3(y0 - 0.22)], [hw, r3(y0 - 0.22)], [hw, r3(y0)], [-hw, r3(y0)]], 0.12, u, B.trim, 'portal beam');
    }
    return finish(F, b, 'covered', B);
  },

  trestle(b, B) {
    const F = frameOf(b, B), { W, L } = F, th = B.thick;
    F.prism(F.band(-th, 0), W, 0, B.deck, 'bridge deck', { top: B.top, down: 'planks' });
    for (const s of [-1, 1]) F.prism(F.band(-th - B.stringer, -th + 0.02, 0, L, 0.05), 0.26, s * (W / 2 - 0.3), B.beam, 'stringer');
    const nb = Math.max(1, Math.round(L / B.spacing));
    for (let i = 0; i <= nb; i++) {
      const u = Math.min(L - 0.3, Math.max(0.3, L * i / nb)), top = F.yAt(u) - th - B.stringer, h = top - F.base;
      if (h < 0.4) continue;
      const latT = W / 2 - 0.3, latB = latT + B.batter * h;
      for (const s of [-1, 1]) {
        F.add(beam(F.at(s * latT, top, u), F.at(s * latB, F.base, u), 0.26, 0.26, B.post[0], B.post[1], 'trestle post'), 'trestle post');
        F.add({ s: 'box', m: B.pad[0], t: B.pad[1], w: 0.7, h: 0.4, d: 0.7, p: F.at(s * latB, F.base + 0.05, u), r: [0, r3(F.yaw), 0] }, 'footing');
        F.box('trestle post', s * (latT + latB) / 2, u, Math.abs(latB - latT) + 0.34, 0.34, F.base, top);
      }
      F.add({ s: 'box', m: B.beam[0], t: B.beam[1], w: r3(W + 0.2), h: 0.24, d: 0.3, p: F.at(0, top - 0.1, u), r: [0, r3(F.yaw), 0] }, 'cap beam');
      // tiers: a tie across every `tie` m down, an X brace in each tier (on the up- and downstream faces)
      const tiers = Math.max(1, Math.round(h / B.tie)), levels = Array.from({ length: tiers + 1 }, (_, k) => top - h * k / tiers);
      levels.forEach((y, k) => {
        if (k === 0) return;
        const w = latT + B.batter * (top - y);
        F.add({ s: 'box', m: B.beam[0], t: B.beam[1], w: r3(2 * w + 0.3), h: 0.18, d: 0.14, p: F.at(0, y + (k === tiers ? 0.25 : 0), u + 0.2), r: [0, r3(F.yaw), 0] }, 'tie');
      });
      for (let k = 0; k < tiers; k++) {
        const ya = levels[k] - 0.15, yb = levels[k + 1] + 0.25, wa = latT + B.batter * (top - ya), wb = latT + B.batter * (top - yb);
        F.add(beam(F.at(-wa, ya, u - 0.2), F.at(wb, yb, u - 0.2), 0.1, 0.12, B.beam[0], B.beam[1], 'brace'), 'brace');
        F.add(beam(F.at(wa, ya, u - 0.32), F.at(-wb, yb, u - 0.32), 0.1, 0.12, B.beam[0], B.beam[1], 'brace'), 'brace');
      }
    }
    if (b.rails !== false) {
      const rp = Math.max(2, Math.round(L / B.railEvery));
      for (const s of [-1, 1]) {
        const lat = s * (W / 2 - 0.08), ph = B.rail + 0.2;
        for (let i = 0; i <= rp; i++) { const u = 0.1 + (L - 0.2) * i / rp; F.add({ s: 'box', m: B.post[0], t: B.post[1], w: 0.12, h: r3(ph), d: 0.12, p: F.at(lat, F.yAt(u) - 0.1 + ph / 2, u), r: [0, r3(F.yaw), 0] }, 'rail post'); }
        F.prism(F.band(B.rail - 0.06, B.rail + 0.06, 0, L, 0.07), 0.1, lat, B.beam, 'rail');
        F.prism(F.band(B.rail * 0.5 - 0.04, B.rail * 0.5 + 0.04, 0, L, 0.07), 0.07, lat, B.beam, 'rail');
        F.railBoxes(lat, 0.12, 0, B.rail + 0.1);
      }
    }
    return finish(F, b, 'trestle', B);
  },

  footbridge(b, B) {
    const sag = b.sag ?? B.sag;
    const F = frameOf(b, B, (u, { L, ya, yb }) => ya + (yb - ya) * u / L - sag * Math.sin(Math.PI * u / L)), { W, L } = F, th = B.thick;
    F.prism(F.band(-th, 0), W, 0, B.deck, 'bridge deck', { top: B.top, down: 'planks' });
    for (const s of [-1, 1]) F.prism(F.band(-th - B.logH, -th + 0.02, 0, L, 0.02), 0.24, s * (W / 2 - 0.22), B.log, 'log');
    // four end posts, rope hand-lines from post top to post top sagging with the deck, rope hangers down to the deck edge
    const ends = [0.12, L - 0.12], postLat = W / 2 + 0.06;
    for (const s of [-1, 1]) {
      for (const u of ends) F.add({ s: 'cyl', m: B.post[0], t: B.post[1], rt: 0.09, rb: 0.11, h: r3(B.postH + 0.7), n: 7, p: F.at(s * postLat, F.yAt(u) - 0.7 + (B.postH + 0.7) / 2, u) }, 'rope post');
      for (const u of ends) F.box('rope post', s * postLat, u, 0.24, 0.24, F.yAt(u) - 0.7, F.yAt(u) + B.postH);
      const ropeY = (u, lift) => F.yAt(u) + lift;
      const m = Math.max(6, Math.ceil(L / 0.8));
      for (const [lift, r] of [[B.rail, B.ropeR], [B.rail * 0.5, B.ropeR * 0.8]]) for (let i = 0; i < m; i++) {
        const u0 = ends[0] + (ends[1] - ends[0]) * i / m, u1 = ends[0] + (ends[1] - ends[0]) * (i + 1) / m;
        rope(F, F.at(s * postLat, ropeY(u0, lift + (i === 0 ? B.postH - B.rail - 0.05 : 0) * (lift === B.rail ? 1 : 0)), u0), F.at(s * postLat, ropeY(u1, lift + (i === m - 1 ? B.postH - B.rail - 0.05 : 0) * (lift === B.rail ? 1 : 0)), u1), r, B.rope);
      }
      const nh = Math.max(2, Math.round(L / B.hangEvery));
      for (let i = 1; i < nh; i++) { const u = L * i / nh; rope(F, F.at(s * (W / 2 - 0.02), F.yAt(u) - 0.02, u), F.at(s * postLat, F.yAt(u) + B.rail, u), B.ropeR * 0.6, B.rope, 'hanger'); }
      F.railBoxes(s * postLat, 0.12, 0, B.rail + 0.05, ends[0], ends[1]);
    }
    return finish(F, b, 'footbridge', B);
  },

  stepping(b, B) {
    const ramp = B.ramp;
    const water = b.water ?? Math.min(b.ya ?? b.y ?? 0, b.yb ?? b.y ?? 0) - 0.3;
    const level = water + B.above;
    const F = frameOf(b, B, (u, { L, ya, yb }) => {
      const r = Math.min(Math.max(ramp, Math.abs(ya - level) * 4, Math.abs(yb - level) * 4), L / 2);
      if (u < r) return ya + (level - ya) * smooth(u / r);
      if (u > L - r) return yb + (level - yb) * smooth((L - u) / r);
      return level;
    });
    const R = rng(((b.seed ?? 7) * 7919 + Math.round(F.L * 100)) >>> 0), { L } = F;
    const n = Math.max(2, Math.round(L / B.every)), stones = [];
    for (let i = 0; i <= n; i++) {
      const u = L * i / n, top = F.yAt(u), size = B.size[0] + (B.size[1] - B.size[0]) * R(), lat = (R() - 0.5) * 0.24;
      const bot = Math.min(F.base, top - 0.4), h = top - bot;
      F.add({ s: 'cyl', m: B.stone[0], t: B.stone[1], rt: r3(size / 2), rb: r3(size / 2 + 0.08), h: r3(h), n: 7, p: F.at(lat, bot + h / 2, u), r: [0, r3(R() * 3), 0] }, 'stepping stone');
      stones.push({ u: r3(u), y: r3(top), r: r3(size / 2) });
    }
    // the walked line is ON the stones: one point per stone (a stride apart), ends at the banks
    const deck = stones.map(s => F.at(0, s.y, s.u));
    return finish(F, b, 'stepping', B, { deck, stones, wet: true });
  },

  ford(b, B) {
    const ramp = B.ramp;
    const water = b.water ?? Math.min(b.ya ?? b.y ?? 0, b.yb ?? b.y ?? 0) - 0.2;
    const bed = water - (b.dip ?? B.dip);
    const F = frameOf(b, B, (u, { L, ya, yb }) => {
      const r = Math.min(Math.max(ramp, Math.abs(ya - bed) * 4, Math.abs(yb - bed) * 4), L / 2.2);
      if (u < r) return ya + (bed - ya) * smooth(u / r);
      if (u > L - r) return yb + (bed - yb) * smooth((L - u) / r);
      return bed;
    }), { W, L } = F;
    F.prism(F.band(-0.35, 0), W, 0, B.side, 'ford bed', { top: B.bed });
    const ne = Math.max(1, Math.round(L / B.every));
    for (const s of [-1, 1]) for (let i = 0; i <= ne; i++) {
      const u = L * i / ne, y0 = F.yAt(u) - 0.25, top = Math.max(F.yAt(u), water) + B.stake * 0.7;
      F.add({ s: 'cyl', m: B.post[0], t: B.post[1], rt: 0.06, rb: 0.08, h: r3(top - y0), n: 6, p: F.at(s * (W / 2 + 0.25), (top + y0) / 2, u) }, 'ford stake');
      F.box('ford stake', s * (W / 2 + 0.25), u, 0.16, 0.16, y0, top);
    }
    return finish(F, b, 'ford', B, { wet: true, water: r3(water) });
  },

  viaduct(b, B) {
    const F = frameOf(b, B), { W, L } = F;
    const spans = b.spans ?? Math.max(2, Math.round((L - 2 * B.abut) / (B.span + B.pier)));
    const arches = archBody(F, { spans, pier: B.pier, abut: B.abut, crown: B.crown, look: B.body, top: B.top, thick: W });
    // cutwaters: a pointed nose on each pier, up- and downstream, up to just under the springing
    const sorted = cutwaters(F, B, arches, W);
    if (b.rails !== false) parapets(F, B);
    return finish(F, b, 'viaduct', B, { arches: sorted.map(a => ({ ul: r3(a.ul), ur: r3(a.ur), spring: r3(a.spring), rise: r3(a.rise) })) });
  },

  humpback(b, B) {
    // the hump: steep but walkable (at most 12% of the span, so the slope stays under ~21°)
    const F = frameOf({ ...b, arch: b.arch ?? Math.min(B.arch, Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) * 0.12) }, B), { W, L } = F;
    const arches = archBody(F, { spans: 1, pier: 0, abut: Math.min(B.abut, L * 0.2), crown: B.crown, look: B.body, top: B.top, thick: W });
    for (const A of arches) for (const s of [-1, 1]) archRing(F, A, B.ringW, s * (W / 2 + 0.03), B.ring);
    if (b.rails !== false) parapets(F, B);
    return finish(F, b, 'humpback', B, { arches: arches.map(a => ({ ul: r3(a.ul), ur: r3(a.ur), spring: r3(a.spring), rise: r3(a.rise) })) });
  },

  drawbridge(b, B) {
    const F = frameOf(b, B, (u, { L, ya, yb }) => ya + (yb - ya) * u / L), { W, L } = F, th = B.thick;
    const raised = !!(b.raised ?? B.raised), land = Math.min(B.landingLen, L * 0.3), hingeU = L;
    // the landing on the outer bank (stone, its top cobbles = the walked line up to the leaf)
    F.prism([[0, r3(F.yAt(0))], [r3(land), r3(F.yAt(land))], [r3(land), r3(F.base)], [0, r3(F.base)]], W + 0.4, 0, B.landing, 'landing', { top: B.landingTop });
    F.box('landing', 0, land / 2, W + 0.4, land, F.base, F.yAt(land) - 0.02);
    // two pillars at the hinge end, chains from the leaf tip to their tops
    const pl = W / 2 + B.pillar / 2 + 0.05, yH = F.yAt(hingeU);
    for (const s of [-1, 1]) {
      F.add({ s: 'box', m: B.stone[0], t: B.stone[1], w: B.pillar, h: r3(yH + B.pillarH - F.base), d: B.pillar, p: F.at(s * pl, (F.base + yH + B.pillarH) / 2, L - B.pillar / 2), r: [0, r3(F.yaw), 0] }, 'pillar');
      F.add({ s: 'box', m: B.cap[0], t: B.cap[1], w: r3(B.pillar + 0.2), h: 0.24, d: r3(B.pillar + 0.2), p: F.at(s * pl, yH + B.pillarH + 0.12, L - B.pillar / 2), r: [0, r3(F.yaw), 0] }, 'pillar cap');
      F.box('pillar', s * pl, L - B.pillar / 2, B.pillar, B.pillar, F.base, yH + B.pillarH + 0.24);
    }
    const leafLen = hingeU - land;
    if (!raised) {
      F.prism(F.band(-th, 0, land, hingeU), W, 0, B.under, 'leaf', { top: B.leaf });
      for (let i = 0; i < B.bands; i++) { const u = land + 0.3 + (leafLen - 0.6) * i / Math.max(1, B.bands - 1); F.add({ s: 'box', m: B.band[0], t: B.band[1], w: r3(W + 0.04), h: 0.03, d: 0.16, p: F.at(0, F.yAt(u) + 0.012, u), r: [r3(-Math.atan2(F.yb - F.ya, L)), r3(F.yaw), 0] }, 'iron strap'); }
      for (const s of [-1, 1]) rope(F, F.at(s * (W / 2 - 0.15), F.yAt(land + 0.25) + 0.05, land + 0.25), F.at(s * (pl - B.pillar / 2), yH + B.pillarH - 0.3, L - B.pillar / 2), 0.05, B.chain, 'chain');
    } else {
      // stood up at the hinge: a wall of planks closing the gate passage
      F.add({ s: 'box', m: B.leaf[0], t: B.leaf[1], w: W, h: r3(leafLen), d: th, p: F.at(0, yH + leafLen / 2, hingeU - th / 2), r: [0, r3(F.yaw), 0] }, 'leaf');
      F.box('leaf', 0, hingeU - th / 2, W, th, yH, yH + leafLen);
      for (const s of [-1, 1]) rope(F, F.at(s * (W / 2 - 0.15), yH + leafLen - 0.25, hingeU - th), F.at(s * (pl - B.pillar / 2), yH + B.pillarH - 0.3, L - B.pillar / 2), 0.05, B.chain, 'chain');
    }
    const deck = raised ? F.us.filter(u => u <= land).map(u => F.at(0, F.yAt(u), u)) : F.us.map(u => F.at(0, F.yAt(u), u));
    return finish(F, b, 'drawbridge', B, { deck, raised, open: !raised, landing: r3(land) });
  },

  culvert(b, B) {
    const F = frameOf(b, B), { W, L } = F;
    const hole = Math.min(b.hole ?? B.hole, L - 1.2), abut = (L - hole) / 2;
    const arches = archBody(F, { spans: 1, pier: 0, abut, crown: B.crown, look: B.body, top: B.top, thick: W + 2 * B.wing });
    for (const A of arches) for (const s of [-1, 1]) archRing(F, A, 0.25, s * (W / 2 + B.wing + 0.03), B.ring, 'culvert ring');
    for (const s of [-1, 1]) {
      const lat = s * (W / 2 + B.wing - B.kerbW / 2);
      F.prism(F.band(-0.02, B.kerbH, 0, L, 0.05), B.kerbW, lat, B.kerb, 'kerb');
      F.railBoxes(lat, B.kerbW, -0.02, B.kerbH);
    }
    return finish(F, b, 'culvert', B, { hole: r3(hole), arches: arches.map(a => ({ ul: r3(a.ul), ur: r3(a.ur), spring: r3(a.spring), rise: r3(a.rise) })) });
  },

  // ---- flat-deck (rectangular) and wide-span kinds, 2026-12-08
  'flat-timber'(b, B) {
    const F = frameOf(b, B), { W, L } = F, th = B.thick;
    F.prism(F.band(-th, 0), W, 0, B.deck, 'bridge deck', { top: B.top, down: 'planks' });
    for (const s of [-1, 1]) F.prism(F.band(-th - B.stringer, -th + 0.02, 0, L, 0.05), 0.24, s * (W / 2 - 0.3), B.beam, 'stringer');
    const under = u => F.yAt(u) - th - B.stringer;
    abutments(F, under, B.sill);
    // square bents between the banks: two posts, a cap beam, a diagonal brace when tall
    const nb = Math.max(1, Math.round(L / B.spacing)), lat = W / 2 - 0.3;
    for (let i = 1; i < nb; i++) {
      const u = L * i / nb, top = under(u), h = top - F.base;
      if (h < 0.3) continue;
      for (const s of [-1, 1]) {
        F.add({ s: 'box', m: B.post[0], t: B.post[1], w: B.postW, h: r3(h), d: B.postW, p: F.at(s * lat, F.base + h / 2, u), r: [0, r3(F.yaw), 0] }, 'bridge post');
        F.box('bridge post', s * lat, u, B.postW + 0.04, B.postW + 0.04, F.base, top);
      }
      F.add({ s: 'box', m: B.beam[0], t: B.beam[1], w: r3(W + 0.2), h: 0.24, d: 0.3, p: F.at(0, top - 0.12, u), r: [0, r3(F.yaw), 0] }, 'cap beam');
      if (h > 1.4) F.add(beam(F.at(-lat, F.base + 0.3, u + 0.2), F.at(lat, top - 0.3, u + 0.2), 0.1, 0.14, B.beam[0], B.beam[1], 'brace'), 'brace');
    }
    if (b.rails !== false) squareRails(F, B);
    return finish(F, b, 'flat-timber', B);
  },

  'flat-stone'(b, B) {
    const F = frameOf(b, B), { W, L } = F, th = B.thick;
    F.prism(F.band(-th, 0), W, 0, B.slab, 'bridge deck', { top: B.top });
    // square piers between, abutments at the ends (slabs laid pier to pier)
    const n = Math.max(1, Math.round(L / B.spacing));
    const stops = [0.55, ...Array.from({ length: n - 1 }, (_, i) => L * (i + 1) / n), L - 0.55];
    stops.forEach((u, i) => {
      const end = i === 0 || i === stops.length - 1, top = F.yAt(u) - th, h = top - F.base;
      if (h < 0.2) return;
      const d = end ? 1.1 : B.pierD, w = W + (end ? 0.3 : 0.2), tag = end ? 'abutment' : 'pier';
      F.add({ s: 'box', m: B.pier[0], t: B.pier[1], w: r3(w), h: r3(h), d, p: F.at(0, F.base + h / 2, u), r: [0, r3(F.yaw), 0] }, tag);
      F.box(tag, 0, u, w, d, F.base, top);
      if (!end && h > 0.5) F.add({ s: 'box', m: B.cap[0], t: B.cap[1], w: r3(W + 0.4), h: 0.16, d: r3(d + 0.2), p: F.at(0, top - 0.1, u), r: [0, r3(F.yaw), 0] }, 'pier cap');
    });
    if (b.rails !== false) {
      parapets(F, B);
      // square pillars at the four corners, a little taller than the parapet
      for (const s of [-1, 1]) for (const u of [B.pillar / 2, L - B.pillar / 2]) {
        const lat = s * (W / 2 - B.pthick / 2 + 0.04), y0 = F.yAt(u) - 0.06, hh = B.rail + 0.18 + B.pillarUp;
        F.add({ s: 'box', m: B.pier[0], t: B.pier[1], w: r3(B.pillar), h: r3(hh), d: r3(B.pillar), p: F.at(lat, y0 + hh / 2, u), r: [0, r3(F.yaw), 0] }, 'end pillar');
        F.add({ s: 'box', m: B.cap[0], t: B.cap[1], w: r3(B.pillar + 0.12), h: 0.1, d: r3(B.pillar + 0.12), p: F.at(lat, y0 + hh + 0.05, u), r: [0, r3(F.yaw), 0] }, 'pillar cap');
        F.box('end pillar', lat, u, B.pillar, B.pillar, y0, y0 + hh);
      }
    }
    return finish(F, b, 'flat-stone', B);
  },

  'multi-arch'(b, B) {
    const L0 = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
    const F = frameOf({ ...b, arch: b.arch ?? Math.min(B.arch, L0 * 0.025) }, B), { W, L } = F;
    const arches = archBody(F, { spans: archCount(L, B, b.spans), pier: B.pier, abut: B.abut, crown: B.crown, look: B.body, top: B.top, thick: W });
    for (const A of arches) for (const s of [-1, 1]) archRing(F, A, B.ringW, s * (W / 2 + 0.03), B.ring);
    const sorted = cutwaters(F, B, arches, W);
    if (b.rails !== false) parapets(F, B);
    return finish(F, b, 'multi-arch', B, { arches: archInfo(sorted) });
  },

  'long-trestle'(b, B) {
    const F = frameOf(b, B), { W, L } = F, th = B.thick, gb = -th - B.girderH, gl = W / 2 - 0.22;
    F.prism(F.band(-th, 0), W, 0, B.deck, 'bridge deck', { top: B.top, down: 'planks' });
    for (const s of [-1, 1]) F.prism(F.band(gb, -th + 0.02, 0, L, 0.04), 0.34, s * gl, B.girder, 'girder');
    F.prism(F.band(-th - B.girderH * 0.6, -th + 0.02, 0, L, 0.05), 0.24, 0, B.beam, 'stringer');
    const under = u => F.yAt(u) + gb;
    abutments(F, under, B.abut);
    // pile piers: a row of square posts across, a cap beam, X braces across, knee braces up to the girders
    const nb = Math.max(2, Math.round(L / B.spacing)), half = W / 2 - 0.3, pw = B.postW;
    const lats = Array.from({ length: B.posts }, (_, k) => -half + 2 * half * k / (B.posts - 1));
    for (let i = 1; i < nb; i++) {
      const u = L * i / nb, top = under(u), h = top - F.base;
      if (h < 0.4) continue;
      for (const lat of lats) {
        F.add({ s: 'box', m: B.post[0], t: B.post[1], w: pw, h: r3(h), d: pw, p: F.at(lat, F.base + h / 2, u), r: [0, r3(F.yaw), 0] }, 'pile');
        F.add({ s: 'box', m: B.pad[0], t: B.pad[1], w: 0.6, h: 0.3, d: 0.6, p: F.at(lat, F.base + 0.1, u), r: [0, r3(F.yaw), 0] }, 'footing');
        F.box('pile', lat, u, pw + 0.04, pw + 0.04, F.base, top);
      }
      F.add({ s: 'box', m: B.beam[0], t: B.beam[1], w: r3(W + 0.5), h: 0.3, d: 0.36, p: F.at(0, top - 0.15, u), r: [0, r3(F.yaw), 0] }, 'cap beam');
      if (h > 1.2) for (const [d, sgn] of [[pw / 2 + 0.06, 1], [-pw / 2 - 0.06, -1]]) F.add(beam(F.at(-half * sgn, F.base + 0.4, u + d), F.at(half * sgn, top - 0.45, u + d), 0.1, 0.14, B.beam[0], B.beam[1], 'brace'), 'brace');
      if (h > 3) F.add({ s: 'box', m: B.beam[0], t: B.beam[1], w: r3(2 * half + 0.4), h: 0.18, d: 0.14, p: F.at(0, F.base + h * 0.5, u - pw / 2 - 0.08), r: [0, r3(F.yaw), 0] }, 'tie');
      const k = Math.min(B.knee, h * 0.6);
      if (k > 0.4) for (const s of [-1, 1]) for (const d of [-1, 1]) F.add(beam(F.at(s * half, top - k, u + d * pw / 2), F.at(s * half, top - 0.02, u + d * k), 0.12, 0.14, B.beam[0], B.beam[1], 'knee brace'), 'knee brace');
    }
    if (b.rails !== false) squareRails(F, B, 0.1);
    return finish(F, b, 'long-trestle', B);
  },

  'wide-road'(b, B) {
    const L0 = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
    const F = frameOf({ ...b, arch: b.arch ?? Math.min(B.arch, L0 * 0.02) }, B), { W, L } = F;
    const arches = archBody(F, { spans: archCount(L, B, b.spans), pier: B.pier, abut: B.abut, crown: B.crown, look: B.body, top: B.top, thick: W, riseK: B.riseK });
    for (const A of arches) for (const s of [-1, 1]) archRing(F, A, B.ringW, s * (W / 2 + 0.03), B.ring);
    const sorted = cutwaters(F, B, arches, W);
    if (b.rails !== false) {
      parapets(F, B);
      // raised footways inside the parapets (a kerb, flagstones on top): the carts keep to the cobbled middle
      const fw = Math.min(B.footway, W * 0.16);
      for (const s of [-1, 1]) F.prism(F.band(-0.05, B.footH, 0, L, 0.02), fw, s * (W / 2 - B.pthick - fw / 2 + 0.02), B.kerb, 'footway', { top: B.walk });
      // lamps on the parapet tops: both ends and over every pier
      const lampUs = [0.6, L - 0.6, ...sorted.slice(0, -1).map((a, j) => (a.ur + sorted[j + 1].ul) / 2)];
      for (const s of [-1, 1]) for (const u of lampUs) {
        const lat = s * (W / 2 - B.pthick / 2 + 0.04), y = F.yAt(u) + B.rail + 0.12;
        F.add({ s: 'cyl', m: B.lamp[0], t: B.lamp[1], rt: 0.05, rb: 0.08, h: 2.2, n: 6, p: F.at(lat, y + 1.1, u) }, 'lamp');
        F.add({ s: 'box', m: B.light[0], t: B.light[1], w: 0.26, h: 0.34, d: 0.26, p: F.at(lat, y + 2.37, u), r: [0, r3(F.yaw), 0] }, 'lamp light');
        F.add({ s: 'cone', m: B.lamp[0], t: B.lamp[1], rb: 0.24, h: 0.2, n: 4, p: F.at(lat, y + 2.64, u), r: [0, r3(F.yaw + Math.PI / 4), 0] }, 'lamp');
      }
    }
    return finish(F, b, 'wide-road', B, { arches: archInfo(sorted), footway: r3(Math.min(B.footway, W * 0.16)) });
  },
};

/** A rope / chain: a thin cylinder from a to b (world points). */
function rope(F, a, c, r, look, tag = 'rope') {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], l = Math.hypot(dx, dy, dz);
  F.add({ s: 'cyl', m: look[0], t: look[1], rt: r3(r), rb: r3(r), h: r3(l + r), n: 5, p: [r3((a[0] + c[0]) / 2), r3((a[1] + c[1]) / 2), r3((a[2] + c[2]) / 2)], r: [r3(Math.atan2(Math.hypot(dx, dz), dy)), r3(Math.atan2(dx, dz)), 0] }, tag);
}

/** describeBridge for the kinds in js/bridge-data.js (describe.js calls this; games call describeBridge). */
export function describeMoreBridge(b, S) {
  const B = bridgeKind(b.kind, S);
  if (!B) return describeBridge({ ...b, kind: 'wood' }, S);
  return KINDS[b.kind](b, B);
}
