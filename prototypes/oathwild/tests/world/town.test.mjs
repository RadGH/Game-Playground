// The town planner (js/world/town.js, town round 2026-11-25): houses never stand on a street, a square, water or each
// other (tested along their whole footprint — lessons rule 25); every door opens onto a street; houses are solid for
// the server's ground; villagers never walk through a house; the town follows its hill; same data = same town.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTerrain } from '../../js/world/terrain.js';
import { planTowns, boxCorners, toLocal, boxesOverlap, CELL } from '../../js/world/town.js';
import { createGround } from '../../js/game/ground.js';
import { TREE_SPECIES } from '../../js/world/scatter.js';
import { villagerLoop, villagerAt } from '../../js/client/play/villagers.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const map = J('../../data/map.json'), towns = J('../../data/towns.json'), placements = J('../../data/placements.json'), npcsFile = J('../../data/npcs.json'), kit = J('../../../../housekit/data/styles.json'), castle = J('../../../../housekit/data/castle.json');
const T = createTerrain(map);
const P = planTowns(T, towns, { placements, npcs: npcsFile.npcs, kit, castle });
const houseBox = h => ({ x: h.at[0], z: h.at[1], hw: h.w / 2, hd: h.d / 2, facing: h.facing });
const inBox = (b, x, z, pad = 0) => { const [lx, lz] = toLocal(b, x, z); return Math.abs(lx) < b.hw + pad && Math.abs(lz) < b.hd + pad; };
function samples(b, step = 0.5) { const out = []; for (let i = 0; i <= Math.ceil(b.hw * 2 / step); i++) for (let k = 0; k <= Math.ceil(b.hd * 2 / step); k++) { const lx = -b.hw + Math.min(b.hw * 2, i * step), lz = -b.hd + Math.min(b.hd * 2, k * step); const c = Math.cos(b.facing), s = Math.sin(b.facing); out.push([b.x + lx * c + lz * s, b.z - lx * s + lz * c]); } return out; }
const segD = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };
const roadDist = (rd, x, z) => { let best = Infinity; for (let q = 0; q < rd.pts.length - 1; q++) best = Math.min(best, segD(x, z, rd.pts[q], rd.pts[q + 1])); return best; };
const lark = P.houses.filter(h => h.town === 'larkford');

// (2026-11-30, the House Kit's town planner: every home has a front yard and a back yard now, so Larkford holds fewer
// houses than its old 47 — roomier on purpose, owner: "cramped alleyways with no front yards")
test('Larkford is a full town with room to breathe: 34+ houses, about a third one storey (#182), shops, yards, lamps, villagers', () => {
  assert.ok(lark.length >= 34, `${lark.length} houses`);
  const one = lark.filter(h => h.storeys === 1).length / lark.length;
  assert.ok(one >= 0.2 && one <= 0.45, `${Math.round(one * 100)}% one storey (owner #182: about a third)`);
  assert.ok(lark.some(h => h.shop), 'some shop fronts');
  assert.ok(P.yards.length >= 20 && P.fences.length >= 40, `${P.yards.length} yards, ${P.fences.length} fence runs`);
  assert.ok(P.props.filter(p => p.lamp).length >= 12, 'street lamps');
  assert.ok(P.villagers.filter(v => v.town === 'larkford').length >= 10, 'villagers');
});

test('no house stands on any street, square, water or another house (whole footprint, every 0.5 m)', () => {
  const pads = T.places.larkford.pads;
  for (const h of P.houses) {
    const b = houseBox(h);
    for (const [x, z] of samples(b)) {
      for (const rd of T.roads) {
        const own = rd.id === h.street;
        if (rd.pts.every(p => Math.hypot(p.x - x, p.z - z) > 60)) continue;
        assert.ok(roadDist(rd, x, z) >= rd.width / 2 - (own ? 0.25 : 0.05), `${h.id} stands on ${rd.id} at ${x.toFixed(1)},${z.toFixed(1)}`);
      }
      for (const p of pads) if (!h.landmark || p.front) assert.ok(!inBox({ x: p.at[0], z: p.at[1], hw: p.size[0] / 2, hd: p.size[1] / 2, facing: p.angle || 0 }, x, z, 0.1), `${h.id} on a square`);
      assert.ok(T.walkable(x, z), `${h.id} on unwalkable ground`);
      const w = T.waterAt(x, z); assert.ok(!w || w.depth < 0, `${h.id} in water`);
    }
    for (const o of P.houses) if (o !== h) assert.ok(!boxesOverlap(b, houseBox(o), 0.06), `${h.id} overlaps ${o.id}`);
    for (const bld of placements.buildings) if (!bld.kit) assert.ok(Math.hypot(bld.at[0] - h.at[0], bld.at[1] - h.at[1]) > (bld.footprint || 6) / 2 + 0.5, `${h.id} through ${bld.id}`);
  }
});

