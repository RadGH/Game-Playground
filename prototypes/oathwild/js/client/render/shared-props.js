// Oathwild scenery drawn by the SHARED kits (2026-11-30, owner: "Fal.ai only used for characters going forward …
// Everything else should not be used in games and should be flagged as deprecated"). The fal scenery GLBs are gone from
// the game except the chests, the loot sack, the stolen goods and the respawn shrine; every other placed id is built
// here from a shared, textured kit — or, when no kit has the piece yet, by kit-props.js (Oathwild's own unit shapes).
//
//   SHARED[id]        { kit: 'housekit', kind, fit }   a House Kit prop (housekit/js/describe.js describeProp: Kenney
//                                                      pieces + the kit's own shapes, on the one painted atlas)
//                     { kit: 'housekit', fence }       a House Kit fence bay (describeFence) along the prop's x
//                     { kit: 'atlas', build, fit }     an Oathwild-only piece made of House Kit parts (same atlas,
//                                                      same tints) — weapon racks, sack piles
//                     { kit: 'biomekit', kind, look, fit, moss }   a Biome Kit rock / ruin / grave (biomekit/js/build.js
//                                                      buildProps: chiselled shapes with the painted rock picture)
//   SHARED_SOURCE[id] 'housekit:barrel' | 'biomekit:ruined_wall' | 'atlas:weapon-rack' — written into data/art.json `kit`
//   PLACED_IN_CODE    scenery ids the game places from code, not from data/placements.json (towns' training props,
//                     the graveyard's ruin pillars, the bridges' build) — tools and tests count them as placed
//   housekitParts(id, at, { S, size, pieceBox, groundAt }) → House Kit parts in the world (null for a non-House-Kit id)
//   biomekitItem(id, at, { PROPS, size }) → one buildProps() item
//
// SIZE. Every piece is fitted to its art.json `size` (the fal model's measured [wide, tall, deep] m — what the ground
// wear, crops and the scatter keep-out were laid out for), so nothing moves: fit 'h' = scale to that height, 'w' = to
// that longest ground side, 'none' = the kit's own size. Server colliders are the placements' own `r` (unchanged).
// FRAME. As everywhere in Oathwild: base at y = 0, FRONT looks down -Z, `facing` = rotation.y.
import { describeProp, describeFence, beam } from '../../../../../housekit/js/describe.js';

export const SHARED = {
  // ---- village (House Kit)
  barrel: { kit: 'housekit', kind: 'barrel', fit: 'h' },
  cart: { kit: 'housekit', kind: 'cart', fit: 'w' },
  'lamp-post': { kit: 'housekit', kind: 'lantern', fit: 'h' },
  'fish-rack': { kit: 'housekit', kind: 'fishrack', fit: 'w' },
  rowboat: { kit: 'housekit', kind: 'boat', fit: 'w' },
  'fence-rail': { kit: 'housekit', fence: 'wood' },
  // the smith's anvil: the House Kit's trade anvil on its stump (owner #250, 2026-12-03: "the anvil tip isn't connected" —
  // Oathwild's own builder hung its horn 8 cm off the body)
  anvil: { kit: 'housekit', kind: 'anvil', fit: 'h' },
  // ---- Oathwild pieces in House Kit parts (no kit has them yet)
  sacks: { kit: 'atlas', build: sackPile, fit: 'none' },
  'weapon-rack': { kit: 'atlas', build: weaponRack, fit: 'none' },
  // ---- graves, ruins, stones (Biome Kit)
  'gravestone-a': { kit: 'biomekit', kind: 'gravestone', look: 0, fit: 'h', moss: 0.25, tone: '#cbc5b9' },
  'gravestone-b': { kit: 'biomekit', kind: 'gravestone', look: 1, fit: 'h', moss: 0.25, tone: '#cbc5b9' },
  'gravestone-c': { kit: 'biomekit', kind: 'gravestone', look: 2, fit: 'h', moss: 0.25, tone: '#cbc5b9' },
  'ruin-wall': { kit: 'biomekit', kind: 'ruined_wall', look: 0, fit: 'w', moss: 0.45, tone: '#b4ada0' },
  // (ruin-arch stays on kit-props.js: the Biome Kit's ruined arch has its arch stones floating in the air, 2026-11-30)
  'ruin-pillar': { kit: 'biomekit', kind: 'ruined_pillar', look: 1, fit: 'h', moss: 0.4, tone: '#b4ada0' },
  'standing-stone-a': { kit: 'biomekit', kind: 'standing_stone', look: 0, fit: 'h', moss: 0.3 },
  'road-marker': { kit: 'biomekit', kind: 'stone_marker', look: 0, fit: 'h', moss: 0.2, tone: '#c2bcb0' },
  rubble: { kit: 'biomekit', kind: 'rock_cluster', look: 1, fit: 'w', moss: 0.3, tone: '#a29c90' },
};
const srcOf = e => e.kit === 'housekit' ? 'housekit:' + (e.kind || 'fence-' + e.fence) : e.kit === 'biomekit' ? 'biomekit:' + e.kind : null;
export const SHARED_SOURCE = Object.freeze(Object.fromEntries(Object.entries(SHARED).map(([id, e]) => [id, srcOf(e) || 'atlas:' + id])));
export const SHARED_IDS = Object.freeze(Object.keys(SHARED));

