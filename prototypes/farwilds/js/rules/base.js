// Far Wilds — the player's own base (owner report 362). Pure: no DOM, no three.js. The ONE reader of data/base.json.
//
// A base is a beacon stone and the pieces set round it, saved with the hero:
//   fw.base   = { v, owner, name, land, x, z, y, yaw, founded, n, paid, gold, pieces: [piece] }   (x null = packed up)
//   (y: the height the stone's ground is levelled to; a shelter's or a pen's piece has its own y: a yard on a slope is terraces)
//   piece     = { id, k, x, z, f, paid: { matId: n }, gold, pen? }   x, z from the beacon (world axes), f its turn
//   piece.pen = { kind, feed, breed, t, list: [{ id, grown }] }       grown 0..1 (1 = adult), t = last worked out (ms)
//   fw.portal = { back: [x, z, yaw], from }                           an open way back (the other end is at the base)
// `owner` is kept so a base can be opened to a party when the game has one; nothing reads it yet.
// Turned frame (House Kit's): world = (X + lx·cos f + lz·sin f, Z − lx·sin f + lz·cos f); a piece's front is its −z.
//
//   baseState(fw) → base | null (fields filled in)   isPlaced(base)   homeIsBase(fw)
//   foundRefusal(D, fw, x, z, ctx) · found(D, fw, x, z, yaw, now) · moveBase · packUp · disband
//   placeRefusal(D, fw, { k, x, z, f }, ctx, { move, free })  → null or the reason a player reads
//   place(D, fw, …) · movePiece · takeBack(D, fw, id) → refund   · insideOf(D, base, shelter)
//   shelterAt(D, base, x, z) · wallBoxes(shape) · stationsOf(D, base)
//   pens: penOf, buyRefusal / buyPair, feed, tickPen, sellAnimal, takeAnimal, penView
//   portals: portalRefusal(state) · openPortal · closePortal
// ctx: { start, ground(x, z), water(x, z) → level | null, towns, roads, stones, dungeons, foes, hero: { x, z } }
import { KINDS, countOf, gatherState, payAnyTier, addMats, matId } from './gather.js';

const B = D => D.base;
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
export const defOf = (D, k) => (k === 'beacon' ? { ...B(D).beacon, group: 'beacon', ground: true } : B(D).pieces[k] || null);
export const isPlaced = b => !!b && Number.isFinite(b.x) && Number.isFinite(b.z);

export function baseState(fw) {
  const b = fw?.base; if (!b) return null;
  b.v ||= 1; b.owner ||= 'hero'; b.name ||= 'Your base'; b.pieces ||= []; b.paid ||= {}; b.gold ||= 0; b.yaw ||= 0;
  b.n ||= b.pieces.reduce((m, p) => Math.max(m, p.id || 0), 0);
  if (!isPlaced(b)) { b.x = null; b.z = null; }
  return b;
}

// ------------------------------------------------------------------ paying and getting it back
export function costMissing(D, fw, char, cost = {}, gold = 0) {
  const out = {};
  for (const [k, n] of Object.entries(cost)) { const have = countOf(fw, k); if (have < n) out[k] = n - have; }
  if (gold > (char?.gold || 0)) out.gold = gold - (char?.gold || 0);
  return Object.keys(out).length ? out : null;
}
/** Pays from the lowest tiers up → exactly what was taken, by material id (so it can all come back). */
function pay(fw, char, cost = {}, gold = 0) {
  const g = gatherState(fw), before = { ...g.mats };
  payAnyTier(fw, cost);
  const paid = {};
  for (const [id, n] of Object.entries(before)) { const d = n - (g.mats[id] || 0); if (d > 0) paid[id] = d; }
  if (gold) char.gold = (char.gold || 0) - gold;
  return paid;
}
const refund = (fw, char, p) => { addMats(fw, p.paid || {}); if (p.gold) char.gold = (char.gold || 0) + p.gold; };
const sumPaid = list => { const mats = {}; let gold = 0; for (const p of list) { for (const [id, n] of Object.entries(p.paid || {})) mats[id] = (mats[id] || 0) + n; gold += p.gold || 0; } return { mats, gold }; };

