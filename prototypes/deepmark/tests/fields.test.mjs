// Deepmark round D3 — the Mill Fields, the first outdoor zone. Pure (node):
//   node --test prototypes/deepmark/tests/fields.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { planFields, fieldsPrint } from '../js/rules/fields.js';
import { createTownWalk } from '../js/rules/townwalk.js';
import { lineDist, inBox } from '../js/rules/town.js';
import { planSpawns } from '../js/rules/spawns.js';
import { zoneOf } from '../js/rules/zones.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const FIELDS = J('../data/fields.json'), STYLES = J('../../../housekit/data/styles.json');
const { D } = await bootDeepmark({ seed: 7 });
const SEEDS = [1, 7, 8, 123, 4242];
const walkOf = F => createTownWalk({ bounds: F.walkBounds, boxes: F.layout.boxes, circles: [...F.biome.colliders, ...F.wood.colliders], groundAt: F.groundAt, water: F.wet, decks: F.layout.bridges });
const plans = new Map(SEEDS.map(s => [s, planFields(FIELDS, D, 'mill-fields', s, STYLES)]));

test('the fields: same seed → the same fields, another seed → others; a road from end to end, fenced fields with crops, a bridge, a waystone', () => {
  const a = plans.get(7), b = planFields(FIELDS, D, 'mill-fields', 7, STYLES), c = plans.get(8);
  assert.equal(fieldsPrint(a), fieldsPrint(b));
  assert.notEqual(fieldsPrint(a), fieldsPrint(c));
  assert.ok(a.road.pts[0][0] <= 0.5 && a.road.pts.at(-1)[0] >= a.length - 0.5, 'the road runs the whole zone');
  assert.equal(a.farms.length, FIELDS['mill-fields'].farms.length);
  assert.ok(a.layout.boxes.filter(x => x.kind === 'fence').length > 20, 'fenced fields');
  assert.ok(a.crops.length > 200, `crops: ${a.crops.length}`);
  assert.ok(a.layout.bridges.length === 1 && a.layout.boxes.some(x => x.kind === 'waystone'));
  assert.ok(a.biome.trees.length + a.wood.trees.length > 30, 'a meadow and a wood belt');
});

test('nothing grows on the road, a field, the brook or a building; crops stand inside their fields and out of the water', () => {
  for (const F of plans.values()) {
    for (const t of [...F.biome.trees, ...F.wood.trees]) {
      for (const d of F.drives) assert.ok(lineDist(d.pts, t.x, t.z) > d.width / 2, `tree on a road at ${t.x},${t.z}`);
      assert.ok(lineDist(F.stream.pts, t.x, t.z) > F.stream.width / 2, `tree in the brook at ${t.x},${t.z}`);
      assert.ok(!F.farms.some(f => inBox({ at: f.at, w: f.size[0], d: f.size[1], yaw: f.yaw }, t.x, t.z)), `tree in a field at ${t.x},${t.z}`);
    }
    for (const c of F.crops) {
      assert.ok(F.farms.some(f => inBox({ at: f.at, w: f.size[0], d: f.size[1], yaw: f.yaw }, c.x, c.z)), `crop outside its field at ${c.x},${c.z}`);
      assert.ok(!F.wet(c.x, c.z), 'crop in the water');
    }
  }
});

test('the walk: from the town end over the bridge to the waystone and the far end; every pack can be reached; the brook is not walked', () => {
  for (const [seed, F] of plans) {
    const W = walkOf(F);
    const from = W.standAt(...F.arrive.town.at);
    assert.ok(Math.hypot(from.x - F.arrive.town.at[0], from.z - F.arrive.town.at[1]) < 2, `${seed}: the arrival is open ground`);
    const ws = W.standAt(...F.arrive.waystone.at);
    assert.ok(Math.hypot(ws.x - F.arrive.waystone.at[0], ws.z - F.arrive.waystone.at[1]) < 2, `${seed}: the waystone arrival is open ground`);
    assert.ok(W.path(from, ws), `${seed}: town end → waystone`);
    assert.ok(W.path(ws, W.standAt(...F.ends.east.at)), `${seed}: waystone → the far end`);
    assert.ok(W.path(ws, W.standAt(...F.ends.west.at)), `${seed}: waystone → back to the town end`);
    for (const p of F.packs) for (const m of p.members) {
      const s = W.standAt(m.at[0], m.at[1]);
      assert.ok(Math.hypot(s.x - m.at[0], s.z - m.at[1]) < 2.5, `${seed}: ${m.monster} stands on open ground (${m.at})`);
      assert.ok(W.path(from, s), `${seed}: ${p.id} can be reached`);
    }
    const sx = F.stream.x;
    assert.ok(W.walkable(sx, 0) && W.y(sx, 0) > 0.1, `${seed}: on the bridge, above the water`);
    assert.ok(!W.walkable(F.stream.pts.find(q => q[1] >= 12)[0], 12), `${seed}: the brook itself is not walked`);
  }
});

