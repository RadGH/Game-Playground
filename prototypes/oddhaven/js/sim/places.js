// Buildings as data. A town lists buildings; a kind (data/buildings.json) says what slots each has. A PLACE is one
// thing a person can be at: a house, a shop, or one flat of an apartment block, so "apartments absorb households"
// costs nothing. The static part is rebuilt from the town and never saved; who is in which slot is state (s.slots).

export function buildPlaces(town, kinds, roads) {
  const places = [], byBuilding = new Map(), byTag = new Map();
  const add = (b, unit, kind) => {
    const p = {
      id: places.length, building: b.id, unit, kind: b.kind, role: kind.role, x: b.x, z: b.z, node: b.node, zone: b.zone ?? 0,
      caps: kind.slots || {}, hours: kind.hours || null, rent: kind.rent || 0, jobs: kind.jobs || null, name: b.name || null, tags: kind.tags || [],
    };
    places.push(p);
    if (!byBuilding.has(b.id)) byBuilding.set(b.id, []);
    byBuilding.get(b.id).push(p.id);
    for (const tag of kind.tags || []) { if (!byTag.has(tag)) byTag.set(tag, []); byTag.get(tag).push(p); }
  };
  for (const b of town.buildings) {
    const kind = kinds[b.kind];
    if (!kind) throw new Error(`town: building ${b.id} has kind "${b.kind}", which data/buildings.json does not list`);
    if (!roads.nodeIndex.has(b.node)) throw new Error(`town: building ${b.id} stands on node ${b.node}, which does not exist`);
    const units = b.units ?? kind.unitsDefault ?? 1;
    for (let u = 0; u < units; u++) add(b, kind.unitsDefault ? u : null, kind);
  }
  // Every place must be reachable from the first; a town with an island in it would strand whoever lives there.
  const first = places[0]?.node;
  for (const p of places) {
    if (roads.distance(first, p.node) === Infinity) throw new Error(`town: ${p.building} cannot be reached by road`);
  }
  return { places, byBuilding, byTag };
}

/** Is this place open at minute `m`? Places with no hours are always open. */
export function isOpen(place, m) {
  if (!place.hours) return true;
  const [a, b] = place.hours, from = a * 60, to = b * 60;
  return from <= to ? (m >= from && m < to) : (m >= from || m < to);
}

export const slotUsers = (c, placeId, slot) => (c.s.slots[placeId][slot] ||= []);
export const slotFree = (c, place, slot) => {
  const used = c.s.slots[place.id][slot];
  return (used ? used.length : 0) < (place.caps[slot] ?? 0);
};