// ------------------------------------------------------------------ shapes on the ground
export const toWorld = (at, f, lx, lz) => { const c = Math.cos(f), s = Math.sin(f); return [at[0] + lx * c + lz * s, at[1] - lx * s + lz * c]; };
export const toLocal = (at, f, x, z) => { const c = Math.cos(f), s = Math.sin(f), dx = x - at[0], dz = z - at[1]; return [dx * c - dz * s, dx * s + dz * c]; };
const rectOf = (x, z, w, d, f, grow = 0) => ({ x, z, w: w + grow * 2, d: d + grow * 2, f });
const corners = r => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => toWorld([r.x, r.z], r.f, a * r.w / 2, b * r.d / 2));
/** Do two turned rectangles overlap by more than `slack`? (separating axes) */
export function overlaps(a, b, slack = 0.03) {
  const ca = corners(a), cb = corners(b);
  for (const f of [a.f, b.f]) for (const ax of [[Math.cos(f), -Math.sin(f)], [Math.sin(f), Math.cos(f)]]) {
    const pa = ca.map(p => p[0] * ax[0] + p[1] * ax[1]), pb = cb.map(p => p[0] * ax[0] + p[1] * ax[1]);
    if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) <= slack) return false;
  }
  return true;
}
const circleHits = (r, x, z, rad) => { const [lx, lz] = toLocal([r.x, r.z], r.f, x, z); return Math.hypot(Math.max(Math.abs(lx) - r.w / 2, 0), Math.max(Math.abs(lz) - r.d / 2, 0)) < rad; };
/** Lowest and highest ground under a rectangle. */
export function groundUnder(ground, r) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const [x, z] = toWorld([r.x, r.z], r.f, (i / 4 - 0.5) * r.w, (j / 4 - 0.5) * r.d), y = ground(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  return { lo, hi, range: hi - lo, mid: (lo + hi) / 2 };
}
const wet = (ctx, x, z) => { const w = ctx.water?.(x, z); return w !== null && w !== undefined && w > ctx.ground(x, z) - 0.25; };
/** Metres to the nearest road (Realm Kit roads: pts = x, z, y, flag per point). */
export function roadDistance(roads, x, z) {
  let best = Infinity;
  for (const r of roads || []) {
    const p = r.pts || [];
    for (let i = 0; i + 7 < p.length; i += 4) {
      if (Math.min(p[i], p[i + 4]) - x > best || x - Math.max(p[i], p[i + 4]) > best) continue;
      const dx = p[i + 4] - p[i], dz = p[i + 5] - p[i + 1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / L));
      best = Math.min(best, Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t));
    }
  }
  return best;
}

