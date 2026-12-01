// Net Kit — the towns on the network, through the House Kit's own planner (js/layout.js describeLayout: streets with
// houses, yards, a market square) and its walls / castles (js/castle.js). Pure.
//
// The roads ARE the streets: every road inside a place's radius becomes a street (houses line it), stopping short of the
// water; the walled town's wall goes round its houses and runs along the river bank where the river wraps the town (the
// wall never stands in the water); every road through the wall gets a gatehouse (castle.js puts one wherever a road
// crosses the ring). The castle is a keep in a bailey with a moat dug round it, the moat joined to the nearest river by
// a channel; its road crosses the moat on a drawbridge (crossings.js).
//
//   townStreets(place, roads, waters)          → [{ from, to, width, market?, connect: false }]
//   townDescription(place, net, S)             → a House Kit description (streets, markets, walls / castles)
//   planCastle(place, roads, waters, T, S)     → { spec, castle, moat, channel }
//   describeTown(place, net, S, groundAt)      → { desc, houses, world, boxes, wallParts, wallHouses, wallBoxes, walls }

import { describeCastle, CASTLE, offsetPoly, insidePoly } from '../../housekit/js/castle.js';
import { describeLayout } from '../../housekit/js/layout.js';
import { houseBox } from '../../housekit/js/layout.js';
import { simplify, segDist, clamp } from '../../worldbuild/js/core.js';
import { riverAt, nearestOn, bankOf, RIVER } from './rivers.js';
import { ROAD } from './roads.js';

const r2 = v => Math.round(v * 100) / 100;
export const TOWN = {
  waterKeep: 28,        // streets stop this far from the water's edge (houses + back yards fit between)
  square: { size: [26, 20], clear: 17 },   // the town's market square at its middle; streets start this far out
  moat: { gap: 9, width: 6, depth: 1.6, below: 1.1, feed: 170 },
  bankWall: 13,         // enclose points this far past the bank top: the wall (castle.js: 7.5 m slack + jitter outside them) stands on the bank, never in the water
};

/** The streets of a place: every road inside its radius, kept off the water, straightened into from → to pieces. */
export function townStreets(place, roads, waters, { square = false } = {}) {
  const R = place.radius, c = place.at, out = [];
  const inner = square ? TOWN.square.clear : 0;
  for (const rd of roads) {
    let run = [];
    const flush = () => {
      if (run.length >= 2) {
        const line = simplify(run, 3.5);
        for (let k = 0; k < line.length - 1; k++) {
          const a = line[k], b = line[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (L < 10) continue;
          out.push({ from: [r2(a[0]), r2(a[1])], to: [r2(b[0]), r2(b[1])], width: rd.tier === 'highway' && place.kind === 'town' ? 8 : 5.5, ...(rd.tier === 'highway' && place.kind === 'town' ? { market: true } : {}), connect: false, road: rd.id });
        }
      }
      run = [];
    };
    // walk the road in 2 m steps, keeping the points inside the place (and off the water / out of the square)
    for (let k = 0; k < rd.pts.length - 1; k++) {
      const a = rd.pts[k], b = rd.pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 2));
      for (let i = 0; i < n; i++) {
        const t = i / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = Math.hypot(p[0] - c[0], p[1] - c[1]);
        const ok = d <= R && d >= inner && !riverAt(waters, p[0], p[1], TOWN.waterKeep);
        if (ok) run.push(p); else flush();
      }
    }
    const last = rd.pts[rd.pts.length - 1], dl = Math.hypot(last[0] - c[0], last[1] - c[1]);
    if (dl <= R && dl >= inner && !riverAt(waters, last[0], last[1], TOWN.waterKeep)) run.push(last);
    flush();
  }
  return out;
}

/** The bank line on the town's side of every river near it: points the wall should reach (and so follow). */
function bankPoints(place, waters, reach, back = TOWN.bankWall) {
  const pts = [];
  for (const w of waters) if (w.kind !== 'moat') for (let i = 0; i < w.pts.length; i += 2) {
    const p = w.pts[i], d = Math.hypot(p[0] - place.at[0], p[1] - place.at[1]);
    if (d > reach) continue;
    // step from the centre line toward the town to the top of the bank (+ a little)
    const off = w.width[i] / 2 + bankOf(w.width[i]) + back, ux = (place.at[0] - p[0]) / (d || 1), uz = (place.at[1] - p[1]) / (d || 1);
    const q = [p[0] + ux * off, p[1] + uz * off];
    if (off < d - 25 && Math.hypot(q[0] - place.at[0], q[1] - place.at[1]) < reach * 0.92 && !riverAt(waters, q[0], q[1], bankOf(w.width[i]) + 1)) pts.push([r2(q[0]), r2(q[1])]);
  }
  return pts;
}

