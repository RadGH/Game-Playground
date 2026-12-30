// Realm Kit — the bridges as they are walked (2026-12-29, Far Wilds reports 365 "I wade through the bridge" and 366 "I
// cannot get onto the bridge"). The House Kit's own deck line of every bridge (exactly the drawn boards, humps and sags
// included) and a ramp from each deck end down to the ground where the end stands above it. Pure (no three.js); the page
// and the workers make the same ones from the same realm.
//   const decks = createDecks(realm)
//   decks.at(x, z)  → { i, y, ramp } the deck (or ramp) over this spot, or null — the SAME object each call
//   decks.ramps(i)  → [{ at, dir, y, len, y1, ground }] (housekit/js/bridges.js describeBridgeRamp draws one)
//   decks.line(i)   → { pts: [[x, y, z] …], L, W }
import { describeBridge } from '../../housekit/js/describe.js';
import { HK_STYLES } from './towngrounds.js';

export const RAMP = { slope: 0.3, from: 0.05, step: 0.5, max: 24 };
const CELL = 32;

export function createDecks(realm, { ramps = true } = {}) {
  const list = (realm.net?.bridges || []).map((b, i) => ({ b, i })).filter(({ b }) => b.kind !== 'ford' && b.kind !== 'stepping');
  const recs = new Map(), cells = new Map(), key = (i, j) => i * 65536 + j;
  for (const { b, i } of list) {
    const { a, b: c, width } = b.spec, R = width + RAMP.max;
    for (let gj = Math.floor((Math.min(a[1], c[1]) - R) / CELL); gj <= (Math.max(a[1], c[1]) + R) / CELL; gj++) for (let gi = Math.floor((Math.min(a[0], c[0]) - R) / CELL); gi <= (Math.max(a[0], c[0]) + R) / CELL; gi++) {
      const k = key(gi, gj); (cells.get(k) || cells.set(k, []).get(k)).push(i);
    }
  }
  function rampFrom(end, dir, y, W) {
    // (the lowest of three spots across the way: a ramp ends in the ground over its whole width)
    const g = d => { let m = Infinity; for (const s of [-0.45, 0, 0.45]) m = Math.min(m, realm.groundAt(end[0] + dir[0] * d - dir[1] * s * W, end[1] + dir[1] * d + dir[0] * s * W)); return m; };
    if (!ramps || y - g(0.4) < RAMP.from) return null;
    const ground = [[0, g(0)]];
    let len = 0;
    while (len < RAMP.max) { len += RAMP.step; const h = g(len); ground.push([len, h]); if (y - RAMP.slope * len <= h + 0.02) break; }
    return { at: end, dir, y, len, y1: y - RAMP.slope * len, ground, width: W };
  }
  function rec(i) {
    if (recs.has(i)) return recs.get(i);
    const b = realm.net.bridges[i], D = describeBridge(b.spec, HK_STYLES), pts = D.deck, a = b.spec.a, c = b.spec.b;
    const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz) || 0.01, ux = dx / L, uz = dz / L;
    const us = pts.map(p => (p[0] - a[0]) * ux + (p[2] - a[1]) * uz), W = D.width;
    const r = { i, a, ux, uz, L, W, pts, us, ra: rampFrom(a, [-ux, -uz], pts[0][1], W), rb: rampFrom(c, [ux, uz], pts[pts.length - 1][1], W) };
    recs.set(i, r);
    return r;
  }
  const out = { i: -1, y: 0, ramp: false };
  function at(x, z) {
    const near = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!near) return null;
    let found = false;
    for (const i of near) {
      const r = rec(i), dx = x - r.a[0], dz = z - r.a[1], lat = dx * -r.uz + dz * r.ux;
      if (Math.abs(lat) > r.W / 2) continue;
      const u = dx * r.ux + dz * r.uz; let y, ramp = false;
      if (u >= 0 && u <= r.L) {
        const U = r.us; let k = Math.min(U.length - 2, Math.floor(u / r.L * (U.length - 1)));
        while (k > 0 && u < U[k]) k--; while (k < U.length - 2 && u > U[k + 1]) k++;
        const f = Math.max(0, Math.min(1, (u - U[k]) / ((U[k + 1] - U[k]) || 1)));
        y = r.pts[k][1] + (r.pts[k + 1][1] - r.pts[k][1]) * f;
      } else {
        const q = u < 0 ? r.ra : r.rb, d = u < 0 ? -u : u - r.L;
        if (!q || d > q.len) continue;
        y = q.y - RAMP.slope * d; ramp = true;
      }
      if (!found || y > out.y) { out.i = i; out.y = y; out.ramp = ramp; found = true; }
    }
    return found ? out : null;
  }
  return { at, line: i => rec(i), ramps: i => { const r = rec(i); return [r.ra, r.rb].filter(Boolean); }, get count() { return list.length; } };
}

