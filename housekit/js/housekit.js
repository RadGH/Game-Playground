// House Kit — the public entry point for any game. One call loads the kit (styles, the painted atlas, the Kenney wall
// pieces); build() turns a plain JSON description (a village street, a few houses, props, fences, bridges + a seed)
// into a three.js group, its collision boxes and its numbers. Same description + seed = the same place, every time.
//
//   import { createHouseKit } from '<path>/housekit/js/housekit.js';
//   const hk = await createHouseKit({ quality: 'medium' });            // 'low' (phones: half the decorations, 1024 atlas) | 'medium' | 'high'
//   const town = hk.build({ seed: 7, culture: 'fishing-hamlet', streets: [{ from: [-30, 0], to: [30, 0] }] }, { groundAt });
//   scene.add(town.group);      town.boxes → colliders      town.stats → { houses, parts, triangles, drawCalls }
//
// The pure half (no three.js — for a server, a test or a bot) is js/layout.js describeLayout(): the same houses, parts
// and boxes. README "Use it in another game" has the full list of fields.
import * as THREE from 'three';
import { loadHouseKit } from './build.js';
import { describeLayout } from './layout.js';
import { propKinds } from './describe.js';
import { describeArena } from './arena.js';

export { describeArena } from './arena.js';

export { describeLayout } from './layout.js';

/**
 * @param {object} opts  quality ('low' | 'medium' | 'high'), styles / atlas (your own copies of data/*.json, optional)
 * @returns {Promise<HouseKit>}
 */
export async function createHouseKit({ quality = 'medium', styles = null, atlas = null } = {}) {
  const kit = await loadHouseKit({ quality, styles, atlas });
  const S = kit.S;

  /**
   * Build a description. opts: groundAt(x, z) → height (default flat 0), chunk = metres per mesh (0 = one mesh; a big
   * town in 48 m chunks lets the camera skip what it cannot see), shadows (default true).
   */
  function build(desc = {}, { groundAt = null, chunk = 0, shadows = true } = {}) {
    const L = describeLayout(desc, S, { groundAt, quality: desc.quality || quality });
    const group = new THREE.Group(); group.name = 'housekit';
    const sinks = new Map();
    const sinkAt = (x, z) => {
      const k = chunk > 0 ? `${Math.floor(x / chunk)},${Math.floor(z / chunk)}` : 'all';
      if (!sinks.has(k)) sinks.set(k, kit.sink());
      return sinks.get(k);
    };
    let parts = 0;
    for (const h of L.houses) {
      kit.addParts(sinkAt(h.house.at[0], h.house.at[1]), h.parts, { at: h.house.at, facing: h.house.facing, y0: h.house.floorY });
      parts += h.parts.length;
    }
    for (const p of L.world) { kit.addParts(sinkAt(p.p?.[0] ?? 0, p.p?.[2] ?? 0), [p]); parts++; }
    let triangles = 0;
    for (const [k, sink] of sinks) {
      if (!sink.n) continue;
      const mesh = new THREE.Mesh(sink.geometry(), kit.material);
      mesh.name = 'housekit ' + k; mesh.castShadow = mesh.receiveShadow = shadows;
      group.add(mesh); triangles += sink.n;
    }
    const smoke = L.houses.flatMap(h => h.smoke);
    return {
      group, boxes: L.boxes, bridges: L.bridges, smoke,
      houses: L.houses.map(h => ({ id: h.house.id, at: h.house.at, facing: h.house.facing, cells: h.house.cells, storeys: h.house.storeys, style: h.look.style, roof: h.look.roof, door: h.house.door.at, shop: h.look.trade })),
      stats: { houses: L.houses.length, parts, triangles, drawCalls: group.children.length, boxes: L.boxes.length },
      dispose() { for (const m of group.children) m.geometry.dispose(); group.clear(); },
    };
  }

  return {
    kit, styles: S, material: kit.material, quality,
    build,
    /** one house: { at, facing, cells, storeys, style, culture, seed, … } (see layout.js houseRecord) */
    house: (spec, opts) => build({ houses: [spec] }, opts),
    /** one street: { from, to, width, sides, culture, seed, yards, props, lamps } */
    street: (spec, opts) => build({ seed: spec.seed, culture: spec.culture, streets: [spec] }, opts),
    /** one bridge: { a, b, y, kind: 'wood' | 'stone', width, arch, base, spans, rails } */
    bridge: (spec, opts) => build({ bridges: [spec] }, opts),
    /** a round fighting arena (js/arena.js, data/arena.json): { at, facing, y, radius, height } → { group, boxes, gate, radius, stats } */
    arena(spec = {}, { shadows = true } = {}) {
      const A = describeArena(spec);
      const sink = kit.sink();
      kit.addParts(sink, A.parts, A.frame);
      const mesh = new THREE.Mesh(sink.geometry(), kit.material);
      mesh.name = 'housekit arena'; mesh.castShadow = mesh.receiveShadow = shadows;
      const group = new THREE.Group(); group.name = 'housekit arena'; group.add(mesh);
      return { group, boxes: A.boxes, gate: A.gate, radius: A.radius, stats: { parts: A.parts.length, triangles: sink.n, drawCalls: 1, boxes: A.boxes.length }, dispose() { mesh.geometry.dispose(); group.clear(); } };
    },
    /** the names a description may use */
    names: () => ({
      cultures: Object.keys(S.cultures).filter(k => !k.startsWith('_')),
      styles: Object.keys(S.styles),
      roofs: Object.keys(S.roofs).filter(k => !k.startsWith('_')),
      landmarks: Object.keys(S.landmarks).filter(k => !k.startsWith('_')),
      props: propKinds(S),
      trades: Object.keys(S.trades).filter(k => !k.startsWith('_')),
    }),
  };
}
