// Larkfield — a small stand-in valley corner (Lead, L1–L3) for looking at the renderer before helper A's baked world
// (data/world/**) lands. It has the same shape the renderer reads from the real world (world-source.js): heights,
// surfaces, the farm's tile grid + a patch, a pond, House Kit buildings (a farmhouse and a short shop street with
// lamps), trees and a spawn point. Nothing here is game data; when A3 lands the renderer reads the bake instead.
//
//   const src = testArea({ seed })   → { bounds, heightAt, surfaceAt, farm, patch, water, town, trees, lamps, spawn }

const POND = { x: 20, z: -27, r: 8 };

function heightAt(x, z) {
  const d = Math.hypot(x - POND.x, z - POND.z);
  const bowl = d < POND.r + 3 ? -1.4 * (1 - Math.min(1, Math.max(0, (d - POND.r + 2.5) / 5.5))) : 0;
  const far = Math.max(0, Math.hypot(x, z) - 45) / 30;           // gentle hills beyond the yard
  return bowl + far * (0.9 * Math.sin(x * 0.07 + 1.1) * Math.cos(z * 0.06) + 0.5);
}

function surfaceAt(x, z) {
  // the lane: from the farm gate south, then east to the shop street
  const lane = (Math.abs(x + 2) < 2.2 && z > 18 && z < 32) || (Math.abs(z - 30) < 2.2 && x > -2 && x < 40);
  const yard = x > -26 && x < -2 && z > -34 && z < -18;          // the farmhouse yard (gravel)
  const shore = Math.abs(Math.hypot(x - POND.x, z - POND.z) - POND.r) < 1.6;
  return [lane ? 1 : 0, yard ? 0.9 : 0, 0, shore ? 0.8 : 0];
}

/** The farm's first field: 9 tilled tiles (3 watered, radishes at three stages, one ripe), a stone and a weed. */
function firstPatch() {
  const runs = [];
  const row = (j, g, w, c, s, r, d) => runs.push({ i: 6, j, n: g.length, g, w, c, s, r, d, p: g.map(() => 'good') });
  row(4, [1, 1, 1, 0, 0, 5], [1, 1, 0, 0, 0, 0], ['radish', 'radish', null, null, null, null], [1, 2, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [null, null, null, null, null, 'stone']);
  row(5, [1, 1, 1, 0, 0, 0], [1, 0, 0, 0, 0, 0], ['radish', 'radish', 'radish', null, null, null], [3, 4, 4, 0, 0, 0], [0, 1, 1, 0, 0, 0], [null, null, null, null, null, null]);
  row(6, [1, 1, 1, 0, 5, 0], [0, 0, 0, 0, 0, 0], [null, null, null, null, null, null], [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [null, null, null, null, 'weed', null]);
  row(8, [2, 2, 2, 2, 2, 2], [0, 0, 0, 0, 0, 0], [null, null, null, null, null, null], [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [null, null, null, null, null, null]);
  return runs;
}

export function testArea() {
  const farm = { x0: -20, z0: -12, w: 40, h: 30 };
  const lampAt = [[6, 27], [20, 27], [34, 27], [-5, 21], [-14, -19]];
  return {
    id: 'test-area',
    bounds: [-64, -64, 64, 64],
    heightAt, surfaceAt, farm, patch: firstPatch(),
    water: [{ kind: 'pond', x: POND.x, z: POND.z, r: POND.r, level: -0.18, depthAt: (x, z) => -0.18 - heightAt(x, z) }],
    town: {
      seed: 11, culture: 'timber-village',
      houses: [
        { id: 'farmhouse', at: [-14, -27], facing: Math.PI, cells: [3, 2], storeys: 2, style: 'stonetimber', chimney: true },
        { id: 'general_store', at: [8, 38], facing: 0, cells: [3, 2], storeys: 2, shop: true, trade: 'baker' },
        { id: 'feed_seed', at: [22, 38], facing: 0, cells: [3, 2], storeys: 1, shop: true, trade: 'grocer' },
      ],
      props: [...lampAt.map(([x, z]) => ({ kind: 'lantern', at: [x, z], facing: 0 })), { kind: 'barrel', at: [-6, -21] }, { kind: 'crate', at: [-7, -20] }, { kind: 'bench', at: [15, 33], facing: 0 }],
      fences: [{ a: [-21, -13], b: [21, -13], kind: 'wood' }, { a: [-21, -13], b: [-21, 19], kind: 'wood' }, { a: [21, -13], b: [21, 19], kind: 'wood' }],
    },
    lamps: lampAt.map(([x, z]) => ({ x, y: heightAt(x, z) + 2.6, z })),
    trees: [
      { id: 'oak', x: -32, z: -30, h: 13 }, { id: 'oak', x: 34, z: -6, h: 12 }, { id: 'willow', x: 31, z: -36, h: 11 },
      { id: 'birch', x: 2, z: -40, h: 12 }, { id: 'beech', x: -40, z: 8, h: 14 }, { id: 'apple', x: -28, z: -4, h: 7 },
      { id: 'pine', x: 44, z: 18, h: 17 }, { id: 'shrub', x: -4, z: -15, h: 1.8 }, { id: 'berry_bush', x: 6, z: -14, h: 1.3 },
    ],
    spawn: [-11, -4],
  };
}
