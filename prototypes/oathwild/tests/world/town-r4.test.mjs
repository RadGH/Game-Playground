// Oathwild's towns on the House Kit's town planner (2026-11-30, owner: "yes to updating oathwild" — the kit's round-4
// streets: front yards with fences / gates / paths, roomier lanes, cart-wide alleys, detached edge houses, market streets
// and a market square with stalls and shops, and town walls where they fit). js/world/town.js asks the kit
// (housekit/js/layout.js planStreet / planMarket, housekit/js/castle.js describeCastle) and only says where it may build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTerrain } from '../../js/world/terrain.js';
import { planTowns, toLocal } from '../../js/world/town.js';
import { insidePoly } from '../../../../housekit/js/castle.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const map = J('../../data/map.json'), towns = J('../../data/towns.json'), placements = J('../../data/placements.json'), npcsFile = J('../../data/npcs.json');
const kit = J('../../../../housekit/data/styles.json'), castle = J('../../../../housekit/data/castle.json');
const T = createTerrain(map);
const P = planTowns(T, towns, { placements, npcs: npcsFile.npcs, kit, castle });
const inBox = (b, x, z, pad = 0) => { const [lx, lz] = toLocal(b, x, z); return Math.abs(lx) < b.hw + pad && Math.abs(lz) < b.hd + pad; };
const segD = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };
const roadDist = (rd, x, z) => { let best = Infinity; for (let q = 0; q < rd.pts.length - 1; q++) best = Math.min(best, segD(x, z, rd.pts[q], rd.pts[q + 1])); return best; };
const houseBox = h => ({ x: h.at[0], z: h.at[1], hw: h.w / 2, hd: h.d / 2, facing: h.facing });
function samples(b, step = 0.5) { const out = [], c = Math.cos(b.facing), s = Math.sin(b.facing); for (let i = 0; i <= Math.ceil(b.hw * 2 / step); i++) for (let k = 0; k <= Math.ceil(b.hd * 2 / step); k++) { const lx = -b.hw + Math.min(b.hw * 2, i * step), lz = -b.hd + Math.min(b.hd * 2, k * step); out.push([b.x + lx * c + lz * s, b.z - lx * s + lz * c]); } return out; }
const near = (rd, x, z, R) => rd.pts.some(p => Math.hypot(p.x - x, p.z - z) < R);

test('every home stands behind a front yard: fence and open gate on the lane edge, a path to the door, no house within 2 m of a street', () => {
  const homes = P.houses.filter(h => h.town && !h.landmark && h.gate);
  assert.ok(homes.length >= 40, `${homes.length} homes with a front yard`);
  for (const h of homes) {
    assert.ok(h.front >= 2 - 1e-6, `${h.id}: a front yard of ${h.front} m`);
    const own = T.roads.find(rd => rd.id === h.street);
    assert.ok(own && roadDist(own, ...h.gate) <= own.width / 2 + 0.35, `${h.id}: its gate is ${own ? (roadDist(own, ...h.gate) - own.width / 2).toFixed(2) : '?'} m off its street`);
    assert.ok(P.props.some(p => p.kind === 'yardgate' && Math.hypot(p.at[0] - h.gate[0], p.at[1] - h.gate[1]) < 0.6), `${h.id}: no gate drawn at its gate`);
    // the house itself keeps its front yard's depth from every street (lessons rule 25: the whole footprint)
    for (const [x, z] of samples(houseBox(h), 0.75)) for (const rd of T.roads) if (near(rd, x, z, 80)) assert.ok(roadDist(rd, x, z) >= rd.width / 2 + 1.9, `${h.id} stands ${(roadDist(rd, x, z) - rd.width / 2).toFixed(2)} m from ${rd.id}`);
    // the walk from the gate up the path to the door hits nothing solid
    const [dx, dz] = h.door.at, n = Math.ceil(Math.hypot(h.gate[0] - dx, h.gate[1] - dz) / 0.25);
    for (let i = 0; i <= n; i++) { const x = dx + (h.gate[0] - dx) * i / n, z = dz + (h.gate[1] - dz) * i / n; for (const b of P.boxes) assert.ok(!inBox(b, x, z, -0.05), `${h.id}: the path to the door runs into ${b.house || b.prop || b.townWall || 'something'}`); }
  }
  // the front fences and paths are drawn (kit pieces in P.fences / P.world)
  assert.ok(P.world.filter(p => p.tag === 'path').length >= homes.length, 'a path to every door');
});