// ------------------------------------------------------------------ the beacon: founding, moving, packing up
/** Why the beacon stone cannot stand at (x, z), or null. (The cost is asked for apart: foundCost.) */
export function siteRefusal(D, x, z, ctx) {
  const C = B(D).beacon;
  if (ctx.inside) return 'Not in here: a base stands on open ground.';
  const t = (ctx.towns || []).find(o => Math.hypot(o.x - x, o.z - z) < (o.R || 60) + C.townGap);
  if (t) return `Too close to ${t.name || 'a town'}. Walk further out.`;
  for (let k = 0; k < 9; k++) { const a = k * Math.PI / 4, r = k === 8 ? 0 : 6; if (wet(ctx, x + Math.cos(a) * r, z + Math.sin(a) * r)) return 'Too wet here. Find dry ground.'; }
  if (groundUnder(ctx.ground, rectOf(x, z, C.flatRadius * 2, C.flatRadius * 2, 0)).range > C.flatRange) return 'Too steep here. Find flatter ground.';
  if (roadDistance(ctx.roads, x, z) < C.roadGap) return 'That would stand on the road. Step away from it.';
  if ((ctx.stones || []).some(s => Math.hypot(s.x - x, s.z - z) < C.stoneGap)) return 'Too close to a waystone.';
  if ((ctx.dungeons || []).some(s => Math.hypot(s.x - x, s.z - z) < C.dungeonGap)) return 'Too close to a dungeon.';
  if ((ctx.foes || []).some(u => Math.hypot(u.x - x, u.z - z) < C.foeGap)) return 'Monsters are close. Clear them first.';
  return null;
}
export function foundRefusal(D, fw, char, x, z, ctx) {
  const why = siteRefusal(D, x, z, ctx); if (why) return why;
  if (baseState(fw)) return null;                                     // moving, or setting a packed base down: no charge
  return costMissing(D, fw, char, B(D).beacon.cost) ? 'You need more materials for the beacon stone.' : null;
}
/** The first founding (pays), a packed base set down again, or a move: pieces keep their places round the stone. Those that
 *  do not fit there go back to the satchel → { first, returned: [piece], base }. */
export function found(D, fw, char, x, z, ctx, { now = Date.now(), yaw = 0 } = {}) {
  if (foundRefusal(D, fw, char, x, z, ctx)) return null;
  let b = baseState(fw); const first = !b, returned = [];
  if (first) { b = fw.base = { v: 1, owner: char.id || 'hero', name: `${char.name || 'Your'}'s rest`, founded: now, n: 0, pieces: [], paid: pay(fw, char, B(D).beacon.cost), gold: 0 }; }
  b.x = r2(x); b.z = r2(z); b.y = r2(groundUnder(ctx.ground, rectOf(x, z, 8, 8, 0)).mid); b.yaw = r3(yaw); b.land = fw.land || null;
  // shelters and pens first, then what stands in and round them, each checked at its new spot
  const old = b.pieces, order = [...old].sort((p, q) => (defOf(D, q.k)?.ground ? 1 : 0) - (defOf(D, p.k)?.ground ? 1 : 0) || p.id - q.id);
  b.pieces = [];
  const level = p => { if (defOf(D, p.k)?.ground) { const L = levelFor(D, b, { k: p.k, x: b.x + p.x, z: b.z + p.z, f: p.f }, ctx); p.y = L.y ?? r2(ctx.ground(b.x + p.x, b.z + p.z)); } return p; };
  for (const p of order) {
    const why = defOf(D, p.k) ? placeRefusal(D, fw, char, { k: p.k, x: b.x + p.x, z: b.z + p.z, f: p.f }, { ...ctx, hero: null }, { free: true }) : 'gone';
    // a pen with animals always finds its place again: animals are never lost to a move
    if (why && !(p.pen?.list?.length)) { refund(fw, char, p); returned.push(p); } else b.pieces.push(level(p));
  }
  b.pieces.sort((p, q) => p.id - q.id);
  return { first, returned, base: b };
}
/** Everything stays with the beacon stone, in your satchel, until it is set down again. */
export function packUp(fw) { const b = baseState(fw); if (!isPlaced(b)) return false; b.x = b.z = null; return true; }
/** A hero whose land was made again (js/client/main.js LAND_V): the old spot may be a lake now. → true when packed */
export function landCheck(fw) { const b = baseState(fw); return isPlaced(b) && (b.land || null) !== (fw.land || null) ? packUp(fw) : false; }
export const beaconPortalAt = (D, b) => { const p = B(D).beacon.portal, [x, z] = toWorld([b.x, b.z], b.yaw, 0, -p.ahead); return { x, z, yaw: b.yaw }; };

