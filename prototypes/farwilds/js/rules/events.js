// Far Wilds C4 — rare world events (data/events.json). Pure: the ground and water come in as functions, so every device
// sees the same events on the same spots on the same game day. The ONE reader of data/events.json.
//
//   dayOf(clock)                                     → the game day (a day = 1440 game minutes = 24 real minutes)
//   eventsOn(D, T, seed, day, { start, ground, water, towns })
//                                                    → [{ id, kind, ring, x, z, level, name, line, colour, route? }]
//   eventRoster(D, ring)                             → the monster ids a ring's guards / champion come from
//   guardsOf(D, ev)                                  → [{ monster, level, elite: props | null }] (a star's guards)
//   championOf(D, T, ev)                             → { monster, level, hp, dmg, xp, scale } (a wandering champion)
//   eventLoot(D, ev)                                 → { rolls, better, gold, table, crystals: { id, n } }
//   routeAt(ev, t)                                   → [x, z] where a champion walks at t seconds into its day
import { ringAt, distanceOf, levelAt } from './bands.js';
import { hash01 } from './packs.js';
import { drySpot } from './waystones.js';
import { matId } from './gather.js';

const EV = D => D.events?.kinds || {};
const KIND_SALT = { starfall: 4401, wanderer: 4402, merchant: 4403 };
export const dayOf = clock => Math.floor((clock || 0) / 1440);

/** The ring's own monsters (its roster's ids, most common first). */
export function eventRoster(D, ring) {
  const R = (typeof ring === 'string' ? D.bands.rings.find(r => r.id === ring) : ring) || D.bands.rings[0];
  return [...(R.roster || [])].sort((a, b) => (b.weight || 1) - (a.weight || 1)).map(m => m.monster);
}

export function eventsOn(D, T, seed, day, { start, ground, water, towns = [], roads = [] }) {
  const out = [], rings = D.bands.rings;
  const avoid = (x, z) => towns.some(t => Math.hypot(x - t.x, z - t.z) < (t.R || 90) + 60);
  for (const [kind, K] of Object.entries(EV(D))) {
    const salt = KIND_SALT[kind] || 4499;
    rings.forEach((ring, i) => {
      if (i < (K.fromRing || 0)) return;
      if (hash01(seed, day, i, salt) >= K.chance) return;
      const from = i === 0 ? Math.max((T.safeRadius || 220) + 260, 480) : rings[i - 1].to, to = ring.to ?? from + 900;
      const a = hash01(seed, day, i, salt + 1) * Math.PI * 2, r = from + 100 + (to - from - 200) * hash01(seed, day, i, salt + 2);
      const x0 = start[0] + Math.cos(a) * r, z0 = start[1] + Math.sin(a) * r;
      // C5: the travelling merchant stands by a road of its ring (the road point nearest its seeded spot), facing along it
      const onRoad = K.road ? roadSpot(roads, x0, z0, from + 40, to - 40, start, avoid, water, ground) : null;
      if (K.road && !onRoad) return;
      const [x, z] = onRoad ? [onRoad.x, onRoad.z] : drySpot(x0, z0, { ground, water, avoid, tries: 60, step: 9 });
      if (avoid(x, z)) return;
      const level = levelAt(T, distanceOf(x, z, start)) + (K.levelUp || 0);
      const names = K.names || [K.name];
      const ev = { id: `ev-${kind}-${day}-${i}`, kind, ring: ring.id, ringName: ring.name, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, level, name: names[Math.floor(hash01(seed, day, i, salt + 3) * names.length)], line: K.line || '', colour: K.colour || '#ffffff', day };
      if (kind === 'wanderer') ev.route = routeOf(K, seed, day, i, [x, z], { ground, water, avoid });
      if (onRoad) ev.facing = onRoad.facing;
      out.push(ev);
    });
  }
  return out;
}

/** C5: the point of a road (Realm Kit net.roads: pts = x, z, y, flag per point) nearest (x0, z0) inside the ring's band
 *  [lo, hi] from the start, dry, away from towns; pulled 5.5 m to the road's side → { x, z, facing } (facing along it). */
export function roadSpot(roads, x0, z0, lo, hi, start, avoid = () => false, water = () => null, ground = () => 0) {
  let best = null, bd = Infinity;
  for (const r of roads || []) {
    const p = r.pts || [], hw = (r.width || 5) / 2;
    for (let i = 0; i + 4 < p.length; i += 8) {
      const x = p[i], z = p[i + 1], d0 = Math.hypot(x - start[0], z - start[1]);
      if (d0 < lo || d0 > hi || p[i + 3] === 1) continue;
      const d = Math.hypot(x - x0, z - z0); if (d >= bd) continue;
      const dx = p[i + 4] - x, dz = p[i + 5] - z, L = Math.hypot(dx, dz) || 1;
      const sx = x - dz / L * (hw + 3.5), sz = z + dx / L * (hw + 3.5);
      if (avoid(sx, sz)) continue;
      const w = water(sx, sz); if (w !== null && w > ground(sx, sz) - 0.3) continue;
      bd = d; best = { x: Math.round(sx * 10) / 10, z: Math.round(sz * 10) / 10, facing: Math.atan2(dx / L, dz / L) };
    }
  }
  return best;
}

