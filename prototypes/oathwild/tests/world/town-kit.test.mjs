// Towns built from the House Kit (2026-11-29, owner: Larkford's landmarks → the kit's, a kit culture per town; #182 one-
// storey houses; #183 "remove the premade building … our procedural buildings will suffice"). Every hand-placed town
// building is a kit house: it stands where placements.json puts it, its colliders are the kit's own boxes (walk at every
// wall: you stop at the wall's face — not inside, not on an invisible wall in front of it), its door faces a street,
// and the townspeople who work there stand at it, outside its walls. Each town names a kit culture; Larkford's is the
// one that draws exactly what it drew before; neighbours never share one; about a third of houses are one storey.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { W } from './setup.mjs';
import { bootGraveyard } from '../../js/world/regions/graveyard.js';
import { createGround } from '../../js/game/ground.js';
import { toLocal } from '../../js/world/town.js';
import { houseBoxes } from '../../../../housekit/js/layout.js';
import { houseLook } from '../../../../housekit/js/describe.js';
import { sceneryWithEdits } from '../../js/world/edits.js';
import { scatter, keepOuts, TREE_SPECIES } from '../../js/world/scatter.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const KIT = J('../../../../housekit/data/styles.json');
const VALE = J('../../data/towns.json'), ASH = J('../../data/regions/ashfield-towns.json'), ARENA = J('../../data/arena/towns.json');
const A = await bootGraveyard({ names: null });
const worlds = [['vale', W, VALE], ['ashfield', A, ASH]];
const townsOf = t => Object.entries(t).filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object' && 'seed' in v);
const OLD_ART = new Set(['inn', 'smithy', 'watchtower', 'cottage-log', 'cottage-stone', 'cottage-thatch', 'lookout']);
const segD = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };
const roadGap = (T, x, z) => { let best = [Infinity, null]; for (const rd of T.roads) for (let q = 0; q < rd.pts.length - 1; q++) { const d = segD(x, z, rd.pts[q], rd.pts[q + 1]) - rd.width / 2; if (d < best[0]) best = [d, rd]; } return best; };

test('every town names a House Kit culture; neighbouring towns never share one; the towns of one map all differ', () => {
  for (const [, , towns] of [...worlds, ['arena', null, ARENA]]) for (const [id, t] of townsOf(towns)) assert.ok(KIT.cultures[t.culture], `${id}: culture ${t.culture} is not a kit culture`);
  for (const [name, w, towns] of worlds) {
    const list = townsOf(towns).filter(([id]) => w.terrain.places[id]);
    const seen = new Set(list.map(([, t]) => t.culture));
    assert.equal(seen.size, list.length, `${name}: two towns share a culture`);
    // neighbours: the towns along one road, nearest first — each differs from the next
    for (const [a, ta] of list) {
      const pa = w.terrain.places[a].at;
      const [b, tb] = list.filter(([x]) => x !== a).sort(([x], [y]) => Math.hypot(...w.terrain.places[x].at.map((v, i) => v - pa[i])) - Math.hypot(...w.terrain.places[y].at.map((v, i) => v - pa[i])))[0] || [];
      if (b) assert.notEqual(ta.culture, tb.culture, `${a} and its neighbour ${b} share ${ta.culture}`);
    }
  }
  // every planned house carries its town's culture (the kit colours and decorates it)
  for (const h of W.town.houses) if (h.town) assert.equal(h.culture, VALE[h.town].culture, h.id);
});