test('every house keeps a back yard (beyond the market), and the town keeps its alleys a cart wide between plots', () => {
  for (const h of P.houses.filter(h => h.town && !h.landmark && h.gate)) assert.ok(P.yards.some(y => y.house === h.id && y.d >= 2), `${h.id}: no back yard`);
  // two plots side by side either share a wall (a terrace) or leave a gap a cart passes (kit streetPlan.alleyMin)
  const homes = P.houses.filter(h => h.town && !h.landmark && h.gate);
  for (const a of homes) for (const b of homes) {
    if (a === b || a.street !== b.street || Math.abs(a.facing - b.facing) > 0.05) continue;
    const [lx, lz] = toLocal(houseBox(a), ...b.at);
    if (Math.abs(lz) > 1.5) continue;                                   // (not side by side along the street)
    const gap = Math.abs(lx) - (a.w + b.w) / 2;
    if (gap > 1) assert.ok(gap >= kit.streetPlan.alleyMin - 0.35, `${a.id} and ${b.id}: a ${gap.toFixed(2)} m alley`);
  }
});

test("Larkford's market square: paving, the fountain, stalls clear of the roads, shops facing in, traders behind their stalls", () => {
  const M = P.markets.find(m => m.town === 'larkford');
  assert.ok(M, 'Larkford has a market square');
  assert.equal(M.centre, 'fountain');
  assert.ok(Math.hypot(M.centreAt[0] - towns.larkford.market.centreAt[0], M.centreAt[1] - towns.larkford.market.centreAt[1]) < 0.01, 'the fountain stands where it always stood');
  assert.ok(M.stalls >= 6, `${M.stalls} stalls`);
  assert.ok(P.world.some(p => p.tag === 'market square') && P.world.some(p => p.tag === 'kerb'), 'paving and a kerb are drawn');
  const stalls = P.boxes.filter(b => b.prop === 'marketstall');
  assert.equal(stalls.length, M.stalls, 'every stall is solid (its collider = its drawn size, kit colliderOf)');
  for (const s of stalls) {
    for (const [x, z] of samples(s, 0.4)) for (const rd of T.roads) if (near(rd, x, z, 60)) assert.ok(roadDist(rd, x, z) >= rd.width / 2, `a stall at ${s.x.toFixed(1)},${s.z.toFixed(1)} stands on ${rd.id}`);
    for (const h of P.houses) assert.ok(!samples(s, 0.4).some(([x, z]) => inBox(houseBox(h), x, z)), `a stall in ${h.id}`);
  }
  const shops = P.houses.filter(h => h.town === 'larkford' && h.street === 'square');
  assert.ok(shops.length >= 3, `${shops.length} shops round the square`);
  for (const h of shops) {
    assert.ok(h.shop && h.shopFront, `${h.id}: a shop with a shop front`);
    const [, lz] = toLocal(houseBox(h), ...M.at);                       // the square lies in front of it (local −z)
    assert.ok(lz < -h.d / 2, `${h.id} turns its back on the square`);
  }
  // the traders: behind a stall, outside every collider, on walkable ground, npcs.json in step (boot.js moves them there)
  for (const t of towns.larkford.market.traders) {
    const s = P.spots[t.npc];
    assert.ok(s, `${t.npc} has a stall`);
    assert.ok(stalls.some(b => Math.hypot(b.x - s.at[0], b.z - s.at[1]) < 2.4), `${t.npc} is not at a stall`);
    for (const b of P.boxes) assert.ok(!inBox(b, s.at[0], s.at[1], 0.2), `${t.npc} stands inside ${b.house || b.prop || 'something'}`);
    assert.ok(T.walkable(...s.at), `${t.npc} on unwalkable ground`);
    assert.deepEqual(npcsFile.npcs[t.npc].at, s.at, `${t.npc}: npcs.json "at" differs from the market spot`);
  }
});

