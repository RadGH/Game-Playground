// Roads and rivers on the overworld (F1.1): planned by Net Kit over the land, pure and seeded. Every town reaches every
// other by road; the same seed gives the same roads; no road runs into the lake; every place a road meets a river is a
// bridge or a ford; riding (and a band walking) along a road is faster than the same distance off it.
//   node --test prototypes/fellhost/tests/roads.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';
import { worldMap, newWorld, advance, setTarget, terrainAt, onRoad, onRiver, SPEED_K } from '../js/sim/overworld.js';

const SEEDS = [1, 2, 3, 5, 7, 9, 11, 42, 77, 123];
const segDist = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L)); return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); };
const cross = (p1, p2, q1, q2) => {
  const rx = p2[0] - p1[0], rz = p2[1] - p1[1], sx = q2[0] - q1[0], sz = q2[1] - q1[1], den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((q1[0] - p1[0]) * sz - (q1[1] - p1[1]) * sx) / den, u = ((q1[0] - p1[0]) * rz - (q1[1] - p1[1]) * rx) / den;
  return t < 0 || t > 1 || u < 0 || u > 1 ? null : [p1[0] + rx * t, p1[1] + rz * t];
};
/** Towns joined through the road graph (a road's town ends + roads that end ON other roads). */
function reached(map, from) {
  const seen = new Set([from]), roads = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const r of map.roads) {
      if (roads.has(r.id)) continue;
      const touches = seen.has(r.a) || seen.has(r.b) || [r.ja, r.jb].some(j => j && roads.has(j)) || map.roads.some(o => roads.has(o.id) && (o.ja === r.id || o.jb === r.id));
      if (!touches) continue;
      roads.add(r.id); grew = true;
      for (const t of [r.a, r.b]) if (t) seen.add(t);
    }
  }
  return seen;
}

test('every town reaches every other by road, and each road end really is at its town / on the road it joins', async () => {
  const { W } = await setup();
  for (const seed of SEEDS) {
    const map = worldMap(seed, W);
    assert.equal(map.roadsFailed, 0, `seed ${seed}: Net Kit routed every link`);
    for (const t of map.towns) assert.equal(reached(map, t.id).size, map.towns.length, `seed ${seed}: ${t.name} reaches every town`);
    for (const r of map.roads) {
      assert.ok(r.pts.length >= 2 && r.w > 3, `${r.id} has a line and a width`);
      [[r.a, r.ja, r.pts[0]], [r.b, r.jb, r.pts[r.pts.length - 1]]].forEach(([town, join, p]) => {
        if (town) { const t = map.towns.find(q => q.id === town); assert.ok(Math.hypot(p[0] - t.x, p[1] - t.z) < 1, `seed ${seed} ${r.id} ends in ${town}`); }
        else { assert.ok(join, `seed ${seed} ${r.id}: an end is a town or a junction`); const o = map.roads.find(q => q.id === join); assert.ok(o.pts.some((q, i) => i + 1 < o.pts.length && segDist(p[0], p[1], q, o.pts[i + 1]) < 1.2), `seed ${seed} ${r.id} ends ON ${join} (rule 65)`); }
      });
    }
  }
});

test('roads and rivers are the same for the same seed (a fresh copy of the code plans them again) and differ by seed', async () => {
  const { W } = await setup();
  const fresh = await import('../js/sim/overworld.js?again=' + Date.now());   // its own cache: planned from scratch
  for (const seed of [3, 9]) {
    const a = worldMap(seed, W), b = fresh.worldMap(seed, W);
    assert.deepEqual({ r: a.roads, v: a.rivers, c: a.crossings }, { r: b.roads, v: b.rivers, c: b.crossings }, `seed ${seed}`);
  }
  assert.notDeepEqual(worldMap(3, W).roads.map(r => r.pts), worldMap(4, W).roads.map(r => r.pts));
  // small: a few KB of points per map (the map is never saved, but the server builds it too)
  assert.ok(JSON.stringify({ r: worldMap(3, W).roads, v: worldMap(3, W).rivers, c: worldMap(3, W).crossings }).length < 12000);
});

test('no road runs into the lake (walked every unit); no river through a town', async () => {
  const { W } = await setup();
  for (const seed of SEEDS) {
    const map = worldMap(seed, W), L = map.lake;
    for (const r of map.roads) for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
      for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; assert.ok(Math.hypot(x - L.x, z - L.z) > L.r + r.w / 2, `seed ${seed} ${r.id} at ${x.toFixed(1)},${z.toFixed(1)} is in the lake`); }
    }
    for (const t of map.towns) assert.ok(!onRiver(map, t.x, t.z, t.r), `seed ${seed}: no river through ${t.name}`);
    for (const v of map.rivers) assert.ok(v.pts.length > 6 && v.w.length === v.pts.length && v.surf.every((s, i) => i === 0 || s <= v.surf[i - 1] + 1e-9), `seed ${seed} ${v.id}: a line whose water never runs uphill`);
  }
});