/** The roads' own line in the middle of a walled town: the wall goes round it (a wall hugging houses on either side of
 *  a road could dip in between them and cross the road again and again). */
const innerRoadPoints = (place, roads, waters) => roads.filter(rd => rd.ends.some(e => e.place === place.id)).flatMap(rd => rd.pts.filter((p, i) => i % 3 === 0 && Math.hypot(p[0] - place.at[0], p[1] - place.at[1]) < place.radius * 0.55 && !riverAt(waters, p[0], p[1], 22)));

/** The roads near a place, as castle.js wants them (every one crossing the ring gets a gate). */
const roadsNear = (place, roads, reach) => roads.filter(rd => rd.pts.some(p => Math.hypot(p[0] - place.at[0], p[1] - place.at[1]) < reach)).map(rd => ({ pts: rd.pts, width: Math.max(4, rd.width), draw: false, id: rd.id }));

/** A House Kit description for one place on the network. */
export function townDescription(place, net, S) {
  const seed = (net.seed * 7919 + place.id.length * 131 + Math.round(place.at[0] * 3 + place.at[1])) >>> 0;
  const desc = { seed, culture: place.culture || undefined, streets: [], markets: [], walls: [], castles: [] };
  if (['town', 'village', 'hamlet'].includes(place.kind)) {
    const sq = place.kind === 'town';
    desc.streets = townStreets(place, net.roads, net.waters, { square: sq });
    if (sq) {
      const main = desc.streets[0], yaw = main ? Math.atan2(main.to[0] - main.from[0], main.to[1] - main.from[1]) : 0;
      desc.markets.push({ at: place.at, size: TOWN.square.size, yaw: r2(yaw) });
    }
    if (place.walled) desc.walls.push({ style: 'town', roads: roadsNear(place, net.roads, place.radius * 2.2), enclose: { points: bankPoints(place, net.waters, place.radius + 12), inner: innerRoadPoints(place, net.roads, net.waters) } });
  }
  // (the castle as planned when its moat was dug: the same spec draws the same bailey inside the moat)
  if (place.kind === 'castle') desc.castles.push(net.castles?.find(c => c.place === place.id)?.spec ?? castleSpec(place, net.roads));
  return desc;
}
const castleSpec = (place, roads) => ({ style: 'castle', seed: Math.round(Math.abs(place.at[0] * 7 + place.at[1] * 13)) + 1, keep: { at: place.at }, roads: roadsNear(place, roads, place.radius * 3) });

/** The castle (keep + bailey), its moat round the bailey wall and the channel joining the moat to the nearest river. */
export function planCastle(place, roads, waters, T, S) {
  const spec = castleSpec(place, roads);
  // the bailey gate faces the way the castle road comes in (it comes in straight: roads.js straightEntries), so the
  // road runs through the gate and on into the bailey
  const rd = roads.find(r => r.ends.some(e => e.place === place.id));
  if (rd) { const pts = rd.ends[0].place === place.id ? rd.pts.slice().reverse() : rd.pts; const out = [...pts].reverse().find(p => Math.hypot(p[0] - place.at[0], p[1] - place.at[1]) > place.radius * 0.9); if (out) spec.keep = { ...spec.keep, toward: out }; }
  const castle = describeCastle({ ...spec, wall: false }, CASTLE, S, { groundAt: T.heightAt });
  const ring0 = castle.footprint?.outer || castle.keep?.bailey;
  if (!ring0) return { spec, castle, moat: null, channel: null };
  const ring = resample(offsetPoly(ring0, TOWN.moat.gap), 4);
  const lowest = Math.min(...ring.map(p => T.heightAt(p[0], p[1])));
  const level = r2(lowest - TOWN.moat.below);
  const M = TOWN.moat;
  const moat = { id: 'moat-' + place.id, kind: 'moat', closed: true, place: place.id, pts: ring, surface: ring.map(() => level), width: ring.map(() => M.width), depth: ring.map(() => M.depth), mouth: 'closed', joins: null };
  // the channel: from the moat's nearest point to the nearest river, falling all the way (or from the river down to the moat)
  let channel = null, best = null;
  // (it leaves the moat away from every road: a channel along the castle road would turn its drawbridge into a long
  // causeway, and a road junction by the channel would sit on a bridge)
  const roadNear = p => Math.min(Infinity, ...roads.flatMap(rd => rd.pts.slice(0, -1).map((q, k) => segDist(p[0], p[1], q[0], q[1], rd.pts[k + 1][0], rd.pts[k + 1][1]).d)));
  for (const w of waters) if (w.kind === 'river' || w.kind === 'stream') for (const p of ring) {
    if (roadNear(p) < 30) continue;
    const h = nearestOn(w, p[0], p[1]), mid = [(p[0] + h.x) / 2, (p[1] + h.z) / 2];
    const cost = h.d + (roadNear(mid) < 12 ? 60 : 0);
    if (!best || cost < best.cost) best = { ...h, w, from: p, cost };
  }
  if (best && best.d < M.feed) {
    const a = best.from, b = [best.x, best.z], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.ceil(L / 4));
    let pts = Array.from({ length: n + 1 }, (_, i) => [r2(a[0] + (b[0] - a[0]) * i / n), r2(a[1] + (b[1] - a[1]) * i / n)]);
    let hi = level, lo = best.surface;
    const fromMoat = hi >= lo;
    if (!fromMoat) { pts = pts.reverse(); [hi, lo] = [lo, hi]; }
    const surface = pts.map((_, i) => r2(hi - (hi - lo) * i / n));
    channel = { id: 'channel-' + place.id, kind: 'channel', pts, surface, width: pts.map(() => 3.2), depth: pts.map(() => 0.9), mouth: fromMoat ? 'river' : 'moat', joins: fromMoat ? best.w.id : moat.id, feeds: fromMoat ? best.w.id : moat.id };
    moat.fed = best.w.id;
  }
  return { spec, castle, moat, channel };
}
function resample(poly, step) {
  const out = [];
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step)); for (let k = 0; k < n; k++) out.push([r2(a[0] + (b[0] - a[0]) * k / n), r2(a[1] + (b[1] - a[1]) * k / n)]); }
  return out;
}

