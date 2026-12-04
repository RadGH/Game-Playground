// What a tap on a phone picks in the world. Pure (no three.js): Node tests use it.
//
// Bug (2026-12-04): tapping a chest a few metres away with a Barn Rat standing next to it targeted the rat instead of
// walking to the chest. The tap went to the camera ray's unit test first, and that test counts a unit as hit when the
// ray passes anywhere within ~1 m of its middle — wide enough to swallow the chest beside it.
//
// The rule now: what's under the finger wins.
//   1. Every candidate (a thing you can use, or a unit) has its own hit shape on screen: an upright capsule from its feet
//      to its head, as wide as the thing is. The tap's distance to that shape is `gap` (0 or less = inside it).
//   2. Shapes the tap is inside: the one nearest the camera wins (it is drawn in front). A thing you can use and a foe
//      at about the same depth (within `tieM`): the thing wins — you meant the chest, not the rat sitting on it.
//   3. No shape under the finger: the nearest shape edge within `slop` px wins (fingers are wide); a foe counts `foeBias`
//      px further than it is, so a near miss between a chest and a rat goes to the chest.
//   4. Nothing within reach: null (the caller falls back to its camera ray for other units).
//
//   capsuleGap(c, x, y)            → px from (x, y) to c's capsule edge (negative inside)
//   pickTap(cands, x, y, opts)     → the winning candidate (with `gap`) or null
//
// A candidate: { kind: 'thing' | 'foe' | 'unit', a: {x, y} feet on screen, b: {x, y} head on screen, r: half width px,
//                depth: metres from the camera, ...anything the caller wants back }

export const TAP = Object.freeze({ slop: 30, foeBias: 8, tieM: 1.5 });

/** Distance in px from a point to the segment a→b, minus the capsule's half width r. */
export function capsuleGap(c, x, y) {
  const ax = c.a.x, ay = c.a.y, bx = c.b.x, by = c.b.y;
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L > 1e-9 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
  return Math.hypot(x - (ax + dx * t), y - (ay + dy * t)) - (c.r || 0);
}

export function pickTap(cands, x, y, { slop = TAP.slop, foeBias = TAP.foeBias, tieM = TAP.tieM } = {}) {
  let under = null, near = null;
  for (const c of cands || []) {
    if (!c || !c.a || !c.b) continue;
    const gap = capsuleGap(c, x, y);
    const o = { ...c, gap };
    if (gap <= 0) {
      if (!under) { under = o; continue; }
      const dz = o.depth - under.depth;
      const thingTie = Math.abs(dz) <= tieM && (o.kind === 'thing') !== (under.kind === 'thing');
      if (thingTie ? o.kind === 'thing' : dz < 0) under = o;
    } else if (gap <= slop) {
      const score = gap + (c.kind === 'thing' ? 0 : foeBias);
      if (!near || score < near.score || (score === near.score && o.depth < near.depth)) near = { ...o, score };
    }
  }
  if (under) return under;
  if (near) { delete near.score; return near; }
  return null;
}

// ---------------------------------------------------------------- walking to what was tapped
// The walk to a tapped thing used to go in a straight line only, so a hedge, a fence bay or a house corner between you
// and a chest stopped you dead ("You can't reach … from here") even with an open way round it. Now each step tries
// the straight way first; when that is shut it turns a little more at a time until the ground lets it move. Which way
// to turn is decided once, by walking both ways along the obstacle in the head (up to `lookM` metres) and taking the
// side where the straight way opens up sooner; after that the hero keeps to that side (it follows the hedge instead
// of swapping sides every step), trying the other side only at a dead end.
//
//   steerAround(settle, from, to, { side })  → { x, z, side } a unit direction to walk this step, or null (boxed in)
//     settle(a, b) → { x, z }: how far the ground lets a body go from a towards b (js/game/ground.js settle)
//     side: 0 = not chosen yet, 1 / -1 = the side chosen on an earlier step (pass back what the last call returned)

export const STEER = Object.freeze({ stepM: 0.6, need: 0.6, angles: [25, 50, 75, 100, 125], lookM: 16, lookStep: 0.4 });

/** One step's way from `from` to `to`: straight if open, else turned towards `side` (0 = either, nearest turn first). */
function wayFrom(settle, from, to, sides, { stepM, need, angles }) {
  const dx0 = to.x - from.x, dz0 = to.z - from.z, len = Math.hypot(dx0, dz0) || 1, ux = dx0 / len, uz = dz0 / len;
  const tryTurn = deg => {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const dx = ux * c - uz * s, dz = ux * s + uz * c;
    const p = settle({ x: from.x, z: from.z }, { x: from.x + dx * stepM, z: from.z + dz * stepM });
    const moved = (p.x - from.x) * dx + (p.z - from.z) * dz;   // how far it really got along that way
    return moved >= stepM * need ? { x: dx, z: dz } : null;
  };
  const d0 = tryTurn(0); if (d0) return { ...d0, turned: 0 };
  for (const deg of angles) for (const sd of sides) { const d = tryTurn(deg * sd); if (d) return { ...d, turned: sd }; }
  return null;
}

/** Walk along one side in the head: metres until the straight way is open again (Infinity = not within lookM). */
function sideCost(settle, from, to, sd, o) {
  let p = { x: from.x, z: from.z }, m = 0;
  while (m < o.lookM) {
    const w = wayFrom(settle, p, to, [sd], o); if (!w) return Infinity;
    if (!w.turned && m > 0) return m;
    const q = settle(p, { x: p.x + w.x * o.lookStep, z: p.z + w.z * o.lookStep });
    const step = Math.hypot(q.x - p.x, q.z - p.z); if (step < o.lookStep * 0.2) return Infinity;
    p = q; m += step;
    if (Math.hypot(to.x - p.x, to.z - p.z) < o.lookStep) return m;
  }
  return Infinity;
}

export function steerAround(settle, from, to, opts = {}) {
  const o = { ...STEER, ...opts };
  let side = o.side || 0;
  const straight = wayFrom(settle, from, to, [], o);
  if (straight) return { x: straight.x, z: straight.z, side };
  if (!side) {   // first time the way is shut: pick the side that gets round sooner
    const a = sideCost(settle, from, to, 1, o), b = sideCost(settle, from, to, -1, o);
    side = b < a ? -1 : 1;
  }
  const w = wayFrom(settle, from, to, [side], o) || wayFrom(settle, from, to, [-side], o);
  return w ? { x: w.x, z: w.z, side: w.turned || side } : null;
}