// ------------------------------------------------------------------ pieces
export const pieceAt = (b, p) => ({ x: b.x + p.x, z: b.z + p.z, f: p.f });
const rectOfPiece = (D, b, p, grow = 0) => { const s = defOf(D, p.k).size; return rectOf(b.x + p.x, b.z + p.z, s[0], s[1], p.f, grow); };
export const countKind = (b, k) => b.pieces.filter(p => p.k === k).length;

/** A shelter's walls as boxes in its own frame: { x, z, w, d } (the doorway is the gap at the front, −z). */
export function wallBoxes(S) {
  const { w, d, wall: t, door } = S, side = (w - door) / 2;
  return [
    { x: 0, z: d / 2 - t / 2, w, d: t }, { x: -w / 2 + t / 2, z: 0, w: t, d }, { x: w / 2 - t / 2, z: 0, w: t, d },
    { x: -(door / 2 + side / 2), z: -d / 2 + t / 2, w: side, d: t }, { x: door / 2 + side / 2, z: -d / 2 + t / 2, w: side, d: t },
  ];
}
/** The shelter whose floor (x, z) is on, or null. */
export function shelterAt(D, b, x, z, grow = 0) {
  if (!isPlaced(b)) return null;
  for (const p of b.pieces) {
    const S = B(D).pieces[p.k]?.shape; if (!S) continue;
    const [lx, lz] = toLocal([b.x + p.x, b.z + p.z], p.f, x, z);
    if (Math.abs(lx) < S.w / 2 - S.wall + grow && Math.abs(lz) < S.d / 2 - S.wall + grow) return p;
  }
  return null;
}
/** Every piece standing in a shelter. */
export const insideOf = (D, b, shelter) => b.pieces.filter(p => p !== shelter && !defOf(D, p.k)?.ground && shelterAt(D, { ...b, pieces: [shelter] }, b.x + p.x, b.z + p.z) === shelter);

/** The levelled ground round the stone, and round a piece that is levelled (metres past its edge the ground stays flat). */
const YARD = 1.3, BANK = 1.5;
export const beaconPad = b => { const [x, z] = toWorld([b.x, b.z], b.yaw, 0, -1.6); return { x, z, w: 6.4, d: 10, f: b.yaw }; };
/** The height a shelter, pen or forge is levelled to: a close neighbour's (one yard), else the middle of its own ground → { y } or { why }.
 *  Two levels need room between them for the bank (1 up, 1.5 along), so nobody's bank buries a neighbour. */