/** Town props drawn with the scenery (js/world/town.js kinds → art ids; world.js places them). */
export const TOWN_ART = Object.freeze({ rack: 'weapon-rack', banner: 'banner-village', dummy: 'scarecrow-post' });
/** Scenery ids the game places from code rather than data/placements.json. */
export const PLACED_IN_CODE = Object.freeze([...Object.values(TOWN_ART), 'ruin-pillar' /* js/world/regions/graveyard.js */]);

// ------------------------------------------------------------------------------------------- part helpers
const r3 = v => Math.round(v * 1000) / 1000;
/** A local part (x along the front, -z the front, y up from the ground) into the world, scaled by k about the foot. */
function place(o, x, y, z, f, k = 1) {
  const c = Math.cos(f), s = Math.sin(f), [lx, ly, lz] = o.p;
  const sc = o.sc || [1, 1, 1];
  return { ...o, p: [r3(x + (lx * c + lz * s) * k), r3(y + ly * k), r3(z + (-lx * s + lz * c) * k)], r: [o.r?.[0] || 0, r3((o.r?.[1] || 0) + f), o.r?.[2] || 0], ...(k !== 1 ? { sc: sc.map(v => r3(v * k)) } : {}) };
}
/** A world part scaled by k about the point (x, y, z). */
function scaleAbout(o, x, y, z, k) {
  if (k === 1) return o;
  const sc = o.sc || [1, 1, 1];
  return { ...o, p: [r3(x + (o.p[0] - x) * k), r3(y + (o.p[1] - y) * k), r3(z + (o.p[2] - z) * k)], sc: sc.map(v => r3(v * k)) };
}
/** Rough extent of one part about its own centre, after its scale: [half wide, bottom, top, half deep] (rotation ignored). */
function extent(o, pieceBox) {
  const sc = o.sc || [1, 1, 1];
  if (o.s === 'kit') { const b = pieceBox?.(o.kit + ':' + o.id); if (!b) return null; return [Math.max(-b[0], b[3]) * sc[0], b[1] * sc[1], b[4] * sc[1], Math.max(-b[2], b[5]) * sc[2]]; }
  if (o.s === 'box') return [o.w / 2 * sc[0], -o.h / 2 * sc[1], o.h / 2 * sc[1], o.d / 2 * sc[2]];
  if (o.s === 'cyl') { const r = Math.max(o.rt, o.rb); return [r * sc[0], -o.h / 2 * sc[1], o.h / 2 * sc[1], r * sc[2]]; }
  if (o.s === 'cone') return [o.rb * sc[0], -o.h / 2 * sc[1], o.h / 2 * sc[1], o.rb * sc[2]];
  if (o.s === 'blob') return [o.rad * sc[0], -o.rad * sc[1], o.rad * sc[1], o.rad * sc[2]];
  if (o.s === 'prism') { const r = Math.max(...o.pts.map(([a, b]) => Math.hypot(a, b))); return [r * sc[0], -o.h / 2 * sc[1], o.h / 2 * sc[1], r * sc[2]]; }
  return null;
}
/** Height above `y` and reach from (x, z) of world parts (a part with a long axis turned on its side reads its longest half). */
export function partsBounds(parts, x, y, z, pieceBox = null) {
  let top = 0, reach = 0, wide = 0;
  for (const o of parts) {
    const e = extent(o, pieceBox); if (!e) continue;
    const turned = Math.abs(o.r?.[0] || 0) > 0.4 || Math.abs(o.r?.[2] || 0) > 0.4;
    const half = turned ? Math.max(e[0], e[3], (e[2] - e[1]) / 2) : Math.max(e[0], e[3]);
    top = Math.max(top, o.p[1] - y + (turned ? half : e[2]));
    const d = Math.hypot(o.p[0] - x, o.p[2] - z) + half;
    reach = Math.max(reach, d); wide = Math.max(wide, d * 2);
  }
  return { top: r3(top), reach: r3(reach), wide: r3(wide) };
}
const fitScale = (how, want, have) => {
  if (how === 'none' || !want) return 1;
  const k = how === 'h' ? want[1] / Math.max(0.05, have.top) : Math.max(want[0], want[2]) / Math.max(0.05, have.wide);
  return Math.min(1.6, Math.max(0.6, k));
};

