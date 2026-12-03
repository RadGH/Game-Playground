// The farm dressing blocks walking exactly where it is drawn (lessons rule 22): js/world/dressing.js's boxes are the
// House Kit's own describeLayout boxes for the same fences and props, every tree and bush has a trunk, and the sim's
// walk stops at a fence and a tree but goes through the field gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dressingColliders, FENCE_W, PROP_BOX } from '../../js/world/dressing.js';
import { describeLayout } from '../../../../housekit/js/layout.js';
import { createGround } from '../../js/sim/ground.js';
import { loadData } from '../sim/helpers.mjs';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const D = J('../../data/farm-dressing.json'), map = J('../../data/world/map.json'), S = J('../../../../housekit/data/styles.json');

test('fence and prop boxes are the House Kit\'s own (describeLayout), moved by the farm origin', () => {
  for (const [k, w] of Object.entries(FENCE_W)) assert.equal(S.fences[k]?.w ?? 0.2, w, `fence ${k}`);
  for (const [k, c] of Object.entries(PROP_BOX)) assert.deepEqual(S.colliders[k].slice(0, 2), c, `prop ${k}`);
  const L = describeLayout({ fences: D.fences, props: D.props.map(([kind, at, facing = 0]) => ({ kind, at, facing })) }, S, { groundAt: () => 0 });
  const o = map.farm.origin, kit = L.boxes.map(b => ({ kind: b.kind, at: [b.at[0] + o[0], b.at[1] + o[1]], w: b.w, d: b.d, yaw: b.yaw }));
  const mine = dressingColliders(D, map).boxes;
  assert.equal(mine.length, kit.length, `${mine.length} boxes vs the kit's ${kit.length}`);
  for (const b of kit) assert.ok(mine.some(m => m.kind === b.kind && Math.abs(m.at[0] - b.at[0]) < 0.01 && Math.abs(m.at[1] - b.at[1]) < 0.01 && Math.abs(m.w - b.w) < 0.01 && Math.abs(m.d - b.d) < 0.01 && Math.abs(m.yaw - b.yaw) < 0.01), `kit box ${JSON.stringify(b)}`);
  assert.equal(dressingColliders(D, map).circles.length, D.trees.length);
});

test('the sim walks into a fence, a tree and the haycart, and through the field gate', () => {
  const data = loadData(), G = createGround({ world: data.world });
  const o = map.farm.origin, at = p => [o[0] + p[0], o[1] + p[1]];
  const walkFrom = (from, mx, mz, s = 6) => { let p = [from[0], 0, from[1]]; for (let k = 0; k < s * 20; k++) p = G.step(p, mx, mz, 4, 0.05).pos; return p; };
  // the home field's north fence (z = 24 local) between x -31 and -12: walking south from 3 m above it stops at it
  const f = walkFrom(at([-20, 21]), 0, 1); assert.ok(f[2] < o[1] + 24 - 0.3 && f[2] > o[1] + 22, `fence stops: z ${f[2].toFixed(2)}`);
  // the gap at x -12..-8 lets him in
  const g = walkFrom(at([-10, 21]), 0, 1); assert.ok(g[2] > o[1] + 27, `gate lets through: z ${g[2].toFixed(2)}`);
  // a big oak (-19, 1)
  const t = walkFrom(at([-19, -4]), 0, 1, 3); assert.ok(t[2] < o[1] + 1 - 0.6, `tree stops: z ${t[2].toFixed(2)}`);
  // the haycart (-28, 14)
  assert.equal(G.fits(...at([-28, 14])), false, 'the haycart is solid');
  // clutter (the crate by the barn) is walk-through, like the House Kit says
  assert.equal(G.fits(...at([19.4, -17.4])), true, 'a crate is walk-through');
});

test('the woodpile stands in the open: no dressing tree\'s crown over the stack by the chopping block (round-1 note)', () => {
  const P = J('../../data/world/places.json'), TK = J('../../../../treekit/data/species.json'), sp = TK.species || TK;
  const cb = P.farmhouse.spots.chopping_block.at, pile = [cb[0] - 0.1, cb[2] - 3.4], o = map.farm.origin;   // app.js setPlaces
  for (const t of D.trees) {
    const s = sp[t.id]; if (!s?.crown?.radius || !t.h) continue;
    const crown = s.crown.radius * t.h / s.size.height, d = Math.hypot(o[0] + t.at[0] - pile[0], o[1] + t.at[1] - pile[1]);
    assert.ok(d > crown + 1.5, `${t.id} at ${t.at}: crown ${crown.toFixed(1)} m reaches the woodpile ${d.toFixed(1)} m away`);
  }
});

test('the build plots stay bare: no dressing tree, prop, plant or fence on a coop / barn / silo / stable plot, and the sim layout carries them', () => {
  const B = J('../../data/world/brief.json').places.lark_hollow, P = B.farm.plots;
  const inn = (p, r, g = 1) => p[0] > r[0] - g && p[0] < r[2] + g && p[1] > r[1] - g && p[1] < r[3] + g;
  for (const [k, r] of Object.entries(P)) {
    for (const t of D.trees) assert.ok(!inn(t.at, r), `${t.id} on the ${k} plot`);
    for (const p of D.props) assert.ok(!inn(p[1], r), `${p[0]} on the ${k} plot`);
    for (const p of D.plants) assert.ok(!inn(p.at, r, (p.r || 0) + 0.5), `${p.kind} on the ${k} plot`);
    for (const f of D.fences) assert.ok(!inn(f.a, r, 0) && !inn(f.b, r, 0), `a fence on the ${k} plot`);
    // the same plot in the sim's 1 m tiles (layout.plots: [i, j, w, h], tile = local + [130, 110])
    assert.deepEqual(B.layout.plots[k], [r[0] + 130, r[1] + 110, r[2] - r[0], r[3] - r[1]], k);
  }
});
