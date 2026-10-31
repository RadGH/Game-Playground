// Turns js/world's built world into the town the sim reads (town-api.md). Takes the built object, imports nothing from
// js/world, so the sim stays free of it. M0's world has box shells named houses / flats / shops / civic / park; until M3
// plans real buildings, each is given a job from data/buildings.json `worldKinds`, in a fixed order, per town.

export function townFromWorld(world, kindsData) {
  const map = kindsData.worldKinds, nodes = world.roadGraph.nodes.map(n => ({ id: n.id, x: n.x, z: n.z, zone: n.town ?? 'country' }));
  const edges = world.roads.map(r => ({ id: r.id, a: r.from, b: r.to, speed: r.limit, points: r.pts.map(p => [p[0], p[1]]) }));
  const nearest = (x, z) => {
    let best = null, bestD = Infinity;
    for (const n of nodes) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bestD) { bestD = d; best = n; } }
    return best.id;
  };
  const counters = {};
  const nextKind = (town, shell) => {
    const list = map[shell], key = `${town}/${shell}`, i = counters[key] = (counters[key] ?? -1) + 1;
    return list[i % list.length];
  };
  const buildings = world.buildings.map(b => {
    const kind = nextKind(b.town, b.kind), [x, z] = b.door || [b.x, b.z];
    const row = { id: b.id, kind, node: nearest(x, z), x, z, zone: b.town };
    if (kind === 'apartment') row.units = Math.max(2, (b.floors || 2) * 2);
    return row;
  });
  // Parks have no building, but they are places: a walk in the park is the most visible thing anybody does.
  for (const block of world.blocks) {
    if (block.style !== 'park') continue;
    const [x, z] = block.loop[0];
    buildings.push({ id: block.id, kind: 'park', node: nearest(x, z), x, z, zone: block.town });
  }
  return { id: world.id, nodes, edges, buildings };
}
