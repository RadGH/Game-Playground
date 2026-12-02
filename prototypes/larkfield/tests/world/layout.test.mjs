// The baked layout (PLAN §7 A4, lessons rules 21, 24, 25, 74, 76): no tree, rock or prop on a road, a street, a bridge
// deck or in a building (by its collider, not its centre); every door opens onto a street you can walk to; trees are big
// (a grown tree ≥ 10× a 1.8 m person); the woodlot is there for the farm; the locked edges are drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { MAP, TOWNS, terrain, scatterOf, world } from './load.mjs';

const W = world({ open: 'all' });
const TILES = MAP.baked.tiles.map(([tx, tz]) => ({ tx, tz, s: scatterOf(tx, tz) }));
const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
const streets = Object.entries(TOWNS).filter(([k]) => !k.startsWith('_')).flatMap(([, t]) => t.streets);
const houses = Object.entries(TOWNS).filter(([k]) => !k.startsWith('_')).flatMap(([, t]) => t.boxes.filter(b => b.kind === 'house'));
const inBox = (b, x, z, grow) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.at[0], dz = z - b.at[1]; return Math.abs(dx * c - dz * s) < b.w / 2 + grow && Math.abs(dx * s + dz * c) < b.d / 2 + grow; };

test('nothing stands on a road, a street, a bridge deck or in a building (collider footprints)', () => {
  const bad = [];
  for (const { tx, tz, s } of TILES) for (const [x, z, r, , kind] of s.colliders) {
    const road = terrain.roadAt(x, z);
    if (road || MAP.roads.some(rd => rd.pts.some((p, i) => i && segD([x, z], rd.pts[i - 1], p) < rd.width / 2 + r))) { bad.push(`${kind} on a road at ${x},${z}`); continue; }
    if (streets.some(st => st.pts.some((p, i) => i && segD([x, z], st.pts[i - 1], p) < st.width / 2 + r))) { bad.push(`${kind} on a street at ${x},${z}`); continue; }
    if (MAP.crossings.some(c => segD([x, z], c.deck[0], c.deck[1]) < c.bridge.width / 2 + r)) { bad.push(`${kind} on the bridge at ${x},${z}`); continue; }
    if (houses.some(b => inBox(b, x, z, r))) bad.push(`${kind} in a building at ${x},${z} (tile ${tx},${tz})`);
  }
  assert.deepEqual(bad.slice(0, 10), []);
});

test('trees are big: grown trees ≥ 10× a 1.8 m person (median), giants in the woods, the old oak on the farm', () => {
  const grown = [], giants = [];
  for (const { s } of TILES) for (const [id, , , , , state, h, giant] of s.trees) { if (state === 'mature' || state === 'ancient') grown.push(h); if (giant) giants.push(h); }
  grown.sort((a, b) => a - b);
  assert.ok(grown.length > 5000, `${grown.length} grown trees`);
  assert.ok(grown[grown.length >> 1] >= 18, `median ${grown[grown.length >> 1]}`);
  assert.ok(grown[Math.floor(grown.length * 0.1)] >= 18, '90 % of grown trees are 18 m or more');
  assert.ok(giants.length > 50 && giants.every(h => h >= 30), 'giants stand over the woods');
  const oak = MAP.farm.oak, o = MAP.farm.origin, at = [o[0] + oak[0], o[1] + oak[1]];
  assert.ok(TILES.some(({ s }) => s.trees.some(t => t[0] === 'oak' && Math.hypot(t[1] - at[0], t[2] - at[1]) < 0.5 && t[6] >= 24)), 'the old oak');
  // the woodlot on the farm's east edge (~60 trees)
  const wl = MAP.farm.woodlot, n = TILES.reduce((c, { s }) => c + s.trees.filter(t => t[1] >= o[0] + wl[0] && t[1] <= o[0] + wl[2] && t[2] >= o[1] + wl[1] && t[2] <= o[1] + wl[3]).length, 0);
  assert.ok(n >= 25 && n <= 140, `${n} woodlot trees`);
});

test('the farm stays open for the field: no tree, rock or prop on the farm outside the woodlot', () => {
  const o = MAP.farm.origin, wl = MAP.farm.woodlot, oak = MAP.farm.oak;
  for (const { s } of TILES) for (const [x, z, , , kind] of s.colliders) {
    const fx = x - o[0], fz = z - o[1];
    if (Math.abs(fx) > 130 || Math.abs(fz) > 110) continue;
    const inWoodlot = fx >= wl[0] && fx <= wl[2] && fz >= wl[1] && fz <= wl[3], isOak = Math.hypot(fx - oak[0], fz - oak[1]) < 1;
    assert.ok(inWoodlot || isOak, `${kind} on the farm at ${fx.toFixed(1)},${fz.toFixed(1)}`);
  }
});

test('every door opens onto a street you can walk to', () => {
  const bad = [];
  for (const [sid, t] of Object.entries(TOWNS)) {
    if (sid.startsWith('_')) continue;
    const lines = [...t.streets, ...MAP.roads.map(r => ({ pts: r.pts }))];
    for (const h of t.houses) {
      if (!h.door) { bad.push(`${sid}.${h.id}: no door`); continue; }
      let best = null, bd = Infinity;
      for (const st of lines) for (let i = 1; i < st.pts.length; i++) { const d = segD(h.door, st.pts[i - 1], st.pts[i]); if (d < bd) { bd = d; best = [st.pts[i - 1], st.pts[i]]; } }
      if (bd > 45) { bad.push(`${sid}.${h.id}: the nearest street is ${bd.toFixed(0)} m away`); continue; }
      // the street point nearest the door
      const [a, b] = best, dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz, tt = Math.max(0, Math.min(1, ((h.door[0] - a[0]) * dx + (h.door[1] - a[1]) * dz) / L)), q = [a[0] + dx * tt, a[1] + dz * tt];
      if (W.walk.blockedAt(h.door[0], h.door[1], 0.3) === 'thing' && !W.walk.blockedAt(h.door[0], h.door[1], 0.2)) continue;   // a door mouth narrower than the nav grid: walk.js decides
      const p = W.nav.gridPath(h.door, q, { maxNodes: 20000 });
      if (!p) bad.push(`${sid}.${h.id}: no way from the door to the street`);
    }
  }
  assert.deepEqual(bad.slice(0, 10), []);
});

test('locked edges are drawn: a thicket of trees along every dry stretch of Haskett Wood\'s edge', () => {
  let n = 0;
  for (const { s } of TILES) for (const t of s.trees) if (t[2] > -206 && t[2] < -194 && t[1] > -10 && t[1] < 330) n++;
  assert.ok(n >= 40, `${n} thicket trees on the wood's south edge`);
  assert.equal(readdirSync(new URL('../../data/world/scatter/', import.meta.url)).length, 100);
});
