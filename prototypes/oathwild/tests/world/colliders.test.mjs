// Solid town pieces (owner #254, 2026-12-03: "fences and lamp posts have no collision"). Every fence — a yard's, a front
// yard's, a farm field's — is a House Kit fence box (housekit/js/layout.js fenceBox) in the town plan; every street lamp
// is solid by the kit's collider table; the hand-placed fence bays and lamp posts are solid too (js/game/ground.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { W } from './setup.mjs';
import { createGround } from '../../js/game/ground.js';
import { worldScene } from '../../js/world/live.js';

const P = W.town, T = W.terrain;
const G = createGround(T, W.data.placements, worldScene(W), P);

test('every town and farm fence has a collision box along it; a walker cannot cross one', () => {
  assert.ok(P.fences.length > 50, `${P.fences.length} fences`);
  let tried = 0;
  for (const fe of P.fences) {
    const mx = (fe.a[0] + fe.b[0]) / 2, mz = (fe.a[1] + fe.b[1]) / 2, L = Math.hypot(fe.b[0] - fe.a[0], fe.b[1] - fe.a[1]);
    assert.ok(G.inBox(mx, mz), `fence ${fe.kind} at ${mx.toFixed(1)},${mz.toFixed(1)} has no box`);
    if (L < 1.5 || tried > 40) continue;
    // walk straight across its middle: the walk stops on the near side
    const nx = -(fe.b[1] - fe.a[1]) / L, nz = (fe.b[0] - fe.a[0]) / L;
    const from = { x: mx + nx * 0.9, z: mz + nz * 0.9 };
    if (G.inBox(from.x, from.z, 0.4)) continue;      // (a corner: another fence or a house right there)
    tried++;
    // (as a hero walks: each server step 0.2 m on from where the last one ended)
    let s = from;
    for (let i = 0; i < 12; i++) s = G.settle(s, { x: s.x - nx * 0.2, z: s.z - nz * 0.2 });
    const side = (s.x - mx) * nx + (s.z - mz) * nz;
    assert.ok(side > 0, `walked through the ${fe.kind} fence at ${mx.toFixed(1)},${mz.toFixed(1)} (ended ${side.toFixed(2)} m past it)`);
  }
  assert.ok(tried > 20, `${tried} fences walked at`);
});

test('every street lamp is solid (House Kit collider); hand-placed fence bays and lamp posts too', () => {
  const lamps = P.props.filter(p => p.kind === 'lantern');
  assert.ok(lamps.length > 10, `${lamps.length} lamps`);
  for (const l of lamps) assert.ok(G.inBox(l.at[0], l.at[1]), `the lamp at ${l.at} is not solid`);
  // the Vale's lone hand-placed rails are gone (#266: fences are House Kit runs; tests/world/fences.test.mjs); any hand-
  // placed bay (Ashfield's paddock run) is a box solid end to end — checked here on a ground built from the same data
  const ash = JSON.parse(readFileSync(new URL('../../data/regions/ashfield-placements.json', import.meta.url), 'utf8'));
  const bays = [...W.data.placements.props, ...ash.props].filter(p => p.art === 'fence-rail');
  assert.ok(bays.length >= 3);
  const G2 = createGround(T, { ...W.data.placements, props: [...W.data.placements.props, ...ash.props.filter(p => p.art === 'fence-rail')] }, worldScene(W), P);
  for (const b of bays) {
    assert.ok(Array.isArray(b.box), `fence bay at ${b.at} has a box`);
    // both ends of the bay are solid, not only its middle (a round collider used to cover the middle metre)
    for (const k of [-1, 1]) { const x = b.at[0] + Math.cos(b.facing) * 1.3 * k, z = b.at[1] - Math.sin(b.facing) * 1.3 * k; assert.ok(G2.inBox(x, z), `fence bay end at ${x.toFixed(1)},${z.toFixed(1)}`); }
  }
});

test('#256 every farm gate is met by its fence: a bay ends at each gate post', () => {
  for (const g of P.props.filter(p => p.kind === 'farmgate')) {
    // the posts stand 1.6 m either side of the gate's middle along its local x (housekit describe.js farmgate)
    const c = Math.cos(g.facing), s = Math.sin(g.facing);
    for (const k of [-1, 1]) {
      const px = g.at[0] + c * 1.6 * k, pz = g.at[1] - s * 1.6 * k;
      const near = Math.min(...P.fences.filter(f => f.farm === g.farm).flatMap(f => [f.a, f.b]).map(([x, z]) => Math.hypot(x - px, z - pz)));
      assert.ok(near < 0.25, `${g.farm}: the fence stops ${near.toFixed(2)} m short of the gate post at ${px.toFixed(1)},${pz.toFixed(1)}`);
    }
  }
});