// ------------------------------------------------------------------------------------------- Oathwild atlas pieces
// tints multiply the atlas picture (House Kit convention: near-white = the picture's own colour)
const TIMBER = '#dcc4a8', PLANK = '#e8d0b0', IRON = '#c4c4c8', DARK_IRON = '#8a8a90', STEEL = '#c8ccd6';   // steel: painted, the atlas iron reads black
const P_ = (o, tag) => ({ ...o, tag });

/** A weapon rack: two A-frame ends, a top bar, a foot tray, swords, spears and an axe leaning on it, a shield at the end. */
function weaponRack(out) {
  const W = 1.5;
  for (const sx of [-1, 1]) {
    const x = sx * W / 2;
    out.push(beam([x, 0, -0.32], [x, 1.6, 0], 0.09, 0.09, 'timber', TIMBER, 'weapon rack'));
    out.push(beam([x, 0, 0.32], [x, 1.6, 0], 0.09, 0.09, 'timber', TIMBER, 'weapon rack'));
    out.push(P_({ s: 'box', m: 'timber', t: '#d0b496', w: 0.1, h: 0.08, d: 0.62, p: [x, 0.42, 0] }, 'weapon rack'));
  }
  out.push(P_({ s: 'cyl', m: 'timber', t: PLANK, rt: 0.05, rb: 0.05, h: W + 0.22, n: 6, p: [0, 1.56, 0], r: [0, 0, Math.PI / 2] }, 'weapon rack'));   // the top bar
  out.push(P_({ s: 'box', m: 'planks', t: PLANK, w: W - 0.06, h: 0.06, d: 0.36, p: [0, 0.42, -0.12] }, 'weapon rack'));                              // the foot tray
  out.push(P_({ s: 'box', m: 'timber', t: '#d0b496', w: W - 0.06, h: 0.12, d: 0.05, p: [0, 0.5, -0.29] }, 'weapon rack'));                            // its lip
  // leaning weapons: foot in the tray at the front, top resting on the bar
  const lean = (x, len) => { const a = Math.atan2(0.26, len); return { a, mid: [x, 0.45 + len / 2 * Math.cos(a), -0.22 + len / 2 * Math.sin(a)] }; };
  for (const [x, len] of [[-0.58, 1.72], [0.62, 1.62]]) {   // spears
    const { a, mid } = lean(x, len);
    out.push(P_({ s: 'cyl', m: 'timber', t: '#c8ac90', rt: 0.025, rb: 0.03, h: len, n: 6, p: mid, r: [a, 0, 0] }, 'spear'));
    out.push(P_({ s: 'cone', m: 'paint', t: STEEL, rb: 0.055, h: 0.3, n: 4, p: [x, 0.45 + (len + 0.15) * Math.cos(a), -0.22 + (len + 0.15) * Math.sin(a)], r: [a, 0, 0], sc: [1, 1, 0.35] }, 'spear head'));
  }
  for (const x of [-0.28, 0.02, 0.32]) {   // swords, hilt up
    const len = 1.08, { a } = lean(x, len);
    const up = t => [x, 0.45 + t * Math.cos(a), -0.22 + t * Math.sin(a)];
    out.push(P_({ s: 'box', m: 'paint', t: STEEL, w: 0.06, h: 0.78, d: 0.014, p: up(0.42), r: [a, 0, 0] }, 'sword'));
    out.push(P_({ s: 'box', m: 'iron', t: DARK_IRON, w: 0.24, h: 0.035, d: 0.04, p: up(0.83), r: [a, 0, 0] }, 'sword guard'));
    out.push(P_({ s: 'cyl', m: 'cloth', t: '#7a4a32', rt: 0.022, rb: 0.022, h: 0.2, n: 6, p: up(0.95), r: [a, 0, 0] }, 'sword grip'));
    out.push(P_({ s: 'blob', m: 'iron', t: '#d8c070', rad: 0.035, p: up(len) }, 'sword pommel'));
  }
  { // an axe
    const x = -0.82 + 0.2, len = 1.2, { a } = lean(x, len);
    const up = t => [x, 0.45 + t * Math.cos(a), -0.22 + t * Math.sin(a)];
    out.push(P_({ s: 'cyl', m: 'timber', t: '#c8ac90', rt: 0.028, rb: 0.028, h: len, n: 6, p: up(len / 2), r: [a, 0, 0] }, 'axe'));
    out.push(P_({ s: 'box', m: 'paint', t: STEEL, w: 0.24, h: 0.2, d: 0.025, p: [x + 0.1, ...up(len - 0.12).slice(1)], r: [a, 0, 0] }, 'axe head'));
  }
  // a round shield leaning on the right end
  out.push(P_({ s: 'cyl', m: 'paint', t: '#9a3a2e', rt: 0.36, rb: 0.36, h: 0.05, n: 14, p: [W / 2 + 0.2, 0.37, -0.34], r: [Math.PI / 2 - 0.28, 0.25, 0] }, 'shield'));
  out.push(P_({ s: 'cyl', m: 'iron', t: DARK_IRON, rt: 0.38, rb: 0.38, h: 0.03, n: 14, p: [W / 2 + 0.2, 0.37, -0.345], r: [Math.PI / 2 - 0.28, 0.25, 0] }, 'shield rim'));
  out.push(P_({ s: 'blob', m: 'iron', t: IRON, rad: 0.08, sc: [1, 1, 0.6], p: [W / 2 + 0.17, 0.39, -0.38] }, 'shield boss'));
}

