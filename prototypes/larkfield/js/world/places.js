// Larkfield — where people go (PLAN §2.18). PURE. Turns a schedule's "place:spot" into a point in the world.
//
//   const P = createPlaces({ places, towns, interiors, heightAt })
//     places = data/world/places.json; towns = data/world/towns.json; interiors = { id → data/interiors/<id>.json };
//     heightAt(x, z) = the ground (terrain.heightAt) for outdoor anchors
//   P.resolve(place, spot?)   → { at: [x, y, z], facing, kind, place, spot, anchor?, inside, door } | null
//                               no spot = the place's door (outside it); 'interior:<spot>' spots stand inside the building
//                               (data/interiors) — a building with no interior yet gives its door, inside: false, exact: false
//   P.ids()                   every place id
//   P.interiorOf(place)       the planned interior (js/world/interior.js) or null
//   P.anchor(id)              { at, facing, type, name, place } of any anchor id
// The same answer for the same input (B's scheduleAt / pathAt read it on every client: no bandwidth for townsfolk).
import { planInterior } from './interior.js';

export function createPlaces({ places, towns, interiors = {}, heightAt = () => 0 }) {
  const anchors = new Map(), planned = new Map();
  for (const [pid, p] of Object.entries(places)) if (!pid.startsWith('_') && p?.anchors) for (const [aid, a] of Object.entries(p.anchors)) if (!anchors.has(aid) || p.lot) anchors.set(aid, { ...a, place: pid });
  function interiorOf(pid) {
    const p = places[pid]; if (!p?.interior || !interiors[p.interior]) return null;
    if (!planned.has(pid)) {
      const t = towns[p.settlement], h = t?.houses.find(q => q.id === p.lot);
      planned.set(pid, h ? planInterior(interiors[p.interior], { ...h, y: t.y }) : null);
    }
    return planned.get(pid);
  }
  const outdoor = (a, extra) => ({ at: [a.at[0], heightAt(a.at[0], a.at[1]), a.at[1]], facing: a.facing, kind: a.type, ...extra });
  function resolve(pid, spot = null) {
    const p = places[pid]; if (!p || pid.startsWith('_')) return null;
    const ref = spot ? p.spots?.[spot] : p.door;
    const doorA = p.door ? anchors.get(p.door) : null;
    if (!ref) return spot ? null : doorA ? outdoor(doorA, { place: pid, spot: 'door', anchor: p.door, inside: false, door: true }) : null;
    if (ref.startsWith('interior:')) {
      const I = interiorOf(pid), id = ref.slice(9), sp = I?.spots[id];
      if (sp) return { at: sp.at, facing: sp.facing, kind: sp.kind, use: sp.use, place: pid, spot, inside: true, door: false };
      // not furnished yet (round 2-3 buildings): stand at the door, said plainly
      return doorA ? outdoor(doorA, { place: pid, spot, anchor: p.door, inside: false, door: true, exact: false }) : null;
    }
    const a = anchors.get(ref); if (!a) return null;
    return outdoor(a, { place: pid, spot, anchor: ref, inside: false, door: a.type === 'door' || a.type === 'home' });
  }
  return { resolve, ids: () => Object.keys(places).filter(k => !k.startsWith('_')), interiorOf, anchor: id => anchors.get(id) || null };
}