/** A champion's walk: `legs` dry spots each ~`metres` from the one before, out and back again (seeded). */
function routeOf(K, seed, day, i, at, { ground, water, avoid }) {
  const W = K.walk || { legs: 4, metres: 220 }, pts = [at];
  let [x, z] = at, a = hash01(seed, day, i, 4410) * Math.PI * 2;
  for (let k = 0; k < W.legs; k++) {
    a += (hash01(seed, day, i, 4420 + k) - 0.5) * 2.2;
    const [px, pz] = drySpot(x + Math.cos(a) * W.metres, z + Math.sin(a) * W.metres, { ground, water, avoid, tries: 40, step: 10 });
    pts.push([Math.round(px), Math.round(pz)]); x = px; z = pz;
  }
  return pts;
}

/** Where a champion is at t seconds into its walk (1.4 m/s along its route, then back, round and round). */
export function routeAt(ev, t, speed = 1.4) {
  const R = ev.route; if (!R || R.length < 2) return [ev.x, ev.z];
  const legs = []; let tot = 0;
  for (let k = 1; k < R.length; k++) { const l = Math.hypot(R[k][0] - R[k - 1][0], R[k][1] - R[k - 1][1]); legs.push(l); tot += l; }
  let s = (t * speed) % (tot * 2); if (s > tot) s = tot * 2 - s;
  for (let k = 0; k < legs.length; k++) {
    if (s <= legs[k]) { const f = legs[k] ? s / legs[k] : 0; return [R[k][0] + (R[k + 1][0] - R[k][0]) * f, R[k][1] + (R[k + 1][1] - R[k][1]) * f]; }
    s -= legs[k];
  }
  return R[R.length - 1];
}

/** A star's guards: the ring's own monsters at the star's level, the first an elite with `props` properties. */
export function guardsOf(D, ev) {
  const K = EV(D)[ev.kind], ids = eventRoster(D, ev.ring), n = K?.guards?.count || 3;
  return Array.from({ length: n }, (_, k) => ({ monster: ids[k % Math.max(1, Math.min(ids.length, 3))], level: ev.level, elite: k === 0 ? propsFor(D, ev, K?.guards?.props || 1) : null }));
}
/** The star's elite's properties (seeded per event; Oathwild's + Far Wilds' own, data/elites.json order). */
function propsFor(D, ev, n) {
  const pool = [...(D.elites?.order || [])].filter(id => D.elites.props?.[id]), out = [];
  for (let i = 0; out.length < n && pool.length; i++) out.push(pool.splice(Math.floor(hash01(ev.day, ev.x | 0, ev.z | 0, 4440 + i) * pool.length), 1)[0]);
  const order = D.elites?.order || []; return out.sort((a, b) => order.indexOf(a) - order.indexOf(b));
}
/** A wandering champion: the ring's strongest-looking roster monster (its rarest), grown by the kind's numbers. */
export function championOf(D, T, ev) {
  const K = EV(D).wanderer, ids = eventRoster(D, ev.ring);
  const monster = ids[ids.length - 1 - Math.floor(hash01(ev.day, ev.x | 0, 4430) * Math.min(3, ids.length))] || ids[0];
  return { monster, level: ev.level, hp: K.hp || 6, dmg: K.dmg || 1.4, xp: K.xp || 5, scale: K.scale || 1.2, name: ev.name };
}
/** What an event gives: loot rolls at its level and crystals one tier above its ring's (capped at the last tier). */
export function eventLoot(D, ev) {
  const K = EV(D)[ev.kind] || {}, L = K.loot || {}, ri = Math.max(0, D.bands.rings.findIndex(r => r.id === ev.ring));
  return { rolls: L.rolls || 3, better: L.better || 0.5, gold: L.gold || 2, table: L.table || 'chest_boss', crystals: { id: matId('crystal', Math.min(D.bands.rings.length - 1, ri + 1)), n: L.crystals || 2 } };
}
export const eventKind = (D, kind) => EV(D)[kind] || null;
export const ringOfEvent = (D, ev, start) => ringAt(D, distanceOf(ev.x, ev.z, start));
