// Every bridge can be walked across, both ways, along three lines over its width (owner report #131, 2026-11-25:
// "Can't walk past this bridge, invisible wall" — the deck had rounded caps past its ends, a metre below the road).
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootWorld } from '../../js/world/boot.js';
import { bootRules } from '../../js/rules/boot.js';
import { scatter } from '../../js/world/scatter.js';
import { createGround } from '../../js/game/ground.js';

test('every bridge: across and back, near each rail and in the middle, with nothing stopping you', async () => {
  const rules = await bootRules({ seed: 7 });
  const W = await bootWorld({ regions: rules.data.regions });
  const G = createGround(W.terrain, W.data.placements, scatter(W.terrain, W.data.placements), W.town);
  const stuck = [];
  for (const br of W.terrain.bridges.filter(b => b.kind === 'bridge')) {
    const [ax, az] = br.a, [bx, bz] = br.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux;
    for (const off of [-br.width / 2 + 1.2, 0, br.width / 2 - 1.2]) for (const dir of [1, -1]) {
      const s0 = dir > 0 ? -14 : L + 14, s1 = dir > 0 ? L + 14 : -14;
      let p = { x: ax + ux * s0 + nx * off, z: az + uz * s0 + nz * off };
      const tx = ax + ux * s1 + nx * off, tz = az + uz * s1 + nz * off;
      for (let i = 0; i < 400; i++) { const d = Math.hypot(tx - p.x, tz - p.z); if (d < 0.5) break; p = G.settle(p, { x: p.x + (tx - p.x) / d * 0.3, z: p.z + (tz - p.z) / d * 0.3 }); }
      if (Math.hypot(tx - p.x, tz - p.z) > 1) stuck.push(`${br.id} line ${off.toFixed(1)} ${dir > 0 ? 'a→b' : 'b→a'} stopped at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
    }
  }
  assert.deepEqual(stuck, []);
});
