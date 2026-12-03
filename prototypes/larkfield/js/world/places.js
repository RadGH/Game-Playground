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

/** what a person does at an interior spot a building has not furnished yet (by its name) */
export const SPOT_KIND = { booth_1: 'booth', booth_2: 'booth', booth: 'booth', counter: 'counter', armchair: 'armchair', bed: 'bed', upstairs: 'bed', table: 'chair', chair: 'chair', desk: 'chair', tea: 'chair', chess: 'chair', fireside: 'armchair', choir: 'stand', kitchen: 'work', stock_room: 'work', radio: 'stand' };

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
  // an anchor may carry its own floor height (a pier's deck, baked): else the ground under it
  const outdoor = (a, extra) => ({ at: [a.at[0], a.y ?? heightAt(a.at[0], a.at[1]), a.at[1]], facing: a.facing, kind: a.type, ...extra });
  function resolve(pid, spot = null) {
    const p = places[pid]; if (!p || pid.startsWith('_')) return null;
    const sv = spot ? p.spots?.[spot] : null, ref = spot ? (typeof sv === 'string' ? sv : sv?.ref) : p.door;     // a spot is an id, or { ref, at, … } as baked
    const doorA = p.door ? anchors.get(p.door) : null;
    if (!ref) return spot ? null : doorA ? outdoor(doorA, { place: pid, spot: 'door', anchor: p.door, inside: false, door: true }) : null;
    if (ref.startsWith('interior:')) {
      const I = interiorOf(pid), id = ref.slice(9), sp = I?.spots[id];
      if (sp) return { at: sp.at, facing: sp.facing, kind: sp.kind, use: sp.use, place: pid, spot, inside: true, door: false };
      // not furnished yet (round 2-3 buildings): a spot inside the footprint, the same for the same name, said plainly
      const t = towns[p.settlement], h = t?.houses.find(q => q.id === p.lot);
      if (h) {
        let k = 2166136261; for (const ch of id) { k ^= ch.charCodeAt(0); k = Math.imul(k, 16777619) >>> 0; }
        const fx = ((k % 11) / 10 - 0.5) * (h.w - 2.4), fz = (((k >>> 8) % 7) / 6 - 0.5) * (h.d - 2.4), c = Math.cos(h.facing), sn = Math.sin(h.facing);
        const x = h.at[0] + fx * c + fz * sn, z = h.at[1] - fx * sn + fz * c;
        return { at: [x, t.y, z], facing: h.facing + Math.PI, kind: SPOT_KIND[id] || 'stand', place: pid, spot, inside: true, door: false, exact: false };
      }
      return doorA ? outdoor(doorA, { place: pid, spot, anchor: p.door, inside: false, door: true, exact: false }) : null;
    }
    const a = anchors.get(ref); if (!a) return null;
    return outdoor(a, { place: pid, spot, anchor: ref, inside: false, door: a.type === 'door' || a.type === 'home' });
  }
  return { resolve, ids: () => Object.keys(places).filter(k => !k.startsWith('_')), interiorOf, anchor: id => anchors.get(id) || null };
}

/**
 * Where a player can reach a person: their own spot, or — while they work inside a building nobody walks into yet
 * (no planned interior: the post office, the Kettle…) — that building's front door. [x, z] points; the sim's talk
 * check and the client's context button both use it, so a shopkeeper behind a solid counter is still a neighbour.
 */
export function meetPoints(places, pos) {
  const out = [[pos[0], pos[2]]];
  for (const [id, p] of Object.entries(places || {})) {
    if (id.startsWith('_') || !p?.box || p.interior) continue;
    const [x0, z0, x1, z1] = p.box;
    if (pos[0] > x0 && pos[0] < x1 && pos[2] > z0 && pos[2] < z1 && Array.isArray(p.at)) { out.push([p.at[0], p.at[2]]); break; }
  }
  return out;
}
