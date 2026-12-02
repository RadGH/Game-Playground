// Wyrmroad <-> the shared Tabard appearance preset (avatar-3d/tabard/js/preset.js). Pure: no three.js.
// Wyrmroad keeps its own mapping (data/hd-models.json `heroes`: Chibi 2.6 part ids -> Tabard items, read by
// hd-map.js tabardFromLook); a hero's worn Chibi parts travel in the preset as 'chibi26' refs, the Tabard items it is
// drawn with as `item`, so the same traveller loads in the Tabard dressing room and Oathwild. Not wired into saves yet
// (js/save.js still stores the Chibi look).
//   wyrmroadMap(H)                              -> resolvePreset mapping for 'chibi26' refs
//   presetFromLook(H, look, tabardData)         -> preset of a (dressed) Chibi look
//   lookFromPreset(preset, base)                -> a Chibi 2.6 look for the creator (base: the class look's extras)
import { tabardFromLook } from './hd-map.js';
import { migratePreset, normalizePreset, chibiLook } from '../../../../avatar-3d/tabard/js/preset.js';

export const GAME = 'chibi26';
const PART = { head: 'hat', chest: 'top', legs: 'bottom', feet: 'shoes', back: 'cape', mainhand: 'held', offhand: 'offhand' };

/** One Chibi part id in a slot -> the Tabard item Wyrmroad draws it with (null = no mapping: a stand-in shows). */
export function wyrmroadMap(H) {
  return (slot, id) => {
    const part = PART[slot]; if (!part) return null;
    const r = tabardFromLook(H, { [part]: { id } });
    return r.items.find(x => H.items[x]?.slot === slot) || null;
  };
}

/** A Wyrmroad hero's look (dressed or not) as a preset. */
export function presetFromLook(H, look, tabardData) {
  const p = migratePreset(look || {}, tabardData);
  const t = tabardFromLook(H, look || {});
  for (const id of t.items) { const slot = H.items[id]?.slot; if (slot) p.slots[slot] = { ...(p.slots[slot] || {}), item: id }; }
  p.body = t.body;
  return normalizePreset(p);
}

/** A preset as a Chibi 2.6 look (Wyrmroad's creator and save format). */
export function lookFromPreset(preset, base = {}) { return chibiLook(normalizePreset(preset), base); }