/** A pile of grain sacks: four tied sacks, two lying, two standing, one slumped on top (local frame, ~1.5 x 0.9 x 1.6 m). */
function sackPile(out) {
  const N = 10;
  const standing = (x, z, t, lean = 0) => {
    out.push(P_({ s: 'cyl', m: 'cloth', t, rt: 0.27, rb: 0.31, h: 0.56, n: N, p: [x, 0.28, z], r: [lean, 0, 0] }, 'sack'));
    out.push(P_({ s: 'cyl', m: 'cloth', t, rt: 0.12, rb: 0.27, h: 0.18, n: N, p: [x, 0.65, z + lean * 0.3], r: [lean, 0, 0] }, 'sack shoulder'));
    out.push(P_({ s: 'cyl', m: 'cloth', t: '#b89868', rt: 0.075, rb: 0.075, h: 0.07, n: 8, p: [x, 0.76, z + lean * 0.35] }, 'sack tie'));
    out.push(P_({ s: 'cone', m: 'cloth', t, rb: 0.12, h: 0.12, n: 8, p: [x, 0.84, z + lean * 0.38] }, 'sack top'));
  };
  const lying = (x, y, z, yaw, t) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), L = 0.72;
    out.push(P_({ s: 'cyl', m: 'cloth', t, rt: 0.27, rb: 0.27, h: L, n: N, p: [x, y + 0.25, z], r: [Math.PI / 2, yaw, 0], sc: [1, 1, 0.82] }, 'sack'));
    out.push(P_({ s: 'cyl', m: 'cloth', t, rt: 0.27, rb: 0.08, h: 0.2, n: N, p: [x + s * (L / 2 + 0.1), y + 0.25, z + c * (L / 2 + 0.1)], r: [Math.PI / 2, yaw, 0], sc: [1, 1, 0.82] }, 'sack end'));
    out.push(P_({ s: 'cone', m: 'cloth', t: '#b89868', rb: 0.09, h: 0.16, n: 8, p: [x + s * (L / 2 + 0.26), y + 0.25, z + c * (L / 2 + 0.26)], r: [Math.PI / 2, yaw, 0] }, 'sack tie'));
    out.push(P_({ s: 'cyl', m: 'cloth', t, rt: 0.2, rb: 0.27, h: 0.08, n: N, p: [x - s * (L / 2 + 0.03), y + 0.25, z - c * (L / 2 + 0.03)], r: [Math.PI / 2, yaw, 0], sc: [1, 1, 0.82] }, 'sack bottom'));
  };
  lying(-0.36, 0, 0.3, 1.5, '#f0e4cc');
  lying(0.34, 0, 0.36, 1.68, '#e8dcc0');
  lying(0, 0.4, 0.33, 1.6, '#f4ead4');
  standing(-0.42, -0.4, '#ecdcc0', -0.08);
  standing(0.22, -0.42, '#f0e0c4', 0.06);
  out.push(P_({ s: 'box', m: 'planks', t: PLANK, w: 0.5, h: 0.42, d: 0.42, p: [0.78, 0.21, -0.1], r: [0, 0.3, 0] }, 'crate'));   // a small crate beside them
  out.push(P_({ s: 'box', m: 'timber', t: TIMBER, w: 0.54, h: 0.05, d: 0.46, p: [0.78, 0.44, -0.1], r: [0, 0.3, 0] }, 'crate lid'));
}