/**
 * Who is on a bridge and who is under it, for a game whose ground is asked as ground(x, z) with no height. Everyone is on
 * top unless they came in under the boards; a body that did is remembered (and moved on by its own next step), and near
 * it the ground is the river bed again.
 *   const sides = createDeckSides({ decks, land(x, z), water(x, z) → level | null })
 *   sides.ground(x, z)               the deck, the ramp or the land here
 *   sides.step(prev, next, { hero }) → { feet, y, below, stop, onDeck, commit() }   one body's step: the height it leaves
 *                                    from, the height it comes to; stop: no room under the boards there. Call commit()
 *                                    when the step is taken.
 *   sides.follow(x, z)               where the hero is, once a frame (jumped, glided or carried away from under a bridge)
 */
export function createDeckSides({ decks, land, water, step: STEP = 0.6, room: ROOM = 1.4, thick = 0.4 }) {
  const under = [], HERO = 14, BODY = 1.5, FAR = 90;
  const isUnder = (i, x, z) => under.some(u => u.i === i && Math.hypot(u.x - x, u.z - z) < (u.hero ? HERO : BODY));
  const ground = (x, z) => {
    const g = land(x, z), d = decks.at(x, z);
    return !d || d.y <= g || (!d.ramp && under.length && isUnder(d.i, x, z)) ? g : d.y;
  };
  const float = (x, z, g) => { const w = water(x, z); return w !== null && w - g > 1.3 ? w - 1.25 : g; };      // a swimmer's feet
  function markOf(p, hero) {
    let best = null, bd = Infinity;
    for (const u of under) { const d = Math.hypot(u.x - p.x, u.z - p.z); if (u.hero === hero && d < (hero ? 3 : 0.4) && d < bd) { bd = d; best = u; } }
    return best;
  }
  function step(prev, next, { hero = false } = {}) {
    const mark = markOf(prev, hero), feet = mark ? land(prev.x, prev.z) : ground(prev.x, prev.z), o = decks.at(next.x, next.z);
    let y = land(next.x, next.z), below = false, stop = false, onDeck = false;
    if (o && o.y > y) {
      const i = o.i, dy = o.y, f0 = float(prev.x, prev.z, feet);
      below = !o.ramp && ((mark && mark.i === i) || dy - f0 > STEP + 0.3);
      if (below) { const top = dy - thick, room = top - float(next.x, next.z, y); stop = room < ROOM && top - f0 > room; }
      else { y = dy; onDeck = true; }
      if (below) return { feet, y, below, stop, onDeck, commit() { if (mark) { mark.i = i; mark.x = next.x; mark.z = next.z; } else under.push({ i, x: next.x, z: next.z, hero }); } };
    }
    return { feet, y, below, stop, onDeck, commit() { if (mark) under.splice(under.indexOf(mark), 1); } };
  }
  function follow(x, z) {
    for (let k = under.length - 1; k >= 0; k--) {
      const u = under[k], d = Math.hypot(u.x - x, u.z - z);
      if (d <= (u.hero ? 1.5 : FAR)) continue;
      const o = u.hero && d < 6 ? decks.at(x, z) : null;
      if (o && o.i === u.i && !o.ramp) { u.x = x; u.z = z; } else under.splice(k, 1);
    }
  }
  return { ground, step, follow, get under() { return under; } };
}