test("Larkford's culture draws exactly the look it had before towns took cultures", () => {
  const cul = KIT.cultures[VALE.larkford.culture];
  for (const k of ['roofs', 'plasters', 'shutters', 'deco']) assert.ok(!cul[k], `vale-town must not recolour or redecorate (${k})`);
  const lark = W.town.houses.filter(h => h.town === 'larkford');
  for (const h of lark) {
    const { culture, ...plain } = h;
    const a = houseLook(h, KIT), b = houseLook(plain, KIT);
    assert.deepEqual({ ...a, culture: null }, { ...b, culture: null }, `${h.id} looks different with its culture`);
    void culture;
  }
  // the styles and fences it rolls are the ones Larkford always had (timber 4 : stone 2 : plaster 3; wood, hedge, stone)
  assert.deepEqual(Object.entries(cul.styles), [['timber', 4], ['stone', 2], ['plaster', 3]]);
  assert.deepEqual(Object.entries(cul.fences), [['wood', 4], ['hedge', 3], ['stone', 2]]);
  // and the other towns really look different: another culture recolours / redecorates or picks other styles
  for (const [id, t] of townsOf(VALE)) if (id !== 'larkford') {
    const c = KIT.cultures[t.culture];
    assert.ok(c.roofs || c.plasters || c.shutters || c.deco || JSON.stringify(c.styles) !== JSON.stringify(cul.styles), `${id} looks like Larkford`);
  }
});

test('about a third of the houses are one storey (#182): cottages, workshops and long houses, in every town', () => {
  const plan = W.town.houses.filter(h => h.town && !h.landmark);
  const types = new Set();
  for (const [id] of townsOf(VALE)) {
    const hs = plan.filter(h => h.town === id);
    const one = hs.filter(h => h.storeys === 1);
    for (const h of one) if (h.type) types.add(h.type);
    // at least a fifth everywhere; in Larkford (the one big town, mostly tall terraces) about a third
    if (hs.length >= 10) assert.ok(one.length / hs.length >= 0.2, `${id}: ${one.length} of ${hs.length} one storey`);
    if (id === 'larkford') assert.ok(one.length / hs.length >= 0.2 && one.length / hs.length <= 0.45, `larkford: ${one.length} of ${hs.length} one storey`);
    for (const h of hs.filter(h => h.type)) {
      assert.equal(h.storeys, 1, `${h.id}: a ${h.type} is one storey`);
      assert.ok(!h.jetty, `${h.id}: a one-storey house has no jetty`);
      const bay = KIT.types[h.type].openFront || 0;
      assert.ok(h.door.cell >= bay, `${h.id}: the door is not in the open bay`);
    }
  }
  for (const h of W.town.houses) if (h.landmark && h.type) types.add(h.type);    // (Thornwatch Lodge is a long house)
  assert.deepEqual([...types].sort(), ['cottage', 'longhouse', 'workshop']);
  // every one-storey house has a one-storey design (none is a two-storey house cut short)
  for (const h of plan) if (h.storeys === 1) assert.ok(h.type, `${h.id}: one storey without a one-storey type`);
});