// ------------------------------------------------------------------------------------------- the two doors
/**
 * House Kit parts for a placed scenery id, in world space (null when the id is not a House Kit / atlas piece).
 * at = { x, y, z, facing, seed }; S = the House Kit's styles (kit.S); size = the art row's [w, h, d];
 * pieceBox('town:cart') → [minX, minY, minZ, maxX, maxY, maxZ] of a Kenney piece (browser: from kit.pieces; Node: null).
 */
export function housekitParts(id, { x, y, z, facing = 0 }, { S, size = null, pieceBox = null, groundAt = null } = {}) {
  const e = SHARED[id];
  if (!e || (e.kit !== 'housekit' && e.kit !== 'atlas')) return null;
  if (e.fence) {
    const L = (size?.[0] || 3) - 0.1, c = Math.cos(facing), s = Math.sin(facing);
    const a = [x - c * L / 2, z + s * L / 2], b = [x + c * L / 2, z - s * L / 2];
    return describeFence({ a, b, kind: e.fence, y }, S, { groundAt });
  }
  let parts;
  if (e.kit === 'atlas') { const local = []; e.build(local); parts = local.map(o => place(o, x, y, z, facing)); }
  else parts = describeProp({ kind: e.kind, at: [x, z], y, facing }, S, {}) || [];
  const k = fitScale(e.fit, size, partsBounds(parts, x, y, z, pieceBox));
  return k === 1 ? parts : parts.map(o => scaleAbout(o, x, y, z, k));
}

/** One Biome Kit buildProps() item for a placed scenery id (null for other ids). PROPS = biomekit/js/data.js PROPS. */
export function biomekitItem(id, { x, y, z, facing = 0 }, { PROPS, size = null } = {}) {
  const e = SHARED[id];
  if (e?.kit !== 'biomekit') return null;
  const P = PROPS.kinds[e.kind], L = P.looks[e.look % P.looks.length];
  const h1 = L.h * P.ref;                                                      // height at scale 1
  const reach1 = Math.max(0.1, ...L.cols.map(([cx, cz, r]) => (Math.hypot(cx, cz) + r) * P.ref));
  let scale = 1;
  if (size && e.fit === 'h') scale = size[1] / h1;
  else if (size && e.fit === 'w') scale = Math.max(size[0], size[2]) / (2 * reach1);
  return { kind: e.kind, look: e.look, x, y, z, rot: facing, scale: r3(scale), tone: e.tone || null, moss: e.moss || 0, height: r3(h1 * scale), reach: r3(reach1 * scale) };
}