export function levelFor(D, b, want, ctx, rest = b.pieces) {
  const def = defOf(D, want.k), [w, d] = def.size, dig = B(D).beacon.dig, R = rectOf(want.x, want.z, w, d, want.f), g = groundUnder(ctx.ground, R);
  const by = b.y ?? ctx.ground(b.x, b.z), P0 = beaconPad(b);
  const pads = [{ r: P0, y: by, name: 'beacon stone' }, ...rest.filter(p => defOf(D, p.k)?.ground).map(p => ({ r: rectOfPiece(D, b, p, YARD), y: p.y ?? by, name: defOf(D, p.k).name.toLowerCase() }))];
  const mine = rectOf(want.x, want.z, w, d, want.f, YARD), fits = y => g.lo >= y - dig && g.hi <= y + dig;
  const clash = y => pads.find(n => Math.abs(n.y - y) > 0.02 && overlaps(mine, { ...n.r, w: n.r.w + 2 * BANK * Math.abs(n.y - y), d: n.r.d + 2 * BANK * Math.abs(n.y - y) }));
  const own = r2(g.mid), tries = [...pads.filter(n => overlaps(mine, { ...n.r, w: n.r.w + 5, d: n.r.d + 5 })).map(n => n.y).sort((p, q) => Math.abs(p - own) - Math.abs(q - own)), own];
  for (const y of tries) if (fits(y) && !clash(y)) return { y };
  if (!fits(own)) return { why: 'Too steep here for this.' };
  return { why: `The ground steps here. Stand it level with the ${clash(own)?.name || 'yard'}, or further from it.` };
}
/** Why a piece cannot stand here, or null. o.move = the id being moved (it and what is in it are left out), o.free = no cost. */
export function placeRefusal(D, fw, char, want, ctx, { move = null, free = false } = {}) {
  const b = baseState(fw), def = defOf(D, want.k), C = B(D).beacon;
  if (!isPlaced(b)) return 'Set your beacon stone first.';
  if (!def || want.k === 'beacon') return 'There is no such piece.';
  const moved = move != null ? b.pieces.find(p => p.id === move) : null;
  const skip = new Set(moved ? [moved, ...(def.shape ? insideOf(D, b, moved) : [])] : []);
  const rest = b.pieces.filter(p => !skip.has(p));
  if (!moved) {
    if (rest.length >= B(D).limits.pieces) return `A base holds ${B(D).limits.pieces} pieces.`;
    if (def.max && countKind({ pieces: rest }, want.k) >= def.max) return def.max === 1 ? 'You have one already.' : `You can have ${def.max} of these.`;
  }
  const [w, d, h] = def.size, R = rectOf(want.x, want.z, w, d, want.f);
  if (corners(R).some(([x, z]) => Math.hypot(x - b.x, z - b.z) > C.radius)) return `Too far from the beacon stone: keep within ${C.radius} metres.`;
  if (circleHits(R, b.x, b.z, C.keepClear)) return 'Leave room round the beacon stone.';
  const door = beaconPortalAt(D, b);
  if (!def.flat && circleHits(R, door.x, door.z, C.portal.r)) return 'Leave room in front of the beacon stone: the portal opens there.';
  if (corners(R).some(([x, z]) => wet(ctx, x, z)) || wet(ctx, want.x, want.z)) return 'Too wet here.';

  // indoors or out
  const under = shelterAt(D, { ...b, pieces: rest }, want.x, want.z), home = def.ground ? null : under;
  if (under && def.at === 'out') return 'This stands outside.';
  if (home) {
    const S = B(D).pieces[home.k].shape, H = pieceAt(b, home);
    if (!def.flat && h > S.h + 0.2) return `Too tall for the ${defOf(D, home.k).name.toLowerCase()}.`;
    if (wallBoxes(S).some(q => { const [x, z] = toWorld([H.x, H.z], H.f, q.x, q.z); return overlaps(R, rectOf(x, z, q.w, q.d, H.f)); }) || corners(R).some(([x, z]) => { const [lx, lz] = toLocal([H.x, H.z], H.f, x, z); return Math.abs(lx) > S.w / 2 || Math.abs(lz) > S.d / 2; })) return 'The wall is in the way.';
    if (!def.flat) { const [x, z] = toWorld([H.x, H.z], H.f, 0, -S.d / 2 + 0.6); if (overlaps(R, rectOf(x, z, S.door, 1.2, H.f))) return 'Keep the doorway clear.'; }
  } else {
    if (def.ground) {
      const t = (ctx.towns || []).find(o => Math.hypot(o.x - want.x, o.z - want.z) < (o.R || 60) + 20); if (t) return `Too close to ${t.name || 'a town'}.`;
      if (corners(R).some(([x, z]) => roadDistance(ctx.roads, x, z) < 4)) return 'Too close to the road.';
    } else if (!def.flat && groundUnder(ctx.ground, R).range > 0.35 + 0.22 * Math.max(w, d)) return 'The ground is too uneven here.';
    for (const p of rest) {
      const S = B(D).pieces[p.k]?.shape; if (!S) continue;
      const H = pieceAt(b, p), [x, z] = toWorld([H.x, H.z], H.f, 0, -S.d / 2 - 0.8);
      if (!def.flat && overlaps(R, rectOf(x, z, S.door, 1.6, H.f))) return 'Keep the doorway clear.';
    }
  }
  for (const p of rest) {
    const o = defOf(D, p.k); if (!o) continue;
    if (home && p === home) continue;
    if (!!def.flat !== !!o.flat && !o.ground && !def.ground) continue;                 // a rug lies under furniture
    if (def.touch && o.touch) { const Q = rectOfPiece(D, b, p); if (overlaps({ ...R, w: R.w - 0.3 }, { ...Q, w: Q.w - 0.3 })) return `The ${o.name.toLowerCase()} is in the way.`; continue; }
    // two levelled pieces keep a step apart, so neither's ground cuts into the other's
    if (overlaps(R, rectOfPiece(D, b, p, def.ground && o.ground ? 0.8 : 0))) return `The ${o.name.toLowerCase()} is in the way.`;
  }
  if (!home && def.shape) {
    const S = def.shape, [x, z] = toWorld([want.x, want.z], want.f, 0, -S.d / 2 - 0.8);
    const Q = rectOf(x, z, S.door, 1.6, want.f);
    if (rest.some(p => !defOf(D, p.k)?.flat && overlaps(Q, rectOfPiece(D, b, p)))) return 'Something stands in its doorway. Turn it or move it.';
  }
  if (def.ground) { const L = levelFor(D, b, want, ctx, rest); if (L.why) return L.why; }
  if (!def.flat && ctx.hero) {
    const S = def.shape, body = S ? wallBoxes(S).map(q => { const [x, z] = toWorld([want.x, want.z], want.f, q.x, q.z); return rectOf(x, z, q.w, q.d, want.f); }) : [R];
    if (body.some(q => circleHits(q, ctx.hero.x, ctx.hero.z, 0.4))) return 'You are standing in the way.';
  }
  if (!moved && !free && costMissing(D, fw, char, def.cost, def.gold)) return 'You need more materials.';
  return null;
}
export function place(D, fw, char, want, ctx) {
  if (placeRefusal(D, fw, char, want, ctx)) return null;
  const b = baseState(fw), def = defOf(D, want.k);
  const p = { id: ++b.n, k: want.k, x: r2(want.x - b.x), z: r2(want.z - b.z), f: r3(want.f), paid: pay(fw, char, def.cost, def.gold), gold: def.gold || 0 };
  if (def.ground) p.y = levelFor(D, b, want, ctx).y;
  b.pieces.push(p);
  return p;
}
/** Free. What stands in a shelter goes with it. */
export function movePiece(D, fw, char, id, want, ctx) {
  const b = baseState(fw), p = b?.pieces.find(q => q.id === id);
  if (!p || placeRefusal(D, fw, char, { ...want, k: p.k }, ctx, { move: id })) return null;
  const from = pieceAt(b, p), kids = defOf(D, p.k).shape ? insideOf(D, b, p) : [];
  for (const q of kids) {
    const [lx, lz] = toLocal([from.x, from.z], from.f, b.x + q.x, b.z + q.z), [x, z] = toWorld([want.x, want.z], want.f, lx, lz);
    q.x = r2(x - b.x); q.z = r2(z - b.z); q.f = r3(q.f + want.f - from.f);
  }
  if (defOf(D, p.k).ground) p.y = levelFor(D, b, { ...want, k: p.k }, ctx, b.pieces.filter(q => q !== p)).y;
  p.x = r2(want.x - b.x); p.z = r2(want.z - b.z); p.f = r3(want.f);
  return p;
}
export function takeRefusal(D, fw, id) {
  const p = baseState(fw)?.pieces.find(q => q.id === id);
  if (!p) return 'There is nothing here to take back.';
  if (p.pen?.list?.length) return 'Animals live here. Sell them or take them first.';
  return null;
}
/** Everything paid comes back; a shelter comes with what stands in it. → { pieces, mats, gold } */
export function takeBack(D, fw, char, id) {
  if (takeRefusal(D, fw, id)) return null;
  const b = baseState(fw), p = b.pieces.find(q => q.id === id), gone = [p, ...(defOf(D, p.k)?.shape ? insideOf(D, b, p) : [])];
  for (const q of gone) { refund(fw, char, q); if (q.pen?.feed >= 1) addMats(fw, { [matId('herb', 0)]: Math.floor(q.pen.feed) }); }
  b.pieces = b.pieces.filter(q => !gone.includes(q));
  return { pieces: gone, ...sumPaid(gone) };
}
export const stationsOf = (D, b) => (isPlaced(b) ? [...new Set(b.pieces.map(p => defOf(D, p.k)?.station).filter(Boolean))] : []);