test('every house opens onto a street: its garden gate (or, for a shop, its door spot) is on a street or the square, its front faces the street', () => {
  for (const h of P.houses.filter(h => !h.landmark)) {    // (hand-placed kit buildings: tests/world/town-kit.test.mjs)
    const [x, z] = h.gate || h.door.at;
    const onStreet = T.roads.some(rd => roadDist(rd, x, z) <= rd.width / 2 + 1.6);
    const onSquare = T.places[h.town].pads?.some(p => inBox({ x: p.at[0], z: p.at[1], hw: p.size[0] / 2, hd: p.size[1] / 2, facing: p.angle || 0 }, x, z, 1.6));
    assert.ok(onStreet || onSquare, `${h.id}: door at ${x},${z} opens onto nothing`);
    // the door is in front of the house (local -z), not behind or inside it
    const [, lz] = toLocal(houseBox(h), x, z);
    assert.ok(lz < -h.d / 2, `${h.id}: door not on the front`);
  }
});

test('the town follows its hill: houses sit on plinths at different heights, floors above the ground under them', () => {
  const floors = lark.map(h => h.floorY);
  assert.ok(Math.max(...floors) - Math.min(...floors) > 1.5, `floors span ${(Math.max(...floors) - Math.min(...floors)).toFixed(2)} m`);
  for (const h of P.houses) for (const [x, z] of samples(houseBox(h), 1)) assert.ok(h.floorY >= T.heightAt(x, z) + 0.05, `${h.id} floor below the ground`);
  assert.ok(lark.some(h => h.floorY - h.baseY > 0.5), 'some houses stand on a visible plinth');
});

test('houses, stalls and terrace walls are solid for the shared ground: walking in stops at the wall', () => {
  const G = createGround(T, placements, null, P);
  for (const h of lark.slice(0, 20)) {
    const b = houseBox(h);
    const [dx, dz] = h.door.at;
    // from the door straight at the middle of the house, in steps
    let p = { x: dx, z: dz };
    for (let i = 0; i < 40; i++) p = G.settle(p, { x: p.x + (h.at[0] - dx) / 20, z: p.z + (h.at[1] - dz) / 20 });
    assert.ok(!inBox(b, p.x, p.z, 0.2), `${h.id}: walked into the house to ${p.x.toFixed(2)},${p.z.toFixed(2)}`);
  }
  // someone standing inside one (an old save) is put outside it
  const h = lark[0], b = houseBox(h);
  const out = G.standAt(h.at[0], h.at[1]);
  assert.ok(!inBox(b, out.x, out.z, 0.2), 'standAt puts a body outside the house');
});

test('villagers walk the streets: never through a house, a stall or a terrace wall; their loop closes', () => {
  const boxes = P.boxes;
  for (const v of P.villagers) {
    const loop = villagerLoop(v);
    assert.ok(loop.total > 30, `${v.id}: a loop of ${loop.total} s`);
    for (let t = 0; t < loop.total; t += 0.4) {
      const s = villagerAt(v, loop, t - (v.seed % 997));
      for (const b of boxes) assert.ok(!inBox(b, s.x, s.z, -0.15), `${v.id} at t=${t.toFixed(1)} walks through ${b.house || (b.stall ? 'a stall' : 'a wall')} (${s.x.toFixed(1)},${s.z.toFixed(1)})`);
      for (const c of P.circles) assert.ok(Math.hypot(s.x - c.x, s.z - c.z) > c.r - 0.15, `${v.id} walks through the fountain at t=${t.toFixed(1)}`);
    }
    const a = villagerAt(v, loop, -(v.seed % 997)), z = villagerAt(v, loop, loop.total - 0.01 - (v.seed % 997));
    assert.ok(Math.hypot(a.x - z.x, a.z - z.z) < 3, `${v.id}: the loop does not close`);
  }
});

test('townspeople stand at their work spots: clear of houses, on walkable ground, npcs.json kept in step', () => {
  for (const t of Object.values(towns)) for (const s of t.spots || []) {
    const n = npcsFile.npcs[s.npc];
    assert.ok(n, `${s.npc} is a person`);
    assert.deepEqual(n.at, s.at, `${s.npc}: npcs.json "at" differs from the town spot (run tools/place-world.mjs --write)`);
    for (const b of P.boxes) assert.ok(!inBox(b, s.at[0], s.at[1], 0.2), `${s.npc} stands inside ${b.house || 'a stall / wall'}`);
    assert.ok(T.walkable(...s.at), `${s.npc} on unwalkable ground`);
    assert.ok(towns.idles[s.idle], `${s.npc}: routine ${s.idle} exists`);
  }
});