for (const [name, w] of worlds) {
  const P = w.data.placements, T = w.terrain, plan = w.town;
  const kitB = (P.buildings || []).filter(b => b.kit);

  test(`${name}: every town building is a House Kit building at its spot and turn — no premade building models left`, () => {
    for (const b of P.buildings || []) {
      const inTown = Object.keys(w.data.towns || {}).some(t => T.places[t] && Math.hypot(b.at[0] - T.places[t].at[0], b.at[1] - T.places[t].at[1]) < (w.data.towns[t].radius || 40) + 20);
      if (inTown) assert.ok(b.kit && !b.art, `${b.id} is still a premade model (${b.art})`);
      if (b.kit) assert.ok(!b.art || !OLD_ART.has(b.art), `${b.id} names old art`);
    }
    for (const b of kitB) {
      const h = plan.houses.find(x => x.id === b.id);
      assert.ok(h, `${b.id} is in the town plan`);
      assert.ok(Math.hypot(h.at[0] - b.at[0], h.at[1] - b.at[1]) < 0.01 && Math.abs(h.facing - b.facing) < 0.01, `${b.id} stands where it is placed`);
      if (b.kit.kind) assert.ok(KIT.landmarks[b.kit.kind] && h.kind === b.kit.kind, `${b.id}: landmark ${b.kit.kind}`);
      if (b.kit.type) assert.ok(KIT.types[b.kit.type] && h.type === b.kit.type, `${b.id}: type ${b.kit.type}`);
      assert.deepEqual(b.size, [h.w, h.d], `${b.id}: placements size = the kit's footprint`);
    }
  });

  test(`${name}: kit buildings are solid exactly where their walls are drawn — walk at every wall and you stop at its face`, () => {
    const G = createGround(T, P, null, plan);
    for (const b of kitB) {
      const h = plan.houses.find(x => x.id === b.id);
      const mine = plan.boxes.filter(x => x.house === h.id);
      assert.deepEqual(mine.map(x => [x.x, x.z, x.hw, x.hd, x.facing]), houseBoxes(h, KIT).map(k => [k.at[0], k.at[1], k.w / 2, k.d / 2, k.yaw]), `${b.id}: the colliders are the kit's own boxes`);
      const c = Math.cos(h.facing), s = Math.sin(h.facing), W_ = (lx, lz) => [h.at[0] + lx * c + lz * s, h.at[1] - lx * s + lz * c];
      // four sides, three lines each: start 4 m out, walk straight at the wall
      for (const [nx, nz, half, along] of [[0, -1, h.d / 2, h.w / 2], [0, 1, h.d / 2, h.w / 2], [-1, 0, h.w / 2, h.d / 2], [1, 0, h.w / 2, h.d / 2]]) for (const t of [-0.6, 0, 0.6]) {
        const ox = nx ? nx * (half + 4) : t * along, oz = nz ? nz * (half + 4) : t * along;
        const [sx, sz] = W_(ox, oz), [ex, ez] = W_(nx ? 0 : ox, nz ? 0 : oz);
        if (!T.walkable(sx, sz) || T.waterAt(sx, sz)?.depth > 0) continue;
        let p = { x: sx, z: sz }, from = { ...p };
        for (let i = 0; i < 30; i++) { from = p; p = G.settle(p, { x: p.x + (ex - sx) / 20, z: p.z + (ez - sz) / 20 }); if (Math.hypot(p.x - from.x, p.z - from.z) < 1e-4) break; }
        const [lx, lz] = toLocal({ x: h.at[0], z: h.at[1], facing: h.facing }, p.x, p.z);
        // (+ outside, − inside) the nearest of the house's boxes (a mill's wheel and race stand out past its side wall)
        const out = Math.min(...mine.map(k => { const [kx, kz] = toLocal(k, p.x, p.z); return Math.max(Math.abs(kx) - k.hw, Math.abs(kz) - k.hd); }));
        // blocked by something else on the way (a fence, a prop, a tree, a ledge)? only the house itself is judged
        const walked = Math.hypot(p.x - sx, p.z - sz);
        if (walked < 4 - 1.2) continue;
        assert.ok(out > 0.1, `${b.id}: walked through the ${nz < 0 ? 'front' : nz > 0 ? 'back' : 'side'} wall (${out.toFixed(2)} m)`);
        const facing = nx ? Math.abs(lz) < h.d / 2 - 0.2 : Math.abs(lx) < h.w / 2 - 0.2;   // still square in front of that wall (not slid off round a corner)
        if (facing) assert.ok(out < 0.9, `${b.id}: stopped ${out.toFixed(2)} m short of the ${nz < 0 ? 'front' : nz > 0 ? 'back' : 'side'} wall — an invisible wall`);
      }
    }
  });

  test(`${name}: kit building doors face a street, and nothing stands in a doorway`, () => {
    for (const b of kitB) {
      const h = plan.houses.find(x => x.id === b.id);
      const [dx, dz] = h.door.at, [gap, rd] = roadGap(T, dx, dz);
      // the front (local -z) looks toward the nearest street, or onto the town's middle (a camp's open ground)
      const front = [-Math.sin(h.facing), -Math.cos(h.facing)];
      let best = Infinity, bx = 0, bz = 0;
      for (let q = 0; q < rd.pts.length - 1; q++) for (let k = 0; k <= 8; k++) { const a = rd.pts[q], c = rd.pts[q + 1], x = a.x + (c.x - a.x) * k / 8, z = a.z + (c.z - a.z) * k / 8, d = Math.hypot(x - dx, z - dz); if (d < best) { best = d; bx = x; bz = z; } }
      const toRoad = Math.hypot(bx - h.at[0], bz - h.at[1]) || 1, dotRoad = ((bx - h.at[0]) * front[0] + (bz - h.at[1]) * front[1]) / toRoad;
      const mid = h.town ? T.places[h.town].at : null, toMid = mid ? Math.hypot(mid[0] - h.at[0], mid[1] - h.at[1]) || 1 : 1;
      const dotMid = mid ? ((mid[0] - h.at[0]) * front[0] + (mid[1] - h.at[1]) * front[1]) / toMid : -1;
      assert.ok(dotRoad > 0.5 || dotMid > 0.7, `${b.id}: the door looks away from ${rd.id} (${dotRoad.toFixed(2)})`);
      assert.ok(gap < 15, `${b.id}: its door is ${gap.toFixed(1)} m from any street`);
      for (const p of P.props || []) assert.ok(Math.hypot(p.at[0] - dx, p.at[1] - dz) > 0.6 + (p.r || 0.5), `${b.id}: ${p.art} stands in the doorway`);
    }
  });
}

