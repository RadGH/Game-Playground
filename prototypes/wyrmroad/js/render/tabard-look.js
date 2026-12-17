// Wyrmroad <-> the shared Tabard appearance preset (avatar-3d/tabard/js/preset.js). Pure: no three.js.
// Since R2 (2026-12-16) a hero's look IS its preset (hero.preset: body, skin, face, hair, banner, display toggles) — the
// creator edits it, the save keeps it, online sends it (net/protocol.js cleanPreset), hd-map.js heroTabard draws it with
// the hero's gear on top. What is left here is the bridge to the older look shape (Chibi 2.6 field names and worn part
// ids, saved by heroes before R2 and used by the story people in data/story.json):
//   presetFromLook(H, look, tabardData)   -> the preset of an old look (save version 1 → 2; H may be null: refs only)
//   wyrmroadMap(H)                        -> resolvePreset mapping for the 'chibi26' part refs such a preset carries
//   lookFromPreset(preset, base)          -> the old look shape again (the Tabard preset test checks the round trip)
//   displayOfHero(hero)                   -> { showHelm, showCape, faceOpen } of a saved hero
//   setDisplay(hero, key, on)             -> change one toggle on a saved hero's preset; returns the new display
import { tabardFromLook } from './hd-map.js';
import { migratePreset, normalizePreset, chibiLook, BANNER_SLOTS, displayOf, displayDiff, DISPLAY_DEFAULT } from '../../../../avatar-3d/tabard/js/preset.js';
import { encodeBanner, normalizeBanner } from '../../../../avatar-3d/tabard/js/banner.js';

export const GAME = 'chibi26';
const PART = { head: 'hat', chest: 'top', legs: 'bottom', feet: 'shoes', back: 'cape', mainhand: 'held', offhand: 'offhand' };

/** One old part id in a slot -> the Tabard item Wyrmroad draws it with (null = no mapping: a stand-in shows). */
export function wyrmroadMap(H) {
  return (slot, id) => {
    const part = PART[slot]; if (!part) return null;
    const r = tabardFromLook(H, { [part]: { id } });
    return r.items.find(x => H.items[x]?.slot === slot) || null;
  };
}

/** The banner an old look carries (its short code and the pieces that show it). */
function bannerOfLook(look) {
  const banner = look?.banner ? normalizeBanner(look.banner) : null;
  const on = typeof look?.bannerOn === 'string' ? look.bannerOn.split(/\s+/) : Array.isArray(look?.bannerOn) ? look.bannerOn : null;
  return { banner, bannerOn: banner && on ? BANNER_SLOTS.filter(s => on.includes(s)) : null };
}

/** An old Wyrmroad look (dressed or not) as a preset. */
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

/** A preset as the old look shape, banner included (kept for the shared Tabard preset test's round trip). */
export function lookFromPreset(preset, base = {}) {
  const p = normalizePreset(preset);
  const L = chibiLook(p, base);
  delete L.banner; delete L.bannerOn;
  if (p.banner) { L.banner = encodeBanner(p.banner); L.bannerOn = p.bannerOn.join(' '); }
  for (const k of Object.keys(DISPLAY_DEFAULT)) delete L[k];
  return Object.assign(L, displayDiff(p));
}

/** The display toggles of a saved hero (its preset; missing = the defaults). */
export const displayOfHero = hero => displayOf(hero?.preset);

/** One display toggle on a saved hero's preset. Returns the new display. */
export function setDisplay(hero, key, on) {
  if (!hero || !(key in DISPLAY_DEFAULT)) return null;
  hero.preset = normalizePreset({ ...(hero.preset || {}), [key]: !!on });
  return displayOf(hero.preset);
}