test('the same data plans the same town (server and every browser agree)', () => {
  const Q = planTowns(createTerrain(map), towns, { placements, npcs: npcsFile.npcs, kit, castle });
  assert.equal(JSON.stringify(Q.houses), JSON.stringify(P.houses));
  assert.equal(JSON.stringify(Q.villagers), JSON.stringify(P.villagers));
  assert.equal(CELL, 3);
});

test('boxes: corners and overlap agree with each other', () => {
  const a = { x: 0, z: 0, hw: 2, hd: 1, facing: 0.7 };
  const cs = boxCorners(a);
  for (const [x, z] of cs) { const [lx, lz] = toLocal(a, x, z); assert.ok(Math.abs(Math.abs(lx) - 2) < 1e-9 && Math.abs(Math.abs(lz) - 1) < 1e-9); }
  assert.ok(boxesOverlap(a, { x: 1, z: 0, hw: 1, hd: 1, facing: 0 }));
  assert.ok(!boxesOverlap(a, { x: 10, z: 0, hw: 1, hd: 1, facing: 0 }));
});

test('town trees: big (scatter.js species), crowns clear of every house, trunks off the streets and solid', () => {
  assert.ok(P.trees.length >= 6, `${P.trees.length} trees`);
  const G = createGround(T, null, null, P);
  for (const t of P.trees) {
    // grown trees are big (lessons rule 74); fruit and blossom trees are the marked small class (Tree Kit round 3)
    assert.ok(t.h >= (TREE_SPECIES[t.art]?.small ? 6 : 10 * 1.8), `${t.art} only ${t.h} m tall`);
    for (const h of P.houses) assert.ok(!inBox(houseBox(h), t.x, t.z, t.crown), `${t.art} at ${t.x},${t.z}: crown through ${h.id}`);
    for (const rd of T.roads) if (rd.pts.some(p => Math.hypot(p.x - t.x, p.z - t.z) < 80)) assert.ok(roadDist(rd, t.x, t.z) > rd.width / 2 + t.r, `${t.art} trunk on ${rd.id}`);
    assert.ok(G.solidsNear(t.x, t.z, 1).some(s => Math.hypot(s.x - t.x, s.z - t.z) < 0.01), 'the trunk is solid');
  }
});

test('the spawn point and every shrine stand in the open (a wake-up spot is never inside or against a house)', () => {
  const spots = [map.spawn.at, ...placements.shrines.map(s => s.at)];
  for (const [x, z] of spots) for (const b of P.boxes) assert.ok(!inBox(b, x, z, 2), `${x},${z} is against ${b.house || 'a stall / wall'}`);
});

test('travellers walk the long roads out and back, every one with its own id', () => {
  const tr = P.villagers.filter(v => v.traveller);
  assert.ok(tr.length >= 8, `${tr.length} travellers`);
  assert.equal(new Set(P.villagers.map(v => v.id)).size, P.villagers.length, 'ids are unique (one body each)');
  for (const v of tr) for (const p of v.route) assert.ok(T.roads.some(rd => roadDist(rd, p.x, p.z) <= rd.width / 2 + 0.1), `${v.id} leaves the road at ${p.x},${p.z}`);
});

test('room to breathe (owner 2026-11-25: "too crowded with incredibly narrow streets, and houses have no yards"; #125 farm in town)', () => {
  // town lanes are 4.5 m or wider (alleys 3 m); houses stand a metre back from their street
  for (const rd of T.roads) if (rd.town) assert.ok(rd.width >= (rd.class === 'trail' && /alley/.test(rd.id) ? 3 : 4), `${rd.id} is ${rd.width} m wide`);
  // every house beyond the core has a yard behind it
  for (const h of P.houses) {
    if (!h.town) continue;                                                     // (a kit building out in the country)
    const def = towns[h.town], R = def.radius, d = Math.hypot(h.at[0] - T.places[h.town].at[0], h.at[1] - T.places[h.town].at[1]);
    if (d <= R * 0.45 || /^square/.test(h.street) || h.landmark) continue;     // (a landmark stands in its own grounds)
    assert.ok(P.yards.some(y => y.house === h.id), `${h.id} (${Math.round(d)} m out) has no yard`);
  }
  // no house or yard on a farm field
  // (a hand-placed landmark may stand at a field's corner — Lark Tower on its terrace: the crops and fence keep off it)
  for (const h of P.houses) if (!h.landmark) for (const [x, z] of samples(houseBox(h), 1)) assert.ok(!T.fieldAt(x, z), `${h.id} stands in a field`);
  for (const y of P.yards) for (const [x, z] of samples({ x: y.at[0], z: y.at[1], hw: y.w / 2 - 0.1, hd: y.d / 2, facing: y.facing }, 1)) assert.ok(!T.fieldAt(x, z), `a yard of ${y.house} is in a field`);
});
