// Farhaul — the map's saved parts (H13, docs/haulroad.md §11.2): each player's own pins (up to 60: one of 8 shapes, one of
// 8 colours, a short label) and which filter chips they turned off. PURE. The page's map (Realm Kit's map layers,
// js/ui/maplayers.js) edits the pins and hands the whole list here; the sim cleans it (Realm Kit's createPins: the same
// rules as the editor) and keeps it in the save. Co-op later: each player's pins travel with them (shared with the room).
//
//   pinsSet    { pins: [{ id, x, z, shape, color, label }] }   the player's whole list (cleaned; past the 60th dropped)
//   mapFilters { hidden: [layerId…] }                        the chips the player turned off (kept in the save)
import { createPins } from '../../../../realmkit/js/maplayers.js';
import { tune } from './tuning.js';
import { REALM_SIZE } from './world.js';

/** A player's pin list cleaned: finite spots inside the realm, a known shape and colour, a label of at most labelMax. */
export function cleanPins(data, list) {
  const P = createPins({ max: Math.floor(tune(data, 'map.maxPins')), labelMax: Math.floor(tune(data, 'map.pinLabel')) });
  const inside = (Array.isArray(list) ? list : []).filter(p => {
    if (!p || typeof p !== 'object') return false;
    const x = Number(p.x ?? p.at?.[0]), z = Number(p.z ?? (Array.isArray(p.at) ? p.at[p.at.length - 1] : NaN));
    return Number.isFinite(x) && Number.isFinite(z) && x >= 0 && z >= 0 && x <= REALM_SIZE && z <= REALM_SIZE;
  });
  return P.set(inside).map(p => ({ ...p, label: p.label || 'Pin' }));
}

export const mapHandlers = {
  pinsSet(state, data, p, cmd) {
    if (!Array.isArray(cmd.pins)) return { refused: 'badPins' };
    if (cmd.pins.length > Math.floor(tune(data, 'map.maxPins'))) return { refused: 'tooManyPins' };
    p.pins = cleanPins(data, cmd.pins);
    return { events: [{ type: 'pinsChanged', player: p.id, n: p.pins.length }] };
  },
  mapFilters(state, data, p, cmd) {
    if (!Array.isArray(cmd.hidden) || cmd.hidden.length > 64) return { refused: 'badPins' };
    p.mapHidden = [...new Set(cmd.hidden.filter(h => typeof h === 'string' && h.length > 0 && h.length <= 40))];
    return { events: [{ type: 'mapFiltersChanged', player: p.id }] };
  },
};