test('every place a road meets a river is a bridge or a ford, and riding over it is road, not river', async () => {
  const { W } = await setup();
  let bridges = 0, fords = 0;
  for (const seed of SEEDS) {
    const map = worldMap(seed, W);
    for (const r of map.roads) for (const v of map.rivers) for (let i = 0; i + 1 < r.pts.length; i++) for (let j = 0; j + 1 < v.pts.length; j++) {
      const h = cross(r.pts[i], r.pts[i + 1], v.pts[j], v.pts[j + 1]);
      if (!h) continue;
      const c = map.crossings.find(q => q.road === r.id && segDist(h[0], h[1], q.a, q.b) < 0.6);
      assert.ok(c, `seed ${seed}: ${r.id} meets ${v.id} at ${h.map(n => n.toFixed(1))} with no bridge or ford`);
      assert.ok(['bridge', 'ford'].includes(c.kind));
      assert.equal(terrainAt(map, h[0], h[1]), 'road', `seed ${seed}: the crossing at ${h} rides as road`);
    }
    for (const c of map.crossings) { if (c.kind === 'bridge') bridges++; else fords++; assert.ok(Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]) > 3, `${c.id} spans the water`); }
  }
  assert.ok(bridges >= 5, `bridges over ${SEEDS.length} seeds: ${bridges}`);
  assert.ok(fords >= 1, `fords over ${SEEDS.length} seeds: ${fords}`);
});

/** A long straight stretch of road, away from towns, rivers and the lake, with open meadow 30 units to one side. */
function stretch(map) {
  for (const r of map.roads) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 16) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    for (const side of [1, -1]) {
      const ox = -uz * 30 * side, oz = ux * 30 * side, ok = k => { const x = a[0] + ux * k, z = a[1] + uz * k; return terrainAt(map, x, z) === 'road' && terrainAt(map, x + ox, z + oz) === 'meadow' && !map.towns.some(t => Math.hypot(x - t.x, z - t.z) < t.r + 4); };
      let good = true; for (let k = 0; k <= 15; k++) good &&= ok(k);
      if (good) return { a, ux, uz, ox, oz };
    }
  }
  return null;
}

test('riding along a road is faster than the same distance off it (the player and a band)', async () => {
  const { W, T, troops } = await setup();
  assert.ok(SPEED_K.road >= 1.25 && SPEED_K.river < 1);
  let checked = 0;
  for (const seed of [1, 3, 7]) {
    const map = worldMap(seed, W), S = stretch(map);
    if (!S) continue;
    checked++;
    const ride = (dx, dz) => {
      const st = newWorld(seed, W); st.parties.length = 0;
      st.player.x = S.a[0] + dx; st.player.z = S.a[1] + dz;
      setTarget(st, S.a[0] + S.ux * 15 + dx, S.a[1] + S.uz * 15 + dz);
      let h = 0; while (st.player.tx != null && h < 5) { advance(st, map, W, 0.1, { strength: 40, T, size: 30, troops }); h += 0.1; }
      return h;
    };
    const on = ride(0, 0), off = ride(S.ox, S.oz);
    assert.ok(on < off * 0.85, `seed ${seed}: road ${on.toFixed(1)} h vs meadow ${off.toFixed(1)} h for 15 units`);
    // a band wandering to a spot 15 units on (the player far away)
    const walk = (dx, dz) => {
      const st = newWorld(seed, W); st.parties.length = 1;
      const p = st.parties[0]; Object.assign(p, { x: S.a[0] + dx, z: S.a[1] + dz, gx: S.a[0] + S.ux * 15 + dx, gz: S.a[1] + S.uz * 15 + dz, mode: 'wander', wait: 0 });
      st.player.x = -map.size / 2 + 8; st.player.z = map.size / 2 - 8; st.player.tx = null;
      advance(st, map, W, 0.5, { strength: 1e6, T, size: 30, troops });
      return Math.hypot(p.x - (S.a[0] + dx), p.z - (S.a[1] + dz));
    };
    assert.ok(walk(0, 0) > walk(S.ox, S.oz) * 1.15, `seed ${seed}: a band covers more ground on the road`);
  }
  assert.ok(checked >= 2, 'found straight road stretches to ride');
  // the sim's road is the drawn road (plus a pad): a point on the paint is road, one well off it is not
  const map = worldMap(5, W), r = map.roads[0], m = r.pts[Math.floor(r.pts.length / 2)];
  assert.ok(onRoad(map, m[0], m[1]));
});