test('the packs: levels 1-2 rising along the road, elites only from eliteFrom, one named; nobody at or in sight of either arrival', () => {
  const Z = zoneOf(D, 'mill-fields'), Pk = FIELDS['mill-fields'].packs;
  for (const [seed, F] of plans) {
    let prev = 0, named = 0;
    for (const p of F.packs) {
      for (const m of p.members) {
        assert.ok(m.level >= Z.levels[0] && m.level <= Z.levels[1], `${seed}: level ${m.level}`);
        assert.ok(m.level >= prev, `${seed}: levels never drop along the road`);
        if (m.rank === 'rare') assert.ok(p.share >= Pk.eliteFrom, `${seed}: an elite at ${p.share}`);
        if (m.name) named++;
      }
      prev = Math.max(prev, ...p.members.map(m => m.level));
    }
    assert.equal(named, 1, `${seed}: one named elite`);
    assert.ok(F.packs.every(p => p.members.length >= 1));
    // the same safety rule as the cellars (spawns.js), for both arrivals; a new level-1 hero meets elites at most level 2
    const W = walkOf(F);
    for (const [k, a] of Object.entries(F.arrive)) {
      const at = { x: a.at[0], z: a.at[1] };
      const out = planSpawns(D, F.packs, { arrive: at, heroLevel: 1, firstZone: true, sees: (p, q) => W.sees(p, q) });
      for (const s of out) assert.ok(Math.hypot(s.member.at[0] - at.x, s.member.at[1] - at.z) >= D.world.spawnSafety.clearMetres, `${seed}: a ${s.member.monster} at the arrival`);
      for (const s of out) if (s.rank === 'champion') assert.ok(s.level <= 1 + D.world.spawnSafety.eliteOverHero);
      // (from the road's ends and the waystone most packs stand; climbing out of the barrow mid-road leaves out the ones in sight)
      assert.ok(out.length >= F.packs.reduce((n, p) => n + p.members.length, 0) * (k === 'town' ? 0.7 : k === 'waystone' ? 0.55 : 0.4), `${seed}: most of the packs stand (${k})`);
    }
    // every roster monster is a real Oathwild monster
    for (const p of F.packs) for (const m of p.members) assert.ok(J('../../oathwild/data/monsters.json').monsters[m.monster], m.monster);
  }
});

test('nothing a farm builds stands on the road or in the brook (round D3 first look: a hay store across the road)', () => {
  for (const [seed, F] of plans) {
    const solid = F.layout.boxes.filter(b => /^(house|haystore|fence|farmgate|haystack|cart|signpost|waystone)/.test(b.kind || ''));
    for (const b of solid) {
      for (let i = 1; i < F.road.pts.length; i++) {
        const [a, c] = [F.road.pts[i - 1], F.road.pts[i]], n = Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]));
        for (let k = 0; k <= n; k++) { const x = a[0] + (c[0] - a[0]) * k / n, z = a[1] + (c[1] - a[1]) * k / n; assert.ok(!inBox(b, x, z, 0.2), `${seed}: ${b.kind} at ${b.at} stands on the road at ${x.toFixed(1)},${z.toFixed(1)}`); }
      }
    }
  }
});