test("Larkford's high street (east and west of the square) is a market street: shops with shop fronts right behind a paved apron", () => {
  const hs = P.houses.filter(h => h.town === 'larkford' && /^lark_(road|west)$/.test(h.street));
  assert.ok(hs.length >= 3, `${hs.length} houses on the high street`);
  assert.ok(hs.filter(h => h.shopFront).length >= hs.length / 2, 'most are shop fronts');
  assert.ok(P.world.some(p => p.tag === 'apron'), 'the aprons are drawn');
});

test('town walls where towns.json asks and they fit: every road through a gate, none in water, a field or on a road, every house inside', () => {
  for (const [id, def] of Object.entries(towns)) {
    if (id.startsWith('_') || !def.walls) continue;
    const W = P.townWalls.find(w => w.town === id);
    assert.ok(W, `${id}: its wall was left off (${P.why?.['walls:' + id]})`);
    assert.ok(W.gates.length >= 2, `${id}: ${W.gates.length} gates`);
    const walls = P.boxes.filter(b => b.townWall && b.town === id);
    assert.ok(walls.length > 10, `${id}: ${walls.length} wall pieces`);
    for (const b of walls) for (const [x, z] of samples(b, 0.6)) {
      const w = T.waterAt(x, z); assert.ok(!w || w.depth <= -0.3, `${id}: ${b.townWall} in water at ${x.toFixed(1)},${z.toFixed(1)}`);
      assert.ok(!T.fieldAt(x, z), `${id}: ${b.townWall} in a field`);
    }
    // walk every road near the town every 0.5 m, along its middle and both walking edges: never into the wall
    const [cx, cz] = T.places[id].at;
    for (const rd of T.roads) {
      if (!near(rd, cx, cz, (def.radius || 40) + 60)) continue;
      for (let q = 0; q < rd.pts.length - 1; q++) {
        const a = rd.pts[q], c = rd.pts[q + 1], L = Math.hypot(c.x - a.x, c.z - a.z) || 1, nx = -(c.z - a.z) / L, nz = (c.x - a.x) / L;
        for (let t = 0; t <= L; t += 0.5) for (const off of [0, rd.width / 2 - 0.6, -(rd.width / 2 - 0.6)]) {
          const x = a.x + (c.x - a.x) * t / L + nx * off, z = a.z + (c.z - a.z) * t / L + nz * off;
          for (const b of walls) assert.ok(!inBox(b, x, z, -0.05), `${id}: ${rd.id} runs into the ${b.townWall} at ${x.toFixed(1)},${z.toFixed(1)}`);
        }
      }
    }
    // every house of the town (and the spots of its people) is inside the wall
    for (const h of P.houses.filter(q => q.town === id)) assert.ok(insidePoly(W.line, h.at[0], h.at[1]), `${id}: ${h.id} is outside its wall`);
  }
  assert.ok(P.townWalls.some(w => w.town === 'thornwatch' && w.style === 'town'), 'Thornwatch has its stone town wall');
});

test('the town plan is planned the same every time (server colliders = what every browser draws)', () => {
  const Q = planTowns(createTerrain(map), towns, { placements, npcs: npcsFile.npcs, kit, castle });
  for (const k of ['houses', 'boxes', 'world', 'markets', 'townWalls', 'spots']) assert.equal(JSON.stringify(Q[k]), JSON.stringify(P[k]), k);
});