/** Draw-ready pieces for one place: the kit's houses (house frame) + world parts + boxes, walls / castle + gates. */
export function describeTown(place, net, S, groundAt, { quality = 'medium' } = {}) {
  const desc = townDescription(place, net, S);
  const L = describeLayout(desc, S, { groundAt, quality });
  // a wall goes round a town; a place whose streets all fell to the water keeps no wall (it would ring the bank alone)
  if (desc.walls.length && L.houses.length < 6) desc.walls.length = 0;
  let W = wallsOf(desc, L, S, groundAt, quality);
  // the wall never stands in the water: where its line (castle.js grows it round what it encloses, with slack, and slides
  // corners onto higher ground) reaches a river, the bank points step back from the water and it is drawn again
  const wet = Ws => Ws.some(w => w.rings.some(r => r.line.some(p => riverAt(net.waters, p[0], p[1], 1.5))));
  for (let k = 1; k <= 4 && desc.walls.length && wet(W); k++) {
    desc.walls[0].enclose.points = k < 4 ? bankPoints(place, net.waters, place.radius + 12, TOWN.bankWall + 10 * k) : [];
    W = wallsOf(desc, L, S, groundAt, quality);
  }
  return {
    id: place.id, place, desc, houses: L.houses, world: L.world, boxes: L.boxes,
    // the walls / castle apart (a page can hide them): their parts, the bailey's buildings and their colliders
    wallParts: W.flatMap(w => w.parts), wallHouses: W.flatMap(w => w.houses), wallBoxes: W.flatMap(w => w.boxes),
    walls: W.map(w => ({ style: w.style, gates: w.gates, rings: w.rings, towers: w.towers, footprint: w.footprint, keep: w.keep })),
  };
}

/**
 * housekit castle.js describeWalls, except the gates go where the network's ROADS cross the ring (describeWalls also
 * counts the town's straightened street pieces as roads, so a gate could land on a street's straight extension a few
 * metres off the real road).
 */
function wallsOf(desc, L, S, groundAt, quality) {
  const boxes = L.houses.map(h => { const b = houseBox(h.house, S), yd = h.ctx?.yard?.d || 0; if (!yd) return b; const f = h.house.facing; return { ...b, at: [b.at[0] + Math.sin(f) * yd / 2, b.at[1] + Math.cos(f) * yd / 2], d: b.d + yd }; });
  const out = [];
  desc.walls.forEach((w, i) => out.push(describeCastle({ seed: desc.seed * 101 + i, culture: desc.culture, ...w, enclose: { boxes: [...boxes, ...(w.enclose?.boxes || [])], points: [...(w.enclose?.points || []), ...(w.enclose?.inner || [])] } }, CASTLE, S, { groundAt, quality })));
  desc.castles.forEach((w, i) => out.push(describeCastle({ culture: desc.culture, wall: false, ...w, avoid: { boxes } }, CASTLE, S, { groundAt, quality })));
  return out;
}

export { insidePoly };