// ---------------------------------------------------------------- round D4: the barrow out in the fields, Rookwood past the fallen trees
const rook = new Map(SEEDS.map(s => [s, planFields(FIELDS, D, 'rookwood', s, STYLES)]));
test('the barrow: a mound off the road with its door toward the road, a ring of stones, reached from both ends; nothing grows on it', () => {
  for (const [seed, F] of plans) {
    const M = F.mound;
    assert.ok(M && F.groundAt(M.c[0], M.c[1]) > 2, `${seed}: a raised mound`);
    assert.ok(F.layout.boxes.some(b => b.kind === 'cellar-door' || /cellar/.test(b.kind || '')), `${seed}: its door`);
    assert.ok(Math.abs(F.roadZ(M.front[0]) - M.front[1]) < Math.abs(F.roadZ(M.c[0]) - M.c[1]), `${seed}: the door faces the road`);
    assert.ok(F.biome.rocks.filter(r => r.kind === 'standing_stone').length >= 5, `${seed}: standing stones`);
    for (const t of [...F.biome.trees, ...F.wood.trees]) assert.ok(Math.hypot(t.x - M.c[0], t.z - M.c[1]) > M.radius, `${seed}: a tree on the mound`);
    const W = walkOf(F), door = W.standAt(...F.arrive.barrow.at);
    assert.ok(Math.hypot(door.x - M.front[0], door.z - M.front[1]) < 1.5, `${seed}: the doorstep is open ground`);
    assert.ok(W.path(W.standAt(...F.arrive.town.at), door) && W.path(W.standAt(...F.arrive.east.at), door), `${seed}: the barrow is reached from both ends`);
  }
});
test('the fallen trees on the road east give way to a log pile once Rookwood is open (the barrow cleared)', () => {
  const shut = planFields(FIELDS, D, 'mill-fields', 7, STYLES), open = planFields(FIELDS, D, 'mill-fields', 7, STYLES, { open: { rookwood: true } });
  assert.ok(shut.layout.boxes.some(b => b.kind === 'fallen-trees') && !shut.layout.boxes.some(b => b.kind === 'log-pile'));
  assert.ok(!open.layout.boxes.some(b => b.kind === 'fallen-trees') && open.layout.boxes.some(b => b.kind === 'log-pile'));
  assert.equal(JSON.stringify(shut.packs), JSON.stringify(open.packs), 'the same packs either way');
  assert.equal(shut.ends.east.to, 'rookwood');
  assert.equal(zoneOf(D, 'rookwood').opens.cleared, 'mill-fields');
});
test('Rookwood: a wood (trees close to the path), no farms, a brook and bridge, its own light; walkable end to end, every pack reached', () => {
  for (const [seed, F] of rook) {
    assert.equal(F.farms.length, 0);
    assert.ok(F.biome.trees.length + F.wood.trees.length > 150, `${seed}: a wood (${F.biome.trees.length + F.wood.trees.length} trees)`);
    assert.ok(F.air?.fog && F.air.canopy, 'its own air');
    for (const t of [...F.biome.trees, ...F.wood.trees]) for (const d of F.drives) assert.ok(lineDist(d.pts, t.x, t.z) > d.width / 2, `${seed}: tree on the path`);
    const W = walkOf(F), from = W.standAt(...F.arrive.town.at);
    assert.ok(W.path(from, W.standAt(...F.ends.east.at)) && W.path(from, W.standAt(...F.arrive.waystone.at)), `${seed}: end to end, the waystone`);
    for (const p of F.packs) for (const m of p.members) assert.ok(W.path(from, W.standAt(m.at[0], m.at[1])), `${seed}: ${p.id} reached`);
  }
});
test('Rookwood packs: levels 3-5 rising, elites only late, one named; forest monsters only', () => {
  const Z = zoneOf(D, 'rookwood'), Pk = FIELDS.rookwood.packs, M = J('../../oathwild/data/monsters.json').monsters;
  assert.deepEqual(Z.levels, [3, 5]);
  for (const [seed, F] of rook) {
    let prev = 0, named = 0;
    for (const p of F.packs) {
      for (const m of p.members) {
        assert.ok(m.level >= 3 && m.level <= 5 && m.level >= prev, `${seed}: level ${m.level}`);
        if (m.rank === 'rare') assert.ok(p.share >= Pk.eliteFrom);
        if (m.name) named++;
        assert.ok(M[m.monster], m.monster);
      }
      prev = Math.max(prev, ...p.members.map(m => m.level));
    }
    assert.equal(named, 1, `${seed}: one named elite`);
  }
});