// ------------------------------------------------------------------ animals
const F = D => B(D).farm;
export function penOf(D, piece) {
  const type = defOf(D, piece.k)?.pen; if (!type) return null;
  const s = (piece.pen ||= { kind: null, feed: 0, breed: 0, t: 0, n: 0, list: [] });
  s.list ||= []; s.feed ||= 0; s.breed ||= 0; s.n ||= s.list.reduce((m, a) => Math.max(m, a.id), 0);
  return s;
}
export const animalOf = (D, kind) => F(D).kinds[kind] || null;
export const penType = (D, piece) => F(D).pens[defOf(D, piece.k).pen];
export const usedRoom = (D, s) => (s.kind ? s.list.length * animalOf(D, s.kind).room : 0);
const isGrown = a => a.grown >= 1;

export function buyRefusal(D, char, piece, kind) {
  const s = penOf(D, piece), T = penType(D, piece), K = animalOf(D, kind);
  if (!K || !T.kinds.includes(kind)) return 'Not in this pen.';
  if (s.list.length && s.kind !== kind) return `This pen keeps ${animalOf(D, s.kind).many.toLowerCase()}. Build another for ${K.many.toLowerCase()}.`;
  if (usedRoom(D, { ...s, kind }) + K.room * 2 > T.room) return 'No room for two more.';
  if ((char.gold || 0) < K.pair) return `You need ${K.pair} gold.`;
  return null;
}
export function buyPair(D, char, piece, kind, now = Date.now()) {
  if (buyRefusal(D, char, piece, kind)) return false;
  const s = penOf(D, piece); tickPen(D, piece, now);
  char.gold -= animalOf(D, kind).pair;
  if (s.kind !== kind) { s.kind = kind; s.breed = 0; }
  if (!s.t) s.t = now;
  for (let i = 0; i < 2; i++) s.list.push({ id: ++s.n, grown: 1 });
  return true;
}
/** Herbs from the satchel (the lowest tiers first) into the trough → how many went in. */
export function feed(D, fw, piece, n, now = Date.now()) {
  const s = penOf(D, piece); tickPen(D, piece, now);
  const take = Math.min(Math.max(0, n | 0), Math.floor(F(D).trough - s.feed), countOf(fw, 'herb'));
  if (take <= 0) return 0;
  payAnyTier(fw, { herb: take }); s.feed = Math.round((s.feed + take) * 1000) / 1000;
  return take;
}
/** Time passes (also while the game was closed, up to awayDays) → { born, grew }. Same start, same end, however it is cut up. */
export function tickPen(D, piece, now = Date.now()) {
  const s = penOf(D, piece), out = { born: 0, grew: 0 }; if (!s) return out;
  const C = F(D), step = C.stepSeconds * 1000;
  if (!s.t || s.t > now + step) { s.t = now; return out; }              // (a clock set back: carry on from here)
  if (now - s.t > C.awayDays * 864e5) s.t = now - C.awayDays * 864e5;
  const K = s.kind && animalOf(D, s.kind), T = penType(D, piece);
  while (now - s.t >= step) {
    // nothing can change any more: jump to now, on the same step grid
    if (!K || !s.list.length || s.feed <= 0) { s.t += Math.floor((now - s.t) / step) * step; break; }
    s.t += step;
    const min = C.stepSeconds / 60;
    s.feed = Math.max(0, s.feed - s.list.length * K.eats * min / 60);
    for (const a of s.list) if (!isGrown(a)) { a.grown = Math.min(1, a.grown + min / K.growMinutes); if (a.grown > 0.9999) { a.grown = 1; out.grew++; } }
    const pairs = Math.floor(s.list.filter(isGrown).length / 2), room = usedRoom(D, s) + K.room <= T.room;
    if (pairs && room) { s.breed += pairs * min / K.breedMinutes; if (s.breed >= 0.9999) { s.breed = 0; s.list.push({ id: ++s.n, grown: 0 }); out.born++; } }
    if (!room) s.breed = 0;
  }
  return out;
}
function drop(D, piece, id) { const s = penOf(D, piece), a = s.list.find(q => q.id === id); if (!a || !isGrown(a)) return null; s.list = s.list.filter(q => q !== a); if (!s.list.length) { s.kind = null; s.breed = 0; } return a; }
export function sellAnimal(D, char, piece, id, now = Date.now()) { tickPen(D, piece, now); const K = animalOf(D, penOf(D, piece).kind); if (!K || !drop(D, piece, id)) return 0; char.gold = (char.gold || 0) + K.sell; return K.sell; }
export function takeAnimal(D, fw, piece, id, now = Date.now()) { tickPen(D, piece, now); const K = animalOf(D, penOf(D, piece).kind); if (!K?.hides || !drop(D, piece, id)) return 0; addMats(fw, { [matId('hide', 0)]: K.hides }); return K.hides; }
/** What the pen's window and plate say. Minutes are at the present herd and a trough that holds. */
export function penView(D, piece) {
  const s = penOf(D, piece), T = penType(D, piece), K = s.kind && animalOf(D, s.kind), C = F(D);
  const grown = s.list.filter(isGrown).length, pairs = Math.floor(grown / 2), used = usedRoom(D, s), eats = K ? s.list.length * K.eats : 0;
  const full = K ? used + K.room > T.room : false;
  return { kind: s.kind, K, list: s.list, grown, young: s.list.length - grown, used, room: T.room, kinds: T.kinds, feed: s.feed, trough: C.trough, eats, feedHours: eats ? s.feed / eats : null, full,
    next: K && pairs && !full && s.feed > 0 ? Math.ceil((1 - s.breed) * K.breedMinutes / pairs) : null, breed: s.breed,
    why: !K ? null : s.feed <= 0 ? 'The trough is empty. Put herbs in and they breed and grow again.' : full ? 'The pen is full. Sell or take one to make room for young.' : !pairs ? 'It takes two grown animals to breed.' : null };
}

// ------------------------------------------------------------------ the town portal
/** s: { dead, fighting, moving: 'glide' | 'climb' | 'swim' | 'sail' | null, atHome, open } → a reason, or null. */
export function portalRefusal(s) {
  if (s.dead) return 'Not now.';
  if (s.fighting) return 'Not while you are fighting.';
  if (s.moving) return 'Stand on solid ground first.';
  if (s.atHome && !s.open) return 'You are home. Open a portal out in the wilds to come back here.';
  return null;
}
/** The way back is kept with the hero: closing the game does not close it. */
export function openPortal(fw, x, z, yaw, from) { fw.portal = { back: [r2(x), r2(z), r3(yaw || 0)], from: from || 'the wilds', land: fw.land || null }; return fw.portal; }
export function portalOf(fw) { const p = fw?.portal; if (!p || !Array.isArray(p.back) || !p.back.slice(0, 2).every(Number.isFinite)) return null; if ((p.land || null) !== (fw.land || null)) { fw.portal = null; return null; } return p; }
export function closePortal(fw) { const p = portalOf(fw); fw.portal = null; return p; }

export { KINDS };
