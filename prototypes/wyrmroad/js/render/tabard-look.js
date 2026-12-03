// Wyrmroad <-> the shared Tabard appearance preset (avatar-3d/tabard/js/preset.js). Pure: no three.js.
// Wyrmroad keeps its own mapping (data/hd-models.json `heroes`: Chibi 2.6 part ids -> Tabard items, read by
// hd-map.js tabardFromLook); a hero's worn Chibi parts travel in the preset as 'chibi26' refs, the Tabard items it is
// drawn with as `item`, so the same traveller loads in the Tabard dressing room and Oathwild.
// Saves (2026-12-03): every hero keeps its preset as `hero.preset` in the save (js/save.js; the account copy carries
// the same save), beside its Chibi look. The banner rides in the look as its short code (`look.banner`) plus the
// pieces that show it (`look.bannerOn`, words split by spaces), so online co-op sends it like any look field.
//   wyrmroadMap(H)                              -> resolvePreset mapping for 'chibi26' refs
//   presetFromLook(H, look, tabardData)         -> preset of a (dressed) Chibi look (H may be null: refs only)
//   lookFromPreset(preset, base)                -> a Chibi 2.6 look for the creator (base: the class look's extras)
//   bannerOfLook(look)                          -> { banner, bannerOn } for createTabard
//   displayOfLook(look)                         -> { showHelm, showCape, faceOpen } (F12; the look keeps only what differs
//                                                  from the default: Settings writes it, hd-map.js draws it)
//   setDisplay(hero, key, on)                   -> change one toggle on a saved hero (its look and its preset)
import { tabardFromLook } from './hd-map.js';
import { migratePreset, normalizePreset, chibiLook, BANNER_SLOTS, displayOf, displayDiff, DISPLAY_DEFAULT } from '../../../../avatar-3d/tabard/js/preset.js';
import { encodeBanner, normalizeBanner } from '../../../../avatar-3d/tabard/js/banner.js';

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

/** The banner a Chibi look carries (its short code and the pieces that show it). */
export function bannerOfLook(look) {
  const banner = look?.banner ? normalizeBanner(look.banner) : null;
  const on = typeof look?.bannerOn === 'string' ? look.bannerOn.split(/\s+/) : Array.isArray(look?.bannerOn) ? look.bannerOn : null;
  return { banner, bannerOn: banner && on ? BANNER_SLOTS.filter(s => on.includes(s)) : null };
}

/** A Wyrmroad hero's look (dressed or not) as a preset. */
export function presetFromLook(H, look, tabardData) {
  const p = migratePreset(look || {}, tabardData);
  const b = bannerOfLook(look);
  p.banner = b.banner; if (b.bannerOn) p.bannerOn = b.bannerOn;
  if (H) {
    const t = tabardFromLook(H, look || {});
    for (const id of t.items) { const slot = H.items[id]?.slot; if (slot) p.slots[slot] = { ...(p.slots[slot] || {}), item: id }; }
    p.body = t.body;
  }
  return normalizePreset(p);
}

/** A preset as a Chibi 2.6 look (Wyrmroad's creator and save format), banner included. */
export function lookFromPreset(preset, base = {}) {
  const p = normalizePreset(preset);
  const L = chibiLook(p, base);
  delete L.banner; delete L.bannerOn;
  if (p.banner) { L.banner = encodeBanner(p.banner); L.bannerOn = p.bannerOn.join(' '); }
  for (const k of Object.keys(DISPLAY_DEFAULT)) delete L[k];
  return Object.assign(L, displayDiff(p));
}

/** The display toggles a Chibi look carries (missing = default). */
export const displayOfLook = look => displayOf(look);

/** One display toggle on a saved hero: its look (only non-defaults kept) and its preset. Returns the new display. */
export function setDisplay(hero, key, on) {
  if (!hero || !(key in DISPLAY_DEFAULT)) return null;
  hero.look = hero.look || {};
  if (on === DISPLAY_DEFAULT[key]) delete hero.look[key]; else hero.look[key] = !!on;
  if (hero.preset && typeof hero.preset === 'object') hero.preset[key] = !!on;
  return displayOf(hero.look);
}