test('the townspeople who work at a kit building stand at it — outside its walls, not in its doorway', () => {
  const WORK = { innkeeper_josse: 'fiddlers_rest', lark_minstrel: 'fiddlers_rest', smith_ulla: 'larkford_smithy', stable_corwin: 'larkford_stable', magister_oriel: 'lark_tower', elder_maren: 'maren_house', ash_innkeeper: 'ash_inn', ash_priest: 'ash_chapel', ash_gravedigger: 'ash_gravedigger_hut', ash_vendor: 'ash_shop' };
  for (const [w, towns] of [[W, VALE], [A, ASH]]) {
    const spots = Object.fromEntries(townsOf(towns).flatMap(([, t]) => (t.spots || []).map(s => [s.npc, s])));
    for (const [npc, bid] of Object.entries(WORK)) {
      const s = spots[npc], h = w.town.houses.find(x => x.id === bid);
      if (!s || !h) continue;
      const [lx, lz] = toLocal({ x: h.at[0], z: h.at[1], facing: h.facing }, ...s.at);
      const out = Math.max(Math.abs(lx) - h.w / 2, Math.abs(lz) - h.d / 2);
      assert.ok(out > 0.3, `${npc} stands inside ${bid}`);
      assert.ok(out < 6, `${npc} is ${out.toFixed(1)} m from ${bid}`);
      assert.ok(Math.hypot(s.at[0] - h.door.at[0], s.at[1] - h.door.at[1]) > 0.9, `${npc} blocks the door of ${bid}`);
      for (const b of w.town.boxes) { const [bx, bz] = toLocal(b, ...s.at); assert.ok(!(Math.abs(bx) < b.hw + 0.2 && Math.abs(bz) < b.hd + 0.2), `${npc} is inside a collider of ${b.house || 'something'}`); }
    }
  }
});

test('no tree crown through a kit building out in the country (a farm\'s hay store, Watch Knoll tower), no lamp in a doorway', () => {
  const sc = sceneryWithEdits(W, { scatter, keepOuts, species: TREE_SPECIES });
  for (const h of W.town.houses.filter(x => !x.town)) for (const t of sc.trees) {
    const [lx, lz] = toLocal({ x: h.at[0], z: h.at[1], facing: h.facing }, t.x, t.z);
    assert.ok(Math.max(Math.abs(lx) - h.w / 2, Math.abs(lz) - h.d / 2) > t.crown * 0.75, `${t.art} at ${t.x},${t.z}: its crown is over ${h.id}`);
  }
  for (const h of W.town.houses.filter(x => x.landmark)) for (const p of W.town.props.filter(q => q.lamp)) assert.ok(Math.hypot(p.at[0] - h.door.at[0], p.at[1] - h.door.at[1]) > 1.5, `a lamp in the doorway of ${h.id}`);
});

